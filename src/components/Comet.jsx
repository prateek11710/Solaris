import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getMinorBodyTexture } from '../utils/planetTextures';
import HolographicAnnotations from './HolographicAnnotations';

const TAIL_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TAIL_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    // Cone UV.y = 1 near comet head (tip), 0 at outer tail end
    float along = smoothstep(0.0, 0.92, vUv.y);
    float fadeTip = smoothstep(1.0, 0.85, vUv.y);
    float alpha = pow(along, 1.8) * fadeTip * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export default function Comet({
  comet,
  selectedId,
  hoveredId,
  isFocused,
  showLabels,
  isPaused,
  timeScale,
  onSelect,
  onHoverChange,
  planetPositionsRef,
}) {
  const groupRef = useRef();
  const nucleusRef = useRef();
  const tailGroupRef = useRef();
  const tailMatRef = useRef();
  const dustMatRef = useRef();
  const comaMatRef = useRef();
  const angleRef = useRef(comet.initialAngle);
  const dimFactorRef = useRef(1);

  const worldPosVec = useMemo(() => new THREE.Vector3(), []);
  const antiSolarVec = useMemo(() => new THREE.Vector3(), []);
  const upAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tailQuat = useMemo(() => new THREE.Quaternion(), []);
  const [localHover, setLocalHover] = useState(false);

  const isSelected = selectedId === comet.id;
  const isHovered = hoveredId === comet.id || localHover;

  const texture = useMemo(() => getMinorBodyTexture('dark-asteroid'), []);

  const tailUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(comet.tailColor || '#60a5fa') },
      uOpacity: { value: 0.45 },
    }),
    [comet.tailColor]
  );

  const dustUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#e2e8f0') },
      uOpacity: { value: 0.22 },
    }),
    []
  );

  const a = comet.semiMajorAxis;
  const e = comet.eccentricity;
  const b = a * Math.sqrt(1 - e * e);
  const c = a * e;
  const incRad = THREE.MathUtils.degToRad(comet.orbitInclination || 0);

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;

    // Kepler-inspired speed boost when sweeping close to perihelion
    const curX = Math.cos(angleRef.current) * a - c;
    const curZ = Math.sin(angleRef.current) * b;
    const approxDist = Math.max(4, Math.sqrt(curX * curX + curZ * curZ));
    const keplerBoost = Math.min(2.6, Math.max(0.55, a / approxDist));

    angleRef.current += dt * comet.orbitSpeed * keplerBoost;
    const th = angleRef.current;

    if (groupRef.current) {
      groupRef.current.position.set(Math.cos(th) * a - c, 0, Math.sin(th) * b);
      groupRef.current.getWorldPosition(worldPosVec);

      if (planetPositionsRef?.current) {
        const existing = planetPositionsRef.current.get(comet.id);
        if (existing) {
          existing.copy(worldPosVec);
        } else {
          planetPositionsRef.current.set(comet.id, worldPosVec.clone());
        }
      }

      // Orient tail directly away from the Sun (0,0,0)
      if (tailGroupRef.current && worldPosVec.lengthSq() > 0.001) {
        antiSolarVec.copy(worldPosVec).normalize().negate();
        tailQuat.setFromUnitVectors(upAxis, antiSolarVec);
        tailGroupRef.current.quaternion.copy(tailQuat);

        const solarProx = Math.min(1.85, Math.max(0.45, 22 / worldPosVec.length()));
        tailGroupRef.current.scale.set(1, solarProx, 1);
      }
    }

    if (nucleusRef.current) {
      nucleusRef.current.rotation.y += dt * 0.6;
      nucleusRef.current.rotation.x += dt * 0.25;
    }

    const shouldDim = isFocused && !isSelected && !isHovered;
    const targetDim = shouldDim ? 0.22 : 1.0;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );
    const d = dimFactorRef.current;

    if (tailMatRef.current) {
      tailMatRef.current.uniforms.uOpacity.value = 0.45 * d;
    }
    if (dustMatRef.current) {
      dustMatRef.current.uniforms.uOpacity.value = 0.22 * d;
    }
    if (comaMatRef.current) {
      comaMatRef.current.opacity = 0.55 * d;
    }
  });

  const handleOver = (ev) => {
    ev.stopPropagation();
    setLocalHover(true);
    onHoverChange?.(comet.id);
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
          Math.cos(comet.initialAngle) * a - c,
          0,
          Math.sin(comet.initialAngle) * b,
        ]}
      >
        {/* Solid rocky/icy comet nucleus */}
        <mesh
          ref={nucleusRef}
          userData={{ bodyId: comet.id }}
          scale={[1.35, 0.9, 0.85]}
          onClick={(ev) => {
            ev.stopPropagation();
            onSelect(comet.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <dodecahedronGeometry args={[comet.radius, 1]} />
          <meshStandardMaterial
            map={texture}
            emissive="#38bdf8"
            emissiveIntensity={0.28}
            roughness={0.85}
          />
        </mesh>

        {/* Glowing gaseous coma */}
        <mesh scale={2.4}>
          <sphereGeometry args={[comet.radius, 24, 18]} />
          <meshBasicMaterial
            ref={comaMatRef}
            color={comet.accentColor}
            transparent
            opacity={0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Anti-solar ion & dust tail (oriented away from Sun in world space) */}
        <group rotation={[-incRad, 0, 0]}>
          <group ref={tailGroupRef}>
            {/* Narrow blue ion tail */}
            <mesh position={[0, -3.2, 0]}>
              <coneGeometry args={[comet.radius * 3.1, 6.4, 24, 1, true]} />
              <shaderMaterial
                ref={tailMatRef}
                vertexShader={TAIL_VERTEX}
                fragmentShader={TAIL_FRAGMENT}
                uniforms={tailUniforms}
                transparent
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>

            {/* Broader pale dust tail */}
            <mesh position={[0.18, -2.4, 0]} rotation={[0, 0, -0.08]}>
              <coneGeometry args={[comet.radius * 4.4, 4.8, 24, 1, true]} />
              <shaderMaterial
                ref={dustMatRef}
                vertexShader={TAIL_VERTEX}
                fragmentShader={TAIL_FRAGMENT}
                uniforms={dustUniforms}
                transparent
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        </group>

        {/* Enlarged invisible hit volume so the tiny comet nucleus stays easy to click */}
        <mesh
        userData={{ bodyId: comet.id }}
          onClick={(ev) => {
            ev.stopPropagation();
            onSelect(comet.id);
          }}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        >
          <sphereGeometry args={[Math.max(comet.radius * 1.7, 0.7), 16, 12]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {isSelected && <HolographicAnnotations body={comet} />}

        {!isSelected &&
          ((showLabels && !isFocused && comet.id === 'halley') || isHovered) && (
            <Html
              position={[0, comet.radius * 3.0, 0]}
              center
              distanceFactor={28}
              style={{ pointerEvents: 'none' }}
            >
              <div
                className={`planet-tag ${isHovered ? 'is-hovered' : ''}`}
                style={{ '--tag-accent': comet.accentColor }}
              >
                <span className="planet-tag-dot" />
                <span>{comet.name.toUpperCase()}</span>
              </div>
            </Html>
          )}
      </group>
    </group>
  );
}
