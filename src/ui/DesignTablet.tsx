import React from 'react';
import { Check, MapPin, Star, X } from 'lucide-react';
import {
  EXPANSIONS,
  FURNITURE_CATALOG,
  FurnitureId,
  GUESTS,
  isRoomReadyForGuest,
  ROOM_DEFS,
  SYNERGY_UPGRADES,
  WallStyleId,
} from '../data/motelData';
import { requestPlayerWarp } from '../core/InputState';
import { useGameStore } from '../state/gameStore';

type TabKey = 'rooms' | 'ledger' | 'expansions' | 'shop';

export const DesignTablet: React.FC = () => {
  const rawTab = useGameStore((s) => s.tabletTab);
  const cash = useGameStore((s) => s.cash);
  const debt = useGameStore((s) => s.debt);
  const stars = useGameStore((s) => s.stars);
  const rooms = useGameStore((s) => s.rooms);
  const inventory = useGameStore((s) => s.inventory);
  const expansions = useGameStore((s) => s.expansions);
  const synergyUpgrades = useGameStore((s) => s.synergyUpgrades);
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

  // Map legacy 'synergy' store tab neatly into combined 'expansions' (Upgrades)
  const [localShop, setLocalShop] = React.useState(false);
  const activeTab: TabKey = localShop ? 'shop' : rawTab === 'synergy' ? 'expansions' : rawTab;

  const setTab = (t: TabKey) => {
    if (t === 'shop') {
      setLocalShop(true);
    } else {
      setLocalShop(false);
      toggleTablet(true, t);
    }
  };

  const warpToRoom = (roomId: number) => {
    const def = ROOM_DEFS[roomId - 1];
    requestPlayerWarp(def.centerX, def.centerZ + 1.8, Math.PI);
    toggleTablet(false);
  };

  const hasR4Clue = cluesFound.includes('room4_floorboard');
  const cluesComplete = hasR4Clue && cluesFound.length >= 2;
  const clueLabel = `${Math.min(2, cluesFound.length)}/2${cluesComplete ? ' ✓' : ''}`;
  const firstReadyOpenRoom = rooms.find((r) => !r.occupantId && isRoomReadyForGuest(r));
  const bedCostLabel = (inventory.budget_bed ?? 0) > 0 ? '+ Add Bed (Free)' : '+ Add Bed ($110)';

  const prefLabel = (arch: string) =>
    arch === 'Budget Road' ? 'Simple & Cozy' : arch === 'Family Suite' ? 'Warm & Roomy' : arch === 'Luxury Resort' ? 'Luxury' : 'Private';

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(780px, 94vw)' }}>
        <div className="modal-header">
          <div>
            <div className="display" style={{ fontSize: 18 }}>Motel Manager</div>
            <div className="mono" style={{ fontSize: 11, color: '#a8b0be', marginTop: 2 }}>
              ${cash.toLocaleString()} Cash · ${debt.toLocaleString()} Debt · ★ {stars.toFixed(1)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {debt > 0 && (
              <button className="btn btn-sm btn-primary" disabled={cash < 100} onClick={() => payDebt(500)}>
                Pay Debt (${Math.min(500, debt)})
              </button>
            )}
            <button className="btn btn-sm" onClick={() => toggleTablet(false)}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className="modal-tabs">
          {([
            ['rooms', 'Rooms'],
            ['ledger', 'Guests'],
            ['expansions', 'Upgrades'],
            ['shop', 'Shop'],
          ] as Array<[TabKey, string]>).map(([k, label]) => (
            <button key={k} className={`btn btn-sm ${activeTab === k ? 'btn-primary' : ''}`} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {activeTab === 'rooms' && (
            <div className="grid-2">
              {rooms.map((r) => {
                const ready = isRoomReadyForGuest(r);
                const hasBed = r.furniture.some((f) => FURNITURE_CATALOG[f.id].category === 'bed');
                const guestName = r.occupantId ? GUESTS.find((g) => g.id === r.occupantId)?.name : null;
                const statusText = guestName
                  ? guestName
                  : ready
                    ? 'Ready ✓'
                    : r.cleanliness < 100
                      ? `Dirty ${r.cleanliness}%`
                      : 'Needs Bed';
                return (
                  <div key={r.id} className="item-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>Room 0{r.id}</strong>
                      <span className={`badge ${ready || guestName ? 'badge-ok' : 'badge-brass'}`}>{statusText}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#b7bfcc' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                        <Star size={11} fill="#c8a46b" color="#c8a46b" /> {r.roomStars.toFixed(1)}
                      </span>
                      <span>${r.nightlyRate}/night</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-sm" onClick={() => warpToRoom(r.id)}>
                        <MapPin size={12} /> Enter Room
                      </button>
                      {!hasBed && (
                        <button className="btn btn-sm btn-primary" onClick={() => placeFurniture(r.id, 'budget_bed')}>
                          {bedCostLabel}
                        </button>
                      )}
                      {hasBed && r.wallStyle === 'ruined' && (
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => applyRoomSurface(r.id, 'wall', 'retro' as WallStyleId)}
                        >
                          Paint ($65)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'ledger' && (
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
                          {rt.roomId ? `Room 0${rt.roomId}` : rt.status === 'waiting' ? 'Waiting' : rt.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#aeb6c4' }}>
                        {def.role} · Likes {prefLabel(def.preferredArchetype)}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <button className="btn btn-sm" onClick={() => openDialogue(def.dialogueId)}>
                          {rt.dialogueCompleted ? 'Greet' : 'Talk'}
                        </button>
                        {rt.status === 'waiting' && rt.roomId === null && (
                          targetRoom ? (
                            <button className="btn btn-sm btn-primary" onClick={() => checkInGuest(def.id, targetRoom.id)}>
                              Check In (Rm 0{targetRoom.id})
                            </button>
                          ) : (
                            <span className="badge badge-brass">Prepare a room first</span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {reviews.length > 0 && (
                <>
                  <div className="stat-label" style={{ marginTop: 4 }}>Latest Guest Reviews</div>
                  <div className="review-list">
                    {reviews.slice(0, 2).map((rev) => (
                      <div key={rev.id} className="item-card" style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: 12 }}>{rev.author}</strong>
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
            </>
          )}

          {activeTab === 'expansions' && (
            <>
              <div className="stat-label">Motel Expansions · Mystery Clues: {clueLabel}</div>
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
                      <button
                        className="btn btn-sm btn-primary"
                        disabled={owned || Boolean(lockedByClues)}
                        onClick={() => unlockExpansion(e.id)}
                      >
                        {owned
                          ? 'Built'
                          : lockedByClues
                            ? !hasR4Clue
                              ? 'Find Room 04 Note'
                              : 'Find 2 Clues'
                            : `Build ($${e.cost})`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="stat-label" style={{ marginTop: 6 }}>Route 66 Partnerships</div>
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
                      <button className="btn btn-sm btn-primary" disabled={owned} onClick={() => unlockSynergy(u.id)}>
                        {owned ? 'Active ✓' : `Unlock ($${u.cost})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'shop' && (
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
          )}
        </div>
      </div>
    </div>
  );
};
