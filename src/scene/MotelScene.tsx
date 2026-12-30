import React, { Component, ReactNode, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { SoftShadows } from '@react-three/drei';
import * as THREE from 'three';
import { DuskAtmosphere } from './DuskAtmosphere';
import { DynamicReflections } from './DynamicReflections';
import { RainAndPuddles } from './RainAndPuddles';
import { Route66World } from './Route66World';
import { PlayerAndNPCs } from './PlayerAndNPCs';
import { IntroCinematic } from './IntroCinematic';
import { VolumetricAtmosphereFX } from './VolumetricAtmosphereFX';
import { PostFX } from './PostFX';

interface EBState {
  hasError: boolean;
  message: string;
}

class SceneErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { hasError: false, message: '' };
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="error-fallback">
          <h2>3D Renderer Recovered</h2>
          <p>{this.state.message}</p>
          <button onClick={() => window.location.reload()}>Reload Sunset Motel</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const MotelScene: React.FC = () => {
  return (
    <SceneErrorBoundary>
      <div className="scene-wrap">
        <Canvas
          shadows="soft"
          dpr={[1, 1.5]}
          camera={{ position: [-14, 4.2, 16], fov: 50, near: 0.1, far: 300 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
            powerPreference: 'high-performance',
          }}
        >
          <color attach="background" args={['#1c1826']} />
          <SoftShadows size={24} samples={12} focus={0.5} />
          <Suspense fallback={null}>
            <DuskAtmosphere />
            <DynamicReflections />
            <Route66World />
            <VolumetricAtmosphereFX />
            <RainAndPuddles />
            <PlayerAndNPCs />
            <IntroCinematic />
            <PostFX />
          </Suspense>
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
};
