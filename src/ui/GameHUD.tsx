import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Flashlight,
  Hammer,
  Hand,
  KeyRound,
  LayoutGrid,
  Map as MapIcon,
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
  isRoomReadyForGuest,
  ROOM_DEFS,
  ToolId,
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { inputState, NearbyPrompt, requestPlayerWarp } from '../core/InputState';
import { triggerContextAction } from '../scene/PlayerAndNPCs';
import { useGameStore } from '../state/gameStore';

interface RadarState {
  px: number;
  pz: number;
  yaw: number;
  npcs: Array<{ id: string; x: number; z: number }>;
  stamina: number;
  exhausted: boolean;
  curRoomId: number | null;
  moveLabel: 'IDLE' | 'WALK' | 'RUN';
}

export const GameHUD: React.FC = () => {
  const cash = useGameStore((s) => s.cash);
  const debt = useGameStore((s) => s.debt);
  const stars = useGameStore((s) => s.stars);
  const reputation = useGameStore((s) => s.reputation);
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
  const rooms = useGameStore((s) => s.rooms);
  const notifications = useGameStore((s) => s.notifications);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const flashlightOn = useGameStore((s) => s.flashlightOn);
  const minimapOpen = useGameStore((s) => s.minimapOpen);
  const cluesFound = useGameStore((s) => s.cluesFound);

  const setActiveTool = useGameStore((s) => s.setActiveTool);
  const setSelectedWallStyle = useGameStore((s) => s.setSelectedWallStyle);
  const setSelectedFloorStyle = useGameStore((s) => s.setSelectedFloorStyle);
  const setSelectedFurnitureId = useGameStore((s) => s.setSelectedFurnitureId);
  const rotateFurniture = useGameStore((s) => s.rotateFurniture);
  const cleanRoomTask = useGameStore((s) => s.cleanRoomTask);
  const fixRoomPower = useGameStore((s) => s.fixRoomPower);
  const applyRoomSurface = useGameStore((s) => s.applyRoomSurface);
  const placeFurniture = useGameStore((s) => s.placeFurniture);
  const advanceTimePhase = useGameStore((s) => s.advanceTimePhase);
  const resolveActiveEvent = useGameStore((s) => s.resolveActiveEvent);
  const toggleTablet = useGameStore((s) => s.toggleTablet);
  const togglePause = useGameStore((s) => s.togglePause);
  const toggleCameraMode = useGameStore((s) => s.toggleCameraMode);
  const toggleFlashlight = useGameStore((s) => s.toggleFlashlight);
  const toggleMinimap = useGameStore((s) => s.toggleMinimap);

  const [prompt, setPrompt] = useState<NearbyPrompt | null>(inputState.nearbyPrompt);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [radar, setRadar] = useState<RadarState>({
    px: inputState.playerPos.x,
    pz: inputState.playerPos.z,
    yaw: inputState.playerYaw,
    npcs: [],
    stamina: 100,
    exhausted: false,
    curRoomId: null,
    moveLabel: 'IDLE',
  });

  useEffect(() => {
    const onPrompt = (e: Event) => setPrompt((e as CustomEvent<NearbyPrompt | null>).detail);
    const onPointerLock = (e: Event) => setPointerLocked(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('motel:prompt', onPrompt);
    window.addEventListener('motel:pointerlock', onPointerLock);
    // ~8Hz lightweight HUD polling (zero 60Hz React re-renders!)
    const id = window.setInterval(() => {
      setRadar({
        px: inputState.playerPos.x,
        pz: inputState.playerPos.z,
        yaw: inputState.playerYaw,
        npcs: Object.entries(inputState.npcPositions).map(([nid, pos]) => ({
          id: nid,
          x: pos.x,
          z: pos.z,
        })),
        stamina: Math.round(inputState.stamina),
        exhausted: inputState.staminaExhausted,
        curRoomId: inputState.currentRoomId,
        moveLabel: inputState.speed > 0.25 ? (inputState.isSprinting ? 'RUN' : 'WALK') : 'IDLE',
      });
    }, 125);
    return () => {
      window.removeEventListener('motel:prompt', onPrompt);
      window.removeEventListener('motel:pointerlock', onPointerLock);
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
  // QA-006: Never silently fall back to Room 1 when standing outside!
  const insideRoomId = radar.curRoomId !== null && radar.curRoomId >= 1 && radar.curRoomId <= 6 ? radar.curRoomId : null;
  const insideRoom = insideRoomId ? rooms[insideRoomId - 1] : null;
  const hasSubToolbar = activeTool === 2 || activeTool === 3 || activeTool === 4 || activeTool === 5;
  const hasR4Clue = cluesFound.includes('room4_floorboard');
  const cluesComplete = hasR4Clue && cluesFound.length >= 2;
  const clueDisplay = `${Math.min(2, cluesFound.length)}/2${cluesComplete ? ' ✓' : ''}`;

  // Map world coordinates (X: -24..26, Z: -13..18) onto 164x102 SVG minimap
  const mapX = (wx: number) => ((wx + 24) / 50) * 164;
  const mapY = (wz: number) => ((wz + 13) / 31) * 102;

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
              <span className="stat-val" style={{ color: debt === 0 ? '#96d6a6' : '#d0d5dd' }}>${debt.toLocaleString()}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Rating</span>
              <span className="stat-val" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Star size={13} fill="#c8a46b" color="#c8a46b" /> {stars.toFixed(1)}
              </span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Rep</span>
              <span className="stat-val" style={{ color: '#9ac7d6' }}>{reputation}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Clues</span>
              <span className="stat-val" style={{ display: 'flex', alignItems: 'center', gap: 4, color: cluesComplete ? '#96d6a6' : '#f4f5f7' }}>
                <KeyRound size={12} color={cluesComplete ? '#96d6a6' : '#62b3c4'} /> {clueDisplay}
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

        {/* Real-Life Player Pace & Stamina Meter */}
        <div className="hud-card" style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '7px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span className="stat-label">Stamina · {radar.exhausted ? 'WINDED' : radar.moveLabel}</span>
            <span className="mono" style={{ fontSize: 10, color: radar.exhausted ? '#e28b52' : '#cfd5df' }}>
              {radar.stamina}%
            </span>
          </div>
          <div className="stamina-bar">
            <div
              className="stamina-fill"
              style={{
                width: `${radar.stamina}%`,
                background: radar.exhausted ? '#d95a4e' : radar.stamina < 35 ? '#e28b52' : '#96d6a6',
              }}
            />
          </div>
          <div className="mono" style={{ fontSize: 10, color: pointerLocked ? '#96d6a6' : '#c8a46b', marginTop: 1 }}>
            {pointerLocked ? '360° Mouse: LOCKED [Esc]' : 'Click World: 360° Mouse Look'}
          </div>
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
                onClick={() => requestPlayerWarp(evDef.warpPos[0], evDef.warpPos[2], evDef.warpYaw)}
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

      {/* New Feature: Compact Route 66 Radar Minimap ([M]) */}
      {minimapOpen && (
        <div className="hud-card minimap-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="stat-label">Route 66 Radar</span>
            <span className="mono" style={{ fontSize: 9, color: '#9aa3b2' }}>
              {insideRoomId ? `RM 0${insideRoomId}` : radar.curRoomId === 0 ? 'OFFICE' : 'LOT'}
            </span>
          </div>
          <svg width="164" height="102" viewBox="0 0 164 102" style={{ borderRadius: 4, background: 'rgba(10,12,18,0.85)', border: '1px solid rgba(255,255,255,0.08)' }}>
            {/* Road strip */}
            <rect x="0" y={mapY(15.5)} width="164" height="12" fill="#23262e" />
            {/* Reception */}
            <rect x={mapX(-17.6)} y={mapY(-10.8)} width={mapX(-8.2) - mapX(-17.6)} height={mapY(-4.2) - mapY(-10.8)} fill="#3b4352" stroke="#62b3c4" strokeWidth="0.7" />
            <text x={mapX(-12.9)} y={mapY(-7.2)} fontSize="6" fill="#d0dbe8" textAnchor="middle">OFF</text>
            {/* Rooms 1..6 color-coded: occupied=green, ready=amber, ruined/dirty=red */}
            {ROOM_DEFS.map((rd, idx) => {
              const rs = rooms[idx];
              const fill = rs.occupantId ? '#4a8c5d' : isRoomReadyForGuest(rs) ? '#b88b4a' : '#633834';
              return (
                <g key={rd.id}>
                  <rect
                    x={mapX(rd.centerX - 2.3)}
                    y={mapY(-10.8)}
                    width={mapX(rd.centerX + 2.3) - mapX(rd.centerX - 2.3)}
                    height={mapY(-4.2) - mapY(-10.8)}
                    fill={fill}
                    stroke={insideRoomId === rd.id ? '#fff' : '#1b1d24'}
                    strokeWidth={insideRoomId === rd.id ? '1.2' : '0.6'}
                  />
                  <text x={mapX(rd.centerX)} y={mapY(-7.2)} fontSize="6" fill="#f4f5f7" textAnchor="middle">{rd.id}</text>
                </g>
              );
            })}
            {/* Active event beacon */}
            {evDef && (
              <circle cx={mapX(evDef.pos[0])} cy={mapY(evDef.pos[2])} r="4" fill="#ff7847" opacity="0.9">
                <animate attributeName="r" values="3;6;3" dur="1.4s" repeatCount="indefinite" />
              </circle>
            )}
            {/* Live walking NPC dots */}
            {radar.npcs.map((n) => (
              <circle key={n.id} cx={mapX(n.x)} cy={mapY(n.z)} r="2.2" fill="#e6c68a" />
            ))}
            {/* Rotating Player indicator */}
            <g transform={`translate(${mapX(radar.px)}, ${mapY(radar.pz)}) rotate(${(-radar.yaw * 180) / Math.PI + 180})`}>
              <polygon points="0,-4.5 3,3.5 -3,3.5" fill="#62e0f5" stroke="#0c0e12" strokeWidth="0.6" />
            </g>
          </svg>
        </div>
      )}

      {/* Subtle Center Crosshair */}
      <div className="crosshair" />

      {/* QA-011: Dynamically raise [E] prompt above any active sub-toolbar so clicks are never blocked! */}
      {prompt && (
        <button className={`prompt-pill ${hasSubToolbar ? 'prompt-pill--raised' : ''}`} onClick={triggerContextAction}>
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
        {/* QA-012: Functional Tool 2 (Clean) Sub-toolbar */}
        {activeTool === 2 && (
          <div className="sub-toolbar">
            {!insideRoom ? (
              <span className="badge badge-brass">Step inside Room 01–06 to Clean debris & repair wiring</span>
            ) : (
              <>
                <span className="badge badge-brass">Room 0{insideRoom.id} Clean: {insideRoom.cleanliness}%</span>
                {insideRoom.tasks.filter((t) => !t.done).map((t) => (
                  <button
                    key={t.id}
                    className="btn btn-sm"
                    onClick={() => cleanRoomTask(insideRoom.id, t.id)}
                  >
                    Clean {t.label} (+$20)
                  </button>
                ))}
                {!insideRoom.powerFixed && (
                  <button className="btn btn-sm btn-primary" onClick={() => fixRoomPower(insideRoom.id)}>
                    Repair Wiring (+0.35★)
                  </button>
                )}
                {insideRoom.cleanliness === 100 && insideRoom.powerFixed && (
                  <span className="badge badge-ok"><Check size={11} /> Spotless & Wired!</span>
                )}
              </>
            )}
          </div>
        )}

        {/* QA-006: Paint requires being inside a room */}
        {activeTool === 3 && (
          <div className="sub-toolbar">
            {!insideRoom ? (
              <span className="badge badge-brass">Step inside Room 01–06 to Paint walls & floors (or use Tablet [Tab])</span>
            ) : (
              <>
                <span className="badge badge-brass">Room 0{insideRoom.id} Paint</span>
                {(Object.keys(WALL_STYLES) as WallStyleId[])
                  .filter((k) => k !== 'ruined')
                  .map((w) => (
                    <button
                      key={w}
                      className={`btn btn-sm ${selectedWallStyle === w ? 'btn-primary' : ''}`}
                      onClick={() => {
                        setSelectedWallStyle(w);
                        applyRoomSurface(insideRoom.id, 'wall', w);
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
                        applyRoomSurface(insideRoom.id, 'floor', f);
                      }}
                    >
                      Floor: {FLOOR_STYLES[f].name} (${FLOOR_STYLES[f].cost})
                    </button>
                  ))}
              </>
            )}
          </div>
        )}

        {/* QA-004 & QA-006: ALL 10 Furniture Items shown + requires being inside a room */}
        {activeTool === 4 && (
          <div className="sub-toolbar sub-toolbar--furnish">
            {!insideRoom ? (
              <span className="badge badge-brass">Step inside Room 01–06 to Furnish (or use Tablet [Tab])</span>
            ) : (
              <>
                <span className="badge badge-brass">Room 0{insideRoom.id} Furnish</span>
                {(Object.keys(FURNITURE_CATALOG) as FurnitureId[]).map((fid) => (
                  <button
                    key={fid}
                    className={`btn btn-sm ${selectedFurnitureId === fid ? 'btn-primary' : ''}`}
                    onClick={() => setSelectedFurnitureId(fid)}
                    title={`${FURNITURE_CATALOG[fid].name} — $${FURNITURE_CATALOG[fid].cost}`}
                  >
                    {FURNITURE_CATALOG[fid].name.split(' ')[0]} ({inventory[fid] ?? 0})
                  </button>
                ))}
                <button className="btn btn-sm" onClick={rotateFurniture}>
                  <RotateCw size={12} /> [R]
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => placeFurniture(insideRoom.id, selectedFurnitureId)}
                >
                  Place Here
                </button>
              </>
            )}
          </div>
        )}

        {/* QA-012: Functional Tool 5 (Inspect) Room & Mystery Inspector */}
        {activeTool === 5 && (
          <div className="sub-toolbar">
            {insideRoom ? (
              <>
                <span className="badge badge-brass">Inspector · Room 0{insideRoom.id}</span>
                <span className="badge">{insideRoom.archetype}</span>
                <span className="badge">Clean: {insideRoom.cleanliness}%</span>
                <span className="badge">Power: {insideRoom.powerFixed ? 'ON' : 'TRIPPED'}</span>
                <span className="badge">Wall: {WALL_STYLES[insideRoom.wallStyle].name}</span>
                <span className="badge">Floor: {FLOOR_STYLES[insideRoom.floorStyle].name}</span>
                <span className="badge">{insideRoom.roomStars.toFixed(1)}★ · ${insideRoom.nightlyRate}/nt</span>
                {insideRoom.id === 4 && (
                  <span className="badge badge-ok">
                    {insideRoom.clueInspected ? 'Floorboard Note Found ✓' : '⚠ Loose Floorboard Detected'}
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="badge badge-brass">Route 66 Inspector</span>
                <span className="badge">Clues: {clueDisplay}</span>
                <span className="badge">Room 04 Note: {hasR4Clue ? 'Found ✓' : 'Missing'}</span>
                <span className="badge">Flashlight: {flashlightOn ? 'ON [F]' : 'OFF [F]'}</span>
                <span className="badge">Tip: Walk inside Rooms 01–06 to inspect details</span>
              </>
            )}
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
          <button
            className={`tool-btn ${flashlightOn ? 'active' : ''}`}
            onClick={toggleFlashlight}
            title="Toggle Flashlight [F]"
          >
            <Flashlight size={14} />
            <span>Light [F]</span>
          </button>
          <button
            className={`tool-btn ${minimapOpen ? 'active' : ''}`}
            onClick={toggleMinimap}
            title="Toggle Radar Map [M]"
          >
            <MapIcon size={14} />
            <span>Map [M]</span>
          </button>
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
