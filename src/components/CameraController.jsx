import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { getBodyById } from '../data/catalog';
import {
  beginCameraTransition,
  createTransitionState,
  DEFAULT_TRANSITION_DURATION,
  stepCameraTransition,
} from '../utils/cameraTransition';

const OVERVIEW_POS = new THREE.Vector3(0, 36, 78);
const OVERVIEW_TARGET = new THREE.Vector3(0, 0, 0);

function computeFocusOffset(selectedId, selectedBody, targetPos, aspect, outOffset) {
  const narrowScale = aspect < 1.45 ? Math.min(1.65, 1.45 / aspect) : 1;

  if (selectedId === 'sun') {
    const sunDist = selectedBody.radius * 3.85 * narrowScale;
    outOffset.set(0, sunDist * 0.28, sunDist);
    return;
  }

  const radial = outOffset.copy(targetPos);
  if (radial.lengthSq() < 0.0001) {
    radial.set(1, 0, 0);
  } else {
    radial.normalize();
  }
  const tangentX = -radial.z;
  const tangentZ = radial.x;

  const maxScale = selectedBody.scale ? Math.max(...selectedBody.scale) : 1;
  const visualRadius = selectedBody.hasRing
    ? selectedBody.radius * 2.18
    : selectedBody.radius * maxScale;

  const baseDist = selectedBody.hasRings
    ? selectedBody.ringConfig.outerRadius * 2.95
    : visualRadius * 4.55;
  const dist = baseDist * narrowScale;

  // Frame from slightly sun-ward & side-angled for dramatic sunlit terminator
  outOffset.set(
    radial.x * -dist * 0.42 + tangentX * dist * 0.86,
    dist * 0.28,
    radial.z * -dist * 0.42 + tangentZ * dist * 0.86
  );
}

