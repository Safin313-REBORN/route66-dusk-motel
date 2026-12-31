import React from 'react';
import { Check, MapPin, Star, X } from 'lucide-react';
import {
  EXPANSIONS,
  FLOOR_STYLES,
  FloorStyleId,
  FURNITURE_CATALOG,
  FurnitureId,
  GUESTS,
  isRoomReadyForGuest,
  ROOM_DEFS,
  SYNERGY_UPGRADES,
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { requestPlayerWarp } from '../core/InputState';
import { useGameStore } from '../state/gameStore';

export const DesignTablet: React.FC = () => {
  const tab = useGameStore((s) => s.tabletTab);
  const cash = useGameStore((s) => s.cash);
  const debt = useGameStore((s) => s.debt);
  const rooms = useGameStore((s) => s.rooms);
  const inventory = useGameStore((s) => s.inventory);
  const expansions = useGameStore((s) => s.expansions);
  const synergyUpgrades = useGameStore((s) => s.synergyUpgrades);
  const synergy = useGameStore((s) => s.synergy);
  const guests = useGameStore((s) => s.guests);
  const reviews = useGameStore((s) => s.reviews);
  const cluesFound = useGameStore((s) => s.cluesFound);

  const toggleTablet = useGameStore((s) => s.toggleTablet);
  const applyRoomSurface = useGameStore((s) => s.applyRoomSurface);
  const buyFurniture = useGameStore((s) => s.buyFurniture);
  const placeFurniture = useGameStore((s) => s.placeFurniture);
  const unlockExpansion = useGameStore((s) => s.unlockExpansion);
  const unlockSynergy = useGameStore((s) => s.unlockSynergy);
  const payDebt = useGameStore((s) => s.payDebt);
  const checkInGuest = useGameStore((s) => s.checkInGuest);
  const openDialogue = useGameStore((s) => s.openDialogue);

  const warpToRoom = (roomId: number) => {
    const def = ROOM_DEFS[roomId - 1];
    requestPlayerWarp(def.centerX, def.centerZ + 1.8, Math.PI);
    toggleTablet(false);
  };

  const hasR4Clue = cluesFound.includes('room4_floorboard');
  const cluesComplete = hasR4Clue && cluesFound.length >= 2;
  const clueLabel = `${Math.min(2, cluesFound.length)}/2${cluesComplete ? ' ✓' : ''}`;
  const firstReadyOpenRoom = rooms.find((r) => !r.occupantId && isRoomReadyForGuest(r));
  const bedButtonLabel = (inventory.budget_bed ?? 0) > 0 ? '+Bed (Owned)' : '+Bed ($110)';

  return (
    <div className="modal-backdrop">
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <div className="display" style={{ fontSize: 18 }}>Sunset Motel Tablet</div>
            <div className="mono" style={{ fontSize: 11, color: '#9aa3b2' }}>
              Balance: ${cash.toLocaleString()} · Debt: ${debt.toLocaleString()} · Synergy: {synergy}% · Clues: {clueLabel}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {debt > 0 && (
              <button
                className="btn btn-sm btn-primary"
                disabled={cash < 100}
                onClick={() => payDebt(500)}
              >
                Pay Debt (${Math.min(500, debt)})
              </button>
            )}
            <button className="btn btn-sm" onClick={() => toggleTablet(false)}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className="modal-tabs">
          {(['rooms', 'expansions', 'synergy', 'ledger'] as const).map((t) => (
            <button
              key={t}
              className={`btn btn-sm ${tab === t ? 'btn-primary' : ''}`}
              onClick={() => toggleTablet(true, t)}
            >
              {t === 'rooms'
                ? 'Rooms & Shop'
                : t === 'expansions'
                  ? 'Courtyard Expansions'
                  : t === 'synergy'
                    ? 'Route 66 Synergy'
                    : 'Guest Ledger & Mystery'}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {tab === 'rooms' && (
            <>
              <div className="grid-2">
                {rooms.map((r) => {
                  const ready = isRoomReadyForGuest(r);
                  return (
                    <div key={r.id} className="item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>Room 0{r.id}</strong>
                        <span className={`badge ${ready ? 'badge-ok' : 'badge-brass'}`}>
                          {r.occupantId ? 'Occupied' : ready ? `Ready · ${r.archetype}` : r.archetype}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#b7bfcc' }}>
                        <span>Clean: {r.cleanliness}%</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                          <Star size={11} fill="#c8a46b" color="#c8a46b" /> {r.roomStars.toFixed(1)}
                        </span>
                        <span>${r.nightlyRate}/night</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button className="btn btn-sm" onClick={() => warpToRoom(r.id)}>
                          <MapPin size={12} /> Enter Room
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => applyRoomSurface(r.id, 'wall', 'retro' as WallStyleId)}
                        >
                          Retro Wall ($65)
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() => applyRoomSurface(r.id, 'floor', 'wood' as FloorStyleId)}
                        >
                          Wood Floor ($60)
                        </button>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => placeFurniture(r.id, 'budget_bed')}
                        >
                          {bedButtonLabel}
                        </button>
                      </div>
                      <div style={{ fontSize: 11, color: '#8f98a8' }}>
                        {r.occupantId
                          ? `Occupied by ${GUESTS.find((g) => g.id === r.occupantId)?.name}`
                          : ready
                            ? 'Vacant & Ready for Guests'
                            : 'Clean to 100% & add a bed to unlock check-in'}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="stat-label" style={{ marginTop: 6 }}>Furniture Catalog (Buy & Store)</div>
              <div className="grid-2">
                {(Object.keys(FURNITURE_CATALOG) as FurnitureId[]).map((fid) => {
                  const f = FURNITURE_CATALOG[fid];
                  return (
                    <div key={fid} className="item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: 13 }}>{f.name}</strong>
                        <span className="badge">Owned: {inventory[fid] ?? 0}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#9aa3b2' }}>{f.description}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="mono" style={{ fontSize: 12, color: '#e4c48a' }}>
                          ${f.cost} · +{f.starBonus}★
                        </span>
                        <button className="btn btn-sm btn-primary" onClick={() => buyFurniture(fid)}>
                          Buy
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="stat-label" style={{ marginTop: 4 }}>
                Wall Styles: {(Object.keys(WALL_STYLES) as WallStyleId[]).filter((w) => w !== 'ruined').map((w) => WALL_STYLES[w].name).join(' · ')}
                {' | '}
                Floors: {(Object.keys(FLOOR_STYLES) as FloorStyleId[]).filter((f) => f !== 'ruined').map((f) => FLOOR_STYLES[f].name).join(' · ')}
              </div>
            </>
          )}

          {tab === 'expansions' && (
            <div className="grid-2">
              {EXPANSIONS.map((e) => {
                const owned = expansions[e.id];
                const isBasement = e.id === 'locked_basement';
                const lockedByClues = isBasement
                  ? !hasR4Clue || cluesFound.length < 2
                  : e.requiredClues && cluesFound.length < e.requiredClues;
                return (
                  <div key={e.id} className="item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{e.name}</strong>
                      {owned && (
                        <span className="badge badge-ok">
                          <Check size={11} /> Built
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#aeb6c4' }}>{e.description}</div>
                    <div className="mono" style={{ fontSize: 11, color: '#e4c48a' }}>
                      ${e.cost} · +{e.starBonus}★ {e.rateBonus > 0 ? `· +$${e.rateBonus}/room` : ''}
                    </div>
                    {isBasement && !owned && (
                      <div style={{ fontSize: 11, color: lockedByClues ? '#e28b52' : '#96d6a6' }}>
                        Clues: {clueLabel} · Room 04 Note: {hasR4Clue ? 'Found ✓' : 'Required'}
                      </div>
                    )}
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={owned || Boolean(lockedByClues)}
                      onClick={() => unlockExpansion(e.id)}
                    >
                      {owned
                        ? 'Completed'
                        : lockedByClues
                          ? !hasR4Clue
                            ? 'Inspect Room 04 Note'
                            : 'Find 2 Clues'
                          : `Build ($${e.cost})`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'synergy' && (
            <div className="grid-2">
              {SYNERGY_UPGRADES.map((u) => {
                const owned = synergyUpgrades[u.id];
                return (
                  <div key={u.id} className="item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{u.name}</strong>
                      <span className="badge badge-brass">{u.partner}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#aeb6c4' }}>{u.description}</div>
                    <div className="mono" style={{ fontSize: 11, color: '#96d6a6' }}>
                      +{u.synergyBoost}% Synergy · +{u.trafficBoost}% Highway Traffic
                    </div>
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={owned}
                      onClick={() => unlockSynergy(u.id)}
                    >
                      {owned ? 'Active Partnership' : `Activate ($${u.cost})`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'ledger' && (
            <>
              <div className="grid-2">
                {GUESTS.map((def, idx) => {
                  const rt = guests[idx];
                  const preferredReady =
                    def.preferredRoomId &&
                    rooms.find(
                      (r) => r.id === def.preferredRoomId && !r.occupantId && isRoomReadyForGuest(r)
                    );
                  const targetRoom = preferredReady || firstReadyOpenRoom || null;
                  return (
                    <div key={def.id} className="item-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{def.name}</strong>
                        <span className={`badge ${rt.status === 'checked_in' ? 'badge-ok' : ''}`}>
                          {rt.status.replace('_', ' ')}
                          {rt.roomId ? ` · Rm 0${rt.roomId}` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: '#c8a46b' }}>{def.role}</div>
                      <div style={{ fontSize: 12, color: '#aeb6c4' }}>{def.introLine}</div>
                      <div className="mono" style={{ fontSize: 11, color: '#9aa3b2' }}>
                        Prefers: {def.preferredArchetype} · Base ${def.nightlyRate}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <button className="btn btn-sm" onClick={() => openDialogue(def.dialogueId)}>
                          {rt.dialogueCompleted ? 'Greet' : 'Talk'}
                        </button>
                        {rt.status === 'waiting' && rt.roomId === null && (
                          targetRoom ? (
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={() => checkInGuest(def.id, targetRoom.id)}
                            >
                              Check In (Rm 0{targetRoom.id})
                            </button>
                          ) : (
                            <span className="badge badge-brass">Clean & Bed a Room First</span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="stat-label" style={{ marginTop: 8 }}>Recent Route 66 Guest Reviews</div>
              <div className="review-list">
                {reviews.map((rev) => (
                  <div key={rev.id} className="item-card" style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 12 }}>{rev.author} · Day {rev.day}</strong>
                      <span className="mono" style={{ fontSize: 11, color: '#e4c48a' }}>
                        {'★'.repeat(Math.max(1, Math.min(5, rev.stars)))}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#cfd5df' }}>{rev.text}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
