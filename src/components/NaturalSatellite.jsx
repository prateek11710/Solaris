import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { getMinorBodyTexture } from '../utils/planetTextures';
import HolographicAnnotations from './HolographicAnnotations';

export default function NaturalSatellite({
  moon,
  selectedId,
  hoveredId,
  isFocused,
  showOrbits,
  isPaused,
  timeScale,
  onSelect,
  onHoverChange,
  planetPositionsRef,
}) {
  const groupRef = useRef();
  const meshRef = useRef();
  const matRef = useRef();
  const orbitLineRef = useRef();
  const angleRef = useRef(moon.initialAngle);
  const dimFactorRef = useRef(1);
  const worldPosVec = useMemo(() => new THREE.Vector3(), []);
  const [localHover, setLocalHover] = useState(false);

  const isSelected = selectedId === moon.id;
  const isParentSelected = selectedId === moon.parentId;
  const isHovered = hoveredId === moon.id || localHover;

  const texture = useMemo(
    () => getMinorBodyTexture(moon.texturePreset),
    [moon.texturePreset]
  );

  const a = moon.orbitRadius;
  const e = moon.eccentricity || 0;
  const b = a * Math.sqrt(1 - e * e);
  const c = a * e;

  const orbitPoints = useMemo(() => {
    const pts = [];
    const segs = 96;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(th) * a - c, 0, Math.sin(th) * b]);
    }
    return pts;
  }, [a, b, c]);

  const incRad = THREE.MathUtils.degToRad(moon.orbitInclination || 0);

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;

    angleRef.current += dt * moon.orbitSpeed;
    const th = angleRef.current;

    if (groupRef.current) {
      groupRef.current.position.set(Math.cos(th) * a - c, 0, Math.sin(th) * b);

      if (planetPositionsRef?.current) {
        groupRef.current.getWorldPosition(worldPosVec);
        const existing = planetPositionsRef.current.get(moon.id);
        if (existing) {
          existing.copy(worldPosVec);
        } else {
          planetPositionsRef.current.set(moon.id, worldPosVec.clone());
        }
      }
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += dt * moon.rotationSpeed;
    }

    // Keep moons brightly visible when they or their parent planet are selected
    const keepBright = !isFocused || isSelected || isParentSelected || isHovered;
    const targetDim = keepBright ? 1.0 : 0.24;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );

    if (matRef.current) {
      matRef.current.color.setScalar(dimFactorRef.current);
    }

    if (orbitLineRef.current?.material) {
      const targetLineOpacity = isSelected
        ? 0.5
        : isHovered
          ? 0.55
          : isParentSelected
            ? 0.24
            : isFocused
              ? 0.02
              : 0.14;
      orbitLineRef.current.material.opacity = THREE.MathUtils.lerp(
        orbitLineRef.current.material.opacity,
        targetLineOpacity,
        1 - Math.exp(-dtRaw * 4.2)
      );
    }
  });

  const handleOver = (ev) => {
    ev.stopPropagation();
    setLocalHover(true);
    onHoverChange?.(moon.id);
    document.body.style.cursor = 'pointer';
  };

  const handleOut = () => {
    setLocalHover(false);
    onHoverChange?.(null);
    document.body.style.cursor = 'auto';
  };

  return (
    <group rotation={[incRad, 0, 0]}>
      {showOrbits && (
        <Line
          ref={orbitLineRef}
          points={orbitPoints}
          color={isSelected || isHovered ? moon.accentColor : '#335278'}
          lineWidth={isSelected ? 1.15 : 0.7}
          transparent
          opacity={0.14}
        />
      )}

      <group
        ref={groupRef}
        position={[
          Math.cos(moon.initialAngle) * a - c,
          0,
          Math.sin(moon.initialAngle) * b,
        ]}
      >
       <mesh
  ref={meshRef}
  userData={{ bodyId: moon.id }}
  scale={moon.scale || [1, 1, 1]}
  onClick={(ev) => {
            ev.stopPropagation();
            onSelect(moon.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <sphereGeometry args={[moon.radius, 32, 24]} />
          <meshStandardMaterial
            ref={matRef}
            map={texture}
            roughness={0.88}
            metalness={0.04}
          />
        </mesh>

        {isHovered && !isSelected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[moon.radius * 1.5, moon.radius * 1.65, 40]} />
            <meshBasicMaterial
              color={moon.accentColor}
              transparent
              opacity={0.6}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {isSelected && <HolographicAnnotations body={moon} />}

        {/* Show moon label on hover or when exploring its parent planet */}
        {!isSelected && (isHovered || isParentSelected) && (
          <Html
            position={[0, moon.radius + 0.14, 0]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              className={`planet-tag moon-tag ${isHovered ? 'is-hovered' : ''}`}
              style={{ '--tag-accent': moon.accentColor }}
            >
              <span className="planet-tag-dot" />
              <span>{moon.name.toUpperCase()}</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
