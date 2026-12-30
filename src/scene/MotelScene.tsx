import React, { Component, ReactNode, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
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
          shadows
          dpr={[1, 1.25]}
          camera={{ position: [-14, 4.0, 16], fov: 48, near: 0.15, far: 260 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
            powerPreference: 'high-performance',
          }}
        >
          <color attach="background" args={['#1a1724']} />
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
