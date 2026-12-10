import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import HolographicAnnotations from './HolographicAnnotations';

const SUN_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewDir;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SUN_FRAGMENT = `
  uniform float uTime;
  uniform float uBrightness;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec3(0.17, -0.23, 0.31);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 p = normalize(vPosition) * 3.4;
    float t = uTime * 0.16;

    float q = fbm(p + vec3(t, -t * 0.6, t * 0.4));
    float cells = fbm(p * 2.1 + vec3(q * 1.8 - t * 0.4));
    float flare = smoothstep(0.58, 0.88, cells);

    vec3 deepOrange = vec3(0.86, 0.24, 0.03);
    vec3 brightAmber = vec3(1.0, 0.62, 0.12);
    vec3 hotCore = vec3(1.0, 0.94, 0.72);

    vec3 color = mix(deepOrange, brightAmber, smoothstep(0.22, 0.72, cells));
    color = mix(color, hotCore, flare * 0.85);

    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float limb = pow(ndotv, 0.42);
    float rim = pow(1.0 - ndotv, 3.0);
    color *= (0.72 + 0.48 * limb);
    color += vec3(1.0, 0.48, 0.1) * rim * 0.55;

    gl_FragColor = vec4(color * 1.25 * uBrightness, 1.0);
  }
`;

const CORONA_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORONA_FRAGMENT = `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPower;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float viewDot = clamp(dot(-normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float glow = pow(viewDot, uPower) * uIntensity;
    gl_FragColor = vec4(uColor, glow);
  }
`;

export default function Sun({
  sunData,
  isSelected,
  isFocused,
  showLabels,
  isPaused,
  timeScale,
  onSelect,
  planetPositionsRef,
}) {
  const meshRef = useRef();
  const sunMaterialRef = useRef();
  const innerCoronaMatRef = useRef();
  const outerCoronaMatRef = useRef();
  const [hovered, setHovered] = useState(false);

  const sunUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBrightness: { value: 1.0 },
    }),
    []
  );

  const innerCoronaUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#ff8c1a') },
      uIntensity: { value: 0.72 },
      uPower: { value: 2.6 },
    }),
    []
  );

  const outerCoronaUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#f59e0b') },
      uIntensity: { value: 0.34 },
      uPower: { value: 4.5 },
    }),
    []
  );

  useFrame((_, delta) => {
    const dtRaw = Math.min(delta, 0.05);
    if (planetPositionsRef?.current && !planetPositionsRef.current.has('sun')) {
      planetPositionsRef.current.set('sun', new THREE.Vector3(0, 0, 0));
    }

    const shouldDim = isFocused && !isSelected && !hovered;
    const targetBrightness = shouldDim ? 0.45 : 1.0;
    const lerpAlpha = 1 - Math.exp(-dtRaw * 3.8);

    if (sunMaterialRef.current) {
      sunMaterialRef.current.uniforms.uBrightness.value = THREE.MathUtils.lerp(
        sunMaterialRef.current.uniforms.uBrightness.value,
        targetBrightness,
        lerpAlpha
      );
    }
    if (innerCoronaMatRef.current) {
      innerCoronaMatRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        innerCoronaMatRef.current.uniforms.uIntensity.value,
        shouldDim ? 0.28 : 0.72,
        lerpAlpha
      );
    }
    if (outerCoronaMatRef.current) {
      outerCoronaMatRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        outerCoronaMatRef.current.uniforms.uIntensity.value,
        shouldDim ? 0.12 : 0.34,
        lerpAlpha
      );
    }

    if (!isPaused) {
      const dt = dtRaw * timeScale;
      if (sunMaterialRef.current) {
        sunMaterialRef.current.uniforms.uTime.value += dt;
      }
      if (meshRef.current) {
        meshRef.current.rotation.y += dt * sunData.rotationSpeed;
      }
    }
  });

  const handlePointerOver = (e) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = () => {
    setHovered(false);
    document.body.style.cursor = 'auto';
  };

  return (
    <group position={[0, 0, 0]}>
      <pointLight
        intensity={4.5}
        distance={340}
        decay={0.18}
        color="#fff6e0"
      />

      <mesh
        ref={meshRef}
        userData={{ bodyId: sunData.id }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(sunData.id);
        }}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[sunData.radius, 64, 64]} />
        <shaderMaterial
          ref={sunMaterialRef}
          vertexShader={SUN_VERTEX}
          fragmentShader={SUN_FRAGMENT}
          uniforms={sunUniforms}
        />
      </mesh>

      <mesh scale={1.18}>
        <sphereGeometry args={[sunData.radius, 48, 48]} />
        <shaderMaterial
          ref={innerCoronaMatRef}
          vertexShader={CORONA_VERTEX}
          fragmentShader={CORONA_FRAGMENT}
          uniforms={innerCoronaUniforms}
          transparent
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      <mesh scale={1.48}>
        <sphereGeometry args={[sunData.radius, 48, 48]} />
        <shaderMaterial
          ref={outerCoronaMatRef}
          vertexShader={CORONA_VERTEX}
          fragmentShader={CORONA_FRAGMENT}
          uniforms={outerCoronaUniforms}
          transparent
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      {isSelected && <HolographicAnnotations body={sunData} />}

      {!isSelected && ((showLabels && !isFocused) || hovered) && (
        <Html
          position={[0, sunData.radius + 1.15, 0]}
          center
          distanceFactor={26}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className={`planet-tag ${hovered ? 'is-hovered' : ''}`}
            style={{ '--tag-accent': sunData.accentColor }}
          >
            <span className="planet-tag-dot" />
            <span>SOL</span>
          </div>
        </Html>
      )}
    </group>
  );
}
