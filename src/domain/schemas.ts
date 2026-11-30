import { z } from 'zod';

export const FloorIdSchema = z.union([z.literal(1), z.literal(2)]);

export const CardinalDirectionSchema = z.enum(['N', 'S', 'E', 'W']);

export const RoomCategorySchema = z.enum([
  'entrance',
  'service',
  'emergency',
  'critical',
  'outpatient',
  'diagnostics',
  'shop',
  'restroom',
  'lounge',
  'vertical',
]);

export const RoomIconSchema = z.enum([
  'cross',
  'info',
  'reception',
  'cafe',
  'pharmacy',
  'shield',
  'ambulance',
  'family',
  'restroom',
  'fax',
  'lab',
  'radiology',
  'mri',
  'nutrition',
  'rehab',
  'gift',
  'icu',
  'gcu',
  'pediatrics',
  'heart',
  'eye',
  'stethoscope',
  'scalpel',
  'bone',
  'baby',
  'tooth',
  'ear',
  'skin',
  'endoscopy',
  'book',
  'nurse',
  'elevator',
  'escalator',
  'stairs',
  'tree',
]);

export const CorridorRectSchema = z.object({
  id: z.string().min(1),
  xMin: z.number(),
  xMax: z.number(),
  zMin: z.number(),
  zMax: z.number(),
  floorTint: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  stripeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const RoomStorefrontSchema = z.object({
  id: z.string().min(1),
  floor: FloorIdSchema,
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  shortCode: z.string().max(4).optional(),
  category: RoomCategorySchema,
  icon: RoomIconSchema,
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Exact wall plane position where the doorway sits */
  doorX: z.number(),
  doorZ: z.number(),
  /** Direction pointing OUT from the room into the corridor */
  facing: CardinalDirectionSchema,
  width: z.number().positive(),
  /** Decorative style variant for procedural anime 3D details */
  style: z.enum([
    'door_standard',
    'door_double_glass',
    'counter_open',
    'shop_awning',
    'cafe_counter',
    'restroom_entry',
    'icu_airlock',
    'gcu_nursery',
    'lounge_open',
    'entrance_sliding',
  ]),
  /** Nearest waypoint ID where a student is considered "arrived" at this room */
  waypointId: z.string().min(1),
  /** Friendly description shown only when student taps "Where am I?" */
  revealHintEn: z.string().min(1),
});

export const WaypointNodeSchema = z.object({
  id: z.string().min(1),
  floor: FloorIdSchema,
  x: z.number(),
  z: z.number(),
  /** Optional subtle landmark tag used only by Teacher Route Helper (never shown to students as spoiler) */
  landmarkEn: z.string().min(1),
  landmarkJa: z.string().min(1),
  kind: z.enum(['corridor', 'junction', 'room_front', 'elevator_lobby', 'escalator_entry', 'stair_entry', 'courtyard', 'rotunda']),
  /** Optional interactive vertical transport ID attached to this waypoint */
  transportId: z.string().min(1).optional(),
});

export const WaypointEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  /** True for normal walking edges; false for vertical transport transitions handled separately */
  walkable: z.boolean().default(true),
});

export const ElevatorDefSchema = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  /** Door plane coordinate */
  doorX: z.number(),
  doorZ: z.number(),
  /** Cab interior center coordinate */
  cabX: z.number(),
  cabZ: z.number(),
  /** Direction pointing OUT of the elevator cab into the corridor */
  facing: CardinalDirectionSchema,
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lobbyWaypoint1F: z.string().min(1),
  lobbyWaypoint2F: z.string().min(1),
});

export const EscalatorDefSchema = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  direction: z.enum(['up', 'down']),
  x: z.number(),
  startFloor: FloorIdSchema,
  endFloor: FloorIdSchema,
  startZ: z.number(),
  endZ: z.number(),
  entryWaypointId: z.string().min(1),
  exitWaypointId: z.string().min(1),
  exitYaw: z.number(),
});

export const StairDefSchema = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  doorX: z.number(),
  doorZ: z.number(),
  facing: CardinalDirectionSchema,
  waypoint1F: z.string().min(1),
  waypoint2F: z.string().min(1),
});

export const StartPresetSchema = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  floor: FloorIdSchema,
  waypointId: z.string().min(1),
  initialYaw: z.number(),
});

export const NpcPlacementSchema = z.object({
  id: z.string().min(1),
  floor: FloorIdSchema,
  x: z.number(),
  z: z.number(),
  yaw: z.number(),
  role: z.enum(['nurse', 'receptionist', 'doctor', 'visitor', 'shopkeeper', 'patient']),
  shirtColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hairColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const HospitalLayoutSchema = z.object({
  nameEn: z.string().min(1),
  nameJa: z.string().min(1),
  floorHeight: z.number().positive(),
  ceilingHeight: z.number().positive(),
  eyeHeight: z.number().positive(),
  corridors: z.array(CorridorRectSchema).min(1),
  rooms: z.array(RoomStorefrontSchema).min(1),
  waypoints: z.array(WaypointNodeSchema).min(1),
  edges: z.array(WaypointEdgeSchema).min(1),
  elevators: z.array(ElevatorDefSchema).min(1),
  escalators: z.array(EscalatorDefSchema),
  stairs: z.array(StairDefSchema),
  startPresets: z.array(StartPresetSchema).min(1),
  npcs: z.array(NpcPlacementSchema),
});

export const UrlQuerySchema = z.object({
  teacher: z.boolean().default(false),
  lang: z.enum(['en', 'bi']).default('bi'),
  start: z.string().optional(),
});
