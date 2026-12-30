import React from 'react';
import { useGameStore } from '../state/gameStore';

export const EndingModal: React.FC = () => {
  const endingReason = useGameStore((s) => s.endingReason);
  const cash = useGameStore((s) => s.cash);
  const stars = useGameStore((s) => s.stars);
  const synergy = useGameStore((s) => s.synergy);
  const continueSandbox = useGameStore((s) => s.continueSandbox);
  const startNewGame = useGameStore((s) => s.startNewGame);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(580px, 92vw)' }}>
        <div className="modal-header">
          <div className="display" style={{ fontSize: 20 }}>Sunset Motel — Mystery Resolved</div>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 14, lineHeight: 1.65, color: '#e4e7ed' }}>{endingReason}</p>
          <div className="stat-row" style={{ marginTop: 6 }}>
            <div className="stat-item">
              <span className="stat-label">Final Cash</span>
              <span className="stat-val">${cash.toLocaleString()}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Rating</span>
              <span className="stat-val">{stars.toFixed(1)}★</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Synergy</span>
              <span className="stat-val">{synergy}%</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button className="btn btn-primary" onClick={continueSandbox}>
              Continue Sandbox Mode
            </button>
            <button className="btn" onClick={() => startNewGame(false)}>
              Replay From Intro
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
