import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { applyLeafTranslucency, sharedSunDir } from './AdvancedShaders';

export type PHModelName =
  | 'street_lamp_01'
  | 'concrete_road_barrier'
  | 'Barrel_01'
  | 'utility_box_01'
  | 'exterior_aircon_unit'
  | 'boulder_01'
  | 'shrub_02'
  | 'trashbag'
  | 'cardboard_box_01'
  | 'wooden_crate_01'
  | 'metal_trash_can'
  | 'metal_stool_01'
  | 'modular_chainlink_fence'
  | 'old_tyre'
  | 'fire_hydrant'
  | 'propane_tank'
  | 'water_manhole_cover'
  | 'security_light'
  | 'dead_tree_trunk'
  | 'metal_office_desk'
  | 'drawer_cabinet'
  | 'covered_car'
  | 'quiver_tree_02'
  | 'dead_quiver_trunk'
  | 'shrub_03'
  | 'shrub_04'
  | 'namaqualand_boulder_02'
  | 'rock_07'
  | 'rock_face_01'
  | 'Television_01'
  | 'Lantern_01'
  | 'WetFloorSign_01'
  | 'ArmChair_01'
  | 'Sofa_01'
  | 'CashRegister_01'
  | 'vintage_oil_lamp'
  | 'ClassicNightstand_01';

// Only preload core immediate courtyard props — all other scanned models stream cleanly via Suspense without spiking initial VRAM!
const CORE_PRELOAD: PHModelName[] = [
  'street_lamp_01',
  'Lantern_01',
  'covered_car',
  'quiver_tree_02',
  'namaqualand_boulder_02',
  'trashbag',
  'WetFloorSign_01',
];

CORE_PRELOAD.forEach((m) => useGLTF.preload(`/models/ph/${m}/${m}.gltf`));

interface PropProps {
  name: PHModelName;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  enableTranslucency?: boolean;
}

export const PHProp: React.FC<PropProps> = ({
  name,
  position,
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  enableTranslucency = false,
}) => {
  const { scene } = useGLTF(`/models/ph/${name}/${name}.gltf`);

  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c);
    const offsetY = Number.isFinite(box.min.y) ? -box.min.y : 0;
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        if (
          enableTranslucency &&
          m.material &&
          !Array.isArray(m.material) &&
          (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial
        ) {
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          const mName = (mat.name || '').toLowerCase();
          const oName = (m.name || '').toLowerCase();
          // Apply backlit subsurface scattering primarily to leaves/fronds/foliage
          if (
            mName.includes('leaf') ||
            mName.includes('foliage') ||
            mName.includes('shrub') ||
            mName.includes('bush') ||
            mName.includes('branch') ||
            oName.includes('leaf') ||
            oName.includes('foliage') ||
            name.startsWith('shrub_')
          ) {
            applyLeafTranslucency(mat, sharedSunDir, '#e09a44', 0.62);
          }
          m.material = mat;
        }
      }
    });
    const wrapper = new THREE.Group();
    c.position.y = offsetY;
    wrapper.add(c);
    return wrapper;
  }, [scene, castShadow, receiveShadow, enableTranslucency, name]);

  return <primitive object={cloned} position={position} rotation={rotation} scale={scale} />;
};
