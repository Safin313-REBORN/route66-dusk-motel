import React, { useEffect, useMemo, useRef } from 'react';
import { useEnvironment, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { CLOUD_PUFF_URL } from '../core/PBRTextures';

const HDRI_DUSK_URL = '/textures/ph/skies/qwantani_dusk_2_puresky_2k.hdr';
useEnvironment.preload({ files: HDRI_DUSK_URL });

const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uHorizon;
  uniform vec3 uMid;
  uniform vec3 uZenith;
  uniform vec3 uSunDir;
  uniform float uSunGlow;
  uniform float uStarAlpha;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);
    float lowBand = smoothstep(0.0, 0.24, h);
    float highBand = smoothstep(0.18, 0.85, h);

    vec3 col = mix(uHorizon, uMid, lowBand);
    col = mix(col, uZenith, highBand);

    // Subtle setting sun glow along horizon (always guard pow base!)
    float sunAmt = max(0.0, dot(dir, normalize(uSunDir)));
    col += uHorizon * pow(max(0.0001, sunAmt), 9.0) * (0.48 * uSunGlow);
    col += vec3(1.0, 0.86, 0.68) * pow(max(0.0001, sunAmt), 80.0) * (0.75 * uSunGlow);

    // Subtle evening stars near zenith
    if (uStarAlpha > 0.01 && h > 0.16) {
      vec3 grid = floor(dir * 260.0);
      float s = hash(grid);
      float star = smoothstep(0.9965, 1.0, s) * smoothstep(0.16, 0.55, h);
      col += vec3(0.85, 0.90, 1.0) * star * uStarAlpha;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const PALETTES = {
  DAY: {
    horizon: new THREE.Color('#c8c1b2'),
    mid: new THREE.Color('#809db8'),
    zenith: new THREE.Color('#3b5f8c'),
    fog: new THREE.Color('#9ea4ac'),
    fogDensity: 0.0085,
    sunColor: new THREE.Color('#ffeed2'),
    sunInt: 2.75,
    hemiSky: new THREE.Color('#b6cfe8'),
    hemiGround: new THREE.Color('#5a5042'),
    hemiInt: 0.68,
    envInt: 0.65,
    sunGlow: 0.65,
    starAlpha: 0.0,
    sunOffset: new THREE.Vector3(-28, 30, -34),
  },
  DUSK: {
    horizon: new THREE.Color('#e07b47'),
    mid: new THREE.Color('#5e4469'),
    zenith: new THREE.Color('#131936'),
    fog: new THREE.Color('#2d2538'),
    fogDensity: 0.0125,
    sunColor: new THREE.Color('#ffaa6e'),
    sunInt: 2.25,
    hemiSky: new THREE.Color('#7488bd'),
    hemiGround: new THREE.Color('#47372d'),
    hemiInt: 0.72,
    envInt: 0.56,
    sunGlow: 1.0,
    starAlpha: 0.55,
    sunOffset: new THREE.Vector3(-34, 11, -30),
  },
  NIGHT: {
    horizon: new THREE.Color('#242b3c'),
    mid: new THREE.Color('#151b2b'),
    zenith: new THREE.Color('#090c16'),
    fog: new THREE.Color('#121622'),
    fogDensity: 0.016,
    sunColor: new THREE.Color('#8fa9cc'),
    sunInt: 1.25,
    hemiSky: new THREE.Color('#2c3d5e'),
    hemiGround: new THREE.Color('#18191f'),
    hemiInt: 0.44,
    envInt: 0.28,
    sunGlow: 0.22,
    starAlpha: 0.95,
    sunOffset: new THREE.Vector3(24, 22, -26),
  },
};

export const DuskAtmosphere: React.FC = () => {
  const { scene } = useThree();
  const envTex = useEnvironment({ files: HDRI_DUSK_URL });
  const mistTex = useTexture(CLOUD_PUFF_URL);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const mistGroupRef = useRef<THREE.Group>(null);
  const keyTarget = useMemo(() => new THREE.Object3D(), []);
  const curSunOffset = useRef(new THREE.Vector3(-34, 11, -30));

  const skyUniforms = useMemo(
    () => ({
      uHorizon: { value: PALETTES.DUSK.horizon.clone() },
      uMid: { value: PALETTES.DUSK.mid.clone() },
      uZenith: { value: PALETTES.DUSK.zenith.clone() },
      uSunDir: { value: new THREE.Vector3(-0.68, 0.2, -0.58).normalize() },
      uSunGlow: { value: 1.0 },
      uStarAlpha: { value: 0.55 },
    }),
    []
  );

  const mistPlanes = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: -36 + (i % 7) * 12 + (Math.random() - 0.5) * 4,
        y: 0.55 + (i % 3) * 0.45,
        z: 4 + Math.floor(i / 7) * 12 + (Math.random() - 0.5) * 4,
        scale: 12 + (i % 4) * 3.5,
        speed: 0.35 + (i % 3) * 0.14,
      })),
    []
  );

  useEffect(() => {
    scene.environment = envTex;
    scene.add(keyTarget);
    if (keyLightRef.current) keyLightRef.current.target = keyTarget;
    return () => {
      scene.remove(keyTarget);
    };
  }, [scene, envTex, keyTarget]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const k = 1 - Math.exp(-3.2 * dt);
    const phase = useGameStore.getState().timePhase;
    const p = PALETTES[phase];
    const event = useGameStore.getState().activeEvent;
    const stormDim = event === 'power_outage' ? 0.58 : 1.0;

    skyUniforms.uHorizon.value.lerp(p.horizon, k);
    skyUniforms.uMid.value.lerp(p.mid, k);
    skyUniforms.uZenith.value.lerp(p.zenith, k);
    skyUniforms.uSunGlow.value += (p.sunGlow - skyUniforms.uSunGlow.value) * k;
    skyUniforms.uStarAlpha.value += (p.starAlpha - skyUniforms.uStarAlpha.value) * k;

    curSunOffset.current.lerp(p.sunOffset, k);
    skyUniforms.uSunDir.value.copy(curSunOffset.current).normalize();

    scene.environmentIntensity += (p.envInt * stormDim - scene.environmentIntensity) * k;

    if (fogRef.current) {
      fogRef.current.color.lerp(p.fog, k);
      const tDens = event === 'route66_storm' ? p.fogDensity * 1.45 : p.fogDensity;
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
        ch.position.x = -42 + ((m.x + 42 + t * m.speed * 1.4) % 84);
      }
    }
  });

  return (
    <group>
      <fogExp2 ref={fogRef} attach="fog" args={['#2d2538', 0.0135]} />

      {/* Custom Twilight Sky Dome */}
      <mesh scale={190} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 20]} />
        <shaderMaterial
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
          uniforms={skyUniforms}
          side={THREE.BackSide}
          depthWrite={false}
        />
      </mesh>

      <hemisphereLight ref={hemiRef} args={['#6476a6', '#362922', 0.52]} />

      {/* One strong directional dusk sun casting crisp texel-snapped soft shadows */}
      <directionalLight
        ref={keyLightRef}
        position={[-34, 11, -30]}
        intensity={2.15}
        color="#ffaa6e"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-camera-near={2}
        shadow-camera-far={120}
      />

      {/* Low-lying drifting volumetric mist layers */}
      <group ref={mistGroupRef}>
        {mistPlanes.map((m, idx) => (
          <mesh key={idx} position={[m.x, m.y, m.z]} rotation={[-Math.PI / 2, 0, idx * 0.6]}>
            <planeGeometry args={[m.scale, m.scale * 0.55]} />
            <meshBasicMaterial
              map={mistTex}
              color="#7a6d85"
              transparent
              opacity={0.08}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};
