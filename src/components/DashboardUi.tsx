"use client";

import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

/* ============================================================================
   Bausteine fuer das Dashboard. Keine Bibliothek, keine Icon-Fonts: alles
   sind kleine Komponenten auf den Klassen aus dashboard.css. Farben kommen
   ausschliesslich aus den Tokens in globals.css.
   ========================================================================== */

/* ---- Icons (Inline-SVG, 24er Raster, Strichstaerke 1.6) ----------------- */
export type IconName =
  | "today" | "plus" | "settings" | "logout" | "external" | "x" | "check"
  | "chevron-left" | "chevron-right" | "trash" | "warning" | "search" | "calendar"
  | "globe" | "message" | "phone" | "walk" | "more" | "note" | "paw" | "clock" | "table";

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const d: Record<IconName, ReactNode> = {
    today: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" {...p}/><path d="M3.5 10h17M8 3v4M16 3v4" {...p}/><path d="M8 14h3" {...p} strokeWidth={2}/></>,
    plus: <path d="M12 5v14M5 12h14" {...p}/>,
    settings: <><circle cx="12" cy="12" r="3" {...p}/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" {...p}/></>,
    logout: <path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9M16 16l4-4-4-4M20 12H9" {...p}/>,
    external: <path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" {...p}/>,
    x: <path d="M6 6l12 12M18 6L6 18" {...p}/>,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" {...p}/>,
    "chevron-left": <path d="M15 5l-7 7 7 7" {...p}/>,
    "chevron-right": <path d="M9 5l7 7-7 7" {...p}/>,
    trash: <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v6M14 11v6" {...p}/>,
    warning: <><path d="M12 3.5 21.5 20h-19L12 3.5z" {...p}/><path d="M12 10v4.5M12 17.5v.5" {...p}/></>,
    search: <><circle cx="11" cy="11" r="6.5" {...p}/><path d="M16 16l4.5 4.5" {...p}/></>,
    calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" {...p}/><path d="M3.5 10h17M8 3v4M16 3v4" {...p}/></>,
    globe: <><circle cx="12" cy="12" r="8.5" {...p}/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17" {...p}/></>,
    message: <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z" {...p}/>,
    phone: <path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 5 5.1 1.5 1.5 0 0 1 6.5 3.5z" {...p}/>,
    walk: <><circle cx="13" cy="4.5" r="1.8" {...p}/><path d="M10 21l2-6-2.5-2 .8-4.5 3.2-1 2.5 3 3 1M9 12.5l-1.5 1.2L6 19M13.5 15l2.5 2 1 4" {...p}/></>,
    more: <><circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/></>,
    note: <><path d="M6 3.5h9l4 4v13H6z" {...p}/><path d="M15 3.5v4h4M9 12h6M9 16h4" {...p}/></>,
    paw: <><circle cx="8" cy="7" r="1.8" {...p}/><circle cx="16" cy="7" r="1.8" {...p}/><circle cx="4.5" cy="12" r="1.6" {...p}/><circle cx="19.5" cy="12" r="1.6" {...p}/><path d="M12 11.5c3 0 5.5 2.6 5.5 5 0 1.6-1.2 2.5-2.6 2.5-1.1 0-1.8-.6-2.9-.6s-1.8.6-2.9.6c-1.4 0-2.6-.9-2.6-2.5 0-2.4 2.5-5 5.5-5z" {...p}/></>,
    clock: <><circle cx="12" cy="12" r="8.5" {...p}/><path d="M12 7.5V12l3 2" {...p}/></>,
    table: <><rect x="3.5" y="6" width="17" height="5" rx="1.5" {...p}/><path d="M6.5 11v7M17.5 11v7M6.5 14h11" {...p}/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{d[name]}</svg>;
}

/* ---- Knoepfe ------------------------------------------------------------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "dark" | "danger" | "danger-solid";
  size?: "md" | "lg";
  busy?: boolean;
  busyLabel?: string;
  block?: boolean;
};

export function Btn({ variant = "secondary", size = "md", busy, busyLabel, block, className, children, disabled, type = "button", ...rest }: BtnProps) {
  return (
    <button
      type={type}
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={["btn", `btn-${variant}`, size === "lg" ? "btn-lg" : "", block ? "btn-block" : "", className || ""].join(" ").trim()}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function IconBtn({ label, name, size = "md", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; name: IconName; size?: "md" | "lg" }) {
  return (
    <button type="button" {...rest} aria-label={label} title={label} className={["btn btn-ghost btn-icon", size === "lg" ? "btn-lg" : "", className || ""].join(" ").trim()}>
      <Icon name={name} />
    </button>
  );
}

/* ---- Status und Kanal --------------------------------------------------- */
export const STATUS_LABEL: Record<string, string> = {
  confirmed: "Bestätigt",
  pending: "Ausstehend",
  cancelled: "Storniert",
  completed: "Abgeschlossen",
};

