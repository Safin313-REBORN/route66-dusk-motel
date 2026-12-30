import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  DYNAMIC_EVENTS,
  GUESTS,
  ROOM_DEFS,
} from '../data/motelData';
import {
  detectRoomAt,
  inputState,
  NearbyPrompt,
  resolvePlayerCollisions,
} from '../core/InputState';
import { useGameStore } from '../state/gameStore';

useGLTF.preload('/models/rayan.glb');
useGLTF.preload('/models/maya.glb');

function normalizeHumanScale(scene: THREE.Object3D, targetHeight = 1.78) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  // Clamp scale safely to prevent giant/tiny mis-scaled rigs when bones load before skinning bounds
  const rawScale = size.y > 0.25 && size.y < 10 ? targetHeight / size.y : 1.0;
  const s = Math.max(0.55, Math.min(1.6, rawScale));
  scene.scale.setScalar(s);
  scene.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(scene);
  if (Number.isFinite(b2.min.y) && Math.abs(b2.min.y) < 5) {
    scene.position.y = -b2.min.y;
  }
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

function findClip(animations: THREE.AnimationClip[], want: 'idle' | 'walk' | 'run'): THREE.AnimationClip | null {
  const lower = animations.filter((a) => !a.name.toLowerCase().includes('tpose'));
  const exact = lower.find((a) => a.name.toLowerCase() === want);
  if (exact) return exact;
  return lower.find((a) => a.name.toLowerCase().includes(want)) ?? lower[0] ?? null;
}

const GuestNPC: React.FC<{
  model: 'rayan' | 'maya';
  position: [number, number, number];
  rotationY: number;
  tint: string;
}> = ({ model, position, rotationY, tint }) => {
  const { scene, animations } = useGLTF('/models/rayan.glb');

  const { cloned, mixer } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    normalizeHumanScale(c, model === 'maya' ? 1.64 : 1.79);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.color.lerp(new THREE.Color(tint), 0.35);
          mesh.material = mat;
        }
      }
    });
    const m = new THREE.AnimationMixer(c);
    const clip = findClip(animations, 'idle');
    if (clip) {
      const act = m.clipAction(clip);
      act.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      m.update(0.016);
    }
    return { cloned: c, mixer: m };
  }, [scene, animations, model, tint]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame((_, rawDt) => {
    mixer.update(Math.min(0.05, rawDt));
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <primitive object={cloned} />
    </group>
  );
};

