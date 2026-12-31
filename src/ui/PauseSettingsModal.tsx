import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '../state/gameStore';

export const PauseSettingsModal: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const settings = useGameStore((s) => s.settings);
  const togglePause = useGameStore((s) => s.togglePause);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startNewGame = useGameStore((s) => s.startNewGame);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(480px, 92vw)' }}>
        <div className="modal-header">
          <div className="display" style={{ fontSize: 18 }}>
            {screen === 'title' ? 'Settings' : 'Paused'}
          </div>
          <button className="btn btn-sm" onClick={() => togglePause(false)}>
            <X size={14} /> {screen === 'title' ? 'Close' : 'Resume'}
          </button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          <div className="item-card">
            <div className="stat-label">Screen Style</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`btn btn-sm ${settings.hudMode === 'clean' ? 'btn-primary' : ''}`}
                onClick={() => updateSettings({ hudMode: 'clean' })}
              >
                Clean (Simple)
              </button>
              <button
                className={`btn btn-sm ${settings.hudMode === 'detailed' ? 'btn-primary' : ''}`}
                onClick={() => updateSettings({ hudMode: 'detailed' })}
              >
                Full Details
              </button>
            </div>
          </div>

          <div className="item-card">
            <div className="stat-label">Graphics</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {([
                ['cinema', 'High'],
                ['balanced', 'Balanced'],
                ['performance', 'Fast'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  className={`btn btn-sm ${settings.graphics === val ? 'btn-primary' : ''}`}
                  onClick={() => updateSettings({ graphics: val })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="item-card">
            <div className="stat-label">Weather</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {([
                ['rain', 'Rain'],
                ['drizzle', 'Light'],
                ['clear', 'Clear'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  className={`btn btn-sm ${settings.weather === val ? 'btn-primary' : ''}`}
                  onClick={() => updateSettings({ weather: val })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13 }}>Sound & Ambient Rain</span>
            <button
              className="btn btn-sm"
              onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
            >
              {settings.audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {settings.audioEnabled ? 'On' : 'Muted'}
            </button>
          </div>

          <div className="item-card">
            <div className="stat-label">Quick Controls</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
              <span className="badge">WASD · Walk</span>
              <span className="badge">Mouse · 360° Look</span>
              <span className="badge">E · Interact</span>
              <span className="badge">Tab · Motel Menu</span>
              <span className="badge">Shift · Run</span>
              <span className="badge">F · Light</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 2 }}>
            {screen === 'playing' && (
              <button className="btn btn-sm" onClick={() => startNewGame(false)}>
                Restart Story
              </button>
            )}
            <button className="btn btn-primary btn-sm" onClick={() => togglePause(false)}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
