import React, { useMemo } from 'react';
import * as THREE from 'three';
import { FurnitureId } from '../data/motelData';
import { getPBRSet } from '../core/PBRTextures';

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

/**
 * Sculpted Vintage American Sedan (real-scale 4.45m x 1.84m x 1.38m).
 * Sloped hood/trunk, recessed dark windshield cabin, chrome trim & subtle headlight lens glow.
 * (No giant clipping cone geometry!)
 */
export const ClassicSedan: React.FC<{
  color?: string;
  position: [number, number, number];
  rotationY?: number;
  headlightsOn?: boolean;
}> = ({ color = '#4d5866', position, rotationY = 0, headlightsOn = false }) => {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Main lower body beltline */}
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.82, 0.44, 4.38]} />
        <meshStandardMaterial color={color} metalness={0.48} roughness={0.42} />
      </mesh>
      {/* Rocker skirt / underbody shadow mass */}
      <mesh position={[0, 0.34, 0]}>
        <boxGeometry args={[1.7, 0.16, 3.9]} />
        <meshStandardMaterial color="#181a1f" roughness={0.88} />
      </mesh>
      {/* Sloped hood & trunk deck subtle crowning */}
      <mesh position={[0, 0.79, 1.32]} rotation={[0.06, 0, 0]} castShadow>
        <boxGeometry args={[1.72, 0.09, 1.52]} />
        <meshStandardMaterial color={color} metalness={0.48} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.78, -1.45]} rotation={[-0.05, 0, 0]} castShadow>
        <boxGeometry args={[1.72, 0.09, 1.3]} />
        <meshStandardMaterial color={color} metalness={0.48} roughness={0.42} />
      </mesh>
      {/* Matte-clearcoated cabin roof & pillars */}
      <mesh position={[0, 1.24, -0.18]} castShadow>
        <boxGeometry args={[1.48, 0.09, 1.72]} />
        <meshStandardMaterial color={color} metalness={0.45} roughness={0.5} />
      </mesh>
      {/* Dark tinted glass greenhouse slightly inset */}
      <mesh position={[0, 1.0, -0.16]}>
        <boxGeometry args={[1.5, 0.42, 1.92]} />
        <meshStandardMaterial color="#0f141c" metalness={0.75} roughness={0.18} />
      </mesh>
      {/* Sloped front windshield & rear glass */}
      <mesh position={[0, 1.01, 0.85]} rotation={[-0.45, 0, 0]}>
        <boxGeometry args={[1.44, 0.48, 0.08]} />
        <meshStandardMaterial color="#131922" metalness={0.8} roughness={0.16} />
      </mesh>
      <mesh position={[0, 1.01, -1.14]} rotation={[0.42, 0, 0]}>
        <boxGeometry args={[1.44, 0.46, 0.08]} />
        <meshStandardMaterial color="#131922" metalness={0.8} roughness={0.16} />
      </mesh>
      {/* B-pillars */}
      {[-0.75, 0.75].map((px, i) => (
        <mesh key={i} position={[px, 1.0, -0.18]}>
          <boxGeometry args={[0.06, 0.44, 0.14]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      ))}
      {/* Front grille & chrome bumpers */}
      <mesh position={[0, 0.54, 2.2]}>
        <boxGeometry args={[1.18, 0.22, 0.05]} />
        <meshStandardMaterial color="#252930" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.38, 2.23]}>
        <boxGeometry args={[1.88, 0.13, 0.13]} />
        <meshStandardMaterial color="#bfc5cd" metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.38, -2.23]}>
        <boxGeometry args={[1.88, 0.13, 0.13]} />
        <meshStandardMaterial color="#bfc5cd" metalness={0.92} roughness={0.22} />
      </mesh>
      {/* Side mirrors */}
      {[-0.88, 0.88].map((mx, i) => (
        <mesh key={i} position={[mx, 0.86, 0.52]}>
          <boxGeometry args={[0.14, 0.09, 0.08]} />
          <meshStandardMaterial color={color} roughness={0.45} />
        </mesh>
      ))}
      {/* 4 Wheels with thick tire tread & hubcaps */}
      {[
        [-0.86, 1.32],
        [0.86, 1.32],
        [-0.86, -1.32],
        [0.86, -1.32],
      ].map(([wx, wz], i) => (
        <group key={i} position={[wx, 0.33, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.33, 0.33, 0.24, 20]} />
            <meshStandardMaterial color="#181a1e" roughness={0.92} />
          </mesh>
          <mesh position={[0, wx > 0 ? 0.125 : -0.125, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.02, 14]} />
            <meshStandardMaterial color="#b8bec6" metalness={0.9} roughness={0.24} />
          </mesh>
        </group>
      ))}
      {/* Headlights */}
      {[-0.64, 0.64].map((hx, i) => (
        <mesh key={i} position={[hx, 0.56, 2.2]}>
          <boxGeometry args={[0.26, 0.14, 0.05]} />
          <meshStandardMaterial
            color="#fff0d4"
            emissive="#ffcf88"
            emissiveIntensity={headlightsOn ? 2.2 : 0.15}
          />
        </mesh>
      ))}
      {/* Taillights */}
      {[-0.66, 0.66].map((tx, i) => (
        <mesh key={i} position={[tx, 0.56, -2.2]}>
          <boxGeometry args={[0.3, 0.12, 0.05]} />
          <meshStandardMaterial
            color="#9e2424"
            emissive="#ff332a"
            emissiveIntensity={headlightsOn ? 1.8 : 0.35}
          />
        </mesh>
      ))}
    </group>
  );
};
