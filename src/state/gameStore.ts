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
  getSmartFurnitureSlot,
  GUESTS,
  isRoomReadyForGuest,
  RoomState,
  SYNERGY_UPGRADES,
  SynergyId,
  TimePhase,
  ToolId,
  WALL_STYLES,
  WallStyleId,
} from '../data/motelData';
import { audioEngine } from '../core/AudioEngine';
import { resetPlayerToCourtyard, triggerActionPulse } from '../core/InputState';

const SAVE_KEY = 'r66_dusk_motel_save_v2';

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
  dialogueCompleted: boolean;
  lastChoiceTag?: string;
}

export interface GuestReview {
  id: string;
  author: string;
  stars: number;
  text: string;
  day: number;
}

export interface GameSettings {
  graphics: 'cinema' | 'balanced' | 'performance';
  weather: 'rain' | 'drizzle' | 'clear';
  audioEnabled: boolean;
  hudMode: 'clean' | 'detailed';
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
  timeOfDay: number;
  synergy: number;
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
  reviews: GuestReview[];
  activeDialogue: DialogueDef | null;
  dialogueResponse: string | null;
  activeEvent: EventId | null;
  notifications: NotificationItem[];
  objectiveText: string;
  cameraMode: 'thirdperson' | 'firstperson';
  flashlightOn: boolean;
  minimapOpen: boolean;
  tabletOpen: boolean;
  tabletTab: 'rooms' | 'expansions' | 'synergy' | 'ledger';
  pauseOpen: boolean;
  endingReason: string | null;
  settings: GameSettings;

  // Actions
  startNewGame: (skipIntro?: boolean) => void;
  continueSavedGame: () => boolean;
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
  placeFurniture: (roomId: number, furnId: FurnitureId, x?: number, z?: number, rot?: number) => boolean;
  unlockExpansion: (id: ExpansionId) => boolean;
  unlockSynergy: (id: SynergyId) => boolean;
  payDebt: (amount?: number) => boolean;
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
  toggleFlashlight: () => void;
  toggleMinimap: () => void;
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
    dialogueCompleted: false,
  }));
}

function makeInitialReviews(): GuestReview[] {
  return [
    {
      id: 'rev_init_1',
      author: 'Highway Hank',
      stars: 2,
      text: 'Roof leaks and neon flickers, but the dusk rain view off Route 66 still has soul.',
      day: 1,
    },
  ];
}

function computeMotelStars(
  rooms: RoomState[],
  expansions: Record<ExpansionId, boolean>,
  synergy: number,
  reputation = 35
): number {
  const avgRoom = rooms.reduce((sum, r) => sum + r.roomStars, 0) / rooms.length;
  let expBonus = 0;
  for (const exp of EXPANSIONS) {
    if (expansions[exp.id]) expBonus += exp.starBonus;
  }
  const synBonus = (synergy / 100) * 0.75;
  const repBonus = ((reputation - 35) / 100) * 0.45;
  return Math.min(5, Math.max(1.0, Number((0.6 + avgRoom * 0.75 + expBonus + synBonus + repBonus).toFixed(1))));
}

export function getObjectiveWarpTarget(state: {
  rooms: RoomState[];
  expansions: Record<ExpansionId, boolean>;
  guests: GuestRuntime[];
  cluesFound: string[];
}): { x: number; z: number; yaw: number; label: string; openTab?: 'rooms' | 'expansions' | 'synergy' | 'ledger' } {
  if (state.expansions.locked_basement) {
    return { x: -13.0, z: -0.5, yaw: Math.PI, label: 'Motel Menu', openTab: 'rooms' };
  }
  const r1 = state.rooms[0];
  if (r1 && (r1.cleanliness < 100 || !r1.furniture.some((f) => FURNITURE_CATALOG[f.id].category === 'bed'))) {
    return { x: -5.5, z: -5.7, yaw: Math.PI, label: 'Go to Rm 01' };
  }
  if (!state.guests.some((g) => g.status === 'checked_in' || g.roomId !== null)) {
    return { x: -10.2, z: -2.0, yaw: Math.PI, label: 'Check In', openTab: 'ledger' };
  }
  if (!state.cluesFound.includes('room4_floorboard')) {
    return { x: 9.5, z: -5.7, yaw: Math.PI, label: 'Go to Rm 04' };
  }
  if (state.cluesFound.length < 2) {
    return { x: -10.2, z: -2.0, yaw: Math.PI, label: 'Guests', openTab: 'ledger' };
  }
  return { x: -16.2, z: -10.0, yaw: Math.PI, label: 'Unlock', openTab: 'expansions' };
}

