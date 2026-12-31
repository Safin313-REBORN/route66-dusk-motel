import React from 'react';
import { Film, Play, RotateCcw, Settings } from 'lucide-react';
import { hasSavedGame, useGameStore } from '../state/gameStore';

export const TitleScreen: React.FC = () => {
  const startNewGame = useGameStore((s) => s.startNewGame);
  const continueSavedGame = useGameStore((s) => s.continueSavedGame);
  const togglePause = useGameStore((s) => s.togglePause);
  const canContinue = hasSavedGame();

  return (
    <div className="title-overlay">
      <div className="title-eyebrow">MILE MARKER 42 · SUNSET MOTEL</div>
      <h1 className="title-heading">
        ROUTE 66:
        <br />
        DUSK MOTEL
      </h1>
      <p className="title-sub">
        Your uncle vanished, leaving you a flickering roadside motel, $4,200 in debt, and a locked basement hatch with a
        warning note. Restore six rooms, connect the Gas Station and Starlight Diner, and uncover what happened in Room 4.
      </p>
      <div className="title-actions">
        {canContinue && (
          <button className="btn btn-primary" onClick={continueSavedGame}>
            <RotateCcw size={16} /> Continue Saved Game
          </button>
        )}
        <button className={`btn ${canContinue ? '' : 'btn-primary'}`} onClick={() => startNewGame(false)}>
          <Film size={16} /> New Game (Intro Movie)
        </button>
        <button className="btn" onClick={() => startNewGame(true)}>
          <Play size={16} /> Quick Play (Skip Intro)
        </button>
        <button className="btn" onClick={() => togglePause(true)}>
          <Settings size={16} /> Settings
        </button>
      </div>
    </div>
  );
};
