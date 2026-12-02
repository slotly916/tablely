/**
 * Tischverfuegbarkeit und Tischvorschlag, gemeinsam fuer Dashboard
 * (Walk-in, Details, Tisch zuweisen) und die Seite "Neue Reservierung".
 *
 * Die Logik ist die bisherige aus dem Walk-in-Dialog: ein Tisch gilt als
 * belegt, wenn eine aktive Reservierung (alles ausser storniert, inklusive
 * Schlechtwetter-Puffer mit channel "system") ihn im Zeitfenster
 * [Start, Start + stay_duration) ueberlappt. Vorschlag: kleinster passender
 * freier Einzeltisch, sonst die erste freie Kombination aus combinable_with,
 * die reicht.
 */

export type AvailTable = {
  id: string;
  name: string;
  capacity: number;
  combinable_with?: string[] | null;
  is_outdoor?: boolean | null;
  area_id?: string | null;
};

export type AvailReservation = {
  id: string;
  date: string;
  time: string;
  status: string;
  channel: string;
  party_size: number;
  table_id: string | null;
  table_ids: string[] | null;
};

export type Suggestion =
  | { kind: "single"; tables: AvailTable[]; capacity: number }
  | { kind: "combo"; tables: AvailTable[]; capacity: number };

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(m: number): string {
  const mm = ((m % 1440) + 1440) % 1440;
  return `${Math.floor(mm / 60).toString().padStart(2, "0")}:${(mm % 60).toString().padStart(2, "0")}`;
}

export function reservedTableIds(r: { table_id: string | null; table_ids: string[] | null }): string[] {
  if (r.table_ids && r.table_ids.length > 0) return r.table_ids;
  if (r.table_id) return [r.table_id];
  return [];
}

/** Belegt ein anderer aktiver Eintrag den Tisch im Zeitfenster? */
export function isTableOccupied(
  tableId: string,
  date: string,
  time: string,
  reservations: AvailReservation[],
  stayDuration: number,
  excludeId?: string
): boolean {
  const start = timeToMinutes(time);
  const end = start + stayDuration;
  return reservations.some(r => {
    if (r.id === excludeId) return false;
    if (r.date !== date || r.status === "cancelled") return false;
    if (!reservedTableIds(r).includes(tableId)) return false;
    const s = timeToMinutes(r.time);
    const e = s + stayDuration;
    return start < e && end > s;
  });
}

/** Alle Tische, die im Zeitfenster frei sind. */
export function freeTablesAt(
  tables: AvailTable[],
  reservations: AvailReservation[],
  date: string,
  time: string,
  stayDuration: number,
  excludeId?: string
): AvailTable[] {
  return tables.filter(t => !isTableOccupied(t.id, date, time, reservations, stayDuration, excludeId));
}

/** Vorschlag fuer eine Personenzahl: kleinster freier Einzeltisch, sonst Kombination. */
export function suggestTables(
  tables: AvailTable[],
  reservations: AvailReservation[],
  date: string,
  time: string,
  party: number,
  stayDuration: number,
  excludeId?: string
): Suggestion | null {
  if (!Number.isFinite(party) || party <= 0) return null;
  const free = (id: string) => !isTableOccupied(id, date, time, reservations, stayDuration, excludeId);

  const single = tables
    .filter(t => t.capacity >= party && free(t.id))
    .sort((a, b) => a.capacity - b.capacity)[0];
  if (single) return { kind: "single", tables: [single], capacity: single.capacity };

  for (const t of tables) {
    if (!t.combinable_with || t.combinable_with.length === 0) continue;
    if (!free(t.id)) continue;
    const others = t.combinable_with
      .map(id => tables.find(x => x.id === id))
      .filter((x): x is AvailTable => !!x);
    if (!others.every(o => free(o.id))) continue;
    const capacity = t.capacity + others.reduce((sum, o) => sum + o.capacity, 0);
    if (capacity >= party) return { kind: "combo", tables: [t, ...others], capacity };
  }
  return null;
}

/** Gesamtplaetze einer Tischauswahl. */
export function capacityOf(tables: AvailTable[]): number {
  return tables.reduce((sum, t) => sum + (t.capacity || 0), 0);
}

/** Tischnamen fuer die Anzeige, "Tisch 3 + Tisch 4". */
export function tableNames(ids: string[], tables: AvailTable[]): string {
  return ids.map(id => tables.find(t => t.id === id)?.name).filter(Boolean).join(" + ");
}
