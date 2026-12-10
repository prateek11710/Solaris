
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export default function GestureSelectionController({ gestureRef, onSelect }) {
  const { camera, scene } = useThree();

  const cursorRef = useRef(null);
  const raycaster = useRef(new THREE.Raycaster());
  const pointer = useRef(new THREE.Vector2());

  const targetRef = useRef(null);
  const dwellTimeRef = useRef(0);
  const selectedRef = useRef(false);

  useFrame((_, delta) => {
    const gesture = gestureRef?.current;
    const isPointing = gesture?.pointing === true;
    const point = gesture?.pointerPoint;

    if (!isPointing || !point) {
      if (cursorRef.current) cursorRef.current.visible = false;

      targetRef.current = null;
      dwellTimeRef.current = 0;
      selectedRef.current = false;
      return;
    }

    pointer.current.x = (1 - point.x) * 2 - 1;
    pointer.current.y = 1 - point.y * 2;

    raycaster.current.setFromCamera(pointer.current, camera);

    if (cursorRef.current) {
      const position = raycaster.current.ray.origin.clone().add(
        raycaster.current.ray.direction.clone().multiplyScalar(8)
      );

      cursorRef.current.position.copy(position);
      cursorRef.current.quaternion.copy(camera.quaternion);
      cursorRef.current.visible = true;
    }

    const intersections = raycaster.current.intersectObjects(
      scene.children,
      true
    );

    let hoveredBodyId = null;

    for (const hit of intersections) {
      let object = hit.object;

      while (object) {
        if (object.userData?.bodyId) {
          hoveredBodyId = object.userData.bodyId;
          break;
        }

        object = object.parent;
      }

      if (hoveredBodyId) break;
    }

    // Reset the timer when pointing at empty space.
    if (!hoveredBodyId) {
      targetRef.current = null;
      dwellTimeRef.current = 0;
      selectedRef.current = false;
    } else {
      // Start a fresh timer when pointing at a different body.
      if (targetRef.current !== hoveredBodyId) {
        targetRef.current = hoveredBodyId;
        dwellTimeRef.current = 0;
        selectedRef.current = false;
      }

      if (!selectedRef.current) {
        dwellTimeRef.current += delta;

        // Select after holding for 0.8 seconds.
        if (dwellTimeRef.current >= 0.8) {
          selectedRef.current = true;
          onSelect?.(hoveredBodyId);
        }
      }
    }

    // Violet normally, amber while hovering over a selectable body.
    if (cursorRef.current) {
      const ring = cursorRef.current.children[0];

      if (ring?.material) {
        ring.material.color.set(
          hoveredBodyId ? '#FFB52E' : '#B56CFF'
        );
      }
    }
  });

  return (
    <group ref={cursorRef} visible={false} renderOrder={999}>
      <mesh>
        <ringGeometry args={[0.17, 0.195, 64]} />
        <meshBasicMaterial
          color="#B56CFF"
          depthTest={false}
          depthWrite={false}
        />
      </mesh>

      <mesh>
        <circleGeometry args={[0.035, 32]} />
        <meshBasicMaterial color="white" depthTest={false} />
      </mesh>

      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[0.018, 0.09, 0.02]} />
        <meshBasicMaterial color="white" depthTest={false} />
      </mesh>

      <mesh position={[0, -0.25, 0]}>
        <boxGeometry args={[0.018, 0.09, 0.02]} />
        <meshBasicMaterial color="white" depthTest={false} />
      </mesh>

      <mesh position={[0.25, 0, 0]}>
        <boxGeometry args={[0.09, 0.018, 0.02]} />
        <meshBasicMaterial color="white" depthTest={false} />
      </mesh>

      <mesh position={[-0.25, 0, 0]}>
        <boxGeometry args={[0.09, 0.018, 0.02]} />
        <meshBasicMaterial color="white" depthTest={false} />
      </mesh>
    </group>
  );
}
