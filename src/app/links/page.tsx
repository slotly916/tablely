"use client";

/* Bio-Link-Seite (Instagram, TikTok). Bewusst ohne die grosse Navigation:
   eine ruhige, schmale Spalte mit der Wortmarke und den vier Wegen. */

const links = [
  {
    label: "Webseite",
    sublabel: "tablely.at",
    // Ohne www: das Canonical der Seite ist die Apex-Domain. Ein interner
    // Link auf die www-Variante zeigt auf eine Weiterleitung.
    url: "https://tablely.at",
    icon: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="9" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M11 2c0 0-4 4-4 9s4 9 4 9M11 2c0 0 4 4 4 9s-4 9-4 9M2 11h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    ),
  },
  {
    label: "YouTube",
    sublabel: "Erklärfilm ansehen",
    url: "https://youtu.be/H-yma4Nxwy4?is=ds_5xzC9Wnq30Is_",
    icon: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <rect x="2" y="5" width="18" height="12" rx="3" stroke="currentColor" strokeWidth="1.5"/>
        <path d="M9 8.5l5 2.5-5 2.5V8.5z" fill="currentColor"/>
      </svg>
    ),
  },
  {
    label: "Instagram",
    sublabel: "@Butlery.app",
    url: "https://www.instagram.com/Butlery.app?igsh=MW5xNjBlN3ozdjUxYw%3D%3D&utm_source=qr",
    icon: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.5"/>
        <circle cx="11" cy="11" r="4" stroke="currentColor" strokeWidth="1.5"/>
        <circle cx="16" cy="6" r="1" fill="currentColor"/>
      </svg>
    ),
  },
  {
    label: "TikTok",
    sublabel: "@Butlery",
    url: "https://www.tiktok.com/@Butlery?_r=1&_t=ZN-96svwc6H5za",
    icon: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
        <path d="M15 3c0 2 1.5 3.5 3.5 3.5v3c-1.5 0-3-.5-4-1.3V14a5 5 0 1 1-5-5c.2 0 .3 0 .5.02V12a2 2 0 1 0 2 2V3h3z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    ),
  },
];

export default function LinkTree() {
  return (
    <div className="s-page">
      <main className="s-main">
        <div className="s-linktree">
          <div className="s-center" style={{ marginBottom: 36 }}>
            <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="Butlery" style={{ height: 34, width: "auto", display: "block", margin: "0 auto" }} />
            <p className="s-body" style={{ marginTop: 14 }}>Reservierungen per WhatsApp, Buchungsseite und bald Telefon. Aus Osttirol.</p>
          </div>

          {links.map(link => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="s-linkrow">
              <span className="ico">{link.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{link.label}</b>
                <span>{link.sublabel}</span>
              </span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--muted)", flexShrink: 0 }}>
                <path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </a>
          ))}

          <p className="s-small s-center" style={{ marginTop: 32 }}>© 2026 Butlery · Michael Kleinlercher e.U.</p>
        </div>
      </main>
    </div>
  );
}
