import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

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
  | 'drawer_cabinet';

const MODEL_LIST: PHModelName[] = [
  'street_lamp_01',
  'concrete_road_barrier',
  'Barrel_01',
  'utility_box_01',
  'exterior_aircon_unit',
  'boulder_01',
  'shrub_02',
  'trashbag',
  'cardboard_box_01',
  'wooden_crate_01',
  'metal_trash_can',
  'metal_stool_01',
  'modular_chainlink_fence',
  'old_tyre',
  'fire_hydrant',
  'propane_tank',
  'water_manhole_cover',
  'security_light',
  'dead_tree_trunk',
  'metal_office_desk',
  'drawer_cabinet',
];

MODEL_LIST.forEach((m) => useGLTF.preload(`/models/ph/${m}/${m}.gltf`));

interface PropProps {
  name: PHModelName;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export const PHProp: React.FC<PropProps> = ({
  name,
  position,
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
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
      }
    });
    const wrapper = new THREE.Group();
    c.position.y = offsetY;
    wrapper.add(c);
    return wrapper;
  }, [scene, castShadow, receiveShadow]);

  return <primitive object={cloned} position={position} rotation={rotation} scale={scale} />;
};
