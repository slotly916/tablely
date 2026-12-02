"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, initials, type IconName } from "@/components/DashboardUi";

/* ============================================================================
   Rahmen aller Dashboard-Seiten: schmale Leiste links (Logo-Zeichen, drei
   Punkte mit Beschriftung, unten Restaurant-Initialen, Buchungsseite,
   Abmelden), am Handy als untere Tab-Leiste. Rechts davon Seitenkopf mit
   Titel, Untertitel und Aktionen, darunter der Inhalt.

   Der aktive Punkt kommt aus dem Pfad, nicht aus der Seite.
   ========================================================================== */

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Heute", icon: "today" },
  { href: "/dashboard/new", label: "Neu", icon: "plus" },
  { href: "/dashboard/settings", label: "Einstellungen", icon: "settings" },
];

type Props = {
  title: string;
  subtitle?: ReactNode;
  /** Rechts im Seitenkopf: Datumswahl, Knoepfe, Statusmeldung. */
  actions?: ReactNode;
  restaurantName?: string | null;
  slug?: string | null;
  onLogout?: () => void;
  /** Schmalere Textspalte fuer Formulare. */
  narrow?: boolean;
  children: ReactNode;
};

export default function DashboardShell({ title, subtitle, actions, restaurantName, slug, onLogout, narrow, children }: Props) {
  const pathname = usePathname();

  return (
    <div className="db">
      <aside className="rail">
        <Link href="/dashboard" className="rail-mark" aria-label="Butlery, zum Dashboard">
          <img src="/butlery-mark.png" alt="" width={353} height={353} />
        </Link>
        <nav className="rail-nav" aria-label="Dashboard">
          {NAV.map(item => {
            const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} title={item.label}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="rail-foot">
          {restaurantName && (
            <div className="rail-avatar" title={restaurantName} aria-label={restaurantName}>{initials(restaurantName)}</div>
          )}
          {slug && (
            <a className="rail-btn" href={`/book/${slug}`} target="_blank" rel="noopener noreferrer" aria-label="Buchungsseite öffnen" title="Buchungsseite öffnen">
              <Icon name="external" />
            </a>
          )}
          {onLogout && (
            <button type="button" className="rail-btn" onClick={onLogout} aria-label="Abmelden" title="Abmelden">
              <Icon name="logout" />
            </button>
          )}
        </div>
      </aside>

      <main className="db-main">
        <header className="db-head">
          <div style={{ minWidth: 0 }}>
            <h1 className="db-title">{title}</h1>
            {subtitle && <div className="db-subtitle">{subtitle}</div>}
          </div>
          {actions && <div className="db-head-actions">{actions}</div>}
        </header>
        <div className={`db-body${narrow ? " narrow" : ""}`}>{children}</div>
      </main>
    </div>
  );
}