export const PlayerAndNPCs: React.FC = () => {
  const { camera, gl } = useThree();
  const screen = useGameStore((s) => s.screen);
  const guests = useGameStore((s) => s.guests);

  const { scene, animations } = useGLTF('/models/rayan.glb');
  const playerRef = useRef<THREE.Group>(null);
  const curAnimRef = useRef<string>('');
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const prevPromptIdRef = useRef<string | null>(null);

  const { playerClone, playerMixer, playerClips } = useMemo(() => {
    const c = SkeletonUtils.clone(scene);
    normalizeHumanScale(c, 1.78);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.color.set('#5a6470');
          mat.roughness = 0.62;
          mat.metalness = 0.18;
          mesh.material = mat;
        }
      }
    });
    const m = new THREE.AnimationMixer(c);
    const clips = {
      idle: findClip(animations, 'idle'),
      walk: findClip(animations, 'walk'),
      run: findClip(animations, 'run'),
    };
    if (clips.idle) {
      m.clipAction(clips.idle).reset().play();
      m.update(0.016);
    }
    return { playerClone: c, playerMixer: m, playerClips: clips };
  }, [scene, animations]);

  useEffect(() => {
    return () => {
      playerMixer.stopAllAction();
    };
  }, [playerMixer]);

  // Input listeners: WASD, Shift, V, Tab, Esc, 1-5, R, E + mouse-drag 360° orbit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const st = useGameStore.getState();
      if (e.code === 'Escape') {
        if (st.screen === 'intro') {
          st.skipIntro();
        } else if (st.activeDialogue) {
          st.closeDialogue();
        } else if (st.tabletOpen) {
          st.toggleTablet(false);
        } else if (st.screen === 'playing') {
          st.togglePause();
        }
        return;
      }
      if (st.screen !== 'playing') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        st.toggleTablet();
        return;
      }
      if (st.tabletOpen || st.pauseOpen || st.activeDialogue) return;

      if (e.code === 'KeyV') st.toggleCameraMode();
      else if (e.code === 'Digit1') st.setActiveTool(1);
      else if (e.code === 'Digit2') st.setActiveTool(2);
      else if (e.code === 'Digit3') st.setActiveTool(3);
      else if (e.code === 'Digit4') st.setActiveTool(4);
      else if (e.code === 'Digit5') st.setActiveTool(5);
      else if (e.code === 'KeyR') st.rotateFurniture();
      else if (e.code === 'KeyE') {
        triggerContextAction();
      }
      inputState.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputState.keys.delete(e.code);
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (useGameStore.getState().screen !== 'playing') return;
      draggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      const st = useGameStore.getState();
      if (st.screen !== 'playing' || st.tabletOpen || st.pauseOpen || st.activeDialogue) return;
      if (document.pointerLockElement === dom) {
        inputState.cameraYaw -= e.movementX * 0.0032;
        inputState.cameraPitch = Math.max(-0.25, Math.min(0.85, inputState.cameraPitch + e.movementY * 0.0028));
      } else if (draggingRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        inputState.cameraYaw -= dx * 0.0065;
        inputState.cameraPitch = Math.max(-0.25, Math.min(0.85, inputState.cameraPitch + dy * 0.005));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [gl]);

  const _camTarget = useMemo(() => new THREE.Vector3(), []);
  const _desiredCam = useMemo(() => new THREE.Vector3(), []);
  const _fwd = useMemo(() => new THREE.Vector3(), []);
  const _right = useMemo(() => new THREE.Vector3(), []);
  const _move = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    inputState.simTime += dt;
    const st = useGameStore.getState();

    // Title screen slow scenic orbit of the rain-slicked dusk motel & neon sign
    if (st.screen === 'title') {
      const t = inputState.simTime * 0.12;
      camera.position.set(Math.sin(t) * 10 - 6, 4.1 + Math.sin(t * 0.5) * 0.25, Math.cos(t) * 3.5 + 17.5);
      camera.lookAt(-3.5, 2.7, -2.5);
      return;
    }

    if (st.screen !== 'playing') return;

    // Handle one-click room warps from Design Tablet
    if (inputState.warpTarget) {
      inputState.playerPos.set(inputState.warpTarget.x, 0, inputState.warpTarget.z);
      inputState.playerYaw = inputState.warpTarget.yaw;
      inputState.cameraYaw = 0;
      inputState.warpTarget = null;
    }

    const frozen = st.tabletOpen || st.pauseOpen || Boolean(st.activeDialogue);
    _move.set(0, 0, 0);
    const sprinting = inputState.keys.has('ShiftLeft') || inputState.keys.has('ShiftRight');

    if (!frozen) {
      _fwd.set(-Math.sin(inputState.cameraYaw), 0, -Math.cos(inputState.cameraYaw)).normalize();
      _right.set(Math.cos(inputState.cameraYaw), 0, -Math.sin(inputState.cameraYaw)).normalize();
      if (inputState.keys.has('KeyW') || inputState.keys.has('ArrowUp')) _move.add(_fwd);
      if (inputState.keys.has('KeyS') || inputState.keys.has('ArrowDown')) _move.sub(_fwd);
      if (inputState.keys.has('KeyD') || inputState.keys.has('ArrowRight')) _move.add(_right);
      if (inputState.keys.has('KeyA') || inputState.keys.has('ArrowLeft')) _move.sub(_right);
    }

    if (_move.lengthSq() > 0.001) {
      _move.normalize();
      const targetSpeed = sprinting ? 6.4 : 3.9;
      inputState.speed += (targetSpeed - inputState.speed) * Math.min(1, dt * 10);
      inputState.playerPos.addScaledVector(_move, inputState.speed * dt);
      resolvePlayerCollisions(inputState.playerPos);

      const targetYaw = Math.atan2(_move.x, _move.z);
      let diff = targetYaw - inputState.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      inputState.playerYaw += diff * Math.min(1, dt * 10);
      inputState.isMoving = true;
      inputState.isSprinting = sprinting;
    } else {
      inputState.speed *= Math.max(0, 1 - dt * 12);
      inputState.isMoving = false;
      inputState.isSprinting = false;
    }

    inputState.currentRoomId = detectRoomAt(inputState.playerPos.x, inputState.playerPos.z);

    if (playerRef.current) {
      playerRef.current.position.copy(inputState.playerPos);
      playerRef.current.rotation.y = inputState.playerYaw;
      playerRef.current.visible = st.cameraMode === 'thirdperson';
    }

    // Drive Mixamo idle/walk/run animations smoothly via explicit SkeletonUtils mixer
    playerMixer.update(dt);
    const wanted = inputState.isMoving ? (inputState.isSprinting ? 'run' : 'walk') : 'idle';
    if (wanted !== curAnimRef.current) {
      const nextClip = playerClips[wanted];
      if (nextClip) {
        const prevClip = playerClips[curAnimRef.current as 'idle' | 'walk' | 'run'];
        if (prevClip && prevClip !== nextClip) {
          playerMixer.clipAction(prevClip).fadeOut(0.2);
        }
        playerMixer.clipAction(nextClip).reset().fadeIn(0.2).play();
        curAnimRef.current = wanted;
      }
    }

    // Smooth camera follow (3rd-person over-shoulder showing full avatar OR 1st-person)
    if (st.cameraMode === 'firstperson') {
      _desiredCam.set(inputState.playerPos.x, 1.62, inputState.playerPos.z);
      camera.position.lerp(_desiredCam, Math.min(1, dt * 16));
      const lookX = camera.position.x - Math.sin(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      const lookY = camera.position.y - Math.sin(inputState.cameraPitch) * 4;
      const lookZ = camera.position.z - Math.cos(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      camera.lookAt(lookX, lookY, lookZ);
    } else {
      const dist = 5.4;
      const height = 2.0 + Math.sin(inputState.cameraPitch) * 2.6;
      const hDist = Math.cos(inputState.cameraPitch) * dist;
      const offX = Math.cos(inputState.cameraYaw) * 0.42;
      const offZ = -Math.sin(inputState.cameraYaw) * 0.42;
      _desiredCam.set(
        inputState.playerPos.x + Math.sin(inputState.cameraYaw) * hDist + offX,
        Math.max(1.05, height),
        inputState.playerPos.z + Math.cos(inputState.cameraYaw) * hDist + offZ
      );
      camera.position.lerp(_desiredCam, Math.min(1, dt * 10));
      _camTarget.set(
        inputState.playerPos.x + offX * 0.35,
        1.28,
        inputState.playerPos.z + offZ * 0.35
      );
      camera.lookAt(_camTarget);
    }

    // Compute nearest interactive context prompt
    const prompt = computeNearestPrompt(st);
    inputState.nearbyPrompt = prompt;
    if ((prompt?.id ?? null) !== prevPromptIdRef.current) {
      prevPromptIdRef.current = prompt?.id ?? null;
      window.dispatchEvent(new CustomEvent('motel:prompt', { detail: prompt }));
    }
  });

  // Hide NPCs inside intro title view? Keep them alive in courtyard so scene feels inhabited!
  return (
    <group>
      <group ref={playerRef} position={[-13.0, 0, -0.5]}>
        <primitive object={playerClone} />
      </group>

      {/* Named Story Guests Standing Around Motel Courtyard & Reception */}
      {screen !== 'intro' &&
        guests.map((g, i) => {
          if (g.status === 'departed' || g.status === 'reported') return null;
          const def = GUESTS[i];
          const pos: [number, number, number] =
            g.status === 'waiting'
              ? [-11.5 + i * 2.8, 0, -1.5 + (i % 2) * 1.4]
              : [ROOM_DEFS[(g.roomId ?? 1) - 1].centerX + 0.5, 0.08, ROOM_DEFS[(g.roomId ?? 1) - 1].centerZ + 4.3];
          return (
            <GuestNPC
              key={g.id}
              model={def.model}
              position={pos}
              rotationY={g.status === 'waiting' ? Math.PI * 0.1 : 0}
              tint={def.coatColor}
            />
          );
        })}
    </group>
  );
};

