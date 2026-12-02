/* ============================================================================
   Geteilter Zustand und Zeitachse der Hero-Buehne.

   page.tsx schreibt den rohen Scroll-Fortschritt (ScrollTrigger onUpdate) und
   glaettet ihn in einem gsap.ticker zu heroS; daraus setzt es Intro, Schritt-
   Texte und Leiste. Die 3D-Buehne (PhoneStage3D) liest denselben heroS pro
   Frame. EIN geglaetteter Wert fuer alles: Text und Geraete bleiben synchron,
   jede Bewegung folgt dem Scrollen und laeuft rueckwaerts exakt gleich.
   Bewusst KEIN React-State: Werte, die 60-mal pro Sekunde wechseln, sollen
   keinen Re-Render ausloesen.

   hero    0..1  roher Fortschritt der gepinnten Hero-Buehne
   heroS   0..1  geglaettet (Zeitkonstante ~60 ms), Quelle fuer alle Posen
   exit    0..1  Hero scrollt nach dem Pin nach oben weg, Geraete gehen 1:1 mit
   mouse*  -1..1 Zeigerposition relativ zur Mitte (dezente Neigung), *S geglaettet
   ========================================================================== */

export type StageState = {
  hero: number;
  heroS: number;
  exit: number;
  mouseX: number;
  mouseY: number;
  mouseXS: number;
  mouseYS: number;
};

export const stage: StageState = { hero: 0, heroS: 0, exit: 0, mouseX: 0, mouseY: 0, mouseXS: 0, mouseYS: 0 };

/* Die drei Displays in der Reihenfolge der Geraete auf der Buehne:
   links WhatsApp, Mitte Buchungsseite, rechts Telefon. Ausschnitte der
   echten Mockups (402 x 874, Seitenverhaeltnis 0,46). */
export const SCREENS = ["/screens/whatsapp.webp", "/screens/booking.webp", "/screens/tel.webp"] as const;

export const STEP_COUNT = SCREENS.length;

/* ---- Zeitachse des Pins, alles in Bruchteilen des Fortschritts 0..1 ----
   0            Intro: Headline, CTAs, drei Geraete unten
   0.05..0.14   Intro-Text blendet aus (scrollgebunden)
   0.05..0.26   Geraete fahren vom Tisch auf die Buehne, gestaffelt
   0.18..0.26   Text zu Schritt 1 und Leiste blenden ein
   0.2          Schritte beginnen, je STEP_LEN lang
   Grenze +-SWAP  Drehteller dreht um 120 Grad; Text geht davor raus, kommt danach rein
   1            Ende des Pins, danach Ausfahrt (exit) */
export const INTRO_END = 0.2;
export const STEP_LEN = (1 - INTRO_END) / STEP_COUNT;
export const INTRO_FADE: readonly [number, number] = [0.05, 0.14];
export const DEVICES_IN: readonly [number, number] = [0.05, 0.26];
export const STEP0_IN: readonly [number, number] = [0.18, 0.26];
export const SWAP = 0.07;
export const TEXT_GAP = 0.015;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/* Weiche Stufe (3t^2 - 2t^3): Geschwindigkeit null an beiden Enden, deshalb
   setzt keine Bewegung ruckartig ein oder bricht ab. */
export const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
/* 0 vor a, 1 nach b, weich dazwischen. */
export const ramp = (p: number, a: number, b: number) => smooth((p - a) / (b - a));

export const stepBoundary = (k: number) => INTRO_END + k * STEP_LEN;

/* Drehteller-Phase: 0 = Schritt 1 vorn, 1 = Schritt 2 vorn, 2 = Schritt 3 vorn.
   Zwischen den Schritten laeuft sie weich ueber +-SWAP um die Grenze. */
export function stepPhase(p: number): number {
  let k = 0;
  for (let b = 1; b < STEP_COUNT; b++) k += ramp(p, stepBoundary(b) - SWAP, stepBoundary(b) + SWAP);
  return k;
}

export type TextState = {
  intro: number;
  rail: number;
  steps: number[];
  stepsIn: number[];
  stepsOut: number[];
  fills: number[];
};

/* Sichtbarkeit der Textbloecke zum Fortschritt p. Ein Schritt-Text geht kurz
   VOR der Grenze raus und der naechste kurz DANACH rein (TEXT_GAP), damit nie
   zwei Texte uebereinander stehen. Der letzte Text bleibt bis zur Ausfahrt. */
export function textState(p: number): TextState {
  const intro = 1 - ramp(p, INTRO_FADE[0], INTRO_FADE[1]);
  const steps: number[] = [];
  const stepsIn: number[] = [];
  const stepsOut: number[] = [];
  for (let i = 0; i < STEP_COUNT; i++) {
    const s = stepBoundary(i);
    const e = stepBoundary(i + 1);
    const fin = i === 0 ? ramp(p, STEP0_IN[0], STEP0_IN[1]) : ramp(p, s + TEXT_GAP, s + SWAP);
    const fout = i === STEP_COUNT - 1 ? 0 : ramp(p, e - SWAP, e - TEXT_GAP);
    stepsIn.push(fin);
    stepsOut.push(fout);
    steps.push(fin * (1 - fout));
  }
  const t = clamp01((p - INTRO_END) / (1 - INTRO_END)) * STEP_COUNT;
  const fills = Array.from({ length: STEP_COUNT }, (_, j) => clamp01(t - j));
  return { intro, rail: stepsIn[0], steps, stepsIn, stepsOut, fills };
}
