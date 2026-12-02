"use client";

import React, { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { Btn, Field, Icon, IconBtn } from "@/components/DashboardUi";

type Restaurant = {
  id: string;
  name: string;
  address: string;
  phone: string;
  slug: string;
  stay_duration?: number;
  large_group_threshold?: number;
  allow_pets?: boolean;
};

type Table = {
  id: string;
  name: string;
  capacity: number;
  combinable_with: string[];
};

type OpeningHour = {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

const STEPS = ["Datum und Zeit", "Deine Daten", "Bestätigung"];

function fmtLong(date: string, withYear = false) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) });
}

function CustomCalendar({ value, onChange, minDate, isAvailable }: {
  value: string;
  onChange: (date: string) => void;
  minDate: string;
  isAvailable: (dateStr: string) => boolean;
}) {
  const today = new Date(minDate);
  const [viewYear, setViewYear] = React.useState(today.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(today.getMonth());

  const MONTHS = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
  const DAYS_SHORT = ["Mo","Di","Mi","Do","Fr","Sa","So"];

  function getDaysInMonth(y: number, m: number) { return new Date(y, m + 1, 0).getDate(); }
  function getFirstDayOfMonth(y: number, m: number) {
    const day = new Date(y, m, 1).getDay();
    return day === 0 ? 6 : day - 1;
  }
  function formatDate(y: number, m: number, d: number) {
    return `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }
  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
    else setViewMonth(viewMonth - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
    else setViewMonth(viewMonth + 1);
  }

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);
  const cells: (number|null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="cal">
      <div className="cal-head">
        <IconBtn name="chevron-left" label="Vorheriger Monat" onClick={prevMonth} />
        <span className="cal-month">{MONTHS[viewMonth]} {viewYear}</span>
        <IconBtn name="chevron-right" label="Nächster Monat" onClick={nextMonth} />
      </div>
      <div className="cal-grid" aria-hidden="true">
        {DAYS_SHORT.map(d => <div key={d} className="cal-dow">{d}</div>)}
      </div>
      <div className="cal-grid">
        {cells.map((day, i) => {
          if (!day) return <div key={i}/>;
          const dateStr = formatDate(viewYear, viewMonth, day);
          const isPast = dateStr < minDate;
          const isSelected = dateStr === value;
          const available = !isPast && isAvailable(dateStr);
          const isToday = dateStr === minDate;
          return (
            <button
              key={i} type="button"
              className={`cal-day num${isToday ? " today" : ""}${isPast || !available ? " off" : ""}`}
              aria-pressed={isSelected}
              aria-label={fmtLong(dateStr)}
              disabled={isPast || !available}
              onClick={() => !isPast && available && onChange(dateStr)}
            >{day}</button>
          );
        })}
      </div>
      {value && (
        <div className="cal-foot">Gewählt: <strong style={{ color: "var(--dark)" }}>{fmtLong(value)}</strong></div>
      )}
    </div>
  );
}

export default function BookingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = React.use(params);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [tables, setTables] = useState<Table[]>([]);
  const [hours, setHours] = useState<OpeningHour[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isLargeGroup, setIsLargeGroup] = useState(false);

  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [hasPet, setHasPet] = useState(false);
  const [error, setError] = useState("");

  async function loadRestaurant() {
    const supabase = createClient();
    setLoadError("");

    // .single() liefert PGRST116 wenn es keinen Treffer gibt — nur dann ist das
    // Restaurant wirklich unbekannt. Jeder andere Fehler ist eine Stoerung und
    // darf nicht als "Link ungueltig" angezeigt werden.
    const { data: rest, error: restErr } = await supabase.from("restaurants").select("*").eq("slug", slug).single();
    if (restErr && restErr.code !== "PGRST116") {
      console.error("Restaurant laden fehlgeschlagen:", restErr);
      setLoadError("Die Buchungsseite konnte gerade nicht geladen werden. Bitte versuche es in einem Moment nochmal.");
      setLoading(false);
      return;
    }
    if (!rest) { setNotFound(true); setLoading(false); return; }
    setRestaurant(rest);

    const { data: tbls, error: tblErr } = await supabase.from("tables").select("*").eq("restaurant_id", rest.id);
    if (tblErr) {
      console.error("Tische laden fehlgeschlagen:", tblErr);
      setLoadError("Die Tischverfügbarkeit konnte nicht geladen werden. Bitte versuche es in einem Moment nochmal.");
      setLoading(false);
      return;
    }
    setTables(tbls || []);

    const { data: hrs, error: hrsErr } = await supabase.from("opening_hours").select("*").eq("restaurant_id", rest.id);
    if (hrsErr) {
      console.error("Öffnungszeiten laden fehlgeschlagen:", hrsErr);
      setLoadError("Die Öffnungszeiten konnten nicht geladen werden. Bitte versuche es in einem Moment nochmal.");
      setLoading(false);
      return;
    }
    setHours(hrs || []);
    setLoading(false);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadRestaurant(); }, []);

  function getAvailableTimes() {
    if (!date) return [];
    const dayOfWeek = (new Date(date).getDay() + 6) % 7;
    const hour = hours.find(h => h.day_of_week === dayOfWeek);
    if (!hour || hour.is_closed) return [];
    const times: string[] = [];
    const [openH, openM] = hour.open_time.split(":").map(Number);
    const [closeH, closeM] = hour.close_time.split(":").map(Number);
    let current = openH * 60 + openM;
    const end = closeH * 60 + closeM - 60;
    while (current <= end) {
      const h = Math.floor(current / 60).toString().padStart(2, "0");
      const m = (current % 60).toString().padStart(2, "0");
      times.push(`${h}:${m}`);
      current += 30;
    }
    return times;
  }

  function isDateAvailable(dateStr: string): boolean {
    const dayOfWeek = (new Date(dateStr).getDay() + 6) % 7;
    const hour = hours.find(h => h.day_of_week === dayOfWeek);
    return !!(hour && !hour.is_closed);
  }

  // "error" wird bewusst von "full" unterschieden: wenn die Belegung nicht
  // geladen werden kann, duerfen wir NICHT einfach einen Tisch vergeben —
  // sonst entstehen Doppelbuchungen.
  type TableSearch =
    | { status: "ok"; table_ids: string[] }
    | { status: "full" }
    | { status: "error"; message: string };

  async function findTableForBooking(): Promise<TableSearch> {
    if (!restaurant) return { status: "error", message: "Restaurant nicht geladen." };
    const supabase = createClient();
    const stayDuration = restaurant.stay_duration || 150;
    const party = parseInt(partySize);

    // Lade alle Reservierungen für dieses Datum
    const { data: existingRes, error: resErr } = await supabase
      .from("reservations")
      .select("table_id, table_ids, time")
      .eq("restaurant_id", restaurant.id)
      .eq("date", date)
      .neq("status", "cancelled");

    if (resErr) {
      console.error("Belegung laden fehlgeschlagen:", resErr);
      return { status: "error", message: "Die Tischverfügbarkeit konnte nicht geprüft werden. Bitte versuche es in einem Moment nochmal." };
    }

    const reqStart = parseInt(time.split(":")[0]) * 60 + parseInt(time.split(":")[1]);
    const reqEnd = reqStart + stayDuration;

    function isTableBlocked(tableId: string): boolean {
      return (existingRes || []).some((r: {table_id: string; table_ids: string[]; time: string}) => {
        const blockedIds = (r.table_ids && r.table_ids.length > 0) ? r.table_ids : (r.table_id ? [r.table_id] : []);
        if (!blockedIds.includes(tableId)) return false;
        const rStart = parseInt(r.time.split(":")[0]) * 60 + parseInt(r.time.split(":")[1]);
        const rEnd = rStart + stayDuration;
        return reqStart < rEnd && reqEnd > rStart;
      });
    }

    // 1. Suche kleinsten passenden Einzeltisch
    const singleTable = tables
      .filter(t => t.capacity >= party && !isTableBlocked(t.id))
      .sort((a, b) => a.capacity - b.capacity)[0];

    if (singleTable) {
      return { status: "ok", table_ids: [singleTable.id] };
    }

    // 2. Versuche Tischkombinationen
    for (const t of tables) {
      if (!t.combinable_with || t.combinable_with.length === 0) continue;
      if (isTableBlocked(t.id)) continue;
      const combinableTables = t.combinable_with
        .map(id => tables.find(tab => tab.id === id))
        .filter(Boolean) as Table[];
      const allFree = combinableTables.every(ct => !isTableBlocked(ct.id));
      if (!allFree) continue;
      const totalCapacity = t.capacity + combinableTables.reduce((sum, ct) => sum + ct.capacity, 0);
      if (totalCapacity >= party) {
        return { status: "ok", table_ids: [t.id, ...combinableTables.map(ct => ct.id)] };
      }
    }

    return { status: "full" };
  }

  async function handleSubmit() {
    if (!guestName) { setError("Bitte Namen eingeben."); return; }
    setSubmitting(true);
    setError("");

    const supabase = createClient();
    const party = parseInt(partySize);
    const threshold = restaurant?.large_group_threshold || 15;

    // Großgruppe? Direkt als pending speichern
    if (party >= threshold) {
      const { error: err } = await supabase.from("reservations").insert([{
        restaurant_id: restaurant!.id,
        guest_name: guestName,
        guest_phone: guestPhone || null,
        guest_email: guestEmail || null,
        party_size: party,
        date,
        time,
        channel: "online",
        notes: notes || null,
        status: "pending",
        table_ids: [],
        has_pet: restaurant?.allow_pets ? hasPet : false,
      }]);
      if (err) {
        console.error("Großgruppen-Anfrage speichern fehlgeschlagen:", err);
        setError("Deine Anfrage konnte nicht gespeichert werden. Bitte versuche es nochmal." + (err.message ? ` (${err.message})` : ""));
        setSubmitting(false);
        return;
      }

      // Bestätigungsmail an Gast
      if (guestEmail) {
        try {
          await fetch("/api/booking-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: guestEmail,
              guestName,
              restaurantName: restaurant!.name,
              restaurantAddress: restaurant!.address,
              restaurantPhone: restaurant!.phone,
              date, time, partySize: party,
              isLargeGroup: true,
              notes,
            }),
          });
        } catch {}
      }

      setIsLargeGroup(true);
      setSuccess(true);
      return;
    }

    // Normale Größe — Tisch finden
    const result = await findTableForBooking();
    if (result.status === "error") {
      setError(result.message);
      setSubmitting(false);
      return;
    }
    if (result.status === "full") {
      setError("Leider ist zu dieser Zeit kein passender Tisch verfügbar. Bitte wähle eine andere Uhrzeit.");
      setSubmitting(false);
      return;
    }

    const { error: err } = await supabase.from("reservations").insert([{
      restaurant_id: restaurant!.id,
      table_id: result.table_ids[0],
      table_ids: result.table_ids,
      guest_name: guestName,
      guest_phone: guestPhone || null,
      guest_email: guestEmail || null,
      party_size: party,
      date, time,
      channel: "online",
      notes: notes || null,
      status: "confirmed",
      has_pet: restaurant?.allow_pets ? hasPet : false,
    }]);

    if (err) {
      console.error("Reservierung speichern fehlgeschlagen:", err);
      setError("Deine Reservierung konnte nicht gespeichert werden. Bitte versuche es nochmal." + (err.message ? ` (${err.message})` : ""));
      setSubmitting(false);
      return;
    }

    // Bestätigungsmail an Gast
    if (guestEmail) {
      try {
        await fetch("/api/booking-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: guestEmail,
            guestName,
            restaurantName: restaurant!.name,
            restaurantAddress: restaurant!.address,
            restaurantPhone: restaurant!.phone,
            date, time, partySize: party,
            isLargeGroup: false,
            notes,
          }),
        });
      } catch {}
    }

    setSuccess(true);
  }

  const todayStr = new Date().toISOString().split("T")[0];
  const availableTimes = getAvailableTimes();
  const threshold = restaurant?.large_group_threshold || 15;
  const large = parseInt(partySize) >= threshold;

  // Kopf der Seite: der Restaurantname ist die H1 (SEO, siehe layout.tsx).
  const brand = (
    <div>
      <h1 className="app-brand-title">{restaurant?.name || "Reservierung"}</h1>
      {restaurant?.address && <div className="app-brand-sub">{restaurant.address}</div>}
    </div>
  );
  const powered = <Link href="/" className="link" style={{ color: "var(--muted)", fontWeight: 500 }}>Reservierung mit <span style={{ color: "var(--orange)" }}>Butlery</span></Link>;

  if (loading) return (
    <AppShell width="md" brand={<div className="sk" style={{ width: 180, height: 18 }} />}>
      <div className="app-card" aria-busy="true">
        <div className="sk" style={{ height: 3, marginBottom: 28 }} />
        <div className="sk" style={{ height: 22, width: "55%", marginBottom: 10 }} />
        <div className="sk" style={{ height: 14, width: "70%", marginBottom: 24 }} />
        <div className="sk" style={{ height: 280 }} />
      </div>
    </AppShell>
  );

  if (loadError) return (
    <AppShell width="sm" brand={brand} right={powered}>
      <div className="app-card center" role="alert">
        <span className="warn-mark"><Icon name="warning" size={22} /></span>
        <h2 className="app-title">Kurz nicht erreichbar</h2>
        <p className="app-sub">{loadError}</p>
        <div style={{ marginTop: 20 }}>
          <Btn variant="primary" size="lg" onClick={() => { setLoading(true); loadRestaurant(); }}>Erneut versuchen</Btn>
        </div>
        {restaurant?.phone && <p className="field-hint" style={{ marginTop: 16 }}>Oder ruf direkt an: <strong>{restaurant.phone}</strong></p>}
      </div>
    </AppShell>
  );

  if (notFound) return (
    <AppShell width="sm">
      <div className="app-card center">
        <h2 className="app-title">Restaurant nicht gefunden</h2>
        <p className="app-sub">Dieser Buchungslink ist nicht gültig.</p>
        <div style={{ marginTop: 20 }}><Link href="/" className="link">Zur Startseite</Link></div>
      </div>
    </AppShell>
  );

  if (success) return (
    <AppShell width="sm" brand={brand} right={powered}>
      <div className="app-card center" role="status">
        <span className={isLargeGroup ? "warn-mark" : "ok-mark"}><Icon name={isLargeGroup ? "clock" : "check"} size={24} /></span>
        <h2 className="app-title">{isLargeGroup ? "Anfrage gesendet" : "Reservierung bestätigt"}</h2>
        <p className="app-sub">
          {isLargeGroup
            ? <>Danke, {guestName}. Deine Anfrage für eine Gruppe ab {threshold} Personen ist bei <strong>{restaurant?.name}</strong> angekommen. Das Team meldet sich persönlich bei dir.</>
            : <>Danke, {guestName}. Dein Tisch bei <strong>{restaurant?.name}</strong> ist reserviert.</>}
        </p>
        <div className="kv" style={{ textAlign: "left", marginTop: 22 }}>
          <div>Datum</div><div>{fmtLong(date, true)}</div>
          <div>Uhrzeit</div><div className="num">{time} Uhr</div>
          <div>Personen</div><div className="num">{partySize} {parseInt(partySize)===1?"Person":"Personen"}</div>
          <div>Name</div><div>{guestName}</div>
        </div>
        {restaurant?.phone && <p className="field-hint" style={{ marginTop: 16 }}>Bei Fragen erreichst du das Restaurant unter <strong>{restaurant.phone}</strong>.</p>}
      </div>
    </AppShell>
  );

  return (
    <AppShell width="md" brand={brand} right={powered}>
      <div className="app-card">
        <div className="steps" aria-label="Fortschritt">
          {STEPS.map((s, i) => (
            <div key={i} className={`step${i < step ? " done" : i === step ? " active" : ""}`}>
              <div className="step-bar" />
              <div className="step-label">{s}</div>
            </div>
          ))}
        </div>

        {step === 0 && (
          <div>
            <div className="app-head">
              <h2 className="app-title">Wann möchtest du kommen?</h2>
              <p className="app-sub">Datum, Personenzahl und Uhrzeit wählen.</p>
            </div>
            <div className="form" style={{ gap: 22 }}>
              <div className="field">
                <span className="field-label">Datum</span>
                <CustomCalendar value={date} onChange={(d) => { setDate(d); setTime(""); }} minDate={todayStr} isAvailable={isDateAvailable}/>
                {date && !isDateAvailable(date) && <div className="note error">An diesem Tag ist das Restaurant geschlossen.</div>}
              </div>
              <div className="field">
                <span className="field-label">Personen</span>
                <div className="choices" role="group" aria-label="Personenzahl">
                  {[1,2,3,4,5,6,7,8,9,10,12,15,20,25,30].map(n => (
                    <button key={n} type="button" className="tile num" aria-pressed={partySize===String(n)} onClick={() => setPartySize(String(n))}>{n}</button>
                  ))}
                </div>
                {large && (
                  <div className="note attention">Für Gruppen ab {threshold} Personen meldet sich das Team persönlich bei dir.</div>
                )}
              </div>
              {date && isDateAvailable(date) && (
                <div className="field">
                  <span className="field-label">Uhrzeit</span>
                  {availableTimes.length === 0 ? <div className="field-hint">Keine verfügbaren Zeiten.</div> : (
                    <div className="choices slots" role="group" aria-label="Uhrzeit">
                      {availableTimes.map(t => (
                        <button key={t} type="button" className="tile num" aria-pressed={time===t} onClick={() => setTime(t)}>{t}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {error && <div className="note error" role="alert">{error}</div>}
              <Btn variant="primary" size="lg" block onClick={() => {
                if (!date) { setError("Bitte Datum wählen."); return; }
                if (!isDateAvailable(date)) { setError("Restaurant an diesem Tag geschlossen."); return; }
                if (!time) { setError("Bitte Uhrzeit wählen."); return; }
                setError(""); setStep(1);
              }}>Weiter</Btn>
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="app-head">
              <h2 className="app-title">Deine Kontaktdaten</h2>
              <p className="app-sub">Damit das Restaurant deine Reservierung bestätigen kann.</p>
            </div>
            <div className="note" style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 18 }}>
              <span><span className="muted">Datum </span><strong>{new Date(`${date}T00:00:00`).toLocaleDateString("de-AT",{weekday:"short",day:"numeric",month:"short"})}</strong></span>
              <span><span className="muted">Uhrzeit </span><strong className="num">{time} Uhr</strong></span>
              <span><span className="muted">Personen </span><strong className="num">{partySize}</strong></span>
            </div>
            <div className="form">
              <Field label="Name" required htmlFor="bk-name">
                <input id="bk-name" className="inp inp-lg" type="text" placeholder="Vor- und Nachname" value={guestName} onChange={e => setGuestName(e.target.value)} autoComplete="name" />
              </Field>
              <div className="form-grid">
                <Field label="Telefon" htmlFor="bk-phone" hint="Für Rückfragen und Erinnerungen.">
                  <input id="bk-phone" className="inp inp-lg" type="tel" placeholder="+43 660 1234567" value={guestPhone} onChange={e => setGuestPhone(e.target.value)} autoComplete="tel" />
                </Field>
                <Field label="E-Mail" htmlFor="bk-email" hint="Du bekommst eine Bestätigung per Mail.">
                  <input id="bk-email" className="inp inp-lg" type="email" placeholder="du@beispiel.at" value={guestEmail} onChange={e => setGuestEmail(e.target.value)} autoComplete="email" />
                </Field>
              </div>
              {restaurant?.allow_pets && (
                <div className="field">
                  <span className="field-label">Bringst du ein Haustier mit?</span>
                  <div className="tiles" role="group" aria-label="Haustier">
                    {[{v:false,l:"Nein"},{v:true,l:"Ja"}].map(o => (
                      <button key={o.l} type="button" className="tile" aria-pressed={hasPet===o.v} onClick={() => setHasPet(o.v)} style={{ minWidth: 96, justifyContent: "center" }}>{o.l}</button>
                    ))}
                  </div>
                </div>
              )}
              <Field label="Sonderwünsche" htmlFor="bk-notes">
                <textarea id="bk-notes" className="inp" placeholder="Allergien, Anlass, Sitzplatzwunsch" value={notes} onChange={e => setNotes(e.target.value)} />
              </Field>
              {error && <div className="note error" role="alert">{error}</div>}
              <div className="form-actions" style={{ justifyContent: "space-between" }}>
                <Btn variant="ghost" size="lg" onClick={() => setStep(0)}>Zurück</Btn>
                <Btn variant="primary" size="lg" onClick={() => { if(!guestName){setError("Bitte Namen eingeben.");return;} setError("");setStep(2); }}>Weiter</Btn>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="app-head">
              <h2 className="app-title">Alles richtig?</h2>
              <p className="app-sub">Prüfe deine Angaben und bestätige die Reservierung.</p>
            </div>
            <div className="kv" style={{ marginBottom: 18 }}>
              <div>Restaurant</div><div>{restaurant?.name||""}</div>
              <div>Datum</div><div>{fmtLong(date, true)}</div>
              <div>Uhrzeit</div><div className="num">{time} Uhr</div>
              <div>Personen</div><div className="num">{partySize} {parseInt(partySize)===1?"Person":"Personen"}</div>
              <div>Name</div><div>{guestName}</div>
              {guestPhone && <><div>Telefon</div><div className="num">{guestPhone}</div></>}
              {guestEmail && <><div>E-Mail</div><div>{guestEmail}</div></>}
              {restaurant?.allow_pets && <><div>Haustier</div><div>{hasPet ? "Ja" : "Nein"}</div></>}
              {notes && <><div>Wünsche</div><div>{notes}</div></>}
            </div>
            {large && (
              <div className="note attention" style={{ marginBottom: 14 }}>Großgruppen-Anfrage: Das Team meldet sich persönlich zur Bestätigung.</div>
            )}
            {error && <div className="note error" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
            <div className="form-actions" style={{ justifyContent: "space-between" }}>
              <Btn variant="ghost" size="lg" onClick={() => setStep(1)}>Zurück</Btn>
              <Btn variant="primary" size="lg" onClick={handleSubmit} busy={submitting} busyLabel="Wird gesendet">
                {large ? "Anfrage senden" : "Reservierung bestätigen"}
              </Btn>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
