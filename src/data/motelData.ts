export type TimePhase = 'DAY' | 'DUSK' | 'NIGHT';
export type WallStyleId = 'ruined' | 'retro' | 'cabin' | 'luxury' | 'shady';
export type FloorStyleId = 'ruined' | 'wood' | 'carpet' | 'marble' | 'concrete';
export type RoomArchetype = 'Ruined' | 'Budget Road' | 'Family Suite' | 'Luxury Resort' | 'Shady Hideout';
export type ToolId = 1 | 2 | 3 | 4 | 5;
export type ExpansionId = 'bbq_lounge' | 'laundry_room' | 'pool_hottub' | 'locked_basement';
export type SynergyId = 'highway_billboard' | 'diner_vouchers' | 'fuel_discount' | 'diner_coffee_bar';
export type EventId = 'power_outage' | 'trash_critter' | 'room3_briefcase' | 'route66_storm';

export type FurnitureId =
  | 'budget_bed'
  | 'bunk_bed'
  | 'luxury_bed'
  | 'vintage_lamp'
  | 'crt_tv'
  | 'woven_rug'
  | 'minibar'
  | 'privacy_curtains'
  | 'neon_wall_art'
  | 'armchair';

export interface WallStyleDef {
  id: WallStyleId;
  name: string;
  cost: number;
  tint: string;
  description: string;
  archetypeBias: Partial<Record<Exclude<RoomArchetype, 'Ruined'>, number>>;
  textureKey: 'plaster' | 'planks' | 'marble' | 'brick' | 'concrete';
}

export interface FloorStyleDef {
  id: FloorStyleId;
  name: string;
  cost: number;
  tint: string;
  description: string;
  archetypeBias: Partial<Record<Exclude<RoomArchetype, 'Ruined'>, number>>;
  textureKey: 'wood' | 'linen' | 'marble' | 'concrete' | 'cobble';
}

export interface FurnitureDef {
  id: FurnitureId;
  name: string;
  cost: number;
  starBonus: number;
  category: 'bed' | 'lighting' | 'electronics' | 'decor' | 'amenity';
  footprint: [number, number]; // [width, depth] in meters
  archetypeBias: Partial<Record<Exclude<RoomArchetype, 'Ruined'>, number>>;
  description: string;
  color: string;
}

export interface PlacedFurniture {
  uid: string;
  id: FurnitureId;
  x: number; // local room X (-2.0 .. +2.0)
  z: number; // local room Z (-2.6 .. +2.6)
  rot: number; // radians
}

export interface CleanTask {
  id: string;
  kind: 'trash' | 'stain' | 'cobweb' | 'planks';
  label: string;
  x: number; // local room X
  z: number; // local room Z
  y: number;
  done: boolean;
}

export interface RoomDef {
  id: number; // 1..6
  label: string;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  doorZ: number;
  secretNote?: string;
}

export interface RoomState {
  id: number;
  tasks: CleanTask[];
  powerFixed: boolean;
  wallStyle: WallStyleId;
  floorStyle: FloorStyleId;
  furniture: PlacedFurniture[];
  archetype: RoomArchetype;
  roomStars: number;
  cleanliness: number; // 0..100
  occupantId: string | null;
  nightlyRate: number;
  clueInspected: boolean;
}

export interface ExpansionDef {
  id: ExpansionId;
  name: string;
  cost: number;
  requiredClues?: number;
  starBonus: number;
  rateBonus: number;
  description: string;
  pos: [number, number, number];
}

export interface SynergyDef {
  id: SynergyId;
  name: string;
  partner: 'Gas Station' | 'Road Diner' | 'Highway';
  cost: number;
  synergyBoost: number;
  trafficBoost: number;
  rateMultiplierAdd: number;
  description: string;
}

export interface DialogueOption {
  label: string;
  tag: string;
  cashDelta?: number;
  repDelta?: number;
  synergyDelta?: number;
  heatDelta?: number;
  addClue?: string;
  responseText: string;
  followUpGuestStatus?: 'checked_in' | 'departed' | 'allied' | 'reported';
  checkInRoomBonus?: boolean;
  fixPowerFree?: boolean;
}

export interface GuestDef {
  id: string;
  name: string;
  role: string;
  portraitBg: string;
  portraitAccent: string;
  coatColor: string;
  carColor: string;
  model: 'rayan' | 'maya';
  preferredArchetype: Exclude<RoomArchetype, 'Ruined'>;
  preferredRoomId?: number;
  nightlyRate: number;
  introLine: string;
  dialogueId: string;
  parkingBay: number; // 0..5
}

