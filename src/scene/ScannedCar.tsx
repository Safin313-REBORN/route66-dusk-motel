import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getContactShadowTexture } from '../core/PBRTextures';

import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const CAR_URL = '/models/ferrari_hero.glb';
const DRACO_PATH = '/draco/';

// Explicit local Draco decoder callback so zero external gstatic.com requests are made!
const configureLocalDraco = (loader: unknown) => {
  const gltfLoader = loader as { setDRACOLoader?: (d: DRACOLoader) => void };
  if (gltfLoader.setDRACOLoader) {
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_PATH);
    gltfLoader.setDRACOLoader(draco);
  }
};

/**
 * Detailed 51-mesh multi-material sports coupe decoded locally via /draco/.
 * Normalizes length to 4.55m, grounds tires cleanly at y = 0, hides/neutralizes brand emblems,
 * applies muted dusk metallic paint, and lays Contact Shade beneath all 4 tires.
 */
export const ScannedCar: React.FC<{
  color?: string;
  position: [number, number, number];
  rotationY?: number;
}> = ({ color = '#6a2226', position, rotationY = 0 }) => {
  const { scene } = useGLTF(CAR_URL, false, false, configureLocalDraco);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const carObj = useMemo(() => {
    const c = scene.clone(true);
    c.updateMatrixWorld(true);

    // Measure current longest horizontal dimension and normalize to 4.55m real metric length
    const b0 = new THREE.Box3().setFromObject(c);
    const sz = new THREE.Vector3();
    b0.getSize(sz);
    const maxHoriz = Math.max(sz.x, sz.z);
    const scale = maxHoriz > 0.1 ? 4.55 / maxHoriz : 1.0;
    c.scale.setScalar(scale);
    c.updateMatrixWorld(true);

    const b1 = new THREE.Box3().setFromObject(c);
    const center = new THREE.Vector3();
    b1.getCenter(center);
    c.position.x -= center.x;
    c.position.z -= center.z;
    c.position.y -= b1.min.y;

    const paintCol = new THREE.Color(color);
    const darkMetal = new THREE.Color('#2a2e34');

    c.traverse((obj) => {
      const n = (obj.name || '').toLowerCase();
      if (n.includes('logo') || n.includes('badge') || n.includes('emblem')) {
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const matRaw = mesh.material;
        if (matRaw && !Array.isArray(matRaw) && (matRaw as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const mat = (matRaw as THREE.MeshStandardMaterial).clone();
          const mName = (mat.name || '').toLowerCase();
          if (mName.includes('body_color')) {
            mat.color.copy(paintCol);
            mat.metalness = 0.72;
            mat.roughness = 0.28;
          } else if (mName.includes('ferrari_yellow') || mName.includes('dodgerblue')) {
            mat.color.copy(darkMetal);
            mat.metalness = 0.8;
            mat.roughness = 0.35;
          }
          mesh.material = mat;
        }
      }
    });

    const wrap = new THREE.Group();
    wrap.add(c);
    return wrap;
  }, [scene, color]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Soft Contact Shade grounding all 4 tires firmly onto wet asphalt */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.38, 5.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.94} />
      </mesh>
      <primitive object={carObj} />
    </group>
  );
};
