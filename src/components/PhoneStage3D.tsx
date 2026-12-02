"use client";

import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import PhoneModel, { PHONE_H, PHONE_W } from "./PhoneModel";
import { stage, SCREENS, DEVICES_IN, ramp, smooth, stepPhase } from "@/lib/phoneStage";

/* ============================================================================
   3D-BUEHNE: drei iPhones im Hero.

   Intro: die drei Geraete liegen leicht nach hinten gekippt am unteren Rand
   unter der Headline (links WhatsApp, Mitte Buchungsseite, rechts Telefon).
   Buehne: ein Drehteller rechts im Bild. Vorn steht das aktive Geraet, die
   beiden anderen hinten links und rechts, abgedunkelt. Jeder Schritt dreht
   den Teller um 120 Grad: jedes Geraet laeuft auf seiner eigenen Bahn,
   nichts kreuzt sich, nichts springt.
   Exit: alle fahren mit der Sektion nach oben hinaus.

   Jede Pose ist eine reine Funktion des Fortschritts (stage.heroS, von der
   Seite bereits geglaettet). Hier wird nichts mehr zeitbasiert nachgezogen:
   Scrollen vor und zurueck ergibt exakt dieselbe Bewegung, und die
   Geschwindigkeit der Geraete folgt der Scrollgeschwindigkeit.

   Positionen sind Viewport-Brueche (fx/fy 0..1) plus Tiefe z, die Groesse ein
   Bruch der Viewport-Hoehe.
   ========================================================================== */

type Props = { active: boolean; onReady: () => void };

const { lerp } = THREE.MathUtils;

type Pose = { fx: number; fy: number; z: number; rx: number; ry: number; rz: number; size: number; tint: number };

/* Intro: die Geraete ragen von unten ins Bild, nach hinten gekippt wie auf
   einem Tisch. Ihre Oberkante liegt bei etwa 64 % der Viewport-Hoehe, der
   Text darueber (Headline, Lead, CTAs) endet davor. */
const INTRO: Pose[] = [
  { fx: 0.29, fy: 1.16, z: -0.5, rx: 0.38, ry: 0.42, rz: 0.07, size: 0.80, tint: 0 },
  { fx: 0.50, fy: 1.10, z: 0, rx: 0.36, ry: 0, rz: 0, size: 0.82, tint: 0 },
  { fx: 0.71, fy: 1.16, z: -0.5, rx: 0.38, ry: -0.42, rz: -0.07, size: 0.80, tint: 0 },
];

/* Drehteller: Ellipse in der Tiefe um fx 0.70. Winkel 90 Grad = vorn
   (fx 0.70, z 0), 210 Grad = hinten links (fx 0.60, z -1.9), 330 Grad =
   hinten rechts (fx 0.80, z -1.9). Das sind exakt die drei Plaetze der
   bisherigen Buehne, nur dass die Wege dazwischen jetzt Kreisboegen sind. */
const CX = 0.70;
const RX = 0.1155;
const RZ = 1.267;
const TURN = (2 * Math.PI) / 3;
const ANGLE0 = [Math.PI / 2, Math.PI / 2 + TURN, Math.PI / 2 - TURN];

function stagePose(i: number, phase: number): Pose {
  const a = ANGLE0[i] - phase * TURN;
  const sn = Math.sin(a);
  const cs = Math.cos(a);
  // 0 vorn, 1 auf den hinteren Plaetzen (und dahinter).
  const back = Math.min(1, (1 - sn) / 1.5);
  return {
    fx: CX + RX * cs,
    fy: 0.5 + 0.03 * back,
    z: -RZ + RZ * sn,
    rx: 0.02 + 0.02 * back,
    // Vorn leicht zum Text gedreht (-0.14), hinten zur Mitte (+-0.32).
    ry: -0.37 * cs - 0.14 * (sn + 1) / 2,
    rz: -0.023 * cs,
    size: 0.74,
    tint: 0.6 * back,
  };
}

function mix(a: Pose, b: Pose, t: number): Pose {
  return {
    fx: lerp(a.fx, b.fx, t), fy: lerp(a.fy, b.fy, t), z: lerp(a.z, b.z, t),
    rx: lerp(a.rx, b.rx, t), ry: lerp(a.ry, b.ry, t), rz: lerp(a.rz, b.rz, t),
    size: lerp(a.size, b.size, t), tint: lerp(a.tint, b.tint, t),
  };
}

