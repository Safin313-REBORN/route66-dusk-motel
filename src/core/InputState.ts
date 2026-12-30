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
  // Neon Motel Sign plinth
  { minX: -13.6, maxX: -11.4, minZ: 12.7, maxZ: 14.3 },
  // Parked guest vintage sedans in bays 0, 2, 3, 4 + player sedan
  { minX: -9.1, maxX: -6.9, minZ: -0.4, maxZ: 4.3 },
  { minX: -0.1, maxX: 2.1, minZ: -0.4, maxZ: 4.3 },
  { minX: 4.4, maxX: 6.6, minZ: -0.4, maxZ: 4.3 },
  { minX: 8.9, maxX: 11.1, minZ: -0.4, maxZ: 4.3 },
  { minX: -15.3, maxX: -13.1, minZ: 0.9, maxZ: 5.5 },
];

export function resolvePlayerCollisions(pos: THREE.Vector3, radius = 0.36) {
  // World boundary
  pos.x = Math.max(-56, Math.min(54, pos.x));
  pos.z = Math.max(-13.5, Math.min(18.0, pos.z));

  for (let i = 0; i < WORLD_COLLIDERS.length; i++) {
    const b = WORLD_COLLIDERS[i];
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
  }
}
