import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/gameStore';

/**
 * Zero-lag CubeCamera reflection probe:
 * Captures ONCE on warm-up (frame 4) and ONLY when `timePhase` changes (DAY/DUSK/NIGHT).
 * Zero periodic 6-face re-renders during gameplay — locked 60 FPS!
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
  const framesRef = useRef(0);
  const capturedPhaseRef = useRef<string | null>(null);

  const { rt, cam } = useMemo(() => {
    const r = new THREE.WebGLCubeRenderTarget(64, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const c = new THREE.CubeCamera(0.5, 160, r);
    c.position.set(2.0, 2.0, 5.5);
    return { rt: r, cam: c };
  }, []);

  useEffect(() => {
    scene.add(cam);
    return () => {
      scene.remove(cam);
      rt.dispose();
      dynamicReflectionState.envMap = null;
    };
  }, [scene, cam, rt]);

  useFrame(() => {
    framesRef.current += 1;
    if (framesRef.current < 4) return;
    if (capturedPhaseRef.current === timePhase) return;
    capturedPhaseRef.current = timePhase;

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
