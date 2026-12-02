"use client";

import { useState, useEffect, useRef } from "react";
import { openCookieSettings, hasCookieDecision, COOKIE_DECIDED_EVENT } from "@/components/CookieConsent";
import StickyCta from "@/components/StickyCta";
import ContactSection from "@/components/ContactSection";
import PhoneStage, { useStageMode, type StageMode } from "@/components/PhoneStage";
import { motion, ScrollTrigger, refreshScroll, MOTION_OK, MOTION_REDUCED } from "@/lib/motion";
import { stage, textState } from "@/lib/phoneStage";

/* ============ HOOKS ============ */

function useInView(threshold = 0.3) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect(); } },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, inView };
}

// Nav-Zustand: ein Boolean, das nur beim Ueberschreiten der Schwelle wechselt.
// Vorher lag die rohe Scrollposition im State und hat bei jedem Frame die
// gesamte Seite neu gerendert; seit GSAP die Scroll-Effekte faehrt, braucht
// React den Wert gar nicht mehr.
function useNavScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let cur = false;
    const sync = () => {
      const next = window.scrollY > threshold;
      if (next !== cur) { cur = next; setScrolled(next); }
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, [threshold]);
  return scrolled;
}

/* Sticky-CTA: sichtbar zwischen Hero-Ende und finalem CTA-Block, und erst,
   nachdem der Cookie-Banner beantwortet ist (beide liegen am unteren Rand).
   onToggle feuert auch beim ersten Refresh, wer per Back-Navigation mitten
   auf der Seite landet, bekommt also sofort den richtigen Zustand. */
function useStickyCta() {
  const [pastHero, setPastHero] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [decided, setDecided] = useState(false);
  useEffect(() => {
    setDecided(hasCookieDecision());
    const on = () => setDecided(true);
    window.addEventListener(COOKIE_DECIDED_EVENT, on);
    return () => window.removeEventListener(COOKIE_DECIDED_EVENT, on);
  }, []);
  useEffect(() => {
    const gsap = motion();
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: "[data-hero]", start: "bottom top+=120", end: "max",
        onToggle: (self) => setPastHero(self.isActive),
      });
      ScrollTrigger.create({
        trigger: "#cta", start: "top 80%", end: "max",
        onToggle: (self) => setAtEnd(self.isActive),
      });
    });
    return () => ctx.revert();
  }, []);
  return pastHero && !atEnd && decided;
}

// Respektiert die System-Einstellung "Bewegung reduzieren". Bewegung wird dann
// nicht abgeschaltet, sondern durch eine reine Deckkraft-Blende ersetzt —
// Parallaxe, Blur-Reveal und Zaehl-Animationen entfallen.
function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

type PilotStatus = { loading: boolean; count: number; spotsLeft: number; phase: "pilot"|"flash"|"normal"; deadline: string|null };

function usePilotStatus(): PilotStatus {
  const [status, setStatus] = useState<PilotStatus>({ loading: true, count: 0, spotsLeft: 3, phase: "pilot", deadline: null });
  useEffect(() => {
    let active = true;
    fetch("/api/pilot-status")
      .then(r => r.json())
      .then(d => {
        if (!active || d.error) { if (active) setStatus((s: PilotStatus) => ({ ...s, loading: false })); return; }
        setStatus({ loading: false, count: d.count, spotsLeft: d.spotsLeft, phase: d.phase, deadline: d.deadline });
      })
      .catch(() => { if (active) setStatus((s: PilotStatus) => ({ ...s, loading: false })); });
    return () => { active = false; };
  }, []);
  return status;
}

/* Alle phasenabhaengigen Angebots-Texte an EINER Stelle.
   Vorher standen "6 Monate" und "die ersten 3" in der Pilot-Sektion, im finalen
   CTA und im Registrierungs-Modal hartcodiert — in Phase "flash"/"normal" hat
   die Seite dort also weiter etwas anderes versprochen als der Hero. */
function getOffer(status: PilotStatus) {
  if (status.phase === "flash") {
    return {
      sectionBadge: "Die 3 Pilotplätze sind vergeben",
      sectionHead1: "30 Tage gratis.",
      sectionHead2: "Aber nur noch 48 Stunden.",
      sectionBody: "Die 6 Monate für die ersten drei Restaurants sind weg. Wer sich in den nächsten 48 Stunden meldet, bekommt Butlery trotzdem noch 30 Tage komplett kostenlos. Danach gelten die normalen 14 Tage.",
      bullets: ["30 Tage komplett gratis", "Ich richte dir alles selbst ein", "Bei Fragen rufst du mich an"],
      ctaBadge: "48-Stunden-Aktion",
      ctaHead1: "30 Tage gratis.",
      ctaHead2: "Nur noch 48 Stunden.",
      ctaBody: "Die Pilotplätze sind weg. In den nächsten 48 Stunden bekommst du Butlery noch 30 Tage komplett kostenlos, eingerichtet von mir persönlich.",
      cta: "Jetzt 30 Tage sichern",
      modalHead: "30 Tage gratis sichern",
      modalBadge: "Nur noch 48 Stunden",
      modalFine: "30 Tage Butlery gratis. Danach die normalen 14 Tage.",
    };
  }
  if (status.phase === "normal") {
    return {
      sectionBadge: "Jetzt kostenlos testen",
      sectionHead1: "14 Tage gratis.",
      sectionHead2: "Ohne Risiko.",
      sectionBody: "Teste Butlery 14 Tage komplett kostenlos: alle Funktionen, keine Kreditkarte, keine Verpflichtung. Eingerichtet wird trotzdem persönlich mit dir.",
      bullets: ["14 Tage komplett gratis", "Ich richte dir alles selbst ein", "Bei Fragen rufst du mich an"],
      ctaBadge: "Keine Kreditkarte nötig",
      ctaHead1: "14 Tage gratis.",
      ctaHead2: "Ohne Risiko.",
      ctaBody: "Teste Butlery 14 Tage komplett kostenlos: alle Funktionen, keine Kreditkarte, keine Verpflichtung. Willst du danach nicht weitermachen, musst du gar nichts tun.",
      cta: "14 Tage kostenlos testen",
      modalHead: "14 Tage kostenlos testen",
      modalBadge: "Keine Kreditkarte nötig",
      modalFine: "14 Tage Butlery gratis testen. Alle Funktionen außer KI Telefon, die ist noch in Arbeit.",
    };
  }
  const left = Math.max(0, Math.min(3, status.spotsLeft));
  const spots = left <= 1 ? "Nur mehr 1 Platz frei" : `Noch ${left} von 3 Plätzen frei`;
  return {
    sectionBadge: spots,
    sectionHead1: "Die ersten 3.",
    sectionHead2: "Pilotprogramm Osttirol.",
    sectionBody: "Bevor Butlery in ganz Österreich losgeht, gebe ich zuerst meiner Heimat etwas zurück. Ich suche drei Restaurants in Osttirol, die ab sofort keinen Anruf mehr verpassen. Ihr bekommt sechs Monate gratis, ich bekomme ehrliches Feedback.",
    bullets: ["6 Monate komplett gratis", "Ich richte dir alles selbst ein", "Bei Fragen rufst du mich an"],
    ctaBadge: spots,
    ctaHead1: "6 Monate gratis.",
    ctaHead2: "Nur für die ersten 3.",
    ctaBody: "Die ersten drei Restaurants, die sich melden, bekommen Butlery sechs Monate komplett kostenlos. Ich komme vorbei, richte alles ein und bleibe erreichbar, auch nach dem ersten Abend.",
    cta: "Jetzt Platz sichern",
    modalHead: "6 Monate gratis sichern",
    modalBadge: spots,
    modalFine: "Die ersten 3 Restaurants: 6 Monate gratis, eingerichtet von mir. Alle Funktionen außer KI Telefon, die ist noch in Arbeit.",
  };
}

// Live tickender Countdown bis zu einem Enddatum (zeigt Stunden:Minuten:Sekunden)
function Countdown({ deadline, compact = false }: { deadline: string; compact?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  const end = new Date(deadline).getTime();
  let diff = Math.max(0, end - now);
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const s = Math.floor((diff % (1000 * 60)) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const text = `${pad(h)}:${pad(m)}:${pad(s)}`;
  if (compact) return <span style={{fontVariantNumeric:"tabular-nums",fontWeight:700}}>{text}</span>;
  return (
    <span style={{display:"inline-flex",gap:"6px",alignItems:"center"}}>
      {[["Std",pad(h)],["Min",pad(m)],["Sek",pad(s)]].map(([label,val],i)=>(
        <span key={i} style={{display:"inline-flex",flexDirection:"column",alignItems:"center",background:"rgba(255,255,255,.1)",borderRadius:"8px",padding:"6px 9px",minWidth:"42px"}}>
          <span style={{fontSize:"18px",fontWeight:700,color:"#fff",fontVariantNumeric:"tabular-nums",lineHeight:1}}>{val}</span>
          <span style={{fontSize:"9px",color:"rgba(255,255,255,.75)",marginTop:"3px",letterSpacing:"0.05em"}}>{label}</span>
        </span>
      ))}
    </span>
  );
}



/* ============ SCROLL-HELFER (GSAP / ScrollTrigger) ============ */

/* Einblenden beim Eintritt in den Viewport: Deckkraft + Aufwaertsbewegung,
   Kurve = --ease (CustomEase "site"), einmalig. Mit stagger bleibt der Wrapper
   sichtbar und die Kinder mit data-rv kommen nacheinander (70 ms Versatz).
   Ausgangszustand steckt im CSS (.rv / .rv-s [data-rv]), <noscript> hebt ihn
   ohne JavaScript auf. Bewegung reduziert: reine Deckkraft. */
function Reveal({ children, delay = 0, y = 32, stagger = false, className, style, start = "top 88%" }: { children: React.ReactNode; delay?: number; y?: number; stagger?: boolean; className?: string; style?: React.CSSProperties; start?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const gsap = motion();
    const ctx = gsap.context(() => {
      const targets: Element[] = stagger ? Array.from(el.querySelectorAll("[data-rv]")) : [el];
      if (!targets.length) return;
      const scrollTrigger = { trigger: el, start, once: true };
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo(targets, { opacity: 0, y }, {
          opacity: 1, y: 0, duration: 0.95, delay: delay / 1000,
          stagger: stagger ? 0.07 : 0, scrollTrigger, clearProps: "transform",
        });
      });
      mm.add(MOTION_REDUCED, () => {
        gsap.fromTo(targets, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none", stagger: stagger ? 0.05 : 0, scrollTrigger });
      });
    }, el);
    return () => ctx.revert();
  }, [delay, y, stagger, start]);
  return <div ref={ref} className={`${stagger ? "rv-s" : "rv"}${className ? " " + className : ""}`} style={style}>{children}</div>;
}

/* Bild-Bewegung: x = seitliches Hereinkommen (einmalig), py = Parallaxe (scrub).
   Liegt auf dem Rahmen, nicht auf dem Bild: nichts wird beschnitten. */
function Drift({ children, x = 0, py = 0, style, className }: { children: React.ReactNode; x?: number; py?: number; style?: React.CSSProperties; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const gsap = motion();
    const ctx = gsap.context(() => {
      gsap.matchMedia().add(MOTION_OK, () => {
        if (x) gsap.fromTo(el, { x }, { x: 0, duration: 1.1, scrollTrigger: { trigger: el, start: "top 90%", once: true } });
        if (py) gsap.fromTo(el, { y: -py }, { y: py, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });
    }, el);
    return () => ctx.revert();
  }, [x, py]);
  return <div ref={ref} className={className} style={style}>{children}</div>;
}

/* Screenshot, der beim Hereinscrollen aus einer leichten 3D-Kippung in die
   Ebene faellt (rotationX 16 Grad -> 0, scrub). */
function Tilt({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const gsap = motion();
    const ctx = gsap.context(() => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.fromTo(el,
          { rotationX: 16, y: 56, scale: 0.955, transformPerspective: 1600, transformOrigin: "50% 0%" },
          { rotationX: 0, y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 95%", end: "top 32%", scrub: true } });
      });
    }, el);
    return () => ctx.revert();
  }, []);
  return <div ref={ref} className={className} style={style}>{children}</div>;
}

