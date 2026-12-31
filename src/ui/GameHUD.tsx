import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Compass,
  Flashlight,
  Hammer,
  KeyRound,
  LayoutGrid,
  Map as MapIcon,
  Menu,
  Paintbrush,
  RotateCw,
  Star,
  SunMoon,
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
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { inputState, NearbyPrompt, requestPlayerWarp } from '../core/InputState';
import { triggerContextAction } from '../scene/PlayerAndNPCs';
import { getObjectiveWarpTarget, useGameStore } from '../state/gameStore';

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

const CORE_FURNITURE: FurnitureId[] = ['budget_bed', 'bunk_bed', 'luxury_bed', 'vintage_lamp', 'woven_rug'];
const EXTRA_FURNITURE: FurnitureId[] = ['crt_tv', 'minibar', 'privacy_curtains', 'neon_wall_art', 'armchair'];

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
  const expansions = useGameStore((s) => s.expansions);
  const guests = useGameStore((s) => s.guests);
  const notifications = useGameStore((s) => s.notifications);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const flashlightOn = useGameStore((s) => s.flashlightOn);
  const minimapOpen = useGameStore((s) => s.minimapOpen);
  const cluesFound = useGameStore((s) => s.cluesFound);
  const hudMode = useGameStore((s) => s.settings.hudMode);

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
  const [showMoreFurniture, setShowMoreFurniture] = useState(false);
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

  const isDetailed = hudMode === 'detailed';
  const evDef = activeEvent ? DYNAMIC_EVENTS[activeEvent] : null;
  const insideRoomId = radar.curRoomId !== null && radar.curRoomId >= 1 && radar.curRoomId <= 6 ? radar.curRoomId : null;
  const insideRoom = insideRoomId ? rooms[insideRoomId - 1] : null;
  const hasSubToolbar = activeTool === 2 || activeTool === 3 || activeTool === 4 || activeTool === 5;
  const hasR4Clue = cluesFound.includes('room4_floorboard');
  const cluesComplete = hasR4Clue && cluesFound.length >= 2;
  const clueDisplay = `${Math.min(2, cluesFound.length)}/2${cluesComplete ? ' ✓' : ''}`;
  const showStamina = isDetailed || radar.exhausted || radar.stamina < 99;
  const showRadar = minimapOpen || isDetailed;
  const goalAction = getObjectiveWarpTarget({ rooms, expansions, guests, cluesFound });
  const visibleFurniture = showMoreFurniture ? [...CORE_FURNITURE, ...EXTRA_FURNITURE] : CORE_FURNITURE;

  const mapX = (wx: number) => ((wx + 24) / 50) * 164;
  const mapY = (wz: number) => ((wz + 13) / 31) * 102;

  const handleGoalAction = () => {
    if (goalAction.openTab) {
      toggleTablet(true, goalAction.openTab);
    } else {
      requestPlayerWarp(goalAction.x, goalAction.z, goalAction.yaw);
    }
  };

  return (
    <div className="hud-layer">
      {/* Top-Left: Single Sleek Pill in Clean Mode (expands only in Full Details mode) */}
      <div className="hud-top-left">
        <div className="hud-card hud-pill-bar">
          <div className="stat-item-inline">
            <span className="stat-val" style={{ color: '#e6c68a' }}>${cash.toLocaleString()}</span>
          </div>
          <span className="hud-dot" />
          <div className="stat-item-inline">
            <Star size={13} fill="#c8a46b" color="#c8a46b" />
            <span className="stat-val">{stars.toFixed(1)}</span>
          </div>
          {(isDetailed || cluesFound.length > 0) && (
            <>
              <span className="hud-dot" />
              <div className="stat-item-inline" style={{ color: cluesComplete ? '#96d6a6' : '#8ed0df' }}>
                <KeyRound size={12} />
                <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>{clueDisplay}</span>
              </div>
            </>
          )}
          <span className="hud-dot" />
          <span className="mono" style={{ fontSize: 11, color: '#cfd5df' }}>
            D{dayCount} · {timePhase.charAt(0) + timePhase.slice(1).toLowerCase()}
          </span>
          <button className="btn btn-sm hud-shift-btn" onClick={advanceTimePhase} title="Advance Day / Dusk / Night">
            <SunMoon size={12} /> Next
          </button>
        </div>

        {/* Extra Stats ONLY in Full Details mode */}
        {isDetailed && (
          <div className="hud-card" style={{ padding: '7px 12px' }}>
            <div className="stat-row" style={{ gap: 14 }}>
              <div className="stat-item">
                <span className="stat-label">Debt</span>
                <span className="mono" style={{ fontSize: 12, color: debt === 0 ? '#96d6a6' : '#d0d5dd' }}>${debt.toLocaleString()}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Rep</span>
                <span className="mono" style={{ fontSize: 12, color: '#9ac7d6' }}>{reputation}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Synergy</span>
                <span className="mono" style={{ fontSize: 12, color: '#e4c48a' }}>{synergy}%</span>
              </div>
            </div>
          </div>
        )}

        {/* Auto-Hiding Stamina Bar (only appears when sprinting or in Detailed mode) */}
        {showStamina && (
          <div className="hud-card" style={{ padding: '6px 12px', maxWidth: 240 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span className="stat-label">{radar.exhausted ? 'Tired' : 'Stamina'}</span>
              <span className="mono" style={{ fontSize: 10, color: radar.exhausted ? '#e28b52' : '#cfd5df' }}>{radar.stamina}%</span>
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
          </div>
        )}
      </div>

      {/* Top-Right: Single Clear Goal Card with 1-Click Go Button */}
      <div className="hud-top-right">
        <div className="hud-card goal-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="stat-label" style={{ marginBottom: 2 }}>Next Step</div>
              <div style={{ fontSize: 12.5, lineHeight: 1.35, color: '#f2f3f5' }}>{objectiveText}</div>
            </div>
            <button className="btn btn-sm btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={handleGoalAction}>
              {goalAction.label}
            </button>
          </div>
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
                Go
              </button>
              <button className="btn btn-sm btn-primary" onClick={resolveActiveEvent}>
                Fix It
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Radar Minimap (hidden by default in Clean Mode; press [M] or enable Full Details) */}
      {showRadar && (
        <div className="hud-card minimap-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="stat-label">Map</span>
            <span className="mono" style={{ fontSize: 9, color: '#9aa3b2' }}>
              {insideRoomId ? `RM 0${insideRoomId}` : radar.curRoomId === 0 ? 'OFFICE' : 'LOT'}
            </span>
          </div>
          <svg width="152" height="94" viewBox="0 0 164 102" style={{ borderRadius: 4, background: 'rgba(10,12,18,0.85)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <rect x="0" y={mapY(15.5)} width="164" height="12" fill="#23262e" />
            <rect x={mapX(-17.6)} y={mapY(-10.8)} width={mapX(-8.2) - mapX(-17.6)} height={mapY(-4.2) - mapY(-10.8)} fill="#3b4352" stroke="#62b3c4" strokeWidth="0.7" />
            <text x={mapX(-12.9)} y={mapY(-7.2)} fontSize="6" fill="#d0dbe8" textAnchor="middle">OFF</text>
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
            {evDef && (
              <circle cx={mapX(evDef.pos[0])} cy={mapY(evDef.pos[2])} r="4" fill="#ff7847" opacity="0.9">
                <animate attributeName="r" values="3;6;3" dur="1.4s" repeatCount="indefinite" />
              </circle>
            )}
            {radar.npcs.map((n) => (
              <circle key={n.id} cx={mapX(n.x)} cy={mapY(n.z)} r="2.2" fill="#e6c68a" />
            ))}
            <g transform={`translate(${mapX(radar.px)}, ${mapY(radar.pz)}) rotate(${(-radar.yaw * 180) / Math.PI + 180})`}>
              <polygon points="0,-4.5 3,3.5 -3,3.5" fill="#62e0f5" stroke="#0c0e12" strokeWidth="0.6" />
            </g>
          </svg>
        </div>
      )}

      {/* Subtle Center Crosshair */}
      <div className="crosshair" />

      {/* Context Action Prompt */}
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

      {/* Bottom: Minimal 6-Button Action Bar */}
      <div className="hud-bottom">
        {/* Whisper-quiet 1-line hint when cursor isn't locked yet */}
        {!pointerLocked && !hasSubToolbar && !prompt && (
          <div className="whisper-tip">
            Click screen for 360° look · WASD walk · E interact
          </div>
        )}

        {/* Tool 2: Clean Checklist */}
        {activeTool === 2 && (
          <div className="sub-toolbar">
            {!insideRoom ? (
              <span className="badge badge-brass">Walk inside a room to clean it</span>
            ) : (
              <>
                <span className="badge badge-brass">Room 0{insideRoom.id} · {insideRoom.cleanliness}%</span>
                {insideRoom.tasks.filter((t) => !t.done).map((t) => (
                  <button key={t.id} className="btn btn-sm" onClick={() => cleanRoomTask(insideRoom.id, t.id)}>
                    {t.label} (+$20)
                  </button>
                ))}
                {!insideRoom.powerFixed && (
                  <button className="btn btn-sm btn-primary" onClick={() => fixRoomPower(insideRoom.id)}>
                    Fix Lights
                  </button>
                )}
                {insideRoom.cleanliness === 100 && insideRoom.powerFixed && (
                  <span className="badge badge-ok"><Check size={11} /> Spotless!</span>
                )}
              </>
            )}
          </div>
        )}

        {/* Combined Decorate Panel (Paint | Furniture) */}
        {(activeTool === 3 || activeTool === 4) && (
          <div className="sub-toolbar" style={{ flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                className={`btn btn-sm ${activeTool === 3 ? 'btn-primary' : ''}`}
                onClick={() => setActiveTool(3)}
              >
                <Paintbrush size={12} /> Paint
              </button>
              <button
                className={`btn btn-sm ${activeTool === 4 ? 'btn-primary' : ''}`}
                onClick={() => setActiveTool(4)}
              >
                <LayoutGrid size={12} /> Furniture
              </button>
              <span className="badge badge-brass">
                {insideRoom ? `Room 0${insideRoom.id}` : 'Step inside a room'}
              </span>
            </div>

            {insideRoom && activeTool === 3 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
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
                      {WALL_STYLES[w].name.split(' ')[0]} Wall (${WALL_STYLES[w].cost})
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
                      {FLOOR_STYLES[f].name.split(' ')[0]} Floor (${FLOOR_STYLES[f].cost})
                    </button>
                  ))}
              </div>
            )}

            {insideRoom && activeTool === 4 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                {visibleFurniture.map((fid) => {
                  const def = FURNITURE_CATALOG[fid];
                  const short = def.name.split(' ')[0];
                  return (
                    <button
                      key={fid}
                      className={`btn btn-sm ${selectedFurnitureId === fid ? 'btn-primary' : ''}`}
                      onClick={() => setSelectedFurnitureId(fid)}
                      title={`${def.name} — $${def.cost}`}
                    >
                      {short} ({inventory[fid] ?? 0})
                    </button>
                  );
                })}
                <button className="btn btn-sm" onClick={() => setShowMoreFurniture((v) => !v)}>
                  {showMoreFurniture ? 'Less' : 'More (5)'}
                </button>
                <button className="btn btn-sm" onClick={rotateFurniture} title="Rotate [R]">
                  <RotateCw size={12} />
                </button>
                <button className="btn btn-sm btn-primary" onClick={() => placeFurniture(insideRoom.id, selectedFurnitureId)}>
                  Place
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tool 5 Room Inspector (accessible via [5] hotkey or Full Details mode) */}
        {activeTool === 5 && (
          <div className="sub-toolbar">
            {insideRoom ? (
              <>
                <span className="badge badge-brass">Room 0{insideRoom.id}</span>
                <span className="badge">{insideRoom.archetype}</span>
                <span className="badge">Clean {insideRoom.cleanliness}%</span>
                <span className="badge">{insideRoom.powerFixed ? 'Lights ON' : 'Lights OFF'}</span>
                <span className="badge">{insideRoom.roomStars.toFixed(1)}★ · ${insideRoom.nightlyRate}/nt</span>
                {insideRoom.id === 4 && (
                  <span className="badge badge-ok">
                    {insideRoom.clueInspected ? 'Note Found ✓' : 'Loose Floorboard Here'}
                  </span>
                )}
              </>
            ) : (
              <span className="badge badge-brass">Walk inside any room to inspect details</span>
            )}
          </div>
        )}

        <div className="toolbar">
          <button className={`tool-btn ${activeTool === 1 ? 'active' : ''}`} onClick={() => setActiveTool(1)}>
            <Compass size={15} />
            <span>Explore</span>
          </button>
          <button className={`tool-btn ${activeTool === 2 ? 'active' : ''}`} onClick={() => setActiveTool(2)}>
            <Hammer size={15} />
            <span>Clean</span>
          </button>
          <button
            className={`tool-btn ${activeTool === 3 || activeTool === 4 ? 'active' : ''}`}
            onClick={() => setActiveTool(activeTool === 3 || activeTool === 4 ? 1 : 4)}
          >
            <Paintbrush size={15} />
            <span>Decorate</span>
          </button>
          <button className="tool-btn" onClick={() => toggleTablet(true)} title="Motel Manager [Tab]">
            <LayoutGrid size={15} />
            <span>Motel</span>
          </button>
          <div className="toolbar-sep" />
          <button
            className={`tool-btn ${flashlightOn ? 'active' : ''}`}
            onClick={toggleFlashlight}
            title="Flashlight [F]"
          >
            <Flashlight size={15} />
            <span>Light</span>
          </button>
          {isDetailed && (
            <>
              <button className={`tool-btn ${minimapOpen ? 'active' : ''}`} onClick={toggleMinimap} title="Map [M]">
                <MapIcon size={15} />
                <span>Map</span>
              </button>
              <button className="tool-btn" onClick={toggleCameraMode} title="Camera [V]">
                <Camera size={15} />
                <span>{cameraMode === 'thirdperson' ? '3rd' : '1st'}</span>
              </button>
            </>
          )}
          <button className="tool-btn" onClick={() => togglePause(true)} title="Settings [Esc]">
            <Menu size={15} />
            <span>Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
