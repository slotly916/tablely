"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { MOTION_OK } from "@/lib/motion";
import { stage } from "@/lib/phoneStage";

/* ============================================================================
   Lade-Logik und fixierter Rahmen fuer die 3D-Buehne.

   useStageMode entscheidet einmal pro Besuch: Desktop mit Maus, keine
   Bewegungsreduktion, WebGL vorhanden, kein Datensparmodus. Nur dann wird
   three.js nachgeladen (dynamic import, ssr:false), und erst im Leerlauf,
   damit Hydration und LCP Vorrang haben. Bis dahin (und auf Mobil immer)
   zeigt die Seite die statischen Mockup-Bilder.
   ========================================================================== */

const PhoneStage3D = dynamic(() => import("./PhoneStage3D"), { ssr: false });

export type StageMode = "static" | "3d";
const DESKTOP = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function useStageMode(): [StageMode, () => void] {
  const [mode, setMode] = useState<StageMode>("static");
  useEffect(() => {
    const mq = window.matchMedia(`${DESKTOP} and ${MOTION_OK}`);
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (!mq.matches || nav.connection?.saveData || !hasWebGL()) return;
    let cancelled = false;
    let timer = 0;
    const go = () => { if (!cancelled) setMode("3d"); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 1200 });
    else timer = window.setTimeout(go, 200);
    const onChange = () => { if (!mq.matches) { cancelled = true; setMode("static"); } };
    mq.addEventListener("change", onChange);
    return () => {
      cancelled = true;
      mq.removeEventListener("change", onChange);
      if (timer) clearTimeout(timer);
    };
  }, []);
  return [mode, () => setMode("static")];
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

type Props = {
  mode: StageMode;
  /** Render-Schleife an (Geraet im Bild) oder aus. */
  active: boolean;
  ready: boolean;
  onReady: () => void;
  onFail: () => void;
};

export default function PhoneStage({ mode, active, ready, onReady, onFail }: Props) {
  // Dezente Neigung zum Zeiger: nur solange die Buehne aktiv ist.
  useEffect(() => {
    if (mode !== "3d" || !active) return;
    const onMove = (e: PointerEvent) => {
      stage.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      stage.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [mode, active]);

  // Tab im Hintergrund: Schleife pausieren, unabhaengig von der Scrollposition.
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const on = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  if (mode !== "3d") return null;
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed", inset: 0, zIndex: 5, pointerEvents: "none",
        opacity: ready ? 1 : 0,
        visibility: active ? "visible" : "hidden",
        transition: "opacity var(--dur-reveal) var(--ease)",
      }}
    >
      <Boundary onError={onFail}>
        <PhoneStage3D active={active && tabVisible} onReady={onReady} />
      </Boundary>
    </div>
  );
}
