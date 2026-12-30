import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { sharedSunDir } from './AdvancedShaders';

// Upgrade #6: Volumetric Billowing fBM Smoke Shader (NaN-safe, zero hard edges)
const SMOKE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SMOKE_FRAG = `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p *= 2.04;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    // Soft bell envelope fading cleanly at bottom, top & sides
    float xFade = smoothstep(0.0, 0.32, uv.x) * smoothstep(1.0, 0.68, uv.x);
    float yFade = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.32, uv.y);
    float sway = sin(uTime * 0.65 + uv.y * 3.8 + uSeed) * 0.12 * uv.y;
    vec2 np = vec2((uv.x + sway) * 3.4 + uSeed, uv.y * 2.8 - uTime * 0.42);
    float billow = fbm(np);
    float billow2 = fbm(np * 1.9 + vec2(3.1, -uTime * 0.25));
    float dens = smoothstep(0.28, 0.82, billow * 0.7 + billow2 * 0.35);
    float alpha = dens * xFade * yFade * uOpacity;
    if (alpha < 0.005) discard;
    // Warm top-rim lighting where smoke catches the dusk sky
    vec3 lit = mix(uColor * 0.58, uColor * 1.25, uv.y * 0.7 + billow2 * 0.3);
    gl_FragColor = vec4(lit, alpha);
  }
`;

// Upgrade #7: Thermal Heat Haze Distortion Shimmer Shader
const HAZE_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const HAZE_FRAG = `
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uTint;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float xMask = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
    float yMask = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
    float wave1 = sin(vUv.y * 36.0 - uTime * 6.5 + vWorldPos.x * 2.3);
    float wave2 = sin(vUv.x * 24.0 + vUv.y * 22.0 - uTime * 8.2);
    float shimmer = (wave1 * 0.5 + wave2 * 0.5) * 0.5 + 0.5;
    float mirage = smoothstep(0.42, 0.96, shimmer) * xMask * yMask;
    float alpha = mirage * uStrength;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uTint * (0.9 + 0.25 * shimmer), alpha);
  }
`;

// Upgrade #8: Fresnel-Faded Volumetric Dusk God-Ray Shaft Shader
const RAY_VERT = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RAY_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos + vec3(0.0001));
    float fresnel = pow(max(0.0001, abs(dot(viewDir, normalize(vWorldNormal)))), 2.1);
    // Fade smoothly near camera so walking straight through a shaft has zero hard clip
    float camFade = smoothstep(2.5, 9.0, length(cameraPosition - vWorldPos));
    // Beam stronger near upper source, softly diffusing toward wet asphalt
    float lenFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
    float streak = 0.72 + 0.28 * sin(vUv.x * 18.84 + uTime * 0.35);
    float alpha = fresnel * camFade * lenFade * streak * uIntensity;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Combines 3 subtle, physically motivated atmospheric shaders at 60 FPS:
 *   #6 Volumetric fBM Smoke Plumes (manhole steam, drainage vent, BBQ smoker, coupe exhaust)
 *   #7 Heat Haze Thermal Shimmer (Bay 3 sports coupe hood, neon sign, highway mirage)
 *   #8 Dusk Volumetric God Rays (5 Fresnel-faded additive sun shafts aligned to live sharedSunDir)
 */