/* ============ HERO: gepinnte Buehne mit drei iPhones ============ */

const STEPS = [
  {
    pill:"WhatsApp KI", dot:"var(--whatsapp)", color:"#1A9D52", bg:"rgba(37,211,102,.1)",
    h:<>Der Gast schreibt,<br/>wie er redet.</>,
    p:"Datum, Uhrzeit, Personen: die KI fragt nach, was fehlt, und bestätigt in Sekunden. Um Mitternacht genauso wie um sechs.",
    img:"/mockups/whatsapp.webp", iw:458, ih:928,
    alt:"WhatsApp-Chat auf dem iPhone: der Gast fragt nach einem Tisch, der Butlery-Assistent bestätigt die Reservierung",
  },
  {
    pill:"Online Buchung", dot:"var(--dark)", color:"var(--dark)", bg:"var(--dark-a06)",
    h:<>Dein Link für<br/>Instagram und Google.</>,
    p:"Datum, Uhrzeit, Personenzahl, fertig. Nach 30 Sekunden steht die Reservierung bei dir im Dashboard, auch um drei Uhr früh.",
    img:"/mockups/booking.webp", iw:502, ih:1010,
    alt:"Buchungsseite von Butlery auf dem iPhone: Kalender und Auswahl der Personenzahl",
  },
  {
    pill:"KI Telefon · bald", dot:"var(--orange)", color:"var(--orange)", bg:"var(--orange-a10)",
    h:<>Es läutet.<br/>Die KI hebt ab.</>,
    p:"Mitten im Service nimmt sie Tag, Uhrzeit und Personen auf und trägt den Tisch ein. Diese Funktion ist gerade in Arbeit.",
    img:"/mockups/tel.webp", iw:458, ih:928,
    alt:"Eingehender Anruf auf dem iPhone, den der Telefonassistent von Butlery entgegennimmt. Funktion in Entwicklung",
  },
];

type HeroProps = {
  mode: StageMode;
  badge: string;
  heroCta: string;
  onRegister: () => void;
  flash: React.ReactNode;
};

/* Mit 3D-Buehne: die Sektion wird 3,4 Viewport-Hoehen festgehalten. Die
   ersten 20 % sind das Intro (Headline, CTAs, drei Geraete unten), danach drei
   Schritte: das aktive Geraet kommt nach rechts in die Mitte, links der Text
   dazu, die Leiste fuellt sich. Danach faehrt alles eine Viewport-Hoehe lang
   mit hinaus (stage.exit). Ohne 3D (Mobil, Tablet, reduzierte Bewegung, kein
   WebGL): kein Pin, drei gefaecherte Mockup-Bilder, Schritte als Liste. */
function Hero({ mode, badge, heroCta, onRegister, flash }: HeroProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const gsap = motion();
    const cleanups: (() => void)[] = [];
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>(".hero-in > *", el);
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo(items, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 1, stagger: 0.08, delay: 0.15, clearProps: "transform" });
      });
      mm.add(MOTION_REDUCED, () => { gsap.set(items, { opacity: 1 }); });

      if (mode !== "3d") { stage.hero = 0; stage.heroS = 0; stage.exit = 0; return; }
      const steps = gsap.utils.toArray<HTMLElement>(".hero-step", el);
      const fills = gsap.utils.toArray<HTMLElement>(".hero-rail b", el);
      const rail = el.querySelector<HTMLElement>(".hero-rail");
      const intro = el.querySelector<HTMLElement>(".hero-intro");

      // Alles am Hero haengt an EINEM geglaetteten Fortschritt. ScrollTrigger
      // schreibt den rohen Wert (stage.hero), der Ticker zieht stage.heroS mit
      // kurzer Zeitkonstante nach (etwa 60 ms, nimmt nur die Stufen der
      // Mausrad-Ereignisse weg) und setzt daraus Intro, Schritt-Texte und
      // Leiste als reine Funktion des Fortschritts (textState). Die 3D-Buehne
      // liest denselben Wert pro Frame. Vorher liefen hier zeitbasierte Tweens
      // (autoAlpha 0,55 s) und die Geraete wurden pro Komponente gedaempft:
      // bei jedem Schrittwechsel sprang das Ziel, und die Bewegung fuehlte
      // sich losgeloest vom Scrollen an. Jetzt ist vor und zurueck identisch,
      // und die Geschwindigkeit folgt der Hand.
      const setAlpha = (node: HTMLElement, o: number, y: number) => {
        node.style.opacity = o.toFixed(3);
        node.style.transform = Math.abs(y) > 0.01 ? `translate3d(0,${y.toFixed(2)}px,0)` : "";
        // Unsichtbare Bloecke duerfen keine Klicks fangen (CTAs im Intro).
        node.style.visibility = o < 0.01 ? "hidden" : "visible";
      };
      let started = false;
      let applied = -1;
      const tick = (_t: number, dtMs: number) => {
        const dt = Math.min(dtMs, 50) / 1000;
        if (!started) {
          // Erster Frame: ohne Anlauf auf den aktuellen Stand (Reload mitten
          // in der Seite soll nicht von oben "nachfahren").
          stage.heroS = stage.hero; stage.mouseXS = stage.mouseX; stage.mouseYS = stage.mouseY; started = true;
        }
        stage.heroS += (stage.hero - stage.heroS) * (1 - Math.exp(-16 * dt));
        if (Math.abs(stage.hero - stage.heroS) < 0.0002) stage.heroS = stage.hero;
        const m = 1 - Math.exp(-5 * dt);
        stage.mouseXS += (stage.mouseX - stage.mouseXS) * m;
        stage.mouseYS += (stage.mouseY - stage.mouseYS) * m;
        if (stage.heroS === applied) return;
        applied = stage.heroS;
        const ts = textState(stage.heroS);
        if (intro) setAlpha(intro, ts.intro, -40 * (1 - ts.intro));
        steps.forEach((st, i) => setAlpha(st, ts.steps[i], 24 * (1 - ts.stepsIn[i]) - 24 * ts.stepsOut[i]));
        if (rail) rail.style.opacity = ts.rail.toFixed(3);
        fills.forEach((f, j) => { f.style.transform = `scaleX(${ts.fills[j].toFixed(4)})`; });
      };
      gsap.ticker.add(tick);
      cleanups.push(() => {
        gsap.ticker.remove(tick);
        // Inline-Styles von Hand gesetzt, also auch von Hand zuruecknehmen
        // (ctx.revert kennt sie nicht); sonst bliebe nach dem Wechsel in den
        // statischen Modus ein ausgeblendetes Intro stehen.
        [intro, ...steps].forEach((n) => { if (n) { n.style.opacity = ""; n.style.transform = ""; n.style.visibility = ""; } });
        if (rail) rail.style.opacity = "";
        fills.forEach((f) => { f.style.transform = ""; });
      });
      // refreshPriority: der Hero-Pin entsteht erst, wenn der 3D-Modus feststeht,
      // also NACH dem Abend-Pin weiter unten. Beim Refresh muss er trotzdem
      // zuerst gemessen werden, sonst rechnet der Abend-Pin ohne den
      // Abstandhalter des Hero und pinnt zu frueh ueber ihm.
      const pin = ScrollTrigger.create({
        trigger: el, start: "top top", end: () => "+=" + Math.round(window.innerHeight * 3.4),
        pin: true, anticipatePin: 1, refreshPriority: 2,
        onUpdate: (self) => { stage.hero = self.progress; },
      });
      stage.hero = pin.progress;
      // Ausfahrt: haengt am naechsten Element NACH dem Hero (Presse-Zeile).
      // Ein zweiter Trigger auf dem gepinnten Element selbst bekaeme sein Ende
      // um die Pin-Distanz verlaengert und liefe ins Leere; fuer Elemente
      // danach rechnet ScrollTrigger den Abstandhalter automatisch ein.
      // Als Element, nicht als Selektor-String: gsap.context mit Scope loest
      // Strings nur INNERHALB des Hero auf, die Presse-Zeile liegt ausserhalb.
      // Und nicht ueber nextElementSibling: nach dem Pinnen steckt der Hero in
      // einem Abstandhalter und hat kein Geschwister-Element mehr.
      const press = document.querySelector<HTMLElement>("[data-press]");
      if (press) {
        ScrollTrigger.create({
          trigger: press, start: "top bottom", end: "top top", refreshPriority: 1,
          onUpdate: (self) => { stage.exit = self.progress; },
        });
      }
      ScrollTrigger.sort();
    }, el);
    return () => { cleanups.forEach((fn) => fn()); ctx.revert(); };
  }, [mode]);

  const arrow = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;

  return (
    <header ref={ref} data-hero className="hero dark on-dark" data-mode={mode}>
      <div className="wrap hero-wrap">
        <div className="hero-intro hero-in">
          <div className="hero-rename"><RenameMark/></div>
          <span className="pill pill-orange"><i/>{badge}</span>
          <h1 className="display h1">Dein Restaurant<br/>auf Autopilot.</h1>
          <p className="lead hero-lead">
            WhatsApp, Buchungsseite und bald das Telefon: Butlery nimmt Reservierungen an, trägt sie ein und erinnert deine Gäste. Du hast die Hände frei für das, was vor dir steht.
          </p>
          {flash}
          <div className="hero-ctas">
            <button className="btn btn-primary btn-lg" onClick={onRegister}>{heroCta}</button>
            <a href="/demo" className="btn btn-ghost btn-lg link-arrow">Erst selbst ausprobieren {arrow}</a>
          </div>
          <p className="small hero-fine">Keine Kreditkarte · Danach <a href="/pricing">129 €/Monat</a> · monatlich kündbar</p>
        </div>

        {/* Faecher aus drei Mockups: Mobil, Tablet, ohne WebGL und bis die
            3D-Szene ihren ersten Frame hat. Steht dort, wo die 3D-Geraete
            erscheinen, damit der Wechsel nicht springt. */}
        <div className="hero-fan" aria-hidden="true">
          {STEPS.map((s, i) => <img key={i} src={s.img} width={s.iw} height={s.ih} alt="" decoding="async" loading={i === 1 ? "eager" : "lazy"}/>)}
        </div>

        <div className="hero-steps">
          {STEPS.map((s, i) => (
            <div key={i} className="hero-step" data-i={i}>
              <span className="pill" style={{background:s.bg,color:s.color}}><i style={{background:s.dot}}/>{s.pill}</span>
              <h2 className="h3">{s.h}</h2>
              <p className="body">{s.p}</p>
            </div>
          ))}
          <div className="hero-rail" aria-hidden="true">
            {STEPS.map((_, i) => <i key={i}><b/></i>)}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ============ EIN ABEND MIT BUTLERY: horizontal gescrollt ============ */

type Moment = { t: string; h: string; p: string; kind: "wa" | "tel" | "img"; img?: string; w?: number; ih?: number; cover?: boolean; alt?: string };

const EVENING: Moment[] = [
  { t:"17:32", h:"Ein Gast schreibt auf WhatsApp.", p:"Die KI fragt nach, was fehlt, und bestätigt. Der Tisch steht im Dashboard, bevor im Restaurant jemand davon weiß.", kind:"wa" },
  { t:"18:05", h:"Es läutet. Niemand läuft hin.", p:"Bald hebt die KI ab, nimmt Tag, Uhrzeit und Personen auf und trägt ein. Diese Funktion ist gerade in Arbeit.", kind:"tel" },
  { t:"18:40", h:"Zwei Leute stehen vor dir.", p:"Name, Personen, Uhrzeit. Butlery schlägt den passenden freien Tisch vor und sagt dir, bis wann er hält.", kind:"img", img:"/walk-in.png", w:458, ih:507, alt:"Walk-in-Formular mit Tischvorschlag" },
  { t:"19:10", h:"Die Tischkarte denkt mit.", p:"Wer sitzt wo, wie lange noch, was in zwanzig Minuten frei wird. Die orange Linie ist jetzt.", kind:"img", img:"/tischkarte.png", w:1680, ih:839, cover:true, alt:"Tischkarte mit Zeitachse" },
  { t:"19:30", h:"Morgen kommt Regen.", p:"Butlery schaut aufs Wetter und schlägt vor, ein paar Innentische freizuhalten. Ob du das machst, entscheidest du.", kind:"img", img:"/wetter.png", w:324, ih:222, alt:"Wetter-Panel im Dashboard" },
  { t:"22:10", h:"Alles in einer Liste.", p:"Online, WhatsApp, Walk-in: jede Reservierung steht am selben Ort, mit Kanal und Notiz. Und jeder Gast bekommt seine Erinnerung, 24 Stunden und 2 Stunden vorher.", kind:"img", img:"/dashboard.png", w:1697, ih:780, cover:true, alt:"Butlery Dashboard mit Reservierungsliste" },
];

/* Ab 1024 px pinnt ScrollTrigger die Sektion und schiebt die Spur seitlich,
   so weit wie sie breiter ist als das Fenster (scrub). Darunter und bei
   reduzierter Bewegung: senkrecht gestapelt, kein Pin. */
/* ============================================================================
   FILM: Vorschaubild mit Play-Knopf. Das Video wird erst beim Klick in den
   DOM gesetzt, vorher laedt der Browser keine 27 MB. Standbild aus dem
   Film (public/film-poster.webp, 1600x900), Datei public/Butlery_Loft_Erklaerfilm_16x9.mp4.
   ========================================================================== */
const FILM_SRC = "/Butlery_Loft_Erklaerfilm_16x9.mp4";
const FILM_POSTER = "/film-poster.webp";
const FILM_LENGTH = "1:54";

function FilmPlayer() {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!playing) return;
    // Nach dem Klick darf der Browser mit Ton starten (Nutzergeste).
    videoRef.current?.play().catch(() => {});
  }, [playing]);
  return (
    <div className="film-frame">
      {playing ? (
        <video ref={videoRef} src={FILM_SRC} poster={FILM_POSTER} controls playsInline preload="auto" aria-label="Butlery Erklärfilm">
          Dein Browser kann dieses Video nicht abspielen. <a href={FILM_SRC}>Film herunterladen</a>
        </video>
      ) : (
        <button type="button" className="film-poster" onClick={() => setPlaying(true)} aria-label={`Film abspielen, ${FILM_LENGTH} Minuten`}>
          <img src={FILM_POSTER} width={1600} height={900} alt="Standbild aus dem Butlery Erklärfilm: volles Gasthaus, das Telefon klingelt" loading="lazy" decoding="async"/>
          <span className="film-play" aria-hidden="true">
            <svg width="30" height="34" viewBox="0 0 30 34" fill="none"><path d="M3 2.5v29l25-14.5z" fill="currentColor"/></svg>
          </span>
          <span className="film-meta" aria-hidden="true">{FILM_LENGTH} · mit Ton</span>
        </button>
      )}
    </div>
  );
}

