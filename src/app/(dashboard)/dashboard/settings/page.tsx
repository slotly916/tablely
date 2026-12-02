"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase";
import Toast, { useToast, errorText } from "@/components/Toast";
import { geocodeAddress } from "@/lib/geocode";
import DashboardShell from "@/components/DashboardShell";
import { Btn, IconBtn, Icon, Field, ConfirmDialog, type ConfirmState, ListSkeleton, ErrorPage, EmptyState } from "@/components/DashboardUi";

type Table = { id: string; name: string; capacity: number; combinable_with?: string[]; is_outdoor?: boolean; area_id?: string | null; };
type Hour = { id: string; day_of_week: number; open_time: string; close_time: string; is_closed: boolean; };
type Area = { id: string; name: string; is_outdoor: boolean; };

const DAYS = ["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];

const MIGRATION_HINT = "Die Bereiche sind in der Datenbank noch nicht angelegt. Bitte migrations/bereiche.sql im Supabase SQL Editor ausführen.";

/**
 * Erkennt, ob ein Supabase-Fehler daher kommt dass die Tabelle areas fehlt
 * (Migration noch nicht eingespielt). PostgREST meldet das als PGRST205 bzw.
 * mit "schema cache" in der Meldung — beides ist ohne Kontext unverständlich.
 */
function isMissingAreasTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST205" || error.code === "42P01") return true;
  const msg = (error.message || "").toLowerCase();
  return msg.includes("schema cache") || msg.includes("does not exist");
}

const TABS = [
  { key: "restaurant", label: "Restaurant" },
  { key: "tables", label: "Tische" },
  { key: "groups", label: "Bereiche und Gruppen" },
  { key: "hours", label: "Öffnungszeiten" },
] as const;

