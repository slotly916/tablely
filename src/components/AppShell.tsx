"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { inter } from "@/lib/fonts";

/* ============================================================================
   Rahmen fuer die App-Seiten ausserhalb des Dashboards: Login, Registrierung,
   Passwort, Onboarding, Upgrade, Feedback, Buchungsseite, Admin.

   Gleiche Sprache wie das Dashboard (Inter, Hairlines, Tokens aus
   globals.css, Klassen aus dashboard.css unter .db). Oben eine schmale
   Leiste mit Wortmarke, in der Mitte eine Spalte in drei Breiten, unten die
   rechtlichen Links.
   ========================================================================== */

type Props = {
  width?: "sm" | "md" | "lg";
  /** Rechts in der Kopfleiste, z. B. ein Link zurueck ins Dashboard. */
  right?: ReactNode;
  /** Eigener Kopf statt der Butlery-Wortmarke (Buchungsseite: Restaurantname). */
  brand?: ReactNode;
  /** Ohne Karte: Inhalt steht direkt auf der Flaeche (Plan-Raster, Admin). */
  plain?: boolean;
  children: ReactNode;
};

export default function AppShell({ width = "sm", right, brand, plain, children }: Props) {
  return (
    <div className={`db app ${inter.variable}`}>
      <header className="app-top">
        {brand ?? (
          <Link href="/" className="app-brand" aria-label="Butlery, zur Startseite">
            <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="Butlery" />
          </Link>
        )}
        {right && <div className="app-top-right">{right}</div>}
      </header>
      <main className="app-main">
        <div className={`app-box ${width}${plain ? " plain" : ""}`}>{children}</div>
      </main>
      <footer className="app-foot">
        <span>© 2026 Butlery · Michael Kleinlercher e.U.</span>
        <Link href="/impressum">Impressum</Link>
        <Link href="/datenschutz">Datenschutz</Link>
        <Link href="/agb">AGB</Link>
      </footer>
    </div>
  );
}
