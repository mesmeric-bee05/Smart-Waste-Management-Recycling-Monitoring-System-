"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import * as THREE from "three";

function Orb({ recoveryShare, reduceMotion }: { recoveryShare: number; reduceMotion: boolean }) {
  const group = useRef<THREE.Group>(null);
  // Deterministic golden-spiral distribution keeps render output stable across re-renders.
  const particles = useMemo(() => {
    const count = 140;
    const positions = new Float32Array(count * 3);
    const goldenAngle = Math.PI * (1 + Math.sqrt(5));
    for (let index = 0; index < count; index += 1) {
      const phi = Math.acos(1 - (2 * (index + 0.5)) / count);
      const theta = goldenAngle * index;
      const radius = 1.12 + ((index % 7) / 7) * 0.42;
      positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[index * 3 + 1] = radius * Math.cos(phi);
      positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    return positions;
  }, []);
  const shellColor = recoveryShare >= 60 ? "#34d399" : recoveryShare >= 30 ? "#fbbf24" : "#fb7185";

  useFrame(({ clock, invalidate }) => {
    if (reduceMotion || !group.current) return;
    group.current.rotation.y = clock.elapsedTime * 0.16;
    group.current.rotation.x = Math.sin(clock.elapsedTime * 0.22) * 0.08;
    invalidate();
  });

  return (
    <group ref={group}>
      <mesh>
        <icosahedronGeometry args={[1, 4]} />
        <meshStandardMaterial
          color={shellColor}
          emissive={shellColor}
          emissiveIntensity={0.22}
          transparent
          opacity={0.18}
          roughness={0.15}
          metalness={0.4}
          wireframe
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.82, 48, 48]} />
        <meshStandardMaterial
          color="#0f766e"
          emissive="#0f766e"
          emissiveIntensity={0.35}
          transparent
          opacity={0.24}
          roughness={0.2}
          metalness={0.6}
        />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particles, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.035} color="#a7f3d0" transparent opacity={0.85} sizeAttenuation />
      </points>
    </group>
  );
}

export default function KpiOrbScene({
  recoveryShare,
  reduceMotion,
}: {
  recoveryShare: number;
  reduceMotion: boolean;
}) {
  return (
    <Canvas
      frameloop="demand"
      camera={{ position: [0, 0, 3.4], fov: 42 }}
      dpr={[1, 1.4]}
      gl={{ antialias: true, powerPreference: "low-power" }}
      aria-hidden="true"
    >
      <color attach="background" args={["#0d2f2b"]} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 3, 3]} intensity={2} color="#d1fae5" />
      <pointLight position={[-2, -1, 2]} intensity={1.4} color="#34d399" />
      <Float
        speed={reduceMotion ? 0 : 1.2}
        rotationIntensity={reduceMotion ? 0 : 0.25}
        floatIntensity={reduceMotion ? 0 : 0.5}
      >
        <Orb recoveryShare={recoveryShare} reduceMotion={reduceMotion} />
      </Float>
    </Canvas>
  );
}
