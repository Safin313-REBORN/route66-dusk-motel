import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getContactShadowTexture, getPBRSet } from '../core/PBRTextures';

export type CivilianRole = 'player' | 'big_earl' | 'elena_vance' | 'midnight_band' | 'agent_mercer';

interface OutfitSpec {
  height: number;
  shoulderScale: number;
  jacket: string;
  pants: string;
  boots: string;
  skin: string;
  hair: string;
  hat?: 'cap' | 'beanie' | 'fedora';
  hatColor?: string;
  scarf?: string;
  longHair?: boolean;
  coatDrop?: number;
}

const OUTFITS: Record<CivilianRole, OutfitSpec> = {
  player: {
    height: 1.78,
    shoulderScale: 1.0,
    jacket: '#364352',
    pants: '#28303b',
    boots: '#3b2b20',
    skin: '#b88c6c',
    hair: '#1f1a17',
    coatDrop: 0.04,
  },
  big_earl: {
    height: 1.82,
    shoulderScale: 1.12,
    jacket: '#4f5a44',
    pants: '#3a4654',
    boots: '#34271e',
    skin: '#bc8d6d',
    hair: '#3e3730',
    hat: 'cap',
    hatColor: '#5c382c',
    coatDrop: 0.05,
  },
  elena_vance: {
    height: 1.66,
    shoulderScale: 0.88,
    jacket: '#5e3840',
    pants: '#262b33',
    boots: '#231c19',
    skin: '#cda388',
    hair: '#241914',
    scarf: '#332d2b',
    longHair: true,
    coatDrop: 0.14,
  },
  midnight_band: {
    height: 1.76,
    shoulderScale: 0.96,
    jacket: '#28292e',
    pants: '#222429',
    boots: '#1c1b1a',
    skin: '#c2997a',
    hair: '#261e19',
    hat: 'beanie',
    hatColor: '#4c3e35',
    coatDrop: 0.04,
  },
  agent_mercer: {
    height: 1.80,
    shoulderScale: 1.04,
    jacket: '#2e3846',
    pants: '#222730',
    boots: '#1e1c1a',
    skin: '#b58b6e',
    hair: '#44413c',
    hat: 'fedora',
    hatColor: '#252b34',
    coatDrop: 0.18,
  },
};

/**
 * Smooth Capsule-Based Civilian Route 66 Traveler (zero open-top cylinders, zero boxy chest vests!).
 * Real-world scale, Poly Haven rough_linen grain, grounded boots, Contact Shade (#7).
 */
