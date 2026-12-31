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

// Choose ONE clean non-overlapping outfit per Rocketbox character
type OutfitChoice = 'original' | 'formal' | 'shirt' | 'tee';
const CHARACTER_OUTFIT: Record<HumanId, { outfit: OutfitChoice; topTint?: string; pantsTint?: string }> = {
  ryan_smart: { outfit: 'shirt', topTint: '#364454', pantsTint: '#232830' },
  andre_casual: { outfit: 'original' },
  emma_casual: { outfit: 'tee', topTint: '#596b62', pantsTint: '#2b2d34' },
  carlos_casual: { outfit: 'original' },
  james_formal: { outfit: 'shirt', topTint: '#242933', pantsTint: '#1a1d24' },
};

const OUTFIT_KEEP_NODES: Record<OutfitChoice, Set<string>> = {
  original: new Set(['body', 'hair', 'outfit_original', 'skin_original', 'shoes']),
  shirt: new Set(['body', 'hair', 'top_shirt', 'skin_shirt', 'trousers', 'shoes']),
  tee: new Set(['body', 'hair', 'top_tee', 'skin_tee', 'trousers', 'shoes']),
  formal: new Set(['body', 'hair', 'outfit_formal', 'skin_formal', 'shoes']),
};

const ALL_OUTFIT_NODES = new Set([
  'body',
  'hair',
  'outfit_original',
  'skin_original',
  'outfit_formal',
  'skin_formal',
  'top_shirt',
  'skin_shirt',
  'top_tee',
  'skin_tee',
  'trousers',
  'shoes',
]);

function resolveOutfitNodeKey(obj: THREE.Object3D): string | null {
  const n1 = (obj.name || '').toLowerCase();
  if (ALL_OUTFIT_NODES.has(n1)) return n1;
  const n2 = (obj.parent?.name || '').toLowerCase();
  if (ALL_OUTFIT_NODES.has(n2)) return n2;
  // Handle possible GLTFLoader suffixes like "Skin_shirt_1"
  for (const key of ALL_OUTFIT_NODES) {
    if (n1.startsWith(key + '_') || n1.startsWith(key + '.') || n2.startsWith(key + '_') || n2.startsWith(key + '.')) {
      return key;
    }
  }
  return null;
}

/**
 * Filter strictly by NODE name (never material name), because Rocketbox GLBs share
 * material names across unrelated meshes (e.g. Skin_shirt hands use material 'Shoes',
 * and Emma's Shoes use material 'f001_body').
 */
function applyCleanOutfit(root: THREE.Object3D, human: HumanId) {
  const cfg = CHARACTER_OUTFIT[human];
  const keepSet = OUTFIT_KEEP_NODES[cfg.outfit];

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const key = resolveOutfitNodeKey(mesh);

    if (!key) {
      // Unknown helper mesh: keep visible safely
      mesh.visible = true;
      mesh.frustumCulled = false;
      return;
    }

    const keep = keepSet.has(key);
    mesh.visible = keep;
    if (!keep) return;

    // Never frustum-cull skinned meshes (prevents edge popping during animation)
    mesh.frustumCulled = false;

    const matRaw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (matRaw && (matRaw as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      if (key === 'top_shirt' || key === 'top_tee' || key === 'trousers') {
        const clonedMat = (matRaw as THREE.MeshStandardMaterial).clone();
        if ((key === 'top_shirt' || key === 'top_tee') && cfg.topTint) {
          clonedMat.color.set(cfg.topTint);
        }
        if (key === 'trousers' && cfg.pantsTint) {
          clonedMat.color.set(cfg.pantsTint);
        }
        clonedMat.roughness = Math.max(0.76, clonedMat.roughness);
        mesh.material = clonedMat;
      }
    }
  });
}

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

function normalizeRocketbox(root: THREE.Object3D, human: HumanId, targetHeight: number): number {
  applyCleanOutfit(root, human);
  const m0 = computeVisibleMinMaxY(root);
  const raw = m0.height > 0.25 && m0.height < 10 ? targetHeight / m0.height : 1.0;
  const s = Math.max(0.55, Math.min(1.45, raw));
  root.scale.setScalar(s);
  const m1 = computeVisibleMinMaxY(root);
  if (Number.isFinite(m1.minY) && Math.abs(m1.minY) < 4) {
    root.position.y = -m1.minY + 0.012;
  }
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = m.visible;
      m.receiveShadow = m.visible;
    }
  });
  return s;
}

/**
 * Strips horizontal X/Z root motion from mixamorig:Hips.position while preserving
 * natural vertical hip bob (Y), preventing 1.21m–1.45m loop teleporting off colliders!
 */
function stripRootMotion(srcClip: THREE.AnimationClip): { clip: THREE.AnimationClip; nativeStrideSpeed: number } {
  const c = srcClip.clone();
  let nativeStrideSpeed = 1.05;

  for (let i = 0; i < c.tracks.length; i++) {
    const t = c.tracks[i];
    const tn = t.name.toLowerCase();
    if (tn.includes('hips') && tn.endsWith('.position')) {
      const v = t.values;
      const count = Math.floor(v.length / 3);
      if (count >= 2) {
        const dx = v[(count - 1) * 3] - v[0];
        const dz = v[(count - 1) * 3 + 2] - v[2];
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          nativeStrideSpeed = dist / Math.max(0.1, c.duration);
        }
        const stripped = new Float32Array(v.length);
        for (let k = 0; k < count; k++) {
          stripped[k * 3] = 0; // lock X in-place
          stripped[k * 3 + 1] = v[k * 3 + 1]; // preserve natural vertical step bob
          stripped[k * 3 + 2] = 0; // lock Z in-place (zero 1.21m–1.45m teleport!)
        }
        t.values = stripped;
      }
    }
  }

  return { clip: c, nativeStrideSpeed };
}