export interface DialogueDef {
  id: string;
  speaker: string;
  role: string;
  portraitBg: string;
  portraitAccent: string;
  text: string;
  options: DialogueOption[];
}

export interface EventDef {
  id: EventId;
  title: string;
  description: string;
  locationLabel: string;
  pos: [number, number, number];
  warpPos: [number, number, number];
  warpYaw: number;
  rewardCash: number;
  rewardRep: number;
  penaltyNote: string;
  actionLabel: string;
}

export const WALL_STYLES: Record<WallStyleId, WallStyleDef> = {
  ruined: {
    id: 'ruined',
    name: 'Peeling Stucco',
    cost: 0,
    tint: '#7d7469',
    description: 'Water-stained plaster left behind from the closure.',
    archetypeBias: {},
    textureKey: 'concrete',
  },
  retro: {
    id: 'retro',
    name: 'Retro Route 66',
    cost: 65,
    tint: '#d9c5a3',
    description: 'Warm desert cream plaster with classic mid-century trim.',
    archetypeBias: { 'Budget Road': 2, 'Family Suite': 2 },
    textureKey: 'plaster',
  },
  cabin: {
    id: 'cabin',
    name: 'Cozy Wood Cabin',
    cost: 85,
    tint: '#9c7858',
    description: 'Weathered pine planks with rustic roadside warmth.',
    archetypeBias: { 'Family Suite': 3, 'Budget Road': 1 },
    textureKey: 'planks',
  },
  luxury: {
    id: 'luxury',
    name: 'Desert Marble',
    cost: 145,
    tint: '#d6d2c9',
    description: 'Honed stone marble slabs built for high-rolling travelers.',
    archetypeBias: { 'Luxury Resort': 4 },
    textureKey: 'marble',
  },
  shady: {
    id: 'shady',
    name: 'Gritty Red Brick',
    cost: 75,
    tint: '#6e4d47',
    description: 'Sound-dampened dark brick. Nobody asks what happens inside.',
    archetypeBias: { 'Shady Hideout': 4 },
    textureKey: 'brick',
  },
};

export const FLOOR_STYLES: Record<FloorStyleId, FloorStyleDef> = {
  ruined: {
    id: 'ruined',
    name: 'Cracked Concrete',
    cost: 0,
    tint: '#5d5b57',
    description: 'Dusty concrete slab with decades of scuff marks.',
    archetypeBias: {},
    textureKey: 'concrete',
  },
  wood: {
    id: 'wood',
    name: 'Worn Hardwood',
    cost: 60,
    tint: '#8e6844',
    description: 'Oiled oak planks with rich desert-lodge grain.',
    archetypeBias: { 'Budget Road': 2, 'Family Suite': 2 },
    textureKey: 'wood',
  },
  carpet: {
    id: 'carpet',
    name: 'Woven Lounge Carpet',
    cost: 75,
    tint: '#6e6a61',
    description: 'Sound-absorbing linen weave ideal for families and bands.',
    archetypeBias: { 'Family Suite': 3, 'Budget Road': 1 },
    textureKey: 'linen',
  },
  marble: {
    id: 'marble',
    name: 'Polished Marble Tile',
    cost: 135,
    tint: '#cbc7be',
    description: 'Cool polished stone that lifts any room to resort tier.',
    archetypeBias: { 'Luxury Resort': 4 },
    textureKey: 'marble',
  },
  concrete: {
    id: 'concrete',
    name: 'Sealed Alley Stone',
    cost: 55,
    tint: '#4a4e54',
    description: 'Dark sealed cobble-concrete for discrete late-night guests.',
    archetypeBias: { 'Shady Hideout': 3, 'Budget Road': 1 },
    textureKey: 'cobble',
  },
};