export default function CameraController({
  selectedId,
  resetSignal,
  planetPositionsRef,
  gestureRef,
  onResetView,
  transitionDuration = DEFAULT_TRANSITION_DURATION,
}) {
  const controlsRef = useRef();
  const previousHandRef = useRef(null);
  const smoothMovementRef = useRef({ x: 0, y: 0 });
  const zoomVelocityRef = useRef(0);
  const fistStartRef = useRef(null);
const fistTriggeredRef = useRef(false);
  const { camera, size } = useThree();

  const transitionRef = useRef(createTransitionState());
  const desiredOffsetRef = useRef(new THREE.Vector3());
  const prevTargetPosRef = useRef(new THREE.Vector3());
  const trackedIdRef = useRef(null);
  const hasInitializedRef = useRef(false);

  const sizeRef = useRef(size);
  useEffect(() => {
    sizeRef.current = size;
  }, [size]);

  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempDesiredCam = useMemo(() => new THREE.Vector3(), []);
  const tempDelta = useMemo(() => new THREE.Vector3(), []);
  const tempEstimatedEnd = useMemo(() => new THREE.Vector3(), []);

  const selectedBody = useMemo(
    () => (selectedId ? getBodyById(selectedId) : null),
    [selectedId]
  );

  const activeMinDistance = selectedBody
    ? Math.max(selectedBody.radius * 1.65, 0.14)
    : 12;

  // Trigger smooth 3.5s ease-in-out spacecraft transition when selection or reset changes
  useEffect(() => {
    const controls = controlsRef.current;
    const currentTarget = controls ? controls.target : OVERVIEW_TARGET;
    const aspect =
      sizeRef.current.height > 0
        ? sizeRef.current.width / sizeRef.current.height
        : 1.77;

    if (!selectedId || !selectedBody) {
      trackedIdRef.current = null;
      if (!hasInitializedRef.current && resetSignal === 0) {
        hasInitializedRef.current = true;
        return;
      }
      hasInitializedRef.current = true;

      beginCameraTransition(transitionRef.current, {
        startPosition: camera.position,
        startTarget: currentTarget,
        estimatedEndPosition: OVERVIEW_POS,
        avoidOriginRadius: 8.5,
        duration: transitionDuration,
      });
      return;
    }

    hasInitializedRef.current = true;
    const currentPos = planetPositionsRef.current?.get(selectedId);
    if (currentPos) {
      prevTargetPosRef.current.copy(currentPos);
    } else {
      prevTargetPosRef.current.set(0, 0, 0);
    }
    trackedIdRef.current = selectedId;

    computeFocusOffset(
      selectedId,
      selectedBody,
      prevTargetPosRef.current,
      aspect,
      desiredOffsetRef.current
    );

    tempEstimatedEnd.copy(prevTargetPosRef.current).add(desiredOffsetRef.current);

    beginCameraTransition(transitionRef.current, {
      startPosition: camera.position,
      startTarget: currentTarget,
      estimatedEndPosition: tempEstimatedEnd,
      avoidOriginRadius: selectedId === 'sun' ? 0 : 8.5,
      duration: transitionDuration,
    });
  }, [
    selectedId,
    selectedBody,
    resetSignal,
    planetPositionsRef,
    transitionDuration,
    camera,
    tempEstimatedEnd,
  ]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const dt = Math.min(delta, 0.05);
    // SOLARIS: Fist gesture to return to overview
const isFist = gestureRef?.current?.back;

if (isFist) {
  if (fistStartRef.current === null) {
    fistStartRef.current = 0;
  }

  fistStartRef.current += dt;

  if (
    fistStartRef.current >= 2.0 &&
    !fistTriggeredRef.current
  ) {
    fistTriggeredRef.current = true;
    onResetView?.();
  }
} else {
  fistStartRef.current = null;
  fistTriggeredRef.current = false;
}
    // SOLARIS: Gesture-controlled smooth zoom
const zoomGesture = gestureRef?.current?.zoom;

const zoomDirection =
  zoomGesture === 'in' ? 1 :
  zoomGesture === 'out' ? -1 : 0;

const zoomTarget = zoomDirection * 35;

zoomVelocityRef.current +=
  (zoomTarget - zoomVelocityRef.current) * Math.min(1, dt * 5);

if (zoomDirection !== 0 && !transitionRef.current.active) {
  const offset = camera.position.clone().sub(controlsRef.current.target);

  const zoomFactor = Math.exp(-zoomVelocityRef.current * dt * 0.035);

  offset.multiplyScalar(zoomFactor);

  const distance = THREE.MathUtils.clamp(
    offset.length(),
    activeMinDistance,
    210
  );

  offset.setLength(distance);
  camera.position.copy(controlsRef.current.target).add(offset);
}


// SOLARIS: Smooth open-palm swipe camera rotation
const hand = gestureRef?.current?.hand;
const openPalm = gestureRef?.current?.openPalm;

if (
  hand &&
  hand.length >= 21 &&
  openPalm &&
  !transitionRef.current.active
) {
  const wrist = hand[0];
  const middleFingerBase = hand[9];

  const palmX = (wrist.x + middleFingerBase.x) / 2;
  const palmY = (wrist.y + middleFingerBase.y) / 2;

  const previous = previousHandRef.current;

  if (previous) {
    const rawX = palmX - previous.x;
    const rawY = palmY - previous.y;

    // Ignore tiny tracking fluctuations
    const deadzone = 0.002;

    const moveX = Math.abs(rawX) > deadzone ? rawX : 0;
    const moveY = Math.abs(rawY) > deadzone ? rawY : 0;

    // Smooth camera movement
    const filter = 0.40;

    smoothMovementRef.current.x +=
      (moveX - smoothMovementRef.current.x) * filter;

    smoothMovementRef.current.y +=
      (moveY - smoothMovementRef.current.y) * filter;

    const offset = camera.position.clone().sub(controls.target);

    const yaw = -smoothMovementRef.current.x * 5.0;
    const pitch = -smoothMovementRef.current.y * 5.0;

    offset.applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw
    );

    camera.updateMatrixWorld();

    const right = new THREE.Vector3()
      .setFromMatrixColumn(camera.matrixWorld, 0)
      .normalize();

    offset.applyAxisAngle(right, pitch);

    camera.position.copy(controls.target).add(offset);
  }

  previousHandRef.current = { x: palmX, y: palmY };
} else {
  previousHandRef.current = null;
  smoothMovementRef.current.x = 0;
  smoothMovementRef.current.y = 0;
}

    const transition = transitionRef.current;

    // Relax minDistance during transitions so OrbitControls.update() never snaps mid-flight
    controls.minDistance = transition.active ? 0.05 : activeMinDistance;

    if (!selectedId) {
      if (transition.active) {
        stepCameraTransition(transition, dt, {
          endPosition: OVERVIEW_POS,
          endTarget: OVERVIEW_TARGET,
          outPosition: camera.position,
          outTarget: controls.target,
        });
      }
      controls.update();
      return;
    }

    const livePos = planetPositionsRef.current?.get(selectedId);
    if (livePos) {
      tempPos.copy(livePos);
    } else {
      tempPos.set(0, 0, 0);
    }

    if (transition.active) {
      const aspect =
        sizeRef.current.height > 0
          ? sizeRef.current.width / sizeRef.current.height
          : 1.77;
      computeFocusOffset(
        selectedId,
        selectedBody,
        tempPos,
        aspect,
        desiredOffsetRef.current
      );
      tempDesiredCam.copy(tempPos).add(desiredOffsetRef.current);

      stepCameraTransition(transition, dt, {
        endPosition: tempDesiredCam,
        endTarget: tempPos,
        outPosition: camera.position,
        outTarget: controls.target,
      });
    } else if (trackedIdRef.current === selectedId) {
      // Carry camera smoothly along with the orbiting planet while OrbitControls stay free
      tempDelta.copy(tempPos).sub(prevTargetPosRef.current);
      controls.target.add(tempDelta);
      camera.position.add(tempDelta);
    }

    prevTargetPosRef.current.copy(tempPos);
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.055}
      enablePan={!selectedId}
      rotateSpeed={0.65}
      zoomSpeed={0.85}
      minDistance={activeMinDistance}
      maxDistance={210}
      onStart={() => {
        transitionRef.current.active = false;
      }}
    />
  );
}
