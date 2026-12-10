import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getMinorBodyTexture } from '../utils/planetTextures';
import HolographicAnnotations from './HolographicAnnotations';
import NaturalSatellite from './NaturalSatellite';

export default function DwarfPlanet({
  dwarf,
  moons = [],
  selectedId,
  hoveredId,
  isFocused,
  showOrbits,
  showLabels,
  showMoons,
  isPaused,
  timeScale,
  onSelect,
  onHoverChange,
  planetPositionsRef,
}) {
  const groupRef = useRef();
  const meshRef = useRef();
  const matRef = useRef();
  const ringMatRef = useRef();
  const angleRef = useRef(dwarf.initialAngle);
  const dimFactorRef = useRef(1);
  const worldPosVec = useMemo(() => new THREE.Vector3(), []);
  const [localHover, setLocalHover] = useState(false);

  const isSelected = selectedId === dwarf.id;
  const isHovered = hoveredId === dwarf.id || localHover;

  const texture = useMemo(
    () => getMinorBodyTexture(dwarf.texturePreset),
    [dwarf.texturePreset]
  );

  const a = dwarf.orbitRadius;
  const e = dwarf.eccentricity || 0;
  const b = a * Math.sqrt(1 - e * e);
  const c = a * e;
  const incRad = THREE.MathUtils.degToRad(dwarf.orbitInclination || 0);
  const tiltRad = THREE.MathUtils.degToRad(dwarf.axialTilt || 0);

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;

    angleRef.current += dt * dwarf.orbitSpeed;
    const th = angleRef.current;

    if (groupRef.current) {
      groupRef.current.position.set(Math.cos(th) * a - c, 0, Math.sin(th) * b);

      if (planetPositionsRef?.current) {
        groupRef.current.getWorldPosition(worldPosVec);
        const existing = planetPositionsRef.current.get(dwarf.id);
        if (existing) {
          existing.copy(worldPosVec);
        } else {
          planetPositionsRef.current.set(dwarf.id, worldPosVec.clone());
        }
      }
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += dt * dwarf.rotationSpeed;
    }

    const isChildMoonSelected = moons.some((m) => m.id === selectedId);
    const shouldDim =
      isFocused && !isSelected && !isChildMoonSelected && !isHovered;
    const targetDim = shouldDim ? 0.24 : 1.0;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );

    if (matRef.current) {
      matRef.current.color.setScalar(dimFactorRef.current);
    }
    if (ringMatRef.current) {
      ringMatRef.current.opacity = 0.42 * dimFactorRef.current;
    }
  });

  const handleOver = (ev) => {
    ev.stopPropagation();
    setLocalHover(true);
    onHoverChange?.(dwarf.id);
    document.body.style.cursor = 'pointer';
  };

  const handleOut = () => {
    setLocalHover(false);
    onHoverChange?.(null);
    document.body.style.cursor = 'auto';
  };

  return (
    <group rotation={[incRad, 0, 0]}>
      <group
        ref={groupRef}
        position={[
          Math.cos(dwarf.initialAngle) * a - c,
          0,
          Math.sin(dwarf.initialAngle) * b,
        ]}
      >
        <group rotation={[0, 0, tiltRad]}>
          <mesh
            ref={meshRef}
            userData={{ bodyId: dwarf.id }}
            scale={dwarf.scale || [1, 1, 1]}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelect(dwarf.id);
            }}
            onPointerOver={handleOver}
            onPointerOut={handleOut}
          >
            <sphereGeometry args={[dwarf.radius, 48, 36]} />
            <meshStandardMaterial
              ref={matRef}
              map={texture}
              roughness={0.78}
              metalness={0.04}
            />
          </mesh>

          {dwarf.hasRing && (
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry
                args={[dwarf.radius * 1.9, dwarf.radius * 2.18, 64]}
              />
              <meshBasicMaterial
                ref={ringMatRef}
                color="#cbd5e1"
                transparent
                opacity={0.42}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>

        {/* Enlarged invisible hit volume so tiny dwarf planets stay easy to click */}
        <mesh
        userData={{ bodyId: dwarf.id }}
          onClick={(ev) => {
            ev.stopPropagation();
            onSelect(dwarf.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <sphereGeometry args={[Math.max(dwarf.radius * 1.7, 0.7), 16, 12]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {showMoons &&
          moons.map((moon) => (
            <NaturalSatellite
              key={moon.id}
              moon={moon}
              selectedId={selectedId}
              hoveredId={hoveredId}
              isFocused={isFocused}
              showOrbits={showOrbits}
              isPaused={isPaused}
              timeScale={timeScale}
              onSelect={onSelect}
              onHoverChange={onHoverChange}
              planetPositionsRef={planetPositionsRef}
            />
          ))}

        {isHovered && !isSelected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[dwarf.radius * 1.55, dwarf.radius * 1.7, 48]}
            />
            <meshBasicMaterial
              color={dwarf.accentColor}
              transparent
              opacity={0.55}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {isSelected && <HolographicAnnotations body={dwarf} />}

        {!isSelected && ((showLabels && !isFocused) || isHovered) && (
          <Html
            position={[0, dwarf.radius + 0.45, 0]}
            center
            distanceFactor={26}
            style={{ pointerEvents: 'none' }}
          >
            <div
              className={`planet-tag ${isHovered ? 'is-hovered' : ''}`}
              style={{ '--tag-accent': dwarf.accentColor }}
            >
              <span className="planet-tag-dot" />
              <span>{dwarf.name.toUpperCase()}</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
