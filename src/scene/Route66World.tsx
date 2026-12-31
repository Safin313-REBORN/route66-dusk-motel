import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  FLOOR_STYLES,
  GUESTS,
  ROOM_DEFS,
  RoomState,
  WALL_STYLES,
} from '../data/motelData';
import { useGameStore } from '../state/gameStore';
import { inputState } from '../core/InputState';
import {
  getCobwebTexture,
  getContactShadowTexture,
  getHighwayStripeTexture,
  getMotelSignFaceTexture,
  getParkingBayTexture,
  getPBRSet,
  getVacancyTextTexture,
  makeTextSignTexture,
} from '../core/PBRTextures';
import { PHProp } from './PolyHavenModels';
import { FurnitureMesh } from './FurnitureAndProps';
import { RealCar, RealCarModel } from './ScannedCar';
import { DuskLanterns } from './DuskLanterns';
import { WindGrassAndLeaves } from './WindGrassAndLeaves';
import { dynamicReflectionState, registerDynamicReflective } from './DynamicReflections';
import { MotionBlurTrail } from './PerObjectMotionBlur';

// Bay car roster: ZERO extruded/toy sedans — every single vehicle is a real sculpted GLB!
const GUEST_CAR_MODEL: Record<number, RealCarModel> = {
  0: 'suv',
  2: 'porsche',
  3: 'ferrari',
  4: 'concept',
};

// Subtle distant Southwest horizon mesas (far back so they let the real HDRI sky breathe!)
const DesertMesas: React.FC = () => {
  const mesas = useMemo(
    () => [
      { pos: [-118, 4.5, -135] as [number, number, number], rTop: 26, rBot: 48, h: 10, rotY: 0.3, col: '#4a3d36' },
      { pos: [-45, 5.2, -155] as [number, number, number], rTop: 34, rBot: 64, h: 12, rotY: 0.9, col: '#493c36' },
      { pos: [35, 4.8, -160] as [number, number, number], rTop: 36, rBot: 68, h: 11, rotY: 1.4, col: '#473a35' },
      { pos: [115, 4.5, -135] as [number, number, number], rTop: 28, rBot: 50, h: 10, rotY: 0.6, col: '#453833' },
      { pos: [148, 5.0, -18] as [number, number, number], rTop: 26, rBot: 50, h: 12, rotY: 2.1, col: '#423631' },
      { pos: [-148, 5.0, -18] as [number, number, number], rTop: 26, rBot: 50, h: 12, rotY: 1.8, col: '#453832' },
    ],
    []
  );

  return (
    <group>
      {mesas.map((m, i) => (
        <mesh key={i} position={m.pos} rotation={[0, m.rotY, 0]}>
          <cylinderGeometry args={[m.rTop, m.rBot, m.h, 12]} />
          <meshStandardMaterial color={m.col} roughness={0.98} metalness={0} />
        </mesh>
      ))}
    </group>
  );
};

// Classic Route 66 wooden telephone poles along far north easement (Z = -19.5 — NEVER blocks camera!)
const HighwayPowerLines: React.FC = () => {
  const poleXs = useMemo(() => [-90, -62, -38, -14, 10, 34, 58, 86], []);
  const barkTex = useMemo(() => getPBRSet('bark', 1, 3), []);

  const lineGeos = useMemo(() => {
    const geos: THREE.TubeGeometry[] = [];
    for (let i = 0; i < poleXs.length - 1; i++) {
      const x0 = poleXs[i];
      const x1 = poleXs[i + 1];
      for (const dz of [-0.65, 0.65]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 8; k++) {
          const u = k / 8;
          const x = THREE.MathUtils.lerp(x0, x1, u);
          const sag = Math.sin(u * Math.PI) * 0.52;
          pts.push(new THREE.Vector3(x, 7.65 - sag, -19.5 + dz));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        geos.push(new THREE.TubeGeometry(curve, 12, 0.016, 4, false));
      }
    }
    return geos;
  }, [poleXs]);

  useEffect(() => {
    return () => {
      lineGeos.forEach((g) => g.dispose());
    };
  }, [lineGeos]);

  return (
    <group>
      {poleXs.map((px, i) => (
        <group key={i} position={[px, 0, -19.5]}>
          <mesh position={[0, 4.0, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.13, 8.0, 8]} />
            <meshStandardMaterial map={barkTex.map} color="#4e3c2d" roughness={0.94} />
          </mesh>
          <mesh position={[0, 7.55, 0]} castShadow>
            <boxGeometry args={[0.12, 0.14, 1.8]} />
            <meshStandardMaterial map={barkTex.map} color="#473628" roughness={0.92} />
          </mesh>
        </group>
      ))}
      {lineGeos.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial color="#181718" />
        </mesh>
      ))}
    </group>
  );
};