function Evening({ mode }: { mode: StageMode }) {
  const ref = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  // Haengt am Modus: wechselt der Hero in den 3D-Modus (Pin), entsteht dieser
  // Trigger danach neu, in DOM-Reihenfolge nach dem Hero-Pin.
  useEffect(() => {
    const sec = ref.current;
    const tr = track.current;
    if (!sec || !tr) return;
    const gsap = motion();
    const ctx = gsap.context(() => {
      gsap.matchMedia().add(`(min-width: 1024px) and ${MOTION_OK}`, () => {
        const dist = () => Math.max(0, tr.scrollWidth - window.innerWidth);
        gsap.to(tr, {
          x: () => -dist(), ease: "none",
          scrollTrigger: { trigger: sec, start: "top top", end: () => "+=" + dist(), pin: true, scrub: 0.5, anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 1 },
        });
      });
    }, sec);
    return () => ctx.revert();
  }, [mode]);

  return (
    <section ref={ref} id="abend" className="evening">
      <div className="wrap evening-head">
        <Reveal>
          <h2 className="h2">Ein Freitagabend<br/>mit Butlery.</h2>
          <p className="lead muted">So läuft ein Abend, wenn das Telefon nicht mehr dein Problem ist. Jede Oberfläche hier ist ein Bildschirmfoto aus dem laufenden System.</p>
        </Reveal>
      </div>
      <div ref={track} className="evening-track">
        {EVENING.map((m, i) => (
          <article key={i} className="moment">
            <div className="moment-time">{m.t}</div>
            <h3 className="h3">{m.h}</h3>
            <p className="body muted">{m.p}</p>
            <div className={`moment-visual${m.kind === "wa" ? " moment-dark" : ""}`}>
              {m.kind === "wa" && (
                <div className="wa-device">
                  <div className="wa-head">
                    <div className="wa-avatar">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 1.5C5.3 1.5 1.5 5.3 1.5 10c0 1.5.4 2.9 1.1 4.2L1.5 18.5l4.4-1.1C7.1 18.1 8.5 18.5 10 18.5c4.7 0 8.5-3.8 8.5-8.5S14.7 1.5 10 1.5z" fill="white"/></svg>
                    </div>
                    <div>
                      <div style={{fontSize:"13px",fontWeight:600,color:"#E9EDEF"}}>Alpengasthof</div>
                      <div style={{fontSize:"11px",color:"#8696A0"}}>+43 720 123 456 · Online</div>
                    </div>
                  </div>
                  <WhatsAppChatDemo/>
                </div>
              )}
              {m.kind === "tel" && (
                <div className="tel-card">
                  <span className="pill pill-orange"><i/>KI Telefon · bald</span>
                  <PhoneSteps/>
                </div>
              )}
              {m.kind === "img" && m.img && (
                <div className={`moment-frame${m.cover ? " moment-cover" : ""}`}>
                  <img src={m.img} width={m.w} height={m.ih} loading="lazy" decoding="async" alt={m.alt ?? ""}/>
                </div>
              )}
            </div>
          </article>
        ))}
        <div className="moment-end" aria-hidden="true"/>
      </div>
    </section>
  );
}

/* ============ DASHBOARD MIT ANMERKUNGEN ============ */

const ANNOS = [
  { x: 11.5, y: 92, side: "right", t: "Die Notiz steht beim Namen.", d: "Zwei Kinderstühle, bevor die Familie vor dir steht." },
  { x: 64, y: 73, side: "left", t: "Der Kanal steht dabei.", d: "Online, WhatsApp, Walk-in: eine Liste statt vier." },
  { x: 89, y: 31, side: "left", t: "Wetter im Blick.", d: "Regen in Sicht? Butlery schlägt einen Puffer für Innentische vor." },
];

/* ============ NAMENSWECHSEL ============ */

/* Die alte Wortmarke laeuft in die neue. Bewusst KEIN eigener Block ueber der
   Seite — die Zeile sitzt im Hero und weicht dem, was darunter kommt.
   Apple-Regeln, an die sich das haelt:
   §11 nur transform + opacity animieren, nichts was Layout anfasst
   §4  kritisch gedaempft (kein Ueberschwingen) — hier ist keine Geste im Spiel,
       die einen Bounce rechtfertigen wuerde
   §14 bei "Bewegung reduzieren" steht sofort der Endzustand, ohne Uebergang
   Der alte Name bleibt lesbar, tritt aber sichtbar zurueck — dass er verblasst
   IST die Aussage. */
function RenameMark() {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (reduced) { setDone(true); return; }
    const t = setTimeout(() => setDone(true), 620);
    return () => clearTimeout(t);
  }, [reduced]);

  const ease = "cubic-bezier(.16,1,.3,1)";
  const anim = (d: number) => reduced ? "none" : `opacity .75s ${ease} ${d}ms, transform .75s ${ease} ${d}ms`;

  return (
    <div
      role="img"
      aria-label="Tablely wird zu Butlery"
      style={{
        display:"inline-flex",alignItems:"center",
        gap:"clamp(11px,1.6vw,18px)",
        marginBottom:"30px",
      }}
    >
      {/* Alte Wortmarke — wie sie war, nur zurueckgenommen */}
      <span aria-hidden="true" style={{
        fontFamily:"var(--font-playfair),serif",
        fontSize:"clamp(19px,2.2vw,26px)",fontWeight:700,
        letterSpacing:"-0.025em",whiteSpace:"nowrap",
        color: done ? "rgba(255,255,255,.34)" : "rgba(255,255,255,.82)",
        transition: reduced ? "none" : `color .9s ${ease}`,
      }}>
        table<span style={{
          color: done ? "rgba(255,92,53,.42)" : "var(--orange)",
          transition: reduced ? "none" : `color .9s ${ease}`,
        }}>ly</span>
      </span>

      {/* Kleiner als die beiden Marken — es verbindet sie, es konkurriert nicht. */}
      <span aria-hidden="true" style={{
        fontSize:"clamp(13px,1.5vw,16px)",
        color:"rgba(255,255,255,.45)",
        whiteSpace:"nowrap",flexShrink:0,
        opacity: done ? 1 : 0,
        transform: `translateX(${done ? 0 : -7}px)`,
        transition: anim(60),
      }}>
        wird zu
      </span>

      <img
        src="/butlery-logo-hell.png"
        width={1416}
        height={496}
        alt=""
        style={{
          height:"clamp(30px,3.4vw,42px)",width:"auto",display:"block",flexShrink:0,
          opacity: done ? 1 : 0,
          transform: `translateX(${done ? 0 : -12}px)`,
          transition: anim(120),
        }}
      />
    </div>
  );
}

/* ============ INTERAKTIVE DEMOS ============ */

function TypingDots({ color = "#8696A0" }: { color?: string }) {
  return (
    <span style={{display:"inline-flex",gap:"4px",alignItems:"center",padding:"2px 0"}}>
      <span className="t-dot" style={{background:color,animationDelay:"0ms"}}/>
      <span className="t-dot" style={{background:color,animationDelay:"160ms"}}/>
      <span className="t-dot" style={{background:color,animationDelay:"320ms"}}/>
    </span>
  );
}

