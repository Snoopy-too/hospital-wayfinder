import { facingToYaw, HospitalGraph, normalizeAngle, yawFromDelta } from '../domain/graph';
import type {
  HospitalLayout,
  RoomStorefront,
  RouteTransferInfo,
  TeacherRouteResult,
  TeacherRouteStep,
} from '../domain/types';

interface RoomSpatialRelations {
  acrossFrom?: { en: string; ja: string };
  opposite?: { en: string; ja: string };
  nextTo?: { en: string; ja: string };
  beside?: { en: string; ja: string };
  between?: { aEn: string; bEn: string; aJa: string; bJa: string };
  inFrontOf?: { en: string; ja: string };
}

/**
 * Spatial landmark relations derived directly from the 2-floor hospital layout
 * so Spoken Direction Cues naturally practice Chapter 1 Page 6 expressions:
 * "across from", "opposite", "next to", "beside", "between", "in front of".
 */
const ROOM_RELATIONS: Record<string, RoomSpatialRelations> = {
  // 1F
  '1f_info_desk': { inFrontOf: { en: 'the Main Entrance', ja: '正面玄関' } },
  '1f_reception': { acrossFrom: { en: 'Sakura Café', ja: 'さくらカフェ' }, beside: { en: 'the General Information desk', ja: '総合案内' } },
  '1f_cafe': { acrossFrom: { en: 'Reception & Payment', ja: '初診受付・精算機' } },
  '1f_pharmacy': { acrossFrom: { en: 'the 1F West Restrooms', ja: '1F 西トイレ' }, nextTo: { en: 'the Security & Disaster Center', ja: '防災センター' } },
  '1f_security': { nextTo: { en: 'the Pharmacy', ja: '薬剤部' } },
  '1f_restroom_w': { opposite: { en: 'the Pharmacy', ja: '薬剤部' } },
  '1f_er': { acrossFrom: { en: 'the 1F East Restrooms', ja: '1F 東トイレ' }, nextTo: { en: 'the Family Waiting Room', ja: '家族待合室' } },
  '1f_family_waiting': { beside: { en: 'the Emergency Room', ja: '救急外来' } },
  '1f_restroom_e': { opposite: { en: 'the Emergency Room', ja: '救急外来' } },
  '1f_courtyard': { acrossFrom: { en: 'the Prescription & FAX Corner', ja: '処方箋FAXコーナー' } },
  '1f_fax_corner': { opposite: { en: 'the Sakura Courtyard', ja: 'さくら中庭' } },
  '1f_central_lab': { acrossFrom: { en: 'the Central Escalator atrium', ja: '中央エスカレーター吹き抜け' } },
  '1f_checkup': { opposite: { en: 'the West Stairs', ja: '西階段' } },
  '1f_admission': { nextTo: { en: 'the West Stairs', ja: '西階段' } },
  '1f_rehab': { beside: { en: 'the West Stairs', ja: '西階段' } },
  '1f_er_entrance': { nextTo: { en: 'the East Elevator', ja: '東エレベーター' } },
  '1f_infectious': { beside: { en: 'the East Elevator', ja: '東エレベーター' } },
  '1f_radiology': { nextTo: { en: 'the Central Elevator', ja: '中央エレベーター' } },
  '1f_med_counseling': { beside: { en: 'the Central Elevator', ja: '中央エレベーター' } },
  '1f_dietitian': { nextTo: { en: 'the Nutrition Department', ja: '栄養課' } },
  '1f_nutrition': { nextTo: { en: 'Dietitian Counseling', ja: '栄養相談室' } },
  '1f_ultrasound': { nextTo: { en: 'the MRI & CT Suite', ja: 'MRI・CT室' } },
  '1f_mri': { beside: { en: 'Ultrasound & ECG', ja: '生理検査室' } },

  // 2F
  '2f_nursing_room': { acrossFrom: { en: 'the Patient Library', ja: '相談支援・図書コーナー' } },
  '2f_reading_lounge': { acrossFrom: { en: 'the Nursing Room', ja: '授乳室' } },
  '2f_ophthalmology': { acrossFrom: { en: 'the 2F West Restrooms', ja: '2F 西トイレ' }, nextTo: { en: 'Internal Medicine', ja: '内科' } },
  '2f_internal_med': { nextTo: { en: 'Ophthalmology', ja: '眼科' } },
  '2f_restroom_w': { opposite: { en: 'Ophthalmology', ja: '眼科' } },
  '2f_blood_lab': { acrossFrom: { en: 'the 2F East Restrooms', ja: '2F 東トイレ' }, nextTo: { en: 'Dental & Oral Surgery', ja: '歯科口腔外科' } },
  '2f_dental': { beside: { en: 'the Blood Collection Room', ja: '中央採血室' } },
  '2f_restroom_e': { opposite: { en: 'the Blood Collection Room', ja: '中央採血室' } },
  '2f_gift_shop': { acrossFrom: { en: 'the Courtyard atrium', ja: '中庭吹き抜け' } },
  '2f_endoscopy': { acrossFrom: { en: 'the Central Escalator atrium', ja: '中央エスカレーター吹き抜け' } },
  '2f_orthopedics': { opposite: { en: 'the West Stairs', ja: '西階段' } },
  '2f_obgyn': { nextTo: { en: 'the West Stairs', ja: '西階段' } },
  '2f_surgery': { beside: { en: 'the West Stairs', ja: '西階段' } },
  '2f_cardiovascular': { nextTo: { en: 'the East Elevator', ja: '東エレベーター' } },
  '2f_cardiology': { beside: { en: 'the East Elevator', ja: '東エレベーター' } },
  '2f_ent': { between: { aEn: 'Dermatology', bEn: 'the Central Elevator', aJa: '皮膚科', bJa: '中央エレベーター' } },
  '2f_chemotherapy': { nextTo: { en: 'the Down Escalator', ja: '下りエスカレーター' } },
  '2f_pediatrics': { nextTo: { en: 'the GCU', ja: 'GCU' } },
  '2f_gcu': { nextTo: { en: 'Pediatrics', ja: '小児科' } },
  '2f_icu_waiting': { nextTo: { en: 'the ICU', ja: 'ICU' } },
  '2f_icu': { beside: { en: 'ICU Family Waiting', ja: 'ICU待合室' } },
};

