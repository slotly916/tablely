"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import Toast, { useToast, errorText } from "@/components/Toast";
import WeatherPanel from "@/components/WeatherPanel";
import DashboardShell from "@/components/DashboardShell";
import {
  Btn, IconBtn, Icon, Field, Dialog, ConfirmDialog, type ConfirmState,
  StatusText, Channel, channelLabel, DevBadge, ListSkeleton, EmptyState, ErrorPage,
  fmtDateLong, fmtDateShort, persons, todayLocal, shiftDate,
} from "@/components/DashboardUi";
import { BUFFER_CHANNEL, bufferReservationsOn, isBufferReservation, tableIdsOf } from "@/lib/weatherBuffer";
import { timeToMinutes, minutesToTime, reservedTableIds, isTableOccupied, suggestTables, capacityOf, tableNames } from "@/lib/tables";

type Reservation = {
  id: string;
  restaurant_id: string;
  guest_name: string;
  guest_phone: string | null;
  guest_email: string | null;
  party_size: number;
  date: string;
  time: string;
  status: string;
  channel: string;
  notes: string | null;
  table_id: string | null;
  table_ids: string[] | null;
  has_pet?: boolean | null;
};

type Table = {
  id: string;
  name: string;
  capacity: number;
  combinable_with: string[];
  is_outdoor?: boolean | null;
};

type OpeningHour = {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
};

type Restaurant = {
  id: string;
  name: string;
  slug: string;
  stay_duration?: number;
  large_group_threshold?: number;
};

