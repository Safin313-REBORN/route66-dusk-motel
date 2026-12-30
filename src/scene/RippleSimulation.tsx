import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { inputState } from '../core/InputState';
import { useGameStore } from '../state/gameStore';

const GRID = 64;
const SIZE = GRID * GRID;
const DAMPING = 0.962;

// World-space courtyard puddle mapping (covers entire asphalt apron & highway shoulder)
const MIN_X = -24;
const MAX_X = 28;
const MIN_Z = -4;
const MAX_Z = 28;

function createSharedRippleState() {
  const data = new Uint8Array(SIZE * 4);
  for (let i = 0; i < SIZE; i++) {
    data[i * 4 + 0] = 128;
    data[i * 4 + 1] = 128;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, GRID, GRID, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  return {
    data,
    normalTex: tex,
    prev: new Float32Array(SIZE),
    curr: new Float32Array(SIZE),
    next: new Float32Array(SIZE),
  };
}

export const rippleSimState = createSharedRippleState();

function injectImpulse(u: number, v: number, strength: number, radius = 1) {
  const cx = Math.floor(u * (GRID - 1));
  const cy = Math.floor(v * (GRID - 1));
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x <= 1 || x >= GRID - 2 || y <= 1 || y >= GRID - 2) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 <= radius * radius) {
        const w = 1.0 - Math.sqrt(d2) / (radius + 0.5);
        rippleSimState.prev[y * GRID + x] += strength * w;
      }
    }
  }
}

/**
 * Upgrade #5: Real-Time 64x64 Damped 2D Shallow-Water Wave Solver.
 * Simulates physically propagating wave rings from falling raindrops AND
 * the player's running footsteps, uploading a perturbed normal DataTexture
 * directly into the wet puddle MeshReflectorMaterial (zero GC per frame).
 */
export const RippleSimulation: React.FC = () => {
  const dropAccumRef = useRef(0);
  const footAccumRef = useRef(0);
  const footSideRef = useRef(1);
  const stepAccumRef = useRef(0);

  // Seed initial subtle calm-rain ripples so frame 0 already feels alive
  useMemo(() => {
    for (let i = 0; i < 18; i++) {
      injectImpulse(Math.random(), Math.random(), 0.7 + Math.random() * 0.5, 1);
    }
  }, []);

  useEffect(() => {
    return () => {
      // Keep shared DataTexture alive across hot-remounts; just calm heights
      rippleSimState.prev.fill(0);
      rippleSimState.curr.fill(0);
    };
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const st = useGameStore.getState();
    const w = st.settings.weather;
    const storm = st.activeEvent === 'route66_storm';

    // Raindrop impulses scaled to active weather intensity
    const dropsPerSec = w === 'clear' ? 0 : storm ? 58 : w === 'drizzle' ? 18 : 38;
    if (dropsPerSec > 0) {
      dropAccumRef.current += dt * dropsPerSec;
      while (dropAccumRef.current >= 1) {
        dropAccumRef.current -= 1;
        injectImpulse(
          0.04 + Math.random() * 0.92,
          0.04 + Math.random() * 0.92,
          storm ? 1.15 : 0.78,
          1
        );
      }
    }

    // Player footstep/sprint wake impulses directly at world (x, z)
    if (inputState.currentRoomId === null && inputState.speed > 0.65) {
      const interval = inputState.isSprinting ? 0.14 : 0.25;
      footAccumRef.current += dt;
      if (footAccumRef.current >= interval) {
        footAccumRef.current = 0;
        footSideRef.current *= -1;
        const sideX = Math.cos(inputState.playerYaw) * 0.18 * footSideRef.current;
        const sideZ = -Math.sin(inputState.playerYaw) * 0.18 * footSideRef.current;
        const wx = inputState.playerPos.x + sideX;
        const wz = inputState.playerPos.z + sideZ;
        const u = (wx - MIN_X) / (MAX_X - MIN_X);
        const v = (wz - MIN_Z) / (MAX_Z - MIN_Z);
        if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) {
          injectImpulse(u, 1.0 - v, inputState.isSprinting ? 1.65 : 1.05, 2);
        }
      }
    }

    // Fixed-rate 2D shallow-water wave step (~30Hz stable Courant condition)
    stepAccumRef.current += dt;
    if (stepAccumRef.current < 1 / 32) return;
    stepAccumRef.current = 0;

    const prev = rippleSimState.prev;
    const curr = rippleSimState.curr;
    const next = rippleSimState.next;
    const data = rippleSimState.data;

    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        let h =
          (curr[i - 1] + curr[i + 1] + curr[i - GRID] + curr[i + GRID]) * 0.5 - prev[i];
        h *= DAMPING;
        next[i] = Math.max(-2.0, Math.min(2.0, h));
      }
    }

    // Encode surface slope gradient as tangent-space normal map RGBA
    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        const dx = (next[i - 1] - next[i + 1]) * 2.2;
        const dy = (next[i - GRID] - next[i + GRID]) * 2.2;
        const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + 1.0);
        const nx = dx * invLen;
        const ny = dy * invLen;
        const nz = invLen;
        const p = i * 4;
        data[p] = Math.max(0, Math.min(255, Math.floor((nx * 0.5 + 0.5) * 255)));
        data[p + 1] = Math.max(0, Math.min(255, Math.floor((ny * 0.5 + 0.5) * 255)));
        data[p + 2] = Math.max(0, Math.min(255, Math.floor((nz * 0.5 + 0.5) * 255)));
        data[p + 3] = 255;
      }
    }

    // Rotate ping-pong buffers without allocating
    rippleSimState.prev = curr;
    rippleSimState.curr = next;
    rippleSimState.next = prev;
    rippleSimState.normalTex.needsUpdate = true;
  });

  return null;
};
