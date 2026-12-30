import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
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
import { CivilianCharacter, CivilianRole } from './CivilianCharacter';

const WAITING_POS: Array<[number, number, number]> = [
  [-10.2, 0.1, -2.35], // Big Earl — clear of poles (-11.4, -7.8) and cars!
  [-6.2, 0.1, -2.35],  // Elena Vance — cleanly on covered porch!
  [-3.8, 0.1, -2.35],  // The Midnight Band
  [0.2, 0.1, -2.35],   // Agent Mercer
];

export const PlayerAndNPCs: React.FC = () => {
  const { camera, gl } = useThree();
  const screen = useGameStore((s) => s.screen);
  const guests = useGameStore((s) => s.guests);

  const playerRef = useRef<THREE.Group>(null);
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const prevPromptIdRef = useRef<string | null>(null);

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

    // Title screen slow scenic framing showcasing motel, vintage cars, mesas & dusk sky
    if (st.screen === 'title') {
      const t = inputState.simTime * 0.11;
      camera.position.set(Math.sin(t) * 7 - 4, 3.6 + Math.sin(t * 0.45) * 0.2, Math.cos(t) * 2.5 + 16.0);
      camera.lookAt(-2.0, 2.2, -2.0);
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

    // Smooth camera follow (3rd-person pulls cleanly INSIDE rooms when indoors!)
    const indoors = inputState.currentRoomId !== null;
    if (st.cameraMode === 'firstperson') {
      _desiredCam.set(inputState.playerPos.x, 1.62, inputState.playerPos.z);
      camera.position.lerp(_desiredCam, Math.min(1, dt * 16));
      const lookX = camera.position.x - Math.sin(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      const lookY = camera.position.y - Math.sin(inputState.cameraPitch) * 4;
      const lookZ = camera.position.z - Math.cos(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      camera.lookAt(lookX, lookY, lookZ);
    } else if (indoors) {
      const rDist = 2.45;
      _desiredCam.set(
        inputState.playerPos.x + Math.sin(inputState.cameraYaw) * rDist,
        1.78,
        Math.max(-10.2, Math.min(-4.55, inputState.playerPos.z + Math.cos(inputState.cameraYaw) * rDist))
      );
      camera.position.lerp(_desiredCam, Math.min(1, dt * 12));
      _camTarget.set(inputState.playerPos.x, 1.32, inputState.playerPos.z - 0.8);
      camera.lookAt(_camTarget);
    } else {
      const dist = 5.4;
      const height = 2.0 + Math.sin(inputState.cameraPitch) * 2.5;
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
        1.25,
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

  return (
    <group>
      <group ref={playerRef} position={[-13.0, 0, -0.5]}>
        <CivilianCharacter role="player" getSpeed={() => inputState.speed} />
      </group>

      {/* Named Civilian Story Guests Standing Around Motel Courtyard & Reception */}
      {screen !== 'intro' &&
        guests.map((g, i) => {
          if (g.status === 'departed' || g.status === 'reported') return null;
          const def = GUESTS[i];
          const pos: [number, number, number] =
            g.status === 'waiting'
              ? WAITING_POS[i % WAITING_POS.length]
              : [ROOM_DEFS[(g.roomId ?? 1) - 1].centerX + 0.5, 0.1, ROOM_DEFS[(g.roomId ?? 1) - 1].centerZ + 4.8];
          return (
            <CivilianCharacter
              key={g.id}
              role={def.id as CivilianRole}
              position={pos}
              rotationY={g.status === 'waiting' ? Math.PI * 0.12 : 0}
              phaseOffset={i * 1.7}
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

  for (let i = 0; i < st.guests.length; i++) {
    const g = st.guests[i];
    if (g.status === 'departed' || g.status === 'reported') continue;
    const def = GUESTS[i];
    const wp = WAITING_POS[i % WAITING_POS.length];
    const gx = g.status === 'waiting' ? wp[0] : ROOM_DEFS[(g.roomId ?? 1) - 1].centerX + 0.5;
    const gz = g.status === 'waiting' ? wp[2] : ROOM_DEFS[(g.roomId ?? 1) - 1].centerZ + 4.8;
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

  if (Math.hypot(px - -13.0, pz - -6.5) < 3.6) {
    return {
      id: 'reception_desk',
      label: '[E] Open Reception Ledger',
      sublabel: 'Check-In, Rooms & Route 66',
      actionType: 'reception',
    };
  }

  if (!st.expansions.locked_basement && Math.hypot(px - -16.2, pz - -11.4) < 3.0) {
    return {
      id: 'basement_hatch',
      label: '[E] Inspect Locked Basement',
      sublabel: `Clues: ${st.cluesFound.length}/2`,
      actionType: 'basement_hatch',
    };
  }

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
