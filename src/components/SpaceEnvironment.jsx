import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import * as THREE from 'three';

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export default function SpaceEnvironment({ isFocused = false }) {
  const starFieldRef = useRef();
  const pointsMatRef = useRef();

  const { positions, colors } = useMemo(() => {
    const rand = seededRandom(42069);
    const count = 2600;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#dbeafe'),
      new THREE.Color('#93c5fd'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#fed7aa'),
    ];

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const inBand = i < count * 0.45;
      const radius = 165 + rand() * 220;
      const theta = rand() * Math.PI * 2;
      const phi = inBand
        ? Math.PI / 2 + (rand() - 0.5) * 0.42
        : Math.acos(2 * rand() - 1);

      let x = radius * Math.sin(phi) * Math.cos(theta);
      let y = radius * Math.cos(phi);
      let z = radius * Math.sin(phi) * Math.sin(theta);

      const tilt = 0.42;
      const ty = y * Math.cos(tilt) - z * Math.sin(tilt);
      const tz = y * Math.sin(tilt) + z * Math.cos(tilt);
      y = ty;
      z = tz;

      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;

      const baseColor = palette[Math.floor(rand() * palette.length)];
      const brightness = 0.55 + rand() * 0.45;
      col[i3] = baseColor.r * brightness;
      col[i3 + 1] = baseColor.g * brightness;
      col[i3 + 2] = baseColor.b * brightness;
    }

    return { positions: pos, colors: col };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (starFieldRef.current) {
      starFieldRef.current.rotation.y += dt * 0.0022;
    }
    if (pointsMatRef.current) {
      const targetOpacity = isFocused ? 0.36 : 0.88;
      pointsMatRef.current.opacity = THREE.MathUtils.lerp(
        pointsMatRef.current.opacity,
        targetOpacity,
        1 - Math.exp(-dt * 3.5)
      );
    }
  });

  return (
    <>
      <color attach="background" args={['#02040a']} />
      <fog attach="fog" args={['#02040a', 180, 460]} />

      <ambientLight intensity={0.16} color="#3b82f6" />
      <hemisphereLight args={['#1e3a8a', '#020617', 0.24]} />

      <Stars
        radius={190}
        depth={90}
        count={isFocused ? 2200 : 4200}
        factor={isFocused ? 2.6 : 3.6}
        saturation={0.25}
        fade
        speed={0.4}
      />

      <points ref={starFieldRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={pointsMatRef}
          size={0.85}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.88}
          depthWrite={false}
          fog={false}
        />
      </points>
    </>
  );
}