function ordinalEn(n: number): string {
  if (n === 1) return 'first';
  if (n === 2) return 'second';
  if (n === 3) return 'third';
  return `${n}th`;
}

function floorOrdinalEn(floor: 1 | 2): string {
  return floor === 1 ? 'first' : 'second';
}

export class TeacherRouteService {
  constructor(
    private readonly layout: HospitalLayout,
    private readonly graph: HospitalGraph
  ) {}

  buildRoute(startPresetId: string, destinationRoomId: string): TeacherRouteResult | null {
    const preset = this.layout.startPresets.find((p) => p.id === startPresetId);
    const destRoom = this.layout.rooms.find((r) => r.id === destinationRoomId);
    if (!preset || !destRoom) return null;

    const rawPath = this.graph.findFullRoute(preset.waypointId, destRoom.waypointId);
    if (rawPath.length === 0) return null;

    const steps: TeacherRouteStep[] = [];
    const transfers: RouteTransferInfo[] = [];
    let currentYaw = preset.initialYaw;

    const startNode = this.graph.getWaypoint(preset.waypointId);
    steps.push({
      floor: startNode.floor,
      waypointId: startNode.id,
      instructionEn: `Start at the ${preset.nameEn}.`,
      instructionJa: `${preset.nameJa}からスタートします。`,
      kind: 'start',
    });

    // Walk index i over rawPath
    let i = 1;

    // Smooth natural rotunda summary when starting at 1F Main Entrance or 2F Sky Lounge
    if (preset.waypointId === 'f1_entrance' || preset.waypointId === 'f2_entrance') {
      const exitIdx = rawPath.findIndex(
        (entry, idx) =>
          idx >= 1 &&
          idx <= 4 &&
          (entry.nodeId.endsWith('_sa_c') ||
            entry.nodeId.endsWith('_sa_cw_mid') ||
            entry.nodeId.endsWith('_sa_esc_up'))
      );
      if (exitIdx !== -1) {
        const exitNode = rawPath[exitIdx];
        if (exitNode) {
          const lobbyMidNameEn =
            startNode.floor === 1 ? 'the General Information desk' : 'the Sky Lounge sofas';
          const lobbyMidNameJa = startNode.floor === 1 ? '総合案内' : '円形ラウンジ';
          steps.push({
            floor: startNode.floor,
            waypointId: exitNode.nodeId,
            instructionEn: `Go across the lobby and go past ${lobbyMidNameEn} to the main corridor.`,
            instructionJa: `ロビーを横切って、${lobbyMidNameJa}を通り過ぎて中央廊下へ進みます。`,
            kind: 'move',
          });
          currentYaw = 0; // facing North (-Z) into South Avenue
          i = exitIdx + 1;
        }
      }
    }

    let cornersPassedOnStraight = 0;
    let passedLandmark: { en: string; ja: string } | null = null;
    let straightStepsAccumulated = 0;

    const flushStraightRun = (endNodeId: string, floor: 1 | 2) => {
      if (straightStepsAccumulated === 0) return;
      if (passedLandmark) {
        steps.push({
          floor,
          waypointId: endNodeId,
          instructionEn: `Go straight along the corridor and go past ${passedLandmark.en}.`,
          instructionJa: `廊下をまっすぐ進んで、${passedLandmark.ja}を通り過ぎます。`,
          kind: 'move',
        });
      } else {
        steps.push({
          floor,
          waypointId: endNodeId,
          instructionEn: 'Go straight along the corridor.',
          instructionJa: '廊下をそのまままっすぐ進みます。',
          kind: 'move',
        });
      }
      straightStepsAccumulated = 0;
      passedLandmark = null;
    };

    while (i < rawPath.length) {
      const prevEntry = rawPath[i - 1];
      const currEntry = rawPath[i];
      if (!prevEntry || !currEntry) break;

      const prevNode = this.graph.getWaypoint(prevEntry.nodeId);
      const currNode = this.graph.getWaypoint(currEntry.nodeId);
      const link = currEntry.viaLink;

      // Vertical transport transitions
      if (link?.kind === 'elevator') {
        flushStraightRun(prevNode.id, prevNode.floor);
        cornersPassedOnStraight = 0;
        const elev = this.layout.elevators.find((e) => e.id === link.transportId);
        const goingUp = currNode.floor > prevNode.floor;
        transfers.push({
          fromFloor: prevNode.floor,
          toFloor: currNode.floor,
          fromWaypointId: prevNode.id,
          toWaypointId: currNode.id,
          kind: 'elevator',
          transportId: link.transportId ?? 'elev_central',
          direction: goingUp ? 'up' : 'down',
        });
        const elevEn = elev ? `the ${elev.nameEn}` : 'the elevator';
        const elevJa = elev ? elev.nameJa : 'エレベーター';
        steps.push({
          floor: currNode.floor,
          waypointId: currNode.id,
          instructionEn: goingUp
            ? `Please go up to the ${floorOrdinalEn(currNode.floor)} floor by ${elevEn}.`
            : `Go down to the ${floorOrdinalEn(currNode.floor)} floor by ${elevEn}.`,
          instructionJa: goingUp
            ? `${elevJa}で${currNode.floor}階へ上がってください。`
            : `${elevJa}で${currNode.floor}階へ下りてください。`,
          kind: 'elevator',
        });
        if (elev) {
          currentYaw = facingToYaw(elev.facing);
        }
        i++;
        continue;
      }

      if (link?.kind === 'escalator') {
        flushStraightRun(prevNode.id, prevNode.floor);
        cornersPassedOnStraight = 0;
        const goingUp = currNode.floor > prevNode.floor;
        const esc = this.layout.escalators.find((e) => e.id === link.transportId);
        transfers.push({
          fromFloor: prevNode.floor,
          toFloor: currNode.floor,
          fromWaypointId: prevNode.id,
          toWaypointId: currNode.id,
          kind: 'escalator',
          transportId: link.transportId ?? (goingUp ? 'esc_up' : 'esc_down'),
          direction: goingUp ? 'up' : 'down',
        });
        steps.push({
          floor: currNode.floor,
          waypointId: currNode.id,
          instructionEn: goingUp
            ? `Please go up the escalator to the ${floorOrdinalEn(currNode.floor)} floor.`
            : `Go down the escalator to the ${floorOrdinalEn(currNode.floor)} floor.`,
          instructionJa: goingUp
            ? `上りエスカレーターで${currNode.floor}階へ上がってください。`
            : `下りエスカレーターで${currNode.floor}階へ下りてください。`,
          kind: 'escalator',
        });
        if (esc) {
          currentYaw = esc.exitYaw;
        }
        i++;
        continue;
      }

      if (link?.kind === 'stairs') {
        flushStraightRun(prevNode.id, prevNode.floor);
        cornersPassedOnStraight = 0;
        const goingUp = currNode.floor > prevNode.floor;
        transfers.push({
          fromFloor: prevNode.floor,
          toFloor: currNode.floor,
          fromWaypointId: prevNode.id,
          toWaypointId: currNode.id,
          kind: 'stairs',
          transportId: link.transportId ?? 'stair_west',
          direction: goingUp ? 'up' : 'down',
        });
        steps.push({
          floor: currNode.floor,
          waypointId: currNode.id,
          instructionEn: goingUp
            ? `Please go up the stairs to the ${floorOrdinalEn(currNode.floor)} floor.`
            : `Go down the stairs to the ${floorOrdinalEn(currNode.floor)} floor.`,
          instructionJa: goingUp
            ? `階段で${currNode.floor}階へ上がってください。`
            : `階段で${currNode.floor}階へ下りてください。`,
          kind: 'stairs',
        });
        currentYaw = -Math.PI / 2;
        i++;
        continue;
      }

      // Normal walking leg
      const nextYaw = yawFromDelta(currNode.x - prevNode.x, currNode.z - prevNode.z);
      const turnDelta = normalizeAngle(nextYaw - currentYaw);

      const isLeftTurn = turnDelta > 0.55 && turnDelta < 2.4;
      const isRightTurn = turnDelta < -0.55 && turnDelta > -2.4;
      const isUTurn = Math.abs(turnDelta) >= 2.4;

      if (isLeftTurn || isRightTurn || isUTurn) {
        const turnDirEn = isLeftTurn ? 'left' : isRightTurn ? 'right' : 'around';
        const turnDirJa = isLeftTurn ? '左' : isRightTurn ? '右' : '後ろ';

        // If we walked straight past landmarks before this corner, mention going past them first!
        if (straightStepsAccumulated > 0 && passedLandmark && cornersPassedOnStraight >= 1) {
          steps.push({
            floor: prevNode.floor,
            waypointId: prevNode.id,
            instructionEn: `Continue straight and go past ${passedLandmark.en}.`,
            instructionJa: `そのまままっすぐ進み、${passedLandmark.ja}を通り過ぎます。`,
            kind: 'move',
          });
        } else if (straightStepsAccumulated > 0 && cornersPassedOnStraight === 0) {
          flushStraightRun(prevNode.id, prevNode.floor);
        }

        if (isUTurn) {
          steps.push({
            floor: currNode.floor,
            waypointId: currNode.id,
            instructionEn: 'Please turn around and go back along the corridor.',
            instructionJa: '後ろを振り返って廊下を戻ってください。',
            kind: 'turn',
          });
        } else if (cornersPassedOnStraight >= 1) {
          const ord = ordinalEn(cornersPassedOnStraight);
          steps.push({
            floor: currNode.floor,
            waypointId: currNode.id,
            instructionEn: `Please turn ${turnDirEn} at the ${ord} corner.`,
            instructionJa: `${cornersPassedOnStraight}つ目の角を${turnDirJa}へ曲がってください。`,
            kind: 'turn',
          });
        } else {
          steps.push({
            floor: currNode.floor,
            waypointId: currNode.id,
            instructionEn: `Please turn ${turnDirEn}.`,
            instructionJa: `${turnDirJa}へ曲がってください。`,
            kind: 'turn',
          });
        }

        cornersPassedOnStraight = 0;
        straightStepsAccumulated = 0;
        passedLandmark = null;
        currentYaw = nextYaw;
        // Count the newly entered segment as straight progress if another step follows
        if (i < rawPath.length - 1) {
          straightStepsAccumulated = 1;
          if (this.isTurnableCorner(currNode.id)) {
            cornersPassedOnStraight = 1;
          }
        }
      } else {
        // Continuing straight along the corridor!
        straightStepsAccumulated++;
        if (this.isTurnableCorner(currNode.id) && i < rawPath.length - 1) {
          cornersPassedOnStraight++;
        }
        // Record a friendly non-destination landmark we pass along the way ("go past ●")
        if (i < rawPath.length - 1 && !passedLandmark) {
          const candidate = this.pickPassingLandmark(currNode.id, destRoom.id);
          if (candidate) {
            passedLandmark = candidate;
          }
        }
        currentYaw = nextYaw;
      }

      i++;
    }

    // Flush any remaining straight run up to the destination!
    const endNode = this.graph.getWaypoint(destRoom.waypointId);
    if (straightStepsAccumulated > 0) {
      if (passedLandmark) {
        steps.push({
          floor: endNode.floor,
          waypointId: endNode.id,
          instructionEn: `Continue straight and go past ${passedLandmark.en}.`,
          instructionJa: `そのまままっすぐ進んで、${passedLandmark.ja}を通り過ぎます。`,
          kind: 'move',
        });
      } else {
        steps.push({
          floor: endNode.floor,
          waypointId: endNode.id,
          instructionEn: 'Go straight along the corridor.',
          instructionJa: '廊下をまっすぐ進みます。',
          kind: 'move',
        });
      }
    }

    // Final spoiler-free arrival cue using Chapter 1 Page 6 location phrases!
    steps.push(this.buildArrivalStep(destRoom, endNode.x, endNode.z, currentYaw));

    return {
      startWaypointId: preset.waypointId,
      destinationRoomId: destRoom.id,
      pathWaypointIds: rawPath.map((r) => r.nodeId),
      transfers,
      steps,
    };
  }