export function computeObjectiveText(state: {
  rooms: RoomState[];
  expansions: Record<ExpansionId, boolean>;
  guests: GuestRuntime[];
  cluesFound: string[];
  debt: number;
  stars: number;
}): string {
  if (state.expansions.locked_basement) {
    if (state.debt > 0) {
      return `Pay off $${state.debt.toLocaleString()} debt or reach 5.0★`;
    }
    return `Restore all 6 rooms to 5.0★ (${state.stars.toFixed(1)}★)`;
  }

  const r1 = state.rooms[0];
  if (r1 && r1.cleanliness < 100) {
    return `Clean Room 01 (${r1.cleanliness}%)`;
  }
  if (r1 && !r1.furniture.some((f) => FURNITURE_CATALOG[f.id].category === 'bed')) {
    return 'Place a bed in Room 01';
  }
  if (!state.guests.some((g) => g.status === 'checked_in' || g.roomId !== null)) {
    return 'Check in a waiting guest';
  }
  if (!state.cluesFound.includes('room4_floorboard')) {
    return "Check Room 04 floorboards for Uncle's note";
  }
  if (state.cluesFound.length < 2) {
    return `Ask guests for 1 more clue (${Math.min(2, state.cluesFound.length)}/2)`;
  }
  return "Unlock Uncle's Basement ($600)";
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
  const guests = makeInitialGuests();
  const cluesFound: string[] = [];
  const stars = computeMotelStars(rooms, expansions, 18, 35);
  return {
    cash: 650,
    debt: 4200,
    stars,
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
    guests,
    cluesFound,
    reviews: makeInitialReviews(),
    activeDialogue: null as DialogueDef | null,
    dialogueResponse: null as string | null,
    activeEvent: null as EventId | null,
    notifications: [] as NotificationItem[],
    objectiveText: computeObjectiveText({ rooms, expansions, guests, cluesFound, debt: 4200, stars }),
    cameraMode: 'thirdperson' as const,
    flashlightOn: false,
    minimapOpen: false,
    tabletOpen: false,
    tabletTab: 'rooms' as const,
    pauseOpen: false,
    endingReason: null as string | null,
  };
}

