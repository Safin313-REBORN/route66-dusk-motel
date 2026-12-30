import React from 'react';
import { EffectComposer, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useGameStore } from '../state/gameStore';

export const PostFX: React.FC = () => {
  const graphics = useGameStore((s) => s.settings.graphics);
  if (graphics === 'performance') return null;

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.25}
        intensity={graphics === 'cinema' ? 0.32 : 0.24}
      />
      <Vignette eskil={false} offset={0.26} darkness={0.34} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
};
