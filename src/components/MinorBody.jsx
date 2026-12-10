import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getMinorBodyTexture } from '../utils/planetTextures';
import HolographicAnnotations from './HolographicAnnotations';

export default function MinorBody({
  body,
  selectedId,
  hoveredId,
  isFocused,
  isPaused,
  timeScale,
  onSelect,
  onHoverChange,
  planetPositionsRef,
}) {
  const groupRef = useRef();
  const meshRef = useRef();
  const matRef = useRef();
  const angleRef = useRef(body.initialAngle);
  const dimFactorRef = useRef(1);
  const worldPosVec = useMemo(() => new THREE.Vector3(), []);
  const [localHover, setLocalHover] = useState(false);

  const isSelected = selectedId === body.id;
  const isHovered = hoveredId === body.id || localHover;

  const texture = useMemo(
    () => getMinorBodyTexture(body.texturePreset),
    [body.texturePreset]
  );

  const incRad = THREE.MathUtils.degToRad(body.orbitInclination || 0);

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;

    angleRef.current += dt * body.orbitSpeed;
    const th = angleRef.current;

    if (groupRef.current) {
      groupRef.current.position.set(
        Math.cos(th) * body.orbitRadius,
        0,
        Math.sin(th) * body.orbitRadius
      );

      if (planetPositionsRef?.current) {
        groupRef.current.getWorldPosition(worldPosVec);
        const existing = planetPositionsRef.current.get(body.id);
        if (existing) {
          existing.copy(worldPosVec);
        } else {
          planetPositionsRef.current.set(body.id, worldPosVec.clone());
        }
      }
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += dt * body.rotationSpeed;
    }

    const shouldDim = isFocused && !isSelected && !isHovered;
    const targetDim = shouldDim ? 0.24 : 1.0;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );

    if (matRef.current) {
      matRef.current.color.setScalar(dimFactorRef.current);
    }
  });

  const handleOver = (ev) => {
    ev.stopPropagation();
    setLocalHover(true);
    onHoverChange?.(body.id);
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
          Math.cos(body.initialAngle) * body.orbitRadius,
          0,
          Math.sin(body.initialAngle) * body.orbitRadius,
        ]}
      >
        <mesh
          ref={meshRef}
          userData={{ bodyId: body.id }}
          scale={body.scale || [1, 1, 1]}
          onClick={(ev) => {
            ev.stopPropagation();
            onSelect(body.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <dodecahedronGeometry args={[body.radius, 2]} />
          <meshStandardMaterial
            ref={matRef}
            map={texture}
            roughness={0.92}
            metalness={0.08}
          />
        </mesh>

        {/* Enlarged invisible hit volume so small asteroids stay easy to click */}
        <mesh
        userData={{ bodyId: body.id }}
          onClick={(ev) => {
            ev.stopPropagation();
            onSelect(body.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <sphereGeometry args={[Math.max(body.radius * 1.7, 0.7), 16, 12]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {isHovered && !isSelected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[body.radius * 1.6, body.radius * 1.78, 40]} />
            <meshBasicMaterial
              color={body.accentColor}
              transparent
              opacity={0.58}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {isSelected && <HolographicAnnotations body={body} />}

        {/* Only reveal asteroid label on hover to avoid belt clutter */}
        {!isSelected && isHovered && (
          <Html
            position={[0, body.radius + 0.35, 0]}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              className="planet-tag is-hovered"
              style={{ '--tag-accent': body.accentColor }}
            >
              <span className="planet-tag-dot" />
              <span>{body.name.toUpperCase()}</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