function WhatsAppChatDemo() {
  const { ref, inView } = useInView(0.35);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const t1 = setTimeout(() => setStep(1), 500);
    const t2 = setTimeout(() => setStep(2), 1700);
    const t3 = setTimeout(() => setStep(3), 3300);
    const t4 = setTimeout(() => setStep(4), 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [inView]);
  const show = (n: number) => ({
    opacity: step >= n ? 1 : 0,
    transform: step >= n ? "translateY(0)" : "translateY(8px)",
    transition: "opacity .45s ease, transform .45s ease",
  });
  return (
    <div ref={ref} style={{padding:"18px",display:"flex",flexDirection:"column",gap:"10px",background:"#0B141A",minHeight:"290px"}}>
      <div style={{...show(1),alignSelf:"flex-end",background:"#005C4B",padding:"9px 13px",borderRadius:"14px 14px 3px 14px",maxWidth:"75%"}}>
        <div style={{fontSize:"13px",color:"#E9EDEF",lineHeight:1.5}}>Hallo! Ich möchte für Freitag 20. Mai einen Tisch für 4 Personen um 19 Uhr reservieren. Mein Name ist Maria Huber.</div>
        <div style={{fontSize:"10px",color:"rgba(255,255,255,.4)",textAlign:"right",marginTop:"4px"}}>18:42</div>
      </div>
      {step === 2 && (
        <div style={{alignSelf:"flex-start",background:"#202C33",padding:"11px 15px",borderRadius:"14px 14px 14px 3px"}}>
          <TypingDots/>
        </div>
      )}
      <div style={{...show(3),alignSelf:"flex-start",background:"#202C33",padding:"9px 13px",borderRadius:"14px 14px 14px 3px",maxWidth:"75%",display:step>=3?"block":"none"}}>
        <div style={{fontSize:"13px",color:"#E9EDEF",lineHeight:1.5}}>Hallo Frau Huber! Passt, ich habe Ihnen einen Tisch für 4 Personen am Freitag, 20. Mai um 19:00 Uhr reserviert. Wir freuen uns auf Sie!</div>
        <div style={{fontSize:"10px",color:"rgba(255,255,255,.4)",textAlign:"right",marginTop:"4px"}}>18:42</div>
      </div>
      <div style={{...show(4),alignSelf:"flex-start",background:"#202C33",padding:"8px 12px",borderRadius:"14px 14px 14px 3px",maxWidth:"60%"}}>
        <div style={{fontSize:"11px",color:"#8696A0",fontStyle:"italic"}}>Butlery KI · automatisch geantwortet</div>
      </div>
    </div>
  );
}

function PhoneSteps() {
  const { ref, inView } = useInView(0.45);
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (!inView) return;
    setActive(0);
    const iv = setInterval(() => setActive(a => (a + 1) % 3), 1500);
    return () => clearInterval(iv);
  }, [inView]);
  const rows: [string, string][] = [["Gast ruft an","KI hebt ab"],["Tag, Uhrzeit, Personen","KI fragt nach"],["Reservierung","Steht im Dashboard"]];
  return (
    <div ref={ref} style={{background:"var(--paper-alt)",borderRadius:"16px",padding:"18px",border:"1px solid var(--border)"}}>
      {rows.map(([l,r],i)=>(
        <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"9px 10px",margin:"0 -10px",borderBottom:i<2?"1px solid var(--border)":"none",fontSize:"12px",borderRadius:"8px",background:active===i?"rgba(255,92,53,.06)":"transparent",transition:"background .4s ease"}}>
          <span style={{color:active===i?"#1A1A2E":"var(--muted)",transition:"color .4s ease",display:"flex",alignItems:"center",gap:"8px"}}>
            <span style={{width:"5px",height:"5px",borderRadius:"50%",background:active===i?"#FF5C35":"#C7CCD4",transition:"background .4s ease",flexShrink:0}}/>
            {l}
          </span>
          <span style={{color:active===i?"#FF5C35":"#1A1A2E",fontWeight:600,transition:"color .4s ease"}}>{r}</span>
        </div>
      ))}
    </div>
  );
}

function CountUp({ end, prefix = "", suffix = "", duration = 1300 }: { end: number; prefix?: string; suffix?: string; duration?: number }) {
  const { ref, inView } = useInView(0.6);
  const reduced = useReducedMotion();
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!inView) return;
    // Bewegung reduziert: Endwert sofort zeigen statt hochzaehlen.
    if (reduced) { setVal(end); return; }
    let start: number | null = null;
    let raf = 0;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      setVal(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, end, duration, reduced]);
  return <span ref={ref as React.RefObject<HTMLDivElement>} style={{display:"inline-block"}}>{prefix}{val}{suffix}</span>;
}

/* ============ REGISTER MODAL ============ */

