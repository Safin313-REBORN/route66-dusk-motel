import React, { useEffect, useMemo, useRef } from 'react';
import { useEnvironment, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { CLOUD_PUFF_URL } from '../core/PBRTextures';
import { sharedSunDir } from './AdvancedShaders';

const HDRI_DAY_URL = '/textures/ph/skies/qwantani_dusk_2_puresky_2k.hdr';
const HDRI_DUSK_URL = '/textures/ph/skies/qwantani_sunset_puresky_2k.hdr';
const HDRI_NIGHT_URL = '/textures/ph/skies/kloppenheim_02_puresky_2k.hdr';

useEnvironment.preload({ files: HDRI_DUSK_URL });

// Golden-hour Route 66 cinema palettes — strong warm sunset key vs cool twilight bounce!
const PALETTES = {
  DAY: {
    fog: new THREE.Color('#8e7a6b'),
    fogDensity: 0.0045,
    sunColor: new THREE.Color('#ffeed2'),
    sunInt: 3.3,
    hemiSky: new THREE.Color('#9ec0e6'),
    hemiGround: new THREE.Color('#4f4438'),
    hemiInt: 0.58,
    bgInt: 0.92,
    envInt: 0.68,
    sunOffset: new THREE.Vector3(-34, 24, 26),
  },
  DUSK: {
    fog: new THREE.Color('#5a3e38'),
    fogDensity: 0.0062,
    sunColor: new THREE.Color('#ffa864'),
    sunInt: 3.2,
    hemiSky: new THREE.Color('#4a6a9c'),
    hemiGround: new THREE.Color('#261f1a'),
    hemiInt: 0.44,
    bgInt: 0.95,
    envInt: 0.62,
    sunOffset: new THREE.Vector3(-42, 12.5, 22),
  },
  NIGHT: {
    fog: new THREE.Color('#101521'),
    fogDensity: 0.01,
    sunColor: new THREE.Color('#9bb6dd'),
    sunInt: 1.65,
    hemiSky: new THREE.Color('#2b3e5e'),
    hemiGround: new THREE.Color('#14161b'),
    hemiInt: 0.36,
    bgInt: 0.3,
    envInt: 0.36,
    sunOffset: new THREE.Vector3(-28, 18, 22),
  },
};

/**
 * 60 FPS Golden-Sunset PureSky Atmosphere + Single Crisp 2048px Texel-Snapped Shadow Map.
 * Eliminates 3-cascade shadow overhead while delivering razor-clean real-time dusk shadows!
 */
export const DuskAtmosphere: React.FC = () => {
  const { scene } = useThree();
  const timePhase = useGameStore((s) => s.timePhase);

  const envUrl =
    timePhase === 'DAY' ? HDRI_DAY_URL : timePhase === 'NIGHT' ? HDRI_NIGHT_URL : HDRI_DUSK_URL;
  const activeEnv = useEnvironment({ files: envUrl });
  const mistTex = useTexture(CLOUD_PUFF_URL);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const mistGroupRef = useRef<THREE.Group>(null);
  const keyTarget = useMemo(() => new THREE.Object3D(), []);
  const curSunOffset = useRef(new THREE.Vector3(-42, 12.5, 22));

  const mistPlanes = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        x: -36 + (i % 3) * 26 + (Math.random() - 0.5) * 4,
        y: 0.5 + (i % 2) * 0.45,
        z: 10 + Math.floor(i / 3) * 18,
        scale: 18 + (i % 2) * 6,
        speed: 0.25 + (i % 3) * 0.08,
      })),
    []
  );

  useEffect(() => {
    scene.environment = activeEnv;
    scene.background = activeEnv;
    scene.backgroundBlurriness = 0.008;
    scene.backgroundIntensity = PALETTES[timePhase].bgInt;
  }, [scene, timePhase, activeEnv]);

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
    sharedSunDir.copy(curSunOffset.current).normalize();

    scene.environmentIntensity += (p.envInt * stormDim - scene.environmentIntensity) * k;
    scene.backgroundIntensity +=
      (p.bgInt * (event === 'route66_storm' ? 0.72 : 1.0) - scene.backgroundIntensity) * k;

    if (fogRef.current) {
      fogRef.current.color.lerp(p.fog, k);
      const tDens = event === 'route66_storm' ? p.fogDensity * 1.4 : p.fogDensity;
      fogRef.current.density += (tDens - fogRef.current.density) * k;
    }

    if (hemiRef.current) {
      hemiRef.current.color.lerp(p.hemiSky, k);
      hemiRef.current.groundColor.lerp(p.hemiGround, k);
      hemiRef.current.intensity += (p.hemiInt * stormDim - hemiRef.current.intensity) * k;
    }

    // Texel-snapped directional shadow frustum following player (±26m @ 2048px = ~2.5cm/texel!)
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
        ch.position.x = -46 + ((m.x + 46 + t * m.speed * 1.2) % 92);
      }
    }
  });

  return (
    <group>
      <fogExp2 ref={fogRef} attach="fog" args={['#5a3e38', 0.0062]} />

      <hemisphereLight ref={hemiRef} args={['#4a6a9c', '#261f1a', 0.44]} />

      {/* Single razor-sharp 2048px golden-hour directional shadow light */}
      <directionalLight
        ref={keyLightRef}
        position={[-42, 12.5, 22]}
        intensity={3.2}
        color="#ffa864"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.025}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={4}
        shadow-camera-far={125}
      />

      {/* Subtle warm golden fill bouncing off desert highway from front-right */}
      <directionalLight position={[28, 8, 30]} intensity={0.48} color="#9ec2f0" />

      {/* Distant low-lying dusk mist */}
      <group ref={mistGroupRef}>
        {mistPlanes.map((m, idx) => (
          <mesh key={idx} position={[m.x, m.y, m.z]} rotation={[-Math.PI / 2, 0, idx * 0.55]}>
            <planeGeometry args={[m.scale, m.scale * 0.5]} />
            <meshBasicMaterial
              map={mistTex}
              color="#7a6660"
              transparent
              opacity={0.04}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
