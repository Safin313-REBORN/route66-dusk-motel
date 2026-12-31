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
      <div className="modal-panel" style={{ width: 'min(520px, 92vw)' }}>
        <div className="modal-header">
          <div className="display" style={{ fontSize: 18 }}>
            {screen === 'title' ? 'Settings' : 'Pause & Settings'}
          </div>
          <button className="btn btn-sm" onClick={() => togglePause(false)}>
            <X size={14} /> {screen === 'title' ? 'Close' : 'Resume'}
          </button>
        </div>

        <div className="modal-body">
          <div className="item-card">
            <div className="stat-label">Graphics Quality</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['cinema', 'balanced', 'performance'] as const).map((g) => (
                <button
                  key={g}
                  className={`btn btn-sm ${settings.graphics === g ? 'btn-primary' : ''}`}
                  onClick={() => updateSettings({ graphics: g })}
                >
                  {g.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="item-card">
            <div className="stat-label">Route 66 Weather</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['rain', 'drizzle', 'clear'] as const).map((w) => (
                <button
                  key={w}
                  className={`btn btn-sm ${settings.weather === w ? 'btn-primary' : ''}`}
                  onClick={() => updateSettings({ weather: w })}
                >
                  {w.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="item-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13 }}>Ambient Audio (Rain & Neon Hum)</span>
            <button
              className="btn btn-sm"
              onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
            >
              {settings.audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {settings.audioEnabled ? 'ON' : 'MUTED'}
            </button>
          </div>

          <div className="item-card">
            <div className="stat-label">Controls</div>
            <div className="mono" style={{ fontSize: 11, color: '#aeb6c4', lineHeight: 1.65 }}>
              WASD / Arrows: Move · Shift: Sprint (Stamina) · Click World + Move Mouse: 360° Look
              <br />
              V: 3rd/1st Person · F: Flashlight · M: Radar Map · E: Interact
              <br />
              1-5: Tools · R: Rotate · Tab: Motel Tablet · Esc: Pause / Close
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            {screen === 'playing' && (
              <button className="btn btn-sm" onClick={() => startNewGame(false)}>
                Restart Story Intro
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
