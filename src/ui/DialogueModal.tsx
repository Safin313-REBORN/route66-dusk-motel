import React from 'react';
import { useGameStore } from '../state/gameStore';

export const DialogueModal: React.FC = () => {
  const dlg = useGameStore((s) => s.activeDialogue);
  const response = useGameStore((s) => s.dialogueResponse);
  const chooseDialogueOption = useGameStore((s) => s.chooseDialogueOption);
  const closeDialogue = useGameStore((s) => s.closeDialogue);

  if (!dlg) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(640px, 92vw)' }}>
        <div className="modal-header" style={{ alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Custom SVG character silhouette portrait */}
            <svg
              width="52"
              height="52"
              viewBox="0 0 52 52"
              style={{ borderRadius: 8, background: dlg.portraitBg, border: `1px solid ${dlg.portraitAccent}` }}
            >
              <circle cx="26" cy="19" r="9" fill={dlg.portraitAccent} opacity="0.9" />
              <path d="M10 48 C10 34, 42 34, 42 48 Z" fill={dlg.portraitAccent} opacity="0.72" />
            </svg>
            <div>
              <div className="display" style={{ fontSize: 18 }}>{dlg.speaker}</div>
              <div className="mono" style={{ fontSize: 11, color: '#c8a46b' }}>{dlg.role}</div>
            </div>
          </div>
          <button className="btn btn-sm" onClick={closeDialogue}>Close</button>
        </div>

        <div className="modal-body">
          <div style={{ fontSize: 14, lineHeight: 1.6, color: '#eceef2' }}>
            {response ?? dlg.text}
          </div>

          {!response ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
              {dlg.options.map((opt, idx) => (
                <button
                  key={idx}
                  className="btn"
                  style={{ justifyContent: 'space-between', textAlign: 'left', padding: '12px 14px' }}
                  onClick={() => chooseDialogueOption(idx)}
                >
                  <span>{opt.label}</span>
                  <span className="badge badge-brass">{opt.tag}</span>
                </button>
              ))}
            </div>
          ) : (
            <button className="btn btn-primary" style={{ marginTop: 8 }} onClick={closeDialogue}>
              Continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
