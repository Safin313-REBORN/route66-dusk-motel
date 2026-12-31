import * as THREE from 'three';

export interface NearbyPrompt {
  id: string;
  label: string;
  sublabel?: string;
  actionType:
    | 'clean_task'
    | 'fix_power'
    | 'inspect_clue'
    | 'reception'
    | 'guest'
    | 'event'
    | 'synergy_gas'
    | 'synergy_diner'
    | 'basement_hatch'
    | 'room_door';
  roomId?: number;
  taskId?: string;
  guestId?: string;
}

/**
 * Mutable runtime state updated inside useFrame with zero React re-renders.
 */
export const inputState = {
  playerPos: new THREE.Vector3(-13.0, 0, -0.5),
  playerYaw: Math.PI, // facing North toward motel Reception
  cameraYaw: 0, // camera behind player looking -Z (North)
  cameraPitch: 0.22,
  speed: 0,
  isMoving: false,
  isSprinting: false,
  stamina: 100,
  staminaExhausted: false,
  actionPulse: null as { kind: 'clean' | 'place' | 'talk'; until: number } | null,
  currentRoomId: null as number | null,
  simTime: 0,
  nearbyPrompt: null as NearbyPrompt | null,
  keys: new Set<string>(),
  warpTarget: null as { x: number; z: number; yaw: number } | null,
  furnitureGhostPos: new THREE.Vector3(0, 0, 0),
  carArrivalProgress: 0,
  npcPositions: {} as Record<string, { x: number; z: number }>,
};

export function requestPlayerWarp(x: number, z: number, yaw = Math.PI) {
  inputState.warpTarget = { x, z, yaw };
}

export function resetPlayerToCourtyard() {
  inputState.playerPos.set(-13.0, 0, -0.5);
  inputState.playerYaw = Math.PI;
  inputState.cameraYaw = 0;
  inputState.cameraPitch = 0.22;
  inputState.speed = 0;
  inputState.isMoving = false;
  inputState.isSprinting = false;
  inputState.stamina = 100;
  inputState.staminaExhausted = false;
  inputState.actionPulse = null;
  inputState.currentRoomId = null;
  inputState.warpTarget = null;
}

export function triggerActionPulse(kind: 'clean' | 'place' | 'talk', duration = 0.55) {
  inputState.actionPulse = { kind, until: inputState.simTime + duration };
}

// Accurate metric ground surface height (walkway, room floor slab, or asphalt lot)
export function getGroundHeight(x: number, z: number): number {
  if (x >= -18.55 && x <= 22.95 && z >= -4.25 && z <= -0.58) {
    return 0.104; // top surface of 0.10m concrete walkway slab
  }
  if (x >= -17.6 && x <= 22.1 && z < -4.25 && z > -10.8) {
    return 0.084; // top surface of 0.08m Reception & Room floor slab
  }
  return 0.005;
}