  private isTurnableCorner(waypointId: string): boolean {
    const wp = this.graph.getWaypoint(waypointId);
    const neighbors = this.graph.getDirectWalkNeighbors(waypointId);
    return wp.kind === 'junction' || neighbors.length >= 3;
  }

  private pickPassingLandmark(
    waypointId: string,
    destRoomId: string
  ): { en: string; ja: string } | null {
    const wp = this.graph.getWaypoint(waypointId);
    if (wp.kind === 'elevator_lobby') {
      const elev = this.layout.elevators.find((e) => e.id === wp.transportId);
      if (elev) return { en: `the ${elev.nameEn}`, ja: elev.nameJa };
    }
    const rooms = this.graph
      .getRoomsAtWaypoint(waypointId)
      .filter((r) => r.id !== destRoomId && r.category !== 'entrance');
    const first = rooms[0];
    if (first) {
      const needsThe =
        !first.nameEn.startsWith('Sakura') &&
        !first.nameEn.startsWith('Pediatrics') &&
        !first.nameEn.startsWith('Ophthalmology') &&
        !first.nameEn.startsWith('Dermatology') &&
        !first.nameEn.startsWith('Orthopedics') &&
        !first.nameEn.startsWith('Cardiology') &&
        !first.nameEn.startsWith('Surgery') &&
        !first.nameEn.startsWith('Radiology');
      return {
        en: needsThe ? `the ${first.nameEn}` : first.nameEn,
        ja: first.nameJa,
      };
    }
    return null;
  }