export const FURNITURE_CATALOG: Record<FurnitureId, FurnitureDef> = {
  budget_bed: {
    id: 'budget_bed',
    name: 'Roadside Queen Bed',
    cost: 110,
    starBonus: 0.65,
    category: 'bed',
    footprint: [1.6, 2.0],
    archetypeBias: { 'Budget Road': 3 },
    description: 'Firm motel mattress with clean cotton linens.',
    color: '#7f8c96',
  },
  bunk_bed: {
    id: 'bunk_bed',
    name: 'Family Bunk Frame',
    cost: 165,
    starBonus: 0.85,
    category: 'bed',
    footprint: [1.2, 2.0],
    archetypeBias: { 'Family Suite': 4 },
    description: 'Twin-over-twin steel bunk for road-trip families or bands.',
    color: '#6b7d64',
  },
  luxury_bed: {
    id: 'luxury_bed',
    name: 'King Canopy Bed',
    cost: 290,
    starBonus: 1.35,
    category: 'bed',
    footprint: [2.0, 2.2],
    archetypeBias: { 'Luxury Resort': 4 },
    description: 'Plush tufted headboard with warm brass reading sconces.',
    color: '#c9b89c',
  },
  vintage_lamp: {
    id: 'vintage_lamp',
    name: 'Vintage Brass Oil Lamp & Stand',
    cost: 45,
    starBonus: 0.25,
    category: 'lighting',
    footprint: [0.55, 0.55],
    archetypeBias: { 'Budget Road': 1, 'Luxury Resort': 1 },
    description: 'Classic nightstand with warm brass oil lamp cutting through dusk rain.',
    color: '#c8a46b',
  },
  crt_tv: {
    id: 'crt_tv',
    name: 'Credenza & CRT TV',
    cost: 85,
    starBonus: 0.45,
    category: 'electronics',
    footprint: [1.2, 0.55],
    archetypeBias: { 'Budget Road': 2, 'Family Suite': 2 },
    description: 'Classic roadside cabinet with local desert broadcast.',
    color: '#5c4b3d',
  },
  woven_rug: {
    id: 'woven_rug',
    name: 'Southwest Woven Rug',
    cost: 55,
    starBonus: 0.3,
    category: 'decor',
    footprint: [2.2, 1.6],
    archetypeBias: { 'Family Suite': 2, 'Luxury Resort': 1 },
    description: 'Earth-toned textile rug anchoring the sleeping area.',
    color: '#8f523a',
  },
  minibar: {
    id: 'minibar',
    name: 'Stocked Minibar',
    cost: 150,
    starBonus: 0.7,
    category: 'amenity',
    footprint: [0.85, 0.65],
    archetypeBias: { 'Luxury Resort': 3, 'Shady Hideout': 1 },
    description: 'Chilled sodas, glass decanters, and high-margin snacks.',
    color: '#32373f',
  },
  privacy_curtains: {
    id: 'privacy_curtains',
    name: 'Heavy Blackout Drapes',
    cost: 65,
    starBonus: 0.25,
    category: 'decor',
    footprint: [1.6, 0.35],
    archetypeBias: { 'Shady Hideout': 4 },
    description: 'Thick velvet drapes that block headlights and prying eyes.',
    color: '#3a2b33',
  },
  neon_wall_art: {
    id: 'neon_wall_art',
    name: 'Route 66 Tube Sign',
    cost: 95,
    starBonus: 0.4,
    category: 'lighting',
    footprint: [1.1, 0.25],
    archetypeBias: { 'Shady Hideout': 3, 'Budget Road': 1 },
    description: 'Low-glow rose-amber highway tube giving midnight character.',
    color: '#c96f53',
  },
  armchair: {
    id: 'armchair',
    name: 'Leather Lounge Chair',
    cost: 90,
    starBonus: 0.4,
    category: 'decor',
    footprint: [0.9, 0.9],
    archetypeBias: { 'Luxury Resort': 2, 'Family Suite': 1, 'Budget Road': 1 },
    description: 'Cracked saddle-leather armchair near the window.',
    color: '#6b4730',
  },
};

export const ROOM_DEFS: RoomDef[] = [
  { id: 1, label: 'Room 01', centerX: -5.5, centerZ: -7.5, width: 4.8, depth: 6.4, doorZ: -4.3 },
  { id: 2, label: 'Room 02', centerX: -0.5, centerZ: -7.5, width: 4.8, depth: 6.4, doorZ: -4.3 },
  { id: 3, label: 'Room 03', centerX: 4.5, centerZ: -7.5, width: 4.8, depth: 6.4, doorZ: -4.3 },
  {
    id: 4,
    label: 'Room 04',
    centerX: 9.5,
    centerZ: -7.5,
    width: 4.8,
    depth: 6.4,
    doorZ: -4.3,
    secretNote: "Carved beneath the floorboards: 'If Mercer asks about Room 4, check the ledger under 1998. — Uncle Hal'",
  },
  { id: 5, label: 'Room 05', centerX: 14.5, centerZ: -7.5, width: 4.8, depth: 6.4, doorZ: -4.3 },
  { id: 6, label: 'Room 06', centerX: 19.5, centerZ: -7.5, width: 4.8, depth: 6.4, doorZ: -4.3 },
];

