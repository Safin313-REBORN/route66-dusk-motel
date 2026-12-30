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
  getHighwayStripeTexture,
  getMotelSignFaceTexture,
  getParkingBayTexture,
  getPBRSet,
  getVacancyTextTexture,
  makeTextSignTexture,
} from '../core/PBRTextures';
import { PHProp } from './PolyHavenModels';
import { ClassicSedan, FurnitureMesh } from './FurnitureAndProps';

const GRASS_COUNT = 2600;

const GRASS_VERT = `
  uniform float uTime;
  varying float vH;
  void main() {
    vH = uv.y;
    vec3 p = position;
    vec4 wp = instanceMatrix * vec4(p, 1.0);
    float bend = pow(max(0.0001, uv.y), 2.0);
    float gust = sin(uTime * 1.9 + wp.x * 0.25 + wp.z * 0.18) * 0.11
               + sin(uTime * 3.7 + wp.x * 0.9) * 0.035;
    p.x += gust * bend;
    p.z += gust * 0.45 * bend;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
  }
`;

const GRASS_FRAG = `
  varying float vH;
  void main() {
    // Realistic dull dry desert sage in LINEAR space (zero glowing white spikes!)
    vec3 rootCol = vec3(0.025, 0.028, 0.015);
    vec3 tipCol = vec3(0.095, 0.082, 0.044);
    gl_FragColor = vec4(mix(rootCol, tipCol, vH), 1.0);
  }
`;

const RoadsideGrass: React.FC = () => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.11, 0.55, 1, 3);
    g.translate(0, 0.275, 0);
    return g;
  }, []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let placed = 0;
    let seed = 42;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    while (placed < GRASS_COUNT) {
      const x = -72 + rnd() * 144;
      const z = rnd() > 0.35 ? -24 + rnd() * 11.5 : 30.8 + rnd() * 14;
      // Keep clear of motel apron, highway, gas & diner pads
      if (x > -24 && x < 26 && z > -13 && z < 18) continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rnd() * Math.PI, (rnd() - 0.5) * 0.22);
      const s = 0.65 + rnd() * 0.9;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(() => {
    uniforms.uTime.value = inputState.simTime;
  });

  return (
    <instancedMesh ref={ref} args={[geo, undefined, GRASS_COUNT]} frustumCulled={false}>
      <shaderMaterial
        vertexShader={GRASS_VERT}
        fragmentShader={GRASS_FRAG}
        uniforms={uniforms}
        side={THREE.DoubleSide}
      />
    </instancedMesh>
  );
};

