import React from 'react';
import { EffectComposer, Bloom, Vignette, Noise, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useGameStore } from '../state/gameStore';

export const PostFX: React.FC = () => {
  const graphics = useGameStore((s) => s.settings.graphics);
  if (graphics === 'performance') return null;

  return (
    <EffectComposer multisampling={0}>
      {/* Glow is for lamps & neon tubes ONLY (never white paint, sky glare, or sunlit asphalt!) */}
      <Bloom
        mipmapBlur
        luminanceThreshold={1.38}
        intensity={graphics === 'cinema' ? 0.34 : 0.26}
      />
      <Vignette eskil={false} offset={0.24} darkness={0.38} />
      <Noise opacity={graphics === 'cinema' ? 0.02 : 0.012} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
};
