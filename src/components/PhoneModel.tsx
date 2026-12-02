"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

/* ============================================================================
   iPhone aus Grundkoerpern, ohne Fremdmodell und ohne Logo.

   Proportionen eines aktuellen iPhone (146,6 x 70,6 x 8,25 mm, flacher Rahmen,
   enge Radien, schmaler Bezel). Breite = 1 Welteinheit.
   - Koerper: ExtrudeGeometry eines Rechtecks mit runden Ecken. Materialindex
     0 = Vorder- und Rueckglas (schwarz, leicht glaenzend), 1 = Seitenwaende
     mit Fase = Rahmen, Metall in Markenorange wie der Rand der Mockup-Fotos.
   - Display: abgerundete Flaeche knapp vor dem Frontglas mit dem echten
     Screenshot (unbeleuchtet, toneMapped aus: Farben wie im Browser).
     Dynamic Island und Statusleiste sind Teil des Screenshots.
   - Glanz: fast transparente, sehr glatte Flaeche ueber dem Display faengt
     die Umgebungsreflexion, so liest sich das Display als Glas.
   - Rueckseite: Kameramodul mit drei Linsen und Blitz. Tasten an den Seiten.
   tint (0..1) dunkelt das Display ab, wenn das Geraet im Hintergrund steht.
   ========================================================================== */

export const PHONE_W = 1;
export const PHONE_H = 2.077;
export const PHONE_D = 0.085;
const BEVEL = 0.014;
const PHONE_R = 0.165;
const SCREEN_W = 0.93;
const SCREEN_H = SCREEN_W * 874 / 402;
const SCREEN_R = 0.13;

/* Tokens aus globals.css als Hex (three kennt keine CSS-Variablen). */
const ORANGE = "#FF5C35";
const DARK = "#1A1A2E";
const MUTED = "#5F5F73";
const BLACK = "#07070B";

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function roundedPlane(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, r), 14);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + w / 2) / w, (uv.getY(i) + h / 2) / h);
  }
  uv.needsUpdate = true;
  return g;
}

function prepareTexture(t: THREE.Texture | THREE.Texture[]) {
  (Array.isArray(t) ? t : [t]).forEach((tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
  });
}

type Props = {
  /** Pfad des Screenshots fuer das Display. */
  screen: string;
  /** 0 = volle Helligkeit, 1 = stark abgedunkelt (Geraet im Hintergrund). */
  tint: React.MutableRefObject<number>;
  onFirstFrame?: () => void;
};

export default function PhoneModel({ screen, tint, onFirstFrame }: Props) {
  const tex = useTexture(screen, prepareTexture) as THREE.Texture;

  const bodyGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(roundedRect(PHONE_W, PHONE_H, PHONE_R), {
      depth: PHONE_D, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL, bevelSegments: 6, curveSegments: 20,
    });
    g.translate(0, 0, -PHONE_D / 2);
    return g;
  }, []);
  const screenGeo = useMemo(() => roundedPlane(SCREEN_W, SCREEN_H, SCREEN_R), []);
  const camPlateGeo = useMemo(() => new THREE.ExtrudeGeometry(roundedRect(0.4, 0.4, 0.1), {
    depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 12,
  }), []);

  useEffect(() => () => {
    bodyGeo.dispose();
    screenGeo.dispose();
    camPlateGeo.dispose();
    tex.dispose();
    useTexture.clear(screen);
  }, [bodyGeo, screenGeo, camPlateGeo, tex, screen]);

  const screenMat = useRef<THREE.MeshBasicMaterial>(null);
  const first = useRef(false);
  useFrame(() => {
    const m = screenMat.current;
    if (m) m.color.setScalar(1 - tint.current * 0.55);
    if (!first.current) { first.current = true; onFirstFrame?.(); }
  });

  const front = PHONE_D / 2 + BEVEL;
  const back = -PHONE_D / 2 - BEVEL;

  return (
    <group>
      <mesh geometry={bodyGeo}>
        <meshStandardMaterial attach="material-0" color={BLACK} roughness={0.22} metalness={0.25} />
        <meshStandardMaterial attach="material-1" color={ORANGE} roughness={0.26} metalness={0.92} envMapIntensity={1.5} />
      </mesh>

      <mesh geometry={screenGeo} position={[0, 0, front + 0.002]}>
        <meshBasicMaterial ref={screenMat} map={tex} toneMapped={false} />
      </mesh>
      <mesh geometry={screenGeo} position={[0, 0, front + 0.0035]}>
        <meshStandardMaterial color="#ffffff" transparent opacity={0.08} roughness={0.04} metalness={1} depthWrite={false} />
      </mesh>

      {/* Kameramodul oben links auf der Rueckseite */}
      <group position={[-PHONE_W / 2 + 0.26, PHONE_H / 2 - 0.27, back]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={camPlateGeo}>
          <meshStandardMaterial color={DARK} roughness={0.35} metalness={0.6} />
        </mesh>
        {([[-0.09, 0.09], [-0.09, -0.09], [0.09, 0]] as const).map(([x, y], i) => (
          <group key={i} position={[x, y, 0.04]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.03, 32]} />
              <meshStandardMaterial color={MUTED} roughness={0.3} metalness={0.9} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.012]}>
              <cylinderGeometry args={[0.055, 0.055, 0.012, 32]} />
              <meshStandardMaterial color={BLACK} roughness={0.1} metalness={0.4} />
            </mesh>
          </group>
        ))}
        <mesh position={[0.09, 0.12, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.02, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.4} metalness={0.2} />
        </mesh>
      </group>

      {/* Tasten: links Aktion + Lautstaerke, rechts Standby */}
      {([
        [-PHONE_W / 2 - 0.008, 0.62, 0.07],
        [-PHONE_W / 2 - 0.008, 0.38, 0.15],
        [-PHONE_W / 2 - 0.008, 0.19, 0.15],
        [PHONE_W / 2 + 0.008, 0.36, 0.24],
      ] as const).map(([x, y, h], i) => (
        <mesh key={i} position={[x, y, 0]}>
          <boxGeometry args={[0.018, h, 0.046]} />
          <meshStandardMaterial color={ORANGE} roughness={0.3} metalness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
