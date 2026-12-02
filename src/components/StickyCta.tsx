"use client";

/* ============================================================================
   STICKY-CTA-LEISTE

   Erscheint, sobald der Hero verlassen wurde, und verschwindet wieder, wenn
   der finale CTA-Block im Bild ist (dort steht derselbe Button gross). Opake
   Flaeche + Hairline, kein Blur (Anti-Slop-Regel). Die Aktionen sind die
   bestehenden: Demo (/demo), Kontakt (Sektion #kontakt mit Formular), Registrieren (oeffnet
   das Modal mit dem phasenabhaengigen Angebotstext).

   Ein- und Ausweg sind derselbe (von unten herein, nach unten hinaus). Mit
   "Bewegung reduzieren" nur Deckkraft. Unsichtbar = visibility:hidden, damit
   die Buttons nicht per Tab erreichbar sind, solange die Leiste weg ist.
   ========================================================================== */

type Props = {
  visible: boolean;
  label: string;
  onRegister: () => void;
};

export default function StickyCta({ visible, label, onRegister }: Props) {
  return (
    <>
      <style>{`
        .scta{position:fixed;left:0;right:0;bottom:16px;z-index:150;display:flex;justify-content:center;
              padding:0 16px;pointer-events:none;visibility:hidden;
              transform:translateY(calc(100% + 24px));
              transition:transform var(--dur-enter) var(--ease),visibility 0s linear var(--dur-enter);}
        .scta[data-on="1"]{visibility:visible;transform:translateY(0);
              transition:transform var(--dur-enter) var(--ease),visibility 0s;}
        .scta-bar{pointer-events:auto;display:flex;align-items:center;gap:8px;
              background:var(--paper);border:1px solid var(--border);border-radius:var(--r-pill);
              padding:8px 8px 8px 18px;box-shadow:var(--shadow-modal);font-family:var(--font-sans);}
        .scta-logo{height:18px;width:auto;display:block;margin-right:8px;}
        .scta-ghost{display:inline-flex;align-items:center;padding:9px 16px;border-radius:var(--r-pill);
              border:1px solid var(--border);background:var(--paper);color:var(--dark);
              font-size:var(--text-2xs);font-weight:500;text-decoration:none;white-space:nowrap;}
        .scta-primary{display:inline-flex;align-items:center;padding:10px 20px;border-radius:var(--r-pill);
              border:none;background:var(--orange);color:#fff;font-size:var(--text-2xs);font-weight:500;
              cursor:pointer;font-family:inherit;white-space:nowrap;}
        @media(max-width:560px){
          .scta{bottom:12px;padding:0 12px;}
          .scta-logo{display:none;}
          .scta-bar{width:100%;justify-content:space-between;padding:8px;}
          .scta-ghost{padding:9px 13px;}
          .scta-primary{flex:1;justify-content:center;}
        }
        @media(prefers-reduced-motion:reduce){
          .scta{transform:none;opacity:0;transition:opacity var(--dur-fast) ease,visibility 0s linear var(--dur-fast);}
          .scta[data-on="1"]{transform:none;opacity:1;transition:opacity var(--dur-fast) ease,visibility 0s;}
        }
      `}</style>
      <div className="scta" data-on={visible ? "1" : "0"} aria-hidden={!visible}>
        <div className="scta-bar">
          <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="" className="scta-logo" loading="lazy" decoding="async" />
          <a href="/demo" className="scta-ghost btn-hover-light">Demo</a>
          <a href="#kontakt" className="scta-ghost btn-hover-light">Kontakt</a>
          <button type="button" onClick={onRegister} className="scta-primary btn-hover-primary">{label}</button>
        </div>
      </div>
    </>
  );
}
