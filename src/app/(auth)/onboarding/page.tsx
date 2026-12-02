"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import { geocodeAddress } from "@/lib/geocode";
import AppShell from "@/components/AppShell";
import { Btn, Field, Icon, IconBtn } from "@/components/DashboardUi";

const STEPS = ["Restaurant", "Tische", "Gruppen", "Öffnungszeiten", "Einstellungen", "WhatsApp", "App"];
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [restaurantName, setRestaurantName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const [tables, setTables] = useState<Array<{name: string; capacity: number}>>([
    { name: "Tisch 1", capacity: 2 },
    { name: "Tisch 2", capacity: 4 },
  ]);

  // Tisch-Gruppen — Tischnamen pro Gruppe, plus Flag ob es ein Außenbereich ist
  const [groups, setGroups] = useState<Array<{names: string[]; isOutdoor: boolean}>>([]);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupSelection, setGroupSelection] = useState<string[]>([]);
  const [newGroupOutdoor, setNewGroupOutdoor] = useState(false);

  const [hours, setHours] = useState(
    DAYS.map((_, i) => ({ day: i, open: "11:00", close: "22:00", closed: i === 6 }))
  );

  const [stayDuration, setStayDuration] = useState(150);
  const [largeGroupThreshold, setLargeGroupThreshold] = useState(15);

  const [waPhoneId, setWaPhoneId] = useState("");
  const [skipWa, setSkipWa] = useState(false);
  const [reqName, setReqName] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [reqStatus, setReqStatus] = useState<"idle"|"loading"|"sent"|"error">("idle");

  // GUARD: Wenn der User schon ein Restaurant hat, direkt ins Dashboard.
  // Verhindert die Onboarding-Schleife und doppelte Restaurants beim
  // erneuten Google-Login (der immer auf /onboarding leitet).
  useEffect(() => {
    async function checkExisting() {
      const supabase = createClient();
      const { data: { user }, error: authErr } = await supabase.auth.getUser();
      if (authErr) {
        console.error("Auth-Fehler:", authErr);
        setError("Deine Sitzung konnte nicht geprüft werden. Bitte lade die Seite neu bevor du fortfährst.");
        return;
      }
      if (!user) return;
      const { data: existing, error: existErr } = await supabase
        .from("restaurants")
        .select("id")
        .eq("email", user.email)
        .limit(1);
      if (existErr) {
        console.error("Bestehendes Restaurant prüfen fehlgeschlagen:", existErr);
        setError("Ich konnte nicht prüfen, ob du schon ein Restaurant hast. Bitte lade die Seite neu, sonst legst du es eventuell doppelt an.");
        return;
      }
      if (existing && existing.length > 0) {
        router.replace("/dashboard");
      }
    }
    checkExisting();
  }, [router]);

  function addTable() {
    setTables([...tables, { name: `Tisch ${tables.length + 1}`, capacity: 2 }]);
  }
  function removeTable(i: number) {
    const tableName = tables[i].name;
    setTables(tables.filter((_, idx) => idx !== i));
    // Auch aus Gruppen entfernen
    setGroups(
      groups
        .map(g => ({ ...g, names: g.names.filter(n => n !== tableName) }))
        .filter(g => g.names.length >= 2)
    );
  }
  function updateTable(i: number, field: string, value: string | number) {
    setTables(tables.map((t, idx) => idx === i ? { ...t, [field]: value } : t));
  }
  function updateHours(i: number, field: string, value: string | boolean) {
    setHours(hours.map((h, idx) => idx === i ? { ...h, [field]: value } : h));
  }

  // Tables that are already in a group
  const tablesInGroups = new Set<string>();
  groups.forEach(g => g.names.forEach(n => tablesInGroups.add(n)));

  function saveNewGroup() {
    if (groupSelection.length < 2) return;
    setGroups([...groups, { names: groupSelection, isOutdoor: newGroupOutdoor }]);
    setShowNewGroup(false);
    setGroupSelection([]);
    setNewGroupOutdoor(false);
  }

  function deleteGroup(idx: number) {
    setGroups(groups.filter((_, i) => i !== idx));
  }

  async function requestNumber() {
    if (!reqName.trim() || !reqPhone.trim()) {
      setReqStatus("error");
      return;
    }
    setReqStatus("loading");
    try {
      const res = await fetch("/api/request-number", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: reqName, phone: reqPhone, restaurantName }),
      });
      if (!res.ok) { setReqStatus("error"); return; }
      setReqStatus("sent");
    } catch {
      setReqStatus("error");
    }
  }

  async function handleFinish() {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authErr } = await supabase.auth.getUser();
      if (authErr) throw new Error("Deine Sitzung konnte nicht geprüft werden. Bitte lade die Seite neu." + (authErr.message ? ` (${authErr.message})` : ""));
      if (!user) { router.push("/login"); return; }

      // Doppel-Check: existiert schon ein Restaurant für diese Mail? Dann nicht nochmal anlegen.
      // Bei einem Fehler brechen wir bewusst ab statt anzulegen — sonst entstehen
      // genau die Duplikate die wir vermeiden wollen.
      const { data: alreadyExists, error: existErr } = await supabase
        .from("restaurants")
        .select("id")
        .eq("email", user.email)
        .limit(1);
      if (existErr) throw new Error("Ich konnte nicht prüfen, ob du schon ein Restaurant hast. Bitte versuche es nochmal." + (existErr.message ? ` (${existErr.message})` : ""));
      if (alreadyExists && alreadyExists.length > 0) {
        router.push("/dashboard");
        return;
      }

      const slug = restaurantName.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-") + "-";

      // Koordinaten für die Wettervorhersage. Findet die Geocoding-API nichts,
      // wird ohne gespeichert — dann erscheint im Dashboard nur kein
      // Wetter-Widget, das Onboarding läuft normal durch.
      const coords = address.trim() ? await geocodeAddress(address) : null;

      const { data: restaurant, error: rErr } = await supabase
        .from("restaurants")
        .insert([{
          name: restaurantName,
          email: user.email,
          phone,
          address,
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          slug,
          stay_duration: stayDuration,
          large_group_threshold: largeGroupThreshold,
          trial_start: new Date().toISOString(),
          trial_days: 30,
          plan: "trial",
          whatsapp_phone_id: waPhoneId || null,
        }])
        .select()
        .single();

      // PostgrestError ist kein Error-Objekt — sonst landet man im catch bei der
      // generischen Meldung und der eigentliche Grund geht verloren.
      if (rErr || !restaurant) throw new Error("Dein Restaurant konnte nicht angelegt werden." + (rErr?.message ? ` (${rErr.message})` : ""));

      let insertedTables: { id: string; name: string }[] = [];
      if (tables.length > 0) {
        const sorted = [...tables].sort((a, b) => {
          const na = parseInt(a.name.replace(/[^0-9]/g, "")) || 0;
          const nb = parseInt(b.name.replace(/[^0-9]/g, "")) || 0;
          return na - nb;
        });
        const { data, error: tErr } = await supabase.from("tables")
          .insert(sorted.map(t => ({
            name: t.name,
            capacity: t.capacity,
            restaurant_id: restaurant.id,
            combinable_with: []
          })))
          .select();
        if (tErr) throw new Error("Deine Tische konnten nicht gespeichert werden." + (tErr.message ? ` (${tErr.message})` : ""));
        insertedTables = data || [];
      }

      // Apply groups — for each group, update combinable_with
      for (const group of groups) {
        const groupTableIds = group.names
          .map(name => insertedTables.find(t => t.name === name)?.id)
          .filter(Boolean) as string[];

        if (groupTableIds.length >= 2) {
          for (const tableId of groupTableIds) {
            const others = groupTableIds.filter(id => id !== tableId);
            const { error: gErr } = await supabase.from("tables")
              .update({ combinable_with: others })
              .eq("id", tableId);
            if (gErr) throw new Error("Die Tisch-Gruppen konnten nicht gespeichert werden. Du kannst sie später in den Einstellungen anlegen." + (gErr.message ? ` (${gErr.message})` : ""));
          }
        }
      }

      const { error: hErr } = await supabase.from("opening_hours")
        .insert(hours.map(h => ({
          restaurant_id: restaurant.id,
          day_of_week: h.day,
          open_time: h.open,
          close_time: h.close,
          is_closed: h.closed,
        })));
      if (hErr) throw new Error("Deine Öffnungszeiten konnten nicht gespeichert werden. Du kannst sie in den Einstellungen nachtragen." + (hErr.message ? ` (${hErr.message})` : ""));

      // Als Außenbereich markierte Gruppen landen im Bereich "Terrasse".
      // Bereiche sind ein eigenes Konzept — die Detailpflege (umbenennen,
      // weitere Bereiche) passiert in den Einstellungen. Bewusst als LETZTER
      // Schritt: schlaegt er fehl (z. B. weil migrations/bereiche.sql noch
      // nicht eingespielt ist), ist alles andere bereits gespeichert.
      const outdoorTableIds = groups
        .filter(g => g.isOutdoor)
        .flatMap(g => g.names.map(name => insertedTables.find(t => t.name === name)?.id))
        .filter(Boolean) as string[];

      if (outdoorTableIds.length > 0) {
        const { data: area, error: aErr } = await supabase.from("areas")
          .insert([{ restaurant_id: restaurant.id, name: "Terrasse", is_outdoor: true }])
          .select().single();
        if (aErr || !area) throw new Error("Alles gespeichert, nur der Außenbereich konnte nicht angelegt werden. Du kannst ihn in den Einstellungen unter Bereiche anlegen." + (aErr?.message ? ` (${aErr.message})` : ""));

        // is_outdoor bleibt mit dem Bereich synchron — daran haengt die
        // Wetter-Warnung im Dashboard.
        const { error: assignErr } = await supabase.from("tables")
          .update({ area_id: area.id, is_outdoor: true })
          .in("id", outdoorTableIds);
        if (assignErr) throw new Error("Alles gespeichert, nur die Tische konnten dem Außenbereich nicht zugeordnet werden. Du kannst das in den Einstellungen nachholen." + (assignErr.message ? ` (${assignErr.message})` : ""));
      }

      try {
        await fetch("/api/welcome-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email, name: user.user_metadata?.full_name || restaurantName, restaurantName }),
        });
      } catch {}

      try {
        await fetch("/api/notify-admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restaurantName, email: user.email, phone, address }),
        });
      } catch {}

      router.push("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Fehler beim Speichern.");
      setLoading(false);
    }
  }

  const groupCapacity = (names: string[]) => names.reduce((sum, name) => sum + (tables.find(t => t.name === name)?.capacity || 0), 0);

  return (
    <AppShell width="md" right={<span>Schritt {step + 1} von {STEPS.length}</span>}>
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
          <>
            <div className="app-head">
              <h1 className="app-title">Dein Restaurant</h1>
              <p className="app-sub">Diese Angaben erscheinen auf deiner Buchungsseite.</p>
            </div>
            <div className="form">
              <Field label="Name des Restaurants" required htmlFor="ob-name">
                <input id="ob-name" className="inp inp-lg" type="text" placeholder="Zum Beispiel Alpengasthof Sonnblick" value={restaurantName} onChange={e=>setRestaurantName(e.target.value)} />
              </Field>
              <Field label="Telefonnummer" htmlFor="ob-phone" hint="Steht für deine Gäste auf der Buchungsseite.">
                <input id="ob-phone" className="inp inp-lg" type="tel" placeholder="+43 4852 12345" value={phone} onChange={e=>setPhone(e.target.value)} />
              </Field>
              <Field label="Adresse" htmlFor="ob-address" hint="Mit Ort und PLZ. Daraus kommt der Standort für die Wettervorhersage.">
                <input id="ob-address" className="inp inp-lg" type="text" placeholder="Dorfstraße 12, 9900 Lienz" value={address} onChange={e=>setAddress(e.target.value)} />
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Deine Tische</h1>
              <p className="app-sub">Name und Plätze je Tisch. Welche Tische sich zusammenschieben lassen, kommt im nächsten Schritt.</p>
            </div>
            <div className="table" style={{ marginBottom: 14 }}>
              {tables.map((t, i) => (
                <div key={i} className="tr" style={{ gridTemplateColumns: "minmax(0,1fr) 128px 36px" }}>
                  <input className="inp" type="text" aria-label="Tischname" placeholder="Tischname" value={t.name} onChange={e=>updateTable(i,"name",e.target.value)} />
                  <select className="inp" aria-label="Plätze" value={t.capacity} onChange={e=>updateTable(i,"capacity",parseInt(e.target.value))}>
                    {[1,2,3,4,5,6,7,8,10,12,15,20].map(n=>(
                      <option key={n} value={n}>{n} Plätze</option>
                    ))}
                  </select>
                  {tables.length > 1 ? (
                    <IconBtn name="trash" label={`${t.name} entfernen`} onClick={()=>removeTable(i)} style={{ color: "var(--error)" }} />
                  ) : <span />}
                </div>
              ))}
            </div>
            <button type="button" className="add-row" onClick={addTable}><Icon name="plus" size={16} /> Tisch hinzufügen</button>
          </>
        )}

        {step === 2 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Tische zusammenschieben</h1>
              <p className="app-sub">Welche Tische lassen sich für größere Gruppen zusammenstellen? Butlery nutzt das automatisch. Terrasse, Garten oder Schanigarten markierst du als Außenbereich, dann warnt dich das Dashboard bei Regen.</p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {groups.map((g, i) => (
                <div key={i} className="card">
                  <div className="card-head">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span className="h-sm">Gruppe {i+1}</span>
                      <span className="badge">{groupCapacity(g.names)} Plätze zusammen</span>
                      {g.isOutdoor && <span className="badge">Außenbereich</span>}
                    </div>
                    <IconBtn name="trash" label={`Gruppe ${i+1} löschen`} onClick={() => deleteGroup(i)} style={{ color: "var(--error)" }} />
                  </div>
                  <div className="tiles">
                    {g.names.map(name => (
                      <span key={name} className="tile" style={{ cursor: "default" }}>{name} <small>{tables.find(t => t.name === name)?.capacity || 0} Pl.</small></span>
                    ))}
                  </div>
                </div>
              ))}

              {showNewGroup ? (
                <div className="card highlight">
                  <div className="h-sm">Neue Gruppe</div>
                  <div className="field-hint">Mindestens zwei Tische antippen.</div>
                  <div className="tiles">
                    {tables.map(t => {
                      const isSelected = groupSelection.includes(t.name);
                      const isInOtherGroup = tablesInGroups.has(t.name);
                      return (
                        <button key={t.name} type="button" className="tile" aria-pressed={isSelected} disabled={isInOtherGroup} onClick={() => {
                          if (isSelected) setGroupSelection(groupSelection.filter(n => n !== t.name));
                          else setGroupSelection([...groupSelection, t.name]);
                        }}>
                          {t.name} <small>{t.capacity} Pl.</small>
                        </button>
                      );
                    })}
                  </div>
                  {groupSelection.length >= 2 && (
                    <div className="note ok">Zusammen {groupCapacity(groupSelection)} Plätze.</div>
                  )}
                  <label className="check">
                    <input type="checkbox" checked={newGroupOutdoor} onChange={e=>setNewGroupOutdoor(e.target.checked)} />
                    Außenbereich, wetterabhängig
                  </label>
                  <div className="field-hint" style={{ marginTop: -6 }}>Legt den Bereich Terrasse an. Bereiche kannst du später in den Einstellungen umbenennen und ergänzen.</div>
                  <div className="form-actions">
                    <Btn variant="ghost" onClick={() => { setShowNewGroup(false); setGroupSelection([]); setNewGroupOutdoor(false); }}>Abbrechen</Btn>
                    <Btn variant="primary" onClick={saveNewGroup} disabled={groupSelection.length < 2}>Gruppe anlegen</Btn>
                  </div>
                </div>
              ) : (
                <button type="button" className="add-row" onClick={() => setShowNewGroup(true)}><Icon name="plus" size={16} /> Neue Gruppe</button>
              )}

              {groups.length === 0 && !showNewGroup && (
                <p className="field-hint center">Optional. Du kannst Gruppen auch später in den Einstellungen anlegen.</p>
              )}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Öffnungszeiten</h1>
              <p className="app-sub">Buchungsseite, WhatsApp-Assistenz und Tischkarte richten sich danach.</p>
            </div>
            <div className="table">
              {DAYS.map((day, i) => (
                <div key={i} className="hours-row">
                  <span style={{ fontWeight: 600 }}>{day}</span>
                  <div className="hours-times">
                    {hours[i].closed ? (
                      <span className="muted">Geschlossen</span>
                    ) : (
                      <>
                        <input className="inp" type="time" aria-label={`${day}: öffnet um`} value={hours[i].open} onChange={e=>updateHours(i,"open",e.target.value)} />
                        <span className="muted">bis</span>
                        <input className="inp" type="time" aria-label={`${day}: schließt um`} value={hours[i].close} onChange={e=>updateHours(i,"close",e.target.value)} />
                      </>
                    )}
                  </div>
                  <label className="check" style={{ color: "var(--muted)" }}>
                    <input type="checkbox" checked={hours[i].closed} onChange={e=>updateHours(i,"closed",e.target.checked)} />
                    Ruhetag
                  </label>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Einstellungen</h1>
              <p className="app-sub">Beides kannst du später jederzeit ändern.</p>
            </div>
            <div className="form">
              <Field label="Aufenthaltsdauer pro Reservierung" htmlFor="ob-stay" hint="So lange bleibt ein Tisch nach der Reservierungszeit blockiert.">
                <select id="ob-stay" className="inp inp-lg" value={stayDuration} onChange={e=>setStayDuration(parseInt(e.target.value))}>
                  <option value={60}>1 Stunde</option>
                  <option value={90}>1,5 Stunden</option>
                  <option value={120}>2 Stunden</option>
                  <option value={150}>2,5 Stunden (Standard)</option>
                  <option value={180}>3 Stunden</option>
                  <option value={240}>4 Stunden</option>
                </select>
              </Field>
              <Field label="Großgruppen-Meldung ab" htmlFor="ob-large" hint="Ab dieser Personenzahl wird eine Anfrage nicht automatisch bestätigt, sondern wartet im Dashboard auf dich.">
                <select id="ob-large" className="inp inp-lg" value={largeGroupThreshold} onChange={e=>setLargeGroupThreshold(parseInt(e.target.value))}>
                  {[5,8,10,12,15,20,25,30].map(n=>(
                    <option key={n} value={n}>Ab {n} Personen</option>
                  ))}
                </select>
              </Field>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Eigene WhatsApp-Nummer</h1>
              <p className="app-sub">Du bekommst eine eigene österreichische WhatsApp-Business-Nummer, fertig eingerichtet. Trag Name und Telefonnummer ein, dann melde ich mich bei dir.</p>
            </div>
            <div className="form">
              {reqStatus === "sent" ? (
                <div className="note ok center" style={{ padding: "24px 20px" }}>
                  <span className="ok-mark" style={{ marginBottom: 10 }}><Icon name="check" size={22} /></span>
                  <div style={{ fontWeight: 600, fontSize: "var(--t-base)" }}>Anfrage ist angekommen.</div>
                  <div className="field-hint" style={{ marginTop: 4 }}>Ich melde mich innerhalb von 12 bis 24 Stunden und richte deine WhatsApp-Business-Nummer ein.</div>
                </div>
              ) : (
                <div className="card">
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ width: 40, height: 40, borderRadius: 10, background: "var(--whatsapp)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <Icon name="message" size={20} />
                    </span>
                    <div>
                      <div className="h-sm">Nummer anfordern</div>
                      <div className="field-hint">Einsatzbereit in 12 bis 24 Stunden.</div>
                    </div>
                  </div>
                  <input className="inp inp-lg" type="text" placeholder="Dein Name" aria-label="Dein Name" value={reqName} onChange={e=>{setReqName(e.target.value); if(reqStatus==="error")setReqStatus("idle");}} />
                  <input className="inp inp-lg" type="tel" placeholder="Deine Telefonnummer" aria-label="Deine Telefonnummer" value={reqPhone} onChange={e=>{setReqPhone(e.target.value); if(reqStatus==="error")setReqStatus("idle");}} />
                  {reqStatus === "error" && <div className="note error" role="alert">Bitte Name und Telefonnummer eingeben.</div>}
                  <Btn variant="primary" size="lg" block onClick={requestNumber} busy={reqStatus==="loading"} busyLabel="Wird gesendet">Anfrage absenden</Btn>
                </div>
              )}
              <label className="check" style={{ color: "var(--muted)" }}>
                <input type="checkbox" checked={skipWa} onChange={e=>setSkipWa(e.target.checked)} />
                Später einrichten, ich möchte zuerst das Dashboard kennenlernen
              </label>
            </div>
          </>
        )}

        {step === 6 && (
          <>
            <div className="app-head">
              <h1 className="app-title">Als App auf den Startbildschirm</h1>
              <p className="app-sub">Butlery läuft im Browser und lässt sich wie eine App installieren. So ist das Dashboard am Tresen immer einen Tipp entfernt.</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="card">
                <div className="h-sm">iPhone und iPad</div>
                <ol style={{ margin: 0, paddingLeft: 20, color: "var(--muted)", fontSize: "var(--t-md)", lineHeight: 1.7 }}>
                  <li>Safari öffnen und tablely.at/dashboard aufrufen</li>
                  <li>Teilen-Symbol antippen (Pfeil nach oben)</li>
                  <li>„Zum Home-Bildschirm“ wählen</li>
                  <li>Hinzufügen bestätigen</li>
                </ol>
              </div>
              <div className="card">
                <div className="h-sm">Android und Chrome</div>
                <ol style={{ margin: 0, paddingLeft: 20, color: "var(--muted)", fontSize: "var(--t-md)", lineHeight: 1.7 }}>
                  <li>Chrome öffnen und tablely.at/dashboard aufrufen</li>
                  <li>Drei Punkte oben rechts antippen</li>
                  <li>„Zum Startbildschirm hinzufügen“ wählen</li>
                  <li>Bestätigen</li>
                </ol>
              </div>
            </div>
          </>
        )}

        {error && <div className="note error" role="alert" style={{ marginTop: 16 }}>{error}</div>}

        <div className="form-actions" style={{ marginTop: 28, justifyContent: "space-between" }}>
          {step > 0 ? (
            <Btn variant="ghost" size="lg" onClick={()=>setStep(step-1)}>Zurück</Btn>
          ) : <span />}
          {step < STEPS.length - 1 ? (
            <Btn variant="primary" size="lg" onClick={()=>{
              if (step===0 && !restaurantName) { setError("Bitte den Namen des Restaurants eingeben."); return; }
              setError("");
              setStep(step+1);
            }}>Weiter</Btn>
          ) : (
            <Btn variant="primary" size="lg" onClick={handleFinish} busy={loading} busyLabel="Wird gespeichert">Einrichtung abschließen</Btn>
          )}
        </div>
      </div>
    </AppShell>
  );
}