const ContactBlob: React.FC<{ pos: [number, number, number]; size?: number; opacity?: number }> = ({
  pos,
  size = 1.2,
  opacity = 0.72,
}) => {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  return (
    <mesh position={[pos[0], pos[1] + 0.014, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={opacity} />
    </mesh>
  );
};

const NeonTotemSign: React.FC<{ billboardOn: boolean }> = ({ billboardOn }) => {
  const signTex = useMemo(() => getMotelSignFaceTexture(), []);
  const vacOnTex = useMemo(() => getVacancyTextTexture(true), []);
  const vacOffTex = useMemo(() => getVacancyTextTexture(false), []);
  const concreteTex = useMemo(() => getPBRSet('stucco', 1, 1), []);
  const rustTex = useMemo(() => getPBRSet('rust', 1, 2), []);
  const vacMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pointRef = useRef<THREE.PointLight>(null);
  const blinkStateRef = useRef(true);

  useFrame(() => {
    const t = inputState.simTime;
    const outage = useGameStore.getState().activeEvent === 'power_outage';
    const flicker = outage ? 0.08 : 0.94 + Math.sin(t * 21) * 0.04;
    const showC = !outage && (Math.sin(t * 14.5) > 0.45 || Math.sin(t * 2.9) > 0.8);
    if (vacMatRef.current) {
      if (showC !== blinkStateRef.current) {
        blinkStateRef.current = showC;
        vacMatRef.current.map = showC ? vacOnTex : vacOffTex;
        vacMatRef.current.emissiveMap = showC ? vacOnTex : vacOffTex;
        vacMatRef.current.needsUpdate = true;
      }
      vacMatRef.current.emissiveIntensity = outage ? 0.06 : 1.45 * flicker;
    }
    if (pointRef.current) pointRef.current.intensity = outage ? 0.35 : 5.2 * flicker;
  });

  return (
    <group position={[-12.5, 0, 13.5]}>
      <ContactBlob pos={[0, 0, 0]} size={3.6} opacity={0.85} />
      {/* Weathered concrete plinth */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.84, 1.35]} />
        <meshStandardMaterial
          map={concreteTex.map}
          normalMap={concreteTex.normalMap}
          roughnessMap={concreteTex.roughnessMap}
          color="#7c756c"
          roughness={0.94}
        />
      </mesh>
      {/* Twin rusty steel I-poles */}
      {[-0.78, 0.78].map((px, i) => (
        <mesh key={i} position={[px, 3.25, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.12, 6.0, 12]} />
          <meshStandardMaterial map={rustTex.map} normalMap={rustTex.normalMap} color="#4d3d35" metalness={0.62} roughness={0.68} />
        </mesh>
      ))}
      {/* Main sign cabinet */}
      <mesh position={[0, 5.2, 0]} castShadow>
        <boxGeometry args={[4.5, 2.25, 0.46]} />
        <meshStandardMaterial map={rustTex.map} color="#28292e" metalness={0.55} roughness={0.6} />
      </mesh>
      <mesh position={[0, 5.2, 0.24]}>
        <planeGeometry args={[4.3, 2.05]} />
        <meshStandardMaterial
          map={signTex}
          emissive="#ff9f66"
          emissiveMap={signTex}
          emissiveIntensity={billboardOn ? 1.35 : 1.0}
          roughness={0.42}
        />
      </mesh>
      <mesh position={[0, 5.2, -0.24]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[4.3, 2.05]} />
        <meshStandardMaterial
          map={signTex}
          emissive="#ff9f66"
          emissiveMap={signTex}
          emissiveIntensity={0.9}
          roughness={0.42}
        />
      </mesh>
      {/* Lower "VACANCY" neon marquee with flickering broken C */}
      <mesh position={[0, 3.55, 0]} castShadow>
        <boxGeometry args={[3.55, 0.86, 0.36]} />
        <meshStandardMaterial map={rustTex.map} color="#1f1e20" metalness={0.5} roughness={0.6} />
      </mesh>
      <mesh position={[0, 3.55, 0.19]}>
        <planeGeometry args={[3.35, 0.72]} />
        <meshStandardMaterial
          ref={vacMatRef}
          map={vacOnTex}
          emissive="#ff7b5e"
          emissiveMap={vacOnTex}
          emissiveIntensity={1.45}
        />
      </mesh>
      <pointLight ref={pointRef} position={[0, 4.4, 2.2]} color="#ff9054" intensity={5.2} distance={22} decay={2} />
    </group>
  );
};

const MovingHighwayTraffic: React.FC<{ trafficBoost: boolean }> = ({ trafficBoost }) => {
  const car1Ref = useRef<THREE.Group>(null);
  const car2Ref = useRef<THREE.Group>(null);
  const car3Ref = useRef<THREE.Group>(null);
  const speedMultRef = useRef(1.0);

  useFrame(() => {
    const t = inputState.simTime;
    const speedMult = trafficBoost ? 1.3 : 1.0;
    speedMultRef.current = speedMult;
    if (car1Ref.current) car1Ref.current.position.x = -80 + ((t * 14 * speedMult) % 160);
    if (car2Ref.current) car2Ref.current.position.x = 80 - ((t * 12.5 * speedMult + 42) % 160);
    if (car3Ref.current) car3Ref.current.position.x = -80 + ((t * 16.5 * speedMult + 95) % 160);
  });

  return (
    <group>
      <group ref={car1Ref} position={[-20, 0, 21.8]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <RealCar model="porsche" color="#475866" position={[0, 0, 0]} headlightsOn />
          <MotionBlurTrail kind="car" color="#7d8f9e" getSpeed={() => 14 * speedMultRef.current} />
        </group>
      </group>
      <group ref={car2Ref} position={[25, 0, 26.2]}>
        <group rotation={[0, -Math.PI / 2, 0]}>
          <RealCar model="suv" color="#6e3e36" position={[0, 0, 0]} headlightsOn />
          <MotionBlurTrail kind="car" color="#96635c" getSpeed={() => 12.5 * speedMultRef.current} />
        </group>
      </group>
      <group ref={car3Ref} position={[-55, 0, 21.8]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <RealCar model="concept" color="#353b44" position={[0, 0, 0]} headlightsOn />
          <MotionBlurTrail kind="car" color="#68707d" getSpeed={() => 16.5 * speedMultRef.current} />
        </group>
      </group>
    </group>
  );
};

const MotelRoomUnit: React.FC<{
  room: RoomState;
  centerX: number;
  centerZ: number;
  isCurrentRoom: boolean;
}> = ({ room, centerX, centerZ, isCurrentRoom }) => {
  const wallDef = WALL_STYLES[room.wallStyle];
  const floorDef = FLOOR_STYLES[room.floorStyle];
  const wallTexKey = room.wallStyle === 'ruined' ? 'peeling' : wallDef.textureKey;
  const wallTex = useMemo(() => getPBRSet(wallTexKey, 2, 1), [wallTexKey]);
  const floorTex = useMemo(() => getPBRSet(floorDef.textureKey, 2, 2), [floorDef.textureKey]);
  const exteriorTex = useMemo(() => getPBRSet('stucco', 1, 1), []);
  const woodTex = useMemo(() => getPBRSet('planks', 1, 2), []);
  const cobwebTex = useMemo(() => getCobwebTexture(), []);

  // Fast, razor-sharp PBR wall material for Room 01-06 (eliminates 14-tap POM GPU lag!)
  const roomWallPomMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: wallTex.map,
      normalMap: wallTex.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: wallTex.roughnessMap,
      aoMap: wallTex.aoMap,
      color: new THREE.Color(wallDef.tint),
      roughness: 0.88,
    });
  }, [wallTex, wallDef.tint]);

  useEffect(() => () => roomWallPomMat.dispose(), [roomWallPomMat]);
  const plaqueTex = useMemo(
    () =>
      makeTextSignTexture(
        `0${room.id}`,
        room.occupantId ? 'OCCUPIED' : room.archetype === 'Ruined' ? 'CLOSED' : 'OPEN',
        '#171b22',
        '#e8c48b',
        '#9cb2c4'
      ),
    [room.id, room.occupantId, room.archetype]
  );

  const activeTool = useGameStore((s) => s.activeTool);
  const selectedFurnitureId = useGameStore((s) => s.selectedFurnitureId);
  const furnitureRotation = useGameStore((s) => s.furnitureRotation);
  const placeFurniture = useGameStore((s) => s.placeFurniture);
  const outage = useGameStore((s) => s.activeEvent === 'power_outage');

  const bulbColor =
    room.archetype === 'Shady Hideout' ? '#ff8b78' : room.archetype === 'Luxury Resort' ? '#ffe0b3' : '#ffc98a';

  return (
    <group position={[centerX, 0, centerZ]}>
      {/* Floor slab (clickable for Tool 4 snap placement) */}
      <mesh
        position={[0, 0.04, 0]}
        receiveShadow
        onClick={(e) => {
          if (activeTool === 4) {
            e.stopPropagation();
            const lx = e.point.x - centerX;
            const lz = e.point.z - centerZ;
            placeFurniture(room.id, selectedFurnitureId, Math.round(lx * 2) / 2, Math.round(lz * 2) / 2, furnitureRotation);
          }
        }}
      >
        <boxGeometry args={[4.8, 0.08, 6.4]} />
        <meshStandardMaterial
          map={floorTex.map}
          normalMap={floorTex.normalMap}
          roughnessMap={floorTex.roughnessMap}
          color={floorDef.tint}
          roughness={floorDef.id === 'marble' ? 0.3 : 0.88}
        />
      </mesh>

      {/* Back North Wall (oversized 5.1m width to eliminate corner sky slits!) w/ POM depth */}
      <mesh position={[0, 1.6, -3.2]} material={roomWallPomMat} castShadow receiveShadow>
        <boxGeometry args={[5.1, 3.2, 0.28]} />
      </mesh>
      {/* Interior baseboard molding along back & side walls */}
      <mesh position={[0, 0.14, -3.05]}>
        <boxGeometry args={[4.85, 0.14, 0.06]} />
        <meshStandardMaterial color="#342b24" roughness={0.85} />
      </mesh>

      {/* West Interior Partition */}
      <mesh position={[-2.4, 1.6, 0]} material={roomWallPomMat} castShadow receiveShadow>
        <boxGeometry args={[0.24, 3.2, 6.6]} />
      </mesh>
      {/* East Interior Partition closing corner seam tightly! */}
      <mesh position={[2.4, 1.6, 0]} material={roomWallPomMat} castShadow receiveShadow>
        <boxGeometry args={[0.24, 3.2, 6.6]} />
      </mesh>

      {/* Front South Exterior Wall (independent weathered stucco!) */}
      <mesh position={[-1.62, 1.6, 3.2]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 3.2, 0.22]} />
        <meshStandardMaterial map={exteriorTex.map} normalMap={exteriorTex.normalMap} roughnessMap={exteriorTex.roughnessMap} color="#8c8070" roughness={0.92} />
      </mesh>
      <mesh position={[1.62, 1.6, 3.2]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 3.2, 0.22]} />
        <meshStandardMaterial map={exteriorTex.map} normalMap={exteriorTex.normalMap} roughnessMap={exteriorTex.roughnessMap} color="#8c8070" roughness={0.92} />
      </mesh>
      {/* Matching lintel header */}
      <mesh position={[0, 2.75, 3.2]} castShadow>
        <boxGeometry args={[1.7, 0.9, 0.24]} />
        <meshStandardMaterial map={exteriorTex.map} normalMap={exteriorTex.normalMap} color="#837768" roughness={0.92} />
      </mesh>
      {/* Door frame trim & ajar weathered wooden door */}
      <mesh position={[-0.82, 1.15, 3.25]}>
        <boxGeometry args={[0.09, 2.3, 0.28]} />
        <meshStandardMaterial color="#2f2924" roughness={0.78} />
      </mesh>
      <mesh position={[0.82, 1.15, 3.25]}>
        <boxGeometry args={[0.09, 2.3, 0.28]} />
        <meshStandardMaterial color="#2f2924" roughness={0.78} />
      </mesh>
      <group position={[-0.78, 1.12, 3.12]} rotation={[0, 1.18, 0]}>
        <mesh position={[0.42, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.84, 2.18, 0.06]} />
          <meshStandardMaterial map={woodTex.map} color="#5e4938" roughness={0.82} />
        </mesh>
        <mesh position={[0.74, -0.04, 0.05]}>
          <sphereGeometry args={[0.032, 10, 8]} />
          <meshStandardMaterial color="#b99358" metalness={0.85} roughness={0.28} />
        </mesh>
      </group>

      {/* Exterior glowing room plaque + muted warm iron cage porch sconce */}
      <mesh position={[-1.4, 1.75, 3.34]}>
        <planeGeometry args={[0.72, 0.34]} />
        <meshStandardMaterial map={plaqueTex} emissive="#c8a46b" emissiveMap={plaqueTex} emissiveIntensity={0.32} />
      </mesh>
      <group position={[1.38, 2.22, 3.36]}>
        <mesh>
          <boxGeometry args={[0.18, 0.28, 0.14]} />
          <meshStandardMaterial color="#23201e" roughness={0.72} metalness={0.75} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <boxGeometry args={[0.1, 0.18, 0.08]} />
          <meshStandardMaterial
            color="#e6b87c"
            emissive="#e09446"
            emissiveIntensity={outage ? 0.05 : 1.05}
          />
        </mesh>
      </group>

      {/* Back window with solid frame & mullions */}
      <group position={[1.35, 1.55, -3.07]}>
        <mesh>
          <boxGeometry args={[1.32, 1.18, 0.1]} />
          <meshStandardMaterial color="#342a22" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[1.14, 1.0]} />
          <meshStandardMaterial
            color="#1a2430"
            emissive={room.occupantId ? '#ffaa62' : '#25364a'}
            emissiveIntensity={room.occupantId ? 0.45 : 0.16}
            roughness={0.14}
            metalness={0.7}
          />
        </mesh>
        <mesh position={[0, 0, 0.075]}>
          <boxGeometry args={[0.05, 1.02, 0.04]} />
          <meshStandardMaterial color="#2a221c" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.075]}>
          <boxGeometry args={[1.16, 0.05, 0.04]} />
          <meshStandardMaterial color="#2a221c" roughness={0.8} />
        </mesh>
      </group>

      {/* Overhead bulb fixture */}
      <mesh position={[0, 2.95, 0]}>
        <cylinderGeometry args={[0.14, 0.2, 0.14, 12]} />
        <meshStandardMaterial
          color="#fff1db"
          emissive={bulbColor}
          emissiveIntensity={outage ? 0.05 : room.powerFixed ? 1.4 : 0.55}
        />
      </mesh>
      {!outage && (isCurrentRoom || room.id === 1 || room.occupantId) && (
        <pointLight position={[0, 2.6, 0]} color={bulbColor} intensity={room.powerFixed ? 3.8 : 1.9} distance={10} decay={2} />
      )}

      {/* Room 04 Secret Floorboard Clue Marker */}
      {room.id === 4 && !room.clueInspected && (
        <mesh position={[-1.2, 0.1, 1.6]} rotation={[-Math.PI / 2, 0, 0.18]}>
          <planeGeometry args={[0.55, 0.36]} />
          <meshStandardMaterial color="#b59457" emissive="#c8a46b" emissiveIntensity={0.6} />
        </mesh>
      )}

      {/* Interactive Cleaning Tasks */}
      {room.tasks.map((task) => {
        if (task.done) return null;
        if (task.kind === 'trash' && task.id.endsWith('t1')) {
          return (
            <group key={task.id} position={[task.x, 0.08, task.z]}>
              <ContactBlob pos={[0, 0.002, 0]} size={0.85} opacity={0.8} />
              <PHProp name="trashbag" position={[0, 0, 0]} scale={0.95} />
            </group>
          );
        }
        if (task.kind === 'trash') {
          return (
            <group key={task.id} position={[task.x, 0.08, task.z]}>
              <ContactBlob pos={[0, 0.002, 0]} size={0.85} opacity={0.78} />
              <PHProp name="cardboard_box_01" position={[0, 0, 0]} scale={1.1} rotation={[0, 0.4, 0]} />
            </group>
          );
        }
        if (task.kind === 'stain') {
          return (
            <mesh key={task.id} position={[task.x, 0.095, task.z]} rotation={[-Math.PI / 2, 0, 0.3]}>
              <circleGeometry args={[0.72, 18]} />
              <meshStandardMaterial color="#2a221b" transparent opacity={0.72} roughness={0.5} />
            </mesh>
          );
        }
        if (task.kind === 'cobweb') {
          return (
            <mesh key={task.id} position={[task.x, task.y, task.z]} rotation={[0, Math.PI / 4, 0]}>
              <planeGeometry args={[0.78, 0.78]} />
              <meshBasicMaterial map={cobwebTex} transparent opacity={0.38} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          );
        }
        // Weathered nailed crossed window boards anchored cleanly to back window frame (x = 1.35)!
        return (
          <group key={task.id} position={[1.35, 1.55, -2.97]}>
            <mesh rotation={[0, 0, 0.16]} castShadow>
              <boxGeometry args={[1.42, 0.16, 0.05]} />
              <meshStandardMaterial map={woodTex.map} color="#5e4936" roughness={0.92} />
            </mesh>
            <mesh position={[0, -0.22, 0.03]} rotation={[0, 0, -0.11]} castShadow>
              <boxGeometry args={[1.38, 0.15, 0.05]} />
              <meshStandardMaterial map={woodTex.map} color="#54402f" roughness={0.94} />
            </mesh>
          </group>
        );
      })}

      {/* Placed Furniture */}
      {room.furniture.map((f) => (
        <FurnitureMesh key={f.uid} id={f.id} position={[f.x, 0.08, f.z]} rotation={f.rot} />
      ))}

      {/* Live Snap Preview Ghost when Tool 4 is active inside this room */}
      {isCurrentRoom && activeTool === 4 && (
        <FurnitureMesh id={selectedFurnitureId} position={[0, 0.09, -1.2]} rotation={furnitureRotation} ghost />
      )}
    </group>
  );
};