  private buildArrivalStep(
    destRoom: RoomStorefront,
    endX: number,
    endZ: number,
    arrivalYaw: number
  ): TeacherRouteStep {
    const doorYaw = yawFromDelta(destRoom.doorX - endX, destRoom.doorZ - endZ);
    const sideDelta = normalizeAngle(doorYaw - arrivalYaw);

    let sidePhraseEn = 'right in front of you';
    let sidePhraseJa = 'すぐ目の前にあります';
    if (sideDelta > 0.5 && sideDelta < 2.4) {
      sidePhraseEn = 'on the left';
      sidePhraseJa = '左側にあります';
    } else if (sideDelta < -0.5 && sideDelta > -2.4) {
      sidePhraseEn = 'on the right';
      sidePhraseJa = '右側にあります';
    }

    const rel = ROOM_RELATIONS[destRoom.id];
    let relationEn = '';
    let relationJa = '';

    if (rel?.acrossFrom) {
      relationEn = ` It is across from ${rel.acrossFrom.en}.`;
      relationJa = `${rel.acrossFrom.ja}の向かいです。`;
    } else if (rel?.opposite) {
      relationEn = ` It is opposite ${rel.opposite.en}.`;
      relationJa = `${rel.opposite.ja}の反対側です。`;
    } else if (rel?.between) {
      relationEn = ` It is between ${rel.between.aEn} and ${rel.between.bEn}.`;
      relationJa = `${rel.between.aJa}と${rel.between.bJa}の間にあります。`;
    } else if (rel?.nextTo) {
      relationEn = ` It is next to ${rel.nextTo.en}.`;
      relationJa = `${rel.nextTo.ja}の隣にあります。`;
    } else if (rel?.beside) {
      relationEn = ` It is beside ${rel.beside.en}.`;
      relationJa = `${rel.beside.ja}の横にあります。`;
    } else if (rel?.inFrontOf) {
      relationEn = ` It is in front of ${rel.inFrontOf.en}.`;
      relationJa = `${rel.inFrontOf.ja}の前にあります。`;
    }

    const mainEn =
      sidePhraseEn === 'right in front of you'
        ? `You will see it right in front of you.${relationEn}`
        : `You will see it ${sidePhraseEn}.${relationEn}`;
    const mainJa = `目的地は${sidePhraseJa}。${relationJa}`;

    return {
      floor: destRoom.floor,
      waypointId: destRoom.waypointId,
      instructionEn: mainEn,
      instructionJa: mainJa,
      kind: 'arrive',
    };
  }
}