interface CachedBones {
  spine: THREE.Bone | null;
  spine1: THREE.Bone | null;
  neck: THREE.Bone | null;
  head: THREE.Bone | null;
}

/**
 * Photorealistic Microsoft Rocketbox Human (MIT License) with in-place motion-captured
 * Idle, Walk, Wave, and Talk animations, full hands & shoes restored, exact stride-matched
 * timeScale (zero foot sliding), heel-strike footstep callbacks, clean crossfading,
 * and subtle procedural breathing / sprint lean / turn banking / living head-look.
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
  onFootstep?: () => void;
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
  onFootstep,
  phaseOffset = 0,
}) => {
  const { scene, animations } = useGLTF(`/models/humans/${human}.glb`, '/draco/');
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  const curActionRef = useRef<HumanAction>('Idle');
  const lifeTimeRef = useRef(phaseOffset * 1.7);
  const smoothLookRef = useRef(0);
  const smoothBankRef = useRef(0);
  const smoothLeanRef = useRef(0);
  const prevWalkPhaseRef = useRef(0);

  const { cloned, mixer, actions, bones, walkStrideSpeed, walkDuration } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    const modelScale = normalizeRocketbox(c, human, targetHeight);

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
    let strideSpeed = 1.05 * modelScale;
    let wDur = 1.2;

    for (const rawClip of animations) {
      const nm = rawClip.name;
      if (nm === 'Idle' || nm === 'Walk' || nm === 'Wave' || nm === 'Talk') {
        const { clip, nativeStrideSpeed } = stripRootMotion(rawClip);
        const action = m.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        map[nm] = action;
        if (nm === 'Walk') {
          strideSpeed = Math.max(0.85, nativeStrideSpeed) * modelScale;
          wDur = Math.max(0.2, clip.duration);
        }
      }
    }

    const start = map.Idle ?? map.Walk;
    if (start) {
      start.enabled = true;
      start.setEffectiveWeight(1);
      start.reset().play();
      m.update(0.05 + (phaseOffset % 1.0) * 0.65);
    }

    return {
      cloned: c,
      mixer: m,
      actions: map,
      bones: boneRefs,
      walkStrideSpeed: strideSpeed,
      walkDuration: wDur,
    };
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

    // Speed takes absolute priority for crisp Walk entry/exit (prevents Wave/Talk blocking Walk)
    let wanted: HumanAction = getAction ? getAction() : 'Idle';
    if (speed > 0.14) wanted = 'Walk';

    if (wanted !== curActionRef.current) {
      const next = actions[wanted] ?? actions.Idle ?? actions.Walk;
      const prev = actions[curActionRef.current];
      if (next && next !== prev) {
        // Stop any stale third action so weights never fight during rapid WASD taps
        (Object.values(actions) as Array<THREE.AnimationAction | undefined>).forEach((a) => {
          if (a && a !== next && a !== prev) a.stop();
        });

        next.enabled = true;
        next.stopFading();
        next.setEffectiveWeight(1);
        next.setLoop(THREE.LoopRepeat, Infinity);

        if (prev) {
          prev.stopFading();
          next.reset().play();
          prev.crossFadeTo(next, 0.16, false);
        } else {
          next.reset().play();
        }
        curActionRef.current = wanted;
        prevWalkPhaseRef.current = 0;
      }
    }

    const active = actions[curActionRef.current];
    if (active) {
      if (curActionRef.current === 'Walk') {
        // Exact stride-matched playback speed eliminates ice-skating across both walk & sprint
        active.timeScale = Math.max(0.55, Math.min(2.6, speed / Math.max(0.75, walkStrideSpeed)));
      } else {
        active.timeScale = 1.0;
      }
    }

    mixer.update(dt);

    // Synced heel-strike footstep audio strictly tied to actual Walk clip phase (0.25 & 0.75)
    if (onFootstep && curActionRef.current === 'Walk' && active && speed > 0.25) {
      const phase = ((active.time % walkDuration) + walkDuration) % walkDuration / walkDuration;
      const prev = prevWalkPhaseRef.current;
      const crossedFirst = prev < 0.25 && phase >= 0.25;
      const crossedSecond = prev < 0.75 && phase >= 0.75;
      if (crossedFirst || crossedSecond) {
        onFootstep();
      }
      prevWalkPhaseRef.current = phase;
    }

    // Subtle Real-Life Procedural Human Life Layer (additive post-mixer bone nuances)
    const t = lifeTimeRef.current;
    const targetLean = speed > 0.22 ? (sprinting ? 0.095 : 0.032) * Math.min(1, speed / 2.2) : 0;
    const rawTurn = getTurnRate ? getTurnRate() : 0;
    const targetBank = speed > 0.3 ? Math.max(-0.09, Math.min(0.09, rawTurn * 0.065)) : 0;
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
      bones.spine1.rotation.x += Math.sin(t * 2.1) * 0.016;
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
