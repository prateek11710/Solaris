import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function createSeededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createIrregularRockGeometry(seed) {
  const geom = new THREE.DodecahedronGeometry(1, 0);
  const pos = geom.attributes.position;
  const rand = createSeededRandom(seed);
  const v = new THREE.Vector3();

  // Group identical vertex positions so shared faces stay watertight
  const offsets = new Map();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let scale = offsets.get(key);
    if (scale === undefined) {
      scale = 0.78 + rand() * 0.44;
      offsets.set(key, scale);
    }
    pos.setXYZ(i, v.x * scale, v.y * scale, v.z * scale);
  }

  geom.computeVertexNormals();
  return geom;
}

export default function InstancedBelt({
  maxCount,
  activeCount,
  innerRadius,
  outerRadius,
  verticalSpread,
  minScale,
  maxScale,
  baseSpeed,
  palette,
  roughness = 0.9,
  metalness = 0.08,
  seed = 1001,
  isFocused,
  isPaused,
  timeScale,
}) {
  const meshRef = useRef();
  const matRef = useRef();
  const dimFactorRef = useRef(1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const geometry = useMemo(() => createIrregularRockGeometry(seed), [seed]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // Flat typed array: 10 floats per body [r, angle, speed, y, sx, sy, sz, rx, ry, spin]
  const { data, colors } = useMemo(() => {
    const rand = createSeededRandom(seed + 77);
    const arr = new Float32Array(maxCount * 10);
    const colArr = new Float32Array(maxCount * 3);
    const colorChoices = palette.map((hex) => new THREE.Color(hex));

    for (let i = 0; i < maxCount; i++) {
      const idx = i * 10;
      const t = rand();
      // Slight bell concentration near center of belt
      const beltT = 0.5 * (t + rand());
      const r = innerRadius + beltT * (outerRadius - innerRadius);
      const angle = rand() * Math.PI * 2;
      // Kepler-like slower outer speeds
      const midR = (innerRadius + outerRadius) * 0.5;
      const speed = baseSpeed * Math.pow(midR / r, 1.35) * (0.9 + rand() * 0.2);
      const y = (rand() - 0.5) * 2 * verticalSpread * (0.4 + rand() * 0.6);

      const baseSize = minScale + Math.pow(rand(), 2.2) * (maxScale - minScale);
      const sx = baseSize * (0.8 + rand() * 0.55);
      const sy = baseSize * (0.65 + rand() * 0.5);
      const sz = baseSize * (0.75 + rand() * 0.55);

      const rx = rand() * Math.PI * 2;
      const ry = rand() * Math.PI * 2;
      const spin = (rand() - 0.5) * 1.4;

      arr[idx] = r;
      arr[idx + 1] = angle;
      arr[idx + 2] = speed;
      arr[idx + 3] = y;
      arr[idx + 4] = sx;
      arr[idx + 5] = sy;
      arr[idx + 6] = sz;
      arr[idx + 7] = rx;
      arr[idx + 8] = ry;
      arr[idx + 9] = spin;

      const c = colorChoices[Math.floor(rand() * colorChoices.length)];
      const shade = 0.72 + rand() * 0.45;
      colArr[i * 3] = Math.min(1, c.r * shade);
      colArr[i * 3 + 1] = Math.min(1, c.g * shade);
      colArr[i * 3 + 2] = Math.min(1, c.b * shade);
    }

    return { data: arr, colors: colArr };
  }, [
    maxCount,
    innerRadius,
    outerRadius,
    verticalSpread,
    minScale,
    maxScale,
    baseSpeed,
    palette,
    seed,
  ]);

  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // Populate initial transforms & per-instance colors once
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const c = new THREE.Color();
    for (let i = 0; i < maxCount; i++) {
      const idx = i * 10;
      const r = data[idx];
      const angle = data[idx + 1];
      dummy.position.set(Math.cos(angle) * r, data[idx + 3], Math.sin(angle) * r);
      dummy.rotation.set(data[idx + 7], data[idx + 8], 0);
      dummy.scale.set(data[idx + 4], data[idx + 5], data[idx + 6]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      c.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
      mesh.setColorAt(i, c);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [maxCount, data, colors, dummy]);

  // Update active count without rebuilding buffers
  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.count = Math.max(0, Math.min(activeCount, maxCount));
    }
  }, [activeCount, maxCount]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dtRaw = Math.min(delta, 0.05);
    const dt = isPaused ? 0 : dtRaw * timeScale;
    const count = Math.max(0, Math.min(activeCount, maxCount));

    if (dt > 0 && count > 0) {
      const arr = dataRef.current;
      for (let i = 0; i < count; i++) {
        const idx = i * 10;
        arr[idx + 1] += dt * arr[idx + 2];
        arr[idx + 8] += dt * arr[idx + 9];

        const r = arr[idx];
        const angle = arr[idx + 1];
        dummy.position.set(Math.cos(angle) * r, arr[idx + 3], Math.sin(angle) * r);
        dummy.rotation.set(arr[idx + 7], arr[idx + 8], 0);
        dummy.scale.set(arr[idx + 4], arr[idx + 5], arr[idx + 6]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    const targetDim = isFocused ? 0.22 : 1.0;
    dimFactorRef.current = THREE.MathUtils.lerp(
      dimFactorRef.current,
      targetDim,
      1 - Math.exp(-dtRaw * 4.0)
    );
    if (matRef.current) {
      matRef.current.color.setScalar(dimFactorRef.current);
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, null, maxCount]}
      frustumCulled={false}
    >
      <meshStandardMaterial
        ref={matRef}
        roughness={roughness}
        metalness={metalness}
      />
    </instancedMesh>
  );
}
