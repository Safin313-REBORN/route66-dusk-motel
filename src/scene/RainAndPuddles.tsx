import React, { useEffect, useMemo, useRef } from 'react';
import { MeshReflectorMaterial, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { PUDDLE_MASK_URL, PUDDLE_ROUGHNESS_URL } from '../core/PBRTextures';
import { RippleSimulation, rippleSimState } from './RippleSimulation';

const MAX_DROPS = 2200;
const SPLASH_POOL = 36;
const HALF_SPAN = 18;

const RIPPLE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIPPLE_FRAG = `
  uniform float uTime;
  uniform float uIntensity;
  uniform sampler2D uMask;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float rippleLayer(vec2 uv, float scale, float speed, float seed) {
    vec2 g = uv * scale + seed;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash21(cell);
    vec2 center = (vec2(h, fract(h * 17.3)) - 0.5) * 0.48;
    float age = fract(uTime * speed + h * 7.1);
    float d = length(f - center);
    float radius = age * 0.42;
    return exp(-abs(d - radius) * 32.0) * (1.0 - age) * smoothstep(0.0, 0.08, age);
  }

  void main() {
    vec2 uv = vUv * vec2(9.0, 4.0);
    float puddle = texture2D(uMask, uv).r;
    if (puddle < 0.08) discard;
    float r = rippleLayer(uv, 6.0, 0.9, 0.0) + rippleLayer(uv, 9.2, 1.25, 11.4) * 0.7;
    float a = clamp(r * puddle * uIntensity * 0.16, 0.0, 0.11);
    gl_FragColor = vec4(vec3(0.86, 0.78, 0.74), a);
  }
`;

function buildStreakGeo(): THREE.BufferGeometry {
  const w = 0.003;
  const h = 0.56;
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

export const RainAndPuddles: React.FC = () => {
  const weather = useGameStore((s) => s.settings.weather);
  const graphics = useGameStore((s) => s.settings.graphics);
  const activeEvent = useGameStore((s) => s.activeEvent);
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
      dur: new Float32Array(SPLASH_POOL).fill(0.45),
      scale: new Float32Array(SPLASH_POOL).fill(1),
    }),
    []
  );

  const [maskRaw, roughRaw] = useTexture([PUDDLE_MASK_URL, PUDDLE_ROUGHNESS_URL]);
  const streakGeo = useMemo(() => buildStreakGeo(), []);

  const { maskTex, roughTex } = useMemo(() => {
    const m = maskRaw.clone();
    m.wrapS = m.wrapT = THREE.RepeatWrapping;
    m.repeat.set(9, 4);
    m.needsUpdate = true;

    const r = roughRaw.clone();
    r.wrapS = r.wrapT = THREE.RepeatWrapping;
    r.repeat.set(9, 4);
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
      y[i] = Math.random() * 16;
      z[i] = (Math.random() - 0.5) * HALF_SPAN * 2;
      s[i] = 16 + Math.random() * 7;
    }
    return { x, y, z, s };
  }, []);

  const rippleUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uMask: { value: maskTex },
    }),
    [maskTex]
  );

  useEffect(() => () => streakGeo.dispose(), [streakGeo]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const st = useGameStore.getState();
    const w = st.settings.weather;
    const storm = st.activeEvent === 'route66_storm';
    rippleUniforms.uTime.value = inputState.simTime;
    rippleUniforms.uIntensity.value = w === 'clear' ? 0 : storm ? 1.35 : w === 'drizzle' ? 0.55 : 1.0;

    const mesh = rainRef.current;
    if (!mesh) return;
    if (w === 'clear') {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const active = storm ? MAX_DROPS : w === 'drizzle' ? 850 : 1700;
    mesh.count = active;

    const px = inputState.playerPos.x;
    const pz = inputState.playerPos.z;
    const windX = storm ? 4.4 : 2.8;
    const windZ = storm ? 1.6 : 1.0;

    for (let i = 0; i < active; i++) {
      let lx = drops.x[i] + windX * dt;
      let ly = drops.y[i] - drops.s[i] * dt;
      let lz = drops.z[i] + windZ * dt;

      if (ly < 0.05) {
        ly = 13 + Math.random() * 5;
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

      // Hide rain streaks inside the motel roof/rooms, gas canopy & diner roof!
      const underMotelRoof = lx > -18.8 && lx < 23.2 && lz > -11.4 && lz < -1.1 && ly < 3.55;
      const underGasRoof = lx > -49.2 && lx < -34.8 && lz > 4.2 && lz < 13.8 && ly < 4.9;
      const underDinerRoof = lx > 35.2 && lx < 48.8 && lz > 4.5 && lz < 13.5 && ly < 4.4;
      if (underMotelRoof || underGasRoof || underDinerRoof) {
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(lx, ly, lz);
        _dummy.rotation.set(0.06, 0, -0.17);
        _dummy.scale.set(1, storm ? 1.25 : 1.0, 1);
      }
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    // Dynamic Wet-Ground Running Footstep Splash Rings right beneath alternating shoes!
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
          splashes.scale[slot] = inputState.isSprinting ? 1.45 : 0.95;
        }
      }

      for (let i = 0; i < SPLASH_POOL; i++) {
        if (splashes.age[i] < splashes.dur[i]) {
          splashes.age[i] += dt;
          const u = splashes.age[i] / splashes.dur[i];
          const rad = (0.14 + u * 0.62) * splashes.scale[i];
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
      {/* Real-time 64x64 2D Shallow-Water Ripple Solver feeding MeshReflector normalMap */}
      <RippleSimulation />

      {/* Wet Reflective Puddle Overlay (#17 After the Rain: mirrors sky, lanterns, cars & running character!) */}
      <mesh position={[2, 0.014, 12]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[92, 34]} />
        <MeshReflectorMaterial
          mirror={0.82}
          blur={[200, 80]}
          resolution={graphics === 'cinema' ? 768 : 512}
          mixBlur={0.72}
          mixStrength={activeEvent === 'route66_storm' ? 2.0 : 1.65}
          depthScale={0.5}
          roughness={1.0}
          roughnessMap={roughTex}
          normalMap={rippleSimState.normalTex}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          alphaMap={maskTex}
          transparent
          opacity={weather === 'drizzle' ? 0.36 : 0.54}
          color="#848f9c"
          metalness={0.38}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* GPU Raindrop Ripples on Wet Asphalt */}
      <mesh position={[2, 0.022, 12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[92, 34]} />
        <shaderMaterial
          vertexShader={RIPPLE_VERT}
          fragmentShader={RIPPLE_FRAG}
          uniforms={rippleUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Running Footstep Water Splash Rings (delicate translucent water ripple!) */}
      <instancedMesh ref={splashRef} args={[undefined, undefined, SPLASH_POOL]} frustumCulled={false}>
        <ringGeometry args={[0.84, 1.0, 24]} />
        <meshBasicMaterial
          color="#b8c4d0"
          transparent
          opacity={0.2}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>

      {/* GPU-Instanced Slanted 3D Rain Streaks */}
      <instancedMesh ref={rainRef} args={[streakGeo, undefined, MAX_DROPS]} frustumCulled={false}>
        <meshBasicMaterial
          color="#c8ced4"
          transparent
          opacity={weather === 'drizzle' ? 0.045 : 0.075}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
    </group>
  );
};
