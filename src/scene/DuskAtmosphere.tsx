import React, { useEffect, useMemo, useRef } from 'react';
import { useEnvironment, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { CLOUD_PUFF_URL } from '../core/PBRTextures';

const HDRI_DAY_URL = '/textures/ph/skies/qwantani_dusk_2_puresky_2k.hdr';
const HDRI_DUSK_URL = '/textures/ph/skies/belfast_sunset_puresky_2k.hdr';
const HDRI_NIGHT_URL = '/textures/ph/skies/kloppenheim_02_puresky_2k.hdr';

useEnvironment.preload({ files: HDRI_DAY_URL });
useEnvironment.preload({ files: HDRI_DUSK_URL });
useEnvironment.preload({ files: HDRI_NIGHT_URL });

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

/**
 * Photographed Sky (#11) & One Strong Low Sun (#1):
 *   - Uses the exact same real 2K Poly Haven HDRI photo for BOTH scene.background AND scene.environment.
 *   - Zero synthetic purple-magenta sky dome sphere!
 *   - Horizon-matched fogExp2 so distant desert mesas fade cleanly with zero milky veil on near props.
 */
export const DuskAtmosphere: React.FC = () => {
  const { scene } = useThree();
  const timePhase = useGameStore((s) => s.timePhase);

  const dayEnv = useEnvironment({ files: HDRI_DAY_URL });
  const duskEnv = useEnvironment({ files: HDRI_DUSK_URL });
  const nightEnv = useEnvironment({ files: HDRI_NIGHT_URL });
  const mistTex = useTexture(CLOUD_PUFF_URL);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const mistGroupRef = useRef<THREE.Group>(null);
  const keyTarget = useMemo(() => new THREE.Object3D(), []);
  const curSunOffset = useRef(new THREE.Vector3(-38, 12, 24));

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
    const tex = timePhase === 'DAY' ? dayEnv : timePhase === 'NIGHT' ? nightEnv : duskEnv;
    scene.environment = tex;
    scene.background = tex;
    scene.backgroundBlurriness = 0.015;
    scene.backgroundIntensity = PALETTES[timePhase].bgInt;
  }, [scene, timePhase, dayEnv, duskEnv, nightEnv]);

  useEffect(() => {
    scene.add(keyTarget);
    if (keyLightRef.current) keyLightRef.current.target = keyTarget;
    return () => {
      scene.remove(keyTarget);
    };
  }, [scene, keyTarget]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const k = 1 - Math.exp(-3.5 * dt);
    const phase = useGameStore.getState().timePhase;
    const p = PALETTES[phase];
    const event = useGameStore.getState().activeEvent;
    const stormDim = event === 'power_outage' ? 0.65 : 1.0;

    curSunOffset.current.lerp(p.sunOffset, k);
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

    const snap = 0.25;
    const sx = Math.round(inputState.playerPos.x / snap) * snap;
    const sz = Math.round(inputState.playerPos.z / snap) * snap;
    keyTarget.position.set(sx, 0, sz);
    keyTarget.updateMatrixWorld();

    if (keyLightRef.current) {
      keyLightRef.current.position.set(
        sx + curSunOffset.current.x,
        curSunOffset.current.y,
        sz + curSunOffset.current.z
      );
      keyLightRef.current.color.lerp(p.sunColor, k);
      keyLightRef.current.intensity += (p.sunInt * stormDim - keyLightRef.current.intensity) * k;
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

      {/* One strong low dusk sun casting crisp texel-snapped soft shadows */}
      <directionalLight
        ref={keyLightRef}
        position={[-38, 12, 24]}
        intensity={2.85}
        color="#ffba80"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-camera-near={2}
        shadow-camera-far={130}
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