function computeNearestPrompt(st: ReturnType<typeof useGameStore.getState>): NearbyPrompt | null {
  const px = inputState.playerPos.x;
  const pz = inputState.playerPos.z;
  const roomId = inputState.currentRoomId;

  // 1. Active Event prompt
  if (st.activeEvent) {
    const ev = DYNAMIC_EVENTS[st.activeEvent];
    if (Math.hypot(px - ev.pos[0], pz - ev.pos[2]) < 3.4) {
      return {
        id: `ev_${ev.id}`,
        label: `[E] ${ev.actionLabel}`,
        sublabel: ev.title,
        actionType: 'event',
      };
    }
  }

  // 2. Inside a room (clean tasks, power, Room 04 floorboard clue)
  if (roomId && roomId >= 1 && roomId <= 6) {
    const rDef = ROOM_DEFS[roomId - 1];
    const rState = st.rooms[roomId - 1];
    if (roomId === 4 && !rState.clueInspected && Math.hypot(px - (rDef.centerX - 1.2), pz - (rDef.centerZ + 1.6)) < 2.2) {
      return {
        id: 'clue_r4',
        label: '[E] Inspect Loose Floorboard',
        sublabel: "Uncle Hal's Note",
        actionType: 'inspect_clue',
        roomId: 4,
      };
    }
    let bestTask = null;
    let bestDist = 2.6;
    for (const t of rState.tasks) {
      if (t.done) continue;
      const d = Math.hypot(px - (rDef.centerX + t.x), pz - (rDef.centerZ + t.z));
      if (d < bestDist) {
        bestDist = d;
        bestTask = t;
      }
    }
    if (bestTask) {
      return {
        id: bestTask.id,
        label: `[E] Clean ${bestTask.label}`,
        sublabel: `Room 0${roomId} · +$20`,
        actionType: 'clean_task',
        roomId,
        taskId: bestTask.id,
      };
    }
    if (!rState.powerFixed) {
      return {
        id: `pwr_${roomId}`,
        label: `[E] Repair Room 0${roomId} Wiring`,
        sublabel: 'Restores lights (+0.35★)',
        actionType: 'fix_power',
        roomId,
      };
    }
  }

  // 3. Nearby Guest NPC
  for (let i = 0; i < st.guests.length; i++) {
    const g = st.guests[i];
    if (g.status === 'departed' || g.status === 'reported') continue;
    const def = GUESTS[i];
    const gx = g.status === 'waiting' ? -11.5 + i * 2.8 : ROOM_DEFS[(g.roomId ?? 1) - 1].centerX + 0.5;
    const gz = g.status === 'waiting' ? -1.5 + (i % 2) * 1.4 : ROOM_DEFS[(g.roomId ?? 1) - 1].centerZ + 4.3;
    if (Math.hypot(px - gx, pz - gz) < 2.5) {
      return {
        id: `guest_${g.id}`,
        label: `[E] Talk to ${def.name}`,
        sublabel: def.role,
        actionType: 'guest',
        guestId: g.id,
      };
    }
  }

  // 4. Reception Desk
  if (Math.hypot(px - -13.0, pz - -6.5) < 3.6) {
    return {
      id: 'reception_desk',
      label: '[E] Open Reception Ledger',
      sublabel: 'Check-In, Rooms & Route 66',
      actionType: 'reception',
    };
  }

  // 5. Locked Basement Hatch
  if (!st.expansions.locked_basement && Math.hypot(px - -16.2, pz - -11.4) < 3.0) {
    return {
      id: 'basement_hatch',
      label: '[E] Inspect Locked Basement',
      sublabel: `Clues: ${st.cluesFound.length}/2`,
      actionType: 'basement_hatch',
    };
  }

  // 6. Gas Station / Road Diner Synergy Kiosks
  if (Math.hypot(px - -39, pz - 12) < 5.5) {
    return {
      id: 'syn_gas',
      label: '[E] Sunset Fuel Partnership',
      sublabel: 'Route 66 Gas Station',
      actionType: 'synergy_gas',
    };
  }
  if (Math.hypot(px - 39, pz - 12) < 5.5) {
    return {
      id: 'syn_diner',
      label: '[E] Starlight Diner Partnership',
      sublabel: 'Route 66 Road Diner',
      actionType: 'synergy_diner',
    };
  }

  return null;
}

export function triggerContextAction() {
  const st = useGameStore.getState();
  const p = inputState.nearbyPrompt;
  if (!p) return;
  if (p.actionType === 'clean_task' && p.roomId && p.taskId) {
    st.cleanRoomTask(p.roomId, p.taskId);
  } else if (p.actionType === 'fix_power' && p.roomId) {
    st.fixRoomPower(p.roomId);
  } else if (p.actionType === 'inspect_clue' && p.roomId) {
    st.inspectRoomClue(p.roomId);
  } else if (p.actionType === 'guest' && p.guestId) {
    const gDef = GUESTS.find((g) => g.id === p.guestId);
    if (gDef) st.openDialogue(gDef.dialogueId);
  } else if (p.actionType === 'reception') {
    st.toggleTablet(true, 'ledger');
  } else if (p.actionType === 'event') {
    st.resolveActiveEvent();
  } else if (p.actionType === 'basement_hatch') {
    st.toggleTablet(true, 'expansions');
  } else if (p.actionType === 'synergy_gas' || p.actionType === 'synergy_diner') {
    st.toggleTablet(true, 'synergy');
  }
}
