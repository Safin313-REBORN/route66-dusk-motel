import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getContactShadowTexture } from '../core/PBRTextures';

useGLTF.preload('/models/civilian_rpm.glb');
useGLTF.preload('/models/michelle.glb');
useGLTF.preload('/models/mixamo_clips.glb');

export type RigKind = 'rpm' | 'michelle';

function normalizeRig(root: THREE.Object3D, targetHeight: number) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const raw = size.y > 0.25 && size.y < 10 ? targetHeight / size.y : 1.0;
  const s = Math.max(0.55, Math.min(1.45, raw));
  root.scale.setScalar(s);
  root.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(b2.min.y) && Math.abs(b2.min.y) < 4) {
    root.position.y = -b2.min.y;
  }
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

function retargetMixamoClip(
  clip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  stripPrefix: boolean
): THREE.AnimationClip {
  const validBones = new Set<string>();
  targetRoot.traverse((obj) => {
    if (obj.name) validBones.add(obj.name);
  });

  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx === -1) continue;
    const boneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);

    // Strip position/scale AND Hips root quaternion so every rig stays 100% upright in-place!
    if (prop === 'position' || prop === 'scale') continue;

    let cleanName = boneName;
    if (stripPrefix && cleanName.startsWith('mixamorig:')) {
      cleanName = cleanName.slice('mixamorig:'.length);
    } else if (stripPrefix && cleanName.startsWith('mixamorig')) {
      cleanName = cleanName.slice('mixamorig'.length);
    }

    if (cleanName === 'Hips' || cleanName === 'mixamorig:Hips') continue;
    if (!validBones.has(cleanName)) continue;

    const cloned = track.clone();
    cloned.name = `${cleanName}.${prop}`;
    tracks.push(cloned);
  }
  return new THREE.AnimationClip(`${clip.name}_${stripPrefix ? 'rpm' : 'mx'}`, clip.duration, tracks);
}

interface MichelleBones {
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForeArm?: THREE.Object3D;
  rightForeArm?: THREE.Object3D;
  spine?: THREE.Object3D;
  head?: THREE.Object3D;
  baseLA: THREE.Quaternion;
  baseRA: THREE.Quaternion;
  baseLFA: THREE.Quaternion;
  baseRFA: THREE.Quaternion;
  baseSpine: THREE.Quaternion;
  baseHead: THREE.Quaternion;
}

