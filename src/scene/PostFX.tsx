import React from 'react';
import { EffectComposer, Bloom, Vignette, Noise, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useGameStore } from '../state/gameStore';

export const PostFX: React.FC = () => {
  const graphics = useGameStore((s) => s.settings.graphics);
  if (graphics === 'performance') return null;

  return (
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.08}
        intensity={graphics === 'cinema' ? 0.52 : 0.36}
      />
      <Vignette eskil={false} offset={0.22} darkness={0.44} />
      <Noise opacity={graphics === 'cinema' ? 0.024 : 0.014} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
};
