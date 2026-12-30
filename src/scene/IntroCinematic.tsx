import React, { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { INTRO_SHOTS } from '../data/motelData';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import { ClassicSedan } from './FurnitureAndProps';

/**
 * Real-time 30-second 3D Opening Cinematic Movie ("New Game").
 * Shot 1: Low tracking approach along wet Route 66 at dusk.
 * Shot 2: Neon motel sign reveal ("SUNSET MOTEL — VA_ANCY") over wet puddles.
 * Shot 3: Player's sedan pulls into Bay 1, ending seamlessly outside Reception!
 */
export const IntroCinematic: React.FC = () => {
  const { camera } = useThree();
  const screen = useGameStore((s) => s.screen);
  const carRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);
  const lastUiRef = useRef(0);
  const _pos = useMemo(() => new THREE.Vector3(), []);
  const _look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    const st = useGameStore.getState();
    if (st.screen !== 'intro') {
      timeRef.current = 0;
      return;
    }

    const dt = Math.min(0.05, rawDt);
    timeRef.current += dt;
    inputState.simTime += dt;
    const t = timeRef.current;

    if (t >= 30) {
      inputState.playerPos.set(-13.0, 0, -0.5);
      inputState.playerYaw = Math.PI;
      inputState.cameraYaw = 0;
      inputState.cameraPitch = 0.22;
      st.finishIntro();
      return;
    }

    // Throttle React intro subtitle updates cleanly (~10Hz)
    if (t - lastUiRef.current >= 0.12) {
      lastUiRef.current = t;
      st.setIntroTime(t);
    }

    const shot = INTRO_SHOTS.find((s) => t >= s.start && t < s.end) ?? INTRO_SHOTS[INTRO_SHOTS.length - 1];
    const u = Math.max(0, Math.min(1, (t - shot.start) / (shot.end - shot.start)));
    const smooth = u * u * (3 - 2 * u);

    _pos.set(
      THREE.MathUtils.lerp(shot.camStart[0], shot.camEnd[0], smooth),
      THREE.MathUtils.lerp(shot.camStart[1], shot.camEnd[1], smooth),
      THREE.MathUtils.lerp(shot.camStart[2], shot.camEnd[2], smooth)
    );
    _look.set(
      THREE.MathUtils.lerp(shot.lookStart[0], shot.lookEnd[0], smooth),
      THREE.MathUtils.lerp(shot.lookStart[1], shot.lookEnd[1], smooth),
      THREE.MathUtils.lerp(shot.lookStart[2], shot.lookEnd[2], smooth)
    );
    camera.position.copy(_pos);
    camera.lookAt(_look);

    // Animate player's arriving car rolling off Route 66 into the motel courtyard
    if (carRef.current) {
      if (t < 18) {
        const p = Math.min(1, t / 18);
        carRef.current.position.set(THREE.MathUtils.lerp(-46, -15.5, p), 0, THREE.MathUtils.lerp(22.2, 17.5, p * p));
        carRef.current.rotation.y = Math.PI * 0.5 - p * 0.35;
      } else {
        const p = Math.min(1, (t - 18) / 8.5);
        const ease = 1 - Math.pow(1 - p, 2);
        carRef.current.position.set(THREE.MathUtils.lerp(-15.5, -14.2, ease), 0, THREE.MathUtils.lerp(17.5, 3.2, ease));
        carRef.current.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.5 - 0.35, Math.PI * 0.92, ease);
      }
    }
  });

  if (screen !== 'intro') return null;

  return (
    <group ref={carRef} position={[-46, 0, 22.2]} rotation={[0, Math.PI / 2, 0]}>
      <ClassicSedan color="#39444d" position={[0, 0, 0]} rotationY={0} headlightsOn />
    </group>
  );
};
