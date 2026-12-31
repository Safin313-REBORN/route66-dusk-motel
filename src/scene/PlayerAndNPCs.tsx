import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DYNAMIC_EVENTS, GUESTS, ROOM_DEFS } from '../data/motelData';
import {
  clipCameraSegment,
  detectRoomAt,
  getGroundHeight,
  inputState,
  NearbyPrompt,
  resolveCharacterSeparation,
  resolvePlayerCollisions,
} from '../core/InputState';
import { audioEngine } from '../core/AudioEngine';
import { useGameStore } from '../state/gameStore';
import { HumanAction, HumanId, RiggedCharacter } from './RiggedCharacter';

interface GuestConfig {
  human: HumanId;
  height: number;
  waypoints: Array<[number, number]>;
  pauseAction: HumanAction;
  walkSpeed: number;
}

const GUEST_CONFIGS: Record<string, GuestConfig> = {
  big_earl: {
    human: 'andre_casual',
    height: 1.82,
    waypoints: [
      [-10.2, -2.1],
      [-7.2, -2.1],
      [-9.8, -1.95],
      [-12.6, -2.1],
    ],
    pauseAction: 'Idle',
    walkSpeed: 1.25,
  },
  elena_vance: {
    human: 'emma_casual',
    height: 1.67,
    waypoints: [
      [-5.6, -2.35],
      [-1.8, -2.35],
      [1.2, -2.15],
      [-3.4, -2.35],
    ],
    pauseAction: 'Talk',
    walkSpeed: 1.38,
  },
  midnight_band: {
    human: 'carlos_casual',
    height: 1.78,
    waypoints: [
      [3.2, -2.35],
      [7.4, -2.35],
      [11.2, -2.2],
      [6.2, -2.35],
    ],
    pauseAction: 'Wave',
    walkSpeed: 1.32,
  },
  agent_mercer: {
    human: 'james_formal',
    height: 1.81,
    waypoints: [
      [13.4, -2.35],
      [17.6, -2.35],
      [16.0, -1.85],
      [12.2, -2.35],
    ],
    pauseAction: 'Idle',
    walkSpeed: 1.42,
  },
};

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const _npcScratch = new THREE.Vector3();

