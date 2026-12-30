import { create } from 'zustand';
import {
  createInitialRooms,
  DIALOGUES,
  DialogueDef,
  DYNAMIC_EVENTS,
  evaluateRoom,
  EventId,
  EXPANSIONS,
  ExpansionId,
  FLOOR_STYLES,
  FloorStyleId,
  FURNITURE_CATALOG,
  FurnitureId,
  GUESTS,
  RoomState,
  SYNERGY_UPGRADES,
  SynergyId,
  TimePhase,
  ToolId,
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { audioEngine } from '../core/AudioEngine';

export interface NotificationItem {
  id: string;
  text: string;
  tone: 'info' | 'cash' | 'warn' | 'story';
}

export type GuestStatus = 'waiting' | 'checked_in' | 'departed' | 'allied' | 'reported';

export interface GuestRuntime {
  id: string;
  status: GuestStatus;
  roomId: number | null;
  talked: boolean;
}

export interface GameSettings {
  graphics: 'cinema' | 'balanced' | 'performance';
  weather: 'rain' | 'drizzle' | 'clear';
  audioEnabled: boolean;
}

export interface GameState {
  screen: 'title' | 'intro' | 'playing' | 'ending';
  introTime: number;
  cash: number;
  debt: number;
  stars: number;
  reputation: number;
  heat: number;
  dayCount: number;
  timePhase: TimePhase;
  timeOfDay: number; // 0.25 day, 0.55 dusk, 0.88 night
  synergy: number; // 0..100
  activeTool: ToolId;
  selectedWallStyle: WallStyleId;
  selectedFloorStyle: FloorStyleId;
  selectedFurnitureId: FurnitureId;
  furnitureRotation: number;
  inventory: Record<FurnitureId, number>;
  rooms: RoomState[];
  expansions: Record<ExpansionId, boolean>;
  synergyUpgrades: Record<SynergyId, boolean>;
  guests: GuestRuntime[];
  cluesFound: string[];
  activeDialogue: DialogueDef | null;
  dialogueResponse: string | null;
  activeEvent: EventId | null;
  notifications: NotificationItem[];
  objectiveText: string;
  cameraMode: 'thirdperson' | 'firstperson';
  tabletOpen: boolean;
  tabletTab: 'rooms' | 'expansions' | 'synergy' | 'ledger';
  pauseOpen: boolean;
  endingReason: string | null;
  settings: GameSettings;

  // Actions
  startNewGame: (skipIntro?: boolean) => void;
  setIntroTime: (t: number) => void;
  skipIntro: () => void;
  finishIntro: () => void;
  setActiveTool: (tool: ToolId) => void;
  setSelectedWallStyle: (s: WallStyleId) => void;
  setSelectedFloorStyle: (s: FloorStyleId) => void;
  setSelectedFurnitureId: (id: FurnitureId) => void;
  rotateFurniture: () => void;
  cleanRoomTask: (roomId: number, taskId: string) => void;
  fixRoomPower: (roomId: number) => void;
  inspectRoomClue: (roomId: number) => void;
  applyRoomSurface: (roomId: number, type: 'wall' | 'floor', styleId: WallStyleId | FloorStyleId) => void;
  buyFurniture: (furnId: FurnitureId) => boolean;
  placeFurniture: (roomId: number, furnId: FurnitureId, x: number, z: number, rot?: number) => boolean;
  unlockExpansion: (id: ExpansionId) => boolean;
  unlockSynergy: (id: SynergyId) => boolean;
  checkInGuest: (guestId: string, roomId: number) => boolean;
  openDialogue: (dialogueId: string) => void;
  chooseDialogueOption: (optionIdx: number) => void;
  closeDialogue: () => void;
  triggerEvent: (eventId: EventId) => void;
  resolveActiveEvent: () => void;
  advanceTimePhase: () => void;
  toggleTablet: (open?: boolean, tab?: 'rooms' | 'expansions' | 'synergy' | 'ledger') => void;
  togglePause: (open?: boolean) => void;
  toggleCameraMode: () => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  continueSandbox: () => void;
  pushNote: (text: string, tone?: NotificationItem['tone']) => void;
  recalcStars: () => void;
}

function makeInitialInventory(): Record<FurnitureId, number> {
  return {
    budget_bed: 1,
    bunk_bed: 0,
    luxury_bed: 0,
    vintage_lamp: 1,
    crt_tv: 0,
    woven_rug: 1,
    minibar: 0,
    privacy_curtains: 0,
    neon_wall_art: 0,
    armchair: 0,
  };
}

function makeInitialGuests(): GuestRuntime[] {
  return GUESTS.map((g) => ({
    id: g.id,
    status: 'waiting',
    roomId: null,
    talked: false,
  }));
}

function computeMotelStars(rooms: RoomState[], expansions: Record<ExpansionId, boolean>, synergy: number): number {
  const avgRoom = rooms.reduce((sum, r) => sum + r.roomStars, 0) / rooms.length;
  let expBonus = 0;
  for (const exp of EXPANSIONS) {
    if (expansions[exp.id]) expBonus += exp.starBonus;
  }
  const synBonus = (synergy / 100) * 0.75;
  return Math.min(5, Math.max(1.0, Number((0.6 + avgRoom * 0.75 + expBonus + synBonus).toFixed(1))));
}

function buildFreshCore() {
  const rooms = createInitialRooms();
  const expansions: Record<ExpansionId, boolean> = {
    bbq_lounge: false,
    laundry_room: false,
    pool_hottub: false,
    locked_basement: false,
  };
  const synergyUpgrades: Record<SynergyId, boolean> = {
    highway_billboard: false,
    diner_vouchers: false,
    fuel_discount: false,
    diner_coffee_bar: false,
  };
  return {
    cash: 650,
    debt: 4200,
    stars: computeMotelStars(rooms, expansions, 18),
    reputation: 35,
    heat: 10,
    dayCount: 1,
    timePhase: 'DUSK' as TimePhase,
    timeOfDay: 0.56,
    synergy: 18,
    activeTool: 1 as ToolId,
    selectedWallStyle: 'retro' as WallStyleId,
    selectedFloorStyle: 'wood' as FloorStyleId,
    selectedFurnitureId: 'budget_bed' as FurnitureId,
    furnitureRotation: 0,
    inventory: makeInitialInventory(),
    rooms,
    expansions,
    synergyUpgrades,
    guests: makeInitialGuests(),
    cluesFound: [] as string[],
    activeDialogue: null as DialogueDef | null,
    dialogueResponse: null as string | null,
    activeEvent: null as EventId | null,
    notifications: [] as NotificationItem[],
    objectiveText: 'Enter Room 01 and clean all debris [Tool 2 / E]',
    cameraMode: 'thirdperson' as const,
    tabletOpen: false,
    tabletTab: 'rooms' as const,
    pauseOpen: false,
    endingReason: null as string | null,
  };
}

let noteCounter = 0;

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'title',
  introTime: 0,
  settings: {
    graphics: 'balanced',
    weather: 'rain',
    audioEnabled: true,
  },
  ...buildFreshCore(),

  pushNote: (text, tone = 'info') => {
    const id = `n_${++noteCounter}`;
    set((s) => ({
      notifications: [...s.notifications.slice(-3), { id, text, tone }],
    }));
    setTimeout(() => {
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== id),
      }));
    }, 4200);
  },

  recalcStars: () => {
    const s = get();
    set({ stars: computeMotelStars(s.rooms, s.expansions, s.synergy) });
  },

  startNewGame: (skipIntro = false) => {
    audioEngine.unlock();
    audioEngine.playClick();
    set({
      ...buildFreshCore(),
      screen: skipIntro ? 'playing' : 'intro',
      introTime: 0,
    });
    if (skipIntro) {
      get().pushNote('Welcome to Sunset Motel. Talk to Big Earl or renovate Room 01.', 'story');
    }
  },

  setIntroTime: (t) => set({ introTime: t }),

  skipIntro: () => {
    audioEngine.unlock();
    audioEngine.playClick();
    set({ screen: 'playing', introTime: 30 });
    get().pushNote('Entered Sunset Motel Courtyard. [WASD] Move · [Tab] Tablet · [E] Interact', 'story');
  },

  finishIntro: () => {
    set({ screen: 'playing', introTime: 30 });
    get().pushNote('Your uncle’s note: "Don’t trust everyone who asks for Room 4."', 'story');
  },

  setActiveTool: (tool) => {
    audioEngine.playClick();
    set({ activeTool: tool });
  },

  setSelectedWallStyle: (style) => set({ selectedWallStyle: style }),
  setSelectedFloorStyle: (style) => set({ selectedFloorStyle: style }),
  setSelectedFurnitureId: (id) => set({ selectedFurnitureId: id }),
  rotateFurniture: () => {
    audioEngine.playClick();
    set((s) => ({ furnitureRotation: (s.furnitureRotation + Math.PI * 0.5) % (Math.PI * 2) }));
  },

  cleanRoomTask: (roomId, taskId) => {
    const s = get();
    const room = s.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const task = room.tasks.find((t) => t.id === taskId);
    if (!task || task.done) return;

    audioEngine.playClean();
    const nextRooms = s.rooms.map((r) => {
      if (r.id !== roomId) return r;
      const tasks = r.tasks.map((t) => (t.id === taskId ? { ...t, done: true } : t));
      const updated = { ...r, tasks };
      return { ...updated, ...evaluateRoom(updated) };
    });
    const rAfter = nextRooms.find((r) => r.id === roomId)!;
    const cleanedReward = 20;
    const obj =
      rAfter.cleanliness === 100 && rAfter.furniture.length === 0
        ? `Paint Room 0${roomId} [Tool 3] & place a bed [Tool 4]`
        : s.objectiveText;
    set({
      rooms: nextRooms,
      cash: s.cash + cleanedReward,
      stars: computeMotelStars(nextRooms, s.expansions, s.synergy),
      objectiveText: obj,
    });
    get().pushNote(`Cleaned ${task.label} (+$${cleanedReward})`, 'cash');
  },

  fixRoomPower: (roomId) => {
    const s = get();
    const nextRooms = s.rooms.map((r) => {
      if (r.id !== roomId || r.powerFixed) return r;
      const updated = { ...r, powerFixed: true };
      return { ...updated, ...evaluateRoom(updated) };
    });
    audioEngine.playClean();
    set({
      rooms: nextRooms,
      stars: computeMotelStars(nextRooms, s.expansions, s.synergy),
    });
    get().pushNote(`Room 0${roomId} wiring restored!`, 'info');
  },

  inspectRoomClue: (roomId) => {
    const s = get();
    if (roomId === 4 && !s.cluesFound.includes('room4_floorboard')) {
      const nextRooms = s.rooms.map((r) => (r.id === 4 ? { ...r, clueInspected: true } : r));
      const nextClues = [...s.cluesFound, 'room4_floorboard'];
      audioEngine.playCash();
      set({
        rooms: nextRooms,
        cluesFound: nextClues,
        reputation: s.reputation + 10,
        objectiveText:
          nextClues.length >= 2
            ? "You have 2 clues! Unlock Uncle's Basement in Tablet → Expansions"
            : 'Talk to Agent Mercer or Elena Vance to find the 2nd Basement clue',
      });
      get().pushNote("Found Uncle Hal's brass floorboard note in Room 04! (Clue unlocked)", 'story');
    }
  },

  applyRoomSurface: (roomId, type, styleId) => {
    const s = get();
    const room = s.rooms.find((r) => r.id === roomId);
    if (!room) return;
    if (type === 'wall') {
      const def = WALL_STYLES[styleId as WallStyleId];
      if (!def || room.wallStyle === def.id) return;
      if (s.cash < def.cost) {
        get().pushNote(`Need $${def.cost} for ${def.name}`, 'warn');
        return;
      }
      const nextRooms = s.rooms.map((r) => {
        if (r.id !== roomId) return r;
        const updated = { ...r, wallStyle: def.id };
        return { ...updated, ...evaluateRoom(updated) };
      });
      audioEngine.playPlace();
      set({
        cash: s.cash - def.cost,
        rooms: nextRooms,
        stars: computeMotelStars(nextRooms, s.expansions, s.synergy),
      });
      get().pushNote(`Room 0${roomId} walls → ${def.name} (-$${def.cost})`, 'info');
    } else {
      const def = FLOOR_STYLES[styleId as FloorStyleId];
      if (!def || room.floorStyle === def.id) return;
      if (s.cash < def.cost) {
        get().pushNote(`Need $${def.cost} for ${def.name}`, 'warn');
        return;
      }
      const nextRooms = s.rooms.map((r) => {
        if (r.id !== roomId) return r;
        const updated = { ...r, floorStyle: def.id };
        return { ...updated, ...evaluateRoom(updated) };
      });
      audioEngine.playPlace();
      set({
        cash: s.cash - def.cost,
        rooms: nextRooms,
        stars: computeMotelStars(nextRooms, s.expansions, s.synergy),
      });
      get().pushNote(`Room 0${roomId} floor → ${def.name} (-$${def.cost})`, 'info');
    }
  },

  buyFurniture: (furnId) => {
    const s = get();
    const def = FURNITURE_CATALOG[furnId];
    if (s.cash < def.cost) {
      get().pushNote(`Need $${def.cost} to buy ${def.name}`, 'warn');
      return false;
    }
    audioEngine.playCash();
    set({
      cash: s.cash - def.cost,
      selectedFurnitureId: furnId,
      inventory: { ...s.inventory, [furnId]: (s.inventory[furnId] ?? 0) + 1 },
    });
    get().pushNote(`Bought ${def.name}. Switch to Tool [4] to place!`, 'cash');
    return true;
  },

  placeFurniture: (roomId, furnId, x, z, rot) => {
    const s = get();
    const def = FURNITURE_CATALOG[furnId];
    const owned = s.inventory[furnId] ?? 0;
    let cashDelta = 0;
    let nextInv = s.inventory;

    if (owned > 0) {
      nextInv = { ...s.inventory, [furnId]: owned - 1 };
    } else if (s.cash >= def.cost) {
      cashDelta = -def.cost;
    } else {
      get().pushNote(`Need $${def.cost} to place ${def.name}`, 'warn');
      return false;
    }

    const uid = `f_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const nextRooms = s.rooms.map((r) => {
      if (r.id !== roomId) return r;
      const clampedX = Math.max(-1.65, Math.min(1.65, x));
      const clampedZ = Math.max(-2.35, Math.min(1.85, z));
      const furniture = [...r.furniture, { uid, id: furnId, x: clampedX, z: clampedZ, rot: rot ?? s.furnitureRotation }];
      const updated = { ...r, furniture };
      return { ...updated, ...evaluateRoom(updated) };
    });
    const rAfter = nextRooms.find((r) => r.id === roomId)!;
    audioEngine.playPlace();
    set({
      cash: s.cash + cashDelta,
      inventory: nextInv,
      rooms: nextRooms,
      stars: computeMotelStars(nextRooms, s.expansions, s.synergy),
      objectiveText:
        rAfter.cleanliness === 100 && rAfter.roomStars >= 2.0
          ? 'Room ready! Check in Big Earl via Tablet [Tab] or Reception [E]'
          : rAfter.cleanliness < 100
            ? `Finish cleaning Room 0${roomId} (${rAfter.cleanliness}%) [Tool 2 / E]`
            : s.objectiveText,
    });
    get().pushNote(`Placed ${def.name} in Room 0${roomId} (${rAfter.archetype})`, 'info');
    return true;
  },

  unlockExpansion: (id) => {
    const s = get();
    if (s.expansions[id]) return false;
    const def = EXPANSIONS.find((e) => e.id === id)!;
    if (def.requiredClues && s.cluesFound.length < def.requiredClues) {
      get().pushNote(`Need ${def.requiredClues} mystery clues first (${s.cluesFound.length}/${def.requiredClues})`, 'warn');
      return false;
    }
    if (s.cash < def.cost) {
      get().pushNote(`Need $${def.cost} for ${def.name}`, 'warn');
      return false;
    }
    const nextExp = { ...s.expansions, [id]: true };
    audioEngine.playCash();
    set({
      cash: s.cash - def.cost,
      expansions: nextExp,
      stars: computeMotelStars(s.rooms, nextExp, s.synergy),
    });
    if (id === 'locked_basement') {
      const reason =
        s.heat >= 40
          ? 'The Syndicate Route Ending — You uncovered Uncle Hal’s ledgers inside the basement, exposing the Route 66 land grab while running Sunset Motel on the edge of the law.'
          : 'True Dawn Ending — Inside the cellar, Uncle Hal’s deed and witness files cleared the motel’s $4,200 debt. Sunset Motel shines bright across Route 66!';
      set({
        screen: 'ending',
        debt: 0,
        endingReason: reason,
        tabletOpen: false,
      });
    } else {
      get().pushNote(`Built ${def.name}! Courtyard upgraded.`, 'cash');
    }
    return true;
  },

  unlockSynergy: (id) => {
    const s = get();
    if (s.synergyUpgrades[id]) return false;
    const def = SYNERGY_UPGRADES.find((u) => u.id === id)!;
    if (s.cash < def.cost) {
      get().pushNote(`Need $${def.cost} for ${def.name}`, 'warn');
      return false;
    }
    const nextUp = { ...s.synergyUpgrades, [id]: true };
    const nextSyn = Math.min(100, s.synergy + def.synergyBoost);
    audioEngine.playCash();
    set({
      cash: s.cash - def.cost,
      synergyUpgrades: nextUp,
      synergy: nextSyn,
      stars: computeMotelStars(s.rooms, s.expansions, nextSyn),
    });
    get().pushNote(`${def.partner} partnership active: ${def.name}!`, 'cash');
    return true;
  },

  checkInGuest: (guestId, roomId) => {
    const s = get();
    const guestDef = GUESTS.find((g) => g.id === guestId);
    const room = s.rooms.find((r) => r.id === roomId);
    if (!guestDef || !room || room.occupantId) return false;

    const synMult = 1 + (s.synergy / 100) * 0.45;
    const archBonus = room.archetype === guestDef.preferredArchetype ? 1.25 : 1.0;
    const stormMult = s.activeEvent === 'route66_storm' ? 1.35 : 1.0;
    const payout = Math.round(Math.max(guestDef.nightlyRate, room.nightlyRate) * synMult * archBonus * stormMult);

    const nextRooms = s.rooms.map((r) => (r.id === roomId ? { ...r, occupantId: guestId } : r));
    const nextGuests = s.guests.map((g) => (g.id === guestId ? { ...g, status: 'checked_in' as GuestStatus, roomId } : g));

    audioEngine.playCash();
    set({
      cash: s.cash + payout,
      rooms: nextRooms,
      guests: nextGuests,
      reputation: s.reputation + (archBonus > 1 ? 10 : 4),
    });
    get().pushNote(`${guestDef.name} checked into Room 0${roomId} (+$${payout})`, 'cash');
    return true;
  },

  openDialogue: (dialogueId) => {
    const dlg = DIALOGUES[dialogueId];
    if (!dlg) return;
    audioEngine.playClick();
    set({ activeDialogue: dlg, dialogueResponse: null, tabletOpen: false });
  },

  chooseDialogueOption: (optionIdx) => {
    const s = get();
    const dlg = s.activeDialogue;
    if (!dlg) return;
    const opt = dlg.options[optionIdx];
    if (!opt) return;

    audioEngine.playCash();
    const nextCash = Math.max(0, s.cash + (opt.cashDelta ?? 0));
    const nextRep = Math.max(0, Math.min(100, s.reputation + (opt.repDelta ?? 0)));
    const nextSyn = Math.max(0, Math.min(100, s.synergy + (opt.synergyDelta ?? 0)));
    const nextHeat = Math.max(0, Math.min(100, s.heat + (opt.heatDelta ?? 0)));
    const nextClues =
      opt.addClue && !s.cluesFound.includes(opt.addClue) ? [...s.cluesFound, opt.addClue] : s.cluesFound;

    let nextRooms = s.rooms;
    if (opt.fixPowerFree) {
      nextRooms = s.rooms.map((r) => {
        const u = { ...r, powerFixed: true };
        return { ...u, ...evaluateRoom(u) };
      });
    }

    // Match guest for status updates / auto-assign room if open
    const matchedGuest = GUESTS.find((g) => g.dialogueId === dlg.id);
    let nextGuests = s.guests;
    if (matchedGuest) {
      let targetRoomId: number | null = null;
      if (opt.checkInRoomBonus) {
        const preferred =
          matchedGuest.preferredRoomId &&
          nextRooms.find((r) => r.id === matchedGuest.preferredRoomId && !r.occupantId);
        const openRoom = preferred || nextRooms.find((r) => !r.occupantId);
        if (openRoom) {
          targetRoomId = openRoom.id;
          nextRooms = nextRooms.map((r) => (r.id === openRoom.id ? { ...r, occupantId: matchedGuest.id } : r));
        }
      }
      nextGuests = s.guests.map((g) =>
        g.id === matchedGuest.id
          ? {
              ...g,
              talked: true,
              status: opt.followUpGuestStatus ?? g.status,
              roomId: targetRoomId ?? g.roomId,
            }
          : g
      );
    }

    set({
      cash: nextCash,
      reputation: nextRep,
      synergy: nextSyn,
      heat: nextHeat,
      cluesFound: nextClues,
      rooms: nextRooms,
      guests: nextGuests,
      dialogueResponse: opt.responseText,
      stars: computeMotelStars(nextRooms, s.expansions, nextSyn),
      objectiveText:
        nextClues.length >= 2 && !s.expansions.locked_basement
          ? "2 Clues found! Unlock Uncle's Basement in Tablet → Expansions"
          : s.objectiveText,
    });
  },

  closeDialogue: () => {
    audioEngine.playClick();
    set({ activeDialogue: null, dialogueResponse: null });
  },

  triggerEvent: (eventId) => {
    set({ activeEvent: eventId });
    const ev = DYNAMIC_EVENTS[eventId];
    get().pushNote(`EVENT: ${ev.title} — ${ev.locationLabel}`, 'warn');
  },

  resolveActiveEvent: () => {
    const s = get();
    if (!s.activeEvent) return;
    const ev = DYNAMIC_EVENTS[s.activeEvent];
    audioEngine.playCash();
    let nextClues = s.cluesFound;
    if (s.activeEvent === 'room3_briefcase' && !nextClues.includes('briefcase_deed')) {
      nextClues = [...nextClues, 'briefcase_deed'];
    }
    set({
      cash: s.cash + ev.rewardCash,
      reputation: Math.min(100, s.reputation + ev.rewardRep),
      cluesFound: nextClues,
      activeEvent: null,
    });
    get().pushNote(`Resolved: ${ev.title} (+$${ev.rewardCash})`, 'cash');
  },

  advanceTimePhase: () => {
    const s = get();
    const order: TimePhase[] = ['DAY', 'DUSK', 'NIGHT'];
    const idx = order.indexOf(s.timePhase);
    const nextPhase = order[(idx + 1) % order.length];
    const nextDay = nextPhase === 'DAY' ? s.dayCount + 1 : s.dayCount;
    const nextTod = nextPhase === 'DAY' ? 0.25 : nextPhase === 'DUSK' ? 0.56 : 0.88;

    // Collect passive income from occupied rooms + synergy + expansions
    let income = 0;
    const synMult = 1 + (s.synergy / 100) * 0.45;
    let expBonus = 0;
    for (const e of EXPANSIONS) {
      if (s.expansions[e.id]) expBonus += e.rateBonus;
    }
    for (const r of s.rooms) {
      if (r.occupantId) income += Math.round((r.nightlyRate + expBonus) * synMult * 0.55);
    }

    // Trigger dynamic Route 66 event occasionally when advancing into NIGHT
    // (Skip power_outage if Big Earl already repaired the breaker panel!)
    const allPowerFixed = s.rooms.every((r) => r.powerFixed);
    const events: EventId[] = allPowerFixed
      ? ['room3_briefcase', 'trash_critter', 'route66_storm']
      : ['power_outage', 'trash_critter', 'room3_briefcase', 'route66_storm'];
    const nextEvent =
      nextPhase === 'NIGHT' && !s.activeEvent
        ? events[(nextDay - 1) % events.length]
        : s.activeEvent;

    audioEngine.playClick();
    set({
      timePhase: nextPhase,
      timeOfDay: nextTod,
      dayCount: nextDay,
      cash: s.cash + income,
      activeEvent: nextEvent,
    });
    if (income > 0) {
      get().pushNote(`${nextPhase} shift: collected $${income} from rooms & Route 66 synergy`, 'cash');
    } else {
      get().pushNote(`Time shifted to Day ${nextDay} · ${nextPhase}`, 'info');
    }
    if (nextEvent && nextEvent !== s.activeEvent) {
      get().pushNote(`EVENT: ${DYNAMIC_EVENTS[nextEvent].title}`, 'warn');
    }
  },

  toggleTablet: (open, tab) => {
    audioEngine.playClick();
    set((s) => ({
      tabletOpen: open !== undefined ? open : !s.tabletOpen,
      tabletTab: tab ?? s.tabletTab,
      pauseOpen: false,
    }));
  },

  togglePause: (open) => {
    audioEngine.playClick();
    set((s) => ({
      pauseOpen: open !== undefined ? open : !s.pauseOpen,
      tabletOpen: false,
    }));
  },

  toggleCameraMode: () => {
    audioEngine.playClick();
    set((s) => ({
      cameraMode: s.cameraMode === 'thirdperson' ? 'firstperson' : 'thirdperson',
    }));
  },

  updateSettings: (patch) => {
    set((s) => {
      const next = { ...s.settings, ...patch };
      if (patch.audioEnabled !== undefined) audioEngine.setEnabled(patch.audioEnabled);
      if (patch.weather !== undefined) audioEngine.setWeatherLevel(patch.weather);
      return { settings: next };
    });
  },

  continueSandbox: () => {
    audioEngine.playClick();
    set({ screen: 'playing', endingReason: null });
  },
}));