export const EXPANSIONS: ExpansionDef[] = [
  {
    id: 'laundry_room',
    name: 'Coin Laundry Room',
    cost: 400,
    starBonus: 0.35,
    rateBonus: 18,
    description: 'Road-worn travelers pay extra for clean clothes. Cuts room upkeep.',
    pos: [-20.5, 0, 1.5],
  },
  {
    id: 'bbq_lounge',
    name: 'Courtyard BBQ Lounge',
    cost: 450,
    starBonus: 0.45,
    rateBonus: 25,
    description: 'Timber pergola, string bulbs, and smokers for bands and families.',
    pos: [12.5, 0, 8.2],
  },
  {
    id: 'pool_hottub',
    name: 'Neon Desert Pool & Spa',
    cost: 750,
    starBonus: 0.75,
    rateBonus: 48,
    description: 'Illuminated turquoise courtyard pool that unlocks resort-tier tips.',
    pos: [1.5, 0, 8.8],
  },
  {
    id: 'locked_basement',
    name: "Uncle's Locked Basement",
    cost: 600,
    requiredClues: 2,
    starBonus: 0.5,
    rateBonus: 0,
    description: 'Break the chain beneath the side hatch once you recover 2 story clues.',
    pos: [-16.2, 0, -10.8],
  },
];

export const SYNERGY_UPGRADES: SynergyDef[] = [
  {
    id: 'highway_billboard',
    name: 'Route 66 Neon Billboard',
    partner: 'Highway',
    cost: 300,
    synergyBoost: 22,
    trafficBoost: 25,
    rateMultiplierAdd: 0.12,
    description: 'Restores the roadside sign along Mile Marker 42 so passing cars turn in.',
  },
  {
    id: 'diner_vouchers',
    name: 'Starlight Diner Vouchers',
    partner: 'Road Diner',
    cost: 350,
    synergyBoost: 26,
    trafficBoost: 20,
    rateMultiplierAdd: 0.18,
    description: 'Guests receive free pancakes at the neighboring diner; diners send sleepers here.',
  },
  {
    id: 'fuel_discount',
    name: 'Fuel-Stop Combo Deal',
    partner: 'Gas Station',
    cost: 350,
    synergyBoost: 24,
    trafficBoost: 30,
    rateMultiplierAdd: 0.15,
    description: '20¢/gal off at Sunset Fuel when booking overnight. Boosts trucker & road-trip flow.',
  },
  {
    id: 'diner_coffee_bar',
    name: '24H Lobby Coffee Bar',
    partner: 'Road Diner',
    cost: 500,
    synergyBoost: 28,
    trafficBoost: 15,
    rateMultiplierAdd: 0.25,
    description: 'Fresh diner-roast urn in Reception. Lifts tips and keeps Big Earl loyal.',
  },
];

export const GUESTS: GuestDef[] = [
  {
    id: 'big_earl',
    name: 'Big Earl',
    role: 'Veteran Route 66 Trucker',
    portraitBg: '#3b332b',
    portraitAccent: '#d99a52',
    coatColor: '#4c584c',
    carColor: '#6f7c86',
    model: 'rayan',
    preferredArchetype: 'Budget Road',
    nightlyRate: 145,
    introLine: 'Rig’s overheating down by the fuel pumps. Got a quiet bed and diner coffee?',
    dialogueId: 'dlg_big_earl',
    parkingBay: 0,
  },
  {
    id: 'elena_vance',
    name: 'Elena Vance',
    role: 'Runaway Heiress',
    portraitBg: '#3a2d36',
    portraitAccent: '#d6a674',
    coatColor: '#5c3b46',
    carColor: '#272c34',
    model: 'maya',
    preferredArchetype: 'Shady Hideout',
    preferredRoomId: 4,
    nightlyRate: 450,
    introLine: 'No names, no ledger, Room 4 if it’s empty. I’ll pay triple tonight in cash.',
    dialogueId: 'dlg_elena',
    parkingBay: 3,
  },
  {
    id: 'midnight_band',
    name: 'The Midnight Band',
    role: 'Indie Rock Trio',
    portraitBg: '#2b323d',
    portraitAccent: '#82b0c9',
    coatColor: '#363942',
    carColor: '#7a3c36',
    model: 'rayan',
    preferredArchetype: 'Family Suite',
    nightlyRate: 320,
    introLine: 'Tour van threw a belt past Amarillo. Put us up and we’ll shout out your motel live.',
    dialogueId: 'dlg_band',
    parkingBay: 2,
  },
  {
    id: 'agent_mercer',
    name: 'Agent Mercer',
    role: 'Highway Patrol Detective',
    portraitBg: '#262f3b',
    portraitAccent: '#a9b9cb',
    coatColor: '#2c3544',
    carColor: '#1f2329',
    model: 'rayan',
    preferredArchetype: 'Luxury Resort',
    nightlyRate: 210,
    introLine: 'Your uncle Hal vanished right after checking someone into Room 4. Let’s talk straight.',
    dialogueId: 'dlg_mercer',
    parkingBay: 4,
  },
];

