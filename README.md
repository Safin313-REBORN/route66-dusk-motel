# ROUTE 66: DUSK MOTEL

Story-driven 3D motel renovation, interior design, and guest-mystery simulator built with **React Three Fiber**, **Three.js**, **TypeScript**, and **Zustand**.

## Key Features
- **Atmosphere & Shaders:** Custom GLSL shaders (`AdvancedShaders.ts`), volumetric dusk lighting (`DuskAtmosphere.tsx`, `VolumetricAtmosphereFX.tsx`), neon/lantern accents (`DuskLanterns.tsx`), dynamic reflections (`DynamicReflections.tsx`), and post-processing pipeline (`PostFX.tsx`, `PerObjectMotionBlur.tsx`).
- **Interactive Environment:** Dynamic rain and puddle ripple simulation (`RainAndPuddles.tsx`, `RippleSimulation.tsx`), wind-animated grass and foliage (`WindGrassAndLeaves.tsx`), PolyHaven models (`PolyHavenModels.tsx`), and scanned vehicles (`ScannedCar.tsx`).
- **Gameplay & Characters:** Playable motel world (`Route66World.tsx`, `MotelScene.tsx`), intro cinematic (`IntroCinematic.tsx`), furniture/renovation props (`FurnitureAndProps.tsx`), rigged characters, and guest NPCs (`PlayerAndNPCs.tsx`, `CivilianCharacter.tsx`, `RiggedCharacter.tsx`).

## Tech Stack
- **3D & Rendering:** Three.js `0.169`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing`
- **Frontend & State:** React 18, TypeScript, Zustand 5, Lucide Icons, Vite 5

## Getting Started
```bash
npm install
npm run dev       # http://localhost:5175
npm run build     # Type-check + production bundle
npm run preview
```
