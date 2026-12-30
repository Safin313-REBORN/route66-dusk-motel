import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { getContactShadowTexture, getGlowDotTexture } from '../core/PBRTextures';

interface LanternSpot {
  pos: [number, number, number];
  kind: 'post' | 'hanging';
  hasLight?: boolean;
  seed: number;
}

// Budgeted real-scale wrought-iron lanterns along courtyard walkway, Reception & Room doors (<= 4 active point lights for 60 FPS!)
const LANTERN_SPOTS: LanternSpot[] = [
  { pos: [-14.6, 0.1, -3.5], kind: 'hanging', hasLight: true, seed: 0.7 },
  { pos: [-10.9, 0.1, -3.5], kind: 'hanging', hasLight: false, seed: 2.1 },
  { pos: [-6.8, 0.1, -3.5], kind: 'hanging', hasLight: true, seed: 3.4 },
  { pos: [-1.8, 0.1, -3.5], kind: 'hanging', hasLight: false, seed: 5.0 },
  { pos: [3.2, 0.1, -3.5], kind: 'hanging', hasLight: true, seed: 6.3 },
  { pos: [8.2, 0.1, -3.5], kind: 'hanging', hasLight: false, seed: 8.2 },
  { pos: [-16.6, 0, 5.2], kind: 'post', hasLight: true, seed: 1.5 },
  { pos: [-9.2, 0, 10.6], kind: 'post', hasLight: false, seed: 4.1 },
];

const HALO_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvPos.xy += position.xy;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HALO_FRAG = `
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float glow = pow(max(0.0001, 1.0 - clamp(d, 0.0, 1.0)), 2.8);
    gl_FragColor = vec4(vec3(1.0, 0.58, 0.24) * glow * uIntensity, glow * uIntensity);
  }
`;

const FIREFLY_COUNT = 54;

export const DuskLanterns: React.FC = () => {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  const glowDotTex = useMemo(() => getGlowDotTexture(), []);
  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const bulbRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const haloMats = useMemo(
    () =>
      LANTERN_SPOTS.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: HALO_VERT,
            fragmentShader: HALO_FRAG,
            uniforms: { uIntensity: { value: 0.42 } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
      ),
    []
  );

  // Subtle warm drifting fireflies / dusk dust motes around the lantern corridor
  const moteRef = useRef<THREE.Points>(null);
  const moteData = useMemo(() => {
    const pos = new Float32Array(FIREFLY_COUNT * 3);
    const base = new Float32Array(FIREFLY_COUNT * 3);
    const phase = new Float32Array(FIREFLY_COUNT);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const spot = LANTERN_SPOTS[i % LANTERN_SPOTS.length];
      const bx = spot.pos[0] + (Math.random() - 0.5) * 3.8;
      const by = (spot.kind === 'post' ? 1.8 : 2.2) + (Math.random() - 0.5) * 1.4;
      const bz = spot.pos[2] + (Math.random() - 0.5) * 3.2;
      base[i * 3] = pos[i * 3] = bx;
      base[i * 3 + 1] = pos[i * 3 + 1] = by;
      base[i * 3 + 2] = pos[i * 3 + 2] = bz;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, base, phase };
  }, []);

  useFrame(() => {
    const t = inputState.simTime;
    const outage = useGameStore.getState().activeEvent === 'power_outage';
    const dayDim = useGameStore.getState().timePhase === 'DAY' ? 0.35 : 1.0;

    for (let i = 0; i < LANTERN_SPOTS.length; i++) {
      const sp = LANTERN_SPOTS[i];
      // Organic ±6% layered sine flame flicker (never harsh strobing!)
      const flicker =
        1.0 +
        Math.sin(t * 6.4 + sp.seed * 3.1) * 0.036 +
        Math.sin(t * 13.7 + sp.seed * 7.4) * 0.024;
      const active = outage ? 0.08 : dayDim * flicker;

      const mat = bulbRefs.current[i];
      if (mat) mat.emissiveIntensity = 1.9 * active;

      haloMats[i].uniforms.uIntensity.value = outage ? 0.03 : 0.42 * active;

      const lt = lightRefs.current[i];
      if (lt) lt.intensity = outage ? 0.15 : 4.2 * active;
    }

    if (moteRef.current && !outage) {
      const attr = moteData.geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const ph = moteData.phase[i];
        attr.setXYZ(
          i,
          moteData.base[i * 3] + Math.sin(t * 0.8 + ph) * 0.42,
          moteData.base[i * 3 + 1] + Math.cos(t * 0.95 + ph * 1.3) * 0.28,
          moteData.base[i * 3 + 2] + Math.sin(t * 0.65 + ph * 0.8) * 0.35
        );
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <group>
      {LANTERN_SPOTS.map((sp, i) => {
        const lanternY = sp.kind === 'post' ? 2.15 : 2.38;
        return (
          <group key={i} position={sp.pos}>
            {sp.kind === 'post' && (
              <>
                <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.95, 0.95]} />
                  <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.78} />
                </mesh>
                {/* Weathered timber & iron post */}
                <mesh position={[0, 1.05, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[0.055, 0.072, 2.1, 8]} />
                  <meshStandardMaterial color="#3c2f25" roughness={0.92} />
                </mesh>
                <mesh position={[0, 2.12, 0.22]} castShadow>
                  <boxGeometry args={[0.06, 0.06, 0.48]} />
                  <meshStandardMaterial color="#212326" metalness={0.82} roughness={0.44} />
                </mesh>
              </>
            )}

            {sp.kind === 'hanging' && (
              <mesh position={[0, 2.86, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 0.62, 6]} />
                <meshStandardMaterial color="#1f2124" metalness={0.85} roughness={0.45} />
              </mesh>
            )}

            {/* Wrought-iron lantern housing */}
            <group position={[0, lanternY, sp.kind === 'post' ? 0.38 : 0]}>
              <mesh position={[0, 0.16, 0]} castShadow>
                <coneGeometry args={[0.16, 0.1, 4]} />
                <meshStandardMaterial color="#202226" metalness={0.85} roughness={0.42} />
              </mesh>
              <mesh position={[0, -0.14, 0]} castShadow>
                <boxGeometry args={[0.18, 0.04, 0.18]} />
                <meshStandardMaterial color="#202226" metalness={0.85} roughness={0.42} />
              </mesh>
              {/* Frosted warm emissive glass core */}
              <mesh position={[0, 0.01, 0]}>
                <cylinderGeometry args={[0.085, 0.075, 0.22, 6]} />
                <meshStandardMaterial
                  ref={(el) => {
                    bulbRefs.current[i] = el;
                  }}
                  color="#ffe4b8"
                  emissive="#ff9642"
                  emissiveIntensity={1.9}
                  roughness={0.35}
                />
              </mesh>
              {/* Soft billboard volumetric glow halo */}
              <mesh material={haloMats[i]}>
                <planeGeometry args={[1.35, 1.35]} />
              </mesh>
              {sp.hasLight && (
                <pointLight
                  ref={(el) => {
                    lightRefs.current[i] = el;
                  }}
                  color="#ff9642"
                  intensity={4.2}
                  distance={15}
                  decay={2}
                />
              )}
            </group>
          </group>
        );
      })}

      {/* Drifting soft round golden lantern motes / fireflies (never hard squares!) */}
      <points ref={moteRef} geometry={moteData.geo} frustumCulled={false}>
        <pointsMaterial
          map={glowDotTex}
          color="#ffd180"
          size={0.14}
          transparent
          opacity={0.78}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};
