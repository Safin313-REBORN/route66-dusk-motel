import React, { useEffect, useMemo, useRef } from 'react';
import { useEnvironment, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { CLOUD_PUFF_URL } from '../core/PBRTextures';
import { sharedSunDir } from './AdvancedShaders';

const HDRI_DAY_URL = '/textures/ph/skies/qwantani_dusk_2_puresky_2k.hdr';
const HDRI_DUSK_URL = '/textures/ph/skies/belfast_sunset_puresky_2k.hdr';
const HDRI_NIGHT_URL = '/textures/ph/skies/kloppenheim_02_puresky_2k.hdr';

useEnvironment.preload({ files: HDRI_DUSK_URL });
// Lazy-load DAY and NIGHT HDRIs only when the player advances time — saves ~10 MB VRAM on startup!

// "One strong light, everything else weak" — grazing front-left sun gives every stucco wall, car & person a bright side and a dark side!
const PALETTES = {
  DAY: {
    fog: new THREE.Color('#686461'),
    fogDensity: 0.0055,
    sunColor: new THREE.Color('#ffeed4'),
    sunInt: 3.1,
    hemiSky: new THREE.Color('#9eb8d6'),
    hemiGround: new THREE.Color('#4f463a'),
    hemiInt: 0.56,
    bgInt: 0.85,
    envInt: 0.58,
    sunOffset: new THREE.Vector3(-34, 24, 26),
  },
  DUSK: {
    fog: new THREE.Color('#4a3c3c'),
    fogDensity: 0.0075,
    sunColor: new THREE.Color('#ffc084'),
    sunInt: 2.75,
    hemiSky: new THREE.Color('#7d8ea6'),
    hemiGround: new THREE.Color('#382d24'),
    hemiInt: 0.34,
    bgInt: 0.68,
    envInt: 0.42,
    sunOffset: new THREE.Vector3(-42, 13, 26),
  },
  NIGHT: {
    fog: new THREE.Color('#111620'),
    fogDensity: 0.0115,
    sunColor: new THREE.Color('#9cb4d6'),
    sunInt: 1.55,
    hemiSky: new THREE.Color('#2c3c58'),
    hemiGround: new THREE.Color('#16181d'),
    hemiInt: 0.32,
    bgInt: 0.26,
    envInt: 0.3,
    sunOffset: new THREE.Vector3(-28, 18, 22),
  },
};

// Upgrade #4: 3 Synchronized Texel-Snapped Cascaded Shadow Map Tiers
// Split energy weights sum strictly to 1.00 (never overexposes while sharpening near shadows!)
const CSM_WEIGHTS = [0.58, 0.26, 0.16] as const;
const CSM_SNAPS = [0.0625, 0.25, 0.5] as const;

/**
 * Photographed Sky (#11) + 3-Cascade Texel-Snapped Shadow Maps (#4):
 *   - Uses the exact same real 2K Poly Haven HDRI photo for BOTH scene.background AND scene.environment.
 *   - Cascade 0 (Near ±11m @ 2048px): razor-sharp contact shadows on player, cars & doorways.
 *   - Cascade 1 (Mid  ±34m @ 1024px): clean motel facade, porch & courtyard lantern shadows.
 *   - Cascade 2 (Far  ±92m @ 1024px): Gas Station, Diner, trees & desert horizon shadows.
 *   - Publishes live normalized sharedSunDir for Leaf SSS, grass backlighting & god rays.
 */
export const DuskAtmosphere: React.FC = () => {
  const { scene } = useThree();
  const timePhase = useGameStore((s) => s.timePhase);

  const envUrl = timePhase === 'DAY' ? HDRI_DAY_URL : timePhase === 'NIGHT' ? HDRI_NIGHT_URL : HDRI_DUSK_URL;
  const activeEnv = useEnvironment({ files: envUrl });
  const mistTex = useTexture(CLOUD_PUFF_URL);

  const csm0Ref = useRef<THREE.DirectionalLight>(null);
  const csm1Ref = useRef<THREE.DirectionalLight>(null);
  const csm2Ref = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const mistGroupRef = useRef<THREE.Group>(null);
  const csmTargets = useMemo(
    () => [new THREE.Object3D(), new THREE.Object3D(), new THREE.Object3D()],
    []
  );
  const curSunOffset = useRef(new THREE.Vector3(-42, 13, 26));

  const mistPlanes = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        x: -36 + (i % 5) * 18 + (Math.random() - 0.5) * 5,
        y: 0.45 + (i % 2) * 0.4,
        z: 10 + Math.floor(i / 5) * 18 + (Math.random() - 0.5) * 4,
        scale: 15 + (i % 3) * 4,
        speed: 0.25 + (i % 3) * 0.1,
      })),
    []
  );

  useEffect(() => {
    scene.environment = activeEnv;
    scene.background = activeEnv;
    scene.backgroundBlurriness = 0.015;
    scene.backgroundIntensity = PALETTES[timePhase].bgInt;
  }, [scene, timePhase, activeEnv]);

  useEffect(() => {
    const refs = [csm0Ref.current, csm1Ref.current, csm2Ref.current];
    csmTargets.forEach((tgt, i) => {
      scene.add(tgt);
      if (refs[i]) refs[i]!.target = tgt;
    });
    return () => {
      csmTargets.forEach((tgt) => scene.remove(tgt));
    };
  }, [scene, csmTargets]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const k = 1 - Math.exp(-3.5 * dt);
    const phase = useGameStore.getState().timePhase;
    const p = PALETTES[phase];
    const event = useGameStore.getState().activeEvent;
    const stormDim = event === 'power_outage' ? 0.65 : 1.0;

    curSunOffset.current.lerp(p.sunOffset, k);
    sharedSunDir.copy(curSunOffset.current).normalize();

    scene.environmentIntensity += (p.envInt * stormDim - scene.environmentIntensity) * k;
    scene.backgroundIntensity += (p.bgInt * (event === 'route66_storm' ? 0.72 : 1.0) - scene.backgroundIntensity) * k;

    if (fogRef.current) {
      fogRef.current.color.lerp(p.fog, k);
      const tDens = event === 'route66_storm' ? p.fogDensity * 1.35 : p.fogDensity;
      fogRef.current.density += (tDens - fogRef.current.density) * k;
    }

    if (hemiRef.current) {
      hemiRef.current.color.lerp(p.hemiSky, k);
      hemiRef.current.groundColor.lerp(p.hemiGround, k);
      hemiRef.current.intensity += (p.hemiInt * stormDim - hemiRef.current.intensity) * k;
    }

    const lights = [csm0Ref.current, csm1Ref.current, csm2Ref.current];
    for (let i = 0; i < 3; i++) {
      const snap = CSM_SNAPS[i];
      const sx = Math.round(inputState.playerPos.x / snap) * snap;
      const sz = Math.round(inputState.playerPos.z / snap) * snap;
      const tgt = csmTargets[i];
      tgt.position.set(sx, 0, sz);
      tgt.updateMatrixWorld();

      const light = lights[i];
      if (light) {
        const distMult = i === 2 ? 1.85 : i === 1 ? 1.25 : 0.85;
        light.position.set(
          sx + curSunOffset.current.x * distMult,
          curSunOffset.current.y * distMult,
          sz + curSunOffset.current.z * distMult
        );
        light.color.lerp(p.sunColor, k);
        light.intensity += (p.sunInt * CSM_WEIGHTS[i] * stormDim - light.intensity) * k;
      }
    }

    if (mistGroupRef.current) {
      const t = inputState.simTime;
      for (let i = 0; i < mistGroupRef.current.children.length; i++) {
        const ch = mistGroupRef.current.children[i];
        const m = mistPlanes[i];
        ch.position.x = -46 + ((m.x + 46 + t * m.speed * 1.3) % 92);
      }
    }
  });

  return (
    <group>
      <fogExp2 ref={fogRef} attach="fog" args={['#423738', 0.0085]} />

      <hemisphereLight ref={hemiRef} args={['#7d8ca3', '#3a3128', 0.38]} />

      {/* Cascade 0: Near Hero Tier (±11m @ 2048px -> ~1.07cm/texel razor-crisp shadows!) */}
      <directionalLight
        ref={csm0Ref}
        position={[-36, 11, 22]}
        intensity={2.75 * CSM_WEIGHTS[0]}
        color="#ffba80"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.00025}
        shadow-normalBias={0.018}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={2}
        shadow-camera-far={90}
      />

      {/* Cascade 1: Mid Courtyard Tier (±34m @ 1024px) */}
      <directionalLight
        ref={csm1Ref}
        position={[-52, 16, 32]}
        intensity={2.75 * CSM_WEIGHTS[1]}
        color="#ffba80"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={4}
        shadow-camera-far={135}
      />

      {/* Cascade 2: Far Horizon Tier (±92m @ 512px for lean VRAM + crisp silhouettes) */}
      <directionalLight
        ref={csm2Ref}
        position={[-78, 24, 48]}
        intensity={2.75 * CSM_WEIGHTS[2]}
        color="#ffba80"
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0008}
        shadow-normalBias={0.08}
        shadow-camera-left={-92}
        shadow-camera-right={92}
        shadow-camera-top={54}
        shadow-camera-bottom={-54}
        shadow-camera-near={8}
        shadow-camera-far={220}
      />

      {/* Subtle distant low-lying ground mist (never obscures near hero) */}
      <group ref={mistGroupRef}>
        {mistPlanes.map((m, idx) => (
          <mesh key={idx} position={[m.x, m.y, m.z]} rotation={[-Math.PI / 2, 0, idx * 0.55]}>
            <planeGeometry args={[m.scale, m.scale * 0.5]} />
            <meshBasicMaterial
              map={mistTex}
              color="#6d6466"
              transparent
              opacity={0.045}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