function saveGameSnapshot(s: GameState) {
  try {
    const payload = {
      cash: s.cash,
      debt: s.debt,
      stars: s.stars,
      reputation: s.reputation,
      heat: s.heat,
      dayCount: s.dayCount,
      timePhase: s.timePhase,
      timeOfDay: s.timeOfDay,
      synergy: s.synergy,
      inventory: s.inventory,
      rooms: s.rooms,
      expansions: s.expansions,
      synergyUpgrades: s.synergyUpgrades,
      guests: s.guests,
      cluesFound: s.cluesFound,
      reviews: s.reviews,
      activeEvent: s.activeEvent,
      settings: s.settings,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota / storage privacy errors
  }
}

export function hasSavedGame(): boolean {
  try {
    return Boolean(window.localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

function addUniqueClue(list: string[], clue: string): string[] {
  return list.includes(clue) ? list : [...list, clue];
}

let noteCounter = 0;

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'title',
  introTime: 0,
  settings: {
    graphics: 'balanced',
    weather: 'rain',
    audioEnabled: true,
    hudMode: 'clean',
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
    set({ stars: computeMotelStars(s.rooms, s.expansions, s.synergy, s.reputation) });
  },

  startNewGame: (skipIntro = false) => {
    audioEngine.unlock();
    audioEngine.playClick();
    resetPlayerToCourtyard();
    set({
      ...buildFreshCore(),
      screen: skipIntro ? 'playing' : 'intro',
      introTime: 0,
    });
    if (skipIntro) {
      get().pushNote('Welcome to Sunset Motel. Clean Room 01 or greet Big Earl in the courtyard.', 'story');
    }
  },

  continueSavedGame: () => {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      audioEngine.unlock();
      audioEngine.playClick();
      resetPlayerToCourtyard();
      const rooms: RoomState[] = data.rooms ?? createInitialRooms();
      const expansions = data.expansions ?? buildFreshCore().expansions;
      const guests: GuestRuntime[] = data.guests ?? makeInitialGuests();
      const cluesFound: string[] = Array.isArray(data.cluesFound) ? data.cluesFound : [];
      const debt = typeof data.debt === 'number' ? data.debt : 4200;
      const reputation = typeof data.reputation === 'number' ? data.reputation : 35;
      const synergy = typeof data.synergy === 'number' ? data.synergy : 18;
      const stars = computeMotelStars(rooms, expansions, synergy, reputation);
      set({
        ...buildFreshCore(),
        cash: typeof data.cash === 'number' ? data.cash : 650,
        debt,
        stars,
        reputation,
        heat: typeof data.heat === 'number' ? data.heat : 10,
        dayCount: typeof data.dayCount === 'number' ? data.dayCount : 1,
        timePhase: data.timePhase ?? 'DUSK',
        timeOfDay: typeof data.timeOfDay === 'number' ? data.timeOfDay : 0.56,
        synergy,
        inventory: data.inventory ?? makeInitialInventory(),
        rooms,
        expansions,
        synergyUpgrades: data.synergyUpgrades ?? buildFreshCore().synergyUpgrades,
        guests,
        cluesFound,
        reviews: Array.isArray(data.reviews) ? data.reviews : makeInitialReviews(),
        activeEvent: data.activeEvent ?? null,
        settings: {
          graphics: data.settings?.graphics ?? 'balanced',
          weather: data.settings?.weather ?? 'rain',
          audioEnabled: data.settings?.audioEnabled ?? true,
          hudMode: data.settings?.hudMode ?? 'clean',
        },
        objectiveText: computeObjectiveText({ rooms, expansions, guests, cluesFound, debt, stars }),
        screen: 'playing',
      });
      get().pushNote(`Loaded Day ${data.dayCount ?? 1} save. Welcome back to Sunset Motel!`, 'story');
      return true;
    } catch {
      return false;
    }
  },

  setIntroTime: (t) => set({ introTime: t }),

  skipIntro: () => {
    audioEngine.unlock();
    audioEngine.playClick();
    resetPlayerToCourtyard();
    set({ screen: 'playing', introTime: 30, pauseOpen: false });
    get().pushNote('Entered Sunset Motel Courtyard. [WASD] Move · [F] Light · [M] Map · [Tab] Tablet', 'story');
  },

  finishIntro: () => {
    resetPlayerToCourtyard();
    set({ screen: 'playing', introTime: 30, pauseOpen: false });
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
    triggerActionPulse('clean', 0.55);
    const nextRooms = s.rooms.map((r) => {
      if (r.id !== roomId) return r;
      const tasks = r.tasks.map((t) => (t.id === taskId ? { ...t, done: true } : t));
      const updated = { ...r, tasks };
      return { ...updated, ...evaluateRoom(updated) };
    });
    const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, s.reputation);
    const nextObj = computeObjectiveText({
      rooms: nextRooms,
      expansions: s.expansions,
      guests: s.guests,
      cluesFound: s.cluesFound,
      debt: s.debt,
      stars: nextStars,
    });
    set({
      rooms: nextRooms,
      cash: s.cash + 20,
      stars: nextStars,
      objectiveText: nextObj,
    });
    saveGameSnapshot(get());
    get().pushNote(`Cleaned ${task.label} (+$20)`, 'cash');
  },

  fixRoomPower: (roomId) => {
    const s = get();
    const nextRooms = s.rooms.map((r) => {
      if (r.id !== roomId || r.powerFixed) return r;
      const updated = { ...r, powerFixed: true };
      return { ...updated, ...evaluateRoom(updated) };
    });
    audioEngine.playClean();
    triggerActionPulse('clean', 0.6);
    const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, s.reputation);
    set({
      rooms: nextRooms,
      stars: nextStars,
      objectiveText: computeObjectiveText({
        rooms: nextRooms,
        expansions: s.expansions,
        guests: s.guests,
        cluesFound: s.cluesFound,
        debt: s.debt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    get().pushNote(`Room 0${roomId} wiring restored!`, 'info');
  },

  inspectRoomClue: (roomId) => {
    const s = get();
    if (roomId === 4 && !s.cluesFound.includes('room4_floorboard')) {
      const nextRooms = s.rooms.map((r) => (r.id === 4 ? { ...r, clueInspected: true } : r));
      const nextClues = addUniqueClue(s.cluesFound, 'room4_floorboard');
      const nextRep = Math.min(100, s.reputation + 10);
      const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, nextRep);
      audioEngine.playCash();
      triggerActionPulse('clean', 0.65);
      set({
        rooms: nextRooms,
        cluesFound: nextClues,
        reputation: nextRep,
        stars: nextStars,
        objectiveText: computeObjectiveText({
          rooms: nextRooms,
          expansions: s.expansions,
          guests: s.guests,
          cluesFound: nextClues,
          debt: s.debt,
          stars: nextStars,
        }),
      });
      saveGameSnapshot(get());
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
      triggerActionPulse('place', 0.5);
      const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, s.reputation);
      set({
        cash: s.cash - def.cost,
        rooms: nextRooms,
        stars: nextStars,
        objectiveText: computeObjectiveText({
          rooms: nextRooms,
          expansions: s.expansions,
          guests: s.guests,
          cluesFound: s.cluesFound,
          debt: s.debt,
          stars: nextStars,
        }),
      });
      saveGameSnapshot(get());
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
      triggerActionPulse('place', 0.5);
      const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, s.reputation);
      set({
        cash: s.cash - def.cost,
        rooms: nextRooms,
        stars: nextStars,
        objectiveText: computeObjectiveText({
          rooms: nextRooms,
          expansions: s.expansions,
          guests: s.guests,
          cluesFound: s.cluesFound,
          debt: s.debt,
          stars: nextStars,
        }),
      });
      saveGameSnapshot(get());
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
    saveGameSnapshot(get());
    get().pushNote(`Bought ${def.name}. Switch to Tool [4] inside a room to place!`, 'cash');
    return true;
  },

  placeFurniture: (roomId, furnId, _x, _z, rot) => {
    const s = get();
    const room = s.rooms.find((r) => r.id === roomId);
    if (!room) return false;
    const def = FURNITURE_CATALOG[furnId];

    // QA-005: Always assign a clean, non-overlapping smart slot (max 1 bed & 1 rug per room)
    const slot = getSmartFurnitureSlot(furnId, room.furniture);
    if (!slot) {
      get().pushNote(`No free slot for another ${def.name} in Room 0${roomId}.`, 'warn');
      return false;
    }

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
      const furniture = [
        ...r.furniture,
        { uid, id: furnId, x: slot.x, z: slot.z, rot: rot !== undefined ? rot : slot.rot },
      ];
      const updated = { ...r, furniture };
      return { ...updated, ...evaluateRoom(updated) };
    });
    const rAfter = nextRooms.find((r) => r.id === roomId)!;
    audioEngine.playPlace();
    triggerActionPulse('place', 0.5);
    const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, s.reputation);
    set({
      cash: s.cash + cashDelta,
      inventory: nextInv,
      rooms: nextRooms,
      stars: nextStars,
      objectiveText: computeObjectiveText({
        rooms: nextRooms,
        expansions: s.expansions,
        guests: s.guests,
        cluesFound: s.cluesFound,
        debt: s.debt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    get().pushNote(`Placed ${def.name} in Room 0${roomId} (${rAfter.archetype})`, 'info');
    return true;
  },

  unlockExpansion: (id) => {
    const s = get();
    if (s.expansions[id]) return false;
    const def = EXPANSIONS.find((e) => e.id === id)!;
    if (id === 'locked_basement') {
      const hasR4 = s.cluesFound.includes('room4_floorboard');
      if (!hasR4 || s.cluesFound.length < 2) {
        get().pushNote(
          !hasR4
            ? "Inspect Room 04's loose floorboard first!"
            : `Need 2 mystery clues first (${s.cluesFound.length}/2)`,
          'warn'
        );
        return false;
      }
    } else if (def.requiredClues && s.cluesFound.length < def.requiredClues) {
      get().pushNote(`Need ${def.requiredClues} mystery clues first (${s.cluesFound.length}/${def.requiredClues})`, 'warn');
      return false;
    }
    if (s.cash < def.cost) {
      get().pushNote(`Need $${def.cost} for ${def.name}`, 'warn');
      return false;
    }
    const nextExp = { ...s.expansions, [id]: true };
    const nextStars = computeMotelStars(s.rooms, nextExp, s.synergy, s.reputation);
    const nextReviews: GuestReview[] = [
      {
        id: `rev_exp_${Date.now()}`,
        author: 'Route 66 Chronicle',
        stars: Math.min(5, Math.round(nextStars)),
        text: `Sunset Motel just added ${def.name}! Word is spreading down Mile Marker 42.`,
        day: s.dayCount,
      },
      ...s.reviews.slice(0, 5),
    ];
    audioEngine.playCash();
    if (id === 'locked_basement') {
      const reason =
        s.heat >= 40
          ? 'The Syndicate Route Ending — You uncovered Uncle Hal’s ledgers inside the basement, exposing the Route 66 land grab while running Sunset Motel on the edge of the law.'
          : 'True Dawn Ending — Inside the cellar, Uncle Hal’s deed and witness files cleared the motel’s $4,200 debt. Sunset Motel shines bright across Route 66!';
      set({
        cash: s.cash - def.cost,
        expansions: nextExp,
        stars: nextStars,
        reviews: nextReviews,
        screen: 'ending',
        debt: 0,
        endingReason: reason,
        tabletOpen: false,
        objectiveText: computeObjectiveText({
          rooms: s.rooms,
          expansions: nextExp,
          guests: s.guests,
          cluesFound: s.cluesFound,
          debt: 0,
          stars: nextStars,
        }),
      });
    } else {
      set({
        cash: s.cash - def.cost,
        expansions: nextExp,
        stars: nextStars,
        reviews: nextReviews,
        objectiveText: computeObjectiveText({
          rooms: s.rooms,
          expansions: nextExp,
          guests: s.guests,
          cluesFound: s.cluesFound,
          debt: s.debt,
          stars: nextStars,
        }),
      });
      get().pushNote(`Built ${def.name}! Courtyard upgraded.`, 'cash');
    }
    saveGameSnapshot(get());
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
    const nextStars = computeMotelStars(s.rooms, s.expansions, nextSyn, s.reputation);
    const nextReviews: GuestReview[] = [
      {
        id: `rev_syn_${Date.now()}`,
        author: def.partner,
        stars: 5,
        text: `Thrilled to partner with Sunset Motel on ${def.name}!`,
        day: s.dayCount,
      },
      ...s.reviews.slice(0, 5),
    ];
    audioEngine.playCash();
    set({
      cash: s.cash - def.cost,
      synergyUpgrades: nextUp,
      synergy: nextSyn,
      stars: nextStars,
      reviews: nextReviews,
    });
    saveGameSnapshot(get());
    get().pushNote(`${def.partner} partnership active: ${def.name}!`, 'cash');
    return true;
  },

  payDebt: (amount = 500) => {
    const s = get();
    if (s.debt <= 0) {
      get().pushNote('Debt is already paid off!', 'info');
      return false;
    }
    const maxPay = Math.min(amount, s.debt, s.cash);
    if (maxPay < 100 && s.debt >= 100) {
      get().pushNote('Need at least $100 cash to pay down Uncle Hal’s debt.', 'warn');
      return false;
    }
    const paid = Math.min(amount, s.debt, s.cash);
    const nextDebt = s.debt - paid;
    const nextRep = Math.min(100, s.reputation + 8);
    const nextStars = computeMotelStars(s.rooms, s.expansions, s.synergy, nextRep);
    audioEngine.playCash();
    set({
      cash: s.cash - paid,
      debt: nextDebt,
      reputation: nextRep,
      stars: nextStars,
      objectiveText: computeObjectiveText({
        rooms: s.rooms,
        expansions: s.expansions,
        guests: s.guests,
        cluesFound: s.cluesFound,
        debt: nextDebt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    get().pushNote(
      nextDebt === 0
        ? `Paid final $${paid}! Uncle Hal's debt is CLEARED! (+8 Rep)`
        : `Paid $${paid} toward debt ($${nextDebt.toLocaleString()} remaining · +8 Rep)`,
      'cash'
    );
    return true;
  },

  checkInGuest: (guestId, roomId) => {
    const s = get();
    const guestDef = GUESTS.find((g) => g.id === guestId);
    const guestRt = s.guests.find((g) => g.id === guestId);
    const room = s.rooms.find((r) => r.id === roomId);
    if (!guestDef || !guestRt || !room) return false;

    // QA-002: Prevent duplicate room assignment
    if (guestRt.status === 'checked_in' || guestRt.roomId !== null) {
      get().pushNote(`${guestDef.name} is already checked into Room 0${guestRt.roomId}.`, 'warn');
      return false;
    }
    if (room.occupantId) {
      get().pushNote(`Room 0${roomId} is already occupied.`, 'warn');
      return false;
    }
    // QA-002: Block checking guests into ruined / uncleaned rooms
    if (!isRoomReadyForGuest(room)) {
      get().pushNote(`Clean Room 0${roomId} to 100% and place a bed first!`, 'warn');
      return false;
    }

    const synMult = 1 + (s.synergy / 100) * 0.45;
    const archBonus = room.archetype === guestDef.preferredArchetype ? 1.25 : 1.0;
    const stormMult = s.activeEvent === 'route66_storm' ? 1.35 : 1.0;
    const payout = Math.round(Math.max(guestDef.nightlyRate, room.nightlyRate) * synMult * archBonus * stormMult);

    const nextRooms = s.rooms.map((r) => (r.id === roomId ? { ...r, occupantId: guestId } : r));
    const nextGuests = s.guests.map((g) =>
      g.id === guestId ? { ...g, status: 'checked_in' as GuestStatus, roomId } : g
    );
    const nextRep = Math.min(100, s.reputation + (archBonus > 1 ? 10 : 4));
    const nextStars = computeMotelStars(nextRooms, s.expansions, s.synergy, nextRep);
    const nextReviews: GuestReview[] = [
      {
        id: `rev_ci_${Date.now()}`,
        author: guestDef.name,
        stars: archBonus > 1 ? 5 : Math.max(3, Math.round(room.roomStars)),
        text:
          archBonus > 1
            ? `Spotless ${room.archetype} vibe in Room 0${roomId}—exactly what I wanted off Route 66!`
            : `Clean room and warm lights in Room 0${roomId}. Would pull in off the highway again.`,
        day: s.dayCount,
      },
      ...s.reviews.slice(0, 5),
    ];

    audioEngine.playCash();
    set({
      cash: s.cash + payout,
      rooms: nextRooms,
      guests: nextGuests,
      reputation: nextRep,
      stars: nextStars,
      reviews: nextReviews,
      objectiveText: computeObjectiveText({
        rooms: nextRooms,
        expansions: s.expansions,
        guests: nextGuests,
        cluesFound: s.cluesFound,
        debt: s.debt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    get().pushNote(`${guestDef.name} checked into Room 0${roomId} (+$${payout})`, 'cash');
    return true;
  },

  openDialogue: (dialogueId) => {
    const dlg = DIALOGUES[dialogueId];
    if (!dlg) return;
    audioEngine.playClick();
    triggerActionPulse('talk', 0.5);
    const s = get();
    const matchedDef = GUESTS.find((g) => g.dialogueId === dlg.id);
    const matchedRt = matchedDef ? s.guests.find((g) => g.id === matchedDef.id) : null;

    // QA-001: If guest dialogue already completed, show flavor greeting only (ZERO repeatable payouts!)
    if (matchedRt?.dialogueCompleted) {
      const greeting =
        matchedRt.status === 'checked_in'
          ? `"Thanks again for taking care of us—Room 0${matchedRt.roomId} is the best stop on Mile Marker 42."`
          : `"Good seeing you around the courtyard. Let me know once a clean room opens up."`;
      set({ activeDialogue: dlg, dialogueResponse: greeting, tabletOpen: false });
      return;
    }
    set({ activeDialogue: dlg, dialogueResponse: null, tabletOpen: false });
  },

  chooseDialogueOption: (optionIdx) => {
    const s = get();
    const dlg = s.activeDialogue;
    if (!dlg) return;
    const opt = dlg.options[optionIdx];
    if (!opt) return;

    const matchedGuest = GUESTS.find((g) => g.dialogueId === dlg.id);
    const matchedRt = matchedGuest ? s.guests.find((g) => g.id === matchedGuest.id) : null;
    if (matchedRt?.dialogueCompleted) {
      set({ dialogueResponse: '"We already settled up—thanks again!"' });
      return;
    }

    audioEngine.playCash();
    const nextRep = Math.max(0, Math.min(100, s.reputation + (opt.repDelta ?? 0)));
    const nextSyn = Math.max(0, Math.min(100, s.synergy + (opt.synergyDelta ?? 0)));
    const nextHeat = Math.max(0, Math.min(100, s.heat + (opt.heatDelta ?? 0)));
    const nextClues = opt.addClue ? addUniqueClue(s.cluesFound, opt.addClue) : s.cluesFound;

    let nextRooms = s.rooms;
    if (opt.fixPowerFree) {
      nextRooms = s.rooms.map((r) => {
        const u = { ...r, powerFixed: true };
        return { ...u, ...evaluateRoom(u) };
      });
    }

    let cashAward = opt.cashDelta ?? 0;
    let nextGuests = s.guests;
    let responseSuffix = '';

    if (matchedGuest && matchedRt) {
      let assignedRoomId: number | null = matchedRt.roomId;
      let nextStatus: GuestStatus = opt.followUpGuestStatus ?? matchedRt.status;

      // QA-002: Only auto-assign to a VACANT + READY room (never ruined, never duplicate!)
      if (opt.checkInRoomBonus && assignedRoomId === null) {
        const preferredReady =
          matchedGuest.preferredRoomId &&
          nextRooms.find((r) => r.id === matchedGuest.preferredRoomId && !r.occupantId && isRoomReadyForGuest(r));
        const openReady = preferredReady || nextRooms.find((r) => !r.occupantId && isRoomReadyForGuest(r));
        if (openReady) {
          assignedRoomId = openReady.id;
          nextRooms = nextRooms.map((r) => (r.id === openReady.id ? { ...r, occupantId: matchedGuest.id } : r));
          nextStatus = 'checked_in';
        } else {
          // Room not ready yet -> keep guest waiting without double-paying room rate
          nextStatus = 'waiting';
          if (opt.cashDelta && opt.cashDelta > 0 && opt.followUpGuestStatus === 'checked_in') {
            cashAward = 0;
            responseSuffix = ' (Clean & place a bed in a room first to check them in and collect their rate!)';
          }
        }
      } else if (opt.checkInRoomBonus && assignedRoomId !== null) {
        // Already checked in via Tablet Ledger -> prevent double cash payout!
        cashAward = 0;
      }

      nextGuests = s.guests.map((g) =>
        g.id === matchedGuest.id
          ? {
              ...g,
              talked: true,
              dialogueCompleted: true,
              lastChoiceTag: opt.tag,
              status: nextStatus,
              roomId: assignedRoomId,
            }
          : g
      );
    }

    const nextCash = Math.max(0, s.cash + cashAward);
    const nextStars = computeMotelStars(nextRooms, s.expansions, nextSyn, nextRep);
    set({
      cash: nextCash,
      reputation: nextRep,
      synergy: nextSyn,
      heat: nextHeat,
      cluesFound: nextClues,
      rooms: nextRooms,
      guests: nextGuests,
      dialogueResponse: opt.responseText + responseSuffix,
      stars: nextStars,
      objectiveText: computeObjectiveText({
        rooms: nextRooms,
        expansions: s.expansions,
        guests: nextGuests,
        cluesFound: nextClues,
        debt: s.debt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    if (responseSuffix) {
      get().pushNote(`${matchedGuest?.name} is waiting — clean & furnish a room first!`, 'info');
    }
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
    triggerActionPulse('clean', 0.6);
    const nextClues =
      s.activeEvent === 'room3_briefcase' ? addUniqueClue(s.cluesFound, 'briefcase_deed') : s.cluesFound;
    const nextRep = Math.min(100, s.reputation + ev.rewardRep);
    const nextStars = computeMotelStars(s.rooms, s.expansions, s.synergy, nextRep);
    const nextReviews: GuestReview[] = [
      {
        id: `rev_ev_${Date.now()}`,
        author: 'Night Desk Log',
        stars: 4,
        text: `Handled "${ev.title}" quickly — courtyard stayed calm through the rain.`,
        day: s.dayCount,
      },
      ...s.reviews.slice(0, 5),
    ];
    set({
      cash: s.cash + ev.rewardCash,
      reputation: nextRep,
      stars: nextStars,
      cluesFound: nextClues,
      reviews: nextReviews,
      activeEvent: null,
      objectiveText: computeObjectiveText({
        rooms: s.rooms,
        expansions: s.expansions,
        guests: s.guests,
        cluesFound: nextClues,
        debt: s.debt,
        stars: nextStars,
      }),
    });
    saveGameSnapshot(get());
    get().pushNote(`Resolved: ${ev.title} (+$${ev.rewardCash})`, 'cash');
  },

  advanceTimePhase: () => {
    const s = get();
    const order: TimePhase[] = ['DAY', 'DUSK', 'NIGHT'];
    const idx = order.indexOf(s.timePhase);
    const nextPhase = order[(idx + 1) % order.length];
    const nextDay = nextPhase === 'DAY' ? s.dayCount + 1 : s.dayCount;
    const nextTod = nextPhase === 'DAY' ? 0.25 : nextPhase === 'DUSK' ? 0.56 : 0.88;

    let income = 0;
    const synMult = 1 + (s.synergy / 100) * 0.45;
    let expBonus = 0;
    for (const e of EXPANSIONS) {
      if (s.expansions[e.id]) expBonus += e.rateBonus;
    }
    for (const r of s.rooms) {
      if (r.occupantId) income += Math.round((r.nightlyRate + expBonus) * synMult * 0.55);
    }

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
    saveGameSnapshot(get());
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

  toggleFlashlight: () => {
    audioEngine.playClick();
    set((s) => ({ flashlightOn: !s.flashlightOn }));
  },

  toggleMinimap: () => {
    audioEngine.playClick();
    set((s) => ({ minimapOpen: !s.minimapOpen }));
  },

  updateSettings: (patch) => {
    set((s) => {
      const next = { ...s.settings, ...patch };
      if (patch.audioEnabled !== undefined) audioEngine.setEnabled(patch.audioEnabled);
      if (patch.weather !== undefined) audioEngine.setWeatherLevel(patch.weather);
      return { settings: next };
    });
    saveGameSnapshot(get());
  },

  continueSandbox: () => {
    const s = get();
    audioEngine.playClick();
    set({
      screen: 'playing',
      endingReason: null,
      objectiveText: computeObjectiveText({
        rooms: s.rooms,
        expansions: s.expansions,
        guests: s.guests,
        cluesFound: s.cluesFound,
        debt: s.debt,
        stars: s.stars,
      }),
    });
  },
}));