export const VolumetricAtmosphereFX: React.FC = () => {
  const bbqUnlocked = useGameStore((s) => s.expansions.bbq_lounge);
  const timePhase = useGameStore((s) => s.timePhase);
  const raysGroupRef = useRef<THREE.Group>(null);
  const hazeMatsRef = useRef<THREE.ShaderMaterial[]>([]);

  const smokeSpots = useMemo(
    () => [
      { pos: [-4.5, 1.55, 8.8] as [number, number, number], size: [2.6, 3.2] as [number, number], opacity: 0.38, col: '#b0a79e', seed: 1.3 },
      { pos: [8.5, 1.45, 11.2] as [number, number, number], size: [2.5, 3.1] as [number, number], opacity: 0.34, col: '#a49b93', seed: 4.7 },
      { pos: [5.5, 0.72, -0.45] as [number, number, number], size: [1.3, 1.45] as [number, number], opacity: 0.26, col: '#bfb6ad', seed: 8.2 },
    ],
    []
  );

  const smokeMats = useMemo(
    () =>
      smokeSpots.map(
        (s) =>
          new THREE.ShaderMaterial({
            vertexShader: SMOKE_VERT,
            fragmentShader: SMOKE_FRAG,
            uniforms: {
              uTime: { value: 0 },
              uOpacity: { value: s.opacity },
              uColor: { value: new THREE.Color(s.col) },
              uSeed: { value: s.seed },
            },
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
      ),
    [smokeSpots]
  );

  const bbqMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SMOKE_VERT,
        fragmentShader: SMOKE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.28 },
          uColor: { value: new THREE.Color('#c2bab0') },
          uSeed: { value: 12.6 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    []
  );

  const hazeConfigs = useMemo(
    () => [
      { pos: [5.5, 1.15, 1.9] as [number, number, number], size: [2.4, 1.2] as [number, number], strength: 0.055, tint: '#ffc98d' },
      { pos: [-12.5, 4.9, 13.75] as [number, number, number], size: [4.8, 2.2] as [number, number], strength: 0.048, tint: '#ff9c66' },
      { pos: [0.0, 1.1, 24.0] as [number, number, number], size: [34.0, 2.2] as [number, number], strength: 0.036, tint: '#e3b282' },
    ],
    []
  );

  const hazeMats = useMemo(() => {
    const arr = hazeConfigs.map(
      (h) =>
        new THREE.ShaderMaterial({
          vertexShader: HAZE_VERT,
          fragmentShader: HAZE_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uStrength: { value: h.strength },
            uTint: { value: new THREE.Color(h.tint) },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
    );
    hazeMatsRef.current = arr;
    return arr;
  }, [hazeConfigs]);

  const rayConfigs = useMemo(
    () => [
      { pos: [-19.5, 7.2, 6.5] as [number, number, number], radiusTop: 1.1, radiusBot: 3.6, len: 22 },
      { pos: [-8.0, 7.6, 4.0] as [number, number, number], radiusTop: 1.3, radiusBot: 4.1, len: 24 },
      { pos: [3.2, 7.4, 6.8] as [number, number, number], radiusTop: 1.2, radiusBot: 3.8, len: 23 },
      { pos: [14.5, 7.5, 5.2] as [number, number, number], radiusTop: 1.1, radiusBot: 3.4, len: 22 },
      { pos: [26.0, 8.2, 9.0] as [number, number, number], radiusTop: 1.4, radiusBot: 4.4, len: 26 },
    ],
    []
  );

  const rayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RAY_VERT,
        fragmentShader: RAY_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#ffbe78') },
          uIntensity: { value: 0.095 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    []
  );

  const _up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const _rayQuat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(() => {
    const t = inputState.simTime;
    for (let i = 0; i < smokeMats.length; i++) smokeMats[i].uniforms.uTime.value = t;
    bbqMat.uniforms.uTime.value = t;

    for (let i = 0; i < hazeMats.length; i++) hazeMats[i].uniforms.uTime.value = t;

    rayMat.uniforms.uTime.value = t;
    const targetInt = timePhase === 'NIGHT' ? 0.025 : timePhase === 'DAY' ? 0.11 : 0.095;
    const targetCol = timePhase === 'NIGHT' ? '#8ea8cc' : timePhase === 'DAY' ? '#ffe5be' : '#ffbe78';
    rayMat.uniforms.uIntensity.value = targetInt;
    rayMat.uniforms.uColor.value.set(targetCol);

    // Align every volumetric light shaft smoothly to the live sun vector
    if (raysGroupRef.current) {
      _rayQuat.setFromUnitVectors(_up, sharedSunDir);
      for (let i = 0; i < raysGroupRef.current.children.length; i++) {
        raysGroupRef.current.children[i].quaternion.copy(_rayQuat);
      }
    }
  });

  return (
    <group>
      {/* #6 Volumetric fBM Smoke Plumes (crossed billboard pairs for 360° depth!) */}
      {smokeSpots.map((s, idx) => (
        <group key={idx} position={s.pos}>
          <mesh material={smokeMats[idx]}>
            <planeGeometry args={s.size} />
          </mesh>
          <mesh material={smokeMats[idx]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={s.size} />
          </mesh>
        </group>
      ))}
      {bbqUnlocked && (
        <group position={[12.5, 2.2, 8.2]}>
          <mesh material={bbqMat}>
            <planeGeometry args={[2.2, 3.0]} />
          </mesh>
          <mesh material={bbqMat} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.2, 3.0]} />
          </mesh>
        </group>
      )}

      {/* #7 Thermal Heat Haze Shimmer Planes */}
      {hazeConfigs.map((h, idx) => (
        <mesh key={idx} position={h.pos} material={hazeMats[idx]}>
          <planeGeometry args={h.size} />
        </mesh>
      ))}

      {/* #8 Volumetric Dusk God-Ray Light Shafts */}
      <group ref={raysGroupRef}>
        {rayConfigs.map((r, idx) => (
          <mesh key={idx} position={r.pos} material={rayMat}>
            <cylinderGeometry args={[r.radiusTop, r.radiusBot, r.len, 16, 1, true]} />
          </mesh>
        ))}
      </group>
    </group>
  );
};