const WalkingGuestNPC: React.FC<{
  guestId: string;
  checkedInRoomId: number | null;
  phaseOffset: number;
}> = ({ guestId, checkedInRoomId, phaseOffset }) => {
  const cfg = GUEST_CONFIGS[guestId] ?? GUEST_CONFIGS.big_earl;
  const grpRef = useRef<THREE.Group>(null);

  const ai = useRef({
    x: cfg.waypoints[0][0],
    y: getGroundHeight(cfg.waypoints[0][0], cfg.waypoints[0][1]),
    z: cfg.waypoints[0][1],
    yaw: 0,
    turnRate: 0,
    lookOffset: 0,
    wpIdx: 1,
    pauseTimer: phaseOffset * 1.4,
    speed: 0,
    action: 'Idle' as HumanAction,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const s = ai.current;

    const px = inputState.playerPos.x;
    const pz = inputState.playerPos.z;
    const distToPlayer = Math.hypot(px - s.x, pz - s.z);
    const prevX = s.x;
    const prevZ = s.z;
    const prevYaw = s.yaw;

    if (distToPlayer < 3.4) {
      const targetYaw = Math.atan2(px - s.x, pz - s.z);
      const dYaw = wrapAngle(targetYaw - s.yaw);
      s.yaw += dYaw * Math.min(1, dt * 6);
      s.lookOffset = wrapAngle(targetYaw - s.yaw);
      s.action = distToPlayer < 2.2 ? 'Talk' : 'Wave';
    } else if (s.pauseTimer > 0) {
      s.pauseTimer -= dt;
      s.lookOffset *= Math.max(0, 1 - dt * 4);
      s.action = s.pauseTimer > 1.8 ? 'Idle' : cfg.pauseAction;
    } else {
      let tx = cfg.waypoints[s.wpIdx][0];
      let tz = cfg.waypoints[s.wpIdx][1];
      if (checkedInRoomId && checkedInRoomId >= 1 && checkedInRoomId <= 6) {
        const r = ROOM_DEFS[checkedInRoomId - 1];
        const offset = s.wpIdx % 2 === 0 ? -1.4 : 1.4;
        tx = r.centerX + offset;
        tz = -2.35;
      }

      const dx = tx - s.x;
      const dz = tz - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        s.wpIdx = (s.wpIdx + 1) % cfg.waypoints.length;
        s.pauseTimer = 2.6 + Math.random() * 3.4;
        s.action = 'Idle';
      } else {
        const step = Math.min(dist, cfg.walkSpeed * dt);
        s.x += (dx / dist) * step;
        s.z += (dz / dist) * step;
        const targetYaw = Math.atan2(dx, dz);
        const dYaw = wrapAngle(targetYaw - s.yaw);
        s.yaw += dYaw * Math.min(1, dt * 7);
        s.lookOffset = 0;
        s.action = 'Walk';
      }
    }

    // Keep NPCs clear of walls, ICE machine, awning posts, player, and each other
    _npcScratch.set(s.x, s.y, s.z);
    resolvePlayerCollisions(_npcScratch, 0.34, useGameStore.getState().expansions.laundry_room);
    s.x = _npcScratch.x;
    s.z = _npcScratch.z;
    resolveCharacterSeparation(s, guestId, 0.82);

    // Measure actual displacement speed so NPC feet never slide
    const movedDist = Math.hypot(s.x - prevX, s.z - prevZ);
    s.speed = dt > 0.0001 ? movedDist / dt : 0;
    s.turnRate = dt > 0.0001 ? wrapAngle(s.yaw - prevYaw) / dt : 0;

    const targetY = getGroundHeight(s.x, s.z);
    s.y += (targetY - s.y) * Math.min(1, dt * 12);

    inputState.npcPositions[guestId] = { x: s.x, z: s.z };

    if (grpRef.current) {
      grpRef.current.position.set(s.x, s.y, s.z);
      grpRef.current.rotation.y = s.yaw;
    }
  });

  return (
    <group
      ref={grpRef}
      position={[cfg.waypoints[0][0], getGroundHeight(cfg.waypoints[0][0], cfg.waypoints[0][1]), cfg.waypoints[0][1]]}
    >
      <RiggedCharacter
        human={cfg.human}
        targetHeight={cfg.height}
        getSpeed={() => ai.current.speed}
        getAction={() => ai.current.action}
        getTurnRate={() => ai.current.turnRate}
        getLookYawOffset={() => ai.current.lookOffset}
        phaseOffset={phaseOffset}
      />
    </group>
  );
};

