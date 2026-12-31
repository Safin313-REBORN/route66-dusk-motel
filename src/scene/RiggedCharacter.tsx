import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getContactShadowTexture } from '../core/PBRTextures';

// Route ALL Draco decoding strictly through local /draco/ (zero gstatic.com fetches!)
useGLTF.setDecoderPath('/draco/');

export type HumanId =
  | 'ryan_smart'
  | 'andre_casual'
  | 'emma_casual'
  | 'carlos_casual'
  | 'james_formal';

export type HumanAction = 'Idle' | 'Walk' | 'Wave' | 'Talk';

// Preload core player model immediately; side-character NPCs stream cleanly via Suspense
useGLTF.preload('/models/humans/ryan_smart.glb', '/draco/');

// Choose ONE clean non-overlapping outfit per Rocketbox character (hides all duplicate Z-fighting layers!)
type OutfitChoice = 'original' | 'formal' | 'shirt' | 'tee';
const CHARACTER_OUTFIT: Record<HumanId, { outfit: OutfitChoice; topTint?: string; pantsTint?: string }> = {
  ryan_smart: { outfit: 'shirt', topTint: '#364454', pantsTint: '#232830' },
  andre_casual: { outfit: 'original' },
  emma_casual: { outfit: 'tee', topTint: '#596b62', pantsTint: '#2b2d34' },
  carlos_casual: { outfit: 'original' },
  james_formal: { outfit: 'shirt', topTint: '#242933', pantsTint: '#1a1d24' },
};

const _vtx = new THREE.Vector3();

function computeVisibleMinMaxY(root: THREE.Object3D): { minY: number; height: number } {
  root.updateMatrixWorld(true);
  let minY = Infinity;
  let maxY = -Infinity;
  root.traverse((obj) => {
    if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const pos = mesh.geometry?.attributes?.position;
    if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    const mw = mesh.matrixWorld;
    // Sample vertices (stride 1 for small, up to 4 for dense meshes) for fast exact grounding
    const step = pos.count > 4000 ? 4 : 1;
    for (let i = 0; i < pos.count; i += step) {
      _vtx.fromBufferAttribute(pos, i).applyMatrix4(mw);
      if (_vtx.y < minY) minY = _vtx.y;
      if (_vtx.y > maxY) maxY = _vtx.y;
    }
  });
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return { minY: 0, height: 1.75 };
  }
  return { minY, height: Math.max(0.25, maxY - minY) };
}

function applyCleanOutfit(root: THREE.Object3D, human: HumanId) {
  const cfg = CHARACTER_OUTFIT[human];
  const seenBody = new Set<string>();
  const seenShoes = { count: 0 };

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const matRaw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = ((matRaw as THREE.Material)?.name || '').toLowerCase();

    // Always keep head & hair/eyelash opacity
    if (matName.includes('_head') || matName.includes('_opacity')) {
      mesh.visible = true;
      return;
    }

    // Hide all alternate swappable outfit layers except the chosen one!
    const isFormal = matName.includes('outfit_formal') || matName.includes('skin_formal');
    const isShirt = matName.includes('top_shirt') || matName.includes('skin_shirt');
    const isTee = matName.includes('top_tee') || matName.includes('skin_tee');
    const isTrousers = matName.includes('trousers');
    const isShoes = matName.includes('shoes');
    const isBody = matName.includes('_body');

    if (cfg.outfit === 'original') {
      if (isFormal || isShirt || isTee || isTrousers) {
        mesh.visible = false;
        return;
      }
      if (isShoes) {
        seenShoes.count++;
        mesh.visible = seenShoes.count === 1;
        return;
      }
      if (isBody) {
        const keep = !seenBody.has(matName);
        seenBody.add(matName);
        mesh.visible = keep;
        return;
      }
    } else if (cfg.outfit === 'shirt' || cfg.outfit === 'tee') {
      if (isFormal) {
        mesh.visible = false;
        return;
      }
      if (isShirt) {
        mesh.visible = cfg.outfit === 'shirt';
      } else if (isTee) {
        mesh.visible = cfg.outfit === 'tee';
      } else if (isBody) {
        mesh.visible = false;
        return;
      } else if (isShoes) {
        seenShoes.count++;
        mesh.visible = seenShoes.count === 1;
      } else if (isTrousers) {
        mesh.visible = true;
      }
      if (mesh.visible && matRaw && (matRaw as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const clonedMat = (matRaw as THREE.MeshStandardMaterial).clone();
        if (isShirt && cfg.topTint && matName.includes('top_')) clonedMat.color.set(cfg.topTint);
        if (isTee && cfg.topTint && matName.includes('top_')) clonedMat.color.set(cfg.topTint);
        if (isTrousers && cfg.pantsTint) clonedMat.color.set(cfg.pantsTint);
        clonedMat.roughness = Math.max(0.75, clonedMat.roughness);
        mesh.material = clonedMat;
      }
    } else if (cfg.outfit === 'formal') {
      if (isShirt || isTee || isTrousers || isBody) {
        mesh.visible = false;
        return;
      }
      if (isShoes) {
        seenShoes.count++;
        mesh.visible = seenShoes.count === 1;
      }
      mesh.visible = isFormal || isShoes;
    }
  });
}

function normalizeRocketbox(root: THREE.Object3D, human: HumanId, targetHeight: number) {
  applyCleanOutfit(root, human);
  // First measure visible mesh bounds (excludes hidden outfit layers that skew Box3!)
  const m0 = computeVisibleMinMaxY(root);
  const raw = m0.height > 0.25 && m0.height < 10 ? targetHeight / m0.height : 1.0;
  const s = Math.max(0.55, Math.min(1.45, raw));
  root.scale.setScalar(s);
  const m1 = computeVisibleMinMaxY(root);
  // Lift soles cleanly onto y = 0.015 so shoes never sink/Z-fight into concrete sidewalks!
  if (Number.isFinite(m1.minY) && Math.abs(m1.minY) < 4) {
    root.position.y = -m1.minY + 0.015;
  }
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = m.visible;
      m.receiveShadow = m.visible;
    }
  });
}