/* Pose fuer Geraet i aus dem Buehnenzustand. */
function targetPose(i: number): Pose {
  const p = stage.heroS;
  // Intro -> Buehne, gestaffelt: die beiden, die nach hinten gehen, fahren
  // zuerst los, das erste Geraet kommt etwas spaeter nach vorn. So steht an
  // der Kreuzung ihrer Wege schon Tiefe zwischen ihnen.
  const [a, b] = DEVICES_IN;
  const k = i === 0 ? ramp(p, a + 0.03, b) : ramp(p, a, b - 0.02);
  const pose = mix(INTRO[i], stagePose(i, stepPhase(p)), k);
  // Ausfahrt: fast 1:1 mit der Sektion (leichte Parallaxe), kaum kleiner.
  const e = stage.exit;
  pose.fy -= e * 1.08;
  pose.size *= 1 - e * 0.08;
  pose.ry += stage.mouseXS * 0.05;
  pose.rx -= stage.mouseYS * 0.035;
  return pose;
}

function Phone({ index, onReady }: { index: number; onReady?: () => void }) {
  const group = useRef<THREE.Group>(null);
  const tint = useRef(0);
  // Ankunft beim ersten Frame: etwas tiefer und kleiner, dann in 1,1 s an
  // Ort und Stelle. Einzige zeitbasierte Bewegung, und nur einmal.
  const born = useRef<number | null>(null);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const now = state.clock.elapsedTime;
    if (born.current === null) born.current = now;
    const arrive = smooth((now - born.current) / 1.1);

    const c = targetPose(index);
    c.fy += 0.25 * (1 - arrive);
    c.size *= 0.9 + 0.1 * arrive;
    tint.current = c.tint;

    const vp = state.viewport;
    const px = state.size;
    // Ein Geraet nimmt hoechstens 30 % der Fensterbreite ein (drei nebeneinander).
    const maxSize = (0.3 * px.width * (PHONE_H / PHONE_W)) / px.height;
    const sizeEff = Math.min(c.size, maxSize);
    const scale = (sizeEff * vp.height) / PHONE_H;

    g.position.set((c.fx - 0.5) * vp.width, (0.5 - c.fy) * vp.height, c.z);
    g.rotation.set(c.rx, c.ry, c.rz);
    g.scale.setScalar(scale);
  });

  return (
    <group ref={group}>
      <PhoneModel screen={SCREENS[index]} tint={tint} onFirstFrame={onReady} />
    </group>
  );
}

export default function PhoneStage3D({ active, onReady }: Props) {
  return (
    <Canvas
      // dpr-Deckel 1,5 statt 2: der Canvas ist so gross wie das Fenster, bei
      // 2x auf einem 1440p-Schirm waren das fast 15 Megapixel mit MSAA pro
      // Frame. Die Displays sind 402 px breit, mehr Aufloesung sieht man nicht.
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      camera={{ fov: 28, position: [0, 0, 10], near: 1, far: 40 }}
      resize={{ scroll: false, debounce: { scroll: 50, resize: 0 } }}
      style={{ width: "100%", height: "100%", pointerEvents: "none" }}
    >
      <Suspense fallback={null}>
        {/* Studio-Licht aus Leuchtflaechen, komplett offline: Deckenflaeche,
            zwei Streifen fuer die Kanten des Rahmens, Aufhellung von vorn. */}
        <Environment frames={1} resolution={256}>
          <Lightformer intensity={2.2} rotation-x={Math.PI / 2} position={[0, 6, -4]} scale={[14, 10, 1]} />
          <Lightformer intensity={1.6} rotation-y={Math.PI / 2} position={[-7, 1, 0]} scale={[12, 2.5, 1]} />
          <Lightformer intensity={1.2} rotation-y={-Math.PI / 2} position={[7, -1, 0]} scale={[12, 2, 1]} />
          <Lightformer intensity={0.7} position={[0, -2, 6]} scale={[10, 4, 1]} />
        </Environment>
        <ambientLight intensity={0.35} />
        <directionalLight position={[4, 6, 8]} intensity={0.8} />
        <Phone index={0} />
        <Phone index={1} onReady={onReady} />
        <Phone index={2} />
      </Suspense>
    </Canvas>
  );
}