const NeonTotemSign: React.FC<{ billboardOn: boolean }> = ({ billboardOn }) => {
  const signTex = useMemo(() => getMotelSignFaceTexture(), []);
  const vacOnTex = useMemo(() => getVacancyTextTexture(true), []);
  const vacOffTex = useMemo(() => getVacancyTextTexture(false), []);
  const concreteTex = useMemo(() => getPBRSet('concrete', 1, 1), []);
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
      vacMatRef.current.emissiveIntensity = outage ? 0.06 : 1.55 * flicker;
    }
    if (pointRef.current) pointRef.current.intensity = outage ? 0.35 : 5.6 * flicker;
  });

  return (
    <group position={[-12.5, 0, 13.5]}>
      {/* Textured Concrete plinth */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.84, 1.35]} />
        <meshStandardMaterial
          map={concreteTex.map}
          normalMap={concreteTex.normalMap}
          roughnessMap={concreteTex.roughnessMap}
          color="#6e6b65"
          roughness={0.92}
        />
      </mesh>
      {/* Twin steel poles (height lowered so full sign frames nicely in Shot 1) */}
      {[-0.78, 0.78].map((px, i) => (
        <mesh key={i} position={[px, 3.25, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.12, 6.0, 12]} />
          <meshStandardMaterial color="#2a2f36" metalness={0.78} roughness={0.44} />
        </mesh>
      ))}
      {/* Main sign cabinet */}
      <mesh position={[0, 5.2, 0]} castShadow>
        <boxGeometry args={[4.5, 2.25, 0.46]} />
        <meshStandardMaterial color="#22262f" metalness={0.5} roughness={0.54} />
      </mesh>
      {/* Sign front & back faces */}
      <mesh position={[0, 5.2, 0.24]}>
        <planeGeometry args={[4.3, 2.05]} />
        <meshStandardMaterial
          map={signTex}
          emissive="#ff9f66"
          emissiveMap={signTex}
          emissiveIntensity={billboardOn ? 1.4 : 1.05}
          roughness={0.42}
        />
      </mesh>
      <mesh position={[0, 5.2, -0.24]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[4.3, 2.05]} />
        <meshStandardMaterial
          map={signTex}
          emissive="#ff9f66"
          emissiveMap={signTex}
          emissiveIntensity={0.95}
          roughness={0.42}
        />
      </mesh>
      {/* Lower "VACANCY" neon marquee with flickering broken C */}
      <mesh position={[0, 3.55, 0]} castShadow>
        <boxGeometry args={[3.55, 0.86, 0.36]} />
        <meshStandardMaterial color="#181c22" metalness={0.45} roughness={0.5} />
      </mesh>
      <mesh position={[0, 3.55, 0.19]}>
        <planeGeometry args={[3.35, 0.72]} />
        <meshStandardMaterial
          ref={vacMatRef}
          map={vacOnTex}
          emissive="#ff7b5e"
          emissiveMap={vacOnTex}
          emissiveIntensity={1.55}
        />
      </mesh>
      <pointLight ref={pointRef} position={[0, 4.4, 2.0]} color="#ff9054" intensity={5.6} distance={22} decay={2} />
    </group>
  );
};

