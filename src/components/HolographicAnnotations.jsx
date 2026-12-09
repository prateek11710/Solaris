import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

function getAnnotationsForBody(body) {
  const t = body.telemetry;
  const isSun = body.id === 'sun';
  const isMoon = body.category === 'moons';
  const isComet = body.category === 'comets';
  const isAsteroid = body.category === 'asteroids';

  const fourthLeftLabel = isSun
    ? 'PLANETARY SYSTEM'
    : isMoon
      ? 'PARENT BODY'
      : isComet
        ? 'ORBITAL ECCENTRICITY'
        : isAsteroid
          ? 'ORBITAL REGION'
          : 'KNOWN MOONS';

  const fourthLeftValue = isMoon
    ? t.parentBody
    : isAsteroid
      ? 'Main Asteroid Belt'
      : t.moonsCount;

  return [
    // Left arc (4)
    {
      key: 'distance',
      side: 'left',
      label: isSun
        ? 'SYSTEM POSITION'
        : isMoon
          ? 'DISTANCE FROM PARENT'
          : 'DISTANCE FROM SUN',
      value: isMoon ? t.distanceFromParent : t.distanceFromSun,
      nx: -1,
      ny: 0.92,
    },
    {
      key: 'orbital',
      side: 'left',
      label: isSun ? 'GALACTIC ORBIT' : 'ORBITAL PERIOD',
      value: t.orbitalPeriod,
      nx: -1.14,
      ny: 0.31,
    },
    {
      key: 'rotation',
      side: 'left',
      label: 'ROTATION PERIOD',
      value: t.rotationPeriod,
      nx: -1.14,
      ny: -0.31,
    },
    {
      key: 'moons',
      side: 'left',
      label: fourthLeftLabel,
      value: fourthLeftValue,
      nx: -1,
      ny: -0.92,
    },
    // Right arc (4)
    {
      key: 'diameter',
      side: 'right',
      label: 'DIAMETER',
      value: t.diameter,
      nx: 1,
      ny: 0.92,
    },
    {
      key: 'mass',
      side: 'right',
      label: 'MASS',
      value: t.mass,
      nx: 1.14,
      ny: 0.31,
    },
    {
      key: 'gravity',
      side: 'right',
      label: 'SURFACE GRAVITY',
      value: t.surfaceGravity,
      nx: 1.14,
      ny: -0.31,
    },
    {
      key: 'temperature',
      side: 'right',
      label: isSun ? 'PHOTOSPHERE TEMP' : 'AVG TEMPERATURE',
      value: t.meanTemp,
      nx: 1,
      ny: -0.92,
    },
  ];
}

function buildLeaderGeometry(body, item) {
  const isRinged = Boolean(body.hasRings && body.ringConfig);
  const maxScale = body.scale ? Math.max(...body.scale) : 1;
  const effectiveRadius = body.hasRing
    ? body.radius * 2.18
    : body.radius * maxScale;

  const spreadBase = isRinged
    ? body.ringConfig.outerRadius * 1.24
    : effectiveRadius * 1.68;
  const verticalBase = isRinged
    ? body.ringConfig.outerRadius * 0.74
    : effectiveRadius * 0.94;
  const startRadius = isRinged
    ? body.ringConfig.outerRadius * 0.98
    : effectiveRadius * 1.14;

  const endX = item.nx * spreadBase;
  const endY = item.ny * verticalBase;
  const elbowX = Math.sign(item.nx) * (Math.abs(endX) - spreadBase * 0.24);

  const dir = new THREE.Vector2(elbowX, endY).normalize();
  const p0 = new THREE.Vector3(dir.x * startRadius, dir.y * startRadius, 0);
  const p1 = new THREE.Vector3(elbowX, endY, 0);
  const p2 = new THREE.Vector3(endX, endY, 0);

  return { p0, p1, p2 };
}

