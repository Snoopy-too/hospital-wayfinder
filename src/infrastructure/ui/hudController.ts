import type { NavigationEngine } from '../../application/navigationEngine';
import type { AudioFeedbackPort } from '../../application/ports';
import type { TeacherRouteService } from '../../application/teacherService';
import type { HospitalLayout, LanguageMode, NavigationSnapshot } from '../../domain/types';
import { TeacherMapModal } from './teacherMapRenderer';

export interface HudCallbacks {
  onLanguageChange: (lang: LanguageMode) => void;
}

export class HudController {
  private readonly floorBadgeText: HTMLSpanElement;
  private readonly toastEl: HTMLDivElement;
  private readonly contextActionWrap: HTMLDivElement;
  private readonly elevatorPanel: HTMLDivElement;
  private readonly elevatorFloor1Btn: HTMLButtonElement;
  private readonly elevatorFloor2Btn: HTMLButtonElement;
  private readonly startMenu: HTMLDivElement;
  private readonly langBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly revealBackdrop: HTMLDivElement;
  private readonly revealBody: HTMLDivElement;
  private readonly teacherModal: TeacherMapModal;

  private lang: LanguageMode;
  private latestSnapshot: NavigationSnapshot | null = null;
  private startMenuOpen = false;

  constructor(
    container: HTMLElement,
    private readonly layout: HospitalLayout,
    private readonly engine: NavigationEngine,
    private readonly audio: AudioFeedbackPort,
    routeService: TeacherRouteService,
    initialLang: LanguageMode,
    openTeacherOnStart: boolean,
    private readonly callbacks: HudCallbacks
  ) {
    this.lang = initialLang;
    container.replaceChildren();

    // ================= TOP BAR =================
    const topBar = document.createElement('header');
    topBar.className = 'hud-top-bar';

    // Top-left Floor Badge (non-spoiler!)
    const floorPill = document.createElement('div');
    floorPill.className = 'floor-badge';
    const blossom = document.createElement('span');
    blossom.className = 'floor-blossom';
    blossom.textContent = '🌸';
    this.floorBadgeText = document.createElement('span');
    this.floorBadgeText.className = 'floor-badge-num';
    this.floorBadgeText.textContent = '1F';
    const hospName = document.createElement('span');
    hospName.className = 'floor-hospital-name';
    hospName.textContent = layout.nameEn;
    floorPill.append(blossom, this.floorBadgeText, hospName);

    // Top-right Action Buttons
    const actions = document.createElement('div');
    actions.className = 'hud-actions';

    const whereBtn = document.createElement('button');
    whereBtn.type = 'button';
    whereBtn.className = 'pill-btn pill-btn-accent';
    whereBtn.textContent = '📍 Where am I?';
    whereBtn.addEventListener('click', () => this.openRevealCard());

    const startWrap = document.createElement('div');
    startWrap.className = 'dropdown-wrap';
    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'pill-btn';
    startBtn.textContent = '🚪 Start Spot';
    startBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleStartMenu();
    });

    this.startMenu = document.createElement('div');
    this.startMenu.className = 'start-dropdown hidden';
    for (const preset of layout.startPresets) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'dropdown-item';
      item.textContent = `${preset.nameEn}`;
      item.addEventListener('click', () => {
        this.engine.resetToPreset(preset.id);
        this.closeStartMenu();
      });
      this.startMenu.appendChild(item);
    }
    startWrap.append(startBtn, this.startMenu);

    this.langBtn = document.createElement('button');
    this.langBtn.type = 'button';
    this.langBtn.className = 'pill-btn';
    this.langBtn.textContent = initialLang === 'bi' ? 'EN + 日本語' : 'EN Only';
    this.langBtn.addEventListener('click', () => {
      this.lang = this.lang === 'bi' ? 'en' : 'bi';
      this.langBtn.textContent = this.lang === 'bi' ? 'EN + 日本語' : 'EN Only';
      this.callbacks.onLanguageChange(this.lang);
      this.teacherModal.setLanguage(this.lang);
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'pill-btn pill-btn-icon';
    this.muteBtn.setAttribute('aria-label', 'Toggle sound effects');
    this.muteBtn.textContent = '🔊';
    this.muteBtn.addEventListener('click', () => {
      const nextMuted = !this.audio.isMuted();
      this.audio.setMuted(nextMuted);
      this.muteBtn.textContent = nextMuted ? '🔇' : '🔊';
    });

    const mapBtn = document.createElement('button');
    mapBtn.type = 'button';
    mapBtn.className = 'pill-btn pill-btn-teacher';
    mapBtn.textContent = "🗺️ Nurse's Map";
    mapBtn.addEventListener('click', () => this.teacherModal.open());

    actions.append(whereBtn, startWrap, this.langBtn, this.muteBtn, mapBtn);
    topBar.append(floorPill, actions);

    // ================= TRANSIENT TOAST =================
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'hud-toast hidden';

    // ================= CONTEXTUAL TRANSPORT PROMPT =================
    this.contextActionWrap = document.createElement('div');
    this.contextActionWrap.className = 'context-action-wrap hidden';

    // ================= ELEVATOR CAB FLOOR PANEL =================
    this.elevatorPanel = document.createElement('div');
    this.elevatorPanel.className = 'elevator-panel hidden';

    const elevHeading = document.createElement('div');
    elevHeading.className = 'elevator-panel-title';
    elevHeading.textContent = '🛗 Select Floor';

    const elevBtns = document.createElement('div');
    elevBtns.className = 'elevator-panel-buttons';

    this.elevatorFloor2Btn = document.createElement('button');
    this.elevatorFloor2Btn.type = 'button';
    this.elevatorFloor2Btn.className = 'elev-floor-btn elev-btn-2f';
    this.elevatorFloor2Btn.textContent = '2F';
    this.elevatorFloor2Btn.addEventListener('click', () => this.engine.selectElevatorFloor(2));

    this.elevatorFloor1Btn = document.createElement('button');
    this.elevatorFloor1Btn.type = 'button';
    this.elevatorFloor1Btn.className = 'elev-floor-btn elev-btn-1f';
    this.elevatorFloor1Btn.textContent = '1F';
    this.elevatorFloor1Btn.addEventListener('click', () => this.engine.selectElevatorFloor(1));

    const elevExitBtn = document.createElement('button');
    elevExitBtn.type = 'button';
    elevExitBtn.className = 'pill-btn pill-btn-warm';
    elevExitBtn.textContent = 'Step Out';
    elevExitBtn.addEventListener('click', () => this.engine.exitElevatorNow());

    elevBtns.append(this.elevatorFloor2Btn, this.elevatorFloor1Btn);
    this.elevatorPanel.append(elevHeading, elevBtns, elevExitBtn);

    // ================= BOTTOM ERGONOMIC iPAD ASSIST CONTROLS =================
    const bottomBar = document.createElement('div');
    bottomBar.className = 'hud-bottom-bar';

    const tipPill = document.createElement('div');
    tipPill.className = 'hud-tip-pill';
    tipPill.textContent = '👆 Tap glowing pads or doors to walk · Drag to look 360°';

    const turnRow = document.createElement('div');
    turnRow.className = 'turn-assist-group';

    const turnLeftBtn = document.createElement('button');
    turnLeftBtn.type = 'button';
    turnLeftBtn.className = 'turn-btn';
    turnLeftBtn.textContent = '↺ Turn Left';
    turnLeftBtn.addEventListener('click', () => this.engine.quickTurn('left'));

    const alignBtn = document.createElement('button');
    alignBtn.type = 'button';
    alignBtn.className = 'turn-btn turn-btn-soft';
    alignBtn.textContent = '◎ Face Hall';
    alignBtn.addEventListener('click', () => this.engine.recenterLook());

    const turnAroundBtn = document.createElement('button');
    turnAroundBtn.type = 'button';
    turnAroundBtn.className = 'turn-btn turn-btn-soft';
    turnAroundBtn.textContent = '⇄ 180°';
    turnAroundBtn.addEventListener('click', () => this.engine.quickTurn('around'));

    const turnRightBtn = document.createElement('button');
    turnRightBtn.type = 'button';
    turnRightBtn.className = 'turn-btn';
    turnRightBtn.textContent = 'Turn Right ↻';
    turnRightBtn.addEventListener('click', () => this.engine.quickTurn('right'));

    turnRow.append(turnLeftBtn, alignBtn, turnAroundBtn, turnRightBtn);
    bottomBar.append(tipPill, turnRow);

    // ================= "WHERE AM I?" REVEAL MODAL =================
    this.revealBackdrop = document.createElement('div');
    this.revealBackdrop.className = 'modal-backdrop hidden';
    this.revealBackdrop.setAttribute('role', 'dialog');
    this.revealBackdrop.setAttribute('aria-modal', 'true');

    const revealCard = document.createElement('div');
    revealCard.className = 'reveal-card';

    const revealTitle = document.createElement('div');
    revealTitle.className = 'reveal-kicker';
    revealTitle.textContent = '🌸 Current Location';

    this.revealBody = document.createElement('div');
    this.revealBody.className = 'reveal-body';

    const revealClose = document.createElement('button');
    revealClose.type = 'button';
    revealClose.className = 'pill-btn pill-btn-accent reveal-close-btn';
    revealClose.textContent = 'Keep Exploring!';
    revealClose.addEventListener('click', () => this.closeRevealCard());

    revealCard.append(revealTitle, this.revealBody, revealClose);
    this.revealBackdrop.appendChild(revealCard);
    this.revealBackdrop.addEventListener('click', (e) => {
      if (e.target === this.revealBackdrop) this.closeRevealCard();
    });

    // ================= TEACHER MAP MODAL =================
    this.teacherModal = new TeacherMapModal(layout, routeService, (presetId) => {
      this.engine.resetToPreset(presetId);
    });
    this.teacherModal.setLanguage(initialLang);

    container.append(
      topBar,
      this.toastEl,
      this.contextActionWrap,
      this.elevatorPanel,
      bottomBar,
      this.revealBackdrop,
      this.teacherModal.overlay
    );

    window.addEventListener('click', () => this.closeStartMenu());

    this.engine.subscribe((snap) => this.renderSnapshot(snap));

    if (openTeacherOnStart) {
      this.teacherModal.open();
    }
  }

  private renderSnapshot(snap: NavigationSnapshot): void {
    this.latestSnapshot = snap;
    this.floorBadgeText.textContent = `${snap.floor}F`;
    this.teacherModal.updateSnapshot(snap);

    // Status toast
    if (snap.statusMessage) {
      this.toastEl.textContent = snap.statusMessage;
      this.toastEl.classList.remove('hidden');
    } else {
      this.toastEl.classList.add('hidden');
    }

    // Elevator Cab Button Panel
    if (snap.phase === 'ELEVATOR_CAB_SELECT') {
      this.elevatorPanel.classList.remove('hidden');
      this.elevatorFloor1Btn.classList.toggle('current-floor', snap.floor === 1);
      this.elevatorFloor2Btn.classList.toggle('current-floor', snap.floor === 2);
    } else {
      this.elevatorPanel.classList.add('hidden');
    }

    // Contextual Vertical Transport Action Pill (when standing outside Elevator / Escalator / Stairs!)
    this.contextActionWrap.replaceChildren();
    if (snap.phase === 'IDLE') {
      const elev = this.layout.elevators.find(
        (e) =>
          (snap.floor === 1 && e.lobbyWaypoint1F === snap.currentWaypointId) ||
          (snap.floor === 2 && e.lobbyWaypoint2F === snap.currentWaypointId)
      );
      const esc = this.layout.escalators.find(
        (e) => e.startFloor === snap.floor && e.entryWaypointId === snap.currentWaypointId
      );
      const stair = this.layout.stairs.find(
        (s) =>
          (snap.floor === 1 && s.waypoint1F === snap.currentWaypointId) ||
          (snap.floor === 2 && s.waypoint2F === snap.currentWaypointId)
      );

      if (elev) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'context-action-btn';
        btn.textContent = `🛗 Enter ${elev.nameEn}`;
        btn.addEventListener('click', () => this.engine.interactWithElevator(elev.id));
        this.contextActionWrap.appendChild(btn);
        this.contextActionWrap.classList.remove('hidden');
        return;
      }

      if (esc) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'context-action-btn';
        btn.textContent =
          esc.direction === 'up'
            ? '↗️ Ride Escalator UP to 2F'
            : '↘️ Ride Escalator DOWN to 1F';
        btn.addEventListener('click', () => this.engine.interactWithEscalator(esc.id));
        this.contextActionWrap.appendChild(btn);
        this.contextActionWrap.classList.remove('hidden');
        return;
      }

      if (stair) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'context-action-btn';
        btn.textContent =
          snap.floor === 1
            ? '🪜 Climb West Stairs to 2F'
            : '🪜 Walk Down West Stairs to 1F';
        btn.addEventListener('click', () => this.engine.interactWithStairs(stair.id));
        this.contextActionWrap.appendChild(btn);
        this.contextActionWrap.classList.remove('hidden');
        return;
      }
    }

    this.contextActionWrap.classList.add('hidden');
  }

  private openRevealCard(): void {
    const snap = this.latestSnapshot;
    if (!snap) return;
    this.audio.playRevealChime();
    this.revealBody.replaceChildren();

    const floorTag = document.createElement('div');
    floorTag.className = 'reveal-floor-tag';
    floorTag.textContent = `Floor ${snap.floor}F`;
    this.revealBody.appendChild(floorTag);

    if (snap.nearbyRooms.length === 0) {
      const h = document.createElement('h2');
      h.className = 'reveal-room-name';
      h.textContent = `In the ${snap.floor}F Corridor`;
      const p = document.createElement('p');
      p.className = 'reveal-hint';
      p.textContent =
        'Walk right up to a department door, elevator, or lobby counter to check your arrival!';
      this.revealBody.append(h, p);
    } else {
      for (const room of snap.nearbyRooms) {
        const block = document.createElement('div');
        block.className = 'reveal-room-block';
        block.style.borderLeftColor = room.accentColor;

        const nameEn = document.createElement('h2');
        nameEn.className = 'reveal-room-name';
        nameEn.textContent = room.shortCode
          ? `${room.nameEn} (Reception ${room.shortCode})`
          : room.nameEn;
        block.appendChild(nameEn);

        if (this.lang === 'bi') {
          const nameJa = document.createElement('div');
          nameJa.className = 'reveal-room-ja';
          nameJa.textContent = room.nameJa;
          block.appendChild(nameJa);
        }

        const hint = document.createElement('p');
        hint.className = 'reveal-hint';
        hint.textContent = room.revealHintEn;
        block.appendChild(hint);

        this.revealBody.appendChild(block);
      }
    }

    this.revealBackdrop.classList.remove('hidden');
  }

  private closeRevealCard(): void {
    this.revealBackdrop.classList.add('hidden');
  }

  private toggleStartMenu(): void {
    this.startMenuOpen = !this.startMenuOpen;
    this.startMenu.classList.toggle('hidden', !this.startMenuOpen);
  }

  private closeStartMenu(): void {
    this.startMenuOpen = false;
    this.startMenu.classList.add('hidden');
  }
}