const MovingHighwayTraffic: React.FC<{ trafficBoost: boolean }> = ({ trafficBoost }) => {
  const car1Ref = useRef<THREE.Group>(null);
  const car2Ref = useRef<THREE.Group>(null);
  const car3Ref = useRef<THREE.Group>(null);

  useFrame(() => {
    const t = inputState.simTime;
    const speedMult = trafficBoost ? 1.3 : 1.0;
    if (car1Ref.current) {
      car1Ref.current.position.x = -80 + ((t * 14 * speedMult) % 160);
    }
    if (car2Ref.current) {
      car2Ref.current.position.x = 80 - ((t * 12.5 * speedMult + 42) % 160);
    }
    if (car3Ref.current) {
      car3Ref.current.position.x = -80 + ((t * 16.5 * speedMult + 95) % 160);
    }
  });

  return (
    <group>
      <group ref={car1Ref} position={[-20, 0, 21.8]}>
        <ClassicSedan color="#4e5d6b" position={[0, 0, 0]} rotationY={Math.PI / 2} headlightsOn />
      </group>
      <group ref={car2Ref} position={[25, 0, 26.2]}>
        <ClassicSedan color="#78413a" position={[0, 0, 0]} rotationY={-Math.PI / 2} headlightsOn />
      </group>
      <group ref={car3Ref} position={[-55, 0, 21.8]}>
        <ClassicSedan color="#353942" position={[0, 0, 0]} rotationY={Math.PI / 2} headlightsOn />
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
  const wallTex = useMemo(() => getPBRSet(wallDef.textureKey, 2, 1), [wallDef.textureKey]);
  const floorTex = useMemo(() => getPBRSet(floorDef.textureKey, 2, 2), [floorDef.textureKey]);
  const exteriorTex = useMemo(() => getPBRSet('concrete', 1, 1), []);
  const cobwebTex = useMemo(() => getCobwebTexture(), []);
  const plaqueTex = useMemo(
    () => makeTextSignTexture(`0${room.id}`, room.occupantId ? 'OCCUPIED' : room.archetype === 'Ruined' ? 'CLOSED' : 'OPEN', '#171b22', '#e8c48b', '#9cb2c4'),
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
          roughness={floorDef.id === 'marble' ? 0.3 : 0.85}
        />
      </mesh>

      {/* Back North Wall */}
      <mesh position={[0, 1.6, -3.2]} castShadow receiveShadow>
        <boxGeometry args={[4.8, 3.2, 0.22]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          color={wallDef.tint}
          roughness={0.86}
        />
      </mesh>

      {/* West Interior Partition */}
      <mesh position={[-2.4, 1.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 3.2, 6.4]} />
        <meshStandardMaterial map={wallTex.map} normalMap={wallTex.normalMap} color={wallDef.tint} roughness={0.88} />
      </mesh>

      {/* Front South Wall split for wide 1.7m open doorway (independent exterior stucco!) */}
      <mesh position={[-1.62, 1.6, 3.2]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 3.2, 0.22]} />
        <meshStandardMaterial map={exteriorTex.map} normalMap={exteriorTex.normalMap} color="#766d62" roughness={0.9} />
      </mesh>
      <mesh position={[1.62, 1.6, 3.2]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 3.2, 0.22]} />
        <meshStandardMaterial map={exteriorTex.map} normalMap={exteriorTex.normalMap} color="#766d62" roughness={0.9} />
      </mesh>
      {/* Door header matching exterior stucco */}
      <mesh position={[0, 2.75, 3.2]} castShadow>
        <boxGeometry args={[1.7, 0.9, 0.24]} />
        <meshStandardMaterial map={exteriorTex.map} color="#5e574e" roughness={0.9} />
      </mesh>
      {/* Open door frame trim */}
      <mesh position={[-0.82, 1.15, 3.25]}>
        <boxGeometry args={[0.09, 2.3, 0.28]} />
        <meshStandardMaterial color="#2f2924" roughness={0.7} />
      </mesh>
      <mesh position={[0.82, 1.15, 3.25]}>
        <boxGeometry args={[0.09, 2.3, 0.28]} />
        <meshStandardMaterial color="#2f2924" roughness={0.7} />
      </mesh>

      {/* Exterior glowing room plaque */}
      <mesh position={[-1.4, 1.75, 3.34]}>
        <planeGeometry args={[0.72, 0.34]} />
        <meshStandardMaterial map={plaqueTex} emissive="#c8a46b" emissiveMap={plaqueTex} emissiveIntensity={0.35} />
      </mesh>

      {/* Back window with solid frame & mullions */}
      <group position={[1.35, 1.55, -3.07]}>
        <mesh>
          <boxGeometry args={[1.32, 1.18, 0.1]} />
          <meshStandardMaterial color="#342a22" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[1.14, 1.0]} />
          <meshStandardMaterial
            color="#1c2736"
            emissive={room.occupantId ? '#ffaa62' : '#2a3d54'}
            emissiveIntensity={room.occupantId ? 0.52 : 0.2}
            roughness={0.18}
            metalness={0.55}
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
      {/* Budgeted warm point light only for current/occupied/room 1 to keep FPS locked at 60 */}
      {!outage && (isCurrentRoom || room.id === 1 || room.occupantId) && (
        <pointLight position={[0, 2.6, 0]} color={bulbColor} intensity={room.powerFixed ? 3.8 : 1.7} distance={9} decay={2} />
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
          return <PHProp key={task.id} name="trashbag" position={[task.x, 0.08, task.z]} scale={0.95} />;
        }
        if (task.kind === 'trash') {
          return <PHProp key={task.id} name="cardboard_box_01" position={[task.x, 0.08, task.z]} scale={1.1} rotation={[0, 0.4, 0]} />;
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
              <planeGeometry args={[0.9, 0.9]} />
              <meshBasicMaterial map={cobwebTex} transparent opacity={0.75} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          );
        }
        return (
          <mesh key={task.id} position={[task.x, task.y, task.z]} rotation={[0, 0, 0.18]} castShadow>
            <boxGeometry args={[1.15, 0.18, 0.08]} />
            <meshStandardMaterial color="#6e5339" roughness={0.9} />
          </mesh>
        );
      })}

      {/* Placed Furniture */}
      {room.furniture.map((f) => (
        <FurnitureMesh key={f.uid} id={f.id} position={[f.x, 0.08, f.z]} rotation={f.rot} />
      ))}

      {/* Live Snap Preview Ghost when Tool 4 is active inside this room */}
      {isCurrentRoom && activeTool === 4 && (
        <FurnitureMesh
          id={selectedFurnitureId}
          position={[0, 0.09, -1.2]}
          rotation={furnitureRotation}
          ghost
        />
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
  const desertGround = useMemo(() => getPBRSet('ground', 22, 16), []);
  const concrete = useMemo(() => getPBRSet('concrete', 10, 3), []);
  const woodPBR = useMemo(() => getPBRSet('wood', 2, 2), []);
  const highwayTex = useMemo(() => getHighwayStripeTexture(), []);
  const bayTex = useMemo(() => getParkingBayTexture(), []);
  const gasSignTex = useMemo(() => makeTextSignTexture('SUNSET FUEL', 'ROUTE 66 GAS · 24H', '#1d2228', '#ff9852', '#c8d6df'), []);
  const dinerSignTex = useMemo(() => makeTextSignTexture('STARLIGHT', 'ROAD DINER · PIE & COFFEE', '#1a2026', '#ff8070', '#84d8eb'), []);
  const officeSignTex = useMemo(() => makeTextSignTexture('OFFICE', 'CHECK-IN & KEYS', '#1b1d22', '#ffcf80', '#d0c4b2'), []);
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

  return (
    <group>
      {/* Vast Desert Ground */}
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[220, 140]} />
        <meshStandardMaterial
          map={desertGround.map}
          normalMap={desertGround.normalMap}
          roughnessMap={desertGround.roughnessMap}
          color="#6e604f"
          roughness={0.96}
        />
      </mesh>

      {/* Route 66 Highway */}
      <mesh position={[0, 0.005, 24]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[190, 12]} />
        <meshStandardMaterial map={highwayTex} roughness={0.62} metalness={0.08} />
      </mesh>

      {/* Motel Courtyard Asphalt Apron */}
      <mesh position={[2, 0.008, 7]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 22]} />
        <meshStandardMaterial
          map={asphalt.map}
          normalMap={asphalt.normalMap}
          roughnessMap={asphalt.roughnessMap}
          color="#52565c"
          roughness={0.64}
        />
      </mesh>

      {/* Painted Parking Bays */}
      <mesh position={[2.5, 0.014, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 10]} />
        <meshBasicMaterial map={bayTex} transparent depthWrite={false} />
      </mesh>

      {/* Covered Concrete Walkway along Reception & Rooms 1..6 */}
      <mesh position={[2.2, 0.05, -2.5]} receiveShadow>
        <boxGeometry args={[41.5, 0.1, 3.6]} />
        <meshStandardMaterial
          map={concrete.map}
          normalMap={concrete.normalMap}
          color="#787268"
          roughness={0.86}
        />
      </mesh>

      {/* Continuous Motel Roofline & Overhang Canopy */}
      <mesh position={[2.2, 3.35, -6.2]} castShadow receiveShadow>
        <boxGeometry args={[41.8, 0.36, 9.8]} />
        <meshStandardMaterial color="#302b28" roughness={0.84} />
      </mesh>
      {/* Fascia Trim */}
      <mesh position={[2.2, 3.22, -1.25]}>
        <boxGeometry args={[41.9, 0.22, 0.18]} />
        <meshStandardMaterial color="#7e4f39" roughness={0.62} />
      </mesh>
      {/* Awning Support Steel Posts */}
      {[-17.2, -11.4, -7.8, -2.8, 2.2, 7.2, 12.2, 17.2, 21.8].map((px, i) => (
        <mesh key={i} position={[px, 1.65, -1.45]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 3.25, 10]} />
          <meshStandardMaterial color="#2a2d33" metalness={0.75} roughness={0.45} />
        </mesh>
      ))}

      {/* Reception Office & Lobby (-17.5..-8.3, -10.8..-4.2) */}
      <group position={[-13.0, 0, -7.5]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[9.2, 0.08, 6.4]} />
          <meshStandardMaterial map={woodPBR.map} normalMap={woodPBR.normalMap} color="#7c5b40" roughness={0.72} />
        </mesh>
        {/* Back wall */}
        <mesh position={[0, 1.6, -3.2]} castShadow receiveShadow>
          <boxGeometry args={[9.2, 3.2, 0.24]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} color="#a0927c" roughness={0.88} />
        </mesh>
        {/* West solid exterior wall extending cleanly to floor/walkway */}
        <mesh position={[-4.55, 1.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 3.2, 6.6]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} color="#8c7f6d" roughness={0.88} />
        </mesh>
        {/* East partition connecting flush to Room 01 */}
        <mesh position={[4.55, 1.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.24, 3.2, 6.6]} />
          <meshStandardMaterial map={concrete.map} color="#7d7263" roughness={0.88} />
        </mesh>
        {/* Front walls with recessed windows + doorway header (zero floating gap!) */}
        <mesh position={[-2.9, 1.6, 3.2]} castShadow>
          <boxGeometry args={[3.4, 3.2, 0.24]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} color="#8a7c69" roughness={0.88} />
        </mesh>
        <mesh position={[2.9, 1.6, 3.2]} castShadow>
          <boxGeometry args={[3.4, 3.2, 0.24]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} color="#8a7c69" roughness={0.88} />
        </mesh>
        <mesh position={[0, 2.75, 3.2]} castShadow>
          <boxGeometry args={[2.5, 0.9, 0.26]} />
          <meshStandardMaterial map={concrete.map} color="#5e574e" roughness={0.9} />
        </mesh>
        {/* Storefront glass windows with brass-dark mullions (realistic dusk dark glass) */}
        {[-2.9, 2.9].map((wx, i) => (
          <group key={i} position={[wx, 1.45, 3.34]}>
            <mesh>
              <boxGeometry args={[2.2, 1.45, 0.06]} />
              <meshStandardMaterial
                color="#0f151d"
                emissive="#4a3726"
                emissiveIntensity={outage ? 0.02 : 0.08}
                roughness={0.08}
                metalness={0.92}
              />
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
        {/* Doorway trim */}
        <mesh position={[-1.2, 1.15, 3.25]}>
          <boxGeometry args={[0.1, 2.3, 0.28]} />
          <meshStandardMaterial color="#2c2621" roughness={0.72} />
        </mesh>
        <mesh position={[1.2, 1.15, 3.25]}>
          <boxGeometry args={[0.1, 2.3, 0.28]} />
          <meshStandardMaterial color="#2c2621" roughness={0.72} />
        </mesh>
        {/* Glowing OFFICE sign */}
        <mesh position={[0, 3.72, 6.2]}>
          <planeGeometry args={[2.9, 0.92]} />
          <meshStandardMaterial
            map={officeSignTex}
            emissive="#ffbc6e"
            emissiveMap={officeSignTex}
            emissiveIntensity={outage ? 0.08 : 1.15}
          />
        </mesh>
        {/* Reception Check-In Desk */}
        <mesh position={[-1.3, 0.54, -0.7]} castShadow receiveShadow>
          <boxGeometry args={[4.8, 1.05, 0.92]} />
          <meshStandardMaterial map={woodPBR.map} color="#5e402c" roughness={0.62} />
        </mesh>
        {/* Computer Monitor & Ledger */}
        <mesh position={[-0.6, 1.32, -0.75]}>
          <boxGeometry args={[0.62, 0.42, 0.06]} />
          <meshStandardMaterial color="#1d2229" emissive="#4e809e" emissiveIntensity={outage ? 0 : 0.7} />
        </mesh>
        {/* Warm lobby lamp */}
        <mesh position={[-2.3, 1.28, -0.7]}>
          <cylinderGeometry args={[0.14, 0.22, 0.24, 12]} />
          <meshStandardMaterial color="#ffe4b5" emissive="#ffaa4f" emissiveIntensity={outage ? 0.05 : 1.6} />
        </mesh>
        {/* Key rack & CCTV on back wall */}
        <mesh position={[-1.5, 1.85, -3.02]}>
          <boxGeometry args={[2.4, 0.85, 0.08]} />
          <meshStandardMaterial color="#3c2b20" roughness={0.7} />
        </mesh>
        <mesh position={[2.2, 1.9, -3.02]}>
          <boxGeometry args={[1.35, 0.85, 0.12]} />
          <meshStandardMaterial color="#1a2026" emissive="#4d7a72" emissiveIntensity={outage ? 0 : 0.55} />
        </mesh>
        {/* Coffee Urn if Diner Coffee Bar synergy unlocked */}
        {synergyUpgrades.diner_coffee_bar && (
          <mesh position={[1.4, 1.28, -0.7]}>
            <cylinderGeometry args={[0.18, 0.2, 0.42, 14]} />
            <meshStandardMaterial color="#bfc5cc" metalness={0.9} roughness={0.22} />
          </mesh>
        )}
        {!outage && <pointLight position={[0, 2.55, 0.3]} color="#ffbe78" intensity={5.4} distance={15} decay={2} />}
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
        <MotelRoomUnit
          key={def.id}
          room={rooms[i]}
          centerX={def.centerX}
          centerZ={def.centerZ}
          isCurrentRoom={curRoom === def.id}
        />
      ))}

      {/* Neon Totem Sign */}
      <NeonTotemSign billboardOn={synergyUpgrades.highway_billboard} />

      {/* Courtyard Street Lamps (Real Poly Haven street_lamp_01 with warm glowing bulb cores!) */}
      {[
        [-19.0, 0, 12.5],
        [4.0, 0, 13.8],
        [20.5, 0, 12.5],
      ].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <PHProp name="street_lamp_01" position={[0, 0, 0]} scale={0.92} />
          <mesh position={[0, 3.85, 0]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial
              color="#fff0d4"
              emissive="#ffba68"
              emissiveIntensity={outage ? 0.08 : 2.1}
            />
          </mesh>
          {!outage && i !== 1 && (
            <pointLight position={[0, 4.1, 0]} color="#ffbe7a" intensity={4.5} distance={20} decay={2} />
          )}
        </group>
      ))}

      {/* Courtyard Props */}
      <PHProp name="metal_trash_can" position={[-8.5, 0, 12.2]} scale={1.1} />
      <PHProp name="Barrel_01" position={[-18.8, 0, -3.5]} scale={1.0} />
      <PHProp name="exterior_aircon_unit" position={[22.5, 0, -8.5]} rotation={[0, Math.PI / 2, 0]} scale={1.05} />
      <PHProp name="utility_box_01" position={[22.6, 0, -5.0]} rotation={[0, Math.PI / 2, 0]} scale={1.1} />
      {/* Breaker Box warning LED during outage */}
      {outage && (
        <mesh position={[23.0, 1.45, -5.0]}>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color="#ff4433" emissive="#ff3322" emissiveIntensity={3.5} />
        </mesh>
      )}
      <PHProp name="concrete_road_barrier" position={[-20.5, 0, 15.8]} scale={1.0} />
      <PHProp name="concrete_road_barrier" position={[21.5, 0, 15.8]} scale={1.0} />

      {/* Parked Guest Cars (parked calmly with low amber parking lights — zero clipping cones!) */}
      {guests.map((g, idx) => {
        if (g.status === 'departed' || g.status === 'reported') return null;
        const def = GUESTS[idx];
        const bx = -8.0 + def.parkingBay * 4.5;
        return (
          <ClassicSedan
            key={g.id}
            color={def.carColor}
            position={[bx, 0, 1.9]}
            rotationY={Math.PI}
            headlightsOn={false}
          />
        );
      })}

      {/* Player's own sedan parked near Reception (hidden during intro when IntroCinematic drives it!) */}
      {screen !== 'intro' && (
        <ClassicSedan color="#39444d" position={[-14.2, 0, 3.2]} rotationY={Math.PI * 0.92} headlightsOn={false} />
      )}

      {/* Unlockable Expansion: Coin Laundry Room */}
      {expansions.laundry_room && (
        <group position={[-21.2, 0, 1.5]}>
          <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 3.0, 5.2]} />
            <meshStandardMaterial color="#6e767e" roughness={0.82} />
          </mesh>
          <mesh position={[2.22, 1.2, 0]}>
            <boxGeometry args={[0.08, 1.6, 2.8]} />
            <meshStandardMaterial color="#9ecae0" emissive="#6caed1" emissiveIntensity={0.65} />
          </mesh>
        </group>
      )}

      {/* Unlockable Expansion: Courtyard BBQ Lounge */}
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
          {/* BBQ Grill */}
          <mesh position={[0, 0.65, -0.8]} castShadow>
            <boxGeometry args={[1.4, 0.9, 0.7]} />
            <meshStandardMaterial color="#23262b" metalness={0.8} roughness={0.4} />
          </mesh>
          <PHProp name="metal_stool_01" position={[-1.4, 0.16, 0.8]} scale={1.0} />
          <PHProp name="metal_stool_01" position={[1.4, 0.16, 0.8]} scale={1.0} />
        </group>
      )}

      {/* Unlockable Expansion: Neon Desert Pool & Spa */}
      {expansions.pool_hottub && (
        <group position={[1.5, 0, 9.2]}>
          {/* Coping deck */}
          <mesh position={[0, 0.08, 0]} receiveShadow>
            <boxGeometry args={[8.4, 0.16, 5.2]} />
            <meshStandardMaterial color="#b2aa9c" roughness={0.8} />
          </mesh>
          {/* Glowing turquoise pool water */}
          <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[6.8, 3.6]} />
            <meshStandardMaterial
              color="#39a2b8"
              emissive="#1b8ea6"
              emissiveIntensity={0.85}
              roughness={0.08}
              metalness={0.2}
            />
          </mesh>
        </group>
      )}

      {/* Active Dynamic Event World Props */}
      {activeEvent === 'room3_briefcase' && (
        <mesh position={[4.5, 0.24, -3.1]} castShadow>
          <boxGeometry args={[0.56, 0.36, 0.18]} />
          <meshStandardMaterial color="#4c392b" emissive="#c8a46b" emissiveIntensity={0.35} roughness={0.5} />
        </mesh>
      )}
      {activeEvent === 'trash_critter' && (
        <mesh position={[-7.6, 0.28, 12.1]} castShadow>
          <sphereGeometry args={[0.28, 12, 12]} />
          <meshStandardMaterial color="#5c5956" roughness={0.95} />
        </mesh>
      )}

      {/* CONNECTED ECOSYSTEM 1: Sunset Fuel Gas Station (West) */}
      <group position={[-42, 0, 9]}>
        {/* Station Canopy */}
        <mesh position={[0, 4.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[14, 0.7, 9]} />
          <meshStandardMaterial color="#2a313b" roughness={0.62} />
        </mesh>
        <mesh position={[0, 4.6, 4.55]}>
          <boxGeometry args={[14, 0.22, 0.08]} />
          <meshStandardMaterial color="#ff914d" emissive="#ff7a33" emissiveIntensity={1.4} />
        </mesh>
        {[-5.5, 5.5].map((px) =>
          [-3.2, 3.2].map((pz) => (
            <mesh key={`${px}_${pz}`} position={[px, 2.3, pz]} castShadow>
              <cylinderGeometry args={[0.2, 0.22, 4.6, 12]} />
              <meshStandardMaterial color="#3c434d" metalness={0.6} roughness={0.48} />
            </mesh>
          ))
        )}
        {/* Fuel pumps */}
        {[-2.8, 2.8].map((fx, i) => (
          <mesh key={i} position={[fx, 0.95, 0]} castShadow>
            <boxGeometry args={[0.85, 1.9, 0.6]} />
            <meshStandardMaterial color="#b34936" roughness={0.5} />
          </mesh>
        ))}
        {/* Gas sign */}
        <mesh position={[0, 5.9, 4.4]}>
          <planeGeometry args={[5.4, 1.85]} />
          <meshStandardMaterial map={gasSignTex} emissive="#ff9852" emissiveMap={gasSignTex} emissiveIntensity={1.05} />
        </mesh>
      </group>

      {/* CONNECTED ECOSYSTEM 2: Starlight Road Diner (East, textured facade & roof awning) */}
      <group position={[42, 0, 9]}>
        <mesh position={[0, 2.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[13, 4.2, 8.2]} />
          <meshStandardMaterial map={concrete.map} normalMap={concrete.normalMap} color="#7c7368" roughness={0.72} metalness={0.12} />
        </mesh>
        <mesh position={[0, 3.6, 4.4]} castShadow>
          <boxGeometry args={[13.4, 0.35, 1.8]} />
          <meshStandardMaterial color="#3c3734" roughness={0.58} />
        </mesh>
        {/* Warm diner windows */}
        <mesh position={[0, 1.65, 4.14]}>
          <planeGeometry args={[10.5, 1.6]} />
          <meshStandardMaterial color="#e6ba8a" emissive="#ff9f50" emissiveIntensity={0.68} roughness={0.18} />
        </mesh>
        {/* Diner neon roof sign */}
        <mesh position={[0, 5.2, 3.9]}>
          <planeGeometry args={[6.4, 2.1]} />
          <meshStandardMaterial map={dinerSignTex} emissive="#ff8070" emissiveMap={dinerSignTex} emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Route 66 Highway Billboard (lights up when upgraded) */}
      <group position={[28, 0, 17.5]}>
        <mesh position={[0, 3.0, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.2, 6.0, 10]} />
          <meshStandardMaterial color="#343940" metalness={0.7} roughness={0.48} />
        </mesh>
        <mesh position={[0, 5.8, 0]} rotation={[0, -0.35, 0]} castShadow>
          <boxGeometry args={[6.8, 2.8, 0.35]} />
          <meshStandardMaterial color="#1f2329" roughness={0.6} />
        </mesh>
        <mesh position={[0.08, 5.8, 0.2]} rotation={[0, -0.35, 0]}>
          <planeGeometry args={[6.4, 2.5]} />
          <meshStandardMaterial
            map={billboardTex}
            emissive="#ff9c5a"
            emissiveMap={billboardTex}
            emissiveIntensity={synergyUpgrades.highway_billboard ? 1.35 : 0.08}
          />
        </mesh>
      </group>

      {/* Roadside Desert Boulders & Scrub */}
      <PHProp name="boulder_01" position={[-28, 0, 15.5]} scale={1.35} />
      <PHProp name="boulder_01" position={[29, 0, -2.5]} scale={1.65} rotation={[0, 1.2, 0]} />
      <PHProp name="shrub_02" position={[-25, 0, 14.5]} scale={1.25} />
      <PHProp name="shrub_02" position={[26.5, 0, 14.5]} scale={1.15} />
      <PHProp name="shrub_02" position={[-25, 0, -6.5]} scale={1.4} />
      <PHProp name="shrub_02" position={[26.5, 0, -8.0]} scale={1.3} />

      {/* GPU Wind-Swaying Roadside Grass */}
      <RoadsideGrass />

      {/* Live Moving Route 66 Highway Traffic */}
      <MovingHighwayTraffic trafficBoost={synergyUpgrades.highway_billboard || synergyUpgrades.fuel_discount} />
    </group>
  );
};