function RegisterModal({ onClose, pilot }: { onClose: () => void; pilot: PilotStatus }) {
  const offer = getOffer(pilot);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle"|"loading"|"success"|"error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  // Feldfehler erscheinen sobald ein Feld einmal verlassen wurde — nicht erst
  // nach dem Absenden. Wer tippt, soll waehrend des Tippens sehen ob es passt.
  const [touched, setTouched] = useState<{[k:string]:boolean}>({});
  const fieldErrors = {
    name: name.trim() ? "" : "Bitte gib deinen Namen an.",
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? "" : "Bitte eine gültige E-Mail-Adresse.",
    password: password.length >= 8 ? "" : "Mindestens 8 Zeichen.",
  };
  const showErr = (k: keyof typeof fieldErrors) => touched[k] ? fieldErrors[k] : "";
  const formValid = !fieldErrors.name && !fieldErrors.email && !fieldErrors.password;
  const markTouched = (k: string) => setTouched(t => ({ ...t, [k]: true }));

  async function handleGoogleLogin() {
    const { createClient } = await import("@/lib/supabase");
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/callback?next=/onboarding` },
    });
  }

  async function handleRegister() {
    if (!formValid) {
      setTouched({ name: true, email: true, password: true });
      return;
    }
    setStatus("loading"); setErrorMsg("");
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (data.error) { setStatus("error"); setErrorMsg(data.error); return; }
      setStatus("success");
    } catch { setStatus("error"); setErrorMsg("Verbindungsfehler."); }
  }

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(26,26,46,.72)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:500,padding:"20px",fontFamily:"var(--font-sans)"}}
      onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#FFFFFF",borderRadius:"24px",padding:"40px",width:"100%",maxWidth:"430px",boxShadow:"0 32px 90px rgba(26,26,46,.25)"}}>
        {status==="success" ? (
          <div style={{textAlign:"center",padding:"20px 0"}}>
            <div style={{width:"56px",height:"56px",borderRadius:"50%",background:"#E8F8F1",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 20px"}}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L20 7" stroke="#25C281" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
            <h2 style={{fontFamily:"var(--font-playfair),serif",fontSize:"24px",fontWeight:700,color:"#1A1A2E",marginBottom:"10px"}}>Fast geschafft</h2>
            <p style={{color:"var(--muted)",fontSize:"14px",lineHeight:1.7,marginBottom:"22px"}}>Ich habe dir eine Mail an <strong>{email}</strong> geschickt. Klick auf den Link darin, dann richten wir dein Restaurant ein.</p>
            <button onClick={onClose} className="btn-hover-primary" style={{background:"#FF5C35",color:"#fff",border:"none",padding:"13px 32px",borderRadius:"100px",fontSize:"14px",fontWeight:500,cursor:"pointer",fontFamily:"inherit"}}>Schließen</button>
          </div>
        ) : (
          <>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:"8px"}}>
              <h2 style={{fontFamily:"var(--font-playfair),serif",fontSize:"23px",fontWeight:700,color:"#1A1A2E",letterSpacing:"-0.013em"}}>{offer.modalHead}</h2>
              <button onClick={onClose} style={{background:"transparent",border:"none",color:"var(--muted)",cursor:"pointer",fontSize:"20px",lineHeight:1}}>✕</button>
            </div>
            <div style={{display:"inline-flex",alignItems:"center",gap:"6px",background:"rgba(255,92,53,.07)",borderRadius:"100px",padding:"5px 13px",marginBottom:"22px"}}>
              <div style={{width:"5px",height:"5px",borderRadius:"50%",background:"#FF5C35"}}/>
              <span style={{fontSize:"11px",color:"#FF5C35",fontWeight:600}}>{offer.modalBadge}</span>
            </div>
            <button onClick={handleGoogleLogin} className="btn-hover-light" style={{
              width:"100%",display:"flex",alignItems:"center",justifyContent:"center",gap:"10px",
              padding:"13px",borderRadius:"100px",border:"1px solid var(--border)",background:"#fff",
              fontSize:"14px",fontWeight:500,cursor:"pointer",fontFamily:"inherit",color:"#1A1A2E",
              marginBottom:"14px",transition:"all .2s",
            }}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
                <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
              </svg>
              Mit Google registrieren
            </button>
            <div style={{display:"flex",alignItems:"center",gap:"10px",marginBottom:"14px"}}>
              <div style={{flex:1,height:"1px",background:"var(--border)"}}/>
              <span style={{fontSize:"12px",color:"var(--muted)"}}>oder mit E-Mail</span>
              <div style={{flex:1,height:"1px",background:"var(--border)"}}/>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"10px",marginBottom:"14px"}}>
              {([
                { k:"name" as const, type:"text", ph:"Dein Name", val:name, set:setName },
                { k:"email" as const, type:"email", ph:"deine@email.at", val:email, set:setEmail },
                { k:"password" as const, type:"password", ph:"Passwort (min. 8 Zeichen)", val:password, set:setPassword },
              ]).map(f=>(
                <div key={f.k}>
                  <input
                    className="input-soft" type={f.type} placeholder={f.ph} value={f.val}
                    onChange={e=>f.set(e.target.value)}
                    onBlur={()=>markTouched(f.k)}
                    disabled={status==="loading"}
                    aria-invalid={!!showErr(f.k)}
                    style={showErr(f.k) ? {borderColor:"#E24B4A"} : undefined}
                    onKeyDown={f.k==="password" ? (e=>e.key==="Enter"&&handleRegister()) : undefined}
                  />
                  {showErr(f.k) && (
                    <div style={{fontSize:"12px",color:"#E24B4A",marginTop:"5px",paddingLeft:"2px"}}>{showErr(f.k)}</div>
                  )}
                </div>
              ))}
            </div>
            {errorMsg && <p style={{color:"#E24B4A",fontSize:"13px",marginBottom:"10px"}}>{errorMsg}</p>}
            <button onClick={handleRegister} disabled={status==="loading"} className="btn-hover-primary" style={{width:"100%",background:"#FF5C35",color:"#fff",border:"none",padding:"15px",borderRadius:"100px",fontSize:"15px",fontWeight:500,cursor:"pointer",fontFamily:"inherit",opacity:status==="loading"?0.7:1,marginBottom:"14px"}}>
              {status==="loading" ? "Wird registriert..." : "Kostenlos starten"}
            </button>
            <p style={{fontSize:"11px",color:"var(--muted)",textAlign:"center",lineHeight:1.6}}>
              {offer.modalFine}
            </p>
          </>
        )}
      </div>
    </div>
  );
}


/* ============ PILOT-POPUP (automatisch beim Betreten) ============ */

function PilotPopup({ onClose, onRegister, status }: { onClose: () => void; onRegister: () => void; status: PilotStatus }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 600);
    return () => clearTimeout(t);
  }, []);

  return (
    <div onClick={e=>{if(e.target===e.currentTarget)onClose();}} style={{
      position:"fixed",inset:0,zIndex:700,
      background:"rgba(26,26,46,.72)",
      display:"flex",alignItems:"center",justifyContent:"center",padding:"20px",
      fontFamily:"var(--font-sans)",
      opacity:show?1:0,transition:"opacity .4s ease",
    }}>
      <div style={{
        position:"relative",background:"var(--dark)",borderRadius:"26px",
        padding:"clamp(34px,5vw,52px)",width:"100%",maxWidth:"520px",
        boxShadow:"0 40px 100px rgba(0,0,0,.5)",overflow:"hidden",textAlign:"center",
        transform:show?"translateY(0) scale(1)":"translateY(16px) scale(.96)",
        transition:"transform .5s cubic-bezier(.16,1,.3,1)",
      }}>
        {/* Schließen-Button oben links */}
        <button onClick={onClose} aria-label="Schließen" className="icon-btn" style={{
          position:"absolute",top:"18px",left:"18px",zIndex:2,
          width:"32px",height:"32px",borderRadius:"50%",
          background:"rgba(255,255,255,.08)",border:"1px solid rgba(255,255,255,.12)",
          color:"rgba(255,255,255,.85)",cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:"inherit",
        }}>
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
        </button>


        <div style={{position:"relative"}}>
          {status.phase === "flash" && status.deadline ? (
            <>
              <div style={{display:"inline-flex",alignItems:"center",gap:"7px",background:"rgba(255,92,53,.12)",borderRadius:"100px",padding:"6px 15px",marginBottom:"22px"}}>
                <div style={{width:"6px",height:"6px",borderRadius:"50%",background:"#FF5C35",flexShrink:0}}/>
                <span style={{fontSize:"12px",color:"#FF5C35",fontWeight:600}}>Die 3 Pilotplätze sind vergeben</span>
              </div>
              <h2 style={{fontFamily:"var(--font-playfair),serif",fontSize:"clamp(26px,4vw,36px)",fontWeight:700,color:"#FFFFFF",letterSpacing:"-0.033em",lineHeight:1.12,marginBottom:"16px"}}>
                Die 6 Monate sind weg.<br/><span style={{color:"#FF5C35"}}>Das hier noch nicht.</span>
              </h2>
              <p style={{color:"rgba(255,255,255,.6)",fontSize:"15.5px",lineHeight:1.75,fontWeight:300,maxWidth:"410px",margin:"0 auto 22px"}}>
                Die drei Pilotplätze sind vergeben. Für die nächsten 48 Stunden gibt es noch <strong style={{color:"rgba(255,255,255,.9)"}}>30 Tage Butlery gratis</strong>, danach nur noch die normalen 14 Tage.
              </p>
              <div style={{marginBottom:"26px"}}>
                <div style={{fontSize:"12px",color:"rgba(255,255,255,.62)",marginBottom:"12px"}}>Angebot endet in</div>
                <Countdown deadline={status.deadline}/>
              </div>
              <button onClick={onRegister} className="btn-hover-primary" style={{width:"100%",background:"#FF5C35",color:"#fff",border:"none",padding:"16px",borderRadius:"100px",fontSize:"16px",fontWeight:500,cursor:"pointer",fontFamily:"inherit",marginBottom:"14px"}}>
                Jetzt 30 Tage sichern
              </button>
              <button onClick={onClose} style={{background:"transparent",border:"none",color:"rgba(255,255,255,.62)",fontSize:"13px",cursor:"pointer",fontFamily:"inherit"}}>Vielleicht später</button>
            </>
          ) : status.phase === "normal" ? (
            <>
              <div style={{display:"inline-flex",alignItems:"center",gap:"7px",background:"rgba(255,92,53,.12)",borderRadius:"100px",padding:"6px 15px",marginBottom:"22px"}}>
                <div style={{width:"6px",height:"6px",borderRadius:"50%",background:"#FF5C35",flexShrink:0}}/>
                <span style={{fontSize:"12px",color:"#FF5C35",fontWeight:600}}>Jetzt kostenlos testen</span>
              </div>
              <h2 style={{fontFamily:"var(--font-playfair),serif",fontSize:"clamp(26px,4vw,36px)",fontWeight:700,color:"#FFFFFF",letterSpacing:"-0.033em",lineHeight:1.12,marginBottom:"18px"}}>
                14 Tage gratis.<br/><span style={{color:"#FF5C35"}}>Ohne Risiko.</span>
              </h2>
              <p style={{color:"rgba(255,255,255,.6)",fontSize:"15.5px",lineHeight:1.75,fontWeight:300,maxWidth:"400px",margin:"0 auto 28px"}}>
                14 Tage lang alle Funktionen, ohne Kreditkarte und ohne Verpflichtung. Eingerichtet wird persönlich mit dir.
              </p>
              <button onClick={onRegister} className="btn-hover-primary" style={{width:"100%",background:"#FF5C35",color:"#fff",border:"none",padding:"16px",borderRadius:"100px",fontSize:"16px",fontWeight:500,cursor:"pointer",fontFamily:"inherit",marginBottom:"14px"}}>
                Kostenlos starten
              </button>
              <button onClick={onClose} style={{background:"transparent",border:"none",color:"rgba(255,255,255,.62)",fontSize:"13px",cursor:"pointer",fontFamily:"inherit"}}>Vielleicht später</button>
            </>
          ) : (
            <>
              <div style={{display:"inline-flex",alignItems:"center",gap:"7px",background:"rgba(255,92,53,.12)",borderRadius:"100px",padding:"6px 15px",marginBottom:"22px"}}>
                <div style={{width:"6px",height:"6px",borderRadius:"50%",background:"#FF5C35",flexShrink:0}}/>
                <span style={{fontSize:"12px",color:"#FF5C35",fontWeight:600}}>
                  {status.spotsLeft <= 1 ? "Nur mehr 1 Platz frei" : status.spotsLeft === 2 ? "Nur mehr 2 Plätze frei" : "Nur die ersten 3 Restaurants"}
                </span>
              </div>
              <h2 style={{fontFamily:"var(--font-playfair),serif",fontSize:"clamp(26px,4vw,36px)",fontWeight:700,color:"#FFFFFF",letterSpacing:"-0.033em",lineHeight:1.12,marginBottom:"18px"}}>
                6 Monate gratis.<br/><span style={{color:"#FF5C35"}}>Eingerichtet von mir.</span>
              </h2>
              <p style={{color:"rgba(255,255,255,.6)",fontSize:"15.5px",lineHeight:1.75,fontWeight:300,maxWidth:"400px",margin:"0 auto 28px"}}>
                Die ersten drei Restaurants, die sich melden, bekommen Butlery sechs Monate komplett kostenlos. Ich komme vorbei, richte alles ein und bleibe erreichbar.
              </p>
              <div style={{display:"flex",flexDirection:"column",gap:"11px",marginBottom:"30px",textAlign:"left",maxWidth:"340px",marginLeft:"auto",marginRight:"auto"}}>
                {[
                  "6 Monate Butlery komplett gratis",
                  "Tische, Zeiten, Nummer: mache ich",
                  "Bei Fragen rufst du mich an",
                ].map((t,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"center",gap:"11px"}}>
                    <div style={{width:"20px",height:"20px",borderRadius:"50%",background:"rgba(255,92,53,.15)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="#FF5C35" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </div>
                    <span style={{fontSize:"14px",color:"rgba(255,255,255,.85)",fontWeight:500}}>{t}</span>
                  </div>
                ))}
              </div>
              <button onClick={onRegister} className="btn-hover-primary" style={{width:"100%",background:"#FF5C35",color:"#fff",border:"none",padding:"16px",borderRadius:"100px",fontSize:"16px",fontWeight:500,cursor:"pointer",fontFamily:"inherit",marginBottom:"14px"}}>
                Jetzt Platz sichern
              </button>
              <button onClick={onClose} style={{background:"transparent",border:"none",color:"rgba(255,255,255,.62)",fontSize:"13px",cursor:"pointer",fontFamily:"inherit"}}>Vielleicht später</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}



/* ============ PAGE ============ */

/* Alle Farben, Schriften, Radien, Schatten und Abstaende kommen als Variablen
   aus globals.css. Hier stehen nur Layout und Komponentenklassen der Landing. */
const CSS = `
*{margin:0;padding:0;box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{font-family:var(--font-sans);background:var(--paper);color:var(--dark);overflow-x:hidden;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;}
::selection{background:var(--orange-a18);}
img{max-width:100%;}
a{color:inherit;}

/* ---- Typografie ---- */
.display{font-family:var(--font-display);font-weight:700;letter-spacing:-0.045em;line-height:.94;}
.h1{font-size:clamp(50px,7.4vw,120px);}
.h2{font-family:var(--font-display);font-weight:700;font-size:clamp(36px,5.2vw,72px);line-height:1;letter-spacing:-0.035em;text-wrap:balance;}
.h2-xl{font-size:clamp(46px,8vw,120px);letter-spacing:-0.045em;line-height:.94;}
.h3{font-family:var(--font-display);font-weight:700;font-size:clamp(24px,2.7vw,36px);line-height:1.1;letter-spacing:-0.025em;text-wrap:balance;}
.lead{font-size:clamp(17px,1.35vw,20px);line-height:1.65;}
.body{font-size:16.5px;line-height:1.72;}
.small{font-size:13px;line-height:1.65;}
.muted{color:var(--muted);}
.on-dark{color:#fff;}
.on-dark .muted,.on-dark .lead,.on-dark .body,.on-dark .small{color:var(--white-a62);}
.on-dark strong{color:#fff;}
strong{color:var(--dark);font-weight:600;}
.accent{color:var(--orange);}

/* ---- Layout ---- */
.wrap{max-width:1240px;margin:0 auto;padding:0 clamp(20px,4vw,48px);}
.sec{padding:clamp(96px,11vw,160px) 0;}
.dark{background:var(--dark);}
.alt{background:var(--paper-alt);}
.orange{background:var(--orange);}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(40px,6vw,96px);align-items:center;}
.sec-head{max-width:760px;margin-bottom:clamp(40px,5vw,72px);}
.sec-head .lead{margin-top:20px;max-width:640px;}
.center{text-align:center;margin-left:auto;margin-right:auto;}
.center .lead{margin-left:auto;margin-right:auto;}

/* ---- Buttons / Pills ---- */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;border-radius:var(--r-pill);font-weight:500;text-decoration:none;cursor:pointer;font-family:inherit;border:1px solid transparent;white-space:nowrap;
     transition:transform var(--dur-ui) var(--ease),background var(--dur-fast) ease,border-color var(--dur-fast) ease,box-shadow var(--dur-ui) ease,color var(--dur-fast) ease;}
.btn:active{transform:scale(.98);}
.btn-lg{padding:17px 34px;font-size:16px;}
.btn-primary{background:var(--orange);color:#fff;}
.btn-primary:hover{background:var(--orange-hover);transform:translateY(-1px);box-shadow:var(--shadow-cta);}
.btn-ghost{background:transparent;color:var(--dark);border-color:var(--border);}
.btn-ghost:hover{border-color:var(--border-strong);background:var(--paper-alt);}
.on-dark .btn-ghost{color:#fff;border-color:var(--white-a12);}
.on-dark .btn-ghost:hover{border-color:var(--white-a45);background:var(--white-a06);}
.link-arrow{transition:gap var(--dur-ui) var(--ease);}
.link-arrow:hover{gap:14px;}
.btn-hover-primary{transition:transform var(--dur-ui) var(--ease),background var(--dur-fast) ease,box-shadow var(--dur-ui) ease;}
.btn-hover-primary:hover{background:var(--orange-hover)!important;transform:scale(1.02);box-shadow:var(--shadow-cta);}
.btn-hover-primary:active{transform:scale(.99);}
.btn-hover-light{transition:transform var(--dur-ui) var(--ease),border-color var(--dur-fast) ease,background var(--dur-fast) ease;}
.btn-hover-light:hover{border-color:var(--border-strong)!important;background:var(--paper-alt)!important;}
.btn-hover-light:active{transform:scale(.99);}
.icon-btn{transition:background var(--dur-fast) ease,transform var(--dur-fast) var(--ease);}
.icon-btn:hover{background:var(--white-a12)!important;}
.icon-btn:active{transform:scale(.94);}
.input-soft{width:100%;padding:13px 16px;border:1px solid var(--border);border-radius:var(--r-sm);font-size:14px;font-family:inherit;background:#fff;color:var(--dark);outline:none;transition:border-color var(--dur-fast) ease,box-shadow var(--dur-fast) ease;}
.input-soft:focus{border-color:var(--orange);box-shadow:0 0 0 3px var(--orange-a10);}
.pill{display:inline-flex;align-items:center;gap:8px;border-radius:var(--r-pill);padding:7px 15px;font-size:12.5px;font-weight:600;line-height:1.3;}
.pill i{width:6px;height:6px;border-radius:50%;background:currentColor;flex:none;}
.pill-orange{background:var(--orange-a10);color:var(--orange);}
.on-dark .pill-orange{background:var(--orange-a12);}
.pill-dark{background:var(--dark);color:#fff;padding:13px 24px 13px 16px;font-size:14px;font-weight:500;gap:12px;}

/* ---- Scroll-Reveal Ausgangszustand ---- */
.rv{opacity:0;}
.rv-s [data-rv]{opacity:0;}
.hero-in > *{opacity:0;}

/* ---- Nav ---- */
.nav{position:fixed;top:0;left:0;right:0;z-index:100;height:68px;display:flex;align-items:center;border-bottom:1px solid transparent;
     transition:background var(--dur-enter) ease,border-color var(--dur-enter) ease;}
.nav > .wrap{display:flex;align-items:center;justify-content:space-between;width:100%;}
.nav[data-theme="dark"]{--nav-fg:#fff;--nav-muted:var(--white-a62);--nav-btn-bg:#fff;--nav-btn-fg:var(--dark);}
.nav[data-theme="light"]{--nav-fg:var(--dark);--nav-muted:var(--muted);--nav-btn-bg:var(--dark);--nav-btn-fg:#fff;}
.nav[data-theme="light"][data-solid="1"]{background:var(--paper);border-color:var(--border);}
.nav[data-theme="dark"][data-solid="1"]{background:var(--dark);border-color:var(--white-a08);}
.nav-logo{display:block;line-height:0;}
.nav-logo img{height:26px;width:auto;display:block;}
.nav[data-theme="dark"] .logo-dunkel{display:none;}
.nav[data-theme="light"] .logo-hell{display:none;}
.nav-right{display:flex;align-items:center;gap:22px;}
.nav-links{display:flex;gap:28px;align-items:center;}
.nav-link{color:var(--nav-muted);font-size:14px;font-weight:500;text-decoration:none;transition:color var(--dur-fast) ease;}
.nav-link:hover{color:var(--nav-fg);}
.nav-cta{background:var(--nav-btn-bg);color:var(--nav-btn-fg);border:none;padding:10px 20px;border-radius:var(--r-pill);font-size:13.5px;font-weight:500;cursor:pointer;font-family:inherit;
         transition:background var(--dur-ui) ease,color var(--dur-ui) ease,transform var(--dur-ui) var(--ease);}
.nav-cta:hover{background:var(--orange);color:#fff;transform:scale(1.03);}
.nav-cta:active{transform:scale(.99);}
.nav-mobile-only{display:none;}

/* ---- Hero ---- */
.hero{position:relative;overflow:hidden;}
.hero[data-mode="3d"]{height:100vh;}
.hero-wrap{position:relative;height:100%;}
.hero-intro{text-align:center;max-width:900px;margin:0 auto;}
.hero[data-mode="3d"] .hero-intro{position:absolute;left:0;right:0;top:calc(68px + clamp(16px,4vh,44px));margin:0 auto;}
.hero[data-mode="static"]{padding-top:calc(68px + 40px);}
.hero-rename{display:flex;justify-content:center;margin-bottom:18px;}
.hero-intro .h1{color:#fff;margin:18px 0 18px;font-size:clamp(44px,6vw,92px);}
.hero-lead{max-width:600px;margin:0 auto;font-size:clamp(16px,1.2vw,18px);}
.hero-ctas{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;margin-top:24px;}
.hero-fine{margin-top:12px;color:var(--white-a62);}
.hero-fine a{color:#fff;text-decoration:underline;text-underline-offset:3px;}
/* Faecher: steht unten mittig, dort erscheinen auch die 3D-Geraete. */
.hero-fan{position:relative;display:flex;justify-content:center;align-items:flex-end;gap:0;margin:40px auto 0;max-width:900px;perspective:1600px;transition:opacity var(--dur-reveal) var(--ease);}
.hero-fan img{width:31%;height:auto;display:block;filter:drop-shadow(0 40px 60px rgba(0,0,0,.55));}
.hero-fan img:nth-child(1){transform:translateX(12%) translateY(6%) rotateY(26deg) rotateX(8deg) scale(.92);}
.hero-fan img:nth-child(2){transform:rotateX(10deg);z-index:1;}
.hero-fan img:nth-child(3){transform:translateX(-12%) translateY(6%) rotateY(-26deg) rotateX(8deg) scale(.92);}
.hero[data-mode="3d"] .hero-fan{position:absolute;left:0;right:0;bottom:-26%;margin:0 auto;}
[data-stage="3d"][data-ready="1"] .hero-fan{opacity:0;visibility:hidden;transition:opacity var(--dur-reveal) var(--ease),visibility 0s linear var(--dur-reveal);}
.hero-steps{position:relative;}
.hero[data-mode="3d"] .hero-steps{position:absolute;left:0;top:50%;transform:translateY(-50%);width:min(46%,560px);height:360px;}
.hero[data-mode="3d"] .hero-step{position:absolute;inset:0 0 60px 0;opacity:0;visibility:hidden;will-change:opacity,transform;}
.hero[data-mode="3d"] .hero-intro{will-change:opacity,transform;}
.hero[data-mode="3d"] .hero-rail{opacity:0;}
.hero-step .pill{margin-bottom:18px;}
.hero-step .h3{margin-bottom:14px;color:#fff;}
.hero-step .body{max-width:480px;color:var(--white-a62);}
.hero-rail{display:flex;gap:8px;position:absolute;left:0;bottom:0;}
.hero-rail i{display:block;height:3px;width:46px;border-radius:2px;background:var(--white-a12);position:relative;overflow:hidden;}
.hero-rail i b{position:absolute;inset:0;background:var(--orange);transform-origin:left center;transform:scaleX(0);}
/* Statisch: Schritte als Liste unter dem Faecher */
.hero[data-mode="static"] .hero-steps{padding:clamp(56px,8vw,96px) 0 clamp(64px,8vw,110px);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px;}
.hero[data-mode="static"] .hero-rail{display:none;}
.hero[data-mode="static"] .hero-step{padding-top:24px;border-top:1px solid var(--white-a12);}

/* ---- Presse-Zeile ---- */
.press{display:flex;align-items:center;gap:22px;flex-wrap:wrap;padding:26px 0;border-bottom:1px solid var(--border);}
.press span{font-size:12.5px;color:var(--muted);}
.press a{display:inline-flex;align-items:center;gap:7px;font-size:13.5px;color:var(--dark);font-weight:500;text-decoration:none;}
.press a:hover{text-decoration:underline;text-underline-offset:3px;}

/* ---- Abend (horizontal) ---- */
/* ---- Film ---- */
.film{background:var(--paper);padding:clamp(72px,9vw,128px) 0 clamp(40px,5vw,72px);}
.film .sec-head{margin-bottom:clamp(32px,4vw,52px);}
.film-frame{position:relative;max-width:1080px;margin:0 auto;aspect-ratio:16/9;border-radius:var(--r-lg);overflow:hidden;background:var(--dark);box-shadow:var(--shadow-float);}
.film-poster{display:block;width:100%;height:100%;position:relative;border:0;padding:0;background:none;cursor:pointer;font-family:inherit;}
.film-poster img{display:block;width:100%;height:100%;object-fit:cover;transition:transform var(--dur-reveal) var(--ease);}
.film-poster:hover img{transform:scale(1.025);}
.film-play{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;background:var(--orange);color:#fff;display:flex;align-items:center;justify-content:center;padding-left:6px;box-shadow:var(--shadow-cta);
           transition:transform var(--dur-ui) var(--ease),background var(--dur-fast) ease;}
.film-poster:hover .film-play{transform:scale(1.06);background:var(--orange-hover);}
.film-poster:active .film-play{transform:scale(.97);}
.film-poster:focus-visible{outline:none;}
.film-poster:focus-visible .film-play{outline:3px solid #fff;outline-offset:3px;}
.film-meta{position:absolute;left:20px;bottom:20px;background:var(--dark);color:#fff;font-size:12.5px;font-weight:600;letter-spacing:.01em;padding:8px 13px;border-radius:var(--r-pill);}
.film-frame video{display:block;width:100%;height:100%;background:#000;}
@media(max-width:768px){.film{padding-bottom:24px;}.film-frame{border-radius:var(--r-md);}.film-play{width:68px;height:68px;margin:-34px 0 0 -34px;padding-left:4px;}.film-play svg{width:22px;height:26px;}.film-meta{left:12px;bottom:12px;font-size:11.5px;}}

.evening{position:relative;background:var(--paper);}
.evening-head{padding:clamp(72px,9vw,120px) clamp(20px,4vw,48px) clamp(28px,4vh,48px);}
.evening-head .lead{margin-top:18px;max-width:640px;}
.evening-track{display:flex;gap:clamp(24px,3vw,48px);padding:0 clamp(20px,4vw,48px) clamp(64px,8vh,96px);align-items:stretch;will-change:transform;}
.moment{flex:0 0 auto;width:min(640px,78vw);display:flex;flex-direction:column;}
.moment-time{font-family:var(--font-display);font-size:clamp(44px,5vw,72px);font-weight:700;color:var(--orange);letter-spacing:-0.04em;line-height:1;margin-bottom:14px;font-variant-numeric:tabular-nums;}
.moment .h3{margin-bottom:10px;}
.moment .body{max-width:520px;margin-bottom:22px;}
.moment-visual{flex:1;min-height:0;}
.moment-frame{height:min(44vh,420px);border-radius:var(--r-md);overflow:hidden;border:1px solid var(--border);box-shadow:var(--shadow-card);background:#fff;}
.moment-frame img{display:block;width:100%;height:100%;object-fit:contain;object-position:top left;}
.moment-cover img{object-fit:cover;}
.moment-end{flex:0 0 clamp(20px,4vw,48px);}
.wa-device{background:#111B21;border-radius:22px;overflow:hidden;box-shadow:var(--shadow-card),0 0 0 1px var(--white-a06);}
.wa-head{background:#202C33;padding:13px 17px;display:flex;align-items:center;gap:11px;border-bottom:1px solid var(--white-a06);}
.wa-avatar{width:36px;height:36px;border-radius:50%;background:var(--whatsapp);display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.tel-card{background:var(--paper);border:1px solid var(--border);border-radius:var(--r-lg);padding:24px;box-shadow:var(--shadow-hairline);}
.tel-card .pill{margin-bottom:18px;}

/* ---- Statement ---- */
.statement{color:#fff;text-align:center;}
.statement .ink{color:var(--dark);}
.statement .pill-dark{margin-top:36px;}

/* ---- Dashboard mit Anmerkungen ---- */
.anno-wrap{position:relative;}
.frame{border-radius:var(--r-md);overflow:hidden;border:1px solid var(--border);box-shadow:var(--shadow-float);background:#fff;}
.frame img{display:block;width:100%;height:auto;}
.annos{position:absolute;inset:0;pointer-events:none;}
.anno{position:absolute;display:flex;align-items:center;gap:12px;pointer-events:auto;}
.anno i{width:14px;height:14px;border-radius:50%;background:var(--orange);box-shadow:0 0 0 5px rgba(255,92,53,.25);flex:none;}
.anno-card{background:var(--dark);color:#fff;border-radius:var(--r-sm);padding:12px 16px;width:250px;box-shadow:var(--shadow-modal);}
.anno-card strong{display:block;font-size:14px;color:#fff;margin-bottom:3px;}
.anno-card p{font-size:12.5px;line-height:1.5;color:var(--white-a62);}
.anno[data-side="right"]{transform:translate(-7px,-50%);}
.anno[data-side="left"]{flex-direction:row-reverse;transform:translate(calc(-100% + 7px),-50%);}
.anno-list{display:none;margin-top:28px;}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;margin-top:clamp(48px,6vw,80px);border-top:1px solid var(--border);}
.fact{padding:28px 28px 28px 0;border-right:1px solid var(--border);}
.fact:last-child{border-right:none;}
.fact + .fact{padding-left:28px;}
.fact strong{display:block;font-size:17px;margin-bottom:6px;}
.fact p{font-size:14.5px;line-height:1.6;}

/* ---- Gruender ---- */
.founder{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);min-height:88vh;}
.founder-photo{position:relative;overflow:hidden;min-height:480px;}
.founder-photo img{position:absolute;inset:-6% 0;width:100%;height:112%;object-fit:cover;object-position:center 20%;}
.founder-copy{padding:clamp(56px,7vw,110px) clamp(24px,5vw,80px);display:flex;flex-direction:column;justify-content:center;}
.founder-copy .body{max-width:560px;}
.founder-copy .body + .body{margin-top:14px;}
.founder-quote{font-family:var(--font-display);font-size:clamp(22px,2.4vw,30px);font-weight:700;letter-spacing:-0.024em;line-height:1.35;margin:30px 0 24px;max-width:600px;}
.press-item{display:flex;align-items:center;gap:14px;padding:14px 16px;background:var(--white-a04);border:1px solid var(--white-a10);border-radius:var(--r-sm);text-decoration:none;margin:14px 0;max-width:460px;}
.press-item:hover{background:var(--white-a08);}

/* ---- Zahlen ---- */
.numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--border);border-bottom:1px solid var(--border);}
.number{padding:44px 28px;text-align:center;border-left:1px solid var(--border);}
.number:first-child{border-left:none;}
.number-v{font-family:var(--font-display);font-size:clamp(64px,8vw,116px);font-weight:700;color:var(--orange);letter-spacing:-0.04em;line-height:1;margin-bottom:14px;}
.number p{max-width:240px;margin:0 auto;font-size:15px;line-height:1.55;}
.numbers-note{max-width:620px;margin:28px auto 0;text-align:center;}

/* ---- CTA ---- */
.chips{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;}
.chip{display:inline-flex;align-items:center;gap:9px;background:var(--white-a04);border:1px solid var(--white-a10);border-radius:var(--r-pill);padding:10px 18px;font-size:13.5px;color:var(--white-a85);font-weight:500;}
.chip i{width:18px;height:18px;border-radius:50%;background:var(--orange-a18);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}

/* ---- Footer ---- */
.footer{padding:40px 0;border-top:1px solid var(--border);background:var(--paper);}
.footer-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;}
.footer-links{display:flex;gap:22px;flex-wrap:wrap;}
.footer-links a,.footer-links button{font-size:12.5px;color:var(--muted);text-decoration:none;background:transparent;border:none;padding:0;cursor:pointer;font-family:inherit;}
.footer-links a:hover,.footer-links button:hover{color:var(--dark);}

/* ---- Demos ---- */
@keyframes dotPulse{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}
.t-dot{width:5px;height:5px;border-radius:50%;display:inline-block;animation:dotPulse 1.2s infinite;}

/* ---- Bewegung reduzieren ---- */
@media(prefers-reduced-motion:reduce){
  html{scroll-behavior:auto;}
  .t-dot{animation:none;opacity:.65;}
  .hero-in > *{opacity:1;}
  .btn:hover,.btn:active,.nav-cta:hover,.nav-cta:active,.icon-btn:active,.btn-hover-primary:hover,.btn-hover-primary:active{transform:none!important;}
  .link-arrow{transition:none;}
}

/* ---- Responsive ---- */
@media(max-width:1023px){
  .grid2{grid-template-columns:1fr;gap:48px;}
  .evening-track{flex-direction:column;gap:64px;}
  .moment{width:100%;}
  .moment-frame{height:auto;max-height:420px;}
  .annos{display:none;}
  .anno-list{display:block;}
  .facts{grid-template-columns:1fr;}
  .fact{border-right:none;border-bottom:1px solid var(--border);padding:22px 0;}
  .fact:last-child{border-bottom:none;}
  .fact + .fact{padding-left:0;}
  .founder{grid-template-columns:1fr;min-height:0;}
  .founder-photo{min-height:0;aspect-ratio:4/3;}
  .numbers{grid-template-columns:1fr;}
  .number{border-left:none;border-top:1px solid var(--border);}
  .number:first-child{border-top:none;}
  .hero[data-mode="static"] .hero-steps{grid-template-columns:1fr;gap:28px;}
}
@media(max-width:768px){
  .nav-links{display:none;}
  .nav-mobile-only{display:inline-block;}
  .nav-right{gap:16px;}
  .hero-ctas .btn{width:100%;}
  .hero-fan img{width:38%;}
  .h2-xl{font-size:clamp(42px,12vw,64px);}
  .moment{width:100%;}
}
`;

export default function Home() {
  const [showModal, setShowModal] = useState(false);
  const [showPilot, setShowPilot] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem("tablely_pilot_popup_dismissed")) setShowPilot(true);
    } catch { setShowPilot(true); }
  }, []);
  function dismissPilot() {
    try { localStorage.setItem("tablely_pilot_popup_dismissed", "1"); } catch {}
    setShowPilot(false);
  }
  const pilot = usePilotStatus();
  const offer = getOffer(pilot);
  const navSolid = useNavScrolled(8);
  const [navDark, setNavDark] = useState(true);

  // 3D-Buehne: Modus (static/3d), erster Frame gezeichnet, Geraete im Bild.
  const [stageMode, stageFallback] = useStageMode();
  const [stageReady, setStageReady] = useState(false);
  const [stageActive, setStageActive] = useState(true);

  const heroCta = pilot.phase === "flash" ? "30 Tage gratis sichern"
    : pilot.phase === "normal" ? "14 Tage kostenlos testen"
    : "6 Monate gratis sichern";
  const stickyOn = useStickyCta();

  // Nav-Farbe folgt der Flaeche unter ihr; die Buehne rendert nur, solange
  // der Hero (inkl. Pin und Ausfahrt) im Bild ist. Haengt am Modus: der Pin
  // veraendert das Layout, danach muessen die Trigger neu entstehen.
  useEffect(() => {
    const gsap = motion();
    const ctx = gsap.context(() => {
      const darkSections = gsap.utils.toArray<HTMLElement>("[data-hero], section.dark");
      const over = new Set<Element>();
      darkSections.forEach((el) => ScrollTrigger.create({
        trigger: el, start: "top 68px", end: "bottom 68px",
        onToggle: (s) => { if (s.isActive) over.add(el); else over.delete(el); setNavDark(over.size > 0); },
      }));
      // Buehne aktiv, solange die Presse-Zeile (erstes Element nach dem Hero)
      // den oberen Rand noch nicht erreicht hat: Hero-Pin plus Ausfahrt.
      ScrollTrigger.create({
        trigger: "[data-press]", start: "top top", end: "max",
        onToggle: (s) => setStageActive(!s.isActive),
      });
    });
    return () => ctx.revert();
  }, [stageMode]);

  useEffect(() => {
    if (pilot.loading) return;
    const id = requestAnimationFrame(() => refreshScroll());
    return () => cancelAnimationFrame(id);
  }, [pilot.loading]);
  useEffect(() => {
    const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
    fonts?.ready.then(() => refreshScroll()).catch(() => {});
  }, []);
  useEffect(() => { if (stageMode === "3d") requestAnimationFrame(() => refreshScroll()); }, [stageMode]);

  const badge = pilot.phase === "flash" ? "Pilotplätze vergeben. Jetzt 48 Stunden: 30 Tage gratis"
    : pilot.phase === "normal" ? "14 Tage kostenlos testen"
    : pilot.spotsLeft <= 1 ? "Nur mehr 1 Platz frei. 6 Monate gratis"
    : pilot.spotsLeft === 2 ? "Nur mehr 2 Plätze frei. 6 Monate gratis"
    : "Die ersten 3 Restaurants Osttirols bekommen 6 Monate gratis";

  const arrow = <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;
  const tick = <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="var(--orange)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>;

  const flash = pilot.phase === "flash" && pilot.deadline ? (
    <button onClick={()=>setShowModal(true)} className="btn-hover-primary" style={{
      display:"inline-flex",alignItems:"center",gap:"14px",flexWrap:"wrap",marginTop:"26px",
      background:"var(--orange-a12)",border:"1px solid var(--orange-a28)",
      borderRadius:"var(--r-pill)",padding:"10px 12px 10px 22px",cursor:"pointer",fontFamily:"inherit",color:"#fff",
    }}>
      <span style={{fontSize:"14px",fontWeight:600}}>30 Tage gratis, solange die Uhr läuft</span>
      <span style={{display:"inline-flex",alignItems:"center",gap:"8px",background:"var(--orange)",borderRadius:"var(--r-pill)",padding:"7px 16px"}}>
        <span style={{fontSize:"15px"}}><Countdown deadline={pilot.deadline} compact/></span>
        {arrow}
      </span>
    </button>
  ) : null;

  return (
    <div data-stage={stageMode} data-ready={stageReady ? "1" : "0"}>
      <style>{CSS}</style>
      <noscript><style>{`.rv,.rv-s [data-rv],.hero-in > *{opacity:1!important;}`}</style></noscript>

      <PhoneStage mode={stageMode} active={stageActive} ready={stageReady} onReady={() => setStageReady(true)} onFail={stageFallback}/>

      {/* ===== NAV ===== */}
      <nav className="nav" data-theme={navDark ? "dark" : "light"} data-solid={navSolid ? "1" : "0"}>
        <div className="wrap">
          <a href="/" aria-label="Butlery, zur Startseite" className="nav-logo">
            <img src="/butlery-logo-hell.png" width={1416} height={496} alt="Butlery" className="logo-hell"/>
            <img src="/butlery-logo-dunkel.png" width={1416} height={496} alt="Butlery" className="logo-dunkel"/>
          </a>
          <div className="nav-right">
            <div className="nav-links">
              {[["#abend","Ein Abend"],["#dashboard","Dashboard"],["/pricing","Preise"],["/blog","Blog"],["/demo","Demo"],["#kontakt","Kontakt"]].map(([h,l])=>(
                <a key={h} href={h} className="nav-link">{l}</a>
              ))}
            </div>
            <a href="/demo" className="nav-link nav-mobile-only">Demo</a>
            <a href="/login" className="nav-link">Login</a>
            <button className="nav-cta" onClick={()=>setShowModal(true)}>Jetzt testen</button>
          </div>
        </div>
      </nav>

      {/* ===== HERO: Buehne mit drei iPhones ===== */}
      <Hero mode={stageMode} badge={badge} heroCta={heroCta} onRegister={()=>setShowModal(true)} flash={flash}/>

      {/* ===== PRESSE (erstes Element nach dem Hero: Bezug fuer Ausfahrt und Buehne) ===== */}
      <div className="wrap" data-press>
        <div className="press">
          <span>Darüber berichtet haben</span>
          {[
            ["ORF Tirol","https://on.orf.at/video/14326374/tirol-heute-vom-07062026",true],
            ["Tiroler Tageszeitung","https://www.tt.com/artikel/30935315/noch-lehrling-und-schon-sein-eigener-chef-19-jaehriger-startet-mit-app-firma-durch",false],
            ["top.tirol","https://top.tirol/news/reservierungen-besser-im-blick",false],
          ].map(([l,h,video])=>(
            <a key={h as string} href={h as string} target="_blank" rel="noopener noreferrer">
              {video && <svg width="10" height="12" viewBox="0 0 10 12" fill="none" aria-hidden="true"><path d="M1 1l8 5-8 5z" fill="var(--orange)"/></svg>}
              {l as string}
            </a>
          ))}
        </div>
      </div>

      {/* ===== FILM ===== */}
      <section id="film" className="film">
        <div className="wrap">
          <Reveal className="sec-head center">
            <h2 className="h2">Butlery in zwei Minuten.</h2>
            <p className="lead muted">Freitag, 19 Uhr, das Telefon klingelt und keiner kann abheben. Der Film zeigt, was dann passiert und wie Butlery die Reservierung trotzdem annimmt.</p>
          </Reveal>
          <Reveal delay={120} y={40}>
            <FilmPlayer/>
          </Reveal>
        </div>
      </section>

      {/* ===== EIN ABEND MIT BUTLERY (horizontal) ===== */}
      <Evening mode={stageMode}/>

      {/* ===== STATEMENT ===== */}
      <section className="sec orange statement">
        <div className="wrap">
          <Reveal>
            <h2 className="h2 h2-xl">Kein Anruf.<br/>Kein Buch.<br/><span className="ink">Kein Chaos.</span></h2>
            <span className="pill pill-dark">
              <svg width="18" height="18" viewBox="0 0 22 22" fill="none" aria-hidden="true"><path d="M11 2l2.4 7.4H21l-6.2 4.5 2.4 7.4L11 17l-6.2 3.8 2.4-7.4L1 9.4h7.6z" stroke="var(--orange)" strokeWidth="1.5" strokeLinejoin="round"/></svg>
              Der einzige Anbieter in Österreich, der alle drei Kanäle vereint.
            </span>
          </Reveal>
        </div>
      </section>

      {/* ===== DASHBOARD MIT ANMERKUNGEN ===== */}
      <section id="dashboard" className="sec alt">
        <div className="wrap">
          <Reveal className="sec-head">
            <h2 className="h2">Dein Abend auf einen Blick.</h2>
            <p className="lead muted">Kein Mockup, keine Zeichnung. Das ist ein Bildschirmfoto aus dem laufenden Butlery, so wie es bei dir am Tresen steht.</p>
          </Reveal>
          <div className="anno-wrap">
            <Tilt className="frame">
              <img src="/dashboard.png" width={1697} height={780} loading="lazy" decoding="async" alt="Butlery Dashboard: Reservierungsliste mit Uhrzeit, Gast, Telefonnummer, Personenzahl, Tisch, Buchungskanal und Status; bei einem Gast steht die Notiz Bitte um 2 Kinderstühle; rechts das Wetter-Panel"/>
            </Tilt>
            <Reveal stagger className="annos" start="top 45%" delay={200}>
              {ANNOS.map((a,i)=>(
                <div key={i} data-rv className="anno" data-side={a.side} style={{left:`${a.x}%`,top:`${a.y}%`}}>
                  <i/>
                  <div className="anno-card"><strong>{a.t}</strong><p>{a.d}</p></div>
                </div>
              ))}
            </Reveal>
          </div>
          <div className="anno-list">
            {ANNOS.map((a,i)=>(
              <div key={i} style={{display:"flex",gap:"12px",alignItems:"flex-start",padding:"14px 0",borderBottom:"1px solid var(--border)"}}>
                <span style={{width:"10px",height:"10px",borderRadius:"50%",background:"var(--orange)",flex:"none",marginTop:"6px"}}/>
                <div><strong style={{display:"block",fontSize:"15px"}}>{a.t}</strong><p className="small muted">{a.d}</p></div>
              </div>
            ))}
          </div>
          <Reveal stagger className="facts">
            {[
              {t:"Erinnerungen von selbst",d:"24 Stunden und 2 Stunden vorher bekommt jeder Gast eine Nachricht. Wer nicht kann, sagt ab, statt nicht zu kommen."},
              {t:"Eigene +43 WhatsApp-Nummer",d:"Fertig eingerichtet, nur für Reservierungen. Dein privates Handy bleibt am Sonntagabend still."},
              {t:"Transparente KI nach EU AI Act",d:"Deine Gäste erfahren immer, dass sie mit einer KI sprechen. Was sie darf und wo ein Mensch entscheidet, steht offen auf der Seite zur KI-Transparenz."},
            ].map((f,i)=>(
              <div key={i} data-rv className="fact">
                <strong>{f.t}</strong>
                <p className="muted">{f.d}{i === 2 && <> <a href="/ki-transparenz" style={{color:"var(--orange)",textDecoration:"none",borderBottom:"1px solid var(--orange-a28)"}}>Mehr dazu</a></>}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ===== GRUENDER ===== */}
      <section id="gruender" className="dark on-dark">
        <div className="founder">
          <div className="founder-photo">
            <Drift py={40} style={{position:"absolute",inset:0}}>
              <img src="/Michael_Kleinlercher.jpg" width={1133} height={1556} loading="lazy" decoding="async" alt="Michael Kleinlercher, Gründer von Butlery"/>
            </Drift>
          </div>
          <div className="founder-copy">
            <Reveal stagger>
              <span data-rv className="pill pill-orange"><i/>Gebaut in Osttirol</span>
              <h2 data-rv className="h2" style={{marginTop:"22px"}}>Ich bin Michael.<br/>Bei mir landest du nicht im Callcenter.</h2>
              <p data-rv className="body" style={{marginTop:"26px"}}>
                19 Jahre, aufgewachsen in St. Veit im Defereggental, Unternehmer seit meinem 18. Geburtstag und nebenbei im letzten Lehrjahr. Vor Butlery habe ich eine Terminbuchung für Friseure gebaut und dabei gelernt: Eine Buchungsseite allein löst das Problem nicht. Die Leute rufen trotzdem an.
              </p>
              <p data-rv className="founder-quote">
                Ja, ich nutze KI. Sie geht für deine Gäste ans Telefon, während ich <span className="accent">persönlich für dich erreichbar</span> bleibe.
              </p>
              <p data-rv className="body">
                Jedes Pilot-Restaurant richte ich selbst ein: Tische, Öffnungszeiten, WhatsApp-Nummer. Wenn danach etwas nicht passt, rufst du mich an.
              </p>
              <a data-rv href="/blog/warum-ich-tablely-gebaut-habe" className="link-arrow" style={{display:"inline-flex",alignItems:"center",gap:"9px",fontSize:"15px",fontWeight:500,color:"var(--orange)",textDecoration:"none",marginTop:"26px"}}>
                Die ganze Geschichte lesen {arrow}
              </a>
              <a data-rv href="https://on.orf.at/video/14326374/tirol-heute-vom-07062026" target="_blank" rel="noopener noreferrer" className="press-item" style={{marginTop:"30px"}}>
                <span style={{width:"38px",height:"38px",borderRadius:"50%",background:"var(--orange-a12)",display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 2.2l8 4.8-8 4.8z" fill="var(--orange)"/></svg>
                </span>
                <span style={{minWidth:0}}>
                  <span style={{display:"block",fontSize:"14px",fontWeight:600,color:"#fff",marginBottom:"2px"}}>ORF Tirol heute · 7. Juni 2026</span>
                  <span style={{display:"block",fontSize:"12.5px",color:"var(--white-a62)"}}>Beitrag ansehen auf on.orf.at</span>
                </span>
              </a>
              <p data-rv className="small">
                Außerdem:{" "}
                <a href="https://www.tt.com/artikel/30935315/noch-lehrling-und-schon-sein-eigener-chef-19-jaehriger-startet-mit-app-firma-durch" target="_blank" rel="noopener noreferrer" style={{color:"var(--orange)",textDecoration:"none"}}>Tiroler Tageszeitung</a>
                {" · "}
                <a href="https://top.tirol/news/reservierungen-besser-im-blick" target="_blank" rel="noopener noreferrer" style={{color:"var(--orange)",textDecoration:"none"}}>top.tirol</a>
                {" · "}
                <a href="/presse" style={{color:"var(--white-a62)",textDecoration:"underline"}}>alle Beiträge</a>
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ===== ZAHLEN ===== */}
      <section className="sec">
        <div className="wrap">
          <Reveal className="sec-head center"><h2 className="h2">Was du davon hast.</h2></Reveal>
          <Reveal stagger className="numbers">
            {[
              {v:<CountUp end={60} prefix="-" suffix="%"/>,l:"weniger leere Tische, weil jeder Gast rechtzeitig erinnert wird"},
              {v:<CountUp end={2} suffix="h" duration={900}/>,l:"am Tag, die nicht mehr fürs Telefon draufgehen"},
              {v:<CountUp end={24} suffix="/7"/>,l:"nimmt Butlery Reservierungen an, auch wenn du schläfst"},
            ].map((n,i)=>(
              <div key={i} data-rv className="number">
                <div className="number-v">{n.v}</div>
                <p className="muted">{n.l}</p>
              </div>
            ))}
          </Reveal>
          <Reveal delay={160}>
            <p className="small muted numbers-note">
              Das sind Richtwerte aus der Praxis, keine Garantie. Butlery startet gerade mit den ersten Betrieben. Sobald ich eigene Zahlen aus dem Pilotprogramm habe, stehen sie hier, auch wenn sie niedriger ausfallen.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ===== PILOT + CTA ===== */}
      <section id="cta" className="sec dark on-dark">
        <div className="wrap" style={{maxWidth:"860px",textAlign:"center"}}>
          <Reveal stagger>
            <span data-rv className="pill pill-orange"><i/>{offer.sectionBadge}</span>
            <h2 data-rv className="h2 h2-xl" style={{marginTop:"26px"}}>{offer.ctaHead1}<br/><span className="accent">{offer.ctaHead2}</span></h2>
            <p data-rv className="lead" style={{maxWidth:"600px",margin:"26px auto 32px"}}>{offer.sectionBody}</p>
            <div data-rv className="chips" style={{marginBottom:"40px"}}>
              {offer.bullets.map((t,i)=>(
                <span key={i} className="chip"><i>{tick}</i>{t}</span>
              ))}
            </div>
            <div data-rv>
              <button onClick={()=>setShowModal(true)} className="btn btn-primary btn-lg" style={{padding:"18px 42px"}}>{offer.cta}</button>
              <p className="small" style={{marginTop:"16px"}}>Keine Kreditkarte. Keine Einrichtungsgebühr. Monatlich kündbar. Alle Funktionen außer KI Telefon, die ist noch in Arbeit.</p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      {/* ===== KONTAKT (direkte Wege + Formular, Styles aus site.css) ===== */}
      <section id="kontakt" className="sec alt">
        <div className="wrap">
          <Reveal><ContactSection/></Reveal>
        </div>
      </section>

      <footer className="footer">
        <div className="wrap">
          <div className="footer-row">
            <img src="/butlery-logo-dunkel.png" width={1416} height={496} loading="lazy" decoding="async" alt="Butlery" style={{height:"22px",width:"auto",display:"block"}}/>
            <div className="footer-links">
              {[["Preise","/pricing"],["Blog","/blog"],["Presse","/presse"],["KI-Transparenz","/ki-transparenz"],["Impressum","/impressum"],["Datenschutz","/datenschutz"],["AGB","/agb"]].map(([l,h])=>(
                <a key={h} href={h}>{l}</a>
              ))}
              <button onClick={openCookieSettings}>Cookie-Einstellungen</button>
            </div>
            <p className="small muted">© 2026 Butlery · Michael Kleinlercher e.U.</p>
          </div>
          <div style={{marginTop:"18px",paddingTop:"16px",borderTop:"1px solid var(--border)"}}>
            <p className="small muted">
              Tablely heißt jetzt Butlery. Gleicher Gründer, gleiche Software: deine Zugangsdaten, deine Reservierungen und deine Buchungsseite bleiben unverändert. tablely.at leitet weiterhin hierher.
            </p>
          </div>
        </div>
      </footer>

      <StickyCta visible={stickyOn && !showModal && !showPilot} label={heroCta} onRegister={()=>setShowModal(true)}/>

      {showModal && <RegisterModal pilot={pilot} onClose={()=>setShowModal(false)}/>}
      {showPilot && !showModal && !pilot.loading && (
        <PilotPopup
          status={pilot}
          onClose={dismissPilot}
          onRegister={()=>{ dismissPilot(); setShowModal(true); }}
        />
      )}
    </div>
  );
}
