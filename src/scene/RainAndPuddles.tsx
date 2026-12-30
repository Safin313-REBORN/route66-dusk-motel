import React, { useEffect, useMemo, useRef } from 'react';
import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { PUDDLE_MASK_URL, PUDDLE_ROUGHNESS_URL } from '../core/PBRTextures';
import { RippleSimulation, rippleSimState } from './RippleSimulation';

const MAX_DROPS = 900;
const SPLASH_POOL = 24;
const HALF_SPAN = 16;

function buildStreakGeo(): THREE.BufferGeometry {
  const w = 0.0028;
  const h = 0.54;
  const pos = new Float32Array([
    -w, 0, 0,  w, 0, 0,  w, h, 0,   -w, h, 0,
     0, 0, -w, 0, 0, w,  0, h, w,    0, h, -w,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  g.computeVertexNormals();
  return g;
}

const _dummy = new THREE.Object3D();

/**
 * 60 FPS Rain & Wet Reflective Puddles:
 * Uses single-pass MeshPhysicalMaterial clearcoat + HDRI environment reflections +
 * live 64x64 2D wave ripple DataTexture (eliminates MeshReflector double scene render pass!).
 */
export const RainAndPuddles: React.FC = () => {
  const weather = useGameStore((s) => s.settings.weather);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const splashRef = useRef<THREE.InstancedMesh>(null);
  const stepTimerRef = useRef(0);
  const stepIdxRef = useRef(0);
  const stepSideRef = useRef(1);

  const splashes = useMemo(
    () => ({
      x: new Float32Array(SPLASH_POOL),
      z: new Float32Array(SPLASH_POOL),
      age: new Float32Array(SPLASH_POOL).fill(99),
      dur: new Float32Array(SPLASH_POOL).fill(0.42),
      scale: new Float32Array(SPLASH_POOL).fill(1),
    }),
    []
  );

  const [maskRaw, roughRaw] = useTexture([PUDDLE_MASK_URL, PUDDLE_ROUGHNESS_URL]);
  const streakGeo = useMemo(() => buildStreakGeo(), []);

  const { maskTex, roughTex } = useMemo(() => {
    const m = maskRaw.clone();
    m.wrapS = m.wrapT = THREE.RepeatWrapping;
    m.repeat.set(8, 3.5);
    m.needsUpdate = true;

    const r = roughRaw.clone();
    r.wrapS = r.wrapT = THREE.RepeatWrapping;
    r.repeat.set(8, 3.5);
    r.colorSpace = THREE.NoColorSpace;
    r.needsUpdate = true;
    return { maskTex: m, roughTex: r };
  }, [maskRaw, roughRaw]);

  const drops = useMemo(() => {
    const x = new Float32Array(MAX_DROPS);
    const y = new Float32Array(MAX_DROPS);
    const z = new Float32Array(MAX_DROPS);
    const s = new Float32Array(MAX_DROPS);
    for (let i = 0; i < MAX_DROPS; i++) {
      x[i] = (Math.random() - 0.5) * HALF_SPAN * 2;
      y[i] = Math.random() * 14;
      z[i] = (Math.random() - 0.5) * HALF_SPAN * 2;
      s[i] = 15 + Math.random() * 7;
    }
    return { x, y, z, s };
  }, []);

  useEffect(() => () => streakGeo.dispose(), [streakGeo]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const st = useGameStore.getState();
    const w = st.settings.weather;
    const storm = st.activeEvent === 'route66_storm';

    const mesh = rainRef.current;
    if (!mesh) return;
    if (w === 'clear') {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const active = storm ? MAX_DROPS : w === 'drizzle' ? 380 : 680;
    mesh.count = active;

    const px = inputState.playerPos.x;
    const pz = inputState.playerPos.z;
    const windX = storm ? 4.2 : 2.6;
    const windZ = storm ? 1.5 : 0.9;

    for (let i = 0; i < active; i++) {
      let lx = drops.x[i] + windX * dt;
      let ly = drops.y[i] - drops.s[i] * dt;
      let lz = drops.z[i] + windZ * dt;

      if (ly < 0.05) {
        ly = 12 + Math.random() * 4;
        lx = px + (Math.random() - 0.5) * HALF_SPAN * 2;
        lz = pz + (Math.random() - 0.5) * HALF_SPAN * 2;
      }
      if (lx - px > HALF_SPAN) lx -= HALF_SPAN * 2;
      else if (lx - px < -HALF_SPAN) lx += HALF_SPAN * 2;
      if (lz - pz > HALF_SPAN) lz -= HALF_SPAN * 2;
      else if (lz - pz < -HALF_SPAN) lz += HALF_SPAN * 2;

      drops.x[i] = lx;
      drops.y[i] = ly;
      drops.z[i] = lz;

      const underMotelRoof = lx > -18.8 && lx < 23.2 && lz > -11.4 && lz < -1.1 && ly < 3.55;
      const underGasRoof = lx > -49.2 && lx < -34.8 && lz > 4.2 && lz < 13.8 && ly < 4.9;
      const underDinerRoof = lx > 35.2 && lx < 48.8 && lz > 4.5 && lz < 13.5 && ly < 4.4;
      if (underMotelRoof || underGasRoof || underDinerRoof) {
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(lx, ly, lz);
        _dummy.rotation.set(0.05, 0, -0.16);
        _dummy.scale.set(1, storm ? 1.25 : 1.0, 1);
      }
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    const splashMesh = splashRef.current;
    if (splashMesh) {
      const movingOutdoors = inputState.currentRoomId === null && inputState.speed > 1.0;
      if (movingOutdoors) {
        const stepInterval = inputState.isSprinting ? 0.16 : 0.28;
        stepTimerRef.current += dt;
        if (stepTimerRef.current >= stepInterval) {
          stepTimerRef.current = 0;
          const slot = stepIdxRef.current % SPLASH_POOL;
          stepIdxRef.current++;
          stepSideRef.current *= -1;
          const sideX = Math.cos(inputState.playerYaw) * 0.16 * stepSideRef.current;
          const sideZ = -Math.sin(inputState.playerYaw) * 0.16 * stepSideRef.current;
          splashes.x[slot] = px + sideX;
          splashes.z[slot] = pz + sideZ;
          splashes.age[slot] = 0;
          splashes.dur[slot] = inputState.isSprinting ? 0.42 : 0.34;
          splashes.scale[slot] = inputState.isSprinting ? 1.4 : 0.95;
        }
      }

      for (let i = 0; i < SPLASH_POOL; i++) {
        if (splashes.age[i] < splashes.dur[i]) {
          splashes.age[i] += dt;
          const u = splashes.age[i] / splashes.dur[i];
          const rad = (0.14 + u * 0.6) * splashes.scale[i];
          _dummy.position.set(splashes.x[i], 0.03, splashes.z[i]);
          _dummy.rotation.set(-Math.PI / 2, 0, 0);
          _dummy.scale.set(rad, rad, 1);
        } else {
          _dummy.scale.set(0, 0, 0);
        }
        _dummy.updateMatrix();
        splashMesh.setMatrixAt(i, _dummy.matrix);
      }
      splashMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (weather === 'clear') return null;

  return (
    <group>
      <RippleSimulation />

      {/* Single-pass Clearcoat Wet Puddle Layer reflecting golden sunset HDRI + live 2D ripples */}
      <mesh position={[2, 0.015, 11]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[86, 30]} />
        <meshPhysicalMaterial
          color="#3b434d"
          metalness={0.45}
          roughness={0.09}
          roughnessMap={roughTex}
          clearcoat={1.0}
          clearcoatRoughness={0.05}
          reflectivity={1.0}
          envMapIntensity={1.85}
          normalMap={rippleSimState.normalTex}
          normalScale={new THREE.Vector2(0.38, 0.38)}
          alphaMap={maskTex}
          transparent
          opacity={weather === 'drizzle' ? 0.34 : 0.52}
          depthWrite={false}
        />
      </mesh>

      {/* Footstep splash rings */}
      <instancedMesh ref={splashRef} args={[undefined, undefined, SPLASH_POOL]} frustumCulled={false}>
        <ringGeometry args={[0.84, 1.0, 20]} />
        <meshBasicMaterial
          color="#d8c8bc"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>

      {/* Lean GPU-instanced slanted rain */}
      <instancedMesh ref={rainRef} args={[streakGeo, undefined, MAX_DROPS]} frustumCulled={false}>
        <meshBasicMaterial
          color="#d6cfc8"
          transparent
          opacity={weather === 'drizzle' ? 0.05 : 0.085}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
};