// Check which room (1..6) or reception (0) the player is currently inside
export function detectRoomAt(x: number, z: number): number | null {
  if (z < -4.2 && z > -10.8) {
    if (x >= -17.4 && x <= -8.6) return 0; // Reception
    if (x >= -7.9 && x <= -3.1) return 1;
    if (x >= -2.9 && x <= 1.9) return 2;
    if (x >= 2.1 && x <= 6.9) return 3;
    if (x >= 7.1 && x <= 11.9) return 4;
    if (x >= 12.1 && x <= 16.9) return 5;
    if (x >= 17.1 && x <= 21.9) return 6;
  }
  return null;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// Real-scale AABB walls with generous open doorways (1.5m wide) into Reception & Rooms 1..6
export const WORLD_COLLIDERS: ColliderBox[] = [
  // Outer motel back wall (solid north edge)
  { minX: -18.0, maxX: 22.6, minZ: -11.3, maxZ: -10.7 },
  // West wall of Reception
  { minX: -18.0, maxX: -17.5, minZ: -11.0, maxZ: -4.1 },
  // East wall of Room 6
  { minX: 21.9, maxX: 22.5, minZ: -11.0, maxZ: -4.1 },
  // Partition walls between Reception & Rooms 1..6
  { minX: -8.3, maxX: -7.9, minZ: -10.8, maxZ: -4.2 },
  { minX: -3.2, maxX: -2.9, minZ: -10.8, maxZ: -4.2 },
  { minX: 1.8, maxX: 2.1, minZ: -10.8, maxZ: -4.2 },
  { minX: 6.8, maxX: 7.1, minZ: -10.8, maxZ: -4.2 },
  { minX: 11.8, maxX: 12.1, minZ: -10.8, maxZ: -4.2 },
  { minX: 16.8, maxX: 17.1, minZ: -10.8, maxZ: -4.2 },
  // Front walls with 1.55m wide open doorway centered in each bay
  // Reception (-17.5..-8.3, door at -14.2..-11.8)
  { minX: -17.6, maxX: -14.2, minZ: -4.5, maxZ: -4.1 },
  { minX: -11.8, maxX: -8.2, minZ: -4.5, maxZ: -4.1 },
  // Reception desk counter inside
  { minX: -16.8, maxX: -11.8, minZ: -8.8, maxZ: -7.8 },
  // Rooms 1..6 front walls (door width 1.6m centered at centerX)
  ...[-5.5, -0.5, 4.5, 9.5, 14.5, 19.5].flatMap((cx) => [
    { minX: cx - 2.4, maxX: cx - 0.85, minZ: -4.5, maxZ: -4.1 },
    { minX: cx + 0.85, maxX: cx + 2.4, minZ: -4.5, maxZ: -4.1 },
  ]),
  // Front porch steel awning support posts (±0.16m colliders — QA-017)
  ...[-17.3, -10.5, -3.5, 3.5, 10.5, 17.5, 21.8].map((px) => ({
    minX: px - 0.16,
    maxX: px + 0.16,
    minZ: -1.41,
    maxZ: -1.09,
  })),
  // ICE machine outside Reception/Room 01
  { minX: -9.0, maxX: -7.7, minZ: -4.3, maxZ: -3.35 },
  // Neon Motel Sign plinth
  { minX: -13.6, maxX: -11.4, minZ: 12.7, maxZ: 14.3 },
  // Parked guest vehicles cleanly centered in stalls (bays 0, 2, 3, 4 at z=2.25)
  { minX: -8.9, maxX: -6.7, minZ: 0.0, maxZ: 4.5 },
  { minX: 0.1, maxX: 2.3, minZ: 0.0, maxZ: 4.5 },
  { minX: 4.6, maxX: 6.8, minZ: 0.0, maxZ: 4.5 },
  { minX: 9.1, maxX: 11.3, minZ: 0.0, maxZ: 4.5 },
  // Relocated Player Porsche clear of Coin Laundry door ([-15.4, 0, 6.8])
  { minX: -16.8, maxX: -14.0, minZ: 4.5, maxZ: 9.1 },
  // Uncle Hal's covered car (Bay 5)
  { minX: 13.4, maxX: 15.6, minZ: -0.2, maxZ: 4.3 },
  // East chainlink perimeter line (prevents walking straight through fence posts)
  { minX: 24.3, maxX: 25.0, minZ: -10.8, maxZ: 2.5 },
];

const LAUNDRY_COLLIDER: ColliderBox = { minX: -23.5, maxX: -18.9, minZ: -1.2, maxZ: 4.2 };

export function resolvePlayerCollisions(pos: THREE.Vector3, radius = 0.36, hasLaundry = false) {
  // World boundary
  pos.x = Math.max(-56, Math.min(54, pos.x));
  pos.z = Math.max(-13.5, Math.min(18.0, pos.z));

  const pushOut = (b: ColliderBox) => {
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        pos.z = b.maxZ + radius;
      }
    }
  };

  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    pushOut(WORLD_COLLIDERS[i]);
  }
  if (hasLaundry) pushOut(LAUNDRY_COLLIDER);
}

/**
 * Solid horizontal capsule separation so player and NPCs never overlap or walk through each other.
 */
export function resolveCharacterSeparation(
  pos: { x: number; z: number },
  selfId: string | null,
  minDist = 0.74
) {
  const pushFrom = (ox: number, oz: number) => {
    const dx = pos.x - ox;
    const dz = pos.z - oz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      if (dSq < 0.0001) {
        pos.x += minDist;
        return;
      }
      const d = Math.sqrt(dSq);
      const push = minDist - d;
      pos.x += (dx / d) * push;
      pos.z += (dz / d) * push;
    }
  };

  if (selfId !== null) {
    pushFrom(inputState.playerPos.x, inputState.playerPos.z);
  }
  for (const id in inputState.npcPositions) {
    if (id === selfId) continue;
    const np = inputState.npcPositions[id];
    pushFrom(np.x, np.z);
  }
}

// Spring-arm camera collision check (QA-008): ray-marches player shoulder -> desired camera
export function clipCameraSegment(
  origin: THREE.Vector3,
  desired: THREE.Vector3,
  out: THREE.Vector3,
  indoors: boolean,
  roomId: number | null
): THREE.Vector3 {
  out.copy(desired);

  if (indoors && roomId !== null) {
    if (roomId === 0) {
      // Reception bounds
      out.x = Math.max(-17.15, Math.min(-8.55, out.x));
      out.z = Math.max(-10.35, Math.min(-4.6, out.z));
    } else if (roomId >= 1 && roomId <= 6) {
      const centerX = -5.5 + (roomId - 1) * 5.0;
      out.x = Math.max(centerX - 2.05, Math.min(centerX + 2.05, out.x));
      out.z = Math.max(-10.35, Math.min(-4.55, out.z));
    }
    out.y = Math.max(0.85, Math.min(2.75, out.y));
    return out;
  }

  const steps = 12;
  const pad = 0.22;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const x = origin.x + (desired.x - origin.x) * t;
    const y = origin.y + (desired.y - origin.y) * t;
    const z = origin.z + (desired.z - origin.z) * t;
    if (y > 2.15) continue; // camera is above cars & low obstacles
    let hit = false;
    for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
      const b = WORLD_COLLIDERS[i];
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        hit = true;
        break;
      }
    }
    if (hit) {
      const safeT = Math.max(0.18, (s - 1) / steps);
      out.set(
        origin.x + (desired.x - origin.x) * safeT,
        origin.y + (desired.y - origin.y) * safeT,
        origin.z + (desired.z - origin.z) * safeT
      );
      break;
    }
  }
  out.y = Math.max(0.85, out.y);
  return out;
}