export const DIALOGUES: Record<string, DialogueDef> = {
  dlg_big_earl: {
    id: 'dlg_big_earl',
    speaker: 'Big Earl',
    role: 'Veteran Route 66 Trucker',
    portraitBg: '#3b332b',
    portraitAccent: '#d99a52',
    text: '"Thirty years hauling freight across this highway, and your uncle Hal always kept a pot on for me. Looks like the place needs a firm hand and a working breaker."',
    options: [
      {
        label: 'Comp him diner coffee & give a fair rate ($145)',
        tag: '+Rep · Free Generator Fix',
        cashDelta: 145,
        repDelta: 15,
        synergyDelta: 8,
        fixPowerFree: true,
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"You’ve got Hal’s decency, kid. I tuned your breaker panel while you weren’t looking—power’s steady tonight."',
      },
      {
        label: 'Charge highway surge rate ($240)',
        tag: '+Cash · -Rep',
        cashDelta: 240,
        repDelta: -8,
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"Steep for a leaking roof... Fine, I need the sleep. Don’t expect me to patch the wiring."',
      },
      {
        label: 'Ask about Uncle Hal’s last night here',
        tag: '+Clue Lead · +Rep',
        cashDelta: 145,
        repDelta: 10,
        addClue: 'earl_receipt',
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"Night before he disappeared, a black sedan sat in Bay 4 till 3 AM. Hal slid a brass key under the floorboards of Room 4."',
      },
    ],
  },
  dlg_elena: {
    id: 'dlg_elena',
    speaker: 'Elena Vance',
    role: 'Runaway Heiress',
    portraitBg: '#3a2d36',
    portraitAccent: '#d6a674',
    text: '"My father hired a private investigator to drag me back before Tuesday. Give me Room 4 off the books. Triple cash, right now—no questions."',
    options: [
      {
        label: 'Protect Elena & check her into Room 4 ($450)',
        tag: '+$450 · +Heat · Clue #1',
        cashDelta: 450,
        heatDelta: 20,
        repDelta: 8,
        addClue: 'elena_ledger_key',
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"Thank you. Here—your uncle left this folded ledger slip inside the frame of Room 4. He knew how to hide things."',
      },
      {
        label: 'Tip off the Private Investigator ($600)',
        tag: '+$600 · -Rep · No Clue',
        cashDelta: 600,
        repDelta: -20,
        heatDelta: -10,
        followUpGuestStatus: 'reported',
        responseText: '"You sold me out for a check? ...My father always gets what he pays for. Keep looking over your shoulder."',
      },
      {
        label: 'Refuse her stay politely',
        tag: 'Safe · -Heat',
        repDelta: 5,
        heatDelta: -15,
        followUpGuestStatus: 'departed',
        responseText: '"Smart or scared, I can’t tell. I’ll keep driving west."',
      },
    ],
  },
  dlg_band: {
    id: 'dlg_band',
    speaker: 'The Midnight Band',
    role: 'Indie Rock Trio',
    portraitBg: '#2b323d',
    portraitAccent: '#82b0c9',
    text: '"We’re unloading amps in the rain. Mind if we jam a late acoustic set near the courtyard? Everyone at the Starlight Diner is already asking about us."',
    options: [
      {
        label: 'Host an acoustic dusk set with Diner cross-promo',
        tag: '+$380 · +25% Synergy',
        cashDelta: 380,
        synergyDelta: 25,
        repDelta: 20,
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"Crowd spilled right out of the Diner! Our video clip just tagged Sunset Motel—highway traffic’s spiking."',
      },
      {
        label: 'Enforce strict quiet hours after 10 PM',
        tag: '+$320 · Safe',
        cashDelta: 320,
        repDelta: 8,
        checkInRoomBonus: true,
        followUpGuestStatus: 'checked_in',
        responseText: '"Fair enough—your rooms beat sleeping in the van. No busted lamps tonight, promise."',
      },
    ],
  },
  dlg_mercer: {
    id: 'dlg_mercer',
    speaker: 'Agent Mercer',
    role: 'Highway Patrol Detective',
    portraitBg: '#262f3b',
    portraitAccent: '#a9b9cb',
    text: '"I knew Hal twenty years. He kept a locked basement behind the office with records on Route 66 land grabs. Help me close this case cleanly."',
    options: [
      {
        label: 'Share your clues & cooperate fully',
        tag: '+Clue #2 · +Rep · -Heat',
        repDelta: 25,
        heatDelta: -30,
        addClue: 'mercer_warrant',
        checkInRoomBonus: true,
        followUpGuestStatus: 'allied',
        responseText: '"Here’s the bolt-cutter clearance code for the basement hatch behind Reception. Whatever Hal hid down there, it ends tonight."',
      },
      {
        label: 'Stonewall him & hide the ledger',
        tag: '-Rep · +Heat · +$120',
        cashDelta: 120,
        heatDelta: 25,
        repDelta: -12,
        followUpGuestStatus: 'departed',
        responseText: '"Suit yourself. Just keep those neon rooms clean—or I’ll be back with a search warrant."',
      },
    ],
  },
  dlg_pi_visit: {
    id: 'dlg_pi_visit',
    speaker: 'Vance Private Investigator',
    role: 'Contracted Fixer',
    portraitBg: '#2f2b29',
    portraitAccent: '#b08b63',
    text: '"Evening. Looking for a young woman driving a dark coupe—no plates. Tell me she’s in Room 4 and six hundred cash hits your counter."',
    options: [
      {
        label: 'Lie & protect Elena ("Nobody matching that description.")',
        tag: '+Rep · +Heat',
        repDelta: 15,
        heatDelta: 10,
        followUpGuestStatus: 'allied',
        responseText: '"Hm. Rain washes tracks fast out here. I’ll check down at the Diner."',
      },
      {
        label: 'Hand over her room key ($600)',
        tag: '+$600 · -Rep',
        cashDelta: 600,
        repDelta: -25,
        heatDelta: -20,
        followUpGuestStatus: 'reported',
        responseText: '"Pleasure doing business on Route 66."',
      },
    ],
  },
};

