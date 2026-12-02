"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { errorText } from "@/components/Toast";
import { Btn, IconBtn } from "@/components/DashboardUi";
import { RAIN_BAR_COLOR, WeatherIcon, weatherText } from "@/components/WeatherIcons";
import {
  BUFFER_CHANNEL,
  BUFFER_GUEST_NAME,
  BUFFER_NOTES,
  BufferHour,
  BufferReservation,
  BufferTable,
  bufferReservationsOn,
  bufferSlots,
  dismissKey,
  findIndoorBufferTables,
  openingHourFor,
  outdoorReservationsOn,
  tableIdsOf,
} from "@/lib/weatherBuffer";

type WeatherDay = {
  date: string;
  precipitation_probability_max: number;
  precipitation_sum: number;
  weathercode: number;
  is_rainy: boolean;
};

type WeatherHour = {
  time: string;
  temperature: number;
  precipitation_probability: number;
  weathercode: number;
};

type WeatherCurrent = {
  temperature: number;
  weathercode: number;
  is_day: boolean;
};

type Loaded = {
  status: "loading" | "ok" | "location" | "error";
  current: WeatherCurrent | null;
  hours: WeatherHour[];
  rainStart: Record<string, string>;
  days: WeatherDay[];
};

type Props = {
  restaurantId: string;
  tables: BufferTable[];
  reservations: BufferReservation[];
  openingHours: BufferHour[];
  stayDuration: number;
  onBufferChange: () => void | Promise<void>;
  onRemoveBuffer: (date: string) => Promise<void>;
  removingBuffer: boolean;
  showError: (message: string) => void;
  showSuccess: (message: string) => void;
  /** Frueher: schmale Variante. Das Panel hat nur noch eine Breite, die
      Eigenschaft bleibt der Aufrufer-Kompatibilitaet wegen erhalten. */
  compact?: boolean;
  /** Wird gesetzt, wenn das Panel ausgeblendet werden koennen soll. */
  onHide?: () => void;
};

// Standortbezogene Gruende: dann hilft ein Blick in die Einstellungen.
const LOCATION_REASONS = ["no_address", "geocode_failed", "no_coordinates"];

function formatLongDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
}

/* Dashboard-Widget in der rechten Spalte: Zeile 1 aktuelles Wetter, Zeile 2
   Stundenverlauf mit Regenbalken, Zeile 3 Empfehlung nur bei relevantem Regen.
   Styles kommen aus dashboard.css (Klassen side-* und wx-*). */
