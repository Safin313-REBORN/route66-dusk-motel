import React from 'react';
import { INTRO_SHOTS } from '../data/motelData';
import { useGameStore } from '../state/gameStore';

export const IntroOverlay: React.FC = () => {
  const introTime = useGameStore((s) => s.introTime);
  const skipIntro = useGameStore((s) => s.skipIntro);

  const shot = INTRO_SHOTS.find((s) => introTime >= s.start && introTime < s.end) ?? INTRO_SHOTS[INTRO_SHOTS.length - 1];
  const pct = Math.min(100, (introTime / 30) * 100);

  return (
    <div className="intro-layer">
      <div className="letterbox-top" />
      <button className="btn btn-sm intro-skip" onClick={skipIntro}>
        Skip [ESC]
      </button>
      <div className="intro-progress" style={{ width: `${pct}%` }} />
      <div className="letterbox-bottom">
        <div className="intro-speaker">{shot.speaker}</div>
        <div className="intro-subtitle">{shot.subtitle}</div>
      </div>
    </div>
  );
};
