import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Upgrade #9: Per-Object Velocity-Stretched Motion Blur Trail.
 * Renders 3 lightweight translucent ghost/smear shells trailing strictly behind
 * fast-moving objects (highway cars at >8 m/s & sprinting player at >4.8 m/s).
 * Zero post-process full-screen blur overhead — razor-sharp background stays intact!
 */
export const MotionBlurTrail: React.FC<{
  kind: 'car' | 'player';
  color?: string;
  direction?: 1 | -1; // car movement axis along local +Z or world X
  getSpeed: () => number;
}> = ({ kind, color = '#9ab2c8', direction = 1, getSpeed }) => {
  const g0 = useRef<THREE.Mesh>(null);
  const g1 = useRef<THREE.Mesh>(null);
  const g2 = useRef<THREE.Mesh>(null);
  const headRef = useRef<THREE.Mesh>(null);
  const tailRef = useRef<THREE.Mesh>(null);

  const dims = useMemo<[number, number, number]>(() => {
    if (kind === 'car') return [1.62, 0.72, 4.15];
    return [0.44, 1.38, 0.34];
  }, [kind]);

  const matRefs = useMemo(
    () => [
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: kind === 'car' ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: kind === 'car' ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: kind === 'car' ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    ],
    [color, kind]
  );

  useFrame(() => {
    const spd = Math.abs(getSpeed());
    const threshold = kind === 'car' ? 8.0 : 4.8;
    const norm = Math.max(0, Math.min(1, (spd - threshold) / (kind === 'car' ? 10.0 : 2.2)));
    const shells = [g0.current, g1.current, g2.current];
    const baseOp = kind === 'car' ? 0.14 : 0.16;

    for (let i = 0; i < 3; i++) {
      const m = shells[i];
      if (!m) continue;
      if (norm <= 0.01) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const lag = (i + 1) * (kind === 'car' ? 0.95 : 0.34) * (0.5 + norm * 0.85);
      // Local trail behind object forward (+Z)
      m.position.set(0, kind === 'car' ? 0.68 : 0.92, -lag * direction);
      const stretch = 1.0 + norm * (0.28 + i * 0.18);
      m.scale.set(1.0 - i * 0.08, 1.0 - i * 0.05, stretch);
      matRefs[i].opacity = norm * baseOp * (1.0 - i * 0.28);
    }

    if (headRef.current && tailRef.current) {
      headRef.current.visible = norm > 0.05;
      tailRef.current.visible = norm > 0.05;
      if (norm > 0.05) {
        const len = 1.4 + norm * 2.8;
        headRef.current.scale.set(1, 1, len);
        tailRef.current.scale.set(1, 1, len * 1.15);
      }
    }
  });

  return (
    <group>
      {[g0, g1, g2].map((ref, idx) => (
        <mesh key={idx} ref={ref} visible={false} material={matRefs[idx]}>
          <boxGeometry args={dims} />
        </mesh>
      ))}
      {kind === 'car' && (
        <>
          {/* Warm amber headlight motion-streak */}
          <mesh ref={headRef} position={[0, 0.56, 2.75]} visible={false}>
            <boxGeometry args={[1.42, 0.1, 1.0]} />
            <meshBasicMaterial color="#ffcf88" transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          {/* Crimson taillight velocity ribbon */}
          <mesh ref={tailRef} position={[0, 0.58, -2.95]} visible={false}>
            <boxGeometry args={[1.46, 0.12, 1.0]} />
            <meshBasicMaterial color="#d92b24" transparent opacity={0.26} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </>
      )}
    </group>
  );
};
