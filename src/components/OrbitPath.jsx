import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';

export default function OrbitPath({
  orbitRadius,
  orbitInclination = 0,
  eccentricity = 0,
  accentColor,
  defaultColor = '#25456d',
  baseOpacity = 0.32,
  isSelected,
  isHovered,
  isFocused,
}) {
  const lineRef = useRef();

  const points = useMemo(() => {
    const segments = 192;
    const pts = [];
    const a = orbitRadius;
    const e = Math.max(0, Math.min(0.95, eccentricity));
    const b = a * Math.sqrt(1 - e * e);
    const c = a * e;

    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      pts.push([Math.cos(angle) * a - c, 0, Math.sin(angle) * b]);
    }
    return pts;
  }, [orbitRadius, eccentricity]);

  const incRad = THREE.MathUtils.degToRad(orbitInclination);
  const active = isSelected || isHovered;

  useFrame((_, delta) => {
    if (!lineRef.current?.material) return;
    const dt = Math.min(delta, 0.05);
    const targetOpacity = isSelected
      ? 0.45
      : isHovered
        ? 0.65
        : isFocused
          ? 0.05
          : baseOpacity;
    lineRef.current.material.opacity = THREE.MathUtils.lerp(
      lineRef.current.material.opacity,
      targetOpacity,
      1 - Math.exp(-dt * 4.2)
    );
  });

  return (
    <group rotation={[incRad, 0, 0]}>
      <Line
        ref={lineRef}
        points={points}
        color={active ? accentColor : defaultColor}
        lineWidth={isSelected ? 1.35 : isHovered ? 1.4 : 0.85}
        transparent
        opacity={baseOpacity}
      />
    </group>
  );
}
