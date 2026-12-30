import React, { useMemo } from 'react';
import * as THREE from 'three';
import { FurnitureId } from '../data/motelData';
import { getContactShadowTexture, getPBRSet } from '../core/PBRTextures';

/**
 * Real-scale multi-part 3D furniture pieces (1 unit = 1 meter).
 * Zero plain toy boxes: headboards, pillows, folded duvets, lamp shades, CRT glass, etc.
 */
export const FurnitureMesh: React.FC<{
  id: FurnitureId;
  position: [number, number, number];
  rotation?: number;
  ghost?: boolean;
}> = ({ id, position, rotation = 0, ghost = false }) => {
  const wood = useMemo(() => getPBRSet('wood', 1, 1), []);
  const linen = useMemo(() => getPBRSet('linen', 2, 2), []);

  const matProps = ghost ? { transparent: true, opacity: 0.48, depthWrite: false } : {};

  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {(id === 'budget_bed' || id === 'luxury_bed') && (
        <group>
          {/* Wooden bed frame */}
          <mesh position={[0, 0.2, 0]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[id === 'luxury_bed' ? 2.05 : 1.62, 0.24, 2.15]} />
            <meshStandardMaterial
              color={id === 'luxury_bed' ? '#3d2f27' : '#5e4633'}
              map={wood.map}
              roughness={0.7}
              {...matProps}
            />
          </mesh>
          {/* Mattress + linen */}
          <mesh position={[0, 0.42, 0.04]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[id === 'luxury_bed' ? 1.92 : 1.5, 0.24, 2.0]} />
            <meshStandardMaterial
              color={id === 'luxury_bed' ? '#e5dfd2' : '#d2d6d8'}
              map={linen.map}
              roughness={0.92}
              {...matProps}
            />
          </mesh>
          {/* Folded duvet */}
          <mesh position={[0, 0.48, 0.46]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[id === 'luxury_bed' ? 1.96 : 1.54, 0.16, 1.15]} />
            <meshStandardMaterial
              color={id === 'luxury_bed' ? '#8f6b47' : '#506470'}
              map={linen.map}
              roughness={0.9}
              {...matProps}
            />
          </mesh>
          {/* Pillows */}
          {[-0.44, 0.44].map((px, i) => (
            <mesh key={i} position={[px, 0.58, -0.68]} castShadow={!ghost}>
              <boxGeometry args={[0.56, 0.13, 0.36]} />
              <meshStandardMaterial color="#ece8df" roughness={0.95} {...matProps} />
            </mesh>
          ))}
          {/* Headboard */}
          <mesh position={[0, id === 'luxury_bed' ? 0.78 : 0.62, -1.03]} castShadow={!ghost}>
            <boxGeometry args={[id === 'luxury_bed' ? 2.1 : 1.66, id === 'luxury_bed' ? 1.25 : 0.92, 0.12]} />
            <meshStandardMaterial
              color={id === 'luxury_bed' ? '#583f2e' : '#4a382b'}
              map={wood.map}
              roughness={0.68}
              {...matProps}
            />
          </mesh>
          {/* Luxury brass canopy posts */}
          {id === 'luxury_bed' &&
            [
              [-0.98, -1.0],
              [0.98, -1.0],
              [-0.98, 1.0],
              [0.98, 1.0],
            ].map(([cx, cz], i) => (
              <mesh key={i} position={[cx, 1.05, cz]} castShadow={!ghost}>
                <cylinderGeometry args={[0.032, 0.038, 2.1, 10]} />
                <meshStandardMaterial color="#b99358" metalness={0.82} roughness={0.32} {...matProps} />
              </mesh>
            ))}
        </group>
      )}

      {id === 'bunk_bed' && (
        <group>
          {[
            [-0.55, -0.96],
            [0.55, -0.96],
            [-0.55, 0.96],
            [0.55, 0.96],
          ].map(([cx, cz], i) => (
            <mesh key={i} position={[cx, 0.95, cz]} castShadow={!ghost}>
              <cylinderGeometry args={[0.035, 0.035, 1.9, 8]} />
              <meshStandardMaterial color="#404952" metalness={0.7} roughness={0.45} {...matProps} />
            </mesh>
          ))}
          {[0.38, 1.32].map((by, i) => (
            <group key={i}>
              <mesh position={[0, by, 0]} castShadow={!ghost} receiveShadow>
                <boxGeometry args={[1.08, 0.2, 1.92]} />
                <meshStandardMaterial color={i === 0 ? '#5c6e5a' : '#6c5a4d'} map={linen.map} roughness={0.9} {...matProps} />
              </mesh>
              <mesh position={[0, by + 0.14, -0.68]} castShadow={!ghost}>
                <boxGeometry args={[0.68, 0.12, 0.34]} />
                <meshStandardMaterial color="#e6e1d5" roughness={0.95} {...matProps} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {id === 'vintage_lamp' && (
        <group>
          <mesh position={[0, 0.04, 0]} castShadow={!ghost}>
            <cylinderGeometry args={[0.22, 0.24, 0.06, 16]} />
            <meshStandardMaterial color="#8c6d3e" metalness={0.78} roughness={0.35} {...matProps} />
          </mesh>
          <mesh position={[0, 0.85, 0]} castShadow={!ghost}>
            <cylinderGeometry args={[0.024, 0.03, 1.62, 10]} />
            <meshStandardMaterial color="#a68149" metalness={0.82} roughness={0.3} {...matProps} />
          </mesh>
          <mesh position={[0, 1.66, 0]}>
            <cylinderGeometry args={[0.16, 0.28, 0.34, 16, 1, true]} />
            <meshStandardMaterial
              color="#f2d2a2"
              emissive="#ffaa55"
              emissiveIntensity={ghost ? 0.2 : 1.15}
              side={THREE.DoubleSide}
              roughness={0.85}
              {...matProps}
            />
          </mesh>
        </group>
      )}

      {id === 'crt_tv' && (
        <group>
          {/* Credenza */}
          <mesh position={[0, 0.38, 0]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[1.22, 0.72, 0.5]} />
            <meshStandardMaterial color="#614632" map={wood.map} roughness={0.68} {...matProps} />
          </mesh>
          {/* TV Chassis */}
          <mesh position={[0, 0.98, 0]} castShadow={!ghost}>
            <boxGeometry args={[0.66, 0.52, 0.44]} />
            <meshStandardMaterial color="#2a2d33" roughness={0.55} metalness={0.2} {...matProps} />
          </mesh>
          {/* Curved glass screen */}
          <mesh position={[0, 0.98, 0.225]}>
            <planeGeometry args={[0.52, 0.38]} />
            <meshStandardMaterial
              color="#283845"
              emissive="#54829c"
              emissiveIntensity={ghost ? 0.1 : 0.72}
              roughness={0.18}
              {...matProps}
            />
          </mesh>
        </group>
      )}

      {id === 'woven_rug' && (
        <mesh position={[0, 0.028, 0]} receiveShadow>
          <boxGeometry args={[2.25, 0.02, 1.55]} />
          <meshStandardMaterial color="#8f4f38" map={linen.map} roughness={0.95} {...matProps} />
        </mesh>
      )}

      {id === 'minibar' && (
        <group>
          <mesh position={[0, 0.46, 0]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[0.76, 0.92, 0.58]} />
            <meshStandardMaterial color="#2b3038" metalness={0.45} roughness={0.42} {...matProps} />
          </mesh>
          <mesh position={[0, 0.94, 0]}>
            <boxGeometry args={[0.8, 0.04, 0.62]} />
            <meshStandardMaterial color="#c8b99e" roughness={0.35} {...matProps} />
          </mesh>
          {/* Chrome handle */}
          <mesh position={[0.26, 0.55, 0.31]}>
            <boxGeometry args={[0.04, 0.34, 0.04]} />
            <meshStandardMaterial color="#b4bcc6" metalness={0.9} roughness={0.2} {...matProps} />
          </mesh>
          {/* Bottle silhouette */}
          <mesh position={[-0.12, 1.08, 0]}>
            <cylinderGeometry args={[0.04, 0.045, 0.24, 10]} />
            <meshStandardMaterial color="#597d4d" roughness={0.2} metalness={0.1} {...matProps} />
          </mesh>
        </group>
      )}

      {id === 'privacy_curtains' && (
        <group position={[0, 1.25, 0]}>
          <mesh position={[0, 0.92, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 1.75, 8]} />
            <meshStandardMaterial color="#9c8056" metalness={0.8} roughness={0.3} {...matProps} />
          </mesh>
          {[-0.56, 0.56].map((cx, i) => (
            <mesh key={i} position={[cx, 0, 0.02]} castShadow={!ghost}>
              <boxGeometry args={[0.52, 1.85, 0.08]} />
              <meshStandardMaterial color="#3c2630" map={linen.map} roughness={0.92} {...matProps} />
            </mesh>
          ))}
        </group>
      )}

      {id === 'neon_wall_art' && (
        <group position={[0, 1.65, 0]}>
          <mesh>
            <boxGeometry args={[1.15, 0.58, 0.05]} />
            <meshStandardMaterial color="#1a1d24" roughness={0.6} {...matProps} />
          </mesh>
          <mesh position={[0, 0.08, 0.04]}>
            <boxGeometry args={[0.88, 0.07, 0.03]} />
            <meshStandardMaterial
              color="#ff8c5a"
              emissive="#ff6b3d"
              emissiveIntensity={ghost ? 0.3 : 1.5}
              {...matProps}
            />
          </mesh>
          <mesh position={[0, -0.09, 0.04]}>
            <boxGeometry args={[0.64, 0.06, 0.03]} />
            <meshStandardMaterial
              color="#7fd6eb"
              emissive="#45b8d9"
              emissiveIntensity={ghost ? 0.3 : 1.35}
              {...matProps}
            />
          </mesh>
        </group>
      )}

      {id === 'armchair' && (
        <group>
          <mesh position={[0, 0.25, 0]} castShadow={!ghost} receiveShadow>
            <boxGeometry args={[0.82, 0.34, 0.78]} />
            <meshStandardMaterial color="#6e442c" roughness={0.72} {...matProps} />
          </mesh>
          <mesh position={[0, 0.62, -0.28]} castShadow={!ghost}>
            <boxGeometry args={[0.82, 0.62, 0.22]} />
            <meshStandardMaterial color="#6e442c" roughness={0.72} {...matProps} />
          </mesh>
          {[-0.36, 0.36].map((ax, i) => (
            <mesh key={i} position={[ax, 0.44, 0.02]} castShadow={!ghost}>
              <boxGeometry args={[0.14, 0.32, 0.72]} />
              <meshStandardMaterial color="#593521" roughness={0.75} {...matProps} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// Build a shared beveled extruded 1960s/70s American Sedan side-profile body (1u = 1m)
let cachedBodyGeo: THREE.ExtrudeGeometry | null = null;
function getSedanBodyGeo(): THREE.ExtrudeGeometry {
  if (cachedBodyGeo) return cachedBodyGeo;
  const s = new THREE.Shape();
  // X = length (-2.22 rear .. +2.22 front), Y = height (0.28 .. 1.34)
  s.moveTo(-2.14, 0.36);
  s.lineTo(-1.72, 0.36);
  // Rear wheel arch cutout
  s.absarc(-1.32, 0.34, 0.40, Math.PI, 0, true);
  s.lineTo(0.92, 0.34);
  // Front wheel arch cutout
  s.absarc(1.32, 0.34, 0.40, Math.PI, 0, true);
  s.lineTo(2.14, 0.36);
  // Front nose & bumper step
  s.lineTo(2.22, 0.56);
  s.quadraticCurveTo(2.21, 0.78, 2.04, 0.81);
  // Long sloped hood
  s.lineTo(0.84, 0.86);
  // Raked windshield
  s.lineTo(0.42, 1.30);
  // Gently crowned roof
  s.quadraticCurveTo(-0.2, 1.37, -0.78, 1.29);
  // Swept C-pillar
  s.lineTo(-1.26, 0.86);
  // Trunk deck
  s.lineTo(-2.08, 0.81);
  s.quadraticCurveTo(-2.22, 0.78, -2.2, 0.52);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.68,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Center extrusion width and align length to +Z forward!
  geo.translate(0, 0, -0.84);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  cachedBodyGeo = geo;
  return geo;
}

/**
 * Sculpted Vintage 1970s American Sedan (#51):
 * Extruded beveled side-profile with wheel-arch cutouts, recessed dark tinted glass,
 * chrome bumpers & grille slats, deep-dish rims, and ground Contact Shade (#7).
 */
export const ClassicSedan: React.FC<{
  color?: string;
  position: [number, number, number];
  rotationY?: number;
  headlightsOn?: boolean;
}> = ({ color = '#4b545e', position, rotationY = 0, headlightsOn = false }) => {
  const bodyGeo = useMemo(() => getSedanBodyGeo(), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Soft Contact Shade (#7) grounding all 4 tires firmly onto asphalt */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.35, 5.05]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.92} />
      </mesh>

      {/* Beveled extruded sedan body shell (metallic dull real-world paint) */}
      <mesh geometry={bodyGeo} castShadow receiveShadow>
        <meshStandardMaterial color={color} metalness={0.58} roughness={0.34} />
      </mesh>

      {/* Dark recessed greenhouse window band */}
      <mesh position={[0, 1.07, -0.18]}>
        <boxGeometry args={[1.66, 0.34, 1.62]} />
        <meshStandardMaterial color="#0d1218" metalness={0.86} roughness={0.12} />
      </mesh>
      {/* Sloped front windshield glass */}
      <mesh position={[0, 1.08, 0.65]} rotation={[-0.78, 0, 0]}>
        <boxGeometry args={[1.56, 0.56, 0.04]} />
        <meshStandardMaterial color="#111822" metalness={0.88} roughness={0.1} />
      </mesh>
      {/* Sloped rear backlight glass */}
      <mesh position={[0, 1.08, -1.03]} rotation={[0.82, 0, 0]}>
        <boxGeometry args={[1.56, 0.54, 0.04]} />
        <meshStandardMaterial color="#111822" metalness={0.88} roughness={0.1} />
      </mesh>
      {/* B-pillars */}
      {[-0.84, 0.84].map((px, i) => (
        <mesh key={i} position={[px, 1.07, -0.18]}>
          <boxGeometry args={[0.04, 0.36, 0.1]} />
          <meshStandardMaterial color={color} metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* Chrome front grille & horizontal slat */}
      <mesh position={[0, 0.54, 2.24]}>
        <boxGeometry args={[1.28, 0.22, 0.06]} />
        <meshStandardMaterial color="#181b20" metalness={0.75} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.54, 2.275]}>
        <boxGeometry args={[1.22, 0.035, 0.02]} />
        <meshStandardMaterial color="#c4c9d1" metalness={0.94} roughness={0.2} />
      </mesh>
      {/* Chrome bumpers */}
      <mesh position={[0, 0.36, 2.27]} castShadow>
        <boxGeometry args={[1.88, 0.13, 0.14]} />
        <meshStandardMaterial color="#b8bec7" metalness={0.92} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.36, -2.26]} castShadow>
        <boxGeometry args={[1.88, 0.13, 0.14]} />
        <meshStandardMaterial color="#b8bec7" metalness={0.92} roughness={0.24} />
      </mesh>
      {/* License plates */}
      <mesh position={[0, 0.38, 2.345]}>
        <planeGeometry args={[0.32, 0.15]} />
        <meshStandardMaterial color="#c9ba8e" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.38, -2.335]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.32, 0.15]} />
        <meshStandardMaterial color="#c9ba8e" roughness={0.55} />
      </mesh>
      {/* Side mirrors */}
      {[-0.93, 0.93].map((mx, i) => (
        <mesh key={i} position={[mx, 0.91, 0.52]}>
          <boxGeometry args={[0.13, 0.08, 0.08]} />
          <meshStandardMaterial color="#9fa6b0" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
      {/* 4 Rubber Tires + Deep-Dish Chrome Hubcaps */}
      {[
        [-0.84, 1.32],
        [0.84, 1.32],
        [-0.84, -1.32],
        [0.84, -1.32],
      ].map(([wx, wz], i) => (
        <group key={i} position={[wx, 0.34, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.34, 0.34, 0.25, 22]} />
            <meshStandardMaterial color="#16181c" roughness={0.92} />
          </mesh>
          <mesh position={[0, wx > 0 ? 0.128 : -0.128, 0]}>
            <cylinderGeometry args={[0.19, 0.19, 0.025, 16]} />
            <meshStandardMaterial color="#aeb5be" metalness={0.92} roughness={0.22} />
          </mesh>
          <mesh position={[0, wx > 0 ? 0.145 : -0.145, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 0.02, 12]} />
            <meshStandardMaterial color="#2a2e34" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* Headlights */}
      {[-0.68, 0.68].map((hx, i) => (
        <mesh key={i} position={[hx, 0.56, 2.25]}>
          <cylinderGeometry args={[0.095, 0.095, 0.04, 14]} />
          <meshStandardMaterial
            color="#fff0d4"
            emissive="#ffcf88"
            emissiveIntensity={headlightsOn ? 2.4 : 0.1}
          />
        </mesh>
      ))}
      {/* Taillights */}
      {[-0.68, 0.68].map((tx, i) => (
        <mesh key={i} position={[tx, 0.58, -2.23]}>
          <boxGeometry args={[0.34, 0.12, 0.05]} />
          <meshStandardMaterial
            color="#8a1f1f"
            emissive="#d92b24"
            emissiveIntensity={headlightsOn ? 1.85 : 0.28}
          />
        </mesh>
      ))}
    </group>
  );
};
