import * as THREE from 'three';
import type { FloorId, HospitalLayout, WaypointNode } from '../../domain/types';

export interface WaypointMarkerHandle {
  waypoint: WaypointNode;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
}

export class WaypointOverlayManager {
  readonly group = new THREE.Group();
  private readonly markers = new Map<string, WaypointMarkerHandle>();

  constructor(layout: HospitalLayout) {
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    const coreGeo = new THREE.CircleGeometry(0.34, 24);
    const hitGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.25, 16);

    for (const wp of layout.waypoints) {
      const mGroup = new THREE.Group();
      const baseY = (wp.floor - 1) * layout.floorHeight + 0.045;
      mGroup.position.set(wp.x, baseY, wp.z);

      const isTransport = Boolean(wp.transportId);
      const ringColor = isTransport ? '#ff9f68' : wp.kind === 'courtyard' ? '#f28eb0' : '#6cc5c0';
      const coreColor = isTransport ? '#ffe3bf' : wp.kind === 'courtyard' ? '#ffdbe8' : '#d6f5f2';

      const ringMat = new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      mGroup.add(ringMesh);

      const coreMat = new THREE.MeshBasicMaterial({
        color: coreColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.rotation.x = -Math.PI / 2;
      coreMesh.position.y = 0.005;
      mGroup.add(coreMesh);

      // Cute floating chevron diamond above elevator/escalator/stair pads!
      if (isTransport) {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({
            color: '#ffab73',
            emissive: new THREE.Color('#ff9654'),
            emissiveIntensity: 0.65,
            roughness: 0.3,
          })
        );
        gem.position.y = 0.52;
        gem.name = 'transport_gem';
        mGroup.add(gem);
      }

      // Generous invisible iPad-friendly tap cylinder!
      const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hitMesh.position.y = 0.12;
      hitMesh.userData = {
        interactiveType: 'waypoint',
        waypointId: wp.id,
        transportId: wp.transportId,
        wpKind: wp.kind,
      };
      mGroup.add(hitMesh);

      this.group.add(mGroup);
      this.markers.set(wp.id, { waypoint: wp, group: mGroup, ringMesh, coreMesh });
    }
  }

  update(
    elapsedSec: number,
    activeFloor: FloorId,
    currentWaypointId: string,
    directNeighborIds: Set<string>,
    hideAll: boolean
  ): void {
    for (const [id, handle] of this.markers.entries()) {
      const sameFloor = handle.waypoint.floor === activeFloor;
      const isCurrent = id === currentWaypointId;
      const visible = !hideAll && sameFloor && !isCurrent;
      handle.group.visible = visible;

      if (!visible) continue;

      const isNeighbor = directNeighborIds.has(id);
      const pulse = 1 + Math.sin(elapsedSec * 3.4 + handle.waypoint.x * 0.4) * 0.09;
      const scale = isNeighbor ? 1.12 * pulse : 0.85;
      handle.ringMesh.scale.setScalar(scale);
      handle.coreMesh.scale.setScalar(isNeighbor ? 1.0 : 0.78);

      const ringMat = handle.ringMesh.material as THREE.MeshBasicMaterial;
      const coreMat = handle.coreMesh.material as THREE.MeshBasicMaterial;
      ringMat.opacity = isNeighbor ? 0.92 : 0.46;
      coreMat.opacity = isNeighbor ? 0.62 : 0.28;

      const gem = handle.group.getObjectByName('transport_gem');
      if (gem) {
        gem.rotation.y = elapsedSec * 1.8;
        gem.position.y = 0.54 + Math.sin(elapsedSec * 3.0) * 0.08;
      }
    }
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
