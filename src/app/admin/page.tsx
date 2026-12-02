"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import Toast, { useToast, errorText } from "@/components/Toast";
import AppShell from "@/components/AppShell";
import { Btn, Dialog, Icon, IconBtn, ListSkeleton, EmptyState, initials } from "@/components/DashboardUi";

const ADMIN_EMAIL = "michael@butlery.at";

type Restaurant = {
  id: string;
  name: string;
  email: string;
  phone: string;
  plan: string;
  trial_start: string;
  trial_days: number;
  is_blocked: boolean;
  created_at: string;
  whatsapp_phone_id: string | null;
  address?: string;
  slug?: string;
};

type NumberRequest = {
  id: string;
  restaurant_name: string;
  email: string;
  status: string;
  created_at: string;
};

const REQ_STATUS: Record<string, string> = { pending: "Ausstehend", in_progress: "In Bearbeitung", done: "Erledigt" };

export default function AdminPanel() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [numberRequests, setNumberRequests] = useState<NumberRequest[]>([]);
  const [tab, setTab] = useState<"overview"|"restaurants"|"numbers">("overview");
  const [search, setSearch] = useState("");
  const [filterPlan, setFilterPlan] = useState<"all"|"trial"|"active"|"expired">("all");
  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [loadError, setLoadError] = useState("");
  const { toast, showError, showSuccess, closeToast } = useToast();
  // Einmal pro Aufruf der Seite: die React-Compiler-Regel verbietet Date.now()
  // im Render, und auf die Minute kommt es bei Resttagen nicht an.
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    const supabase = createClient();
    setLoadError("");

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr) {
      console.error("Auth-Fehler:", authErr);
      setLoadError(errorText("Deine Sitzung konnte nicht geprüft werden.", authErr));
      setLoading(false);
      return;
    }
    if (!user || user.email !== ADMIN_EMAIL) {
      router.push("/dashboard");
      return;
    }
    const { data: rests, error: restErr } = await supabase.from("restaurants").select("*").order("created_at", { ascending: false });
    if (restErr) {
      console.error("Restaurants laden fehlgeschlagen:", restErr);
      setLoadError(errorText("Die Restaurants konnten nicht geladen werden.", restErr));
      setLoading(false);
      return;
    }
    setRestaurants(rests || []);

    // number_requests hat laut Schema-Notiz evtl. keine RLS-Policy — dann kommt
    // hier ein Fehler statt einer leeren Liste. Das muss sichtbar sein.
    const { data: reqs, error: reqErr } = await supabase.from("number_requests").select("*").order("created_at", { ascending: false });
    if (reqErr) {
      console.error("Nummern-Anfragen laden fehlgeschlagen:", reqErr);
      setLoadError(errorText("Die WhatsApp-Nummern-Anfragen konnten nicht geladen werden.", reqErr));
      setLoading(false);
      return;
    }
    setNumberRequests(reqs || []);
    setLoading(false);
  }, [router]);

  useEffect(() => { load(); }, [load]);

  async function toggleBlock(id: string, blocked: boolean) {
    const supabase = createClient();
    const { error } = await supabase.from("restaurants").update({ is_blocked: !blocked }).eq("id", id);
    if (error) {
      console.error("Sperrstatus ändern fehlgeschlagen:", error);
      showError(errorText(`Das Restaurant konnte nicht ${blocked ? "entsperrt" : "gesperrt"} werden.`, error));
      return;
    }
    setRestaurants(prev => prev.map(r => r.id === id ? { ...r, is_blocked: !blocked } : r));
    if (selectedRest?.id === id) setSelectedRest({ ...selectedRest, is_blocked: !blocked });
    showSuccess(blocked ? "Restaurant entsperrt." : "Restaurant gesperrt.");
  }

  async function updateNumberRequest(id: string, status: string) {
    const supabase = createClient();
    const { error } = await supabase.from("number_requests").update({ status }).eq("id", id);
    if (error) {
      console.error("Anfrage-Status ändern fehlgeschlagen:", error);
      showError(errorText("Der Status der Anfrage konnte nicht geändert werden.", error));
      return;
    }
    setNumberRequests(prev => prev.map(r => r.id === id ? { ...r, status } : r));
  }

  function daysLeft(r: Restaurant) {
    if (!r.trial_start) return 0;
    const start = new Date(r.trial_start);
    const days = r.trial_days || 30;
    return Math.max(0, days - Math.floor((now - start.getTime()) / 86400000));
  }

  const stats = {
    total: restaurants.length,
    trial: restaurants.filter(r => r.plan === "trial").length,
    active: restaurants.filter(r => r.plan !== "trial").length,
    expiringSoon: restaurants.filter(r => daysLeft(r) <= 5 && daysLeft(r) > 0).length,
    expired: restaurants.filter(r => daysLeft(r) === 0 && r.plan === "trial").length,
    pendingNumbers: numberRequests.filter(r => r.status === "pending").length,
    noWhatsApp: restaurants.filter(r => !r.whatsapp_phone_id).length,
  };

  // Filtered restaurants
  const filtered = restaurants.filter(r => {
    const matchSearch = !search ||
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase()) ||
      r.phone?.toLowerCase().includes(search.toLowerCase());

    const matchPlan = filterPlan === "all" ||
      (filterPlan === "trial" && r.plan === "trial") ||
      (filterPlan === "active" && r.plan !== "trial") ||
      (filterPlan === "expired" && daysLeft(r) === 0 && r.plan === "trial");

    return matchSearch && matchPlan;
  });

  const planText = (r: Restaurant) => r.plan === "trial" ? `Test, ${daysLeft(r)} Tage` : "Aktiv";
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) => new Date(d).toLocaleDateString("de-AT", opts);

  const RestRow = ({ r, right }: { r: Restaurant; right?: React.ReactNode }) => (
    <div className="row" role="button" tabIndex={0} onClick={() => setSelectedRest(r)} onKeyDown={e => { if (e.key === "Enter") setSelectedRest(r); }} style={{ gridTemplateColumns: "40px minmax(0,1fr) auto auto", minHeight: 56 }}>
      <span className="avatar">{initials(r.name)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="row-name ellipsis">{r.name}{r.is_blocked && <span className="badge" style={{ marginLeft: 8, color: "var(--error)" }}>Gesperrt</span>}</div>
        <div className="row-meta ellipsis">{r.email}{r.phone ? ` · ${r.phone}` : ""}</div>
      </div>
      <div className="row-cell" style={{ textAlign: "right" }}>
        <span className={`status ${r.plan === "trial" ? (daysLeft(r) <= 2 ? "status-cancel" : "status-pending") : "status-ok"}`}>{planText(r)}</span>
        <div className="row-meta">{r.whatsapp_phone_id ? "WhatsApp verbunden" : "ohne WhatsApp"} · seit {fmt(r.created_at, { day: "numeric", month: "short" })}</div>
      </div>
      {right ?? <IconBtn name="chevron-right" label="Details" tabIndex={-1} onClick={e => { e.stopPropagation(); setSelectedRest(r); }} />}
    </div>
  );

  const headerRight = <a className="link" href="/dashboard" style={{ color: "var(--muted)" }}>Zum Dashboard</a>;

  if (loading) return (
    <AppShell width="lg" plain right={headerRight}>
      <div className="app-card"><ListSkeleton rows={6} /></div>
    </AppShell>
  );

  if (loadError) return (
    <AppShell width="sm" right={headerRight}>
      <div className="app-card center" role="alert">
        <span className="warn-mark"><Icon name="warning" size={22} /></span>
        <h1 className="app-title">Admin-Daten konnten nicht geladen werden</h1>
        <p className="app-sub">{loadError}</p>
        <div style={{ marginTop: 20 }}><Btn variant="primary" onClick={() => { setLoading(true); load(); }}>Erneut versuchen</Btn></div>
      </div>
    </AppShell>
  );

  return (
    <AppShell width="lg" plain right={headerRight}>
      <Toast toast={toast} onClose={closeToast}/>

      <div style={{ marginBottom: 20 }}>
        <h1 className="app-title">Admin</h1>
        <p className="app-sub">{stats.total} Restaurants · {stats.pendingNumbers} offene Nummern-Anfragen · {stats.expiringSoon} Tests laufen bald ab</p>
      </div>

      <div className="app-card">
        <div className="stats">
          {[
            ["Restaurants gesamt", stats.total, ""],
            ["Im Test", stats.trial, `${stats.expiringSoon} laufen in 5 Tagen ab`],
            ["Zahlende Kunden", stats.active, `${Math.round((stats.active / Math.max(stats.total, 1)) * 100)} % der Konten`],
            ["Offene Nummern-Anfragen", stats.pendingNumbers, "WhatsApp Business"],
            ["Abgelaufene Tests", stats.expired, ""],
            ["Ohne WhatsApp", stats.noWhatsApp, "noch nicht verbunden"],
          ].map(([l, v, sub]) => (
            <div key={l as string} className="stat" style={{ flexBasis: 120, marginRight: 16, paddingRight: 16 }}>
              <div className="stat-label">{l}</div>
              <div className="stat-value num">{v}</div>
              {sub ? <div className="stat-sub">{sub}</div> : null}
            </div>
          ))}
        </div>

        <div className="toolbar">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab==="overview"} onClick={()=>setTab("overview")}>Übersicht</button>
            <button type="button" role="tab" aria-selected={tab==="restaurants"} onClick={()=>setTab("restaurants")}>Restaurants<span className="count num">{stats.total}</span></button>
            <button type="button" role="tab" aria-selected={tab==="numbers"} onClick={()=>setTab("numbers")}>Nummern-Anfragen{stats.pendingNumbers > 0 && <span className="count-pill num" style={{ marginLeft: 6 }}>{stats.pendingNumbers}</span>}</button>
          </div>
          {tab === "restaurants" && (
            <div className="toolbar-right">
              <div className="search">
                <Icon name="search" />
                <input className="inp" type="search" placeholder="Name, E-Mail oder Telefon" aria-label="Suchen" value={search} onChange={e=>setSearch(e.target.value)} />
              </div>
              <select className="inp" aria-label="Filter" value={filterPlan} onChange={e=>setFilterPlan(e.target.value as "all"|"trial"|"active"|"expired")}>
                <option value="all">Alle ({stats.total})</option>
                <option value="trial">Im Test ({stats.trial})</option>
                <option value="active">Aktiv ({stats.active})</option>
                <option value="expired">Abgelaufen ({stats.expired})</option>
              </select>
            </div>
          )}
        </div>

        {tab === "overview" && (
          <div className="db-grid" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gridTemplateAreas: "'list side' 'side2 side2'" }}>
            <section className="area-list">
              <div className="side-head"><span className="side-title">Tests laufen bald ab {stats.expiringSoon > 0 && <span className="count-pill num">{stats.expiringSoon}</span>}</span></div>
              {restaurants.filter(r=>daysLeft(r)<=5&&daysLeft(r)>0).length === 0
                ? <div className="side-empty">Kein Test läuft in den nächsten fünf Tagen ab.</div>
                : restaurants.filter(r=>daysLeft(r)<=5&&daysLeft(r)>0).map(r => <RestRow key={r.id} r={r} />)}
            </section>
            <section className="area-side">
              <div className="side-head"><span className="side-title">Offene Nummern-Anfragen {stats.pendingNumbers > 0 && <span className="count-pill num">{stats.pendingNumbers}</span>}</span></div>
              {numberRequests.filter(r=>r.status==="pending").length === 0
                ? <div className="side-empty">Keine offenen Anfragen.</div>
                : numberRequests.filter(r=>r.status==="pending").map(r => (
                  <div key={r.id} className="task" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="avatar">{initials(r.restaurant_name)}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="task-title ellipsis">{r.restaurant_name}</div>
                      <div className="task-text ellipsis">{r.email}</div>
                    </div>
                    <Btn variant="secondary" onClick={()=>updateNumberRequest(r.id,"done")}>Erledigt</Btn>
                  </div>
                ))}
            </section>
            <section className="area-side2">
              <div className="side-head">
                <span className="side-title">Letzte Registrierungen</span>
                <Btn variant="ghost" onClick={()=>setTab("restaurants")}>Alle zeigen</Btn>
              </div>
              {restaurants.length === 0 ? <div className="side-empty">Noch keine Restaurants.</div> : restaurants.slice(0,5).map(r => <RestRow key={r.id} r={r} />)}
            </section>
          </div>
        )}

        {tab === "restaurants" && (
          <div className="list">
            {filtered.length === 0 ? (
              <EmptyState title="Keine Restaurants gefunden" text="Suche oder Filter anpassen." action={<Btn variant="secondary" onClick={() => { setSearch(""); setFilterPlan("all"); }}>Zurücksetzen</Btn>} />
            ) : filtered.map(r => (
              <RestRow key={r.id} r={r} right={
                <Btn variant={r.is_blocked ? "secondary" : "danger"} onClick={e=>{e.stopPropagation();toggleBlock(r.id,r.is_blocked);}}>{r.is_blocked ? "Entsperren" : "Sperren"}</Btn>
              } />
            ))}
          </div>
        )}

        {tab === "numbers" && (
          <div className="table">
            <div className="tr th" style={{ gridTemplateColumns: "minmax(0,1fr) 220px 110px 170px" }}>
              <div>Restaurant</div><div>E-Mail</div><div>Datum</div><div>Status</div>
            </div>
            {numberRequests.length === 0 ? (
              <EmptyState title="Noch keine Anfragen" />
            ) : numberRequests.map(r => (
              <div key={r.id} className="tr" style={{ gridTemplateColumns: "minmax(0,1fr) 220px 110px 170px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span className="avatar">{initials(r.restaurant_name)}</span>
                  <span className="row-name ellipsis">{r.restaurant_name}</span>
                </div>
                <div className="row-meta ellipsis">{r.email}</div>
                <div className="row-cell num">{fmt(r.created_at)}</div>
                <select className="inp" aria-label="Status" value={r.status} onChange={e=>updateNumberRequest(r.id,e.target.value)}>
                  {Object.entries(REQ_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedRest && (
        <Dialog
          title={selectedRest.name}
          text={selectedRest.email}
          onClose={()=>setSelectedRest(null)}
          footer={
            <>
              <Btn variant={selectedRest.is_blocked ? "secondary" : "danger"} onClick={()=>toggleBlock(selectedRest.id,selectedRest.is_blocked)}>{selectedRest.is_blocked ? "Entsperren" : "Restaurant sperren"}</Btn>
              <span className="spacer" />
              {selectedRest.slug && <a className="btn btn-secondary" href={`/book/${selectedRest.slug}`} target="_blank" rel="noopener noreferrer">Buchungsseite</a>}
              <Btn variant="dark" onClick={()=>setSelectedRest(null)}>Schließen</Btn>
            </>
          }
        >
          <div className="kv">
            <div>Plan</div><div>{planText(selectedRest)}</div>
            <div>WhatsApp</div><div>{selectedRest.whatsapp_phone_id ? "Verbunden" : <span className="muted">Nicht verbunden</span>}</div>
            <div>Telefon</div><div className="num">{selectedRest.phone || <span className="muted">Keine Angabe</span>}</div>
            <div>Registriert</div><div className="num">{fmt(selectedRest.created_at)}</div>
            {selectedRest.address && <><div>Adresse</div><div>{selectedRest.address}</div></>}
            {selectedRest.is_blocked && <><div>Status</div><div style={{ color: "var(--error)" }}>Gesperrt</div></>}
          </div>
        </Dialog>
      )}
    </AppShell>
  );
}
