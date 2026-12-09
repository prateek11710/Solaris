import * as THREE from 'three';

export const DEFAULT_TRANSITION_DURATION = 3.5;

/**
 * Smooth cubic ease-in-out curve:
 * gentle acceleration from rest, steady mid-flight, gradual deceleration to rest.
 */
export function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Computes how close a 3D line segment [a, b] passes to the origin (the Sun)
 * so cross-system transitions can gently arc over the Sun without clipping.
 */
function distanceSegmentToOrigin(a, b) {
  const abX = b.x - a.x;
  const abY = b.y - a.y;
  const abZ = b.z - a.z;
  const lenSq = abX * abX + abY * abY + abZ * abZ;
  if (lenSq < 0.0001) return a.length();

  const t = Math.max(0, Math.min(1, -(a.x * abX + a.y * abY + a.z * abZ) / lenSq));
  const cx = a.x + abX * t;
  const cy = a.y + abY * t;
  const cz = a.z + abZ * t;
  return Math.sqrt(cx * cx + cy * cy + cz * cz);
}

export function createTransitionState() {
  return {
    active: false,
    elapsed: 0,
    duration: DEFAULT_TRANSITION_DURATION,
    startPosition: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    arcLift: 0,
  };
}

/**
 * Begins a smooth camera transition from the current camera state.
 */
export function beginCameraTransition(
  state,
  {
    startPosition,
    startTarget,
    estimatedEndPosition,
    avoidOriginRadius = 0,
    duration = DEFAULT_TRANSITION_DURATION,
  }
) {
  state.active = true;
  state.elapsed = 0;
  state.duration = Math.max(0.1, duration);
  state.startPosition.copy(startPosition);
  state.startTarget.copy(startTarget);

  let arcLift = 0;
  if (avoidOriginRadius > 0 && estimatedEndPosition) {
    const closestToSun = distanceSegmentToOrigin(startPosition, estimatedEndPosition);
    if (closestToSun < avoidOriginRadius) {
      arcLift = (avoidOriginRadius - closestToSun) * 1.15;
    }
  }
  state.arcLift = arcLift;
}

/**
 * Advances the camera transition by dt seconds, smoothly interpolating both
 * camera position and viewing target toward live destination coordinates.
 */
export function stepCameraTransition(
  state,
  dt,
  { endPosition, endTarget, outPosition, outTarget }
) {
  if (!state.active) return false;

  state.elapsed += dt;
  const rawProgress = Math.min(1, state.elapsed / state.duration);

  const positionEase = easeInOutCubic(rawProgress);
  // Viewing direction settles slightly ahead of final docking so the planet stays centered
  const targetEase = easeInOutCubic(Math.min(1, rawProgress * 1.14));

  outPosition.lerpVectors(state.startPosition, endPosition, positionEase);
  if (state.arcLift > 0) {
    outPosition.y += Math.sin(Math.PI * positionEase) * state.arcLift;
  }

  outTarget.lerpVectors(state.startTarget, endTarget, targetEase);

  if (rawProgress >= 1) {
    state.active = false;
    outPosition.copy(endPosition);
    outTarget.copy(endTarget);
  }

  return true;
}
