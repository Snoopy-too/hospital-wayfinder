import type { FloorId, HospitalLayout, RoomStorefront, WaypointNode } from './types';

export interface GraphLink {
  to: string;
  cost: number;
  kind: 'walk' | 'elevator' | 'escalator' | 'stairs';
  transportId?: string;
}

export class HospitalGraph {
  private readonly nodes = new Map<string, WaypointNode>();
  private readonly walkAdj = new Map<string, GraphLink[]>();
  private readonly fullAdj = new Map<string, GraphLink[]>();
  private readonly roomsByWaypoint = new Map<string, RoomStorefront[]>();

  constructor(private readonly layout: HospitalLayout) {
    for (const wp of layout.waypoints) {
      this.nodes.set(wp.id, wp);
      this.walkAdj.set(wp.id, []);
      this.fullAdj.set(wp.id, []);
      this.roomsByWaypoint.set(wp.id, []);
    }

    for (const room of layout.rooms) {
      const list = this.roomsByWaypoint.get(room.waypointId);
      if (list) {
        list.push(room);
      }
    }

    // Bidirectional walking edges on same floor
    for (const edge of layout.edges) {
      if (!edge.walkable) continue;
      const a = this.nodes.get(edge.from);
      const b = this.nodes.get(edge.to);
      if (!a || !b) continue;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      const linkAB: GraphLink = { to: b.id, cost: dist, kind: 'walk' };
      const linkBA: GraphLink = { to: a.id, cost: dist, kind: 'walk' };
      this.walkAdj.get(a.id)?.push(linkAB);
      this.walkAdj.get(b.id)?.push(linkBA);
      this.fullAdj.get(a.id)?.push(linkAB);
      this.fullAdj.get(b.id)?.push(linkBA);
    }

    // Vertical transport links for cross-floor teacher route helper
    for (const elev of layout.elevators) {
      this.fullAdj.get(elev.lobbyWaypoint1F)?.push({
        to: elev.lobbyWaypoint2F,
        cost: 8,
        kind: 'elevator',
        transportId: elev.id,
      });
      this.fullAdj.get(elev.lobbyWaypoint2F)?.push({
        to: elev.lobbyWaypoint1F,
        cost: 8,
        kind: 'elevator',
        transportId: elev.id,
      });
    }

    for (const esc of layout.escalators) {
      this.fullAdj.get(esc.entryWaypointId)?.push({
        to: esc.exitWaypointId,
        cost: 7,
        kind: 'escalator',
        transportId: esc.id,
      });
    }

    for (const stair of layout.stairs) {
      this.fullAdj.get(stair.waypoint1F)?.push({
        to: stair.waypoint2F,
        cost: 10,
        kind: 'stairs',
        transportId: stair.id,
      });
      this.fullAdj.get(stair.waypoint2F)?.push({
        to: stair.waypoint1F,
        cost: 10,
        kind: 'stairs',
        transportId: stair.id,
      });
    }
  }

  getWaypoint(id: string): WaypointNode {
    const wp = this.nodes.get(id);
    if (!wp) {
      throw new Error(`Unknown waypoint id: ${id}`);
    }
    return wp;
  }

  getWaypointsOnFloor(floor: FloorId): WaypointNode[] {
    return this.layout.waypoints.filter((w) => w.floor === floor);
  }

  getRoomsAtWaypoint(waypointId: string): RoomStorefront[] {
    return this.roomsByWaypoint.get(waypointId) ?? [];
  }

  getDirectWalkNeighbors(waypointId: string): WaypointNode[] {
    const links = this.walkAdj.get(waypointId) ?? [];
    return links.map((l) => this.getWaypoint(l.to));
  }

  /**
   * Shortest same-floor walking path using Dijkstra (for smooth multi-node Tap-to-Walk).
   */
  findSameFloorWalkPath(startId: string, goalId: string): WaypointNode[] {
    if (startId === goalId) {
      return [this.getWaypoint(startId)];
    }
    return this.runDijkstra(startId, goalId, this.walkAdj).map((step) => this.getWaypoint(step.nodeId));
  }

  /**
   * Shortest multi-floor path (includes elevators, escalators, stairs) for Teacher Route Helper.
   */
  findFullRoute(
    startId: string,
    goalId: string
  ): Array<{ nodeId: string; viaLink: GraphLink | null }> {
    return this.runDijkstra(startId, goalId, this.fullAdj);
  }

  private runDijkstra(
    startId: string,
    goalId: string,
    adjacency: Map<string, GraphLink[]>
  ): Array<{ nodeId: string; viaLink: GraphLink | null }> {
    const dist = new Map<string, number>();
    const prev = new Map<string, { from: string; link: GraphLink }>();
    const visited = new Set<string>();

    dist.set(startId, 0);

    while (true) {
      let current: string | null = null;
      let bestDist = Infinity;
      for (const [id, d] of dist.entries()) {
        if (!visited.has(id) && d < bestDist) {
          bestDist = d;
          current = id;
        }
      }

      if (current === null || current === goalId) {
        break;
      }
      visited.add(current);

      const neighbors = adjacency.get(current) ?? [];
      for (const link of neighbors) {
        if (visited.has(link.to)) continue;
        const nextDist = bestDist + link.cost;
        if (nextDist < (dist.get(link.to) ?? Infinity)) {
          dist.set(link.to, nextDist);
          prev.set(link.to, { from: current, link });
        }
      }
    }

    if (startId !== goalId && !prev.has(goalId)) {
      return [];
    }

    const result: Array<{ nodeId: string; viaLink: GraphLink | null }> = [];
    let cursor: string | undefined = goalId;
    while (cursor) {
      const parent = prev.get(cursor);
      result.push({ nodeId: cursor, viaLink: parent ? parent.link : null });
      cursor = parent?.from;
    }
    result.reverse();
    return result;
  }
}

export function facingToYaw(facing: 'N' | 'S' | 'E' | 'W'): number {
  // Three.js camera looks down -Z when yaw = 0
  // yaw rotates counter-clockwise around +Y:
  // yaw = 0 -> looks North (-Z)
  // yaw = PI -> looks South (+Z)
  // yaw = +PI/2 -> looks West (-X)
  // yaw = -PI/2 -> looks East (+X)
  switch (facing) {
    case 'N':
      return 0;
    case 'S':
      return Math.PI;
    case 'W':
      return Math.PI / 2;
    case 'E':
      return -Math.PI / 2;
  }
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(from: number, to: number, t: number): number {
  const diff = normalizeAngle(to - from);
  return normalizeAngle(from + diff * t);
}

export function yawFromDelta(dx: number, dz: number): number {
  // Camera forward vector is (-sin(yaw), 0, -cos(yaw))
  return Math.atan2(-dx, -dz);
}