export function StatusText({ status }: { status: string }) {
  const tone = status === "confirmed" ? "ok" : status === "pending" ? "pending" : status === "cancelled" ? "cancel" : "done";
  return <span className={`status status-${tone}`}>{STATUS_LABEL[status] || status}</span>;
}

export function channelLabel(channel: string): string {
  switch (channel) {
    case "online": return "Online";
    case "whatsapp": return "WhatsApp";
    case "phone": return "Telefon";
    case "walkin": return "Walk-in";
    case "system": return "System";
    default: return channel;
  }
}

export function channelIcon(channel: string): IconName {
  switch (channel) {
    case "whatsapp": return "message";
    case "phone": return "phone";
    case "walkin": return "walk";
    default: return "globe";
  }
}

export function Channel({ channel }: { channel: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ color: "var(--muted)", display: "inline-flex" }}><Icon name={channelIcon(channel)} size={15} /></span>
      {channelLabel(channel)}
    </span>
  );
}

/** Einheitliches Kennzeichen fuer Funktionen, die noch nicht fertig sind. */
export function DevBadge() {
  return <span className="badge badge-dev">In Entwicklung</span>;
}

/* ---- Felder ------------------------------------------------------------- */
export function Field({ label, hint, required, htmlFor, children }: { label: string; hint?: string; required?: boolean; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>
        {label}{required && <span className="req" aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

/* ---- Dialoge ------------------------------------------------------------- */
type DialogProps = {
  title: string;
  text?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Kein Schliessen ueber Overlay/Escape, wenn eine Entscheidung noetig ist. */
  blocking?: boolean;
};

export function Dialog({ title, text, onClose, children, footer, wide, blocking }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // onClose im Ref halten: ein inline uebergebener Callback darf den Effekt
  // nicht bei jedem Re-Render neu starten (sonst springt der Fokus beim Tippen).
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const prev = document.activeElement as HTMLElement | null;
    // Fokus in den Dialog: erstes Formularfeld, sonst der Dialog selbst.
    // Bewusst kein Knopf, damit ein Enter nicht versehentlich eine Aktion
    // ausloest (in Rueckfragen waere das der rote).
    const first = el.querySelector<HTMLElement>("input, select, textarea");
    (first || el).focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !blocking) closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prev?.focus?.({ preventScroll: true });
    };
  }, [blocking]);

  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget && !blocking) onClose(); }}>
      <div ref={ref} className={`dialog${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="dialog-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="dialog-title" id={titleId}>{title}</h3>
            {text && <p className="dialog-text">{text}</p>}
          </div>
          {!blocking && <IconBtn data-close name="x" label="Schließen" onClick={onClose} />}
        </div>
        {children && <div className="dialog-body">{children}</div>}
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
}

export type ConfirmState = {
  title: string;
  text: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
} | null;

/** Rueckfrage vor destruktiven Aktionen. Der bestaetigende Knopf steht
    rechts und ist der einzige rote. */
export function ConfirmDialog({ state, busy, onCancel }: { state: ConfirmState; busy?: boolean; onCancel: () => void }) {
  if (!state) return null;
  return (
    <Dialog
      title={state.title}
      text={state.text}
      onClose={onCancel}
      footer={
        <>
          <Btn variant="ghost" onClick={onCancel} disabled={busy}>Abbrechen</Btn>
          <Btn variant={state.danger ? "danger-solid" : "primary"} busy={busy} busyLabel="Bitte warten" onClick={() => state.onConfirm()}>
            {state.confirmLabel}
          </Btn>
        </>
      }
    />
  );
}

/* ---- Zustaende ----------------------------------------------------------- */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="sk-rows" aria-busy="true" aria-label="Wird geladen">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="sk-row">
          <div className="sk" style={{ height: 14, width: 44 }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <div className="sk" style={{ height: 12, width: `${44 + ((i * 17) % 30)}%` }} />
            <div className="sk" style={{ height: 10, width: `${28 + ((i * 11) % 25)}%` }} />
          </div>
          <div className="sk" style={{ height: 12, width: 84, justifySelf: "end" }} />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {text && <div className="empty-text">{text}</div>}
      {action}
    </div>
  );
}

export function ErrorPage({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return (
    <div className="db error-page">
      <div className="error-card" role="alert">
        <span style={{ color: "var(--error)" }}><Icon name="warning" size={26} /></span>
        <h2>{title}</h2>
        <p>{text}</p>
        <Btn variant="primary" onClick={onRetry}>Erneut versuchen</Btn>
      </div>
    </div>
  );
}

/* ---- Formatierung --------------------------------------------------------- */
export function fmtDateLong(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
}
export function fmtDateShort(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("de-AT", { weekday: "short", day: "numeric", month: "short" });
}
export function persons(n: number) {
  return `${n} ${n === 1 ? "Person" : "Personen"}`;
}
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() || "").join("") || "B";
}
/** Lokales Datum als YYYY-MM-DD (nicht UTC wie toISOString). */
export function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function shiftDate(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T00:00:00`);
  d.setDate(d.getDate() + delta);
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
