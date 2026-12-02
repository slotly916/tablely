import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomEase } from "gsap/CustomEase";

/* ============================================================================
   GSAP-Setup fuer die Landing Page.

   - EASE "site" ist exakt die Kurve aus globals.css (--ease:
     cubic-bezier(.16,1,.3,1)). CSS-Uebergaenge und GSAP-Tweens fuehlen sich
     dadurch gleich an; es gibt keine zweite Kurvenfamilie.
   - Plugins werden genau einmal registriert, nur im Browser. Beim
     Server-Rendering wird dieses Modul zwar importiert, fasst aber kein
     window an.
   - Jede Komponente kapselt ihre Tweens in gsap.context() und ruft im
     Cleanup ctx.revert() — damit sterben ScrollTrigger-Instanzen beim
     Unmount sauber mit (keine Leaks bei Client-Navigation).
   ========================================================================== */

export const EASE = "site";
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const MOTION_REDUCED = "(prefers-reduced-motion: reduce)";

let ready = false;

export function motion() {
  if (!ready && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger, CustomEase);
    CustomEase.create(EASE, "M0,0 C0.16,1 0.3,1 1,1");
    gsap.defaults({ ease: EASE });
    // Die Adressleiste auf dem Handy aendert die Viewport-Hoehe staendig;
    // das soll keine Neuberechnung aller Trigger ausloesen.
    ScrollTrigger.config({ ignoreMobileResize: true });
    ready = true;
  }
  return gsap;
}

/* Nach Layout-Aenderungen, die ScrollTrigger nicht selbst sieht (z. B. wenn
   der Pilot-Status nachgeladen wird und der Hero dadurch hoeher wird). */
export function refreshScroll() {
  if (ready) ScrollTrigger.refresh();
}

export { ScrollTrigger };