export default function HolographicAnnotations({ body }) {
  const rigRef = useRef();
  const elapsedRef = useRef(0);
  const dotRefs = useRef([]);
  const layoutRef = useRef([]);
  const { camera } = useThree();

  const accentColor = body.accentColor || '#38bdf8';

  const layout = useMemo(() => {
    const items = getAnnotationsForBody(body);
    return items.map((item, index) => {
      const { p0, p1, p2 } = buildLeaderGeometry(body, item);
      const l1 = p0.distanceTo(p1);
      const l2 = p1.distanceTo(p2);

      // Primary glowing leader line
      const positions = new Float32Array(9);
      positions[0] = p0.x;
      positions[1] = p0.y;
      positions[2] = p0.z;
      positions[3] = p0.x;
      positions[4] = p0.y;
      positions[5] = p0.z;
      positions[6] = p0.x;
      positions[7] = p0.y;
      positions[8] = p0.z;

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.LineBasicMaterial({
        color: new THREE.Color('#7dd3fc').lerp(new THREE.Color(accentColor), 0.35),
        transparent: true,
        opacity: 0,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });

      const line = new THREE.Line(geometry, material);
      line.renderOrder = 20;

      return {
        ...item,
        index,
        p0,
        p1,
        p2,
        l1,
        l2,
        totalLen: l1 + l2,
        line,
        geometry,
        material,
      };
    });
  }, [body, accentColor]);

  useEffect(() => {
    layoutRef.current = layout;
    elapsedRef.current = 0;
    return () => {
      layout.forEach((entry) => {
        entry.geometry.dispose();
        entry.material.dispose();
      });
    };
  }, [layout]);

  const tempV = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    if (rigRef.current) {
      rigRef.current.quaternion.copy(camera.quaternion);
    }

    elapsedRef.current += Math.min(delta, 0.05);
    const elapsed = elapsedRef.current;
    const entries = layoutRef.current;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const start = 0.14 + i * 0.055;
      const raw = Math.max(0, Math.min(1, (elapsed - start) / 0.42));
      const eased = 1 - Math.pow(1 - raw, 3);

      const drawDist = eased * entry.totalLen;
      const posAttr = entry.geometry.getAttribute('position');
      const arr = posAttr.array;

      arr[0] = entry.p0.x;
      arr[1] = entry.p0.y;
      arr[2] = entry.p0.z;

      if (drawDist <= entry.l1 && entry.l1 > 0.0001) {
        const k = drawDist / entry.l1;
        tempV.copy(entry.p0).lerp(entry.p1, k);
        arr[3] = tempV.x;
        arr[4] = tempV.y;
        arr[5] = tempV.z;
        arr[6] = tempV.x;
        arr[7] = tempV.y;
        arr[8] = tempV.z;
      } else {
        const k = entry.l2 > 0.0001 ? (drawDist - entry.l1) / entry.l2 : 1;
        tempV.copy(entry.p1).lerp(entry.p2, k);
        arr[3] = entry.p1.x;
        arr[4] = entry.p1.y;
        arr[5] = entry.p1.z;
        arr[6] = tempV.x;
        arr[7] = tempV.y;
        arr[8] = tempV.z;
      }

      posAttr.needsUpdate = true;
      entry.material.opacity = 0.62 * eased;

      const dot = dotRefs.current[i];
      if (dot) {
        dot.scale.setScalar(0.01 + eased * 0.99);
        dot.visible = eased > 0.02;
      }
    }
  });

  const dotRadius = body.hasRings
    ? body.ringConfig.outerRadius * 0.014
    : Math.max(body.radius * 0.032, 0.003);

  return (
    <group ref={rigRef}>
      {layout.map((entry, idx) => (
        <group key={entry.key}>
          <primitive object={entry.line} />

          {/* Glowing surface/limb anchor micro-node */}
          <mesh
            ref={(el) => {
              dotRefs.current[idx] = el;
            }}
            position={[entry.p0.x, entry.p0.y, entry.p0.z]}
            renderOrder={21}
          >
            <sphereGeometry args={[dotRadius, 12, 12]} />
            <meshBasicMaterial
              color="#bae6fd"
              transparent
              opacity={0.9}
              depthTest={false}
            />
          </mesh>

          {/* Floating holographic telemetry annotation */}
          <Html
            position={[entry.p2.x, entry.p2.y, entry.p2.z]}
            style={{ pointerEvents: 'none' }}
          >
            <div
              className={`holo-callout is-${entry.side}`}
              style={{
                '--holo-delay': `${220 + idx * 65}ms`,
                '--holo-accent': accentColor,
              }}
            >
              <span className="holo-label">{entry.label}</span>
              <span className="holo-value">{entry.value}</span>
              <span className="holo-rule" />
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}
