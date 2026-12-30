import React, { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { getContactShadowTexture } from '../core/PBRTextures';
import { createClearcoatFlakeMaterial } from './AdvancedShaders';
import { dynamicReflectionState, registerDynamicReflective } from './DynamicReflections';

// Route ALL Draco decoding strictly through local /draco/ (zero gstatic.com requests!)
useGLTF.setDecoderPath('/draco/');

export type RealCarModel = 'ferrari' | 'porsche' | 'suv' | 'concept';

const CAR_SPECS: Record<
  RealCarModel,
  { url: string; length: number; yawOffset: number; tintSlots: string[] }
> = {
  ferrari: {
    url: '/models/ferrari_hero.glb',
    length: 4.55,
    yawOffset: 0,
    tintSlots: ['body_color'],
  },
  porsche: {
    url: '/models/cars/porsche.glb',
    length: 4.52,
    yawOffset: 0,
    tintSlots: ['paint', 'body', 'car_paint', 'carpaint', 'exterior'],
  },
  suv: {
    url: '/models/cars/suv_everest.glb',
    length: 4.82,
    yawOffset: 0,
    tintSlots: ['paint', 'body', 'car_paint', 'metal', 'exterior'],
  },
  concept: {
    url: '/models/cars/car_concept.glb',
    length: 4.65,
    yawOffset: 0,
    tintSlots: ['paint', 'body', 'car_paint', 'exterior'],
  },
};

useGLTF.preload(CAR_SPECS.ferrari.url, '/draco/');
useGLTF.preload(CAR_SPECS.porsche.url, '/draco/');
useGLTF.preload(CAR_SPECS.suv.url, '/draco/');
useGLTF.preload(CAR_SPECS.concept.url, '/draco/');

const HELPER_NAME_RE = /plane|shadow|logo|badge|emblem/i;
const _vtx = new THREE.Vector3();

/**
 * Computes exact world-space bounds from actual transformed geometry vertices
 * instead of Box3.expandByObject(), which inflates rotated wheel/body AABBs.
 */
function computeExactVertexBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const visit = (obj: THREE.Object3D) => {
    if (!obj.visible) return;
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const pos = mesh.geometry?.attributes?.position;
      if (pos) {
        mesh.updateWorldMatrix(true, false);
        const mw = mesh.matrixWorld;
        for (let i = 0; i < pos.count; i++) {
          _vtx.fromBufferAttribute(pos, i).applyMatrix4(mw);
          box.expandByPoint(_vtx);
        }
      }
    }
    for (let i = 0; i < obj.children.length; i++) {
      visit(obj.children[i]);
    }
  };
  visit(root);
  return box;
}

/**
 * Multi-model Real Sculpted 3D Vehicle renderer (zero toy/extruded sedans!).
 * Normalizes metric length, grounds tires cleanly at y = 0, applies automotive
 * Clearcoat Flake Paint + live CubeCamera reflections, and optional headlights/taillights.
 */