interface CachedBones {
  spine: THREE.Bone | null;
  spine1: THREE.Bone | null;
  neck: THREE.Bone | null;
  head: THREE.Bone | null;
}

/**
 * Photorealistic Microsoft Rocketbox Human (MIT License) with native motion-captured
 * Idle, Walk, Wave, and Talk animations + Real-Life procedural breathing, sprint lean,
 * turn banking, living head-look, smooth 0.22s crossfading & exact ground contact.
 */
export const RiggedCharacter: React.FC<{
  human: HumanId;
  position?: [number, number, number];
  rotationY?: number;
  targetHeight?: number;
  getSpeed?: () => number;
  getSprinting?: () => boolean;
  getAction?: () => HumanAction;
  getTurnRate?: () => number;
  getLookYawOffset?: () => number;
  phaseOffset?: number;
}> = ({
  human,
  position = [0, 0, 0],
  rotationY = 0,
  targetHeight = 1.76,
  getSpeed,
  getSprinting,
  getAction,
  getTurnRate,
  getLookYawOffset,
  phaseOffset = 0,
}) => {
  const { scene, animations } = useGLTF(`/models/humans/${human}.glb`, '/draco/');
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  const curActionRef = useRef<HumanAction>('Idle');
  const lifeTimeRef = useRef(phaseOffset * 1.7);
  const smoothLookRef = useRef(0);
  const smoothBankRef = useRef(0);
  const smoothLeanRef = useRef(0);

  const { cloned, mixer, actions, bones } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    normalizeRocketbox(c, human, targetHeight);

    const boneRefs: CachedBones = { spine: null, spine1: null, neck: null, head: null };
    c.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const n = obj.name.toLowerCase();
        if (!boneRefs.spine && n.endsWith(':spine')) boneRefs.spine = obj as THREE.Bone;
        else if (!boneRefs.spine1 && (n.endsWith(':spine1') || n.endsWith(':spine2'))) boneRefs.spine1 = obj as THREE.Bone;
        else if (!boneRefs.neck && n.endsWith(':neck')) boneRefs.neck = obj as THREE.Bone;
        else if (!boneRefs.head && n.endsWith(':head')) boneRefs.head = obj as THREE.Bone;
      }
    });

    const m = new THREE.AnimationMixer(c);
    const map: Partial<Record<HumanAction, THREE.AnimationAction>> = {};
    for (const clip of animations) {
      const nm = clip.name;
      if (nm === 'Idle' || nm === 'Walk' || nm === 'Wave' || nm === 'Talk') {
        map[nm] = m.clipAction(clip);
      }
    }

    const start = map.Idle ?? map.Walk;
    if (start) {
      start.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      m.update(0.05 + (phaseOffset % 1.0) * 0.65);
    }

    return { cloned: c, mixer: m, actions: map, bones: boneRefs };
  }, [scene, animations, human, targetHeight, phaseOffset]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    lifeTimeRef.current += dt;
    const speed = getSpeed ? getSpeed() : 0;
    const sprinting = getSprinting ? getSprinting() : false;

    let wanted: HumanAction = getAction ? getAction() : 'Idle';
    if (speed > 0.2) wanted = 'Walk';

    if (wanted !== curActionRef.current) {
      const next = actions[wanted] ?? actions.Idle ?? actions.Walk;
      const prev = actions[curActionRef.current];
      if (next && next !== prev) {
        if (prev) prev.fadeOut(0.22);
        next.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.22).play();
        curActionRef.current = wanted;
      }
    }

    const active = actions[curActionRef.current];
    if (active) {
      if (curActionRef.current === 'Walk') {
        active.timeScale = sprinting
          ? Math.max(1.25, Math.min(1.85, speed / 3.6))
          : Math.max(0.65, Math.min(1.35, speed / 1.55));
      } else {
        active.timeScale = 1.0;
      }
    }

    mixer.update(dt);

    // Real-Life Procedural Human Life Layer (additive post-mixer bone nuances)
    const t = lifeTimeRef.current;
    const targetLean = speed > 0.25 ? (sprinting ? 0.11 : 0.04) * Math.min(1, speed / 3.4) : 0;
    const rawTurn = getTurnRate ? getTurnRate() : 0;
    const targetBank = speed > 0.35 ? Math.max(-0.11, Math.min(0.11, rawTurn * 0.075)) : 0;
    const rawLook = getLookYawOffset ? getLookYawOffset() : 0;
    const targetLook = Math.max(-0.42, Math.min(0.42, rawLook));

    smoothLeanRef.current += (targetLean - smoothLeanRef.current) * Math.min(1, dt * 8);
    smoothBankRef.current += (targetBank - smoothBankRef.current) * Math.min(1, dt * 9);
    smoothLookRef.current += (targetLook - smoothLookRef.current) * Math.min(1, dt * 6);

    if (bones.spine) {
      bones.spine.rotation.x += smoothLeanRef.current;
      bones.spine.rotation.z += smoothBankRef.current;
    }
    if (bones.spine1) {
      // Gentle living breathing rhythm
      bones.spine1.rotation.x += Math.sin(t * 2.1) * 0.018;
    }
    if (bones.neck) {
      bones.neck.rotation.y += smoothLookRef.current * 0.4;
    }
    if (bones.head) {
      bones.head.rotation.y += smoothLookRef.current * 0.6;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.82} />
      </mesh>
      <primitive object={cloned} />
    </group>
  );
};
