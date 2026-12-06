"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, useGLTF } from "@react-three/drei";
import * as THREE from "three";

const MODEL_URL = "/models/key-switch.glb";

/* Tipos de switch: color del keycap + sonido */
const SWITCHES = [
  { id: "yellow", label: "Yellow", note: "lineal", color: "#FFC400", dot: "#FFC400" },
  { id: "blue", label: "Blue", note: "clicky", color: "#1F6BFF", dot: "#1F6BFF" },
  { id: "brown", label: "Brown", note: "táctil", color: "#9A5A22", dot: "#9A5A22" },
  { id: "red", label: "Red", note: "lineal", color: "#F0262E", dot: "#F0262E" },
] as const;
type SwitchId = (typeof SWITCHES)[number]["id"];

/* ---------- Sonidos sintetizados (sin archivos de audio) ---------- */
let audioCtx: AudioContext | null = null;
function getCtx() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function noiseBurst(ctx: AudioContext, t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

function thump(ctx: AudioContext, t: number, freq: number, dur: number, gain: number) {
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/* Sonido real de switch (grabación) para cualquier click.
   Si el archivo no carga, usa el sonido sintetizado de abajo. */
const CLICK_URL = "/sounds/switch-click.mp3";
let clickBuffer: AudioBuffer | null | undefined;
async function loadClick(ctx: AudioContext) {
  if (clickBuffer !== undefined) return clickBuffer;
  clickBuffer = null;
  try {
    const res = await fetch(CLICK_URL);
    if (!res.ok) return null;
    clickBuffer = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    clickBuffer = null;
  }
  return clickBuffer;
}

function playSwitchSound(id: SwitchId) {
  const ctx = getCtx();
  if (!ctx) return;
  if (clickBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = clickBuffer;
    src.playbackRate.value = 0.97 + Math.random() * 0.06; // variación mínima para que no suene idéntico
    src.connect(ctx.destination);
    src.start();
    return;
  }
  if (clickBuffer === undefined) void loadClick(ctx);
  const t = ctx.currentTime + 0.005;
  if (id === "blue") {
    // click-clack: clic agudo (bajada) + clac (subida)
    noiseBurst(ctx, t, 0.035, "bandpass", 3600, 2.5, 1.1);
    thump(ctx, t, 260, 0.05, 0.35);
    noiseBurst(ctx, t + 0.085, 0.05, "bandpass", 2200, 1.8, 0.8);
    thump(ctx, t + 0.085, 180, 0.07, 0.4);
  } else if (id === "brown") {
    // bump táctil suave
    noiseBurst(ctx, t, 0.05, "bandpass", 1900, 1.2, 0.55);
    thump(ctx, t, 150, 0.09, 0.55);
  } else if (id === "yellow") {
    // lineal con un poco más de cuerpo
    noiseBurst(ctx, t, 0.05, "lowpass", 1400, 0.8, 0.55);
    thump(ctx, t, 135, 0.1, 0.6);
  } else {
    // thock lineal, grave y silencioso
    noiseBurst(ctx, t, 0.06, "lowpass", 900, 0.8, 0.5);
    thump(ctx, t, 110, 0.11, 0.6);
  }
}

/* Aleja la cámara en pantallas angostas para que el switch no se corte */
function ResponsiveCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const z = aspect < 0.75 ? 7.9 / Math.max(0.62, aspect / 0.75) : 7.9;
    camera.position.set(0, 0.5, z);
    camera.lookAt(0, -0.15, 0);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/* ---------- Modelo ---------- */
function SwitchModel({ target, pressSignal, onPress }: { target: string; pressSignal: number; onPress: () => void }) {
  const { scene } = useGLTF(MODEL_URL);
  const root = useRef<THREE.Group>(null);
  const press = useRef(0);
  const last = useRef(pressSignal);
  const uTint = useMemo(() => ({ value: new THREE.Color(SWITCHES[0].color) }), []);
  const uYr = useMemo(() => ({ value: new THREE.Vector2(-0.5, 0.5) }), []);
  const goal = useMemo(() => new THREE.Color(), []);
  const [hover, setHover] = useState(false);

  const { object, scale, offset } = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) uYr.value.set(mesh.geometry.boundingBox.min.y, mesh.geometry.boundingBox.max.y);
      mat.metalness = 0.0;
      mat.roughness = Math.max(mat.roughness, 0.38);
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTint = uTint;
        shader.uniforms.uYr = uYr;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying float vH;\nuniform vec2 uYr;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvH = (position.y - uYr.x) / (uYr.y - uYr.x);");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying float vH;\nuniform vec3 uTint;")
          .replace(
            "#include <map_fragment>",
            `#include <map_fragment>
            {
              float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
              float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
              float sat = (mx - mn) / max(mx, 1e-3);
              float mask = smoothstep(0.16, 0.34, sat) * smoothstep(0.38, 0.44, vH);
              float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
              vec3 tinted = uTint * clamp(0.35 + lum * 3.2, 0.25, 1.6);
              diffuseColor.rgb = mix(diffuseColor.rgb, tinted, mask);
            }`
          );
      };
      mat.customProgramCacheKey = () => "keyswitch-tint";
      mesh.material = mat;
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const s = 3.5 / size.y;
    return { object: clone, scale: s, offset: center.multiplyScalar(-1) };
  }, [scene, uTint, uYr]);

  useEffect(() => {
    if (pressSignal !== last.current) {
      last.current = pressSignal;
      press.current = 1;
    }
  }, [pressSignal]);

  useFrame((state, dt) => {
    goal.set(target);
    uTint.value.lerp(goal, 1 - Math.exp(-dt * 8));
    press.current = Math.max(0, press.current - dt * 4);
    if (!root.current) return;
    const t = state.clock.elapsedTime;
    const dip = Math.sin(press.current * Math.PI);
    root.current.rotation.y = 2.3 + Math.sin(t * 0.5) * 0.22;
    root.current.rotation.x = 0.5 + Math.sin(t * 0.7) * 0.03;
    root.current.position.y = Math.sin(t * 1.2) * 0.05 - dip * 0.1;
    const sc = (hover ? 1.03 : 1) * (1 - dip * 0.05);
    root.current.scale.setScalar(sc);
  });

  return (
    <group
      ref={root}
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      onPointerOver={() => {
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
    >
      <group scale={scale}>
        <primitive object={object} position={offset} />
      </group>
    </group>
  );
}

useGLTF.preload(MODEL_URL);

export default function KeySwitch3D({ height = 520 }: { height?: number }) {
  const [idx, setIdx] = useState(0);
  const [signal, setSignal] = useState(0);

  const choose = (i: number) => {
    setIdx(i);
    setSignal((s) => s + 1);
    playSwitchSound(SWITCHES[i].id);
  };
  const current = SWITCHES[idx];

  useEffect(() => {
    const ctx = getCtx();
    if (ctx) void loadClick(ctx);
  }, []);

  return (
    <div className="relative w-full" style={{ height }} role="img" aria-label={`Switch de teclado ${current.label} en 3D. Toca para cambiar de tipo.`}>
      <Canvas
        camera={{ position: [0, 0.5, 7.9], fov: 32 }}
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true }}
        style={{ background: "transparent" }}
      >
        <ResponsiveCamera />
        <ambientLight intensity={0.7} />
        <directionalLight position={[3, 5, 4]} intensity={1.8} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} />
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={3} position={[0, 5, 3]} scale={[8, 4, 1]} />
          <Lightformer form="rect" intensity={2} position={[-5, 1, 1]} scale={[3, 5, 1]} />
          <Lightformer form="rect" intensity={2} position={[5, 1, -1]} scale={[3, 5, 1]} />
        </Environment>
        <SwitchModel target={current.color} pressSignal={signal} onPress={() => choose((idx + 1) % SWITCHES.length)} />
        <ContactShadows position={[0, -1.85, 0]} opacity={0.32} scale={3.4} blur={2.4} far={3} />
      </Canvas>

    </div>
  );
}
