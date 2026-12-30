import React, { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getContactShadowTexture } from '../core/PBRTextures';
import { createClearcoatFlakeMaterial } from './AdvancedShaders';
import { dynamicReflectionState, registerDynamicReflective } from './DynamicReflections';

const CAR_URL = '/models/ferrari_hero.glb';
const DRACO_PATH = '/draco/';

// Route ALL Drei useGLTF Draco decoding strictly through local /draco/ (zero gstatic.com requests!)
useGLTF.setDecoderPath(DRACO_PATH);

/**
 * Detailed 51-mesh multi-material sports coupe decoded locally via /draco/.
 * Normalizes length to 4.55m, grounds tires cleanly at y = 0, hides/neutralizes brand emblems,
 * applies Clearcoat Metallic Flake Paint reflecting the live CubeCamera courtyard,
 * and lays Contact Shade beneath all 4 tires.
 */
export const ScannedCar: React.FC<{
  color?: string;
  position: [number, number, number];
  rotationY?: number;
}> = ({ color = '#6a2226', position, rotationY = 0 }) => {
  const { scene } = useGLTF(CAR_URL, DRACO_PATH);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const { carObj, flakeMats } = useMemo(() => {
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

    const darkMetal = new THREE.Color('#2a2e34');
    const createdFlakeMats: THREE.MeshPhysicalMaterial[] = [];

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
          const mName = ((matRaw as THREE.MeshStandardMaterial).name || '').toLowerCase();
          if (mName.includes('body_color')) {
            const flakeMat = createClearcoatFlakeMaterial(color, dynamicReflectionState.envMap, {
              metalness: 0.78,
              roughness: 0.24,
              flakeScale: 115.0,
              flakeStrength: 0.2,
            });
            createdFlakeMats.push(flakeMat);
            mesh.material = flakeMat;
          } else {
            const mat = (matRaw as THREE.MeshStandardMaterial).clone();
            if (mName.includes('ferrari_yellow') || mName.includes('dodgerblue')) {
              mat.color.copy(darkMetal);
              mat.metalness = 0.8;
              mat.roughness = 0.35;
            } else if (mName.includes('glass') || mName.includes('chrome')) {
              mat.envMap = dynamicReflectionState.envMap;
              mat.envMapIntensity = 1.5;
              createdFlakeMats.push(mat as unknown as THREE.MeshPhysicalMaterial);
            }
            mesh.material = mat;
          }
        }
      }
    });

    const wrap = new THREE.Group();
    wrap.add(c);
    return { carObj: wrap, flakeMats: createdFlakeMats };
  }, [scene, color]);

  useEffect(() => {
    const unsubs = flakeMats.map((m) => registerDynamicReflective(m));
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [flakeMats]);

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
