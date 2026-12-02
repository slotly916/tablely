import Link from "next/link";
import { CookieSettingsLink } from "@/components/CookieConsent";

/* ============================================================================
   Gemeinsame Kopf- und Fussleiste der oeffentlichen Unterseiten (Preise,
   Presse, Blog, KI-Transparenz, Impressum, Datenschutz, AGB, Links, Demo).
   Uebernimmt die Sprache der Landing: Weiss, Hairlines, Playfair nur in
   Ueberschriften, Pill-Knoepfe. Styles in src/app/site.css (Praefix s-).

   Der Footer traegt die Kontaktmoeglichkeiten: E-Mail, Telefon, WhatsApp
   und den Link zum Formular auf der Landing (#kontakt).
   ========================================================================== */

export const CONTACT = {
  email: "michael@tablely.at",
  phone: "+43 660 110 9224",
  phoneHref: "tel:+436601109224",
  whatsapp: "https://wa.me/436601109224",
  address: "Bruggen 94, 9962 St. Veit in Defereggen",
};

export const FOOTER_LINKS: [string, string][] = [
  ["Blog", "/blog"],
  ["Presse", "/presse"],
  ["KI-Transparenz", "/ki-transparenz"],
  ["Impressum", "/impressum"],
  ["Datenschutz", "/datenschutz"],
  ["AGB", "/agb"],
];

const NAV: [string, string][] = [
  ["Preise", "/pricing"],
  ["Blog", "/blog"],
  ["Presse", "/presse"],
  ["Demo", "/demo"],
];

export function SiteNav({ current }: { current?: string }) {
  return (
    <nav className="s-nav">
      <div className="s-wrap s-nav-row">
        <Link href="/" className="s-logo" aria-label="Butlery, zur Startseite">
          <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="Butlery" />
        </Link>
        <div className="s-nav-right">
          <div className="s-nav-links">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} className="s-nav-link" aria-current={current === href ? "page" : undefined}>{label}</Link>
            ))}
          </div>
          <Link href="/login" className="s-nav-link">Login</Link>
          <Link href="/#cta" className="s-nav-cta">Jetzt testen</Link>
        </div>
      </div>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="s-footer">
      <div className="s-wrap">
        <div className="s-footer-grid">
          <div className="s-footer-brand">
            <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="Butlery" />
            <p>Reservierungen per WhatsApp, Buchungsseite und bald Telefon. Gebaut und betreut von Michael Kleinlercher in Osttirol.</p>
          </div>
          <div className="s-footer-col">
            <h4>Kontakt</h4>
            <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            <a href={CONTACT.phoneHref}>{CONTACT.phone}</a>
            <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp schreiben</a>
            <Link href="/#kontakt">Nachricht senden</Link>
          </div>
          <div className="s-footer-col">
            <h4>Produkt</h4>
            <Link href="/pricing">Preise</Link>
            <Link href="/demo">Demo</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/presse">Presse</Link>
            <Link href="/login">Login</Link>
          </div>
          <div className="s-footer-col">
            <h4>Rechtliches</h4>
            <Link href="/impressum">Impressum</Link>
            <Link href="/datenschutz">Datenschutz</Link>
            <Link href="/agb">AGB</Link>
            <Link href="/ki-transparenz">KI-Transparenz</Link>
            <CookieSettingsLink />
          </div>
        </div>
        <div className="s-footer-bottom">
          <span>© 2026 Butlery · Michael Kleinlercher e.U. · {CONTACT.address}</span>
          <span>tablely.at bleibt als Adresse bestehen, Zugangsdaten ändern sich nicht.</span>
        </div>
      </div>
    </footer>
  );
}

export default function PageShell({ children, current }: { children: React.ReactNode; current?: string }) {
  return (
    <div className="s-page">
      <SiteNav current={current} />
      <main className="s-main">{children}</main>
      <SiteFooter />
    </div>
  );
}