export const RealCar: React.FC<{
  model: RealCarModel;
  color?: string;
  position: [number, number, number];
  rotationY?: number;
  headlightsOn?: boolean;
}> = ({ model, color = '#6b2328', position, rotationY = 0, headlightsOn = false }) => {
  const spec = CAR_SPECS[model];
  const { scene } = useGLTF(spec.url, '/draco/');
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const { carObj, trackedMats, boxSize } = useMemo(() => {
    const c = scene.clone(true);
    c.updateMatrixWorld(true);

    // Hide embedded export shadow/helper planes (GLTFLoader strips dots from names!)
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && HELPER_NAME_RE.test(obj.name || '')) {
        obj.visible = false;
      }
    });

    // Align car's longest axis along Z (forward/back) using exact vertex bounds!
    const b0 = computeExactVertexBounds(c);
    const sz = new THREE.Vector3();
    b0.getSize(sz);
    if (sz.x > sz.z * 1.15) {
      c.rotation.y += Math.PI / 2;
    }

    const bRot = computeExactVertexBounds(c);
    bRot.getSize(sz);
    const scale = sz.z > 0.01 ? spec.length / sz.z : 1.0;
    c.scale.setScalar(scale);

    // Measure strictly visible car vertices in world space so tires kiss y = 0.00!
    const b1 = computeExactVertexBounds(c);
    const center = new THREE.Vector3();
    const finalSize = new THREE.Vector3();
    b1.getCenter(center);
    b1.getSize(finalSize);
    c.position.x -= center.x;
    c.position.z -= center.z;
    c.position.y -= b1.min.y;

    const darkMetal = new THREE.Color('#2a2e34');
    const created: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [];

    c.traverse((obj) => {
      if (!obj.visible) return;
      if (HELPER_NAME_RE.test(obj.name || '')) {
        obj.visible = false;
        return;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const matRaw = mesh.material;
        if (
          matRaw &&
          !Array.isArray(matRaw) &&
          (matRaw as THREE.MeshStandardMaterial).isMeshStandardMaterial
        ) {
          const orig = matRaw as THREE.MeshStandardMaterial;
          const mName = `${orig.name || ''} ${mesh.name || ''}`.toLowerCase();
          const isPaintSlot = spec.tintSlots.some((slot) => mName.includes(slot));
          const isExcluded =
            mName.includes('glass') ||
            mName.includes('window') ||
            mName.includes('tire') ||
            mName.includes('tyre') ||
            mName.includes('rubber') ||
            mName.includes('wheel') ||
            mName.includes('rim') ||
            mName.includes('chrome') ||
            mName.includes('brake') ||
            mName.includes('interior') ||
            mName.includes('seat') ||
            mName.includes('light') ||
            mName.includes('lamp');

          if (isPaintSlot && !isExcluded) {
            const flakeMat = createClearcoatFlakeMaterial(color, dynamicReflectionState.envMap, {
              metalness: 0.76,
              roughness: 0.24,
              flakeScale: 120.0,
              flakeStrength: 0.16,
            });
            created.push(flakeMat);
            mesh.material = flakeMat;
          } else {
            const mat = orig.clone();
            if (mName.includes('ferrari_yellow') || mName.includes('dodgerblue')) {
              mat.color.copy(darkMetal);
              mat.metalness = 0.8;
              mat.roughness = 0.35;
            } else if (
              mName.includes('glass') ||
              mName.includes('window') ||
              mName.includes('chrome')
            ) {
              mat.envMap = dynamicReflectionState.envMap;
              mat.envMapIntensity = 1.25;
              created.push(mat);
            }
            mesh.material = mat;
          }
        }
      }
    });

    const wrap = new THREE.Group();
    wrap.add(c);
    if (spec.yawOffset) wrap.rotation.y = spec.yawOffset;
    return { carObj: wrap, trackedMats: created, boxSize: finalSize };
  }, [scene, color, spec]);

  useEffect(() => {
    const unsubs = trackedMats.map((m) => registerDynamicReflective(m));
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [trackedMats]);

  const halfL = boxSize.z * 0.49;
  const lightW = Math.min(0.75, boxSize.x * 0.34);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[Math.max(2.15, boxSize.x * 1.15), boxSize.z * 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.92} />
      </mesh>
      <primitive object={carObj} />
      {headlightsOn && (
        <>
          {[-lightW, lightW].map((lx, i) => (
            <mesh key={`h${i}`} position={[lx, 0.66, halfL]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshStandardMaterial color="#fff3da" emissive="#ffd18c" emissiveIntensity={3.2} />
            </mesh>
          ))}
          {[-lightW, lightW].map((lx, i) => (
            <mesh key={`t${i}`} position={[lx, 0.72, -halfL]}>
              <boxGeometry args={[0.26, 0.09, 0.05]} />
              <meshStandardMaterial color="#9e1e1e" emissive="#ff2a24" emissiveIntensity={2.8} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
};

// Backwards-compatible alias for any import expecting ScannedCar
export const ScannedCar: React.FC<{
  color?: string;
  position: [number, number, number];
  rotationY?: number;
}> = (props) => <RealCar model="ferrari" {...props} />;