export const DYNAMIC_EVENTS: Record<EventId, EventDef> = {
  power_outage: {
    id: 'power_outage',
    title: 'Midnight Power Outage',
    description: 'Rain tripped the east-wall breaker box. Restore power before guests leave bad reviews.',
    locationLabel: 'East Wall Breaker Box',
    pos: [22.6, 0, -5.0],
    warpPos: [21.3, 0, -2.1],
    warpYaw: Math.PI * 0.75,
    rewardCash: 90,
    rewardRep: 12,
    penaltyNote: 'Rooms stay dim until reset.',
    actionLabel: 'Reset Breaker Box',
  },
  trash_critter: {
    id: 'trash_critter',
    title: 'Courtyard Trash Critter',
    description: 'A desert raccoon tore into the courtyard bin near the neon totem.',
    locationLabel: 'Courtyard Bins',
    pos: [-7.6, 0, 12.1],
    warpPos: [-7.6, 0, 14.0],
    warpYaw: Math.PI,
    rewardCash: 40,
    rewardRep: 8,
    penaltyNote: 'Spooks arriving travelers.',
    actionLabel: 'Shoo Critter & Tidy',
  },
  room3_briefcase: {
    id: 'room3_briefcase',
    title: 'Locked Briefcase Found',
    description: 'Someone left a brass-latched briefcase outside Room 03 containing Route 66 deeds and cash.',
    locationLabel: 'Outside Room 03',
    pos: [4.5, 0, -3.1],
    warpPos: [4.5, 0, -1.6],
    warpYaw: Math.PI,
    rewardCash: 320,
    rewardRep: 10,
    penaltyNote: 'Unclaimed property.',
    actionLabel: 'Open Briefcase (+$320)',
  },
  route66_storm: {
    id: 'route66_storm',
    title: 'Highway Flash Storm',
    description: 'Heavy rain closed Mile Marker 48! Stranded travelers are offering surge rates.',
    locationLabel: 'Reception Counter',
    pos: [-13.0, 0, -4.0],
    warpPos: [-13.0, 0, -1.8],
    warpYaw: Math.PI,
    rewardCash: 260,
    rewardRep: 15,
    penaltyNote: 'High room demand right now.',
    actionLabel: 'Welcome Stranded Drivers (+$260)',
  },
};

