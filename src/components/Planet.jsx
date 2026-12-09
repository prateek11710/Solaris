import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getPlanetTexture, getRingTexture } from '../utils/planetTextures';
import HolographicAnnotations from './HolographicAnnotations';
import NaturalSatellite from './NaturalSatellite';

const ATMOSPHERE_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ATMOSPHERE_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float intensity = pow(0.68 - dot(normalize(vNormal), normalize(vViewDir)), 2.8);
    intensity = clamp(intensity, 0.0, 1.0);
    gl_FragColor = vec4(uColor, intensity * uOpacity);
  }
`;

function createRadialRingGeometry(innerRadius, outerRadius, segments = 128) {
  const geom = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const v3 = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const r = v3.length();
    const u = (r - innerRadius) / (outerRadius - innerRadius);
    const angle = (Math.atan2(v3.y, v3.x) + Math.PI) / (Math.PI * 2);
    uv.setXY(i, u, angle);
  }

  uv.needsUpdate = true;
  return geom;
}

export default function Planet({
  planet,
  moons = [],
  selectedId,
  hoveredId,
  isSelected,
  isHovered,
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
  const planetGroupRef = useRef();
  const surfaceRef = useRef();
  const surfaceMatRef = useRef();
  const cloudsRef = useRef();
  const cloudsMatRef = useRef();
  const atmosphereMatRef = useRef();
  const ringMatRef = useRef();

  const orbitAngleRef = useRef(planet.initialAngle);
  const dimFactorRef = useRef(1);
  const worldPosVec = useMemo(() => new THREE.Vector3(), []);
  const [localHover, setLocalHover] = useState(false);

  const surfaceTexture = useMemo(() => getPlanetTexture(planet.id), [planet.id]);
  const cloudTexture = useMemo(
    () => (planet.hasClouds ? getPlanetTexture('earth-clouds') : null),
    [planet.hasClouds]
  );
  const ringTexture = useMemo(
    () => (planet.hasRings ? getRingTexture(planet.ringConfig.type) : null),
    [planet.hasRings, planet.ringConfig]
  );

  const ringGeometry = useMemo(() => {
    if (!planet.hasRings) return null;
    return createRadialRingGeometry(
      planet.ringConfig.innerRadius,
      planet.ringConfig.outerRadius,
      128
    );
  }, [planet.hasRings, planet.ringConfig]);

  useEffect(() => {
    return () => {
      if (ringGeometry) ringGeometry.dispose();
    };
  }, [ringGeometry]);

  const atmosphereUniforms = useMemo(() => {
    if (!planet.atmosphereColor) return null;
    return {
      uColor: { value: new THREE.Color(planet.atmosphereColor) },
      uOpacity: { value: planet.atmosphereOpacity ?? 0.25 },
    };
  }, [planet.atmosphereColor, planet.atmosphereOpacity]);

  const incRad = THREE.MathUtils.degToRad(planet.orbitInclination || 0);
  const tiltRad = THREE.MathUtils.degToRad(planet.axialTilt || 0);

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;

    orbitAngleRef.current += dt * planet.orbitSpeed;
    const angle = orbitAngleRef.current;

    if (planetGroupRef.current) {
      planetGroupRef.current.position.set(
        Math.cos(angle) * planet.orbitRadius,
        0,
        Math.sin(angle) * planet.orbitRadius
      );

      if (planetPositionsRef?.current) {
        planetGroupRef.current.getWorldPosition(worldPosVec);
        const existing = planetPositionsRef.current.get(planet.id);
        if (existing) {
          existing.copy(worldPosVec);
        } else {
          planetPositionsRef.current.set(planet.id, worldPosVec.clone());
        }
      }
    }

    if (surfaceRef.current) {
      surfaceRef.current.rotation.y += dt * planet.rotationSpeed;
    }

    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += dt * (planet.rotationSpeed * 1.28);
    }

    // Gradual dimming when another body (unless one of this planet's moons) is focused
    const isChildMoonSelected = moons.some((m) => m.id === selectedId);
    const shouldDim =
      isFocused && !isSelected && !isChildMoonSelected && !isHovered && !localHover;
    const targetDim = shouldDim ? 0.24 : 1.0;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );
    const d = dimFactorRef.current;

    if (surfaceMatRef.current) {
      surfaceMatRef.current.color.setRGB(d, d * (0.95 + 0.05 * d), d);
    }
    if (cloudsMatRef.current) {
      cloudsMatRef.current.opacity = 0.86 * d;
    }
    if (atmosphereMatRef.current) {
      atmosphereMatRef.current.uniforms.uOpacity.value =
        (planet.atmosphereOpacity ?? 0.25) * d;
    }
    if (ringMatRef.current) {
      ringMatRef.current.opacity = d;
    }
  });

  const handlePointerOver = (e) => {
    e.stopPropagation();
    setLocalHover(true);
    onHoverChange?.(planet.id);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = () => {
    setLocalHover(false);
    onHoverChange?.(null);
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e) => {
    e.stopPropagation();
    onSelect(planet.id);
  };

  const hovered = isHovered || localHover;
  const equatorialMoons = planet.id === 'saturn' || planet.id === 'uranus';

  const moonNodes =
    showMoons &&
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
    ));

  return (
    <group rotation={[incRad, 0, 0]}>
      <group
        ref={planetGroupRef}
        position={[
          Math.cos(planet.initialAngle) * planet.orbitRadius,
          0,
          Math.sin(planet.initialAngle) * planet.orbitRadius,
        ]}
      >
        <group rotation={[0, 0, tiltRad]}>
          <mesh
            ref={surfaceRef}
            onClick={handleClick}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
          >
            <sphereGeometry args={[planet.radius, 64, 48]} />
            <meshStandardMaterial
              ref={surfaceMatRef}
              map={surfaceTexture}
              roughness={planet.roughness ?? 0.7}
              metalness={planet.metalness ?? 0.05}
            />
          </mesh>

          {planet.hasClouds && cloudTexture && (
            <mesh ref={cloudsRef} scale={1.018}>
              <sphereGeometry args={[planet.radius, 48, 36]} />
              <meshStandardMaterial
                ref={cloudsMatRef}
                map={cloudTexture}
                transparent
                opacity={0.86}
                depthWrite={false}
                roughness={0.9}
              />
            </mesh>
          )}

          {atmosphereUniforms && (
            <mesh scale={1.065}>
              <sphereGeometry args={[planet.radius, 48, 36]} />
              <shaderMaterial
                ref={atmosphereMatRef}
                vertexShader={ATMOSPHERE_VERTEX}
                fragmentShader={ATMOSPHERE_FRAGMENT}
                uniforms={atmosphereUniforms}
                transparent
                blending={THREE.AdditiveBlending}
                side={THREE.BackSide}
                depthWrite={false}
              />
            </mesh>
          )}

          {planet.hasRings && ringGeometry && ringTexture && (
            <mesh
              geometry={ringGeometry}
              rotation={[-Math.PI / 2, 0, 0]}
              onClick={handleClick}
              onPointerOver={handlePointerOver}
              onPointerOut={handlePointerOut}
            >
              <meshStandardMaterial
                ref={ringMatRef}
                map={ringTexture}
                transparent
                side={THREE.DoubleSide}
                depthWrite={false}
                roughness={0.85}
                metalness={0.05}
              />
            </mesh>
          )}

          {equatorialMoons && moonNodes}
        </group>

        {!equatorialMoons && moonNodes}

        {/* Subtle hover reticle when pointing at another planet */}
        {hovered && !isSelected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[planet.radius * 1.48, planet.radius * 1.56, 64]} />
            <meshBasicMaterial
              color={planet.accentColor}
              transparent
              opacity={0.55}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Holographic 3D telemetry annotations around the focused planet */}
        {isSelected && <HolographicAnnotations body={planet} />}

        {/* Floating label only in overview or on hover (replaced by holographic focus when selected) */}
        {!isSelected && ((showLabels && !isFocused) || hovered) && (
          <Html
            position={[0, planet.radius + (planet.hasRings ? 0.95 : 0.65), 0]}
            center
            distanceFactor={24}
            style={{ pointerEvents: 'none' }}
          >
            <div
              className={`planet-tag ${hovered ? 'is-hovered' : ''}`}
              style={{ '--tag-accent': planet.accentColor }}
            >
              <span className="planet-tag-dot" />
              <span>{planet.name.toUpperCase()}</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
}
