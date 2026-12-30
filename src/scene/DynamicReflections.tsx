import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';

/**
 * Shared live CubeCamera reflection state & subscriber registry.
 * Ping-pongs two 128px WebGLCubeRenderTargets so reflective cars/glass NEVER
 * trigger WebGL framebuffer feedback-loop warnings while reflecting the real
 * dusk sky, neon motel sign, moving highway headlights, and flickering lanterns.
 */
export const dynamicReflectionState: {
  envMap: THREE.Texture | null;
  subscribers: Set<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>;
} = {
  envMap: null,
  subscribers: new Set(),
};

export function registerDynamicReflective(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial
): () => void {
  if (dynamicReflectionState.envMap) {
    mat.envMap = dynamicReflectionState.envMap;
    mat.needsUpdate = true;
  }
  dynamicReflectionState.subscribers.add(mat);
  return () => {
    dynamicReflectionState.subscribers.delete(mat);
  };
}

export const DynamicReflections: React.FC = () => {
  const { gl, scene } = useThree();
  const timePhase = useGameStore((s) => s.timePhase);
  const timerRef = useRef(0);
  const framesRef = useRef(0);
  const capturedOnceRef = useRef(false);
  const flipRef = useRef(0);
  const prevPhaseRef = useRef(timePhase);

  const { rtA, rtB, camA, camB } = useMemo(() => {
    const opts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    };
    const a = new THREE.WebGLCubeRenderTarget(128, opts);
    const b = new THREE.WebGLCubeRenderTarget(128, opts);
    const ca = new THREE.CubeCamera(0.5, 160, a);
    const cb = new THREE.CubeCamera(0.5, 160, b);
    // Open courtyard sightline capturing dusk sky, neon motel sign, lanterns & highway
    ca.position.set(2.0, 1.85, 5.2);
    cb.position.set(2.0, 1.85, 5.2);
    return { rtA: a, rtB: b, camA: ca, camB: cb };
  }, []);

  useEffect(() => {
    scene.add(camA);
    scene.add(camB);
    return () => {
      scene.remove(camA);
      scene.remove(camB);
      rtA.dispose();
      rtB.dispose();
      dynamicReflectionState.envMap = null;
    };
  }, [scene, camA, camB, rtA, rtB]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    timerRef.current += dt;
    framesRef.current += 1;
    const phaseChanged = prevPhaseRef.current !== timePhase;
    if (phaseChanged) prevPhaseRef.current = timePhase;

    // Warm-up on frame 4, then gate by BOTH elapsed time (>= 1.2s) AND frame count (>= 40)
    // so slow GPUs / software WebGL never re-capture CubeCamera on every single frame!
    const shouldInitial = !capturedOnceRef.current && framesRef.current >= 4;
    const shouldPeriodic = capturedOnceRef.current && timerRef.current >= 1.2 && framesRef.current >= 40;
    if (!shouldInitial && !shouldPeriodic && !phaseChanged) return;

    capturedOnceRef.current = true;
    timerRef.current = 0;
    framesRef.current = 0;

    const useA = flipRef.current === 0;
    flipRef.current = useA ? 1 : 0;
    const cam = useA ? camA : camB;
    const rt = useA ? rtA : rtB;

    // Preserve previous envMap on subscribers while rendering into the inactive RT
    const prevFog = scene.fog;
    cam.update(gl, scene);
    scene.fog = prevFog;

    dynamicReflectionState.envMap = rt.texture;
    dynamicReflectionState.subscribers.forEach((mat) => {
      if (mat.envMap !== rt.texture) {
        mat.envMap = rt.texture;
      }
    });
  });

  return null;
};
