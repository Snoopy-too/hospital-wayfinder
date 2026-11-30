import type { z } from 'zod';
import type {
  CardinalDirectionSchema,
  CorridorRectSchema,
  ElevatorDefSchema,
  EscalatorDefSchema,
  FloorIdSchema,
  HospitalLayoutSchema,
  NpcPlacementSchema,
  RoomCategorySchema,
  RoomIconSchema,
  RoomStorefrontSchema,
  StairDefSchema,
  StartPresetSchema,
  UrlQuerySchema,
  WaypointEdgeSchema,
  WaypointNodeSchema,
} from './schemas';

export type FloorId = z.infer<typeof FloorIdSchema>;
export type CardinalDirection = z.infer<typeof CardinalDirectionSchema>;
export type RoomCategory = z.infer<typeof RoomCategorySchema>;
export type RoomIcon = z.infer<typeof RoomIconSchema>;
export type CorridorRect = z.infer<typeof CorridorRectSchema>;
export type RoomStorefront = z.infer<typeof RoomStorefrontSchema>;
export type WaypointNode = z.infer<typeof WaypointNodeSchema>;
export type WaypointEdge = z.infer<typeof WaypointEdgeSchema>;
export type ElevatorDef = z.infer<typeof ElevatorDefSchema>;
export type EscalatorDef = z.infer<typeof EscalatorDefSchema>;
export type StairDef = z.infer<typeof StairDefSchema>;
export type StartPreset = z.infer<typeof StartPresetSchema>;
export type NpcPlacement = z.infer<typeof NpcPlacementSchema>;
export type HospitalLayout = z.infer<typeof HospitalLayoutSchema>;
export type UrlQueryConfig = z.infer<typeof UrlQuerySchema>;

export type LanguageMode = 'en' | 'bi';

export type NavigationPhase =
  | 'IDLE'
  | 'WALKING'
  | 'ELEVATOR_BOARDING'
  | 'ELEVATOR_CAB_SELECT'
  | 'ELEVATOR_TRAVELING'
  | 'ELEVATOR_EXITING'
  | 'ESCALATOR_RIDING'
  | 'STAIRS_CLIMBING';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface ElevatorVisualState {
  elevatorId: string;
  /** 0 = fully closed, 1 = fully open */
  door1FOpen: number;
  door2FOpen: number;
  /** Interpolated floor position: 1.0 to 2.0 */
  cabFloorProgress: number;
  displayFloor: FloorId;
  travelDirection: 'up' | 'down' | 'idle';
}

export interface NavigationSnapshot {
  phase: NavigationPhase;
  floor: FloorId;
  currentWaypointId: string;
  pose: CameraPose;
  activeElevatorId: string | null;
  activeEscalatorId: string | null;
  activeStairId: string | null;
  visitedWaypointIds: string[];
  nearbyRooms: RoomStorefront[];
  statusMessage: string | null;
}

export interface TeacherRouteStep {
  floor: FloorId;
  waypointId: string;
  instructionEn: string;
  instructionJa: string;
  kind: 'start' | 'move' | 'turn' | 'elevator' | 'escalator' | 'stairs' | 'arrive';
}

export interface RouteTransferInfo {
  fromFloor: FloorId;
  toFloor: FloorId;
  fromWaypointId: string;
  toWaypointId: string;
  kind: 'elevator' | 'escalator' | 'stairs';
  transportId: string;
  direction: 'up' | 'down';
}

export interface TeacherRouteResult {
  startWaypointId: string;
  destinationRoomId: string;
  pathWaypointIds: string[];
  transfers: RouteTransferInfo[];
  steps: TeacherRouteStep[];
}
