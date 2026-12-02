"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase";
import Toast, { useToast, errorText } from "@/components/Toast";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import { inter } from "@/lib/fonts";
import { Btn, Dialog, Field, Icon, StatusText, Channel } from "@/components/DashboardUi";

const DEMO_SLUG = "alpengasthof-";
const WA_NUMBER = "+43 670 554 0779";
const WA_LINK = "https://wa.me/436705540779?text=Hallo!%20Ich%20m%C3%B6chte%20einen%20Tisch%20reservieren.";

type Reservation = {
  id: string;
  restaurant_id: string;
  guest_name: string;
  guest_phone: string | null;
  party_size: number;
  date: string;
  time: string;
  status: string;
  channel: string;
  notes: string | null;
  table_id: string | null;
};

type Table = { id: string; name: string; capacity: number; };

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function minutesToTime(m: number) {
  return `${Math.floor(m/60).toString().padStart(2,"0")}:${(m%60).toString().padStart(2,"0")}`;
}

export default function DemoPage() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [restaurantObj, setRestaurantObj] = useState<{id:string;name:string;slug:string;stay_duration?:number}|null>(null);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split("T")[0]);
  const [filterChannel, setFilterChannel] = useState("all");
  const [view, setView] = useState<"list"|"tables">("list");
  const [showWalkin, setShowWalkin] = useState(false);
  const [walkinName, setWalkinName] = useState("");
  const [walkinParty, setWalkinParty] = useState("2");
  const [walkinDate, setWalkinDate] = useState(new Date().toISOString().split("T")[0]);
  const [walkinTime, setWalkinTime] = useState("19:00");
  const [suggestedTable, setSuggestedTable] = useState<Table|null|undefined>(undefined);
  const [savingWalkin, setSavingWalkin] = useState(false);
  const [loadError, setLoadError] = useState("");
  const { toast, showError, showSuccess, closeToast } = useToast();

  const stayDuration = restaurantObj?.stay_duration || 150;

  // Kein setLoadError("") am Anfang: das waere ein synchrones setState direkt
  // im Effect. Zurueckgesetzt wird beim Retry-Klick.
  const loadData = useCallback(async () => {
    const supabase = createClient();

    const { data: rest, error: restErr } = await supabase.from("restaurants").select("*").eq("slug", DEMO_SLUG).single();
    // Frueher wurde hier nur "return" gemacht — die Demo blieb dann ewig im Spinner.
    if (restErr || !rest) {
      console.error("Demo-Restaurant laden fehlgeschlagen:", restErr);
      setLoadError(errorText("Die Demo-Daten konnten nicht geladen werden.", restErr));
      setLoading(false);
      return;
    }
    setRestaurantId(rest.id);
    setRestaurantName(rest.name);
    setRestaurantObj(rest);

    const { data: res, error: resErr } = await supabase.from("reservations").select("*")
      .eq("restaurant_id", rest.id).order("date").order("time");
    if (resErr) {
      console.error("Demo-Reservierungen laden fehlgeschlagen:", resErr);
      setLoadError(errorText("Die Reservierungen der Demo konnten nicht geladen werden.", resErr));
      setLoading(false);
      return;
    }
    setReservations(res || []);

    const { data: tbls, error: tblErr } = await supabase.from("tables").select("*")
      .eq("restaurant_id", rest.id).order("name");
    if (tblErr) {
      console.error("Demo-Tische laden fehlgeschlagen:", tblErr);
      setLoadError(errorText("Die Tische der Demo konnten nicht geladen werden.", tblErr));
      setLoading(false);
      return;
    }
    setTables(tbls || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!restaurantId) return;
    const supabase = createClient();
    const ch = supabase.channel("demo-live")
      .on("postgres_changes", {event:"INSERT",schema:"public",table:"reservations"}, (payload) => {
        const r = payload.new as Reservation;
        if (r.restaurant_id !== restaurantId) return;
        setReservations(prev => [r, ...prev]);
      })
      .on("postgres_changes", {event:"UPDATE",schema:"public",table:"reservations"}, (payload) => {
        const r = payload.new as Reservation;
        if (r.restaurant_id !== restaurantId) return;
        setReservations(prev => prev.map(x => x.id===r.id ? r : x));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurantId]);

  async function updateStatus(id: string, status: string) {
    const supabase = createClient();
    const { error } = await supabase.from("reservations").update({ status }).eq("id", id);
    if (error) {
      console.error("Status ändern fehlgeschlagen:", error);
      showError(errorText("Der Status konnte nicht geändert werden.", error));
      return;
    }
    setReservations(prev => prev.map(r => r.id===id ? {...r, status} : r));
  }

  function suggestTable() {
    const party = parseInt(walkinParty);
    const resOnDay = reservations.filter(r => r.date===walkinDate && r.status!=="cancelled");
    const walkinMins = timeToMinutes(walkinTime);
    const freeTables = tables.filter(t => {
      if (t.capacity < party) return false;
      const occupied = resOnDay.some(r => {
        if (r.table_id !== t.id) return false;
        const start = timeToMinutes(r.time);
        const end = start + stayDuration;
        return walkinMins < end && walkinMins + stayDuration > start;
      });
      return !occupied;
    }).sort((a,b) => a.capacity - b.capacity);
    setSuggestedTable(freeTables[0] || null);
  }

  async function saveWalkin(tableId?: string) {
    if (!walkinName || !restaurantId) return;
    setSavingWalkin(true);
    const supabase = createClient();
    const { error } = await supabase.from("reservations").insert([{
      restaurant_id: restaurantId,
      guest_name: walkinName,
      party_size: parseInt(walkinParty),
      date: walkinDate,
      time: walkinTime,
      table_id: tableId || suggestedTable?.id || null,
      channel: "walkin",
      status: "confirmed",
    }]);
    if (error) {
      console.error("Walk-in speichern fehlgeschlagen:", error);
      showError(errorText("Der Walk-in konnte nicht gespeichert werden.", error));
      setSavingWalkin(false);
      return;
    }
    await loadData();
    showSuccess(`${walkinName} wurde eingetragen.`);
    setShowWalkin(false);
    setSuggestedTable(undefined);
    setWalkinName("");
    setSavingWalkin(false);
  }

  const today = new Date().toISOString().split("T")[0];
  const todayRes = reservations.filter(r => r.date===today);
  const filteredRes = reservations.filter(r => {
    const matchDate = r.date===filterDate;
    const matchChannel = filterChannel==="all" || r.channel===filterChannel;
    return matchDate && matchChannel;
  });

  const stats = {
    heute: todayRes.length,
    whatsapp: todayRes.filter(r=>r.channel==="whatsapp").length,
    online: todayRes.filter(r=>r.channel==="online").length,
    walkin: todayRes.filter(r=>r.channel==="walkin").length,
    pending: reservations.filter(r=>r.status==="pending").length,
  };

  const closeWalkin = () => { setShowWalkin(false); setSuggestedTable(undefined); };

  return (
    <PageShell current="/demo">
      <Toast toast={toast} onClose={closeToast}/>

      <div className="s-wrap">
        <header className="s-hero s-center">
          <span className="s-pill"><i/>Interaktive Demo</span>
          <h1 className="s-h1" style={{ marginTop: 18 }}>Buch oben, sieh es sofort unten.</h1>
          <p className="s-lead" style={{ margin: "20px auto 0" }}>Reserviere auf dem iPhone oder per WhatsApp. Die Buchung erscheint im selben Moment im Dashboard auf dem iPad, so wie bei einem echten Restaurant.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 28 }}>
            <a href={WA_LINK} target="_blank" rel="noopener noreferrer" className="s-btn s-btn-primary" style={{ background: "var(--whatsapp)" }}>
              Per WhatsApp testen, {WA_NUMBER}
            </a>
            <a href="#iphone" className="s-btn s-btn-ghost">Oder unten auf dem iPhone buchen</a>
          </div>
        </header>
      </div>

      {/* SCHRITT 1: iPhone mit der echten Buchungsseite */}
      <section className="s-sec tight" id="iphone">
        <div className="s-wrap">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 28 }}>
            <span className="s-stepnum">1</span>
            <div>
              <div style={{ fontSize: 15.5, fontWeight: 600 }}>Gast bucht eine Reservierung</div>
              <div className="s-small">Genau so, wie deine Gäste es machen.</div>
            </div>
          </div>
          <div className="s-phone">
            <div className="s-phone-body">
              <div className="s-phone-island" aria-hidden="true" />
              <div className="s-phone-screen">
                <iframe
                  src={`/book/${DEMO_SLUG}`}
                  style={{ width: "393px", height: "852px", border: "none", transform: "translateY(34px) scale(0.814)", transformOrigin: "top left" }}
                  title="Butlery Buchungsseite"
                />
              </div>
            </div>
          </div>
          <div className="s-center" style={{ padding: "36px 0 8px" }}>
            <div className="s-small">Die Buchung erscheint sofort im Dashboard</div>
            <svg width="22" height="40" viewBox="0 0 22 40" fill="none" aria-hidden="true" style={{ marginTop: 8 }}><path d="M11 2v32M4 28l7 7 7-7" stroke="var(--orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
        </div>
      </section>

      {/* SCHRITT 2: iPad mit dem Dashboard */}
      <section className="s-sec tight" style={{ paddingTop: 0 }}>
        <div className="s-wrap">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 28 }}>
            <span className="s-stepnum">2</span>
            <div>
              <div style={{ fontSize: 15.5, fontWeight: 600 }}>Das Restaurant verwaltet alles hier</div>
              <div className="s-small">Dieselbe Oberfläche wie im echten Dashboard, mit echten Daten der Demo.</div>
            </div>
          </div>

          <div className="s-tablet">
            <div className="s-tablet-body">
              <div className="s-tablet-screen">
                <div className={`db ${inter.variable}`} style={{ minHeight: 0, display: "flex", width: "100%" }}>
                  {/* Schmale Leiste wie im Dashboard, hier nicht fixiert */}
                  <div style={{ width: 72, flexShrink: 0, borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 0", gap: 6 }}>
                    <img src="/butlery-mark.png" width={353} height={353} alt="" style={{ width: 28, height: 28, marginBottom: 8 }} />
                    {[["today","Heute",true],["plus","Neu",false],["settings","Einstellen",false]].map(([ic,l,a]) => (
                      <div key={l as string} style={{ width: 60, height: 50, borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, fontSize: 10, fontWeight: 500, background: a ? "var(--paper-alt)" : "transparent", color: a ? "var(--dark)" : "var(--muted)" }}>
                        <Icon name={ic as "today"} size={18} />{l as string}
                      </div>
                    ))}
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <div className="db-head" style={{ position: "static", minHeight: 52, padding: "8px 18px" }}>
                      <div>
                        <div className="db-title" style={{ fontSize: 16 }}>Heute</div>
                        <div className="db-subtitle" style={{ fontSize: 12 }}>{new Date().toLocaleDateString("de-AT",{weekday:"long",day:"numeric",month:"long"})} · {restaurantName || "Demo"}</div>
                      </div>
                      <div className="db-head-actions">
                        <span className="badge">Demo, Echtzeit</span>
                        <Btn variant="primary" onClick={()=>setShowWalkin(true)}><Icon name="plus" /> Walk-in</Btn>
                      </div>
                    </div>

                    <div style={{ padding: "14px 18px 0", overflowY: "auto", flex: 1 }}>
                      {loading ? (
                        <div className="sk-rows">{[0,1,2,3].map(i => <div key={i} className="sk-row"><div className="sk" style={{height:14,width:44}}/><div className="sk" style={{height:14,width:"60%"}}/><div className="sk" style={{height:14,width:80,justifySelf:"end"}}/></div>)}</div>
                      ) : loadError ? (
                        <div className="empty">
                          <div className="empty-title">Demo gerade nicht verfügbar</div>
                          <div className="empty-text">{loadError}</div>
                          <Btn variant="primary" onClick={() => { setLoadError(""); setLoading(true); loadData(); }}>Erneut versuchen</Btn>
                        </div>
                      ) : (
                        <>
                          <div className="stats" style={{ marginBottom: 16 }}>
                            {[["Reservierungen heute", stats.heute], ["WhatsApp", stats.whatsapp], ["Online", stats.online], ["Walk-in", stats.walkin], ["Offene Anfragen", stats.pending]].map(([l, v]) => (
                              <div key={l as string} className="stat" style={{ padding: "0 16px 12px 0", marginRight: 16, flexBasis: 120 }}>
                                <div className="stat-label">{l}</div>
                                <div className="stat-value num">{v}</div>
                              </div>
                            ))}
                          </div>

                          <div className="toolbar" style={{ marginBottom: 10 }}>
                            <div className="tabs" role="tablist">
                              <button type="button" role="tab" aria-selected={view==="list"} onClick={()=>setView("list")}>Liste<span className="count num">{filteredRes.length}</span></button>
                              <button type="button" role="tab" aria-selected={view==="tables"} onClick={()=>setView("tables")}>Tischkarte</button>
                            </div>
                            <div className="toolbar-right">
                              <input type="date" className="inp num" aria-label="Datum" value={filterDate} onChange={e=>setFilterDate(e.target.value)} style={{ width: "auto" }} />
                              <select className="inp" aria-label="Kanal" value={filterChannel} onChange={e=>setFilterChannel(e.target.value)}>
                                {[["all","Alle Kanäle"],["online","Online"],["whatsapp","WhatsApp"],["phone","Telefon"],["walkin","Walk-in"]].map(([k,l]) => <option key={k} value={k}>{l}</option>)}
                              </select>
                            </div>
                          </div>

                          {view === "list" && (
                            <div className="list">
                              <div className="list-head" aria-hidden="true">
                                <div>Zeit</div><div>Gast</div><div className="hide-m num">Pers.</div><div className="hide-m">Tisch</div><div className="hide-m">Kanal</div><div>Status</div><div />
                              </div>
                              {filteredRes.length === 0 ? (
                                <div className="empty">
                                  <div className="empty-title">Noch keine Reservierungen an diesem Tag</div>
                                  <div className="empty-text">Mach oben auf dem iPhone eine Buchung, sie erscheint hier sofort.</div>
                                </div>
                              ) : filteredRes.map(r => (
                                <div key={r.id} className="row" style={{ cursor: "default" }}>
                                  <div className="row-time num">{r.time.slice(0,5)}</div>
                                  <div style={{ minWidth: 0 }}>
                                    <div className="row-name ellipsis">{r.guest_name}</div>
                                    <div className="row-meta ellipsis"><span className="only-m">{r.party_size} Pers. · </span>{r.guest_phone || ""}</div>
                                  </div>
                                  <div className="row-cell num hide-m">{r.party_size}</div>
                                  <div className="row-cell hide-m ellipsis">{tables.find(t => t.id === r.table_id)?.name || <span className="muted">kein Tisch</span>}</div>
                                  <div className="row-cell hide-m"><Channel channel={r.channel} /></div>
                                  <div><StatusText status={r.status} /></div>
                                  <div className="row-actions">
                                    <select className="inp" aria-label="Status ändern" value={r.status} onChange={e=>updateStatus(r.id, e.target.value)} style={{ width: "auto", height: 32, fontSize: 12 }}>
                                      <option value="confirmed">Bestätigt</option>
                                      <option value="pending">Ausstehend</option>
                                      <option value="cancelled">Storniert</option>
                                      <option value="completed">Abgeschlossen</option>
                                    </select>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {view === "tables" && (
                            <div className="tk">
                              {tables.length === 0 ? (
                                <div className="empty"><div className="empty-title">Noch keine Tische angelegt</div></div>
                              ) : (
                                <>
                                  <div className="tk-axis">
                                    <div className="tk-axis-label">Tisch</div>
                                    <div className="tk-axis-ticks" aria-hidden="true">
                                      {["12:00","14:00","16:00","18:00","20:00","22:00"].map((h,i)=>(
                                        <div key={h} className="tk-tick" style={{ left: `${(i/5)*100}%` }}><span className="num">{h}</span></div>
                                      ))}
                                    </div>
                                  </div>
                                  {tables.map(table => {
                                    const tableRes = filteredRes.filter(r=>r.table_id===table.id && r.status !== "cancelled");
                                    return (
                                      <div key={table.id} className="tk-row">
                                        <div className="tk-table"><div className="tk-table-name">{table.name}</div><div className="tk-table-meta">{table.capacity} Plätze</div></div>
                                        <div className={`tk-lane${tableRes.length ? " busy" : ""}`}>
                                          {[1,2,3,4,5].map(i => <div key={i} className="tk-grid" style={{ left: `${(i/5)*100}%` }} aria-hidden="true" />)}
                                          {tableRes.map(r=>{
                                            const startMins=timeToMinutes(r.time)-12*60;
                                            const totalMins=10*60;
                                            const left=Math.max(0,(startMins/totalMins)*100);
                                            const width=Math.min((stayDuration/totalMins)*100,100-left);
                                            if (width <= 0) return null;
                                            return (
                                              <div key={r.id} className={`tk-block ${r.status}`} title={`${r.guest_name} · ${r.time.slice(0,5)} Uhr`} style={{ left: `${left}%`, width: `${width}%` }}>
                                                <span className="tk-block-name ellipsis">{r.guest_name}</span>
                                                <span className="tk-block-meta num">{r.party_size} P.</span>
                                              </div>
                                            );
                                          })}
                                          {tableRes.length === 0 && <span className="tk-free">frei</span>}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WALK-IN DIALOG (Dashboard-Bausteine, deshalb im .db-Rahmen) */}
      {showWalkin && (
        <div className={`db ${inter.variable}`} style={{ minHeight: 0 }}>
          <Dialog
            title="Walk-in eintragen"
            text="So trägt das Restaurant Gäste ein, die ohne Reservierung kommen."
            onClose={closeWalkin}
            footer={
              <>
                <Btn variant="ghost" onClick={closeWalkin}>Abbrechen</Btn>
                {suggestedTable && (
                  <Btn variant="primary" onClick={()=>saveWalkin(suggestedTable.id)} disabled={!walkinName} busy={savingWalkin} busyLabel="Wird gespeichert">Eintragen, {suggestedTable.name}</Btn>
                )}
              </>
            }
          >
            <Field label="Name des Gastes" htmlFor="dw-name">
              <input id="dw-name" className="inp inp-lg" value={walkinName} onChange={e=>setWalkinName(e.target.value)} placeholder="Nachname reicht" />
            </Field>
            <div className="form-grid-3">
              <Field label="Personen" htmlFor="dw-party">
                <select id="dw-party" className="inp inp-lg num" value={walkinParty} onChange={e=>{setWalkinParty(e.target.value); setSuggestedTable(undefined);}}>
                  {[1,2,3,4,5,6,7,8,10,12,15,20].map(n=><option key={n} value={n}>{n}</option>)}
                </select>
              </Field>
              <Field label="Datum" htmlFor="dw-date">
                <input id="dw-date" className="inp inp-lg num" type="date" value={walkinDate} onChange={e=>{setWalkinDate(e.target.value); setSuggestedTable(undefined);}} />
              </Field>
              <Field label="Uhrzeit" htmlFor="dw-time">
                <input id="dw-time" className="inp inp-lg num" type="time" value={walkinTime} onChange={e=>{setWalkinTime(e.target.value); setSuggestedTable(undefined);}} />
              </Field>
            </div>
            <Btn variant="secondary" block onClick={suggestTable}><Icon name="search" /> Freien Tisch suchen</Btn>
            {suggestedTable !== undefined && (
              suggestedTable ? (
                <div className="note ok"><strong>{suggestedTable.name}</strong> ist frei ({suggestedTable.capacity} Plätze), {walkinTime} bis {minutesToTime(timeToMinutes(walkinTime)+stayDuration)} Uhr.</div>
              ) : (
                <div className="note attention">Kein passender Tisch für {walkinParty} Personen um {walkinTime} Uhr. Andere Uhrzeit wählen.</div>
              )
            )}
          </Dialog>
        </div>
      )}

      <section className="s-sec dark">
        <div className="s-wrap text s-center">
          <h2 className="s-h2">Das willst du für dein Restaurant.</h2>
          <p className="s-lead" style={{ margin: "16px auto 28px" }}>Kostenlos testen, ohne Kreditkarte, monatlich kündbar. Das aktuelle Angebot steht auf der Startseite.</p>
          <Link href="/#cta" className="s-btn s-btn-primary">Jetzt kostenlos testen</Link>
        </div>
      </section>
    </PageShell>
  );
}