export default function WeatherPanel({
  restaurantId,
  tables,
  reservations,
  openingHours,
  stayDuration,
  onBufferChange,
  onRemoveBuffer,
  removingBuffer,
  showError,
  showSuccess,
  onHide,
}: Props) {
  const [weather, setWeather] = useState<Loaded>({
    status: "loading", current: null, hours: [], rainStart: {}, days: [],
  });
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [savingDate, setSavingDate] = useState("");

  useEffect(() => {
    if (!restaurantId) return;
    let active = true;

    (async () => {
      try {
        const res = await fetch(`/api/weather?restaurant_id=${encodeURIComponent(restaurantId)}`);
        const data = res.ok ? await res.json() : null;
        if (!active) return;

        if (!data?.available) {
          // Kein Crash und kein leeres Loch: das Widget zeigt einen dezenten
          // Hinweis, damit klar ist warum kein Wetter da ist.
          setWeather({
            status: LOCATION_REASONS.includes(data?.reason) ? "location" : "error",
            current: null, hours: [], rainStart: {}, days: [],
          });
          return;
        }

        setWeather({
          status: "ok",
          current: data.current ?? null,
          hours: Array.isArray(data.hours) ? data.hours : [],
          rainStart: data.rain_start || {},
          days: Array.isArray(data.days) ? data.days : [],
        });

        // "Nein, danke" wird pro Tag im localStorage gemerkt.
        setDismissed(
          (data.days as WeatherDay[] || [])
            .map(d => d.date)
            .filter(date => {
              try { return window.localStorage.getItem(dismissKey(restaurantId, date)) === "1"; }
              catch { return false; }
            })
        );
      } catch (e) {
        console.error("Wetter laden fehlgeschlagen:", e);
        if (active) setWeather(prev => ({ ...prev, status: "error" }));
      }
    })();

    return () => { active = false; };
  }, [restaurantId]);

  const dismiss = useCallback((date: string) => {
    try { window.localStorage.setItem(dismissKey(restaurantId, date), "1"); } catch {}
    setDismissed(prev => (prev.includes(date) ? prev : [...prev, date]));
  }, [restaurantId]);

  async function holdTables(date: string, chosen: BufferTable[]) {
    const hour = openingHourFor(date, openingHours);
    if (!hour || hour.is_closed) {
      showError("Für diesen Tag sind keine Öffnungszeiten hinterlegt. Es können keine Tische freigehalten werden.");
      return;
    }

    const slots = bufferSlots(hour, stayDuration);
    if (slots.length === 0) {
      showError("Die Öffnungszeiten dieses Tages ergeben keine blockierbaren Zeitfenster.");
      return;
    }

    const rows = chosen.flatMap(t =>
      slots.map(time => ({
        restaurant_id: restaurantId,
        table_id: t.id,
        table_ids: [t.id],
        guest_name: BUFFER_GUEST_NAME,
        guest_phone: null,
        party_size: t.capacity,
        date,
        time,
        channel: BUFFER_CHANNEL,
        status: "confirmed",
        notes: BUFFER_NOTES,
      }))
    );

    setSavingDate(date);
    const supabase = createClient();
    const { error } = await supabase.from("reservations").insert(rows);
    setSavingDate("");

    if (error) {
      console.error("Schlechtwetter-Puffer anlegen fehlgeschlagen:", error);
      showError(errorText("Die Tische konnten nicht freigehalten werden.", error));
      return;
    }

    showSuccess(`${chosen.map(t => t.name).join(", ")} freigehalten.`);
    await onBufferChange();
  }

  const header = (
    <div className="side-head">
      <span className="side-title">Wetter</span>
      {onHide && <IconBtn name="x" label="Wetter ausblenden" onClick={onHide} />}
    </div>
  );

  // Waehrend des Ladens steht der Rahmen schon, damit nichts springt.
  if (weather.status === "loading") {
    return (
      <div aria-busy="true">
        {header}
        <div className="panel-skel">
          <div className="sk" style={{ width: 28, height: 28, borderRadius: "50%" }} />
          <div className="sk" style={{ width: 52, height: 20 }} />
          <div className="sk" style={{ width: 90, height: 12 }} />
        </div>
      </div>
    );
  }

  if (weather.status !== "ok") {
    return (
      <div>
        {header}
        <div className="side-empty">
          {weather.status === "location"
            ? "Standort nicht gefunden. Adresse in den Einstellungen prüfen, dann erscheint hier die Vorhersage."
            : "Wetterdaten sind gerade nicht verfügbar."}
        </div>
      </div>
    );
  }

  const today = new Date().toISOString().split("T")[0];

  // Erster relevanter Regentag: Regen erwartet UND Gäste auf Außenplätzen.
  const relevant = weather.days
    .filter(d => d.is_rainy && d.date >= today && !dismissed.includes(d.date))
    .map(d => {
      const outdoorRes = outdoorReservationsOn(reservations, tables, d.date);
      const persons = outdoorRes.reduce((sum, r) => sum + (r.party_size || 0), 0);
      const buffer = bufferReservationsOn(reservations, d.date);
      const bufferNames = Array.from(new Set(buffer.flatMap(r => tableIdsOf(r))))
        .map(id => tables.find(t => t.id === id)?.name)
        .filter(Boolean) as string[];
      return {
        day: d,
        persons,
        bufferActive: buffer.length > 0,
        bufferNames,
        suggestion: buffer.length > 0 ? null : findIndoorBufferTables(tables, reservations, d.date, persons),
      };
    })
    .find(w => w.persons > 0);

  const currentCode = weather.current?.weathercode ?? weather.days[0]?.weathercode ?? 0;
  const isDay = weather.current?.is_day ?? true;

  const rainWhen = relevant
    ? (relevant.day.date === today
        ? (weather.rainStart[relevant.day.date] ? `Regen ab etwa ${weather.rainStart[relevant.day.date]} Uhr.` : "Heute Regen erwartet.")
        : (weather.rainStart[relevant.day.date]
            ? `Regen am ${formatLongDate(relevant.day.date)} ab etwa ${weather.rainStart[relevant.day.date]} Uhr.`
            : `Regen erwartet am ${formatLongDate(relevant.day.date)}.`))
    : "";

  return (
    <div>
      {header}

      {/* 1 JETZT */}
      <div className="wx-now">
        <WeatherIcon code={currentCode} isDay={isDay} size={28} />
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
          {weather.current && <span className="wx-temp num">{weather.current.temperature}°</span>}
          <span className="wx-text">{weatherText(currentCode, isDay)}</span>
        </div>
      </div>

      {/* 2 HEUTE-VERLAUF */}
      {weather.hours.length > 0 && (
        <div className="wx-hours" aria-label="Stundenverlauf">
          {weather.hours.map(h => {
            const pct = h.precipitation_probability;
            const barMax = 16;
            return (
              <div key={h.time} className="wx-hour" title={pct > 0 ? `${h.time.slice(11, 16)} Uhr, ${pct} % Regenwahrscheinlichkeit` : `${h.time.slice(11, 16)} Uhr`}>
                <div className="wx-hour-t num">{h.time.slice(11, 16)}</div>
                <WeatherIcon code={h.weathercode} isDay={h.time.slice(11, 13) >= "07" && h.time.slice(11, 13) < "20"} size={17} />
                <div className="wx-hour-temp num">{h.temperature}°</div>
                <div className="wx-bar">
                  {pct > 0 && <i style={{ height: `${Math.max(3, Math.round((pct / 100) * barMax))}px`, background: RAIN_BAR_COLOR }} />}
                </div>
                <div className="wx-hour-p num">{pct >= 10 ? `${pct} %` : ""}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3 EMPFEHLUNG, nur wenn relevant */}
      {relevant && (
        <div className="wx-reco">
          {relevant.bufferActive ? (
            <>
              <p>
                Schlechtwetter-Puffer aktiv: {relevant.bufferNames.join(", ") || "Tische"}
                {relevant.day.date !== today ? ` (${formatLongDate(relevant.day.date)})` : ""}.
              </p>
              <div className="wx-reco-actions">
                <Btn variant="secondary" onClick={() => onRemoveBuffer(relevant.day.date)} busy={removingBuffer} busyLabel="Wird aufgehoben">Aufheben</Btn>
              </div>
            </>
          ) : (
            <>
              <p>
                {rainWhen} {relevant.persons} {relevant.persons === 1 ? "Person ist" : "Personen sind"} auf Außenplätzen reserviert.
                {relevant.suggestion && relevant.suggestion.length > 0
                  ? ` Empfehlung: ${relevant.suggestion.map(t => t.name).join(", ")} innen freihalten.`
                  : " Aktuell sind nicht genug freie Innentische vorhanden."}
              </p>
              <div className="wx-reco-actions">
                <Btn variant="ghost" onClick={() => dismiss(relevant.day.date)}>Nein, danke</Btn>
                {relevant.suggestion && relevant.suggestion.length > 0 && (
                  <Btn variant="primary" onClick={() => holdTables(relevant.day.date, relevant.suggestion as BufferTable[])} busy={savingDate === relevant.day.date} busyLabel="Wird freigehalten">
                    Tische freihalten
                  </Btn>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
