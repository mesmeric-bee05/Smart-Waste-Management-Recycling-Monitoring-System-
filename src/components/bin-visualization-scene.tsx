"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import * as THREE from "three";

const FILL_VERTEX = /* glsl */ `
  varying vec3 vLocalPosition;
  varying vec3 vLocalNormal;
  void main() {
    vLocalPosition = position;
    vLocalNormal = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FILL_FRAGMENT = /* glsl */ `
  uniform float uFill;
  uniform float uTime;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  varying vec3 vLocalPosition;
  varying vec3 vLocalNormal;

  void main() {
    // Geometry spans y = -0.65 .. 0.65. Clip everything above the fill plane
    // with a subtle sinusoidal surface so the level reads as a fluid volume.
    float wave = sin(vLocalPosition.x * 11.0 + uTime * 2.0)
               * cos(vLocalPosition.z * 11.0 + uTime * 1.7) * 0.018;
    float surface = -0.65 + uFill * 1.3 + wave;
    if (vLocalPosition.y > surface) discard;

    vec3 base = mix(uLow, uHigh, smoothstep(0.0, 1.0, uFill));
    vec3 lightDir = normalize(vec3(0.8, 1.6, 1.1));
    float diffuse = max(dot(normalize(vLocalNormal), lightDir), 0.35);
    float depth = smoothstep(surface, -0.65, vLocalPosition.y);
    gl_FragColor = vec4(base * (0.66 + diffuse * 0.45), 0.72 + depth * 0.1);
  }
`;

type FillUniforms = {
  uFill: { value: number };
  uTime: { value: number };
  uLow: { value: THREE.Color };
  uHigh: { value: THREE.Color };
};

function Bin({ fillPct, reducedMotion }: { fillPct: number; reducedMotion: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  // One uniform record per material instance; the render loop advances it through
  // the material ref, which is the intended React Three Fiber pattern.
  const uniforms = useMemo<FillUniforms>(
    () => ({
      uFill: { value: 0 },
      uTime: { value: 0 },
      uLow: { value: new THREE.Color("#10b981") },
      uHigh: { value: new THREE.Color("#ef4444") },
    }),
    [],
  );
  const target = Math.min(1, Math.max(0.02, fillPct / 100));
  const settled = useRef(false);

  useFrame(({ clock, invalidate }, delta) => {
    const current = material.current?.uniforms as FillUniforms | undefined;
    if (!current) return;
    if (current.uFill.value < target - 0.0005) {
      current.uFill.value = Math.min(target, current.uFill.value + Math.max(delta, 0.016) * 0.9);
      if (!reducedMotion) current.uTime.value = clock.elapsedTime;
      settled.current = false;
      invalidate();
    } else if (!settled.current) {
      current.uFill.value = target;
      settled.current = true;
      invalidate();
    }
  });

  return (
    <group>
      {/* Outer translucent shell */}
      <mesh>
        <cylinderGeometry args={[0.62, 0.56, 1.3, 48, 1, true]} />
        <meshStandardMaterial
          color="#e9f5ef"
          roughness={0.35}
          metalness={0.08}
          transparent
          opacity={0.24}
          // A transparent shell must not write depth, or it hides the shader fill inside it.
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Shader-driven fill volume */}
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.585, 0.53, 1.3, 48, 1, true]} />
        <shaderMaterial
          ref={material}
          uniforms={uniforms}
          vertexShader={FILL_VERTEX}
          fragmentShader={FILL_FRAGMENT}
          transparent
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Rim, lid and sensor housing */}
      <mesh position={[0, 0.67, 0]}>
        <torusGeometry args={[0.6, 0.028, 16, 64]} />
        <meshStandardMaterial color="#154d43" roughness={0.4} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <cylinderGeometry args={[0.63, 0.64, 0.1, 48]} />
        <meshStandardMaterial color="#173f39" roughness={0.42} />
      </mesh>
      <mesh position={[0.34, 0.8, 0]}>
        <boxGeometry args={[0.24, 0.07, 0.18]} />
        <meshStandardMaterial color="#cfe6dd" roughness={0.5} />
      </mesh>
      <mesh position={[0.22, 0.85, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.16, 8]} />
        <meshStandardMaterial color="#94a8a1" />
      </mesh>
      <mesh position={[0, 0.55, 0.62]}>
        <boxGeometry args={[0.34, 0.12, 0.02]} />
        <meshStandardMaterial color="#f8fbf9" emissive="#0f766e" emissiveIntensity={0.12} />
      </mesh>
      <mesh position={[0, -0.68, 0]}>
        <cylinderGeometry args={[0.57, 0.57, 0.04, 48]} />
        <meshStandardMaterial color="#dcebe5" roughness={0.6} />
      </mesh>
    </group>
  );
}

function BinReveal({ fillPct, reduceMotion }: { fillPct: number; reduceMotion: boolean }) {
  const group = useRef<THREE.Group>(null);
  const startedAt = useRef<number | null>(null);

  useFrame(({ clock, invalidate }) => {
    if (reduceMotion || !group.current) return;
    startedAt.current ??= clock.elapsedTime;
    const elapsed = clock.elapsedTime - startedAt.current;
    const duration = 2.4;
    if (elapsed >= duration) {
      group.current.rotation.y = 0;
      return;
    }
    const eased = 1 - Math.pow(1 - Math.min(elapsed / duration, 1), 3);
    group.current.rotation.y = (1 - eased) * -0.85;
    invalidate();
  });

  return (
    <group ref={group}>
      <Bin fillPct={fillPct} reducedMotion={reduceMotion} />
    </group>
  );
}

export default function BinVisualizationScene({
  fillPct,
  reduceMotion,
}: {
  fillPct: number;
  reduceMotion: boolean;
}) {
  return (
    <Canvas
      frameloop="demand"
      camera={{ position: [2.6, 1.9, 2.9], fov: 42 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "low-power" }}
      aria-hidden="true"
    >
      <color attach="background" args={["#eaf3ef"]} />
      <ambientLight intensity={1.15} />
      <directionalLight position={[3, 4.5, 2.5]} intensity={2.1} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5} color="#b7e2d5" />
      <BinReveal fillPct={fillPct} reduceMotion={reduceMotion} />
      <ContactShadows position={[0, -0.72, 0]} opacity={0.3} scale={4.5} blur={2.4} far={2} />
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        enableRotate={!reduceMotion}
        autoRotate={false}
        minPolarAngle={0.65}
        maxPolarAngle={1.75}
      />
    </Canvas>
  );
}