export const RiggedCharacter: React.FC<{
  kind: RigKind;
  position?: [number, number, number];
  rotationY?: number;
  targetHeight?: number;
  tint?: string;
  getSpeed?: () => number;
  getSprinting?: () => boolean;
  phaseOffset?: number;
}> = ({
  kind,
  position = [0, 0, 0],
  rotationY = 0,
  targetHeight,
  tint,
  getSpeed,
  getSprinting,
  phaseOffset = 0,
}) => {
  const modelUrl = kind === 'michelle' ? '/models/michelle.glb' : '/models/civilian_rpm.glb';
  const { scene } = useGLTF(modelUrl);
  const { animations: mixamoBank } = useGLTF('/models/mixamo_clips.glb');
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const curActionRef = useRef<'idle' | 'walk' | 'run'>('idle');
  const _q = useMemo(() => new THREE.Quaternion(), []);
  const _e = useMemo(() => new THREE.Euler(), []);

  const { cloned, mixer, actions, michelleBones } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    const desiredH = targetHeight ?? (kind === 'michelle' ? 1.66 : 1.78);
    normalizeRig(c, desiredH);

    // For Michelle: keep her native upright bind hierarchy untouched & match GLTFLoader colon-stripped bone names!
    if (kind === 'michelle') {
      const find = (nm: string) =>
        c.getObjectByName(nm) ||
        c.getObjectByName(nm.replace(':', '')) ||
        c.getObjectByName(nm.replace('mixamorig:', ''));
      const la = find('mixamorig:LeftArm');
      const ra = find('mixamorig:RightArm');
      const lfa = find('mixamorig:LeftForeArm');
      const rfa = find('mixamorig:RightForeArm');
      const sp = find('mixamorig:Spine');
      const hd = find('mixamorig:Head');

      const bones: MichelleBones = {
        leftArm: la,
        rightArm: ra,
        leftForeArm: lfa,
        rightForeArm: rfa,
        spine: sp,
        head: hd,
        baseLA: la ? la.quaternion.clone() : new THREE.Quaternion(),
        baseRA: ra ? ra.quaternion.clone() : new THREE.Quaternion(),
        baseLFA: lfa ? lfa.quaternion.clone() : new THREE.Quaternion(),
        baseRFA: rfa ? rfa.quaternion.clone() : new THREE.Quaternion(),
        baseSpine: sp ? sp.quaternion.clone() : new THREE.Quaternion(),
        baseHead: hd ? hd.quaternion.clone() : new THREE.Quaternion(),
      };
      return { cloned: c, mixer: null, actions: {}, michelleBones: bones };
    }

    // Distinct grounded Route 66 wardrobe per RPM traveler (keeps skin/neck/hands natural!)
    if (tint) {
      const jacketCol = new THREE.Color(tint);
      const pantsCol = new THREE.Color('#232830');
      const bootCol = new THREE.Color('#221d1a');
      c.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.material && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            const n = `${mat.name || ''} ${mesh.name || ''}`.toLowerCase();
            if (n.includes('outfit_top')) {
              mat.color.copy(jacketCol);
              mat.roughness = 0.84;
            } else if (n.includes('outfit_bottom')) {
              mat.color.copy(pantsCol);
              mat.roughness = 0.9;
            } else if (n.includes('outfit_footwear') || n.includes('headwear')) {
              mat.color.copy(bootCol);
              mat.roughness = 0.78;
            }
            mesh.material = mat;
          }
        }
      });
    }

    const m = new THREE.AnimationMixer(c);
    const map: Partial<Record<'idle' | 'walk' | 'run', THREE.AnimationAction>> = {};
    const findBank = (name: string) =>
      mixamoBank.find((a) => a.name.toLowerCase() === name.toLowerCase());

    const idleSrc = findBank('Idle');
    const walkSrc = findBank('Walk');
    const runSrc = findBank('Run');

    if (idleSrc) {
      const rc = retargetMixamoClip(idleSrc, c, true);
      if (rc.tracks.length > 0) map.idle = m.clipAction(rc);
    }
    if (walkSrc) {
      const rc = retargetMixamoClip(walkSrc, c, true);
      if (rc.tracks.length > 0) map.walk = m.clipAction(rc);
    }
    if (runSrc) {
      const rc = retargetMixamoClip(runSrc, c, true);
      if (rc.tracks.length > 0) map.run = m.clipAction(rc);
    }

    const startAct = map.idle ?? map.walk ?? map.run;
    if (startAct) {
      startAct.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      m.update(0.05 + (phaseOffset % 1.0) * 0.4);
    }

    return { cloned: c, mixer: m, actions: map, michelleBones: null };
  }, [scene, mixamoBank, kind, targetHeight, tint, phaseOffset]);

  useEffect(() => {
    return () => {
      if (mixer) mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);

    // Relaxed natural standing idle pose for Elena Vance (michelle.glb)
    // Root node "Character" has +90° X rotation, so Mixamo arms lower along local +X (not Z!)
    if (kind === 'michelle' && michelleBones) {
      const t = clock.elapsedTime + phaseOffset;
      if (michelleBones.leftArm) {
        _e.set(1.34 + Math.sin(t * 1.1) * 0.025, 0.0, 0.06);
        _q.setFromEuler(_e);
        michelleBones.leftArm.quaternion.copy(michelleBones.baseLA).multiply(_q);
      }
      if (michelleBones.rightArm) {
        _e.set(1.34 - Math.sin(t * 1.1) * 0.025, 0.0, -0.06);
        _q.setFromEuler(_e);
        michelleBones.rightArm.quaternion.copy(michelleBones.baseRA).multiply(_q);
      }
      if (michelleBones.leftForeArm) {
        _e.set(0.0, 0.0, 0.16);
        _q.setFromEuler(_e);
        michelleBones.leftForeArm.quaternion.copy(michelleBones.baseLFA).multiply(_q);
      }
      if (michelleBones.rightForeArm) {
        _e.set(0.0, 0.0, 0.16);
        _q.setFromEuler(_e);
        michelleBones.rightForeArm.quaternion.copy(michelleBones.baseRFA).multiply(_q);
      }
      if (michelleBones.spine) {
        _e.set(Math.sin(t * 1.55) * 0.02, Math.sin(t * 0.6) * 0.025, 0);
        _q.setFromEuler(_e);
        michelleBones.spine.quaternion.copy(michelleBones.baseSpine).multiply(_q);
      }
      if (michelleBones.head) {
        _e.set(Math.sin(t * 0.9) * 0.03, Math.sin(t * 0.52) * 0.12, 0);
        _q.setFromEuler(_e);
        michelleBones.head.quaternion.copy(michelleBones.baseHead).multiply(_q);
      }
      return;
    }

    if (!mixer) return;
    const speed = getSpeed ? getSpeed() : 0;
    const sprinting = getSprinting ? getSprinting() : false;

    const wanted: 'idle' | 'walk' | 'run' =
      speed > 0.25 ? (sprinting || speed > 4.6 ? 'run' : 'walk') : 'idle';

    if (wanted !== curActionRef.current) {
      const next = actions[wanted] ?? actions.idle ?? actions.walk;
      const prev = actions[curActionRef.current];
      if (next && next !== prev) {
        if (prev) prev.fadeOut(0.18);
        next.reset().fadeIn(0.18).play();
        curActionRef.current = wanted;
      }
    }

    const active = actions[curActionRef.current];
    if (active) {
      if (curActionRef.current === 'walk') active.timeScale = Math.max(0.65, speed / 3.2);
      else if (curActionRef.current === 'run') active.timeScale = Math.max(0.75, speed / 5.4);
      else active.timeScale = 1.0;
    }

    mixer.update(dt);
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>
      <primitive object={cloned} />
    </group>
  );
};