export const PlayerAndNPCs: React.FC = () => {
  const { camera, gl } = useThree();
  const screen = useGameStore((s) => s.screen);
  const guests = useGameStore((s) => s.guests);
  const flashlightOn = useGameStore((s) => s.flashlightOn);

  const playerRef = useRef<THREE.Group>(null);
  const flashRef = useRef<THREE.SpotLight>(null);
  const flashTarget = useMemo(() => new THREE.Object3D(), []);
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const prevPromptIdRef = useRef<string | null>(null);
  const velRef = useRef({ x: 0, z: 0 });
  const turnRateRef = useRef(0);
  const lookOffsetRef = useRef(0);
  const playerActionRef = useRef<HumanAction>('Idle');

  useEffect(() => {
    const exitPointerLockSafe = () => {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    };

    const clearKeys = () => {
      inputState.keys.clear();
      draggingRef.current = false;
    };

    const onVisibility = () => {
      if (document.hidden) {
        clearKeys();
        exitPointerLockSafe();
      }
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === dom;
      window.dispatchEvent(new CustomEvent('motel:pointerlock', { detail: locked }));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const st = useGameStore.getState();
      // QA-013: Always allow Escape to dismiss Settings/Pause modal even on Title Screen
      if (e.code === 'Escape') {
        clearKeys();
        // If pointer lock is active, first Escape releases the cursor before opening Pause
        if (document.pointerLockElement === dom) {
          exitPointerLockSafe();
          return;
        }
        if (st.screen === 'intro') st.skipIntro();
        else if (st.activeDialogue) st.closeDialogue();
        else if (st.tabletOpen) st.toggleTablet(false);
        else if (st.pauseOpen) st.togglePause(false);
        else if (st.screen === 'playing') st.togglePause(true);
        return;
      }
      if (st.screen !== 'playing') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        clearKeys();
        exitPointerLockSafe();
        st.toggleTablet();
        return;
      }
      if (st.tabletOpen || st.pauseOpen || st.activeDialogue) return;

      if (e.code === 'KeyV') st.toggleCameraMode();
      else if (e.code === 'KeyF') st.toggleFlashlight();
      else if (e.code === 'KeyM') st.toggleMinimap();
      else if (e.code === 'Digit1') st.setActiveTool(1);
      else if (e.code === 'Digit2') st.setActiveTool(2);
      else if (e.code === 'Digit3') st.setActiveTool(3);
      else if (e.code === 'Digit4') st.setActiveTool(4);
      else if (e.code === 'Digit5') st.setActiveTool(5);
      else if (e.code === 'KeyR') st.rotateFurniture();
      else if (e.code === 'KeyE') triggerContextAction();
      inputState.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputState.keys.delete(e.code);
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      const st = useGameStore.getState();
      if (st.screen !== 'playing' || st.tabletOpen || st.pauseOpen || st.activeDialogue) return;
      // Blur focused HUD button so keyboard controls stay crisp on canvas
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      // Engage Pointer Lock for true free 360° mouse-cursor orbit (no need to hold button)
      if (document.pointerLockElement !== dom && typeof dom.requestPointerLock === 'function') {
        try {
          Promise.resolve(dom.requestPointerLock()).catch(() => {});
        } catch {
          // fallback drag orbit remains active
        }
      }
      draggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    const onContextMenu = (e: MouseEvent) => {
      if (useGameStore.getState().screen === 'playing') e.preventDefault();
    };
    const onPointerMove = (e: PointerEvent) => {
      const st = useGameStore.getState();
      if (st.screen !== 'playing' || st.tabletOpen || st.pauseOpen || st.activeDialogue) return;
      if (document.pointerLockElement === dom) {
        // Guard against OS pointer-lock entry jump spikes
        if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
        inputState.cameraYaw -= e.movementX * 0.0028;
        inputState.cameraPitch = Math.max(
          -0.35,
          Math.min(0.88, inputState.cameraPitch + e.movementY * 0.0024)
        );
      } else if (draggingRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        inputState.cameraYaw -= dx * 0.0065;
        inputState.cameraPitch = Math.max(
          -0.35,
          Math.min(0.88, inputState.cameraPitch + dy * 0.005)
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      exitPointerLockSafe();
    };
  }, [gl]);

  const _camTarget = useMemo(() => new THREE.Vector3(), []);
  const _shoulder = useMemo(() => new THREE.Vector3(), []);
  const _desiredCam = useMemo(() => new THREE.Vector3(), []);
  const _clippedCam = useMemo(() => new THREE.Vector3(), []);
  const _fwd = useMemo(() => new THREE.Vector3(), []);
  const _right = useMemo(() => new THREE.Vector3(), []);
  const _move = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    inputState.simTime += dt;
    const st = useGameStore.getState();

    // Title screen slow scenic sweep framing modern motel, real cars, golden sunset sky & walking guests
    if (st.screen === 'title') {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
      const t = inputState.simTime * 0.1;
      camera.position.set(
        Math.sin(t) * 6.5 - 3.5,
        3.1 + Math.sin(t * 0.45) * 0.18,
        Math.cos(t) * 2.2 + 15.2
      );
      camera.lookAt(-1.0, 1.9, -2.0);
      return;
    }

    if (st.screen !== 'playing') {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
      return;
    }

    let justWarped = false;
    if (inputState.warpTarget) {
      const wx = inputState.warpTarget.x;
      const wz = inputState.warpTarget.z;
      inputState.playerPos.set(wx, getGroundHeight(wx, wz), wz);
      inputState.playerYaw = inputState.warpTarget.yaw;
      inputState.cameraYaw = 0;
      velRef.current.x = 0;
      velRef.current.z = 0;
      inputState.speed = 0;
      inputState.warpTarget = null;
      justWarped = true;
    }

    const frozen = st.tabletOpen || st.pauseOpen || Boolean(st.activeDialogue);
    if (frozen) {
      if (inputState.keys.size > 0) inputState.keys.clear();
      draggingRef.current = false;
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    }

    _move.set(0, 0, 0);
    let strafeLeft = false;
    let strafeRight = false;
    const wantsSprint = inputState.keys.has('ShiftLeft') || inputState.keys.has('ShiftRight');

    if (!frozen) {
      _fwd.set(-Math.sin(inputState.cameraYaw), 0, -Math.cos(inputState.cameraYaw)).normalize();
      _right.set(Math.cos(inputState.cameraYaw), 0, -Math.sin(inputState.cameraYaw)).normalize();
      if (inputState.keys.has('KeyW') || inputState.keys.has('ArrowUp')) _move.add(_fwd);
      if (inputState.keys.has('KeyS') || inputState.keys.has('ArrowDown')) _move.sub(_fwd);
      if (inputState.keys.has('KeyD') || inputState.keys.has('ArrowRight')) {
        _move.add(_right);
        strafeRight = true;
      }
      if (inputState.keys.has('KeyA') || inputState.keys.has('ArrowLeft')) {
        _move.sub(_right);
        strafeLeft = true;
      }
    }

    const hasMove = _move.lengthSq() > 0.001;
    const canSprint = hasMove && wantsSprint && !inputState.staminaExhausted && inputState.stamina > 2;
    if (canSprint) {
      inputState.stamina = Math.max(0, inputState.stamina - 24 * dt);
      if (inputState.stamina <= 0.1) inputState.staminaExhausted = true;
    } else {
      const regenRate = hasMove ? 9 : 18;
      inputState.stamina = Math.min(100, inputState.stamina + regenRate * dt);
      if (inputState.staminaExhausted && inputState.stamina >= 25) {
        inputState.staminaExhausted = false;
      }
    }

    // Gentle optional camera follow-steer when turning with A/D outdoors without mouse drag
    const indoorsBefore = inputState.currentRoomId !== null;
    if (
      !frozen &&
      !indoorsBefore &&
      st.cameraMode === 'thirdperson' &&
      !draggingRef.current &&
      document.pointerLockElement !== gl.domElement &&
      strafeLeft !== strafeRight
    ) {
      inputState.cameraYaw += (strafeLeft ? 1 : -1) * 0.42 * dt;
    }

    // True post-collision velocity physics: Walk = 1.95 m/s, Sprint = 3.75 m/s
    let targetVx = 0;
    let targetVz = 0;
    if (hasMove) {
      _move.normalize();
      const targetSpeed = canSprint ? 3.75 : 1.95;
      targetVx = _move.x * targetSpeed;
      targetVz = _move.z * targetSpeed;
    }

    const blend = hasMove ? 1 - Math.exp(-13 * dt) : 1 - Math.exp(-16 * dt);
    velRef.current.x += (targetVx - velRef.current.x) * blend;
    velRef.current.z += (targetVz - velRef.current.z) * blend;
    if (!hasMove && Math.hypot(velRef.current.x, velRef.current.z) < 0.06) {
      velRef.current.x = 0;
      velRef.current.z = 0;
    }

    const prevX = inputState.playerPos.x;
    const prevZ = inputState.playerPos.z;
    const prevYaw = inputState.playerYaw;

    // Move & collide EVERY frame (both accelerating and decelerating)
    if (velRef.current.x !== 0 || velRef.current.z !== 0) {
      inputState.playerPos.x += velRef.current.x * dt;
      inputState.playerPos.z += velRef.current.z * dt;
      resolvePlayerCollisions(inputState.playerPos, 0.36, st.expansions.laundry_room);
      resolveCharacterSeparation(inputState.playerPos, null, 0.72);
      resolvePlayerCollisions(inputState.playerPos, 0.36, st.expansions.laundry_room);
    }

    // Sync velocity back to TRUE post-collision displacement (zero wall moonwalk / stop-in-place!)
    const realVx = dt > 0.0001 ? (inputState.playerPos.x - prevX) / dt : 0;
    const realVz = dt > 0.0001 ? (inputState.playerPos.z - prevZ) / dt : 0;
    velRef.current.x = realVx;
    velRef.current.z = realVz;
    const realSpeed = Math.hypot(realVx, realVz);

    inputState.speed = realSpeed;
    inputState.isMoving = realSpeed > 0.14;
    inputState.isSprinting = canSprint && realSpeed > 2.2;

    if (hasMove && realSpeed > 0.12) {
      const targetYaw = Math.atan2(_move.x, _move.z);
      const diff = wrapAngle(targetYaw - inputState.playerYaw);
      inputState.playerYaw += diff * Math.min(1, dt * 11);
    }

    turnRateRef.current = dt > 0.0001 ? wrapAngle(inputState.playerYaw - prevYaw) / dt : 0;

    // Smooth physical walkway step-up height grounding
    const groundY = getGroundHeight(inputState.playerPos.x, inputState.playerPos.z);
    inputState.playerPos.y += (groundY - inputState.playerPos.y) * Math.min(1, dt * 14);
    inputState.currentRoomId = detectRoomAt(inputState.playerPos.x, inputState.playerPos.z);

    // Contextual Real-Life Player Action & Living Head-Look
    const pulseActive = inputState.actionPulse && inputState.simTime < inputState.actionPulse.until;
    if (st.activeDialogue) {
      playerActionRef.current = 'Talk';
      const speakingGuest = GUESTS.find((g) => g.dialogueId === st.activeDialogue?.id);
      const np = speakingGuest ? inputState.npcPositions[speakingGuest.id] : null;
      if (np) {
        const faceYaw = Math.atan2(np.x - inputState.playerPos.x, np.z - inputState.playerPos.z);
        inputState.playerYaw += wrapAngle(faceYaw - inputState.playerYaw) * Math.min(1, dt * 6);
        lookOffsetRef.current = 0;
      }
    } else if (!inputState.isMoving && pulseActive && inputState.actionPulse?.kind === 'talk') {
      playerActionRef.current = 'Talk';
    } else if (!inputState.isMoving && pulseActive) {
      playerActionRef.current = 'Wave';
    } else {
      playerActionRef.current = 'Idle';
      let foundLook = 0;
      let bestDist = 3.8;
      for (const k in inputState.npcPositions) {
        const np = inputState.npcPositions[k];
        const d = Math.hypot(np.x - inputState.playerPos.x, np.z - inputState.playerPos.z);
        if (d < bestDist) {
          bestDist = d;
          foundLook = wrapAngle(
            Math.atan2(np.x - inputState.playerPos.x, np.z - inputState.playerPos.z) - inputState.playerYaw
          );
        }
      }
      lookOffsetRef.current = foundLook;
    }

    if (playerRef.current) {
      playerRef.current.position.copy(inputState.playerPos);
      playerRef.current.rotation.y = inputState.playerYaw;
      playerRef.current.visible = st.cameraMode === 'thirdperson';
    }

    // Real-Life Tactical Flashlight ([F]) following camera look vector
    if (flashRef.current && st.flashlightOn) {
      flashRef.current.position.set(
        inputState.playerPos.x,
        inputState.playerPos.y + 1.48,
        inputState.playerPos.z
      );
      flashTarget.position.set(
        inputState.playerPos.x - Math.sin(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 10,
        inputState.playerPos.y + 1.35 - Math.sin(inputState.cameraPitch) * 6,
        inputState.playerPos.z - Math.cos(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 10
      );
      flashTarget.updateMatrixWorld();
    }

    const indoors = inputState.currentRoomId !== null;
    if (st.cameraMode === 'firstperson') {
      _desiredCam.set(inputState.playerPos.x, inputState.playerPos.y + 1.62, inputState.playerPos.z);
      if (justWarped) camera.position.copy(_desiredCam);
      else camera.position.lerp(_desiredCam, Math.min(1, dt * 16));
      const lookX =
        camera.position.x - Math.sin(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      const lookY = camera.position.y - Math.sin(inputState.cameraPitch) * 4;
      const lookZ =
        camera.position.z - Math.cos(inputState.cameraYaw) * Math.cos(inputState.cameraPitch) * 6;
      camera.lookAt(lookX, lookY, lookZ);
    } else if (indoors) {
      _shoulder.set(inputState.playerPos.x, inputState.playerPos.y + 1.42, inputState.playerPos.z);
      const rDist = 2.4;
      _desiredCam.set(
        inputState.playerPos.x + Math.sin(inputState.cameraYaw) * rDist,
        inputState.playerPos.y + 1.78,
        inputState.playerPos.z + Math.cos(inputState.cameraYaw) * rDist
      );
      clipCameraSegment(_shoulder, _desiredCam, _clippedCam, true, inputState.currentRoomId);
      if (justWarped) camera.position.copy(_clippedCam);
      else camera.position.lerp(_clippedCam, Math.min(1, dt * 13));
      // Follow cameraYaw indoors so turning around to exit a room looks straight out the door!
      _camTarget.set(
        inputState.playerPos.x - Math.sin(inputState.cameraYaw) * 0.65,
        inputState.playerPos.y + 1.35,
        inputState.playerPos.z - Math.cos(inputState.cameraYaw) * 0.65
      );
      camera.lookAt(_camTarget);
    } else {
      // Smart walkway camera pulls closer on the covered porch so parked cars & poles stay out of frame
      const onWalkway =
        inputState.playerPos.z <= -0.6 &&
        inputState.playerPos.z >= -4.25 &&
        inputState.playerPos.x >= -18.5 &&
        inputState.playerPos.x <= 22.8;
      _shoulder.set(inputState.playerPos.x, inputState.playerPos.y + 1.48, inputState.playerPos.z);
      const dist = onWalkway ? 3.35 : 5.0;
      const height = onWalkway
        ? inputState.playerPos.y + 1.75 + Math.sin(inputState.cameraPitch) * 1.9
        : inputState.playerPos.y + 1.95 + Math.sin(inputState.cameraPitch) * 2.4;
      const hDist = Math.cos(inputState.cameraPitch) * dist;
      const offX = Math.cos(inputState.cameraYaw) * (onWalkway ? 0.25 : 0.4);
      const offZ = -Math.sin(inputState.cameraYaw) * (onWalkway ? 0.25 : 0.4);
      _desiredCam.set(
        inputState.playerPos.x + Math.sin(inputState.cameraYaw) * hDist + offX,
        Math.max(1.05, height),
        inputState.playerPos.z + Math.cos(inputState.cameraYaw) * hDist + offZ
      );
      clipCameraSegment(_shoulder, _desiredCam, _clippedCam, false, null);
      if (justWarped) camera.position.copy(_clippedCam);
      else camera.position.lerp(_clippedCam, Math.min(1, dt * 11));
      _camTarget.set(
        inputState.playerPos.x + offX * 0.35,
        inputState.playerPos.y + 1.25,
        inputState.playerPos.z + offZ * 0.35
      );
      camera.lookAt(_camTarget);
    }

    const prompt = computeNearestPrompt(st);
    inputState.nearbyPrompt = prompt;
    if ((prompt?.id ?? null) !== prevPromptIdRef.current) {
      prevPromptIdRef.current = prompt?.id ?? null;
      window.dispatchEvent(new CustomEvent('motel:prompt', { detail: prompt }));
    }
  });

  return (
    <group>
      <primitive object={flashTarget} />
      {flashlightOn && screen === 'playing' && (
        <spotLight
          ref={flashRef}
          target={flashTarget}
          color="#fff2d6"
          intensity={18}
          distance={24}
          angle={0.48}
          penumbra={0.65}
          decay={2}
          castShadow={false}
        />
      )}

      <group ref={playerRef} position={[-13.0, 0.005, -0.5]}>
        <RiggedCharacter
          human="ryan_smart"
          targetHeight={1.78}
          getSpeed={() => inputState.speed}
          getSprinting={() => inputState.isSprinting}
          getAction={() => playerActionRef.current}
          getTurnRate={() => turnRateRef.current}
          getLookYawOffset={() => lookOffsetRef.current}
          onFootstep={() => audioEngine.playFootstep(inputState.isSprinting, inputState.currentRoomId !== null)}
        />
      </group>

      {screen !== 'intro' &&
        guests.map((g, i) => {
          if (g.status === 'departed' || g.status === 'reported') return null;
          return (
            <WalkingGuestNPC
              key={g.id}
              guestId={g.id}
              checkedInRoomId={g.status === 'waiting' ? null : g.roomId}
              phaseOffset={i * 1.15}
            />
          );
        })}
    </group>
  );
};

function computeNearestPrompt(
  st: ReturnType<typeof useGameStore.getState>
): NearbyPrompt | null {
  const px = inputState.playerPos.x;
  const pz = inputState.playerPos.z;
  const roomId = inputState.currentRoomId;

  if (st.activeEvent) {
    const ev = DYNAMIC_EVENTS[st.activeEvent];
    if (Math.hypot(px - ev.pos[0], pz - ev.pos[2]) < 3.8) {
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
    if (
      roomId === 4 &&
      !rState.clueInspected &&
      Math.hypot(px - (rDef.centerX - 1.2), pz - (rDef.centerZ + 1.6)) < 2.2
    ) {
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
    const livePos = inputState.npcPositions[g.id];
    const gx = livePos ? livePos.x : -10 + i * 4;
    const gz = livePos ? livePos.z : -2.35;
    if (Math.hypot(px - gx, pz - gz) < 2.6) {
      return {
        id: `guest_${g.id}`,
        label: g.dialogueCompleted ? `[E] Greet ${def.name}` : `[E] Talk to ${def.name}`,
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
      sublabel: `Clues: ${Math.min(2, st.cluesFound.length)}/2`,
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
  if (p.actionType === 'clean_task' && p.roomId && p.taskId) st.cleanRoomTask(p.roomId, p.taskId);
  else if (p.actionType === 'fix_power' && p.roomId) st.fixRoomPower(p.roomId);
  else if (p.actionType === 'inspect_clue' && p.roomId) st.inspectRoomClue(p.roomId);
  else if (p.actionType === 'guest' && p.guestId) {
    const gDef = GUESTS.find((g) => g.id === p.guestId);
    if (gDef) st.openDialogue(gDef.dialogueId);
  } else if (p.actionType === 'reception') st.toggleTablet(true, 'ledger');
  else if (p.actionType === 'event') st.resolveActiveEvent();
  else if (p.actionType === 'basement_hatch') st.toggleTablet(true, 'expansions');
  else if (p.actionType === 'synergy_gas' || p.actionType === 'synergy_diner')
    st.toggleTablet(true, 'synergy');
}