export const CivilianCharacter: React.FC<{
  role: CivilianRole;
  position?: [number, number, number];
  rotationY?: number;
  getSpeed?: () => number;
  phaseOffset?: number;
}> = ({ role, position = [0, 0, 0], rotationY = 0, getSpeed, phaseOffset = 0 }) => {
  const spec = OUTFITS[role];
  const cloth = useMemo(() => getPBRSet('linen', 2, 2), []);
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const walkPhaseRef = useRef(phaseOffset);

  const scale = spec.height / 1.78;
  const sw = spec.shoulderScale;

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const speed = getSpeed ? getSpeed() : 0;
    const moving = speed > 0.15;
    const t = clock.elapsedTime + phaseOffset;

    if (moving) walkPhaseRef.current += dt * (speed * 2.15);
    const p = walkPhaseRef.current;
    const amp = moving ? Math.min(1, speed / 4.2) : 0;

    const lSwing = Math.sin(p) * 0.54 * amp;
    const rSwing = -Math.sin(p) * 0.54 * amp;

    if (leftLegRef.current) leftLegRef.current.rotation.x = lSwing;
    if (rightLegRef.current) rightLegRef.current.rotation.x = rSwing;
    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = rSwing * 0.68 + (moving ? 0 : Math.sin(t * 1.1) * 0.02);
      leftArmRef.current.rotation.z = 0.08;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = lSwing * 0.68 - (moving ? 0 : Math.sin(t * 1.1) * 0.02);
      rightArmRef.current.rotation.z = -0.08;
    }
    if (torsoRef.current) {
      const bob = moving ? Math.abs(Math.sin(p)) * 0.04 * amp : Math.sin(t * 1.6) * 0.01;
      torsoRef.current.position.y = 0.92 + bob;
      torsoRef.current.rotation.x = moving ? 0.05 * amp : 0.01;
      torsoRef.current.rotation.y = moving ? Math.sin(p) * 0.045 * amp : Math.sin(t * 0.65) * 0.03;
    }
    if (headRef.current) {
      headRef.current.rotation.y = moving ? -Math.sin(p) * 0.035 * amp : Math.sin(t * 0.5) * 0.08;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Soft Contact Shade (#7) grounding boots cleanly */}
      <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.92, 0.78]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      <group scale={scale}>
        <group ref={torsoRef} position={[0, 0.92, 0]}>
          {/* Smooth rounded jacket torso (zero flat open-top cylinder rims!) */}
          <mesh position={[0, 0.28, 0]} scale={[sw * 1.04, 1.0, 0.72]} castShadow receiveShadow>
            <capsuleGeometry args={[0.175, 0.26, 8, 16]} />
            <meshStandardMaterial
              color={spec.jacket}
              map={cloth.map}
              normalMap={cloth.normalMap}
              roughnessMap={cloth.roughnessMap}
              roughness={0.88}
            />
          </mesh>
          {/* Smooth solid pelvis bridging waist & both hip joints (ZERO daylight gap!) */}
          <mesh position={[0, -0.04, 0]} scale={[sw * 1.04, 1.0, 0.78]} castShadow receiveShadow>
            <capsuleGeometry args={[0.165, 0.12, 8, 14]} />
            <meshStandardMaterial color={spec.pants} map={cloth.map} roughness={0.92} />
          </mesh>
          {/* Optional long coat skirt flare */}
          {spec.coatDrop && spec.coatDrop > 0.08 && (
            <mesh position={[0, 0.04 - spec.coatDrop * 0.3, 0]} scale={[sw * 1.08, 1, 0.78]} castShadow>
              <cylinderGeometry args={[0.16, 0.2, spec.coatDrop + 0.14, 14]} />
              <meshStandardMaterial color={spec.jacket} map={cloth.map} roughness={0.9} />
            </mesh>
          )}
          {/* Leather belt */}
          <mesh position={[0, 0.055, 0]} scale={[sw * 1.03, 1, 0.73]}>
            <cylinderGeometry args={[0.172, 0.172, 0.04, 14]} />
            <meshStandardMaterial color="#1f1a16" roughness={0.62} />
          </mesh>
          {/* Rounded shoulder caps tucked smoothly into torso */}
          {[-0.185 * sw, 0.185 * sw].map((sx, i) => (
            <mesh key={i} position={[sx, 0.44, 0]} castShadow>
              <sphereGeometry args={[0.068, 12, 10]} />
              <meshStandardMaterial color={spec.jacket} map={cloth.map} roughness={0.88} />
            </mesh>
          ))}
          {/* Collar / scarf */}
          <mesh position={[0, 0.54, 0]} rotation={[0.1, 0, 0]}>
            <torusGeometry args={[0.088, 0.028, 8, 16]} />
            <meshStandardMaterial color={spec.scarf ?? spec.jacket} roughness={0.92} />
          </mesh>

          {/* Neck & Head */}
          <group ref={headRef} position={[0, 0.6, 0]}>
            <mesh position={[0, -0.01, 0]}>
              <cylinderGeometry args={[0.05, 0.058, 0.11, 10]} />
              <meshStandardMaterial color={spec.skin} roughness={0.78} />
            </mesh>
            <mesh position={[0, 0.11, 0]} castShadow>
              <sphereGeometry args={[0.106, 16, 14]} />
              <meshStandardMaterial color={spec.skin} roughness={0.74} />
            </mesh>
            {/* Subtle eyes & brows for grounded silhouette */}
            {[-0.036, 0.036].map((ex, i) => (
              <mesh key={i} position={[ex, 0.12, 0.094]}>
                <sphereGeometry args={[0.011, 8, 6]} />
                <meshStandardMaterial color="#1a1614" roughness={0.4} />
              </mesh>
            ))}
            {/* Hair cap */}
            <mesh position={[0, 0.14, -0.012]} castShadow>
              <sphereGeometry args={[0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              <meshStandardMaterial color={spec.hair} roughness={0.9} />
            </mesh>
            {spec.longHair && (
              <mesh position={[0, 0.02, -0.07]} castShadow>
                <capsuleGeometry args={[0.072, 0.13, 6, 10]} />
                <meshStandardMaterial color={spec.hair} roughness={0.9} />
              </mesh>
            )}
            {spec.hat === 'cap' && (
              <group position={[0, 0.17, 0]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                  <meshStandardMaterial color={spec.hatColor} roughness={0.86} />
                </mesh>
                <mesh position={[0, 0.005, 0.11]} rotation={[0.12, 0, 0]}>
                  <boxGeometry args={[0.14, 0.014, 0.13]} />
                  <meshStandardMaterial color={spec.hatColor} roughness={0.86} />
                </mesh>
              </group>
            )}
            {spec.hat === 'beanie' && (
              <mesh position={[0, 0.172, -0.01]} castShadow>
                <sphereGeometry args={[0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                <meshStandardMaterial color={spec.hatColor} roughness={0.95} />
              </mesh>
            )}
            {spec.hat === 'fedora' && (
              <group position={[0, 0.18, 0]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.205, 0.21, 0.016, 20]} />
                  <meshStandardMaterial color={spec.hatColor} roughness={0.82} />
                </mesh>
                <mesh position={[0, 0.055, 0]} castShadow>
                  <cylinderGeometry args={[0.1, 0.112, 0.1, 14]} />
                  <meshStandardMaterial color={spec.hatColor} roughness={0.82} />
                </mesh>
              </group>
            )}
          </group>

          {/* Left Arm (smooth capsules) */}
          <group ref={leftArmRef} position={[0.20 * sw, 0.44, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <capsuleGeometry args={[0.048, 0.38, 6, 10]} />
              <meshStandardMaterial color={spec.jacket} map={cloth.map} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.46, 0.01]}>
              <sphereGeometry args={[0.036, 10, 8]} />
              <meshStandardMaterial color={spec.skin} roughness={0.78} />
            </mesh>
          </group>

          {/* Right Arm (smooth capsules) */}
          <group ref={rightArmRef} position={[-0.20 * sw, 0.44, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <capsuleGeometry args={[0.048, 0.38, 6, 10]} />
              <meshStandardMaterial color={spec.jacket} map={cloth.map} roughness={0.9} />
            </mesh>
            <mesh position={[0, -0.46, 0.01]}>
              <sphereGeometry args={[0.036, 10, 8]} />
              <meshStandardMaterial color={spec.skin} roughness={0.78} />
            </mesh>
          </group>
        </group>

        {/* Left Leg & Work Boot */}
        <group ref={leftLegRef} position={[0.098 * sw, 0.9, 0]}>
          <mesh position={[0, -0.42, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.68, 6, 12]} />
            <meshStandardMaterial color={spec.pants} map={cloth.map} roughness={0.92} />
          </mesh>
          <mesh position={[0, -0.84, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[0.105, 0.095, 0.23]} />
            <meshStandardMaterial color={spec.boots} roughness={0.68} />
          </mesh>
        </group>

        {/* Right Leg & Work Boot */}
        <group ref={rightLegRef} position={[-0.098 * sw, 0.9, 0]}>
          <mesh position={[0, -0.42, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.068, 0.68, 6, 12]} />
            <meshStandardMaterial color={spec.pants} map={cloth.map} roughness={0.92} />
          </mesh>
          <mesh position={[0, -0.84, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[0.105, 0.095, 0.23]} />
            <meshStandardMaterial color={spec.boots} roughness={0.68} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
