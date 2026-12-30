import React from 'react';
import { MotelScene } from './scene/MotelScene';
import { useGameStore } from './state/gameStore';
import { TitleScreen } from './ui/TitleScreen';
import { IntroOverlay } from './ui/IntroOverlay';
import { GameHUD } from './ui/GameHUD';
import { DesignTablet } from './ui/DesignTablet';
import { DialogueModal } from './ui/DialogueModal';
import { PauseSettingsModal } from './ui/PauseSettingsModal';
import { EndingModal } from './ui/EndingModal';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const tabletOpen = useGameStore((s) => s.tabletOpen);
  const pauseOpen = useGameStore((s) => s.pauseOpen);
  const activeDialogue = useGameStore((s) => s.activeDialogue);

  return (
    <>
      <MotelScene />
      {screen === 'title' && <TitleScreen />}
      {screen === 'intro' && <IntroOverlay />}
      {screen === 'playing' && <GameHUD />}
      {tabletOpen && <DesignTablet />}
      {activeDialogue && <DialogueModal />}
      {pauseOpen && <PauseSettingsModal />}
      {screen === 'ending' && <EndingModal />}
    </>
  );
};
export default App;