export const Route66World: React.FC = () => {
  const rooms = useGameStore((s) => s.rooms);
  const expansions = useGameStore((s) => s.expansions);
  const synergyUpgrades = useGameStore((s) => s.synergyUpgrades);
  const guests = useGameStore((s) => s.guests);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const screen = useGameStore((s) => s.screen);

  const asphalt = useMemo(() => getPBRSet('asphalt', 12, 6), []);
  const desertGround = useMemo(() => getPBRSet('ground', 26, 20), []);
  const concrete = useMemo(() => getPBRSet('concrete', 10, 3), []);
  const stucco = useMemo(() => getPBRSet('stucco', 3, 1), []);
  const brick = useMemo(() => getPBRSet('brick', 3, 1), []);
  const corrugated = useMemo(() => getPBRSet('corrugated', 4, 2), []);
  const woodPBR = useMemo(() => getPBRSet('wood', 2, 2), []);
  const rustPBR = useMemo(() => getPBRSet('rust', 2, 1), []);
  const highwayTex = useMemo(() => getHighwayStripeTexture(), []);
  const bayTex = useMemo(() => getParkingBayTexture(), []);
  const gasSignTex = useMemo(() => makeTextSignTexture('SUNSET FUEL', 'ROUTE 66 GAS · 24H', '#1d2228', '#ff9852', '#c8d6df'), []);
  const dinerSignTex = useMemo(() => makeTextSignTexture('STARLIGHT', 'ROAD DINER · PIE & COFFEE', '#1a2026', '#ff8070', '#84d8eb'), []);
  const officeSignTex = useMemo(() => makeTextSignTexture('OFFICE', 'CHECK-IN & KEYS', '#1b1d22', '#ffcf80', '#d0c4b2'), []);
  const iceSignTex = useMemo(() => makeTextSignTexture('ICE', 'FILTERED · 24H', '#203242', '#9cd8f0', '#dfe8f0'), []);
  const billboardTex = useMemo(() => makeTextSignTexture('SUNSET MOTEL', 'EXIT NOW · VACANCY', '#201e24', '#ff9c5a', '#8fe2f5'), []);

  const currentRoomRef = useRef<number | null>(null);
  const [curRoom, setCurRoom] = React.useState<number | null>(null);
  useFrame(() => {
    if (inputState.currentRoomId !== currentRoomRef.current) {
      currentRoomRef.current = inputState.currentRoomId;
      setCurRoom(inputState.currentRoomId);
    }
  });

  const outage = activeEvent === 'power_outage';

  // Crisp, fast single-pass Poly Haven PBR materials (replaces 14-tap POM for locked 60 FPS!)
  const courtyardAsphaltPom = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: asphalt.roughnessMap,
      aoMap: asphalt.aoMap,
      color: new THREE.Color('#4a4e54'),
      roughness: 0.56,
    });
  }, [asphalt]);

  const walkwayConcretePom = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: concrete.map,
      normalMap: concrete.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: concrete.roughnessMap,
      aoMap: concrete.aoMap,
      color: new THREE.Color('#80786c'),
      roughness: 0.84,
    });
  }, [concrete]);

  const motelStuccoPom = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: stucco.map,
      normalMap: stucco.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: stucco.roughnessMap,
      aoMap: stucco.aoMap,
      color: new THREE.Color('#9c8e7c'),
      roughness: 0.88,
    });
  }, [stucco]);

  // Upgrade #1: Dynamic CubeCamera-reflective storefront dark glass
  const storefrontGlassMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0d1218'),
      emissive: new THREE.Color('#423020'),
      emissiveIntensity: 0.07,
      roughness: 0.05,
      metalness: 0.94,
      envMap: dynamicReflectionState.envMap,
      envMapIntensity: 1.65,
    });
  }, []);

  useEffect(() => {
    storefrontGlassMat.emissiveIntensity = outage ? 0.02 : 0.08;
  }, [storefrontGlassMat, outage]);

  useEffect(() => {
    const unsubGlass = registerDynamicReflective(storefrontGlassMat);
    return () => {
      unsubGlass();
      courtyardAsphaltPom.dispose();
      walkwayConcretePom.dispose();
      motelStuccoPom.dispose();
      storefrontGlassMat.dispose();
    };
  }, [courtyardAsphaltPom, walkwayConcretePom, motelStuccoPom, storefrontGlassMat]);

  return (
    <group>
      {/* Vast Desert Ground */}
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[280, 220]} />
        <meshStandardMaterial
          map={desertGround.map}
          normalMap={desertGround.normalMap}
          roughnessMap={desertGround.roughnessMap}
          color="#6b5c4a"
          roughness={0.96}
        />
      </mesh>

      {/* Distant Layered Southwest Desert Mesas */}
      <DesertMesas />

      {/* Route 66 Highway */}
      <mesh position={[0, 0.005, 24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[220, 12]} />
        <meshStandardMaterial map={highwayTex} roughness={0.62} metalness={0.08} />
      </mesh>
      <HighwayPowerLines />

      {/* Motel Courtyard Asphalt Apron w/ 10-step Parallax Occlusion Mapping (POM) */}
      <mesh position={[2, 0.008, 7]} rotation={[-Math.PI / 2, 0, 0]} material={courtyardAsphaltPom} receiveShadow>
        <planeGeometry args={[48, 22]} />
      </mesh>
      {/* Flush Manhole Cover in Courtyard */}
      <PHProp name="water_manhole_cover" position={[-4.5, 0.015, 8.8]} scale={1.1} castShadow={false} />

      {/* Painted Parking Bays + Concrete Wheel Stops */}
      <mesh position={[2.5, 0.014, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 10]} />
        <meshBasicMaterial map={bayTex} transparent depthWrite={false} />
      </mesh>
      {[-8.0, -3.5, 1.0, 5.5, 10.0, 14.5].map((bx, i) => (
        <mesh key={i} position={[bx, 0.075, -0.35]} castShadow receiveShadow>
          <boxGeometry args={[1.85, 0.14, 0.22]} />
          <meshStandardMaterial map={concrete.map} color="#827c73" roughness={0.94} />
        </mesh>
      ))}

      {/* Covered Concrete Walkway + Flush Beveled Curb Edge along Reception & Rooms 1..6 */}
      <mesh position={[2.2, 0.05, -2.5]} material={walkwayConcretePom} receiveShadow>
        <boxGeometry args={[41.5, 0.1, 3.6]} />
      </mesh>
      <mesh position={[2.2, 0.052, -0.7]} receiveShadow castShadow>
        <boxGeometry args={[41.6, 0.104, 0.22]} />
        <meshStandardMaterial color="#a69e90" roughness={0.78} />
      </mesh>

      {/* Modern Two-Tone Architectural Brick Wainscot & Limestone Ledge (ONLY under solid wall piers — doorways stay 100% open!) */}
      {[
        // Reception piers (-17.5..-14.2 and -11.8..-8.3)
        [-15.9, 3.4],
        [-10.0, 3.4],
        // Rooms 1..6 piers flanking each 1.6m open doorway
        ...[-5.5, -0.5, 4.5, 9.5, 14.5, 19.5].flatMap((cx) => [
          [cx - 1.62, 1.55],
          [cx + 1.62, 1.55],
        ]),
      ].map(([wx, ww], idx) => (
        <group key={`bw_${idx}`} position={[wx, 0, -4.18]}>
          <mesh position={[0, 0.44, 0]} receiveShadow castShadow>
            <boxGeometry args={[ww, 0.78, 0.3]} />
            <meshStandardMaterial map={brick.map} normalMap={brick.normalMap} roughnessMap={brick.roughnessMap} color="#7d4a3a" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.86, 0.04]} receiveShadow>
            <boxGeometry args={[ww + 0.06, 0.08, 0.38]} />
            <meshStandardMaterial color="#c4b8a4" roughness={0.72} />
          </mesh>
        </group>
      ))}

      {/* Continuous Motel Roofline, Exposed Timber Rafters, Modern Trim Fascia & Steel Posts w/ Plinths */}
      <mesh position={[2.2, 3.35, -6.2]} castShadow receiveShadow>
        <boxGeometry args={[41.8, 0.36, 9.8]} />
        <meshStandardMaterial map={corrugated.map} normalMap={corrugated.normalMap} color="#2e2926" roughness={0.78} />
      </mesh>
      <mesh position={[2.2, 3.22, -1.25]}>
        <boxGeometry args={[41.9, 0.22, 0.18]} />
        <meshStandardMaterial map={rustPBR.map} color="#8c4e32" roughness={0.62} />
      </mesh>
      {/* Exposed warm timber soffit beams under porch overhang */}
      {[-16, -12, -8, -4, 0, 4, 8, 12, 16, 20].map((bx, i) => (
        <mesh key={`rf_${i}`} position={[bx, 3.12, -2.75]} castShadow>
          <boxGeometry args={[0.14, 0.14, 2.95]} />
          <meshStandardMaterial map={woodPBR.map} color="#4d3726" roughness={0.8} />
        </mesh>
      ))}
      {/* Roof Gutter Downspouts */}
      {[-17.4, 2.2, 21.8].map((dx, i) => (
        <mesh key={i} position={[dx, 1.65, -1.3]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 3.3, 8]} />
          <meshStandardMaterial color="#34383d" metalness={0.72} roughness={0.5} />
        </mesh>
      ))}
      {[-17.2, -11.4, -7.8, -2.8, 2.2, 7.2, 12.2, 17.2, 21.8].map((px, i) => (
        <group key={i} position={[px, 0, -1.45]}>
          <mesh position={[0, 1.65, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.068, 3.25, 10]} />
            <meshStandardMaterial color="#252930" metalness={0.78} roughness={0.38} />
          </mesh>
          {/* Concrete column plinth base */}
          <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.3, 0.34, 0.3]} />
            <meshStandardMaterial map={concrete.map} color="#9c9488" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Reception Office & Lobby (-17.5..-8.3, -10.8..-4.2) */}
      <group position={[-13.0, 0, -7.5]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[9.2, 0.08, 6.4]} />
          <meshStandardMaterial map={woodPBR.map} normalMap={woodPBR.normalMap} color="#7c5b40" roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.6, -3.2]} material={motelStuccoPom} castShadow receiveShadow>
          <boxGeometry args={[9.2, 3.2, 0.24]} />
        </mesh>
        <mesh position={[-4.55, 1.6, 0]} material={motelStuccoPom} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.2, 6.6]} />
        </mesh>
        <mesh position={[4.55, 1.6, 0]} material={motelStuccoPom} castShadow receiveShadow>
          <boxGeometry args={[0.24, 3.2, 6.6]} />
        </mesh>
        <mesh position={[-2.9, 1.6, 3.2]} material={motelStuccoPom} castShadow>
          <boxGeometry args={[3.4, 3.2, 0.24]} />
        </mesh>
        <mesh position={[2.9, 1.6, 3.2]} material={motelStuccoPom} castShadow>
          <boxGeometry args={[3.4, 3.2, 0.24]} />
        </mesh>
        <mesh position={[0, 2.75, 3.2]} material={motelStuccoPom} castShadow>
          <boxGeometry args={[2.5, 0.9, 0.26]} />
        </mesh>
        {/* Storefront reflective dark glass w/ live CubeCamera reflections & mullions */}
        {[-2.9, 2.9].map((wx, i) => (
          <group key={i} position={[wx, 1.45, 3.34]}>
            <mesh material={storefrontGlassMat}>
              <boxGeometry args={[2.2, 1.45, 0.06]} />
            </mesh>
            <mesh position={[0, 0, 0.04]}>
              <boxGeometry args={[0.06, 1.48, 0.04]} />
              <meshStandardMaterial color="#2b2622" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0, 0.04]}>
              <boxGeometry args={[2.22, 0.06, 0.04]} />
              <meshStandardMaterial color="#2b2622" roughness={0.75} />
            </mesh>
          </group>
        ))}
        <mesh position={[-1.2, 1.15, 3.25]}>
          <boxGeometry args={[0.1, 2.3, 0.28]} />
          <meshStandardMaterial color="#2c2621" roughness={0.72} />
        </mesh>
        <mesh position={[1.2, 1.15, 3.25]}>
          <boxGeometry args={[0.1, 2.3, 0.28]} />
          <meshStandardMaterial color="#2c2621" roughness={0.72} />
        </mesh>
        {/* Glowing OFFICE sign lifted cleanly above roofline fascia! */}
        <mesh position={[0, 4.02, 6.22]}>
          <planeGeometry args={[2.9, 0.92]} />
          <meshStandardMaterial map={officeSignTex} emissive="#ffbc6e" emissiveMap={officeSignTex} emissiveIntensity={outage ? 0.08 : 1.05} />
        </mesh>
        {/* Real Poly Haven Photoscanned Office Desk, Cabinet, CashRegister, Oil Lamp, Sofa, ArmChair & TV */}
        <PHProp name="metal_office_desk" position={[2.6, 0.08, -1.6]} scale={1.0} />
        <PHProp name="drawer_cabinet" position={[-3.4, 0.08, -2.3]} scale={1.0} />
        <PHProp name="Sofa_01" position={[2.8, 0.08, 1.8]} rotation={[0, -Math.PI * 0.5, 0]} scale={0.95} />
        <PHProp name="ArmChair_01" position={[-2.9, 0.08, 1.8]} rotation={[0, Math.PI * 0.35, 0]} scale={0.95} />
        <PHProp name="CashRegister_01" position={[-1.4, 1.06, -0.7]} rotation={[0, 0, 0]} scale={1.0} />
        <PHProp name="vintage_oil_lamp" position={[-2.6, 1.06, -0.7]} scale={1.0} />
        <PHProp name="Television_01" position={[0.4, 1.06, -0.75]} rotation={[0, 0.25, 0]} scale={0.85} />
        <mesh position={[-1.3, 0.54, -0.7]} castShadow receiveShadow>
          <boxGeometry args={[4.8, 1.05, 0.92]} />
          <meshStandardMaterial map={woodPBR.map} color="#5e402c" roughness={0.62} />
        </mesh>
        <mesh position={[-1.5, 1.85, -3.02]}>
          <boxGeometry args={[2.4, 0.85, 0.08]} />
          <meshStandardMaterial color="#3c2b20" roughness={0.7} />
        </mesh>
        <mesh position={[2.2, 1.9, -3.02]}>
          <boxGeometry args={[1.35, 0.85, 0.12]} />
          <meshStandardMaterial color="#1a2026" emissive="#4d7a72" emissiveIntensity={outage ? 0 : 0.5} />
        </mesh>
        {synergyUpgrades.diner_coffee_bar && (
          <mesh position={[1.4, 1.28, -0.7]}>
            <cylinderGeometry args={[0.18, 0.2, 0.42, 14]} />
            <meshStandardMaterial color="#bfc5cc" metalness={0.9} roughness={0.22} />
          </mesh>
        )}
        {!outage && <pointLight position={[0, 2.55, 0.3]} color="#ffbe78" intensity={5.4} distance={15} decay={2} />}
      </group>

      {/* WetFloorSign_01 right outside rain-slicked Reception entrance */}
      <PHProp name="WetFloorSign_01" position={[-11.2, 0.1, -3.8]} rotation={[0, -0.35, 0]} scale={1.1} />

      {/* Courtyard Weathered Enamel Ice Machine beside Reception (zero stark white box!) */}
      <group position={[-8.35, 0.1, -3.85]}>
        <ContactBlob pos={[0, 0, 0]} size={1.6} />
        <mesh position={[0, 0.92, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.12, 1.84, 0.8]} />
          <meshStandardMaterial map={concrete.map} color="#8a8f94" roughness={0.58} metalness={0.32} />
        </mesh>
        <mesh position={[0, 1.52, 0.415]}>
          <planeGeometry args={[0.92, 0.34]} />
          <meshStandardMaterial map={iceSignTex} emissive="#7cc0e0" emissiveMap={iceSignTex} emissiveIntensity={outage ? 0.05 : 0.72} />
        </mesh>
        {/* Front hinged ice chute */}
        <mesh position={[0, 0.62, 0.41]}>
          <boxGeometry args={[0.88, 0.56, 0.04]} />
          <meshStandardMaterial color="#585e64" roughness={0.55} metalness={0.45} />
        </mesh>
      </group>

      {/* Locked Basement Hatch behind Reception */}
      <group position={[-16.2, 0.06, -11.4]}>
        <mesh rotation={[0.25, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.8, 0.14, 1.4]} />
          <meshStandardMaterial color={expansions.locked_basement ? '#5c4c38' : '#3a3430'} roughness={0.85} />
        </mesh>
        {!expansions.locked_basement && (
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[0.35, 0.28, 0.18]} />
            <meshStandardMaterial color="#9e7f48" metalness={0.8} roughness={0.35} />
          </mesh>
        )}
      </group>

      {/* 6 Renovatable Motel Rooms */}
      {ROOM_DEFS.map((def, i) => (
        <MotelRoomUnit key={def.id} room={rooms[i]} centerX={def.centerX} centerZ={def.centerZ} isCurrentRoom={curRoom === def.id} />
      ))}

      {/* Neon Totem Sign */}
      <NeonTotemSign billboardOn={synergyUpgrades.highway_billboard} />

      {/* Courtyard Street Lamps — bulb tucked INSIDE lantern glass housing (y = 3.12, tiny r = 0.065!) */}
      {[
        [-19.0, 0, 12.5],
        [4.0, 0, 13.8],
        [20.5, 0, 12.5],
      ].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <ContactBlob pos={[0, 0, 0]} size={1.1} />
          <PHProp name="street_lamp_01" position={[0, 0, 0]} scale={0.92} />
          <mesh position={[0, 3.12, 0]}>
            <sphereGeometry args={[0.065, 10, 10]} />
            <meshStandardMaterial color="#fff0d4" emissive="#ffb866" emissiveIntensity={outage ? 0.06 : 2.3} />
          </mesh>
          {!outage && i !== 1 && (
            <pointLight position={[0, 3.25, 0]} color="#ffbe7a" intensity={4.8} distance={20} decay={2} />
          )}
        </group>
      ))}

      {/* Small Courtyard Details & Contact Shade (neatly tucked off driving lane!) */}
      <ContactBlob pos={[-18.2, 0, -2.5]} size={1.3} />
      <PHProp name="metal_trash_can" position={[-18.2, 0, -2.5]} scale={1.1} />
      <ContactBlob pos={[23.2, 0, -4.0]} size={1.25} />
      <PHProp name="Barrel_01" position={[23.2, 0, -4.0]} scale={1.0} />
      <PHProp name="wooden_crate_01" position={[-20.2, 0, -3.8]} scale={1.0} rotation={[0, 0.4, 0]} />
      <PHProp name="propane_tank" position={[23.2, 0, -7.2]} scale={1.0} />
      <PHProp name="old_tyre" position={[23.8, 0, -3.0]} scale={1.0} rotation={[0, 0.6, 0]} />
      <PHProp name="fire_hydrant" position={[-21.2, 0, 14.5]} scale={1.0} />
      <PHProp name="exterior_aircon_unit" position={[22.5, 0, -8.5]} rotation={[0, Math.PI / 2, 0]} scale={1.05} />
      <PHProp name="utility_box_01" position={[22.6, 0, -5.0]} rotation={[0, Math.PI / 2, 0]} scale={1.1} />
      <PHProp name="security_light" position={[22.4, 2.55, -5.0]} rotation={[0, Math.PI / 2, 0]} scale={1.0} />
      {outage && (
        <mesh position={[23.0, 1.45, -5.0]}>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color="#ff4433" emissive="#ff3322" emissiveIntensity={3.5} />
        </mesh>
      )}
      <PHProp name="concrete_road_barrier" position={[-20.5, 0, 15.8]} scale={1.0} />
      <PHProp name="concrete_road_barrier" position={[21.5, 0, 15.8]} scale={1.0} />
      {/* Chainlink fence perimeter flanking west & east lot with continuous steel wire panel (QA-017) */}
      <PHProp name="modular_chainlink_fence" position={[-24.2, 0, -4.0]} rotation={[0, Math.PI / 2, 0]} scale={1.0} />
      <PHProp name="modular_chainlink_fence" position={[24.6, 0, -4.0]} rotation={[0, Math.PI / 2, 0]} scale={1.0} />
      <group position={[24.6, 0, -4.2]}>
        {/* Continuous top/bottom steel fence rails & wire mesh filling bare east posts */}
        <mesh position={[0, 2.05, 0]}>
          <boxGeometry args={[0.05, 0.05, 11.4]} />
          <meshStandardMaterial color="#4e555e" metalness={0.82} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[0.05, 0.05, 11.4]} />
          <meshStandardMaterial color="#4e555e" metalness={0.82} roughness={0.38} />
        </mesh>
        <mesh position={[0, 1.06, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[11.4, 1.98]} />
          <meshStandardMaterial
            color="#3d434c"
            metalness={0.75}
            roughness={0.55}
            transparent
            opacity={0.42}
            side={THREE.DoubleSide}
            wireframe
          />
        </mesh>
      </group>

      {/* Parked Guest Cars — ALL Real Sculpted 3D GLB Vehicles centered cleanly in painted stalls! */}
      {guests.map((g, idx) => {
        if (g.status === 'departed' || g.status === 'reported') return null;
        const def = GUESTS[idx];
        const bx = -7.8 + def.parkingBay * 4.5;
        const model = GUEST_CAR_MODEL[def.parkingBay] ?? 'porsche';
        return (
          <RealCar
            key={g.id}
            model={model}
            color={def.parkingBay === 3 ? '#732126' : def.carColor}
            position={[bx, 0, 2.25]}
            rotationY={Math.PI}
          />
        );
      })}

      {/* Uncle Hal's Photoscanned Tarped Vintage Car in Bay 5 */}
      <group position={[14.5, 0, 2.15]}>
        <ContactBlob pos={[0, 0, 0]} size={3.6} opacity={0.85} />
        <PHProp name="covered_car" position={[0, 0, 0]} rotation={[0, Math.PI, 0]} scale={1.05} />
      </group>

      {/* Player's own Porsche parked cleanly in the courtyard (clear of Reception sidewalk & Coin Laundry!) */}
      {screen !== 'intro' && (
        <RealCar
          model="porsche"
          color="#2c3a47"
          position={[-15.4, 0, 6.8]}
          rotationY={Math.PI * 0.85}
        />
      )}

      {/* Unlockable Expansions */}
      {expansions.laundry_room && (
        <group position={[-21.2, 0, 1.5]}>
          <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 3.0, 5.2]} />
            <meshStandardMaterial map={corrugated.map} normalMap={corrugated.normalMap} color="#767d85" roughness={0.78} />
          </mesh>
          <mesh position={[2.22, 1.2, 0]}>
            <boxGeometry args={[0.08, 1.6, 2.8]} />
            <meshStandardMaterial color="#9ecae0" emissive="#6caed1" emissiveIntensity={0.65} />
          </mesh>
        </group>
      )}
      {expansions.bbq_lounge && (
        <group position={[12.5, 0, 9.0]}>
          <mesh position={[0, 0.08, 0]} receiveShadow>
            <boxGeometry args={[6.4, 0.16, 4.4]} />
            <meshStandardMaterial map={woodPBR.map} color="#6b4e38" roughness={0.82} />
          </mesh>
          {[-2.8, 2.8].map((px) =>
            [-1.9, 1.9].map((pz) => (
              <mesh key={`${px}_${pz}`} position={[px, 1.4, pz]} castShadow>
                <boxGeometry args={[0.18, 2.8, 0.18]} />
                <meshStandardMaterial color="#4a3628" roughness={0.85} />
              </mesh>
            ))
          )}
          <mesh position={[0, 2.8, 0]} castShadow>
            <boxGeometry args={[6.2, 0.18, 4.2]} />
            <meshStandardMaterial color="#59402e" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.65, -0.8]} castShadow>
            <boxGeometry args={[1.4, 0.9, 0.7]} />
            <meshStandardMaterial color="#23262b" metalness={0.8} roughness={0.4} />
          </mesh>
          <PHProp name="metal_stool_01" position={[-1.4, 0.16, 0.8]} scale={1.0} />
          <PHProp name="metal_stool_01" position={[1.4, 0.16, 0.8]} scale={1.0} />
        </group>
      )}
      {expansions.pool_hottub && (
        <group position={[1.5, 0, 9.2]}>
          <mesh position={[0, 0.08, 0]} receiveShadow>
            <boxGeometry args={[8.4, 0.16, 5.2]} />
            <meshStandardMaterial map={concrete.map} color="#b2aa9c" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[6.8, 3.6]} />
            <meshStandardMaterial color="#39a2b8" emissive="#1b8ea6" emissiveIntensity={0.85} roughness={0.08} metalness={0.2} />
          </mesh>
        </group>
      )}

      {/* Active Dynamic Event Props */}
      {activeEvent === 'room3_briefcase' && (
        <mesh position={[4.5, 0.24, -3.1]} castShadow>
          <boxGeometry args={[0.56, 0.36, 0.18]} />
          <meshStandardMaterial color="#4c392b" emissive="#c8a46b" emissiveIntensity={0.35} roughness={0.5} />
        </mesh>
      )}
      {activeEvent === 'trash_critter' && (
        <group position={[-7.6, 0, 12.1]}>
          <ContactBlob pos={[0, 0, 0]} size={2.2} opacity={0.78} />
          {/* Tipped metal trash can & spilled trash bag (QA-014 — replaces plain grey sphere!) */}
          <PHProp name="metal_trash_can" position={[-0.65, 0.23, 0.1]} rotation={[0.04, 0.5, Math.PI * 0.48]} scale={0.95} />
          <PHProp name="trashbag" position={[0.25, 0, 0.35]} rotation={[0, 1.1, 0]} scale={0.85} />
          {/* Stylized Desert Raccoon with bandit mask, ears & striped tail */}
          <group position={[0.15, 0, -0.25]} rotation={[0, 0.6, 0]}>
            {/* Torso */}
            <mesh position={[0, 0.2, 0]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
              <capsuleGeometry args={[0.15, 0.32, 6, 10]} />
              <meshStandardMaterial color="#4f4d4b" roughness={0.95} />
            </mesh>
            {/* Head */}
            <mesh position={[0, 0.3, 0.26]} castShadow>
              <sphereGeometry args={[0.125, 10, 10]} />
              <meshStandardMaterial color="#73706c" roughness={0.94} />
            </mesh>
            {/* Bandit mask */}
            <mesh position={[0, 0.31, 0.355]}>
              <boxGeometry args={[0.17, 0.055, 0.04]} />
              <meshStandardMaterial color="#181716" roughness={0.9} />
            </mesh>
            {/* Reflective amber eyes */}
            {[-0.045, 0.045].map((ex, i) => (
              <mesh key={i} position={[ex, 0.315, 0.38]}>
                <sphereGeometry args={[0.015, 6, 6]} />
                <meshStandardMaterial color="#ffd56a" emissive="#ffb02e" emissiveIntensity={2.1} />
              </mesh>
            ))}
            {/* Snout */}
            <mesh position={[0, 0.275, 0.39]} rotation={[Math.PI * 0.5, 0, 0]}>
              <coneGeometry args={[0.045, 0.09, 6]} />
              <meshStandardMaterial color="#232120" roughness={0.9} />
            </mesh>
            {/* Pointed ears */}
            {[-0.08, 0.08].map((ex, i) => (
              <mesh key={i} position={[ex, 0.41, 0.24]} rotation={[0, 0, ex > 0 ? -0.25 : 0.25]}>
                <coneGeometry args={[0.036, 0.075, 6]} />
                <meshStandardMaterial color="#383635" roughness={0.95} />
              </mesh>
            ))}
            {/* Striped ringed tail */}
            {[0, 1, 2, 3].map((seg) => (
              <mesh key={seg} position={[0, 0.24 + seg * 0.035, -0.28 - seg * 0.1]} rotation={[0.55, 0, 0]}>
                <cylinderGeometry args={[0.068 - seg * 0.008, 0.072 - seg * 0.008, 0.11, 8]} />
                <meshStandardMaterial color={seg % 2 === 0 ? '#1b1a1a' : '#85807a'} roughness={0.95} />
              </mesh>
            ))}
            {/* Ground paws */}
            {[
              [-0.1, 0.16],
              [0.1, 0.16],
              [-0.1, -0.14],
              [0.1, -0.14],
            ].map(([px, pz], i) => (
              <mesh key={i} position={[px, 0.07, pz]} castShadow>
                <cylinderGeometry args={[0.032, 0.028, 0.14, 6]} />
                <meshStandardMaterial color="#201e1d" roughness={0.95} />
              </mesh>
            ))}
          </group>
        </group>
      )}

      {/* Sunset Fuel Gas Station (West) — Corrugated canopy + brick kiosk + bollards */}
      <group position={[-42, 0, 9]}>
        <mesh position={[0, 4.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[14, 0.7, 9]} />
          <meshStandardMaterial map={corrugated.map} normalMap={corrugated.normalMap} color="#40454c" roughness={0.62} />
        </mesh>
        <mesh position={[0, 4.6, 4.55]}>
          <boxGeometry args={[14, 0.22, 0.08]} />
          <meshStandardMaterial color="#ff914d" emissive="#ff7a33" emissiveIntensity={1.3} />
        </mesh>
        {[-5.5, 5.5].map((px) =>
          [-3.2, 3.2].map((pz) => (
            <mesh key={`${px}_${pz}`} position={[px, 2.3, pz]} castShadow>
              <cylinderGeometry args={[0.2, 0.22, 4.6, 12]} />
              <meshStandardMaterial map={rustPBR.map} color="#474d54" metalness={0.55} roughness={0.58} />
            </mesh>
          ))
        )}
        {[-2.8, 2.8].map((fx, i) => (
          <mesh key={i} position={[fx, 0.95, 0]} castShadow>
            <boxGeometry args={[0.85, 1.9, 0.6]} />
            <meshStandardMaterial color="#9e4332" roughness={0.52} />
          </mesh>
        ))}
        <mesh position={[0, 5.9, 4.4]}>
          <planeGeometry args={[5.4, 1.85]} />
          <meshStandardMaterial map={gasSignTex} emissive="#ff9852" emissiveMap={gasSignTex} emissiveIntensity={1.0} />
        </mesh>
      </group>

      {/* Starlight Road Diner (East) — Red brick facade, corrugated awning & warm glass */}
      <group position={[42, 0, 9]}>
        <mesh position={[0, 2.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[13, 4.2, 8.2]} />
          <meshStandardMaterial map={brick.map} normalMap={brick.normalMap} roughnessMap={brick.roughnessMap} color="#8c6e60" roughness={0.88} />
        </mesh>
        <mesh position={[0, 3.6, 4.4]} castShadow>
          <boxGeometry args={[13.4, 0.35, 1.8]} />
          <meshStandardMaterial map={corrugated.map} color="#403936" roughness={0.62} />
        </mesh>
        <mesh position={[0, 1.65, 4.14]}>
          <planeGeometry args={[10.5, 1.6]} />
          <meshStandardMaterial color="#e6ba8a" emissive="#ff9f50" emissiveIntensity={0.65} roughness={0.18} />
        </mesh>
        <mesh position={[0, 5.2, 3.9]}>
          <planeGeometry args={[6.4, 2.1]} />
          <meshStandardMaterial map={dinerSignTex} emissive="#ff8070" emissiveMap={dinerSignTex} emissiveIntensity={1.15} />
        </mesh>
      </group>

      {/* Route 66 Highway Billboard */}
      <group position={[28, 0, 17.5]}>
        <mesh position={[0, 3.0, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.2, 6.0, 10]} />
          <meshStandardMaterial map={rustPBR.map} color="#3b3634" metalness={0.6} roughness={0.62} />
        </mesh>
        <mesh position={[0, 5.8, 0]} rotation={[0, -0.35, 0]} castShadow>
          <boxGeometry args={[6.8, 2.8, 0.35]} />
          <meshStandardMaterial map={rustPBR.map} color="#282628" roughness={0.7} />
        </mesh>
        <mesh position={[0.08, 5.8, 0.2]} rotation={[0, -0.35, 0]}>
          <planeGeometry args={[6.4, 2.5]} />
          <meshStandardMaterial
            map={billboardTex}
            emissive="#ff9c5a"
            emissiveMap={billboardTex}
            emissiveIntensity={synergyUpgrades.highway_billboard ? 1.3 : 0.08}
          />
        </mesh>
      </group>

      {/* Photoscanned Desert Trees (quiver_tree_02 + dead_quiver_trunk) w/ Leaf Translucency SSS! */}
      <PHProp name="quiver_tree_02" position={[-22.2, 0, 4.8]} scale={1.18} rotation={[0, 0.4, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[-26.5, 0, 2.5]} scale={1.15} rotation={[0, 0.4, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[-30.5, 0, -9.5]} scale={1.32} rotation={[0, 2.1, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[22.8, 0, 5.2]} scale={1.2} rotation={[0, 1.3, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[26.8, 0, 3.5]} scale={1.22} rotation={[0, 1.3, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[31.5, 0, -8.5]} scale={1.08} rotation={[0, 3.0, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[-12.0, 0, -15.5]} scale={1.25} rotation={[0, 0.9, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[11.0, 0, -16.0]} scale={1.18} rotation={[0, 2.5, 0]} enableTranslucency />
      <PHProp name="quiver_tree_02" position={[-50.0, 0, 14.5]} scale={1.12} rotation={[0, 1.7, 0]} enableTranslucency />
      <PHProp name="dead_quiver_trunk" position={[-22.5, 0, -11.5]} scale={1.05} rotation={[0, 0.8, 0]} />
      <PHProp name="dead_tree_trunk" position={[-33, 0, -10]} scale={1.1} rotation={[0, 0.5, 0]} />
      <PHProp name="dead_tree_trunk" position={[34, 0, -11]} scale={1.0} rotation={[0, 2.1, 0]} />

      {/* Photoscanned Rock Outcrops (namaqualand_boulder_02, rock_face_01, rock_07, boulder_01) */}
      <PHProp name="namaqualand_boulder_02" position={[-27.5, 0, 12.2]} scale={1.25} rotation={[0, 0.7, 0]} />
      <PHProp name="namaqualand_boulder_02" position={[29.5, 0, 12.5]} scale={1.35} rotation={[0, 2.4, 0]} />
      <PHProp name="rock_face_01" position={[-36.5, 0, -14.5]} scale={1.45} rotation={[0, 0.3, 0]} />
      <PHProp name="rock_face_01" position={[36.0, 0, -15.0]} scale={1.35} rotation={[0, 2.8, 0]} />
      <PHProp name="rock_07" position={[-24.2, 0, 15.8]} scale={1.1} rotation={[0, 1.1, 0]} />
      <PHProp name="rock_07" position={[25.8, 0, 15.2]} scale={1.25} rotation={[0, 2.2, 0]} />
      <PHProp name="rock_07" position={[27.2, 0, -2.5]} scale={1.05} rotation={[0, 0.4, 0]} />
      <PHProp name="boulder_01" position={[-28, 0, 15.5]} scale={1.35} />
      <PHProp name="boulder_01" position={[29, 0, -2.5]} scale={1.65} rotation={[0, 1.2, 0]} />

      {/* Photoscanned Desert Shrubs (shrub_02, shrub_03, shrub_04) w/ Leaf Translucency SSS! */}
      <PHProp name="shrub_02" position={[-25, 0, 14.5]} scale={1.25} enableTranslucency />
      <PHProp name="shrub_02" position={[26.5, 0, 14.5]} scale={1.15} enableTranslucency />
      <PHProp name="shrub_02" position={[-25, 0, -6.5]} scale={1.4} enableTranslucency />
      <PHProp name="shrub_02" position={[26.5, 0, -8.0]} scale={1.3} enableTranslucency />
      <PHProp name="shrub_03" position={[-23.5, 0, 10.5]} scale={1.1} rotation={[0, 0.6, 0]} enableTranslucency />
      <PHProp name="shrub_03" position={[25.0, 0, 9.5]} scale={1.2} rotation={[0, 1.8, 0]} enableTranslucency />
      <PHProp name="shrub_04" position={[-26.0, 0, 6.2]} scale={1.15} rotation={[0, 2.2, 0]} enableTranslucency />
      <PHProp name="shrub_04" position={[25.5, 0, -0.5]} scale={1.1} rotation={[0, 0.9, 0]} enableTranslucency />

      <DuskLanterns />
      <WindGrassAndLeaves />
      <MovingHighwayTraffic trafficBoost={synergyUpgrades.highway_billboard || synergyUpgrades.fuel_discount} />
    </group>
  );
};
