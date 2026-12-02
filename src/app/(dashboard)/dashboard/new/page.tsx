"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import Toast, { useToast, errorText } from "@/components/Toast";
import DashboardShell from "@/components/DashboardShell";
import { Btn, Field, Icon, persons, todayLocal } from "@/components/DashboardUi";
import { isTableOccupied, suggestTables, capacityOf, tableNames, minutesToTime, timeToMinutes, type AvailReservation } from "@/lib/tables";

type Table = {
  id: string;
  name: string;
  capacity: number;
  combinable_with?: string[] | null;
  is_outdoor?: boolean | null;
};

export default function NewReservation() {
  const router = useRouter();
  const [restaurantId, setRestaurantId] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [restaurantSlug, setRestaurantSlug] = useState("");
  const [stayDuration, setStayDuration] = useState(150);
  const [largeThreshold, setLargeThreshold] = useState(15);
  const [tables, setTables] = useState<Table[]>([]);
  const [reservations, setReservations] = useState<AvailReservation[]>([]);
  const [tablesLoaded, setTablesLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast, showError, closeToast } = useToast();

  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState("19:00");
  // null = Vorschlag verwenden, sonst eigene Auswahl (auch leer).
  const [tableChoice, setTableChoice] = useState<string[] | null>(null);
  const [channel, setChannel] = useState("phone");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ name: string; tables: string } | null>(null);

  async function loadData() {
    const supabase = createClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr) {
      console.error("Auth-Fehler:", authErr);
      setError("Deine Sitzung konnte nicht geprüft werden. Bitte Seite neu laden." + (authErr.message ? ` (${authErr.message})` : ""));
      return;
    }
    if (!user) { router.push("/login"); return; }

    // Restaurant suchen — tolerant gegen mehrere/keine Treffer (kein .single()).
    const { data: rests, error: restErr } = await supabase
      .from("restaurants")
      .select("*")
      .eq("email", user.email)
      .order("created_at", { ascending: true })
      .limit(1);
    // Bei Fehler NICHT ins Onboarding leiten — das waere fuer bestehende Kunden falsch.
    if (restErr) {
      console.error("Restaurant laden fehlgeschlagen:", restErr);
      setError("Dein Restaurant konnte nicht geladen werden. Bitte Seite neu laden." + (restErr.message ? ` (${restErr.message})` : ""));
      return;
    }
    const rest = rests && rests.length > 0 ? rests[0] : null;
    if (!rest) { router.push("/onboarding"); return; }

    setRestaurantId(rest.id);
    setRestaurantName(rest.name || "");
    setRestaurantSlug(rest.slug || "");
    setStayDuration(rest.stay_duration || 150);
    setLargeThreshold(rest.large_group_threshold || 15);

    const { data: tbls, error: tblErr } = await supabase
      .from("tables").select("*").eq("restaurant_id", rest.id).order("name");
    if (tblErr) {
      console.error("Tische laden fehlgeschlagen:", tblErr);
      setTablesLoaded(true);
      setError("Die Tische konnten nicht geladen werden. Du kannst trotzdem ohne Tischzuweisung speichern." + (tblErr.message ? ` (${tblErr.message})` : ""));
      return;
    }
    if (tbls) {
      tbls.sort((a: {name: string}, b: {name: string}) => {
        const numA = parseInt(a.name.replace(/[^0-9]/g, "")) || 0;
        const numB = parseInt(b.name.replace(/[^0-9]/g, "")) || 0;
        return numA - numB || a.name.localeCompare(b.name);
      });
    }
    setTables(tbls || []);
    setTablesLoaded(true);

    // Aktive Reservierungen ab heute, nur fuer die Verfuegbarkeitsanzeige.
    // Ein Fehler hier blockiert nichts, dann fehlt nur der Hinweis "belegt".
    const { data: res, error: resErr } = await supabase
      .from("reservations")
      .select("id, date, time, status, channel, party_size, table_id, table_ids")
      .eq("restaurant_id", rest.id)
      .gte("date", todayLocal())
      .neq("status", "cancelled");
    if (resErr) {
      console.error("Reservierungen laden fehlgeschlagen:", resErr);
      showError(errorText("Die Belegung konnte nicht geladen werden. Tische werden ohne Verfügbarkeit angezeigt.", resErr));
    }
    setReservations((res || []) as AvailReservation[]);
  }

  // Einmal beim Start laden. loadData haengt nur an router/showError, die stabil sind.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, []);

  const party = parseInt(partySize) || 0;
  const isLarge = party >= largeThreshold;
  const suggestion = useMemo(
    () => (!isLarge && date && time ? suggestTables(tables, reservations, date, time, party, stayDuration) : null),
    [isLarge, tables, reservations, date, time, party, stayDuration]
  );
  const tableIds = tableChoice ?? (suggestion ? suggestion.tables.map(t => t.id) : []);
  const selectedCapacity = capacityOf(tables.filter(t => tableIds.includes(t.id)));

  async function handleSubmit() {
    if (!guestName.trim() || !date || !time || !partySize) {
      setError("Bitte Name, Datum, Uhrzeit und Personenzahl ausfüllen.");
      return;
    }
    if (!restaurantId) {
      setError("Dein Restaurant wurde noch nicht geladen. Bitte Seite neu laden.");
      return;
    }
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { data: inserted, error: err } = await supabase.from("reservations").insert([{
      restaurant_id: restaurantId,
      table_id: tableIds[0] || null,
      table_ids: tableIds,
      guest_name: guestName.trim(),
      guest_phone: guestPhone || null,
      guest_email: guestEmail || null,
      party_size: party,
      date,
      time,
      channel,
      notes: notes || null,
      // Grossgruppen laufen wie ueberall sonst als Anfrage.
      status: isLarge ? "pending" : "confirmed",
    }]).select("id, date, time, status, channel, party_size, table_id, table_ids");

    if (err) {
      console.error("Reservierung speichern fehlgeschlagen:", err);
      setError(errorText("Die Reservierung konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten.", err));
      setLoading(false);
      return;
    }

    if (inserted) setReservations(prev => [...prev, ...(inserted as AvailReservation[])]);
    setSaved({ name: guestName.trim(), tables: tableNames(tableIds, tables) });
    setGuestName("");
    setGuestPhone("");
    setGuestEmail("");
    setNotes("");
    setTableChoice(null);
    setLoading(false);
  }

  async function handleLogout() {
    const supabase = createClient();
    const { error: outErr } = await supabase.auth.signOut();
    if (outErr) {
      console.error("Abmelden fehlgeschlagen:", outErr);
      showError(errorText("Abmelden fehlgeschlagen. Bitte nochmal versuchen.", outErr));
      return;
    }
    router.push("/login");
  }

  return (
    <DashboardShell
      title="Neue Reservierung"
      subtitle="Manuell eintragen, zum Beispiel nach einem Anruf oder einer E-Mail."
      restaurantName={restaurantName || undefined}
      slug={restaurantSlug || undefined}
      onLogout={handleLogout}
      narrow
    >
      <Toast toast={toast} onClose={closeToast} />

      {saved && (
        <div className="note ok" role="status" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
          <span style={{ color: "var(--success)", display: "inline-flex" }}><Icon name="check" /></span>
          <span style={{ flex: 1, minWidth: 200 }}>
            <strong>{saved.name}</strong> eingetragen{saved.tables ? `, ${saved.tables}` : ", ohne Tisch"}.
          </span>
          <Btn variant="secondary" onClick={() => router.push("/dashboard")}>Zur Tagesliste</Btn>
          <Btn variant="ghost" onClick={() => setSaved(null)}>Weitere eintragen</Btn>
        </div>
      )}

      <form onSubmit={e => { e.preventDefault(); handleSubmit(); }} noValidate>
        <section className="sec">
          <div className="sec-head"><h2 className="sec-title">Gast</h2></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="form-grid">
              <Field label="Name" required htmlFor="nr-name">
                <input id="nr-name" className="inp inp-lg" type="text" placeholder="Nachname reicht" value={guestName} onChange={e => setGuestName(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="Telefon" htmlFor="nr-phone" hint="Für Erinnerungen und Rückfragen.">
                <input id="nr-phone" className="inp inp-lg" type="tel" placeholder="+43 660 1234567" value={guestPhone} onChange={e => setGuestPhone(e.target.value)} />
              </Field>
            </div>
            <Field label="E-Mail" htmlFor="nr-email" hint="Optional. Der Gast bekommt dann eine Bestätigung per Mail.">
              <input id="nr-email" className="inp inp-lg" type="email" placeholder="gast@beispiel.at" value={guestEmail} onChange={e => setGuestEmail(e.target.value)} />
            </Field>
          </div>
        </section>

        <section className="sec">
          <div className="sec-head"><h2 className="sec-title">Termin</h2></div>
          <div className="form-grid-3">
            <Field label="Datum" required htmlFor="nr-date">
              <input id="nr-date" className="inp inp-lg num" type="date" value={date} onChange={e => { setDate(e.target.value); setTableChoice(null); }} />
            </Field>
            <Field label="Uhrzeit" required htmlFor="nr-time">
              <input id="nr-time" className="inp inp-lg num" type="time" value={time} onChange={e => { setTime(e.target.value); setTableChoice(null); }} />
            </Field>
            <Field label="Personen" required htmlFor="nr-party">
              <select id="nr-party" className="inp inp-lg num" value={partySize} onChange={e => { setPartySize(e.target.value); setTableChoice(null); }}>
                {[1,2,3,4,5,6,7,8,9,10,12,14,15,16,18,20,25,30].map(n => (
                  <option key={n} value={n}>{n} {n === 1 ? "Person" : "Personen"}</option>
                ))}
              </select>
            </Field>
          </div>
          {isLarge && (
            <div className="note attention" style={{ marginTop: 14 }}>
              Ab {largeThreshold} Personen wird die Reservierung als ausstehende Anfrage gespeichert und wartet unter Eingreifen auf deine Bestätigung.
            </div>
          )}
        </section>

        <section className="sec">
          <div className="sec-head">
            <h2 className="sec-title">Tisch</h2>
            <p className="sec-text">Vorschlag läuft automatisch mit. Belegte Tische sind gestrichelt, ohne Tisch geht es auch.</p>
          </div>
          {!tablesLoaded ? (
            <div className="tiles" aria-busy="true">
              {[0,1,2,3,4].map(i => <div key={i} className="sk" style={{ width: 92, height: 36 }} />)}
            </div>
          ) : tables.length === 0 ? (
            <div className="note">
              Noch keine Tische angelegt. <a href="/dashboard/settings" style={{ fontWeight: 600 }}>In den Einstellungen anlegen</a>, dann kannst du hier zuweisen.
            </div>
          ) : isLarge ? (
            <div className="field-hint">Für Großgruppen weist du den Tisch nach der Bestätigung in den Details zu.</div>
          ) : (
            <div className="field">
              <div className="tiles" role="group" aria-label="Tische auswählen">
                {tables.map(t => {
                  const on = tableIds.includes(t.id);
                  const busy = !on && isTableOccupied(t.id, date, time, reservations, stayDuration);
                  return (
                    <button
                      key={t.id} type="button" className={`tile${busy ? " busy" : ""}`} aria-pressed={on} disabled={busy}
                      title={busy ? `${t.name} ist um ${time} Uhr belegt` : undefined}
                      onClick={() => setTableChoice(on ? tableIds.filter(id => id !== t.id) : [...tableIds, t.id])}
                    >
                      {t.name} <small>{t.capacity} Pl.{busy ? " · belegt" : ""}</small>
                    </button>
                  );
                })}
              </div>
              <div className="field-hint" style={party > selectedCapacity && tableIds.length > 0 ? { color: "var(--error)" } : undefined}>
                {tableIds.length > 0
                  ? `${tableNames(tableIds, tables)}: ${selectedCapacity} Plätze für ${persons(party)}, ${time} bis ${minutesToTime(timeToMinutes(time) + stayDuration)} Uhr${party > selectedCapacity ? ". Das reicht nicht" : ""}.${tableChoice === null && suggestion ? " Vorschlag, antippen zum Ändern." : ""}`
                  : suggestion === null && tableChoice === null
                    ? `Um ${time} Uhr ist kein passender Tisch frei. Andere Uhrzeit wählen, Tische antippen oder ohne Tisch speichern.`
                    : "Ohne Tisch speichern oder einen Tisch antippen."}
              </div>
            </div>
          )}
        </section>

        <section className="sec">
          <div className="form-grid">
            <Field label="Kanal" htmlFor="nr-channel" hint="Woher die Reservierung kommt. Erscheint in der Tagesliste.">
              <select id="nr-channel" className="inp inp-lg" value={channel} onChange={e => setChannel(e.target.value)}>
                <option value="phone">Telefon</option>
                <option value="online">Online</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="walkin">Walk-in</option>
              </select>
            </Field>
            <Field label="Notizen" htmlFor="nr-notes" hint="Allergien, Kinderstühle, Anlass. Steht in der Liste beim Namen.">
              <textarea id="nr-notes" className="inp" placeholder="Zum Beispiel: Bitte um 2 Kinderstühle" value={notes} onChange={e => setNotes(e.target.value)} />
            </Field>
          </div>
        </section>

        {error && <div className="note error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

        <div className="form-actions">
          <Btn variant="ghost" type="button" onClick={() => router.push("/dashboard")}>Abbrechen</Btn>
          <Btn variant="primary" size="lg" type="submit" busy={loading} busyLabel="Wird gespeichert">
            {isLarge ? "Als Anfrage speichern" : "Reservierung speichern"}
          </Btn>
        </div>
      </form>
    </DashboardShell>
  );
}