export interface IntroShot {
  id: number;
  start: number;
  end: number;
  camStart: [number, number, number];
  camEnd: [number, number, number];
  lookStart: [number, number, number];
  lookEnd: [number, number, number];
  subtitle: string;
  speaker: string;
}

export const INTRO_SHOTS: IntroShot[] = [
  {
    id: 1,
    start: 0,
    end: 10,
    camStart: [-34, 4.2, 29.5],
    camEnd: [-16, 4.4, 24.5],
    lookStart: [-3, 3.8, 2.0],
    lookEnd: [-6, 3.9, 1.0],
    speaker: 'MILE MARKER 42 · ROUTE 66',
    subtitle: 'After three weeks of rain and silence, the old highway still glows between the Gas Station and the Starlight Diner.',
  },
  {
    id: 2,
    start: 10,
    end: 20,
    camStart: [-18.5, 2.8, 24.0],
    camEnd: [-7.5, 4.4, 15.0],
    lookStart: [-12.5, 4.4, 13.5],
    lookEnd: [2.0, 2.4, -7.0],
    speaker: 'SUNSET MOTEL',
    subtitle: 'Your estranged uncle Hal vanished last autumn—leaving you this rundown motel, $4,200 in debt, and a broken neon promise.',
  },
  {
    id: 3,
    start: 20,
    end: 30,
    camStart: [-20.5, 2.3, -7.8],
    camEnd: [-13.0, 2.3, 3.8],
    lookStart: [-16.2, 0.5, -10.8],
    lookEnd: [-13.0, 1.4, -4.2],
    speaker: 'NOTE PINNED TO THE BASEMENT HATCH',
    subtitle: '"Don’t trust everyone who asks for Room 4. Keep the sign lit, talk to Big Earl—and check under the floorboards when you’re ready."',
  },
];

export function createInitialRooms(): RoomState[] {
  return ROOM_DEFS.map((def) => {
    const tasks: CleanTask[] = [
      { id: `r${def.id}_t1`, kind: 'trash', label: 'Trash Bag', x: -1.35, z: -0.6, y: 0, done: false },
      { id: `r${def.id}_t2`, kind: 'trash', label: 'Debris Box', x: 1.25, z: 0.9, y: 0, done: false },
      { id: `r${def.id}_s1`, kind: 'stain', label: 'Floor Stain', x: 0.1, z: 0.15, y: 0.02, done: false },
      { id: `r${def.id}_c1`, kind: 'cobweb', label: 'Corner Cobweb', x: -2.05, z: -2.85, y: 2.35, done: false },
      { id: `r${def.id}_p1`, kind: 'planks', label: 'Broken Window Board', x: 1.65, z: -2.85, y: 1.35, done: false },
    ];
    return {
      id: def.id,
      tasks,
      powerFixed: false,
      wallStyle: 'ruined',
      floorStyle: 'ruined',
      furniture: [],
      archetype: 'Ruined',
      roomStars: 0.5,
      cleanliness: 0,
      occupantId: null,
      nightlyRate: 55,
      clueInspected: false,
    };
  });
}