const CHANNELS = [
  { key: "all", label: "Alle Kanäle" },
  { key: "online", label: "Online" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Telefon" },
  { key: "walkin", label: "Walk-in" },
  { key: "pending", label: "Nur ausstehende" },
];

type Phase = "past" | "now" | "next";

export default function Dashboard() {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [openingHours, setOpeningHours] = useState<OpeningHour[]>([]);
  const [removingBuffer, setRemovingBuffer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const { toast, showError, showSuccess, closeToast } = useToast();
  const [view, setView] = useState<"list"|"tables">("list");
  const [filterChannel, setFilterChannel] = useState("all");
  const [search, setSearch] = useState("");
  const [filterDate, setFilterDate] = useState(todayLocal());
  // Walk-in
  const [showWalkin, setShowWalkin] = useState(false);
  const [walkinParty, setWalkinParty] = useState("2");
  const [walkinDate, setWalkinDate] = useState(todayLocal());
  const [walkinTime, setWalkinTime] = useState(() => minutesToTime(Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15));
  const [walkinPhone, setWalkinPhone] = useState("");
  const [walkinName, setWalkinName] = useState("");
  // null = Vorschlag verwenden, [] = bewusst ohne Tisch, sonst eigene Auswahl.
  const [walkinChoice, setWalkinChoice] = useState<string[] | null>(null);
  const [savingWalkin, setSavingWalkin] = useState(false);
  // Details
  const [selectedRes, setSelectedRes] = useState<Reservation | null>(null);
  const [assignIds, setAssignIds] = useState<string[] | null>(null);
  const [savingAssign, setSavingAssign] = useState(false);
  const [newPendingRes, setNewPendingRes] = useState<Reservation | null>(null);
  const [cancelledNotice, setCancelledRes] = useState<Reservation | null>(null);
  const [confirmingRes, setConfirmingRes] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  // Wetter rechts: ein- und ausklappbar, Entscheidung wird gemerkt.
  const [showWeather, setShowWeather] = useState(true);
  useEffect(() => {
    try { if (localStorage.getItem("butlery_weather_rail") === "0") setShowWeather(false); } catch {}
  }, []);
  function toggleWeather() {
    setShowWeather(v => {
      const next = !v;
      try { localStorage.setItem("butlery_weather_rail", next ? "1" : "0"); } catch {}
      return next;
    });
  }
  // Minute-Takt fuer "jetzt" (Gruppen, Naechste Ankunft, Jetzt-Linie).
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 60000);
    return () => clearInterval(t);
  }, []);

  const stayDuration = restaurant?.stay_duration || 150;
  const largeThreshold = restaurant?.large_group_threshold || 15;

  // Auto-complete reservations
  useEffect(() => {
    const interval = setInterval(async () => {
      const now = new Date();
      const todayStr = todayLocal();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const supabase = createClient();
      reservations.forEach(async (r) => {
        if (r.status !== "confirmed") return;
        // Schlechtwetter-Puffer nie automatisch abschliessen — er soll den
        // ganzen Tag blockieren bis er bewusst aufgehoben wird.
        if (isBufferReservation(r)) return;
        if (r.date !== todayStr) return;
        const resMins = timeToMinutes(r.time);
        const endMins = resMins + (restaurant?.stay_duration || 150);
        if (nowMins >= endMins) {
          const { error } = await supabase.from("reservations").update({ status: "completed" }).eq("id", r.id);
          if (error) {
            console.error("Auto-Abschluss fehlgeschlagen:", error);
            showError(errorText(`${r.guest_name} konnte nicht automatisch auf abgeschlossen gesetzt werden.`, error));
            return;
          }
          setReservations(prev => prev.map(x => x.id === r.id ? {...x, status: "completed"} : x));
        }
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [reservations, restaurant, showError]);

  const loadData = useCallback(async () => {
    const supabase = createClient();
    setLoadError("");

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr) {
      console.error("Auth-Fehler:", authErr);
      setLoadError(errorText("Deine Sitzung konnte nicht geprüft werden.", authErr));
      setLoading(false);
      return;
    }
    if (!user) { router.push("/login"); return; }

    // Restaurant suchen — tolerant gegen mehrere/keine Treffer (kein .single()).
    // .single() würde bei doppelten Restaurants mit gleicher Mail einen Fehler
    // werfen und eine Onboarding-Schleife auslösen. Wir nehmen das älteste.
    const { data: rests, error: restErr } = await supabase
      .from("restaurants")
      .select("*")
      .eq("email", user.email)
      .order("created_at", { ascending: true })
      .limit(1);
    // Wichtig: bei einem Fehler NICHT nach /onboarding schicken — sonst landet
    // ein Kunde mit Restaurant bei einem Netzwerkfehler im Onboarding.
    if (restErr) {
      console.error("Restaurant laden fehlgeschlagen:", restErr);
      setLoadError(errorText("Dein Restaurant konnte nicht geladen werden.", restErr));
      setLoading(false);
      return;
    }
    const rest = rests && rests.length > 0 ? rests[0] : null;
    if (!rest) { router.push("/onboarding"); return; }
    setRestaurant(rest);

    const { data: res, error: resErr } = await supabase.from("reservations").select("*")
      .eq("restaurant_id", rest.id).order("date").order("time");
    if (resErr) {
      console.error("Reservierungen laden fehlgeschlagen:", resErr);
      setLoadError(errorText("Die Reservierungen konnten nicht geladen werden.", resErr));
      setLoading(false);
      return;
    }
    setReservations(res || []);

    const { data: tbls, error: tblErr } = await supabase.from("tables").select("*").eq("restaurant_id", rest.id).order("name");
    if (tblErr) {
      console.error("Tische laden fehlgeschlagen:", tblErr);
      setLoadError(errorText("Die Tische konnten nicht geladen werden.", tblErr));
      setLoading(false);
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

    // Öffnungszeiten werden für den Schlechtwetter-Puffer gebraucht (Blocker
    // über die gesamte Öffnungszeit). Ein Fehler hier darf das Dashboard nicht
    // blockieren — dann fehlt nur die Puffer-Empfehlung.
    const { data: hrs, error: hrsErr } = await supabase
      .from("opening_hours").select("*").eq("restaurant_id", rest.id).order("day_of_week");
    if (hrsErr) {
      console.error("Öffnungszeiten laden fehlgeschlagen:", hrsErr);
      showError(errorText("Die Öffnungszeiten konnten nicht geladen werden. Die Wetter-Empfehlung steht deshalb nicht zur Verfügung.", hrsErr));
    }
    setOpeningHours(hrs || []);

    setLoading(false);
  }, [router, showError]);

  useEffect(() => { loadData(); }, [loadData]);

  // Realtime
  useEffect(() => {
    if (!restaurant?.id) return;
    const supabase = createClient();
    const channel = supabase.channel(`dashboard-${restaurant.id}`);
    // channel als any casten, damit TypeScript nicht an den .on() Überladungen scheitert
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (channel as any).on(
      "postgres_changes",
      { event: "*", schema: "public", table: "reservations" },
      (payload: { eventType: string; new: Reservation; old: Reservation }) => {
        const row = payload.new;
        if (!row || row.restaurant_id !== restaurant?.id) return;

        if (payload.eventType === "INSERT") {
          setReservations(prev => prev.some(r => r.id === row.id) ? prev : [...prev, row]);
          // Puffer-Blocker sind keine Gaeste — kein Grossgruppen-Popup dafuer.
          if (!isBufferReservation(row) && row.party_size >= (restaurant?.large_group_threshold || 15)) {
            setNewPendingRes(row);
          }
        } else if (payload.eventType === "UPDATE") {
          setReservations(prev => prev.map(r => r.id === row.id ? row : r));
          if (row.status === "cancelled" && row.channel === "whatsapp") {
            setCancelledRes(row);
          }
        } else if (payload.eventType === "DELETE") {
          const oldRow = payload.old;
          if (oldRow) setReservations(prev => prev.filter(r => r.id !== oldRow.id));
        }
      }
    );
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [restaurant?.id, restaurant?.large_group_threshold]);

  async function handleLogout() {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Abmelden fehlgeschlagen:", error);
      showError(errorText("Abmelden fehlgeschlagen. Bitte nochmal versuchen.", error));
      return;
    }
    router.push("/login");
  }

  async function notifyGuest(res: Reservation, message: string) {
    if (!(res.guest_phone && res.channel === "whatsapp")) return;
    try {
      await fetch("/api/whatsapp-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: res.guest_phone, message }),
      });
    } catch {}
  }

  async function confirmReservation(res: Reservation) {
    setConfirmingRes(true);
    const supabase = createClient();
    const { error } = await supabase.from("reservations").update({ status: "confirmed" }).eq("id", res.id);
    if (error) {
      console.error("Bestätigen fehlgeschlagen:", error);
      showError(errorText("Die Reservierung konnte nicht bestätigt werden.", error));
      setConfirmingRes(false);
      return;
    }
    setReservations(prev => prev.map(r => r.id === res.id ? { ...r, status: "confirmed" } : r));
    await notifyGuest(res,
      `Servus ${res.guest_name}, deine Reservierung bei ${restaurant?.name} ist bestätigt.\n\n${fmtDateLong(res.date)}\n${res.time.slice(0,5)} Uhr\n${persons(res.party_size)}\n\nLiebe Grüße\n${restaurant?.name}`);
    setNewPendingRes(null);
    setConfirmingRes(false);
    showSuccess(`${res.guest_name} bestätigt.`);
  }

  async function cancelReservation(res: Reservation) {
    setConfirmingRes(true);
    const supabase = createClient();
    const { error } = await supabase.from("reservations").update({ status: "cancelled" }).eq("id", res.id);
    if (error) {
      console.error("Stornieren fehlgeschlagen:", error);
      showError(errorText("Die Reservierung konnte nicht storniert werden.", error));
      setConfirmingRes(false);
      return;
    }
    setReservations(prev => prev.map(r => r.id === res.id ? { ...r, status: "cancelled" } : r));
    await notifyGuest(res,
      `Servus ${res.guest_name}, deine Reservierungsanfrage bei ${restaurant?.name} für ${fmtDateLong(res.date)} um ${res.time.slice(0,5)} Uhr kann leider nicht bestätigt werden.\n\nBitte melde dich direkt bei uns für einen anderen Termin.\n\nLiebe Grüße\n${restaurant?.name}`);
    setNewPendingRes(null);
    setConfirmingRes(false);
    showSuccess(`${res.guest_name} abgelehnt.`);
  }

  async function updateStatus(id: string, status: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.from("reservations").update({ status }).eq("id", id);
    if (error) {
      console.error("Status ändern fehlgeschlagen:", error);
      showError(errorText("Der Status konnte nicht geändert werden.", error));
      return;
    }
    setReservations(prev => prev.map(r => r.id === id ? { ...r, status } : r));
    showSuccess(status === "cancelled" ? "Reservierung storniert." : status === "completed" ? "Als abgeschlossen markiert." : "Status geändert.");
  }

  async function assignTables(res: Reservation, ids: string[]): Promise<void> {
    setSavingAssign(true);
    const supabase = createClient();
    const { error } = await supabase.from("reservations")
      .update({ table_id: ids[0] || null, table_ids: ids })
      .eq("id", res.id);
    setSavingAssign(false);
    if (error) {
      console.error("Tisch zuweisen fehlgeschlagen:", error);
      showError(errorText("Der Tisch konnte nicht zugewiesen werden.", error));
      return;
    }
    setReservations(prev => prev.map(r => r.id === res.id ? { ...r, table_id: ids[0] || null, table_ids: ids } : r));
    setSelectedRes(prev => prev && prev.id === res.id ? { ...prev, table_id: ids[0] || null, table_ids: ids } : prev);
    setAssignIds(null);
    showSuccess(ids.length ? `${tableNames(ids, tables)} zugewiesen.` : "Tischzuweisung entfernt.");
  }

  async function deleteReservation(id: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.from("reservations").delete().eq("id", id);
    if (error) {
      console.error("Löschen fehlgeschlagen:", error);
      showError(errorText("Die Reservierung konnte nicht gelöscht werden.", error));
      return;
    }
    setReservations(prev => prev.filter(r => r.id !== id));
    setSelectedRes(null);
    showSuccess("Reservierung gelöscht.");
  }

  async function deleteAllCancelled(): Promise<void> {
    const supabase = createClient();
    const cancelledIds = reservations.filter(r => r.status === "cancelled").map(r => r.id);
    if (cancelledIds.length === 0) return;
    const { error } = await supabase.from("reservations").delete().in("id", cancelledIds);
    if (error) {
      console.error("Stornierte löschen fehlgeschlagen:", error);
      showError(errorText("Die stornierten Reservierungen konnten nicht gelöscht werden.", error));
      return;
    }
    setReservations(prev => prev.filter(r => r.status !== "cancelled"));
    showSuccess(`${cancelledIds.length} stornierte Reservierung${cancelledIds.length > 1 ? "en" : ""} gelöscht.`);
  }

  /* ---- Walk-in: Vorschlag laeuft automatisch mit den Eingaben ---------- */
  const walkinPartyNum = parseInt(walkinParty) || 0;
  const isLargeWalkin = walkinPartyNum >= largeThreshold;
  const walkinSuggestion = useMemo(
    () => (showWalkin && !isLargeWalkin ? suggestTables(tables, reservations, walkinDate, walkinTime, walkinPartyNum, stayDuration) : null),
    [showWalkin, isLargeWalkin, tables, reservations, walkinDate, walkinTime, walkinPartyNum, stayDuration]
  );
  const walkinTableIds = walkinChoice ?? (walkinSuggestion ? walkinSuggestion.tables.map(t => t.id) : []);
  const walkinCapacity = capacityOf(tables.filter(t => walkinTableIds.includes(t.id)));

  async function saveWalkin() {
    if (!walkinName.trim() || !restaurant) return;
    setSavingWalkin(true);
    const supabase = createClient();
    const tableIds = isLargeWalkin ? [] : walkinTableIds;
    const status = isLargeWalkin ? "pending" : "confirmed";

    const { error } = await supabase.from("reservations").insert([{
      restaurant_id: restaurant.id,
      guest_name: walkinName.trim(),
      guest_phone: walkinPhone || null,
      party_size: walkinPartyNum,
      date: walkinDate,
      time: walkinTime,
      table_id: tableIds[0] || null,
      table_ids: tableIds,
      channel: "walkin",
      status,
    }]);
    if (error) {
      console.error("Walk-in speichern fehlgeschlagen:", error);
      showError(errorText("Der Walk-in konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten.", error));
      setSavingWalkin(false);
      return;
    }
    await loadData();
    showSuccess(tableIds.length ? `${walkinName.trim()} eingetragen, ${tableNames(tableIds, tables)}.` : `${walkinName.trim()} eingetragen.`);
    closeWalkin();
    setSavingWalkin(false);
  }

  function openWalkin() {
    setWalkinDate(filterDate);
    setWalkinTime(minutesToTime(Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15));
    setWalkinChoice(null);
    setShowWalkin(true);
  }

  function closeWalkin() {
    setShowWalkin(false);
    setWalkinChoice(null);
    setWalkinName("");
    setWalkinPhone("");
    setWalkinParty("2");
  }

  const today = todayLocal();
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  void tick;

  // Schlechtwetter-Puffer (channel 'system') sind keine Gast-Reservierungen:
  // sie tauchen weder in der Liste noch in den Zaehlungen auf, sondern nur als
  // Markierung in der Tischkarte und unter Eingreifen.
  const guestRes = reservations.filter(r => !isBufferReservation(r));
  const todayRes = guestRes.filter(r => r.date === today);
  const query = search.trim().toLowerCase();
  const filteredRes = guestRes.filter(r => {
    if (filterChannel === "pending") { if (r.status !== "pending") return false; }
    else {
      if (r.date !== filterDate) return false;
      if (filterChannel !== "all" && r.channel !== filterChannel) return false;
    }
    if (query) {
      const hay = `${r.guest_name} ${r.guest_phone || ""} ${r.notes || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const bufferRes = bufferReservationsOn(reservations, filterDate);
  const bufferTableNames = Array.from(
    new Set(bufferRes.flatMap(r => tableIdsOf(r)))
  ).map(id => tables.find(t => t.id === id)?.name).filter(Boolean) as string[];

  async function removeBuffer(date: string): Promise<void> {
    setRemovingBuffer(true);
    const supabase = createClient();
    const { error } = await supabase.from("reservations").delete()
      .eq("restaurant_id", restaurant?.id || "")
      .eq("date", date)
      .eq("channel", BUFFER_CHANNEL);
    setRemovingBuffer(false);
    if (error) {
      console.error("Schlechtwetter-Puffer aufheben fehlgeschlagen:", error);
      showError(errorText("Der Schlechtwetter-Puffer konnte nicht aufgehoben werden.", error));
      return;
    }
    setReservations(prev => prev.filter(r => !(r.date === date && isBufferReservation(r))));
    showSuccess("Schlechtwetter-Puffer aufgehoben. Die Tische sind wieder buchbar.");
  }

  const stats = {
    today: todayRes.length,
    online: todayRes.filter(r => r.channel === "online").length,
    whatsapp: todayRes.filter(r => r.channel === "whatsapp").length,
    phone: todayRes.filter(r => r.channel === "phone").length,
    walkin: todayRes.filter(r => r.channel === "walkin").length,
    pending: guestRes.filter(r => r.status === "pending").length,
  };
  const cancelledCount = guestRes.filter(r => r.status === "cancelled").length;

  // Zeitachse der Tischkarte aus den echten Oeffnungszeiten des gewaehlten
  // Tages. day_of_week ist 0 = Montag (siehe CLAUDE.md).
  const axisDayIdx = (new Date(`${filterDate}T00:00:00`).getDay() + 6) % 7;
  const axisHour = openingHours.find(h => h.day_of_week === axisDayIdx);
  const axisClosed = !axisHour || axisHour.is_closed;
  const axisStart = axisClosed ? 11 * 60 : timeToMinutes(axisHour!.open_time);
  let axisEnd = axisClosed ? 23 * 60 : timeToMinutes(axisHour!.close_time);
  // Sperrstunde nach Mitternacht (z.B. 01:00) ergibt sonst eine negative Spanne.
  if (axisEnd <= axisStart) axisEnd += 24 * 60;
  const axisSpan = Math.max(60, axisEnd - axisStart);
  const axisTicks: number[] = [];
  for (let m = Math.ceil(axisStart / 60) * 60; m <= axisEnd; m += 60) axisTicks.push(m);
  const showNowLine = filterDate === today && nowMinutes >= axisStart && nowMinutes <= axisEnd;

  function getTableReservations(tableId: string) {
    return filteredRes.filter(r => r.status !== "cancelled" && reservedTableIds(r).includes(tableId));
  }
  function namesFor(r: Reservation): string {
    return tableNames(reservedTableIds(r), tables);
  }

  /* ---- Nur Darstellung ------------------------------------------------- */
  const isToday = filterDate === today;
  const pendingView = filterChannel === "pending";
  const activeToday = todayRes.filter(r => r.status !== "cancelled");
  const guestsToday = activeToday.reduce((sum, r) => sum + (r.party_size || 0), 0);
  const occupiedTables = new Set(activeToday.flatMap(r => reservedTableIds(r)).filter(id => tables.some(t => t.id === id)));
  const nextArrival = activeToday
    .filter(r => r.status !== "completed" && timeToMinutes(r.time) >= nowMinutes)
    .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))[0];
  const inHouse = activeToday.filter(r => {
    const s = timeToMinutes(r.time);
    return r.status === "confirmed" && nowMinutes >= s && nowMinutes < s + stayDuration;
  });
  const channelLine = [
    stats.online ? `${stats.online} Online` : "",
    stats.whatsapp ? `${stats.whatsapp} WhatsApp` : "",
    stats.phone ? `${stats.phone} Telefon` : "",
    stats.walkin ? `${stats.walkin} Walk-in` : "",
  ].filter(Boolean).join(" · ");

  function phaseOf(r: Reservation): Phase {
    if (!isToday || pendingView) return "next";
    if (r.status === "completed") return "past";
    const start = timeToMinutes(r.time);
    const end = start + stayDuration;
    if (nowMinutes >= end) return "past";
    if (nowMinutes >= start) return "now";
    return "next";
  }
  const groups = ([
    { phase: "past" as Phase, label: "Vorbei" },
    { phase: "now" as Phase, label: "Jetzt im Haus" },
    { phase: "next" as Phase, label: "Kommt noch" },
  ]).map(g => ({ ...g, rows: filteredRes.filter(r => phaseOf(r) === g.phase) })).filter(g => g.rows.length > 0);
  const showGroups = isToday && !pendingView && groups.length > 1;

  const pendingTasks = guestRes
    .filter(r => r.status === "pending")
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  /* ---- Rueckfragen ------------------------------------------------------ */
  function askCancel(res: Reservation) {
    setConfirm({
      title: "Anfrage ablehnen?",
      text: `${res.guest_name}, ${persons(res.party_size)} am ${fmtDateLong(res.date)} um ${res.time.slice(0,5)} Uhr. ${res.channel === "whatsapp" && res.guest_phone ? "Der Gast bekommt eine Absage per WhatsApp." : "Die Anfrage wird als storniert markiert."}`,
      confirmLabel: "Ablehnen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await cancelReservation(res);
        setConfirmBusy(false);
        setConfirm(null);
        setSelectedRes(null);
      },
    });
  }
  function askStorno(res: Reservation) {
    setConfirm({
      title: "Reservierung stornieren?",
      text: `${res.guest_name}, ${persons(res.party_size)} am ${fmtDateLong(res.date)} um ${res.time.slice(0,5)} Uhr. Der Tisch wird wieder frei, der Gast wird nicht automatisch informiert.`,
      confirmLabel: "Stornieren",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await updateStatus(res.id, "cancelled");
        setConfirmBusy(false);
        setConfirm(null);
        setSelectedRes(null);
      },
    });
  }
  function askDelete(res: Reservation) {
    setConfirm({
      title: "Reservierung endgültig löschen?",
      text: `${res.guest_name} am ${fmtDateLong(res.date)} wird aus der Liste entfernt. Das lässt sich nicht rückgängig machen.`,
      confirmLabel: "Löschen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await deleteReservation(res.id);
        setConfirmBusy(false);
        setConfirm(null);
        setCancelledRes(null);
      },
    });
  }
  function askDeleteAllCancelled() {
    setConfirm({
      title: `${cancelledCount} stornierte Reservierung${cancelledCount > 1 ? "en" : ""} löschen?`,
      text: "Alle als storniert markierten Einträge werden endgültig entfernt. Bestätigte und ausstehende Reservierungen bleiben.",
      confirmLabel: "Endgültig löschen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await deleteAllCancelled();
        setConfirmBusy(false);
        setConfirm(null);
      },
    });
  }

  function openDetails(r: Reservation) {
    setAssignIds(null);
    setSelectedRes(r);
  }

  const subtitle = `${new Date().toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${restaurant ? ` · ${restaurant.name}` : ""}`;

  /* ---- Ladezustand ------------------------------------------------------ */
  if (loading) return (
    <DashboardShell title="Heute" subtitle={subtitle}>
      <div className="stats" aria-hidden="true">
        {[0,1,2,3].map(i => (
          <div key={i} className="stat">
            <div className="sk" style={{ height: 11, width: 100, marginBottom: 10 }} />
            <div className="sk" style={{ height: 22, width: 56 }} />
          </div>
        ))}
      </div>
      <div className="db-grid">
        <div className="area-list"><ListSkeleton rows={7} /></div>
        <div className="area-side">
          <div className="side-head"><span className="side-title">Eingreifen</span></div>
          <div className="panel-skel"><div className="sk" style={{ height: 12, width: "70%" }} /></div>
        </div>
      </div>
      <span className="sr-only" role="status">Dashboard wird geladen</span>
    </DashboardShell>
  );

  if (loadError) return (
    <ErrorPage title="Dashboard konnte nicht geladen werden" text={loadError} onRetry={() => { setLoading(true); loadData(); }} />
  );

  const selectedIds = selectedRes ? (assignIds ?? reservedTableIds(selectedRes)) : [];
  const assignChanged = !!selectedRes && assignIds !== null && assignIds.join("|") !== reservedTableIds(selectedRes).join("|");

  return (
    <DashboardShell
      title="Heute"
      subtitle={subtitle}
      restaurantName={restaurant?.name}
      slug={restaurant?.slug}
      onLogout={handleLogout}
      actions={
        <>
          <div className="seg" role="group" aria-label="Tag wählen">
            <button type="button" className="seg-icon" aria-label="Vorheriger Tag" onClick={() => setFilterDate(d => shiftDate(d, -1))}><Icon name="chevron-left" size={16} /></button>
            <input type="date" aria-label="Datum" className="num" value={filterDate} onChange={e => { if (e.target.value) setFilterDate(e.target.value); }} />
            <button type="button" className="seg-icon" aria-label="Nächster Tag" onClick={() => setFilterDate(d => shiftDate(d, 1))}><Icon name="chevron-right" size={16} /></button>
          </div>
          {!isToday && <Btn variant="ghost" onClick={() => setFilterDate(today)}>Heute</Btn>}
          <Btn variant="secondary" onClick={() => router.push("/dashboard/new")}>Reservierung</Btn>
          <Btn variant="primary" onClick={openWalkin}><Icon name="plus" /> Walk-in</Btn>
        </>
      }
    >
      <Toast toast={toast} onClose={closeToast} />

      {/* KENNZAHLEN, immer auf heute bezogen */}
      <div className="stats" aria-label="Kennzahlen heute">
        <div className="stat">
          <div className="stat-label">Reservierungen heute</div>
          <div className="stat-value num">{stats.today}</div>
          <div className="stat-sub" title={channelLine || undefined}>{channelLine || "Noch keine Buchungen"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Gäste heute</div>
          <div className="stat-value num">{guestsToday}<small>{inHouse.length > 0 ? `${inHouse.reduce((s, r) => s + r.party_size, 0)} im Haus` : ""}</small></div>
          <div className="stat-sub">{stats.pending > 0 ? `${stats.pending} Anfrage${stats.pending > 1 ? "n" : ""} offen` : "Keine offenen Anfragen"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Tische mit Reservierung</div>
          <div className="stat-value num">{occupiedTables.size}<small>von {tables.length}</small></div>
          <div className="stat-sub">{tables.length > 0 ? `${Math.round((occupiedTables.size / tables.length) * 100)} % heute belegt` : "Noch keine Tische angelegt"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Nächste Ankunft</div>
          <div className="stat-value num">{nextArrival ? `${nextArrival.time.slice(0,5)} Uhr` : "Keine mehr"}</div>
          <div className="stat-sub">{nextArrival ? `${nextArrival.guest_name} · ${persons(nextArrival.party_size)}` : "Für heute ist nichts mehr offen"}</div>
        </div>
      </div>

      <div className="db-grid">
        {/* LISTE / TISCHKARTE */}
        <section className="area-list" aria-label="Reservierungen">
          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Ansicht">
              <button type="button" role="tab" aria-selected={view === "list"} onClick={() => setView("list")}>
                Liste<span className="count num">{filteredRes.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={view === "tables"} onClick={() => setView("tables")}>Tischkarte</button>
            </div>
            <div className="toolbar-right">
              <div className="search">
                <Icon name="search" />
                <input className="inp" type="search" placeholder="Name oder Telefon" aria-label="Suchen" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <select className="inp" aria-label="Kanal" value={filterChannel} onChange={e => setFilterChannel(e.target.value)}>
                {CHANNELS.map(c => <option key={c.key} value={c.key}>{c.label}{c.key === "pending" && stats.pending ? ` (${stats.pending})` : ""}</option>)}
              </select>
              {cancelledCount > 0 && (
                <Btn variant="ghost" onClick={askDeleteAllCancelled} title="Alle stornierten Einträge entfernen">
                  <Icon name="trash" /> Stornierte ({cancelledCount})
                </Btn>
              )}
            </div>
          </div>

          {!isToday && !pendingView && (
            <p className="sec-text" style={{ marginBottom: 10 }}>Reservierungen am {fmtDateLong(filterDate)}</p>
          )}
          {pendingView && (
            <p className="sec-text" style={{ marginBottom: 10 }}>Alle ausstehenden Anfragen, unabhängig vom Tag.</p>
          )}

          {view === "list" && (
            <div className="list">
              <div className="list-head" aria-hidden="true">
                <div>Zeit</div><div>Gast</div>
                <div className="hide-m num">Pers.</div><div className="hide-m">Tisch</div><div className="hide-m">Kanal</div>
                <div>Status</div><div />
              </div>

              {filteredRes.length === 0 ? (
                query ? (
                  <EmptyState title="Nichts gefunden" text={`Kein Eintrag passt zu „${search.trim()}“.`} action={<Btn variant="secondary" onClick={() => setSearch("")}>Suche löschen</Btn>} />
                ) : filterChannel === "phone" ? (
                  <EmptyState
                    title="Keine Telefon-Reservierungen an diesem Tag"
                    text="Anrufe trägst du derzeit selbst ein. Die automatische Annahme per Telefon-Assistent ist in Entwicklung."
                    action={<div className="empty-actions"><DevBadge /><Btn variant="secondary" onClick={() => router.push("/dashboard/new")}>Reservierung eintragen</Btn></div>}
                  />
                ) : pendingView ? (
                  <EmptyState title="Keine offenen Anfragen" text="Alle Anfragen sind beantwortet." action={<Btn variant="secondary" onClick={() => setFilterChannel("all")}>Zur Tagesliste</Btn>} />
                ) : filterChannel !== "all" ? (
                  <EmptyState title={`Keine ${channelLabel(filterChannel)}-Reservierungen`} text="Für diesen Tag gibt es in diesem Kanal nichts." action={<Btn variant="secondary" onClick={() => setFilterChannel("all")}>Alle Kanäle zeigen</Btn>} />
                ) : (
                  <EmptyState
                    title={isToday ? "Heute noch keine Reservierungen" : "An diesem Tag ist nichts eingetragen"}
                    text="Gäste, die vor dir stehen, trägst du als Walk-in ein. Alles andere kommt über WhatsApp und die Buchungsseite von selbst herein."
                    action={<Btn variant="primary" onClick={openWalkin}><Icon name="plus" /> Walk-in eintragen</Btn>}
                  />
                )
              ) : (
                groups.map(g => (
                  <div key={g.phase}>
                    {showGroups && (
                      <div className={`group ${g.phase}`}>
                        {g.label} <span className="count num">{g.rows.length}</span>
                      </div>
                    )}
                    {g.rows.map(r => {
                      const isCancelled = r.status === "cancelled";
                      const otherDay = r.date !== filterDate;
                      const tn = namesFor(r);
                      const meta = [r.guest_phone, r.has_pet ? "Haustier" : null, r.notes].filter(Boolean).join(" · ");
                      const compact = `${r.party_size} Pers. · ${tn || "kein Tisch"} · ${channelLabel(r.channel)}`;
                      return (
                        <div
                          key={r.id}
                          className={`row ${showGroups ? g.phase : ""}${isCancelled ? " cancelled" : ""}`}
                          role="button" tabIndex={0}
                          aria-label={`${r.guest_name}, ${r.time.slice(0,5)} Uhr, ${persons(r.party_size)}, Details öffnen`}
                          onClick={() => openDetails(r)}
                          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDetails(r); } }}
                        >
                          <div>
                            <div className="row-time num">{r.time.slice(0,5)}</div>
                            {otherDay && <div className="row-date">{fmtDateShort(r.date)}</div>}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="row-name ellipsis">{r.guest_name}</div>
                            <div className="row-meta ellipsis">
                              <span className="only-m">{compact}{meta ? " · " : ""}</span>{meta}
                            </div>
                          </div>
                          <div className="row-cell num hide-m">{r.party_size}</div>
                          <div className={`row-cell ellipsis hide-m${tn ? "" : " muted"}`}>{tn || "kein Tisch"}</div>
                          <div className="row-cell hide-m"><Channel channel={r.channel} /></div>
                          <div><StatusText status={r.status} /></div>
                          <div className="row-actions">
                            {r.status === "pending" ? (
                              <>
                                <IconBtn name="x" label="Ablehnen" onClick={e => { e.stopPropagation(); askCancel(r); }} />
                                <Btn variant="primary" onClick={e => { e.stopPropagation(); confirmReservation(r); }} disabled={confirmingRes}>Bestätigen</Btn>
                              </>
                            ) : (
                              <IconBtn name="chevron-right" label="Details" tabIndex={-1} onClick={e => { e.stopPropagation(); openDetails(r); }} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TISCHKARTE */}
          {view === "tables" && (
            <div className="tk">
              {tables.length === 0 ? (
                <EmptyState title="Noch keine Tische" text="Lege sie in den Einstellungen an, dann erscheint hier die Tischkarte." action={<Btn variant="secondary" onClick={() => router.push("/dashboard/settings")}>Zu den Einstellungen</Btn>} />
              ) : axisClosed ? (
                <EmptyState title="An diesem Tag geschlossen" text="Für den gewählten Tag sind keine Öffnungszeiten hinterlegt." />
              ) : (
                <>
                  <div className="tk-axis">
                    <div className="tk-axis-label">Tisch</div>
                    <div className="tk-axis-ticks" aria-hidden="true">
                      {axisTicks.map(m => {
                        const pct = ((m - axisStart) / axisSpan) * 100;
                        if (pct < 0 || pct > 100) return null;
                        return <div key={m} className="tk-tick" style={{ left: `${pct}%` }}><span className="num">{minutesToTime(m)}</span></div>;
                      })}
                    </div>
                  </div>

                  {tables.map(table => {
                    const tableRes = getTableReservations(table.id);
                    const hasBuffer = bufferRes.some(r => tableIdsOf(r).includes(table.id));
                    const free = tableRes.length === 0 && !hasBuffer;
                    return (
                      <div key={table.id} className="tk-row">
                        <div className="tk-table">
                          <div className="tk-table-name ellipsis">{table.name}</div>
                          <div className="tk-table-meta">{table.capacity} Plätze{table.is_outdoor ? " · Außen" : ""}</div>
                        </div>
                        <div className="tk-lane">
                          {axisTicks.map(m => {
                            const pct = ((m - axisStart) / axisSpan) * 100;
                            if (pct <= 0 || pct > 100) return null;
                            return <div key={m} className="tk-grid" style={{ left: `${pct}%` }} aria-hidden="true" />;
                          })}
                          {showNowLine && (
                            <div className="tk-now" aria-hidden="true" style={{ left: `${((nowMinutes - axisStart) / axisSpan) * 100}%` }} />
                          )}
                          {hasBuffer && <div className="tk-buffer" title="Schlechtwetter-Puffer, an diesem Tag gesperrt">Schlechtwetter-Puffer</div>}
                          {tableRes.map(r => {
                            const startM = timeToMinutes(r.time);
                            const left = Math.max(0, ((startM - axisStart) / axisSpan) * 100);
                            const width = Math.min((stayDuration / axisSpan) * 100, 100 - left);
                            if (width <= 0) return null;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                className={`tk-block ${r.status}`}
                                onClick={() => openDetails(r)}
                                title={`${r.guest_name} · ${persons(r.party_size)} · ${r.time.slice(0,5)} Uhr`}
                                style={{ left: `${left}%`, width: `${width}%` }}
                              >
                                <span className="tk-block-name ellipsis">{r.guest_name}</span>
                                <span className="tk-block-meta num">{r.party_size} P.</span>
                              </button>
                            );
                          })}
                          {free && <span className="tk-free">frei</span>}
                        </div>
                      </div>
                    );
                  })}

                  <div className="tk-legend" aria-label="Legende">
                    <span><i style={{ borderLeftColor: "var(--success)", background: "var(--success-pale)" }} />Bestätigt</span>
                    <span><i style={{ borderLeftColor: "var(--orange)", background: "var(--orange-pale)" }} />Ausstehend</span>
                    <span><i />Abgeschlossen</span>
                    {showNowLine && <span><i style={{ width: 2, borderLeftWidth: 2, borderLeftColor: "var(--orange)", background: "transparent" }} />jetzt</span>}
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* EINGREIFEN */}
        <aside className="area-side" aria-label="Eingreifen">
          <div className="side-head">
            <span className="side-title">Eingreifen {pendingTasks.length > 0 && <span className="count-pill num">{pendingTasks.length}</span>}</span>
            {pendingTasks.length > 3 && <Btn variant="ghost" onClick={() => setFilterChannel("pending")}>Alle zeigen</Btn>}
          </div>
          {pendingTasks.length === 0 && bufferRes.length === 0 ? (
            <div className="side-empty">Nichts offen. Neue Anfragen und Großgruppen erscheinen hier, sobald sie hereinkommen.</div>
          ) : (
            <>
              {pendingTasks.slice(0, 3).map(r => (
                <div key={r.id} className="task">
                  <div className="task-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="task-title">{r.guest_name} · {persons(r.party_size)}</div>
                      <div className="task-text">
                        {r.date === today ? "Heute" : fmtDateShort(r.date)}, {r.time.slice(0,5)} Uhr · {channelLabel(r.channel)}
                        {r.party_size >= largeThreshold ? " · Großgruppe" : ""}
                        {r.has_pet ? " · Haustier" : ""}
                      </div>
                    </div>
                    <IconBtn name="chevron-right" label="Details" onClick={() => openDetails(r)} />
                  </div>
                  <div className="task-actions">
                    <Btn variant="secondary" onClick={() => askCancel(r)} disabled={confirmingRes}>Ablehnen</Btn>
                    <Btn variant="primary" onClick={() => confirmReservation(r)} disabled={confirmingRes}>Bestätigen</Btn>
                  </div>
                </div>
              ))}
              {bufferRes.length > 0 && (
                <div className="task">
                  <div className="task-title">Schlechtwetter-Puffer aktiv</div>
                  <div className="task-text">
                    {bufferTableNames.join(", ") || "Tische"} {isToday ? "heute" : `am ${fmtDateShort(filterDate)}`} in allen Kanälen gesperrt.
                  </div>
                  <div className="task-actions">
                    <Btn variant="secondary" onClick={() => removeBuffer(filterDate)} busy={removingBuffer} busyLabel="Wird aufgehoben">Puffer aufheben</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        {/* WETTER */}
        <aside className="area-side2" aria-label="Wetter">
          {showWeather && restaurant ? (
            <WeatherPanel
              compact
              restaurantId={restaurant.id}
              tables={tables}
              reservations={reservations}
              openingHours={openingHours}
              stayDuration={stayDuration}
              onBufferChange={loadData}
              onRemoveBuffer={removeBuffer}
              removingBuffer={removingBuffer}
              showError={showError}
              showSuccess={showSuccess}
              onHide={toggleWeather}
            />
          ) : (
            <div className="side-head">
              <span className="side-title">Wetter</span>
              <Btn variant="ghost" onClick={toggleWeather}>Einblenden</Btn>
            </div>
          )}
        </aside>
      </div>

      {/* GROSSGRUPPE (Echtzeit) */}
      {newPendingRes && (
        <Dialog
          blocking
          title="Großgruppen-Anfrage"
          text={`${persons(newPendingRes.party_size)}. Diese Anfrage braucht deine Bestätigung.`}
          onClose={() => setNewPendingRes(null)}
          footer={
            <>
              <Btn variant="danger" onClick={() => askCancel(newPendingRes)} disabled={confirmingRes}>Ablehnen</Btn>
              <span className="spacer" />
              <Btn variant="ghost" onClick={() => setNewPendingRes(null)}>Später</Btn>
              <Btn variant="primary" busy={confirmingRes} busyLabel="Wird gespeichert" onClick={() => confirmReservation(newPendingRes)}>Bestätigen</Btn>
            </>
          }
        >
          <div className="kv">
            <div>Name</div><div>{newPendingRes.guest_name}</div>
            <div>Datum</div><div>{fmtDateLong(newPendingRes.date)}</div>
            <div>Uhrzeit</div><div className="num">{newPendingRes.time.slice(0,5)} Uhr</div>
            <div>Personen</div><div className="num">{persons(newPendingRes.party_size)}</div>
            {newPendingRes.guest_phone && <><div>Telefon</div><div className="num">{newPendingRes.guest_phone}</div></>}
            <div>Kanal</div><div>{channelLabel(newPendingRes.channel)}</div>
            {newPendingRes.notes && <><div>Notizen</div><div>{newPendingRes.notes}</div></>}
          </div>
        </Dialog>
      )}

      {/* STORNO PER WHATSAPP (Echtzeit) */}
      {cancelledNotice && (
        <Dialog
          title="Stornierung per WhatsApp"
          text="Der Gast hat seine Reservierung selbst storniert. Der Tisch ist wieder frei."
          onClose={() => setCancelledRes(null)}
          footer={
            <>
              <Btn variant="danger" onClick={() => askDelete(cancelledNotice)}>Eintrag löschen</Btn>
              <span className="spacer" />
              <Btn variant="dark" onClick={() => setCancelledRes(null)}>Verstanden</Btn>
            </>
          }
        >
          <div className="kv">
            <div>Name</div><div>{cancelledNotice.guest_name}</div>
            <div>Datum</div><div>{fmtDateLong(cancelledNotice.date)}</div>
            <div>Uhrzeit</div><div className="num">{cancelledNotice.time.slice(0,5)} Uhr</div>
            <div>Personen</div><div className="num">{persons(cancelledNotice.party_size)}</div>
            {cancelledNotice.guest_phone && <><div>Telefon</div><div className="num">{cancelledNotice.guest_phone}</div></>}
          </div>
        </Dialog>
      )}

      {/* DETAILS mit Tischzuweisung */}
      {selectedRes && (
        <Dialog
          title={selectedRes.guest_name}
          text={`${fmtDateLong(selectedRes.date)} · ${selectedRes.time.slice(0,5)} bis ${minutesToTime(timeToMinutes(selectedRes.time) + stayDuration)} Uhr · ${persons(selectedRes.party_size)}`}
          onClose={() => setSelectedRes(null)}
          wide
          footer={
            assignChanged ? (
              <>
                <Btn variant="ghost" onClick={() => setAssignIds(null)}>Verwerfen</Btn>
                <span className="spacer" />
                <Btn variant="primary" busy={savingAssign} busyLabel="Wird gespeichert" onClick={() => assignTables(selectedRes, assignIds || [])}>Tisch speichern</Btn>
              </>
            ) : selectedRes.status === "pending" ? (
              <>
                <Btn variant="danger" onClick={() => askCancel(selectedRes)} disabled={confirmingRes}>Ablehnen</Btn>
                <span className="spacer" />
                <Btn variant="primary" busy={confirmingRes} busyLabel="Wird gespeichert" onClick={async () => { await confirmReservation(selectedRes); setSelectedRes(null); }}>Bestätigen</Btn>
              </>
            ) : selectedRes.status === "confirmed" ? (
              <>
                <Btn variant="danger" onClick={() => askStorno(selectedRes)}>Stornieren</Btn>
                <span className="spacer" />
                <Btn variant="secondary" onClick={async () => { await updateStatus(selectedRes.id, "completed"); setSelectedRes(null); }}>Abschließen</Btn>
                <Btn variant="dark" onClick={() => setSelectedRes(null)}>Schließen</Btn>
              </>
            ) : selectedRes.status === "cancelled" ? (
              <>
                <Btn variant="danger" onClick={() => askDelete(selectedRes)}>Löschen</Btn>
                <span className="spacer" />
                <Btn variant="secondary" onClick={async () => { await updateStatus(selectedRes.id, "confirmed"); setSelectedRes(null); }}>Wiederherstellen</Btn>
                <Btn variant="dark" onClick={() => setSelectedRes(null)}>Schließen</Btn>
              </>
            ) : (
              <>
                <Btn variant="secondary" onClick={async () => { await updateStatus(selectedRes.id, "confirmed"); setSelectedRes(null); }}>Wieder auf bestätigt</Btn>
                <span className="spacer" />
                <Btn variant="dark" onClick={() => setSelectedRes(null)}>Schließen</Btn>
              </>
            )
          }
        >
          <div className="kv">
            <div>Status</div><div><StatusText status={selectedRes.status} /></div>
            <div>Kanal</div><div><Channel channel={selectedRes.channel} /></div>
            <div>Telefon</div><div className="num">{selectedRes.guest_phone || <span className="muted">Keine Angabe</span>}</div>
            <div>E-Mail</div><div>{selectedRes.guest_email || <span className="muted">Keine Angabe</span>}</div>
            {selectedRes.has_pet && <><div>Haustier</div><div>Haustier dabei</div></>}
            {selectedRes.notes && <><div>Notizen</div><div>{selectedRes.notes}</div></>}
          </div>

          {selectedRes.status !== "cancelled" && (
            <div className="field">
              <span className="field-label">Tisch{selectedIds.length !== 1 ? "e" : ""}{selectedIds.length > 0 ? `: ${tableNames(selectedIds, tables)}` : ": nicht zugewiesen"}</span>
              {tables.length === 0 ? (
                <div className="field-hint">Noch keine Tische angelegt.</div>
              ) : (
                <>
                  <div className="tiles" role="group" aria-label="Tisch zuweisen">
                    {tables.map(t => {
                      const on = selectedIds.includes(t.id);
                      const busy = !on && isTableOccupied(t.id, selectedRes.date, selectedRes.time, reservations, stayDuration, selectedRes.id);
                      return (
                        <button
                          key={t.id} type="button" className={`tile${busy ? " busy" : ""}`} aria-pressed={on}
                          disabled={busy}
                          title={busy ? `${t.name} ist zu dieser Zeit belegt` : undefined}
                          onClick={() => setAssignIds(on ? selectedIds.filter(id => id !== t.id) : [...selectedIds, t.id])}
                        >
                          {t.name} <small>{t.capacity} Pl.{busy ? " · belegt" : ""}</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field-hint">
                    {selectedIds.length > 0
                      ? `${capacityOf(tables.filter(t => selectedIds.includes(t.id)))} Plätze für ${persons(selectedRes.party_size)}${capacityOf(tables.filter(t => selectedIds.includes(t.id))) < selectedRes.party_size ? ", das reicht nicht" : ""}.`
                      : "Antippen, um einen oder mehrere Tische zuzuweisen. Belegte Tische sind gestrichelt."}
                  </div>
                </>
              )}
            </div>
          )}
        </Dialog>
      )}

      {/* WALK-IN */}
      {showWalkin && (
        <Dialog
          title="Walk-in eintragen"
          text="Der Tischvorschlag läuft automatisch mit, sobald Personen und Uhrzeit stehen."
          onClose={closeWalkin}
          wide
          footer={
            <>
              <Btn variant="ghost" onClick={closeWalkin}>Abbrechen</Btn>
              <Btn variant="primary" size="lg" onClick={saveWalkin} disabled={!walkinName.trim()} busy={savingWalkin} busyLabel="Wird gespeichert">
                {isLargeWalkin ? "Als Anfrage eintragen" : walkinTableIds.length ? `Eintragen, ${tableNames(walkinTableIds, tables)}` : "Ohne Tisch eintragen"}
              </Btn>
            </>
          }
        >
          <div className="form-grid">
            <Field label="Name des Gastes" required htmlFor="wi-name">
              <input id="wi-name" className="inp inp-lg" value={walkinName} onChange={e => setWalkinName(e.target.value)} placeholder="Nachname reicht" autoComplete="off" />
            </Field>
            <Field label="Telefon" htmlFor="wi-phone">
              <input id="wi-phone" className="inp inp-lg" type="tel" value={walkinPhone} onChange={e => setWalkinPhone(e.target.value)} placeholder="Optional" />
            </Field>
          </div>
          <div className="form-grid-3">
            <Field label="Personen" htmlFor="wi-party">
              <select id="wi-party" className="inp inp-lg num" value={walkinParty} onChange={e => { setWalkinParty(e.target.value); setWalkinChoice(null); }}>
                {[1,2,3,4,5,6,7,8,9,10,12,14,15,16,18,20,25,30].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Datum" htmlFor="wi-date">
              <input id="wi-date" className="inp inp-lg num" type="date" value={walkinDate} onChange={e => { if (e.target.value) setWalkinDate(e.target.value); setWalkinChoice(null); }} />
            </Field>
            <Field label="Uhrzeit" htmlFor="wi-time">
              <input id="wi-time" className="inp inp-lg num" type="time" value={walkinTime} onChange={e => { if (e.target.value) setWalkinTime(e.target.value); setWalkinChoice(null); }} />
            </Field>
          </div>

          {isLargeWalkin ? (
            <div className="note attention">
              Ab {largeThreshold} Personen wird der Eintrag als ausstehende Anfrage gespeichert und wartet unter Eingreifen auf deine Bestätigung.
            </div>
          ) : (
            <div className="field">
              <span className="field-label">
                Tisch{walkinTableIds.length > 0 ? `: ${tableNames(walkinTableIds, tables)}` : ""}
                {walkinChoice === null && walkinSuggestion ? <span className="muted" style={{ fontWeight: 400 }}> · Vorschlag</span> : null}
              </span>
              {tables.length === 0 ? (
                <div className="note">Noch keine Tische angelegt. Der Walk-in wird ohne Tisch gespeichert.</div>
              ) : (
                <>
                  <div className="tiles" role="group" aria-label="Tisch wählen">
                    {tables.map(t => {
                      const on = walkinTableIds.includes(t.id);
                      const busy = !on && isTableOccupied(t.id, walkinDate, walkinTime, reservations, stayDuration);
                      return (
                        <button
                          key={t.id} type="button" className={`tile${busy ? " busy" : ""}`} aria-pressed={on} disabled={busy}
                          title={busy ? `${t.name} ist um ${walkinTime} Uhr belegt` : undefined}
                          onClick={() => setWalkinChoice(on ? walkinTableIds.filter(id => id !== t.id) : [...walkinTableIds, t.id])}
                        >
                          {t.name} <small>{t.capacity} Pl.{busy ? " · belegt" : ""}</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="field-hint">
                    {walkinTableIds.length > 0
                      ? `${walkinCapacity} Plätze für ${persons(walkinPartyNum)}, ${walkinTime} bis ${minutesToTime(timeToMinutes(walkinTime) + stayDuration)} Uhr${walkinCapacity < walkinPartyNum ? ". Das reicht nicht" : ""}.`
                      : walkinSuggestion === null && walkinChoice === null
                        ? `Um ${walkinTime} Uhr ist kein passender Tisch frei. Andere Uhrzeit wählen, Tische antippen oder ohne Tisch eintragen.`
                        : "Ohne Tisch eintragen oder einen Tisch antippen."}
                  </div>
                </>
              )}
            </div>
          )}
        </Dialog>
      )}

      <ConfirmDialog state={confirm} busy={confirmBusy} onCancel={() => { if (!confirmBusy) setConfirm(null); }} />
    </DashboardShell>
  );
}
