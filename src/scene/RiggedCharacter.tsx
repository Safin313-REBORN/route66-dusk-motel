import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getContactShadowTexture } from '../core/PBRTextures';

useGLTF.preload('/models/civilian_rpm.glb');
useGLTF.preload('/models/michelle.glb');
useGLTF.preload('/models/cesium_man.glb');
useGLTF.preload('/models/mixamo_clips.glb');

export type RigKind = 'rpm' | 'michelle' | 'cesium';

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
    let boneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);

    // Strip Hips root track (Soldier.glb has Z-up/180° baked into Hips — skipping it keeps RPM & Michelle 100% upright!)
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
  const modelUrl =
    kind === 'michelle'
      ? '/models/michelle.glb'
      : kind === 'cesium'
        ? '/models/cesium_man.glb'
        : '/models/civilian_rpm.glb';

  const { scene, animations: nativeAnims } = useGLTF(modelUrl);
  const { animations: mixamoBank } = useGLTF('/models/mixamo_clips.glb');
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const curActionRef = useRef<'idle' | 'walk' | 'run'>('idle');

  const { cloned, mixer, actions } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    const desiredH = targetHeight ?? (kind === 'michelle' ? 1.66 : 1.78);
    normalizeRig(c, desiredH);

    // Strong outfit tinting so each Route 66 traveler has distinct grounded wardrobe colors (keeps skin/eyes/hair natural!)
    if (tint) {
      const tintColor = new THREE.Color(tint);
      c.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.material && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            const matName = (mat.name || '').toLowerCase();
            const meshName = (mesh.name || '').toLowerCase();
            const isFaceOrHair =
              matName.includes('skin') ||
              matName.includes('eye') ||
              matName.includes('teeth') ||
              matName.includes('head') ||
              matName.includes('hair') ||
              matName.includes('beard') ||
              meshName.includes('skin') ||
              meshName.includes('eye') ||
              meshName.includes('teeth') ||
              meshName.includes('head') ||
              meshName.includes('hair');
            if (!isFaceOrHair) {
              mat.color.lerp(tintColor, 0.72);
              mat.roughness = Math.max(mat.roughness, 0.72);
            }
            mesh.material = mat;
          }
        }
      });
    }

    const m = new THREE.AnimationMixer(c);
    const map: Partial<Record<'idle' | 'walk' | 'run', THREE.AnimationAction>> = {};

    if (kind === 'cesium') {
      const clip = nativeAnims[0];
      if (clip) {
        const act = m.clipAction(clip);
        act.play();
        if (phaseOffset > 0) m.update(phaseOffset);
        else m.update(0.25);
        map.idle = act;
        map.walk = act;
        map.run = act;
      }
    } else {
      const findBank = (name: string) =>
        mixamoBank.find((a) => a.name.toLowerCase() === name.toLowerCase());
      const stripPrefix = kind === 'rpm';

      const idleSrc = findBank('Idle');
      const walkSrc = findBank('Walk');
      const runSrc = findBank('Run');

      if (idleSrc) {
        const rc = retargetMixamoClip(idleSrc, c, stripPrefix);
        if (rc.tracks.length > 0) map.idle = m.clipAction(rc);
      }
      if (walkSrc) {
        const rc = retargetMixamoClip(walkSrc, c, stripPrefix);
        if (rc.tracks.length > 0) map.walk = m.clipAction(rc);
      }
      if (runSrc) {
        const rc = retargetMixamoClip(runSrc, c, stripPrefix);
        if (rc.tracks.length > 0) map.run = m.clipAction(rc);
      }

      const startAct = map.idle ?? map.walk ?? map.run;
      if (startAct) {
        startAct.reset().setLoop(THREE.LoopRepeat, Infinity).play();
        m.update(0.05 + (phaseOffset % 1.0) * 0.4);
      }
    }

    return { cloned: c, mixer: m, actions: map };
  }, [scene, nativeAnims, mixamoBank, kind, targetHeight, tint, phaseOffset]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const speed = getSpeed ? getSpeed() : 0;
    const sprinting = getSprinting ? getSprinting() : false;

    if (kind === 'cesium') {
      const act = actions.walk;
      if (act) {
        if (speed > 0.15) {
          act.paused = false;
          act.timeScale = Math.max(0.6, speed / 1.45);
          mixer.update(dt);
        } else {
          // Relaxed breathing/standing pause (subtle tiny sway)
          act.paused = true;
        }
      }
      return;
    }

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

    // Velocity-matched anti-foot-sliding timeScale!
    const active = actions[curActionRef.current];
    if (active) {
      if (curActionRef.current === 'walk') active.timeScale = Math.max(0.65, speed / 3.2);
      else if (curActionRef.current === 'run') active.timeScale = Math.max(0.75, speed / 5.4);
      else active.timeScale = 1.0;
    }

    mixer.update(dt);
  });

  // Note: soldier/mixamo models face -Z or +Z depending on export; RPM & Michelle face +Z natively!
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Soft Contact Shade (#7) grounding shoes firmly onto wet asphalt/porch */}
      <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>
      <primitive object={cloned} />
    </group>
  );
};