export default function Settings() {
  const router = useRouter();
  const [tab, setTab] = useState<"restaurant"|"tables"|"groups"|"hours">("restaurant");
  const [restaurantId, setRestaurantId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { toast, showError, closeToast } = useToast();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [slug, setSlug] = useState("");
  const [stayDuration, setStayDuration] = useState(150);
  const [largeGroupThreshold, setLargeGroupThreshold] = useState(15);
  const [googlePlaceId, setGooglePlaceId] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [allowPets, setAllowPets] = useState(false);
  // Ausgangsadresse: nur wenn sie sich aendert, wird neu geokodiert.
  const [savedAddress, setSavedAddress] = useState("");
  const [hasCoordinates, setHasCoordinates] = useState(false);

  const [tables, setTables] = useState<Table[]>([]);
  const [hours, setHours] = useState<Hour[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  // true, solange migrations/bereiche.sql nicht eingespielt ist.
  const [areasMissing, setAreasMissing] = useState(false);

  // Der Tab "Bereiche und Gruppen" trennt zwei Konzepte: WO steht der Tisch
  // (Bereich) und WELCHE Tische lassen sich zusammenschieben (combinable_with).
  const [groupSection, setGroupSection] = useState<"areas"|"combine">("areas");

  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupSelection, setGroupSelection] = useState<string[]>([]);

  const [showNewArea, setShowNewArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");
  const [newAreaOutdoor, setNewAreaOutdoor] = useState(false);
  const [newAreaTables, setNewAreaTables] = useState<string[]>([]);

  // Rueckfragen vor dem Loeschen (Tisch, Bereich, Gruppe).
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  async function loadData() {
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
    const { data: rests, error: restErr } = await supabase
      .from("restaurants")
      .select("*")
      .eq("email", user.email)
      .order("created_at", { ascending: true })
      .limit(1);
    // Bei Fehler NICHT ins Onboarding leiten — sonst verliert ein bestehender
    // Kunde bei einem Netzwerkfehler scheinbar sein Restaurant.
    if (restErr) {
      console.error("Restaurant laden fehlgeschlagen:", restErr);
      setLoadError(errorText("Dein Restaurant konnte nicht geladen werden.", restErr));
      setLoading(false);
      return;
    }
    const rest = rests && rests.length > 0 ? rests[0] : null;
    if (!rest) { router.push("/onboarding"); return; }

    setRestaurantId(rest.id);
    setName(rest.name || "");
    setPhone(rest.phone || "");
    setAddress(rest.address || "");
    setSlug(rest.slug || "");
    setStayDuration(rest.stay_duration || 150);
    setLargeGroupThreshold(rest.large_group_threshold || 15);
    setGooglePlaceId(rest.google_place_id || "");
    setGoogleReviewUrl(rest.google_review_url || "");
    setAllowPets(!!rest.allow_pets);
    setSavedAddress(rest.address || "");
    setHasCoordinates(typeof rest.latitude === "number" && typeof rest.longitude === "number");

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

    // Bereiche sind neu: Solange migrations/bereiche.sql nicht eingespielt ist,
    // gibt es die Tabelle nicht. Das darf die Einstellungen NICHT blockieren —
    // deshalb hier nur eine Meldung statt der ganzseitigen Fehleransicht.
    const { data: ars, error: arsErr } = await supabase.from("areas").select("*").eq("restaurant_id", rest.id).order("name");
    if (arsErr) {
      console.error("Bereiche laden fehlgeschlagen:", arsErr);
      if (isMissingAreasTable(arsErr)) {
        // Kein Toast: der Hinweis steht dauerhaft im Bereiche-Abschnitt.
        setAreasMissing(true);
      } else {
        showError(errorText("Die Bereiche konnten nicht geladen werden. Alles andere funktioniert normal.", arsErr));
      }
    } else {
      setAreasMissing(false);
    }
    setAreas(ars || []);

    const { data: hrs, error: hrsErr } = await supabase.from("opening_hours").select("*").eq("restaurant_id", rest.id).order("day_of_week");
    if (hrsErr) {
      console.error("Öffnungszeiten laden fehlgeschlagen:", hrsErr);
      setLoadError(errorText("Die Öffnungszeiten konnten nicht geladen werden.", hrsErr));
      setLoading(false);
      return;
    }
    if (hrs && hrs.length > 0) setHours(hrs);
    else setHours(DAYS.map((_,i) => ({ id: "", day_of_week: i, open_time: "11:00", close_time: "22:00", is_closed: i === 6 })));

    setLoading(false);
  }

  // Einmal beim Start laden. loadData haengt nur an router/showError, die stabil sind.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, []);

  async function saveRestaurant() {
    setSaving(true);

    // Koordinaten fuer die Wettervorhersage: nur holen wenn die Adresse neu ist
    // oder noch keine Koordinaten hinterlegt sind. Findet die Geocoding-API
    // nichts, wird ohne Koordinaten gespeichert — dann gibt es nur kein
    // Wetter-Widget, kein Fehler.
    const addressChanged = address.trim() !== savedAddress.trim();
    const needsGeocoding = address.trim().length > 0 && (addressChanged || !hasCoordinates);
    let coords: { latitude: number; longitude: number } | null = null;
    if (needsGeocoding) coords = await geocodeAddress(address);

    const update: Record<string, unknown> = {
      name, phone, address,
      stay_duration: stayDuration,
      large_group_threshold: largeGroupThreshold,
      google_place_id: googlePlaceId || null,
      google_review_url: googleReviewUrl || null,
      allow_pets: allowPets,
    };
    if (coords) {
      update.latitude = coords.latitude;
      update.longitude = coords.longitude;
    } else if (addressChanged && !address.trim()) {
      // Adresse geleert -> alte Koordinaten passen nicht mehr.
      update.latitude = null;
      update.longitude = null;
    }

    const supabase = createClient();
    const { error } = await supabase.from("restaurants").update(update).eq("id", restaurantId);
    setSaving(false);
    if (error) {
      console.error("Restaurant speichern fehlgeschlagen:", error);
      showError(errorText("Die Restaurant-Daten konnten nicht gespeichert werden.", error));
      return;
    }

    setSavedAddress(address);
    setHasCoordinates(!!coords || (hasCoordinates && !addressChanged));

    if (needsGeocoding && !coords) {
      showError("Gespeichert. Die Adresse konnte aber keinem Ort zugeordnet werden, deshalb bleibt die Wettervorhersage im Dashboard aus. Tipp: Ort und PLZ in der Adresse angeben.");
      return;
    }
    showSaved();
  }

  async function saveTable(t: Table) {
    const supabase = createClient();
    const { error } = await supabase.from("tables").update({ name: t.name, capacity: t.capacity }).eq("id", t.id);
    if (error) {
      console.error("Tisch speichern fehlgeschlagen:", error);
      showError(errorText(`Tisch "${t.name}" konnte nicht gespeichert werden.`, error));
      return;
    }
    showSaved();
  }

  async function addTable() {
    const supabase = createClient();
    const { data, error } = await supabase.from("tables").insert([{ restaurant_id: restaurantId, name: `Tisch ${tables.length + 1}`, capacity: 2, combinable_with: [] }]).select().single();
    if (error || !data) {
      console.error("Tisch anlegen fehlgeschlagen:", error);
      showError(errorText("Der Tisch konnte nicht angelegt werden.", error));
      return;
    }
    setTables([...tables, data]);
    showSaved();
  }

  async function deleteTable(id: string) {
    const supabase = createClient();
    const table = tables.find(t => t.id === id);
    const { error } = await supabase.from("tables").delete().eq("id", id);
    if (error) {
      console.error("Tisch löschen fehlgeschlagen:", error);
      // 23503 = Foreign-Key-Verletzung: an dem Tisch haengen noch Reservierungen.
      if (error.code === "23503") {
        showError(`Tisch "${table?.name ?? id}" kann nicht gelöscht werden, weil noch Reservierungen darauf liegen. Storniere oder verschiebe diese zuerst.`);
      } else {
        showError(errorText(`Tisch "${table?.name ?? id}" konnte nicht gelöscht werden.`, error));
      }
      return;
    }

    // Tisch aus allen Gruppen entfernen — Fehler hier einzeln melden, der Tisch
    // selbst ist bereits weg.
    for (const t of tables) {
      if (t.combinable_with?.includes(id)) {
        const newCombine = t.combinable_with.filter(x => x !== id);
        const { error: grpErr } = await supabase.from("tables").update({ combinable_with: newCombine }).eq("id", t.id);
        if (grpErr) {
          console.error("Gruppe aktualisieren fehlgeschlagen:", grpErr);
          showError(errorText(`Tisch "${t.name}" konnte nicht aus seiner Gruppe entfernt werden. Bitte Seite neu laden.`, grpErr));
          return;
        }
      }
    }
    setTables(tables.filter(t => t.id !== id).map(t => ({...t, combinable_with: (t.combinable_with || []).filter(x => x !== id)})));
    showSaved();
  }

  async function saveHours() {
    setSaving(true);
    const supabase = createClient();
    for (const h of hours) {
      const { error } = h.id
        ? await supabase.from("opening_hours").update({ open_time: h.open_time, close_time: h.close_time, is_closed: h.is_closed }).eq("id", h.id)
        : await supabase.from("opening_hours").insert([{ restaurant_id: restaurantId, day_of_week: h.day_of_week, open_time: h.open_time, close_time: h.close_time, is_closed: h.is_closed }]);
      if (error) {
        console.error("Öffnungszeiten speichern fehlgeschlagen:", error);
        setSaving(false);
        showError(errorText(`Die Öffnungszeiten für ${DAYS[h.day_of_week]} konnten nicht gespeichert werden. Bitte nochmal speichern.`, error));
        return;
      }
    }
    setSaving(false);
    showSaved();
  }

  function areaName(t: Table): string {
    if (!t.area_id) return "Innen";
    return areas.find(a => a.id === t.area_id)?.name || "Innen";
  }

  /**
   * Bereich anlegen. Zugeordnete Tische bekommen sofort area_id und das
   * synchronisierte is_outdoor — daran haengt die bestehende Wetter- und
   * Puffer-Logik.
   */
  async function createArea() {
    const name = newAreaName.trim();
    if (!name) return;
    const supabase = createClient();

    const { data: created, error } = await supabase.from("areas")
      .insert([{ restaurant_id: restaurantId, name, is_outdoor: newAreaOutdoor }])
      .select().single();
    if (error || !created) {
      console.error("Bereich anlegen fehlgeschlagen:", error);
      if (isMissingAreasTable(error)) {
        setAreasMissing(true);
        showError(MIGRATION_HINT);
      } else {
        showError(errorText("Der Bereich konnte nicht angelegt werden.", error));
      }
      return;
    }

    if (newAreaTables.length > 0) {
      const { error: assignErr } = await supabase.from("tables")
        .update({ area_id: created.id, is_outdoor: newAreaOutdoor })
        .in("id", newAreaTables);
      if (assignErr) {
        console.error("Tische zuordnen fehlgeschlagen:", assignErr);
        showError(errorText(`Der Bereich "${name}" wurde angelegt, die Tische konnten aber nicht zugeordnet werden.`, assignErr));
        setAreas([...areas, created]);
        return;
      }
      setTables(tables.map(t => newAreaTables.includes(t.id) ? { ...t, area_id: created.id, is_outdoor: newAreaOutdoor } : t));
    }

    setAreas([...areas, created]);
    setShowNewArea(false);
    setNewAreaName("");
    setNewAreaOutdoor(false);
    setNewAreaTables([]);
    showSaved();
  }

  async function renameArea(area: Area, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const supabase = createClient();
    const { error } = await supabase.from("areas").update({ name: trimmed }).eq("id", area.id);
    if (error) {
      console.error("Bereich umbenennen fehlgeschlagen:", error);
      showError(errorText(`Der Bereich "${area.name}" konnte nicht umbenannt werden.`, error));
      return;
    }
    showSaved();
  }

  /** Außenbereich umschalten — die Tische des Bereichs ziehen mit. */
  async function setAreaOutdoor(area: Area, value: boolean) {
    const supabase = createClient();
    const { error } = await supabase.from("areas").update({ is_outdoor: value }).eq("id", area.id);
    if (error) {
      console.error("Außenbereich speichern fehlgeschlagen:", error);
      showError(errorText(`Der Außenbereich konnte für "${area.name}" nicht gespeichert werden.`, error));
      return;
    }

    const ids = tables.filter(t => t.area_id === area.id).map(t => t.id);
    if (ids.length > 0) {
      const { error: syncErr } = await supabase.from("tables").update({ is_outdoor: value }).in("id", ids);
      if (syncErr) {
        console.error("Tische synchronisieren fehlgeschlagen:", syncErr);
        showError(errorText(`Der Bereich wurde gespeichert, die Tische konnten aber nicht aktualisiert werden. Bitte Seite neu laden.`, syncErr));
        return;
      }
      setTables(tables.map(t => t.area_id === area.id ? { ...t, is_outdoor: value } : t));
    }

    setAreas(areas.map(a => a.id === area.id ? { ...a, is_outdoor: value } : a));
    showSaved();
  }

  /** Tisch einem Bereich zuordnen oder herausnehmen (null = Innen). */
  async function assignTableToArea(table: Table, areaId: string | null) {
    const supabase = createClient();
    const isOutdoor = areaId ? !!areas.find(a => a.id === areaId)?.is_outdoor : false;
    const { error } = await supabase.from("tables")
      .update({ area_id: areaId, is_outdoor: isOutdoor }).eq("id", table.id);
    if (error) {
      console.error("Tisch zuordnen fehlgeschlagen:", error);
      showError(errorText(`Tisch "${table.name}" konnte dem Bereich nicht zugeordnet werden.`, error));
      return;
    }
    setTables(tables.map(t => t.id === table.id ? { ...t, area_id: areaId, is_outdoor: isOutdoor } : t));
    showSaved();
  }

  /** Bereich löschen — seine Tische fallen zurück auf Innen. */
  async function deleteArea(area: Area) {
    const supabase = createClient();
    const ids = tables.filter(t => t.area_id === area.id).map(t => t.id);

    if (ids.length > 0) {
      const { error: freeErr } = await supabase.from("tables")
        .update({ area_id: null, is_outdoor: false }).in("id", ids);
      if (freeErr) {
        console.error("Tische freigeben fehlgeschlagen:", freeErr);
        showError(errorText(`Die Tische von "${area.name}" konnten nicht freigegeben werden. Der Bereich wurde nicht gelöscht.`, freeErr));
        return;
      }
    }

    const { error } = await supabase.from("areas").delete().eq("id", area.id);
    if (error) {
      console.error("Bereich löschen fehlgeschlagen:", error);
      showError(errorText(`Der Bereich "${area.name}" konnte nicht gelöscht werden.`, error));
      return;
    }

    setTables(tables.map(t => t.area_id === area.id ? { ...t, area_id: null, is_outdoor: false } : t));
    setAreas(areas.filter(a => a.id !== area.id));
    showSaved();
  }

  function getGroups(): {tables: Table[], totalCapacity: number, areaNames: string[]}[] {
    const groups: {tables: Table[], totalCapacity: number, areaNames: string[]}[] = [];
    const processed = new Set<string>();
    for (const t of tables) {
      if (processed.has(t.id)) continue;
      if (!t.combinable_with || t.combinable_with.length === 0) continue;
      const groupTables = [t];
      processed.add(t.id);
      for (const otherId of t.combinable_with) {
        const other = tables.find(tab => tab.id === otherId);
        if (other && !processed.has(other.id)) {
          groupTables.push(other);
          processed.add(other.id);
        }
      }
      if (groupTables.length > 1) {
        groups.push({
          tables: groupTables,
          totalCapacity: groupTables.reduce((sum, x) => sum + x.capacity, 0),
          // Nur ein Hinweis, keine Blockade: Kombinationen über Bereichsgrenzen
          // hinweg sind erlaubt (z. B. Terrassentisch + Fenstertisch).
          areaNames: Array.from(new Set(groupTables.map(x => areaName(x)))),
        });
      }
    }
    return groups;
  }

  async function saveNewGroup() {
    if (groupSelection.length < 2) return;
    const supabase = createClient();
    for (const tableId of groupSelection) {
      const others = groupSelection.filter(id => id !== tableId);
      const { error } = await supabase.from("tables").update({ combinable_with: others }).eq("id", tableId);
      if (error) {
        console.error("Gruppe anlegen fehlgeschlagen:", error);
        showError(errorText("Die Tisch-Gruppe konnte nicht vollständig angelegt werden. Bitte Seite neu laden und nochmal versuchen.", error));
        return;
      }
    }
    const { data: tbls, error: reloadErr } = await supabase.from("tables").select("*").eq("restaurant_id", restaurantId).order("name");
    if (reloadErr) {
      console.error("Tische neu laden fehlgeschlagen:", reloadErr);
      showError(errorText("Die Gruppe wurde gespeichert, die Ansicht konnte aber nicht aktualisiert werden. Bitte Seite neu laden.", reloadErr));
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
    setShowNewGroup(false);
    setGroupSelection([]);
    showSaved();
  }

  async function deleteGroup(groupTables: Table[]) {
    const supabase = createClient();
    for (const t of groupTables) {
      // Nur die Kombination aufloesen — der Bereich des Tisches bleibt.
      const { error } = await supabase.from("tables").update({ combinable_with: [] }).eq("id", t.id);
      if (error) {
        console.error("Gruppe löschen fehlgeschlagen:", error);
        showError(errorText("Die Tisch-Gruppe konnte nicht vollständig aufgelöst werden. Bitte Seite neu laden und nochmal versuchen.", error));
        return;
      }
    }
    const { data: tbls, error: reloadErr } = await supabase.from("tables").select("*").eq("restaurant_id", restaurantId).order("name");
    if (reloadErr) {
      console.error("Tische neu laden fehlgeschlagen:", reloadErr);
      showError(errorText("Die Gruppe wurde aufgelöst, die Ansicht konnte aber nicht aktualisiert werden. Bitte Seite neu laden.", reloadErr));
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
    showSaved();
  }

  function showSaved() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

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

  async function copyBookingLink() {
    const url = `${window.location.origin}/book/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      showSaved();
    } catch (e) {
      console.error("Kopieren fehlgeschlagen:", e);
      showError("Der Link konnte nicht kopiert werden. Bitte markieren und manuell kopieren.");
    }
  }

  /* ---- Rueckfragen ------------------------------------------------------ */
  function askDeleteTable(t: Table) {
    setConfirm({
      title: `Tisch "${t.name}" löschen?`,
      text: "Der Tisch verschwindet aus Tischkarte, Gruppen und Bereichen. Liegen noch Reservierungen darauf, bleibt er bestehen und du bekommst einen Hinweis.",
      confirmLabel: "Tisch löschen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await deleteTable(t.id);
        setConfirmBusy(false);
        setConfirm(null);
      },
    });
  }

  function askDeleteArea(area: Area) {
    const count = tables.filter(t => t.area_id === area.id).length;
    setConfirm({
      title: `Bereich "${area.name}" löschen?`,
      text: `${count > 0 ? `${count} ${count === 1 ? "Tisch fällt" : "Tische fallen"} zurück auf Innenbereich und ${count === 1 ? "gilt" : "gelten"} dann nicht mehr als wetterabhängig.` : "Dem Bereich sind keine Tische zugeordnet."} Reservierungen bleiben unverändert.`,
      confirmLabel: "Bereich löschen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await deleteArea(area);
        setConfirmBusy(false);
        setConfirm(null);
      },
    });
  }

  function askDeleteGroup(groupTables: Table[]) {
    setConfirm({
      title: "Kombination auflösen?",
      text: `${groupTables.map(t => t.name).join(" + ")} werden nicht mehr zusammengeschoben. Die Tische selbst und ihre Bereiche bleiben.`,
      confirmLabel: "Auflösen",
      danger: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        await deleteGroup(groupTables);
        setConfirmBusy(false);
        setConfirm(null);
      },
    });
  }

  const tablesInGroups = new Set<string>();
  getGroups().forEach(g => g.tables.forEach(t => tablesInGroups.add(t.id)));

  const savedIndicator = saved ? (
    <span className="db-saved" role="status"><Icon name="check" size={16} /> Gespeichert</span>
  ) : null;

  if (loading) return (
    <DashboardShell title="Einstellungen" subtitle="Restaurant, Tische, Bereiche und Öffnungszeiten.">
      <div className="settings">
        <nav className="subnav" aria-hidden="true">
          {TABS.map(t => <button key={t.key} type="button" disabled>{t.label}</button>)}
        </nav>
        <div><ListSkeleton rows={5} /></div>
      </div>
      <span className="sr-only" role="status">Einstellungen werden geladen</span>
    </DashboardShell>
  );

  if (loadError) return (
    <ErrorPage title="Einstellungen konnten nicht geladen werden" text={loadError} onRetry={() => { setLoading(true); loadData(); }} />
  );

  const bookingUrl = `${typeof window !== "undefined" ? window.location.origin : "https://tablely.at"}/book/${slug}`;

  return (
    <DashboardShell
      title="Einstellungen"
      subtitle="Restaurant, Tische, Bereiche und Öffnungszeiten."
      restaurantName={name || undefined}
      slug={slug || undefined}
      onLogout={handleLogout}
      actions={savedIndicator}
    >
      <Toast toast={toast} onClose={closeToast} />

      <div className="settings">
      <nav className="subnav" role="tablist" aria-label="Bereiche der Einstellungen">
        {TABS.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </nav>
      <div style={{ minWidth: 0 }}>

      {/* RESTAURANT */}
      {tab === "restaurant" && (
        <form onSubmit={e => { e.preventDefault(); saveRestaurant(); }} noValidate>
          <section className="sec">
            <div className="sec-head"><h2 className="sec-title">Betrieb</h2></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="form-grid">
                <Field label="Name des Restaurants" htmlFor="st-name">
                  <input id="st-name" className="inp" type="text" value={name} onChange={e => setName(e.target.value)} />
                </Field>
                <Field label="Telefon" htmlFor="st-phone">
                  <input id="st-phone" className="inp" type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
                </Field>
              </div>
              <Field label="Adresse" htmlFor="st-address" hint="Ort und PLZ mit angeben. Daraus wird der Standort für die Wettervorhersage im Dashboard ermittelt.">
                <input id="st-address" className="inp" type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder="Musterstraße 1, 9900 Lienz" />
              </Field>
              <div className="field">
                <label className="check">
                  <input type="checkbox" checked={allowPets} onChange={e => setAllowPets(e.target.checked)} />
                  Haustiere erlaubt
                </label>
                <div className="field-hint">Gäste werden auf der Buchungsseite gefragt, ob sie ein Haustier mitbringen. Die WhatsApp-Assistenz beantwortet Fragen dazu entsprechend.</div>
              </div>
            </div>
          </section>

          <section className="sec">
            <div className="sec-head"><h2 className="sec-title">Reservierungen</h2></div>
            <div className="form-grid">
              <Field label="Aufenthaltsdauer pro Reservierung" htmlFor="st-stay" hint="So lange bleibt ein Tisch nach der Reservierungszeit blockiert.">
                <select id="st-stay" className="inp" value={stayDuration} onChange={e => setStayDuration(parseInt(e.target.value))}>
                  <option value={60}>1 Stunde</option>
                  <option value={90}>1,5 Stunden</option>
                  <option value={120}>2 Stunden</option>
                  <option value={150}>2,5 Stunden (Standard)</option>
                  <option value={180}>3 Stunden</option>
                  <option value={240}>4 Stunden</option>
                </select>
              </Field>
              <Field label="Großgruppen-Meldung ab" htmlFor="st-large" hint="Ab dieser Größe wird eine Anfrage nicht automatisch bestätigt, sondern landet bei dir unter Eingreifen.">
                <select id="st-large" className="inp" value={largeGroupThreshold} onChange={e => setLargeGroupThreshold(parseInt(e.target.value))}>
                  {[5,8,10,12,15,20,25,30].map(n => <option key={n} value={n}>Ab {n} Personen</option>)}
                </select>
              </Field>
            </div>
          </section>

          <section className="sec">
            <div className="sec-head">
              <h2 className="sec-title">Google-Bewertungen</h2>
              <p className="sec-text">Gäste bekommen zwei Stunden nach dem Besuch eine Mail mit fünf Sternen. Vier und fünf Sterne führen zu Google, ein bis drei Sterne bleiben intern bei dir.</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <Field label="Google Place ID" htmlFor="st-place" hint="Im Place ID Finder von Google dein Restaurant suchen und die ID unter dem Namen kopieren.">
                <input id="st-place" className="inp" type="text" value={googlePlaceId} onChange={e => setGooglePlaceId(e.target.value)} placeholder="ChIJ..." />
              </Field>
              <div className="field-hint" style={{ marginTop: -8 }}>
                <a href="https://developers.google.com/maps/documentation/places/web-service/place-id" target="_blank" rel="noopener noreferrer" style={{ color: "var(--orange)", fontWeight: 600, textDecoration: "none" }}>Place ID Finder öffnen</a>
              </div>
              <Field label="Oder: direkter Bewertungslink" htmlFor="st-review" hint="Wenn du schon einen Google-Kurzlink zum Bewerten hast, reicht der.">
                <input id="st-review" className="inp" type="url" value={googleReviewUrl} onChange={e => setGoogleReviewUrl(e.target.value)} placeholder="https://g.page/r/..." />
              </Field>
            </div>
          </section>

          {slug && (
            <section className="sec">
              <div className="sec-head">
                <h2 className="sec-title">Buchungsseite</h2>
                <p className="sec-text">Diesen Link auf die Website, in die Google-Unternehmensseite und in die Signatur.</p>
              </div>
              <div className="link-box">
                <code>{bookingUrl}</code>
                <Btn variant="secondary" type="button" onClick={copyBookingLink}>Kopieren</Btn>
                <a className="btn btn-ghost btn-icon" href={bookingUrl} target="_blank" rel="noopener noreferrer" aria-label="Buchungsseite öffnen" title="Buchungsseite öffnen"><Icon name="external" /></a>
              </div>
            </section>
          )}

          <div className="form-actions">
            <Btn variant="primary" size="lg" type="submit" busy={saving} busyLabel="Wird gespeichert">Änderungen speichern</Btn>
          </div>
        </form>
      )}

      {/* TISCHE */}
      {tab === "tables" && (
        <section className="sec">
          <div className="sec-head">
            <h2 className="sec-title">Tische</h2>
            <p className="sec-text">Name und Plätze werden beim Verlassen des Feldes gespeichert. Bereiche und Kombinationen legst du im nächsten Tab fest.</p>
          </div>
          {tables.length === 0 ? (
            <EmptyState title="Noch keine Tische" text="Lege den ersten Tisch an. Danach erscheinen Tischkarte und Tischvorschlag im Dashboard." action={<Btn variant="primary" onClick={addTable}><Icon name="plus" /> Ersten Tisch anlegen</Btn>} />
          ) : (
            <>
              <div className="table-row head" aria-hidden="true">
                <div>Name</div><div className="hide-s">Plätze</div><div className="hide-m">Bereich</div><div />
              </div>
              {tables.map((t,i) => (
                <div key={t.id} className="table-row">
                  <input className="inp" type="text" aria-label={`Name von ${t.name}`} value={t.name}
                    onChange={e => setTables(tables.map((tb,j) => j===i ? {...tb,name:e.target.value} : tb))}
                    onBlur={() => saveTable(t)}
                  />
                  <select className="inp hide-s" aria-label={`Plätze von ${t.name}`} value={t.capacity}
                    onChange={e => { const updated = tables.map((tb,j) => j===i ? {...tb,capacity:parseInt(e.target.value)} : tb); setTables(updated); saveTable(updated[i]); }}
                  >
                    {[1,2,3,4,5,6,7,8,10,12,15,20].map(n => <option key={n} value={n}>{n} Plätze</option>)}
                  </select>
                  <div className="row-cell hide-m ellipsis muted">{areaName(t)}{t.is_outdoor ? " · Außen" : ""}</div>
                  <IconBtn name="trash" label={`Tisch ${t.name} löschen`} onClick={() => askDeleteTable(t)} style={{ color: "var(--error)" }} />
                </div>
              ))}
              <button type="button" className="add-row" onClick={addTable} style={{ marginTop: 14 }}>
                <Icon name="plus" size={16} /> Tisch hinzufügen
              </button>
            </>
          )}
        </section>
      )}

      {/* BEREICHE UND GRUPPEN */}
      {tab === "groups" && (
        <section className="sec">
          <div className="sec-head">
            <h2 className="sec-title">{groupSection === "areas" ? "Bereiche" : "Zusammenschieben"}</h2>
            <div className="seg" role="tablist" aria-label="Bereiche oder Kombinationen">
              <button type="button" role="tab" aria-selected={groupSection === "areas"} onClick={() => setGroupSection("areas")}>Bereiche</button>
              <button type="button" role="tab" aria-selected={groupSection === "combine"} onClick={() => setGroupSection("combine")}>Zusammenschieben</button>
            </div>
          </div>

          {groupSection === "areas" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <p className="sec-text">
                Bereiche sagen, wo ein Tisch steht: Terrasse, Garten, Wintergarten. Bereiche mit dem Schalter Außenbereich sind wetterabhängig. Bei Regenprognose warnt dich das Dashboard, wenn dort Gäste reserviert sind. Tische ohne Bereich zählen als Innenbereich.
              </p>

              {areasMissing && (
                <div className="note error" role="alert">
                  <strong>Bereiche sind noch nicht aktiviert.</strong> Die Tabelle areas fehlt in der Datenbank. Einmal <code>migrations/bereiche.sql</code> im Supabase SQL Editor ausführen und diese Seite neu laden. Bis dahin funktionieren alle anderen Einstellungen normal.
                </div>
              )}

              {areas.map(area => {
                const areaTables = tables.filter(t => t.area_id === area.id);
                return (
                  <div key={area.id} className="card">
                    <div className="card-head">
                      <input
                        className="inp"
                        style={{ fontWeight: 600 }}
                        type="text"
                        aria-label="Name des Bereichs"
                        value={area.name}
                        onChange={e => setAreas(areas.map(a => a.id===area.id ? {...a, name:e.target.value} : a))}
                        onBlur={e => renameArea(area, e.target.value)}
                      />
                      <span className="muted num" style={{ whiteSpace: "nowrap", fontSize: "var(--t-md)" }}>
                        {areaTables.length} {areaTables.length === 1 ? "Tisch" : "Tische"}
                      </span>
                      <IconBtn name="trash" label={`Bereich ${area.name} löschen`} onClick={() => askDeleteArea(area)} style={{ color: "var(--error)" }} />
                    </div>
                    <label className="check">
                      <input type="checkbox" checked={area.is_outdoor} onChange={e => setAreaOutdoor(area, e.target.checked)} />
                      Außenbereich, wetterabhängig
                    </label>
                    <div className="field-hint">Tische diesem Bereich zuordnen:</div>
                    <div className="tiles">
                      {tables.map(t => {
                        const isHere = t.area_id === area.id;
                        const otherArea = !isHere && t.area_id ? areaName(t) : "";
                        return (
                          <button key={t.id} type="button" className="tile" aria-pressed={isHere} onClick={() => assignTableToArea(t, isHere ? null : area.id)}>
                            {t.name} <small>{t.capacity} Pl.{otherArea ? ` · ${otherArea}` : ""}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {showNewArea ? (
                <div className="card highlight">
                  <div className="h-sm">Neuer Bereich</div>
                  <Field label="Name" htmlFor="na-name">
                    <input id="na-name" className="inp" type="text" placeholder="Zum Beispiel Terrasse" value={newAreaName} onChange={e => setNewAreaName(e.target.value)} />
                  </Field>
                  <label className="check">
                    <input type="checkbox" checked={newAreaOutdoor} onChange={e => setNewAreaOutdoor(e.target.checked)} />
                    Außenbereich, wetterabhängig
                  </label>
                  <div className="field-hint">Tische zuordnen (optional):</div>
                  <div className="tiles">
                    {tables.map(t => {
                      const isSelected = newAreaTables.includes(t.id);
                      const otherArea = t.area_id ? areaName(t) : "";
                      return (
                        <button key={t.id} type="button" className="tile" aria-pressed={isSelected} onClick={() => {
                          if (isSelected) setNewAreaTables(newAreaTables.filter(id => id !== t.id));
                          else setNewAreaTables([...newAreaTables, t.id]);
                        }}>
                          {t.name} <small>{t.capacity} Pl.{otherArea && !isSelected ? ` · ${otherArea}` : ""}</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="form-actions">
                    <Btn variant="ghost" onClick={() => { setShowNewArea(false); setNewAreaName(""); setNewAreaOutdoor(false); setNewAreaTables([]); }}>Abbrechen</Btn>
                    <Btn variant="primary" onClick={createArea} disabled={!newAreaName.trim()}>Bereich anlegen</Btn>
                  </div>
                </div>
              ) : (
                <button type="button" className="add-row" onClick={() => setShowNewArea(true)}><Icon name="plus" size={16} /> Neuen Bereich anlegen</button>
              )}

              <p className="sec-text">
                Innenbereich (kein Bereich zugeordnet): {tables.filter(t => !t.area_id).map(t => t.name).join(", ") || "keine Tische"}
              </p>
            </div>
          )}

          {groupSection === "combine" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <p className="sec-text">
                Hier legst du fest, welche Tische zusammengeschoben werden können. Butlery nutzt das automatisch für größere Gruppen.
              </p>
              {getGroups().map((g, i) => (
                <div key={i} className="card">
                  <div className="card-head">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span className="h-sm">Kombination {i+1}</span>
                      <span className="badge">{g.totalCapacity} Plätze zusammen</span>
                    </div>
                    <IconBtn name="trash" label={`Kombination ${i+1} auflösen`} onClick={() => askDeleteGroup(g.tables)} style={{ color: "var(--error)" }} />
                  </div>
                  <div className="tiles">
                    {g.tables.map(t => (
                      <span key={t.id} className="tile" aria-disabled="true" style={{ cursor: "default" }}>
                        {t.name} <small>{t.capacity} Pl. · {areaName(t)}</small>
                      </span>
                    ))}
                  </div>
                  {g.areaNames.length > 1 && (
                    <div className="field-hint">Tische liegen in unterschiedlichen Bereichen ({g.areaNames.join(", ")}).</div>
                  )}
                </div>
              ))}
              {getGroups().length === 0 && !showNewGroup && (
                <EmptyState title="Noch keine Kombination" text="Ohne Kombinationen bekommt eine größere Gruppe nur dann einen Tisch, wenn ein einzelner groß genug ist." />
              )}
              {showNewGroup ? (
                <div className="card highlight">
                  <div className="h-sm">Neue Kombination</div>
                  <div className="field-hint">Mindestens zwei Tische auswählen. Tische, die schon in einer Kombination sind, lassen sich nicht wählen.</div>
                  <div className="tiles">
                    {tables.map(t => {
                      const isSelected = groupSelection.includes(t.id);
                      const isInOtherGroup = tablesInGroups.has(t.id);
                      return (
                        <button key={t.id} type="button" className="tile" aria-pressed={isSelected} disabled={isInOtherGroup} onClick={() => {
                          if (isSelected) setGroupSelection(groupSelection.filter(id => id !== t.id));
                          else setGroupSelection([...groupSelection, t.id]);
                        }}>
                          {t.name} <small>{t.capacity} Pl.</small>
                        </button>
                      );
                    })}
                  </div>
                  {groupSelection.length >= 2 && (
                    <div className="note ok num">
                      Zusammen {groupSelection.reduce((sum, id) => sum + (tables.find(t => t.id === id)?.capacity || 0), 0)} Plätze.
                      {new Set(groupSelection.map(id => { const t = tables.find(x => x.id === id); return t ? areaName(t) : "Innen"; })).size > 1 ? " Die Tische liegen in unterschiedlichen Bereichen." : ""}
                    </div>
                  )}
                  <div className="form-actions">
                    <Btn variant="ghost" onClick={() => { setShowNewGroup(false); setGroupSelection([]); }}>Abbrechen</Btn>
                    <Btn variant="primary" onClick={saveNewGroup} disabled={groupSelection.length < 2}>Kombination anlegen</Btn>
                  </div>
                </div>
              ) : (
                <button type="button" className="add-row" onClick={() => setShowNewGroup(true)}><Icon name="plus" size={16} /> Neue Kombination anlegen</button>
              )}
            </div>
          )}
        </section>
      )}

      {/* OEFFNUNGSZEITEN */}
      {tab === "hours" && (
        <form onSubmit={e => { e.preventDefault(); saveHours(); }} noValidate>
          <section className="sec">
            <div className="sec-head">
              <h2 className="sec-title">Öffnungszeiten</h2>
              <p className="sec-text">Buchungsseite, WhatsApp-Assistenz und Tischkarte richten sich danach.</p>
            </div>
            {DAYS.map((day,i) => {
              const h = hours[i];
              if (!h) return null;
              return (
                <div key={i} className="hours-row">
                  <span style={{ fontWeight: 600 }}>{day}</span>
                  <div className="hours-times">
                    {h.is_closed ? (
                      <span className="muted">Geschlossen</span>
                    ) : (
                      <>
                        <input className="inp" type="time" aria-label={`${day}: öffnet um`} value={h.open_time} onChange={e => setHours(hours.map((hr,j) => j===i ? {...hr,open_time:e.target.value} : hr))} />
                        <span className="muted">bis</span>
                        <input className="inp" type="time" aria-label={`${day}: schließt um`} value={h.close_time} onChange={e => setHours(hours.map((hr,j) => j===i ? {...hr,close_time:e.target.value} : hr))} />
                      </>
                    )}
                  </div>
                  <label className="check" style={{ color: "var(--muted)" }}>
                    <input type="checkbox" checked={h.is_closed} onChange={e => setHours(hours.map((hr,j) => j===i ? {...hr,is_closed:e.target.checked} : hr))} />
                    Ruhetag
                  </label>
                </div>
              );
            })}
          </section>
          <div className="form-actions">
            <Btn variant="primary" size="lg" type="submit" busy={saving} busyLabel="Wird gespeichert">Öffnungszeiten speichern</Btn>
          </div>
        </form>
      )}

      </div>{/* Ende Inhalt */}
      </div>{/* Ende settings */}

      <ConfirmDialog state={confirm} busy={confirmBusy} onCancel={() => { if (!confirmBusy) setConfirm(null); }} />
    </DashboardShell>
  );
}
