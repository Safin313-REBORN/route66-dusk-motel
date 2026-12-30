import React, { useEffect, useState } from 'react';
import {
  Camera,
  Clock,
  Hammer,
  Hand,
  KeyRound,
  LayoutGrid,
  Menu,
  Paintbrush,
  RotateCw,
  Search,
  Star,
  Zap,
} from 'lucide-react';
import {
  DYNAMIC_EVENTS,
  FLOOR_STYLES,
  FloorStyleId,
  FURNITURE_CATALOG,
  FurnitureId,
  ToolId,
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { inputState, NearbyPrompt, requestPlayerWarp } from '../core/InputState';
import { triggerContextAction } from '../scene/PlayerAndNPCs';
import { useGameStore } from '../state/gameStore';

export const GameHUD: React.FC = () => {
  const cash = useGameStore((s) => s.cash);
  const debt = useGameStore((s) => s.debt);
  const stars = useGameStore((s) => s.stars);
  const dayCount = useGameStore((s) => s.dayCount);
  const timePhase = useGameStore((s) => s.timePhase);
  const synergy = useGameStore((s) => s.synergy);
  const objectiveText = useGameStore((s) => s.objectiveText);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const activeTool = useGameStore((s) => s.activeTool);
  const selectedWallStyle = useGameStore((s) => s.selectedWallStyle);
  const selectedFloorStyle = useGameStore((s) => s.selectedFloorStyle);
  const selectedFurnitureId = useGameStore((s) => s.selectedFurnitureId);
  const inventory = useGameStore((s) => s.inventory);
  const notifications = useGameStore((s) => s.notifications);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const cluesFound = useGameStore((s) => s.cluesFound);

  const setActiveTool = useGameStore((s) => s.setActiveTool);
  const setSelectedWallStyle = useGameStore((s) => s.setSelectedWallStyle);
  const setSelectedFloorStyle = useGameStore((s) => s.setSelectedFloorStyle);
  const setSelectedFurnitureId = useGameStore((s) => s.setSelectedFurnitureId);
  const rotateFurniture = useGameStore((s) => s.rotateFurniture);
  const applyRoomSurface = useGameStore((s) => s.applyRoomSurface);
  const placeFurniture = useGameStore((s) => s.placeFurniture);
  const advanceTimePhase = useGameStore((s) => s.advanceTimePhase);
  const resolveActiveEvent = useGameStore((s) => s.resolveActiveEvent);
  const toggleTablet = useGameStore((s) => s.toggleTablet);
  const togglePause = useGameStore((s) => s.togglePause);
  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);

  const [prompt, setPrompt] = useState<NearbyPrompt | null>(inputState.nearbyPrompt);
  const [curRoomId, setCurRoomId] = useState<number | null>(inputState.currentRoomId);
  const [moveLabel, setMoveLabel] = useState<'IDLE' | 'WALK' | 'RUN'>('IDLE');

  useEffect(() => {
    const onPrompt = (e: Event) => setPrompt((e as CustomEvent<NearbyPrompt | null>).detail);
    window.addEventListener('motel:prompt', onPrompt);
    const id = window.setInterval(() => {
      setCurRoomId(inputState.currentRoomId);
      setMoveLabel(inputState.speed > 0.25 ? (inputState.isSprinting ? 'RUN' : 'WALK') : 'IDLE');
    }, 180);
    return () => {
      window.removeEventListener('motel:prompt', onPrompt);
      window.clearInterval(id);
    };
  }, []);

  const tools: Array<{ id: ToolId; label: string; icon: React.ReactNode }> = [
    { id: 1, label: 'Interact', icon: <Hand size={14} /> },
    { id: 2, label: 'Clean', icon: <Hammer size={14} /> },
    { id: 3, label: 'Paint', icon: <Paintbrush size={14} /> },
    { id: 4, label: 'Furnish', icon: <LayoutGrid size={14} /> },
    { id: 5, label: 'Inspect', icon: <Search size={14} /> },
  ];

  const evDef = activeEvent ? DYNAMIC_EVENTS[activeEvent] : null;
  const activeTargetRoom = curRoomId && curRoomId >= 1 && curRoomId <= 6 ? curRoomId : 1;

  return (
    <div className="hud-layer">
      {/* Top-Left Core Motel Stats */}
      <div className="hud-top-left">
        <div className="hud-card">
          <div className="stat-row">
            <div className="stat-item">
              <span className="stat-label">Cash</span>
              <span className="stat-val" style={{ color: '#e6c68a' }}>${cash.toLocaleString()}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Debt</span>
              <span className="stat-val" style={{ color: '#d0d5dd' }}>${debt.toLocaleString()}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Rating</span>
              <span className="stat-val" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Star size={13} fill="#c8a46b" color="#c8a46b" /> {stars.toFixed(1)}
              </span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Clues</span>
              <span className="stat-val" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <KeyRound size={12} color="#62b3c4" /> {cluesFound.length}/2
              </span>
            </div>
          </div>
        </div>

        <div className="hud-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={14} color="#c8a46b" />
            <span className="mono" style={{ fontSize: 12 }}>
              DAY {dayCount} · {timePhase}
            </span>
          </div>
          <button className="btn btn-sm" onClick={advanceTimePhase}>
            Advance Time
          </button>
        </div>
        <div className="hud-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '6px 12px' }}>
          <span className="stat-label">Pace</span>
          <span className="badge badge-brass">
            {moveLabel === 'RUN' ? 'RUN · WET SPLASH' : moveLabel === 'WALK' ? 'WALK' : 'IDLE · [SHIFT] RUN'}
          </span>
        </div>
      </div>

      {/* Top-Right Quest Tracker, Route 66 Synergy & Event Banner */}
      <div className="hud-top-right">
        <div className="hud-card" style={{ width: '100%' }}>
          <div className="stat-label" style={{ marginBottom: 4 }}>Active Objective</div>
          <div style={{ fontSize: 12, lineHeight: 1.4 }}>{objectiveText}</div>
        </div>

        <div className="hud-card" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label">Route 66 Synergy</span>
            <span className="mono" style={{ fontSize: 11, color: '#e4c48a' }}>{synergy}%</span>
          </div>
          <div className="synergy-bar">
            <div className="synergy-fill" style={{ width: `${synergy}%` }} />
          </div>
          <div style={{ fontSize: 10, color: '#9aa3b2', marginTop: 4 }}>Gas Station & Starlight Diner traffic boost</div>
        </div>

        {evDef && (
          <div className="hud-card event-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f0a66c', fontSize: 11, fontWeight: 700 }}>
              <Zap size={13} /> {evDef.title}
            </div>
            <div style={{ fontSize: 11, color: '#d7dbe2', margin: '4px 0 8px' }}>{evDef.description}</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn btn-sm"
                onClick={() => requestPlayerWarp(evDef.pos[0], evDef.pos[2] + 2.0, Math.PI)}
              >
                Go To Site
              </button>
              <button className="btn btn-sm btn-primary" onClick={resolveActiveEvent}>
                Resolve
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Center Crosshair */}
      <div className="crosshair" />

      {/* Interactive Context Prompt */}
      {prompt && (
        <button className="prompt-pill" onClick={triggerContextAction}>
          <span className="mono" style={{ fontSize: 12, color: '#f2dfb8', fontWeight: 600 }}>
            {prompt.label}
          </span>
          {prompt.sublabel && <span style={{ fontSize: 10, color: '#9aa3b2' }}>{prompt.sublabel}</span>}
        </button>
      )}

      {/* Toasts */}
      <div className="toast-stack">
        {notifications.map((n) => (
          <div key={n.id} className="toast">
            {n.text}
          </div>
        ))}
      </div>

      {/* Bottom Toolkit + Contextual Sub-bars */}
      <div className="hud-bottom">
        {activeTool === 3 && (
          <div className="sub-toolbar">
            <span className="badge badge-brass">Room 0{activeTargetRoom} Paint</span>
            {(Object.keys(WALL_STYLES) as WallStyleId[])
              .filter((k) => k !== 'ruined')
              .map((w) => (
                <button
                  key={w}
                  className={`btn btn-sm ${selectedWallStyle === w ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setSelectedWallStyle(w);
                    applyRoomSurface(activeTargetRoom, 'wall', w);
                  }}
                >
                  Wall: {WALL_STYLES[w].name} (${WALL_STYLES[w].cost})
                </button>
              ))}
            {(Object.keys(FLOOR_STYLES) as FloorStyleId[])
              .filter((k) => k !== 'ruined')
              .map((f) => (
                <button
                  key={f}
                  className={`btn btn-sm ${selectedFloorStyle === f ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setSelectedFloorStyle(f);
                    applyRoomSurface(activeTargetRoom, 'floor', f);
                  }}
                >
                  Floor: {FLOOR_STYLES[f].name} (${FLOOR_STYLES[f].cost})
                </button>
              ))}
          </div>
        )}

        {activeTool === 4 && (
          <div className="sub-toolbar">
            <span className="badge badge-brass">Room 0{activeTargetRoom} Furnish</span>
            {(Object.keys(FURNITURE_CATALOG) as FurnitureId[]).slice(0, 6).map((fid) => (
              <button
                key={fid}
                className={`btn btn-sm ${selectedFurnitureId === fid ? 'btn-primary' : ''}`}
                onClick={() => setSelectedFurnitureId(fid)}
              >
                {FURNITURE_CATALOG[fid].name.split(' ')[0]} ({inventory[fid] ?? 0})
              </button>
            ))}
            <button className="btn btn-sm" onClick={rotateFurniture}>
              <RotateCw size={12} /> [R]
            </button>
            <button
              className="btn btn-sm btn-primary"
              onClick={() => placeFurniture(activeTargetRoom, selectedFurnitureId, 0, -1.2)}
            >
              Place Here
            </button>
          </div>
        )}

        <div className="toolbar">
          {tools.map((t) => (
            <button
              key={t.id}
              className={`tool-btn ${activeTool === t.id ? 'active' : ''}`}
              onClick={() => setActiveTool(t.id)}
            >
              {t.icon}
              <span>
                {t.id} {t.label}
              </span>
            </button>
          ))}
          <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.12)', margin: '0 4px' }} />
          <button className="tool-btn" onClick={toggleCameraMode} title="Toggle Camera [V]">
            <Camera size={14} />
            <span>{cameraMode === 'thirdperson' ? '3rd [V]' : '1st [V]'}</span>
          </button>
          <button className="tool-btn" onClick={() => toggleTablet(true)} title="Design Tablet [Tab]">
            <LayoutGrid size={14} />
            <span>Tablet [Tab]</span>
          </button>
          <button className="tool-btn" onClick={() => togglePause(true)} title="Menu [Esc]">
            <Menu size={14} />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