export function evaluateRoom(room: RoomState): Pick<RoomState, 'archetype' | 'roomStars' | 'cleanliness' | 'nightlyRate'> {
  const doneCount = room.tasks.filter((t) => t.done).length;
  const cleanliness = Math.round((doneCount / room.tasks.length) * 100);
  const allClean = doneCount === room.tasks.length;

  const scores: Record<Exclude<RoomArchetype, 'Ruined'>, number> = {
    'Budget Road': 0,
    'Family Suite': 0,
    'Luxury Resort': 0,
    'Shady Hideout': 0,
  };

  const wBias = WALL_STYLES[room.wallStyle].archetypeBias;
  const fBias = FLOOR_STYLES[room.floorStyle].archetypeBias;
  (Object.keys(scores) as Array<keyof typeof scores>).forEach((k) => {
    scores[k] += (wBias[k] ?? 0) + (fBias[k] ?? 0);
  });

  let furnStars = 0;
  let hasBed = false;
  for (const item of room.furniture) {
    const def = FURNITURE_CATALOG[item.id];
    furnStars += def.starBonus;
    if (def.category === 'bed') hasBed = true;
    (Object.keys(scores) as Array<keyof typeof scores>).forEach((k) => {
      scores[k] += def.archetypeBias[k] ?? 0;
    });
  }

  let archetype: RoomArchetype = 'Ruined';
  if (allClean || room.wallStyle !== 'ruined' || room.furniture.length > 0) {
    let bestKey: Exclude<RoomArchetype, 'Ruined'> = 'Budget Road';
    let bestVal = -1;
    (Object.keys(scores) as Array<keyof typeof scores>).forEach((k) => {
      if (scores[k] > bestVal) {
        bestVal = scores[k];
        bestKey = k;
      }
    });
    archetype = bestKey;
  }

  let baseStars = 0.5 + (cleanliness / 100) * 1.4;
  if (room.powerFixed) baseStars += 0.35;
  if (room.wallStyle !== 'ruined') baseStars += 0.45;
  if (room.floorStyle !== 'ruined') baseStars += 0.4;
  baseStars += furnStars;
  if (hasBed) baseStars += 0.35;
  const roomStars = Math.min(5, Math.max(0.5, Number(baseStars.toFixed(1))));

  const archBonus: Record<RoomArchetype, number> = {
    Ruined: 0,
    'Budget Road': 25,
    'Family Suite': 65,
    'Luxury Resort': 140,
    'Shady Hideout': 115,
  };
  const nightlyRate = Math.round(50 + roomStars * 38 + archBonus[archetype]);

  return { archetype, roomStars, cleanliness, nightlyRate };
}

export function isRoomReadyForGuest(room: RoomState): boolean {
  return room.cleanliness >= 100 && room.furniture.some((f) => FURNITURE_CATALOG[f.id].category === 'bed');
}

const SMART_SLOTS: Record<FurnitureId, Array<[number, number, number]>> = {
  budget_bed: [[0, -1.35, 0]],
  bunk_bed: [[0, -1.35, 0]],
  luxury_bed: [[0, -1.35, 0]],
  vintage_lamp: [
    [-1.45, -1.95, 0],
    [1.45, -1.95, 0],
  ],
  woven_rug: [[0, 0.35, 0]],
  crt_tv: [
    [0, 1.85, Math.PI],
    [-1.55, 1.55, Math.PI * 0.75],
  ],
  armchair: [
    [1.45, 0.85, -Math.PI * 0.75],
    [-1.45, 0.85, Math.PI * 0.75],
  ],
  minibar: [
    [-1.55, 0.15, Math.PI * 0.5],
    [1.55, 0.15, -Math.PI * 0.5],
  ],
  privacy_curtains: [
    [1.15, -2.52, 0],
    [-1.15, -2.52, 0],
  ],
  neon_wall_art: [
    [-2.18, -0.35, Math.PI * 0.5],
    [2.18, -0.35, -Math.PI * 0.5],
  ],
};

/**
 * Returns the first clean, non-overlapping metric slot inside a 4.8m x 6.4m motel room,
 * enforcing at most 1 bed and 1 rug per room so items never stack or Z-fight.
 */
export function getSmartFurnitureSlot(
  furnId: FurnitureId,
  existing: PlacedFurniture[]
): { x: number; z: number; rot: number } | null {
  const def = FURNITURE_CATALOG[furnId];
  if (def.category === 'bed' && existing.some((e) => FURNITURE_CATALOG[e.id].category === 'bed')) {
    return null;
  }
  if (furnId === 'woven_rug' && existing.some((e) => e.id === 'woven_rug')) {
    return null;
  }

  const candidates = SMART_SLOTS[furnId] ?? [[0, 0, 0]];
  for (const [x, z, rot] of candidates) {
    const blocked = existing.some((e) => {
      if (furnId === 'woven_rug' || e.id === 'woven_rug') return false;
      if (def.category === 'lighting' && FURNITURE_CATALOG[e.id].category === 'lighting' && furnId === 'neon_wall_art') {
        return Math.hypot(e.x - x, e.z - z) < 0.75;
      }
      return Math.hypot(e.x - x, e.z - z) < 0.75;
    });
    if (!blocked) {
      return { x, z, rot };
    }
  }
  return null;
}
