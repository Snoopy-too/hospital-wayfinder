import type { TeacherRouteService } from '../../application/teacherService';
import type {
  FloorId,
  HospitalLayout,
  LanguageMode,
  NavigationSnapshot,
  RouteTransferInfo,
  TeacherRouteResult,
} from '../../domain/types';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_CUE_PEEKS = 3;
const PEEK_DURATION_MS = 5000;

type MapViewMode = '1f' | '2f' | 'both';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Nurse's Map & Direction Guide modal:
 * - Spacious single-floor focus view (1F / 2F / Both Floors) + Zoom controls for crisp iPad legibility
 * - Bold directional route arrows including halfway UP/DOWN escalator arrows & elevator/stair transfer badges
 * - Hidden Spoken Direction Cues with 3 timed peeks (5 seconds each) for Student A -> Student B pair practice
 */
export class TeacherMapModal {
  readonly overlay: HTMLDivElement;
  private readonly mapContainer: HTMLDivElement;
  private readonly stepsList: HTMLOListElement;
  private readonly startSelect: HTMLSelectElement;
  private readonly destSelect: HTMLSelectElement;
  private readonly showStudentCheckbox: HTMLInputElement;

  // Floor view switcher & zoom controls
  private readonly tab1fBtn: HTMLButtonElement;
  private readonly tab2fBtn: HTMLButtonElement;
  private readonly tabBothBtn: HTMLButtonElement;
  private readonly zoomLabel: HTMLSpanElement;

  // 3-peek × 5-second hidden cues UI elements
  private readonly peekDotsWrap: HTMLDivElement;
  private readonly peekCountLabel: HTMLSpanElement;
  private readonly peekCover: HTMLDivElement;
  private readonly peekCoverMsg: HTMLParagraphElement;
  private readonly peekBtn: HTMLButtonElement;
  private readonly resetPeeksBtn: HTMLButtonElement;
  private readonly timerBanner: HTMLDivElement;
  private readonly timerText: HTMLSpanElement;
  private readonly timerBarFill: HTMLDivElement;

  private activeRoute: TeacherRouteResult | null = null;
  private latestSnapshot: NavigationSnapshot | null = null;
  private lang: LanguageMode = 'bi';
  private isOpen = false;
  private viewMode: MapViewMode = '1f';
  private zoomLevel = 1.0;

  // Peek state
  private peeksRemaining = MAX_CUE_PEEKS;
  private isPeeking = false;
  private peekEndTimestamp = 0;
  private peekTickInterval: number | null = null;
  private peekHideTimeout: number | null = null;

  constructor(
    private readonly layout: HospitalLayout,
    private readonly routeService: TeacherRouteService,
    private readonly onTeleportPreset: (presetId: string) => void
  ) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-backdrop hidden';
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', "Nurse's Map and Direction Guide");

    const card = document.createElement('div');
    card.className = 'teacher-modal-card';

    // Header
    const header = document.createElement('div');
    header.className = 'teacher-modal-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'teacher-modal-title';
    title.textContent = "Sakura Cross Hospital — Nurse's Map";
    const sub = document.createElement('p');
    sub.className = 'teacher-modal-sub';
    sub.textContent =
      'Student A / Nurse view: choose a secret destination and guide your partner! Direction cues allow 3 quick peeks (5s each).';
    titleWrap.append(title, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pill-btn pill-btn-warm';
    closeBtn.textContent = 'Close ✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(titleWrap, closeBtn);

    // Compact Controls Bar
    const controls = document.createElement('div');
    controls.className = 'teacher-controls';

    const startGroup = document.createElement('label');
    startGroup.className = 'teacher-field';
    const startLabel = document.createElement('span');
    startLabel.textContent = 'Start Point';
    this.startSelect = document.createElement('select');
    this.startSelect.className = 'cute-select';
    for (const preset of layout.startPresets) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = `${preset.nameEn} (${preset.nameJa})`;
      this.startSelect.appendChild(opt);
    }
    startGroup.append(startLabel, this.startSelect);

    const destGroup = document.createElement('label');
    destGroup.className = 'teacher-field';
    const destLabel = document.createElement('span');
    destLabel.textContent = 'Secret Destination';
    this.destSelect = document.createElement('select');
    this.destSelect.className = 'cute-select';
    const sortedRooms = [...layout.rooms].sort((a, b) =>
      a.floor !== b.floor ? a.floor - b.floor : a.nameEn.localeCompare(b.nameEn)
    );
    for (const room of sortedRooms) {
      const opt = document.createElement('option');
      opt.value = room.id;
      opt.textContent = `${room.floor}F — ${room.nameEn} (${room.nameJa})`;
      if (room.id === '2f_gift_shop') opt.selected = true;
      this.destSelect.appendChild(opt);
    }
    destGroup.append(destLabel, this.destSelect);

    const randomBtn = document.createElement('button');
    randomBtn.type = 'button';
    randomBtn.className = 'pill-btn pill-btn-accent';
    randomBtn.textContent = '🎲 Random';
    randomBtn.addEventListener('click', () => {
      const candidates = sortedRooms.filter(
        (r) => r.id !== '1f_main_entrance' && r.category !== 'restroom'
      );
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        this.destSelect.value = pick.id;
        this.recomputeRoute(true);
      }
    });

    const resetToStartBtn = document.createElement('button');
    resetToStartBtn.type = 'button';
    resetToStartBtn.className = 'pill-btn';
    resetToStartBtn.textContent = 'Move to Start';
    resetToStartBtn.addEventListener('click', () => {
      this.onTeleportPreset(this.startSelect.value);
    });

    const liveToggleLabel = document.createElement('label');
    liveToggleLabel.className = 'teacher-checkbox';
    this.showStudentCheckbox = document.createElement('input');
    this.showStudentCheckbox.type = 'checkbox';
    this.showStudentCheckbox.checked = true;
    const chkText = document.createElement('span');
    chkText.textContent = 'Live dot';
    liveToggleLabel.append(this.showStudentCheckbox, chkText);

    controls.append(startGroup, destGroup, randomBtn, resetToStartBtn, liveToggleLabel);

    // Main Body: Left = Floor Switcher + Big Zoomable Map Canvas, Right = 3-Peek Spoken Direction Cues
    const body = document.createElement('div');
    body.className = 'teacher-body';

    const mapStage = document.createElement('div');
    mapStage.className = 'map-stage';

    // Map View Toolbar (1F / 2F / Both + Zoom - / 100% / +)
    const mapToolbar = document.createElement('div');
    mapToolbar.className = 'map-toolbar';

    const floorTabs = document.createElement('div');
    floorTabs.className = 'floor-tab-group';

    this.tab1fBtn = document.createElement('button');
    this.tab1fBtn.type = 'button';
    this.tab1fBtn.className = 'floor-tab-btn';
    this.tab1fBtn.addEventListener('click', () => this.setViewMode('1f'));

    this.tab2fBtn = document.createElement('button');
    this.tab2fBtn.type = 'button';
    this.tab2fBtn.className = 'floor-tab-btn';
    this.tab2fBtn.addEventListener('click', () => this.setViewMode('2f'));

    this.tabBothBtn = document.createElement('button');
    this.tabBothBtn.type = 'button';
    this.tabBothBtn.className = 'floor-tab-btn';
    this.tabBothBtn.textContent = '⊞ Both Floors';
    this.tabBothBtn.addEventListener('click', () => this.setViewMode('both'));

    floorTabs.append(this.tab1fBtn, this.tab2fBtn, this.tabBothBtn);

    const zoomControls = document.createElement('div');
    zoomControls.className = 'zoom-control-group';

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.className = 'zoom-btn';
    zoomOutBtn.setAttribute('aria-label', 'Zoom out map');
    zoomOutBtn.textContent = '−';
    zoomOutBtn.addEventListener('click', () => this.adjustZoom(-0.25));

    this.zoomLabel = document.createElement('span');
    this.zoomLabel.className = 'zoom-label';
    this.zoomLabel.textContent = '100%';

    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.className = 'zoom-btn';
    zoomInBtn.setAttribute('aria-label', 'Zoom in map');
    zoomInBtn.textContent = '+';
    zoomInBtn.addEventListener('click', () => this.adjustZoom(0.25));

    const zoomResetBtn = document.createElement('button');
    zoomResetBtn.type = 'button';
    zoomResetBtn.className = 'zoom-btn zoom-btn-fit';
    zoomResetBtn.textContent = 'Fit';
    zoomResetBtn.addEventListener('click', () => {
      this.zoomLevel = 1.0;
      this.renderMaps();
    });

    zoomControls.append(zoomOutBtn, this.zoomLabel, zoomInBtn, zoomResetBtn);
    mapToolbar.append(floorTabs, zoomControls);

    this.mapContainer = document.createElement('div');
    this.mapContainer.className = 'teacher-maps-grid single-floor';

    mapStage.append(mapToolbar, this.mapContainer);

    // Right Panel: 3-Peek Spoken Direction Cues
    const cuesBox = document.createElement('div');
    cuesBox.className = 'teacher-cues-panel';

    const cuesHead = document.createElement('div');
    cuesHead.className = 'cues-panel-header';

    const cuesTitle = document.createElement('h3');
    cuesTitle.textContent = 'Spoken Direction Cues';

    const peekMeta = document.createElement('div');
    peekMeta.className = 'peek-meta';
    this.peekDotsWrap = document.createElement('div');
    this.peekDotsWrap.className = 'peek-dots';
    this.peekCountLabel = document.createElement('span');
    this.peekCountLabel.className = 'peek-count-label';
    peekMeta.append(this.peekDotsWrap, this.peekCountLabel);
    cuesHead.append(cuesTitle, peekMeta);

    // Active 5-second countdown banner (visible only while peeking)
    this.timerBanner = document.createElement('div');
    this.timerBanner.className = 'peek-timer-banner hidden';

    const timerTopRow = document.createElement('div');
    timerTopRow.className = 'peek-timer-top';
    this.timerText = document.createElement('span');
    this.timerText.className = 'peek-timer-text';
    this.timerText.textContent = '⏱ Hiding in 5s';

    const hideNowBtn = document.createElement('button');
    hideNowBtn.type = 'button';
    hideNowBtn.className = 'peek-hide-now-btn';
    hideNowBtn.textContent = 'Hide now';
    hideNowBtn.addEventListener('click', () => this.hideCuesImmediately());

    timerTopRow.append(this.timerText, hideNowBtn);

    const timerTrack = document.createElement('div');
    timerTrack.className = 'peek-timer-track';
    this.timerBarFill = document.createElement('div');
    this.timerBarFill.className = 'peek-timer-fill';
    timerTrack.appendChild(this.timerBarFill);
    this.timerBanner.append(timerTopRow, timerTrack);

    // Hidden cover card (default state!)
    this.peekCover = document.createElement('div');
    this.peekCover.className = 'peek-cover-card';

    const coverIcon = document.createElement('div');
    coverIcon.className = 'peek-cover-icon';
    coverIcon.textContent = '🙈';

    const coverHeading = document.createElement('div');
    coverHeading.className = 'peek-cover-heading';
    coverHeading.textContent = 'Direction Cues Hidden';

    this.peekCoverMsg = document.createElement('p');
    this.peekCoverMsg.className = 'peek-cover-msg';

    this.peekBtn = document.createElement('button');
    this.peekBtn.type = 'button';
    this.peekBtn.className = 'pill-btn pill-btn-accent peek-action-btn';
    this.peekBtn.addEventListener('click', () => this.triggerPeek());

    this.resetPeeksBtn = document.createElement('button');
    this.resetPeeksBtn.type = 'button';
    this.resetPeeksBtn.className = 'pill-btn pill-btn-warm peek-reset-btn hidden';
    this.resetPeeksBtn.textContent = '🔄 Reset Peeks (New Round)';
    this.resetPeeksBtn.addEventListener('click', () => this.resetPeeks());

    this.peekCover.append(
      coverIcon,
      coverHeading,
      this.peekCoverMsg,
      this.peekBtn,
      this.resetPeeksBtn
    );

    this.stepsList = document.createElement('ol');
    this.stepsList.className = 'teacher-steps-list hidden';

    cuesBox.append(cuesHead, this.timerBanner, this.peekCover, this.stepsList);

    body.append(mapStage, cuesBox);
    card.append(header, controls, body);
    this.overlay.appendChild(card);

    this.startSelect.addEventListener('change', () => this.recomputeRoute(true));
    this.destSelect.addEventListener('change', () => this.recomputeRoute(false));
    this.showStudentCheckbox.addEventListener('change', () => this.renderMaps());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    this.syncPeekUi();
    this.recomputeRoute(true);
  }

  open(): void {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.syncPeekUi();
    this.renderMaps();
  }

  close(): void {
    this.isOpen = false;
    this.hideCuesImmediately();
    this.overlay.classList.add('hidden');
  }

  setLanguage(lang: LanguageMode): void {
    this.lang = lang;
    if (this.isOpen) {
      this.renderSteps();
      this.renderMaps();
    }
  }

  updateSnapshot(snap: NavigationSnapshot): void {
    this.latestSnapshot = snap;
    if (this.isOpen) {
      this.renderMaps();
    }
  }

  private setViewMode(mode: MapViewMode): void {
    this.viewMode = mode;
    if (mode === 'both') {
      this.zoomLevel = 1.0;
    }
    this.renderMaps();
  }

  private adjustZoom(delta: number): void {
    this.zoomLevel = Math.max(1.0, Math.min(2.0, Number((this.zoomLevel + delta).toFixed(2))));
    this.renderMaps();
  }

  private triggerPeek(): void {
    if (this.isPeeking || this.peeksRemaining <= 0) return;

    this.peeksRemaining -= 1;
    this.isPeeking = true;
    this.peekEndTimestamp = performance.now() + PEEK_DURATION_MS;
    this.syncPeekUi();

    this.clearPeekTimers();

    const updateTimer = () => {
      const remainingMs = Math.max(0, this.peekEndTimestamp - performance.now());
      const secs = Math.ceil(remainingMs / 1000);
      this.timerText.textContent = `⏱ Hiding in ${secs}s`;
      const pct = Math.max(0, Math.min(100, (remainingMs / PEEK_DURATION_MS) * 100));
      this.timerBarFill.style.width = `${pct}%`;
    };

    updateTimer();
    this.peekTickInterval = window.setInterval(updateTimer, 50);
    this.peekHideTimeout = window.setTimeout(() => {
      this.hideCuesImmediately();
    }, PEEK_DURATION_MS);
  }

  private hideCuesImmediately(): void {
    this.clearPeekTimers();
    this.isPeeking = false;
    this.syncPeekUi();
  }

  private resetPeeks(): void {
    this.clearPeekTimers();
    this.isPeeking = false;
    this.peeksRemaining = MAX_CUE_PEEKS;
    this.syncPeekUi();
  }

  private clearPeekTimers(): void {
    if (this.peekTickInterval !== null) {
      window.clearInterval(this.peekTickInterval);
      this.peekTickInterval = null;
    }
    if (this.peekHideTimeout !== null) {
      window.clearTimeout(this.peekHideTimeout);
      this.peekHideTimeout = null;
    }
  }

  private syncPeekUi(): void {
    this.peekDotsWrap.replaceChildren();
    for (let i = 0; i < MAX_CUE_PEEKS; i++) {
      const dot = document.createElement('span');
      dot.className = i < this.peeksRemaining ? 'peek-dot active' : 'peek-dot used';
      this.peekDotsWrap.appendChild(dot);
    }
    this.peekCountLabel.textContent = `${this.peeksRemaining}/${MAX_CUE_PEEKS} left`;

    if (this.isPeeking) {
      this.peekCover.classList.add('hidden');
      this.timerBanner.classList.remove('hidden');
      this.stepsList.classList.remove('hidden');
    } else {
      this.peekCover.classList.remove('hidden');
      this.timerBanner.classList.add('hidden');
      this.stepsList.classList.add('hidden');

      if (this.peeksRemaining > 0) {
        this.peekBtn.disabled = false;
        this.peekBtn.classList.remove('hidden');
        this.peekBtn.textContent = `👀 Peek at Cues (5s) · ${this.peeksRemaining} left`;
        this.peekCoverMsg.textContent =
          'Try explaining the route in your own English first! You can peek up to 3 times for 5 seconds each.';
      } else {
        this.peekBtn.disabled = true;
        this.peekBtn.classList.add('hidden');
        this.peekCoverMsg.textContent =
          'All 3 peeks used! Rely on your own English to guide Student B, or tap Reset when starting a new round.';
      }

      this.resetPeeksBtn.classList.toggle('hidden', this.peeksRemaining === MAX_CUE_PEEKS);
    }
  }

  private recomputeRoute(focusStartFloor: boolean): void {
    this.activeRoute = this.routeService.buildRoute(
      this.startSelect.value,
      this.destSelect.value
    );
    if (focusStartFloor && this.viewMode !== 'both') {
      const startPreset = this.layout.startPresets.find((p) => p.id === this.startSelect.value);
      if (startPreset) {
        this.viewMode = startPreset.floor === 1 ? '1f' : '2f';
      }
    }
    this.renderSteps();
    this.renderMaps();
  }

  private renderSteps(): void {
    this.stepsList.replaceChildren();
    if (!this.activeRoute) return;

    for (const step of this.activeRoute.steps) {
      const li = document.createElement('li');
      li.className = `step-item step-${step.kind}`;

      const badge = document.createElement('span');
      badge.className = 'step-floor-pill';
      badge.textContent = `${step.floor}F`;

      const textWrap = document.createElement('div');
      const en = document.createElement('div');
      en.className = 'step-en';
      en.textContent = step.instructionEn;
      textWrap.appendChild(en);

      if (this.lang === 'bi') {
        const ja = document.createElement('div');
        ja.className = 'step-ja';
        ja.textContent = step.instructionJa;
        textWrap.appendChild(ja);
      }

      li.append(badge, textWrap);
      this.stepsList.appendChild(li);
    }
  }

  private syncFloorTabs(): void {
    const startPreset = this.layout.startPresets.find((p) => p.id === this.startSelect.value);
    const destRoom = this.layout.rooms.find((r) => r.id === this.destSelect.value);

    const tagForFloor = (f: FloorId): string => {
      const parts: string[] = [];
      if (startPreset?.floor === f) parts.push('Start');
      if (destRoom?.floor === f) parts.push('Goal ★');
      return parts.length > 0 ? ` (${parts.join(' · ')})` : '';
    };

    this.tab1fBtn.textContent = `🌸 1F${tagForFloor(1)}`;
    this.tab2fBtn.textContent = `✨ 2F${tagForFloor(2)}`;

    this.tab1fBtn.classList.toggle('active', this.viewMode === '1f');
    this.tab2fBtn.classList.toggle('active', this.viewMode === '2f');
    this.tabBothBtn.classList.toggle('active', this.viewMode === 'both');
    this.zoomLabel.textContent = `${Math.round(this.zoomLevel * 100)}%`;
  }

  private renderMaps(): void {
    this.syncFloorTabs();
    this.mapContainer.replaceChildren();
    this.mapContainer.classList.toggle('single-floor', this.viewMode !== 'both');
    this.mapContainer.classList.toggle('both-floors', this.viewMode === 'both');

    if (this.viewMode === '1f') {
      this.mapContainer.append(this.buildFloorCard(1));
    } else if (this.viewMode === '2f') {
      this.mapContainer.append(this.buildFloorCard(2));
    } else {
      this.mapContainer.append(this.buildFloorCard(1), this.buildFloorCard(2));
    }
  }

  private buildFloorCard(floor: FloorId): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cute-floor-card';

    const hdr = document.createElement('div');
    hdr.className = `cute-floor-header floor-${floor}`;
    const hdrTitle = document.createElement('span');
    hdrTitle.textContent =
      floor === 1
        ? '🌸 1F — Entrance, ER, Pharmacy & Diagnostics'
        : '✨ 2F — Gift Shop, Outpatient Clinics, ICU & GCU';

    const hdrTip = document.createElement('span');
    hdrTip.className = 'floor-hdr-tip';
    hdrTip.textContent = 'Tap any room pill to set destination';
    hdr.append(hdrTitle, hdrTip);

    const scrollViewport = document.createElement('div');
    scrollViewport.className = 'floor-svg-scroll';

    // Map world X in [-33.5, +33.5] (width 67), Z in [-20.5, +23.5] (height 44)
    const svg = svgEl('svg', {
      viewBox: '-33.5 -20.5 67 44',
      class: 'cute-floor-svg',
    });
    if (this.zoomLevel > 1.0) {
      svg.style.width = `${Math.round(this.zoomLevel * 100)}%`;
    }

    // Reusable SVG arrowhead marker definitions
    const defs = svgEl('defs');
    const makeArrowMarker = (id: string, color: string) => {
      const m = svgEl('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: '7.5',
        refY: '5',
        markerWidth: '4.6',
        markerHeight: '4.6',
        orient: 'auto-start-reverse',
      });
      m.appendChild(svgEl('path', { d: 'M 0 1 L 9 5 L 0 9 z', fill: color }));
      return m;
    };
    defs.appendChild(makeArrowMarker(`arrow-route-f${floor}`, '#d94862'));
    defs.appendChild(makeArrowMarker(`arrow-up-f${floor}`, '#2b9373'));
    defs.appendChild(makeArrowMarker(`arrow-down-f${floor}`, '#d9643a'));
    svg.appendChild(defs);

    // Warm cream storybook paper background
    svg.appendChild(
      svgEl('rect', {
        x: -33.5,
        y: -20.5,
        width: 67,
        height: 44,
        rx: 2.2,
        fill: '#fff9f0',
      })
    );

    // Building soft pastel silhouette backdrop
    svg.appendChild(
      svgEl('rect', {
        x: -23.5,
        y: -17,
        width: 47,
        height: 26,
        rx: 1.8,
        fill: floor === 1 ? '#f5eadb' : '#eef4f8',
        stroke: '#dec9b0',
        'stroke-width': 0.35,
      })
    );
    // Rotunda silhouette
    svg.appendChild(
      svgEl('circle', {
        cx: 0,
        cy: 14,
        r: 6.6,
        fill: '#f7e5cf',
        stroke: '#d8b792',
        'stroke-width': 0.35,
      })
    );

    // Corridors
    for (const corr of this.layout.corridors) {
      svg.appendChild(
        svgEl('rect', {
          x: corr.xMin,
          y: corr.zMin,
          width: corr.xMax - corr.xMin,
          height: corr.zMax - corr.zMin,
          rx: 0.6,
          fill: '#fffdf8',
          stroke: '#e3d3bf',
          'stroke-width': 0.22,
        })
      );
      if (corr.stripeColor) {
        const w = corr.xMax - corr.xMin;
        const d = corr.zMax - corr.zMin;
        const horiz = w > d;
        svg.appendChild(
          svgEl('line', {
            x1: horiz ? corr.xMin + 0.8 : (corr.xMin + corr.xMax) / 2,
            y1: horiz ? (corr.zMin + corr.zMax) / 2 : corr.zMin + 0.8,
            x2: horiz ? corr.xMax - 0.8 : (corr.xMin + corr.xMax) / 2,
            y2: horiz ? (corr.zMin + corr.zMax) / 2 : corr.zMax - 0.8,
            stroke: corr.stripeColor,
            'stroke-width': 0.45,
            'stroke-opacity': 0.4,
            'stroke-linecap': 'round',
          })
        );
      }
    }

    // Central Courtyard / Open Atrium
    svg.appendChild(
      svgEl('rect', {
        x: -5.8,
        y: -5.6,
        width: 7.2,
        height: 9.2,
        rx: 1.0,
        fill: floor === 1 ? '#d7ecd0' : '#f2f7fa',
        stroke: floor === 1 ? '#9ec995' : '#b7d4e6',
        'stroke-width': 0.28,
        'stroke-dasharray': floor === 2 ? '0.8 0.5' : 'none',
      })
    );

    const sakuraText = svgEl('text', {
      x: -2.2,
      y: -0.7,
      'text-anchor': 'middle',
      'font-size': floor === 1 ? 2.4 : 1.35,
      fill: '#7fa6bf',
      'font-weight': '800',
    });
    sakuraText.textContent = floor === 1 ? '🌸' : 'Atrium';
    svg.appendChild(sakuraText);

    // Split Escalator Lanes (Left = UP 1F->2F at x=3.3, Right = DOWN 2F->1F at x=6.1)
    this.drawEscalatorLanes(svg);

    // Elevators
    for (const elev of this.layout.elevators) {
      svg.appendChild(
        svgEl('rect', {
          x: elev.cabX - 1.7,
          y: elev.cabZ - 1.5,
          width: 3.4,
          height: 3.0,
          rx: 0.6,
          fill: elev.accentColor,
          stroke: '#ffffff',
          'stroke-width': 0.28,
        })
      );
      const t = svgEl('text', {
        x: elev.cabX,
        y: elev.cabZ + 0.45,
        'text-anchor': 'middle',
        'font-size': 1.2,
        fill: '#ffffff',
        'font-weight': '900',
      });
      t.textContent = 'ELV';
      svg.appendChild(t);
    }

    // West Stairs
    svg.appendChild(
      svgEl('rect', {
        x: -27.2,
        y: -3.2,
        width: 4.8,
        height: 4.4,
        rx: 0.7,
        fill: '#89ba93',
        stroke: '#ffffff',
        'stroke-width': 0.28,
      })
    );
    const stLbl = svgEl('text', {
      x: -24.8,
      y: -0.6,
      'text-anchor': 'middle',
      'font-size': 1.15,
      fill: '#ffffff',
      'font-weight': '900',
    });
    stLbl.textContent = 'STAIRS';
    svg.appendChild(stLbl);

    // Highlighted Planned Route on this floor (with walking direction chevrons + vertical transfer arrows!)
    if (this.activeRoute) {
      const wpMap = new Map(this.layout.waypoints.map((w) => [w.id, w]));
      const segmentPts: Array<[number, number]> = [];
      for (const wpId of this.activeRoute.pathWaypointIds) {
        const w = wpMap.get(wpId);
        if (w && w.floor === floor) {
          segmentPts.push([w.x, w.z]);
        } else if (segmentPts.length > 1) {
          this.drawDirectionalRoutePolyline(svg, segmentPts, '#e35670');
          segmentPts.length = 0;
        } else {
          segmentPts.length = 0;
        }
      }
      if (segmentPts.length > 1) {
        this.drawDirectionalRoutePolyline(svg, segmentPts, '#e35670');
      }

      // Draw bold UP/DOWN halfway Escalator arrows & Elevator/Stair transfer badges!
      for (const transfer of this.activeRoute.transfers) {
        this.drawTransferOverlay(svg, floor, transfer);
      }

      // Bright START pin on the starting floor
      const startWp = wpMap.get(this.activeRoute.startWaypointId);
      if (startWp && startWp.floor === floor) {
        this.drawStartBadge(svg, startWp.x, startWp.z);
      }
    }

    // Student's walked breadcrumb trail (if enabled)
    if (this.showStudentCheckbox.checked && this.latestSnapshot) {
      const wpMap = new Map(this.layout.waypoints.map((w) => [w.id, w]));
      const trail: Array<[number, number]> = [];
      for (const wpId of this.latestSnapshot.visitedWaypointIds) {
        const w = wpMap.get(wpId);
        if (w && w.floor === floor) {
          trail.push([w.x, w.z]);
        }
      }
      if (trail.length > 1) {
        const pointsAttr = trail.map(([x, z]) => `${x},${z}`).join(' ');
        svg.appendChild(
          svgEl('polyline', {
            points: pointsAttr,
            fill: 'none',
            stroke: '#4fa3d1',
            'stroke-width': 0.55,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'stroke-dasharray': '0.8 0.5',
          })
        );
      }
    }

    // Room Pill Badges on this floor with larger, crisp typography!
    const chipOverrides: Record<string, { x: number; z: number; label: string }> = {
      // 1F
      '1f_main_entrance': { x: 0, z: 21.4, label: 'Main Entrance' },
      '1f_info_desk': { x: 0, z: 14.0, label: 'Info Desk' },
      '1f_reception': { x: -11.4, z: 15.2, label: 'Reception / Pay' },
      '1f_cafe': { x: 10.8, z: 15.2, label: 'Sakura Café' },
      '1f_security': { x: -21.6, z: 10.2, label: 'Security Ctr' },
      '1f_pharmacy': { x: -12.0, z: 10.2, label: 'Pharmacy' },
      '1f_er': { x: 12.2, z: 10.2, label: 'ER (Emergency)' },
      '1f_family_waiting': { x: 22.0, z: 10.2, label: 'Family Wait' },
      '1f_restroom_w': { x: -14.0, z: 2.3, label: '1F West WC' },
      '1f_restroom_e': { x: 15.0, z: 2.3, label: '1F East WC' },
      '1f_checkup': { x: -14.5, z: -1.4, label: 'Health Check' },
      '1f_fax_corner': { x: -13.6, z: -4.2, label: 'Rx & FAX' },
      '1f_central_lab': { x: 15.0, z: -2.4, label: 'Central Lab' },
      '1f_courtyard': { x: -2.2, z: 2.0, label: 'Courtyard' },
      '1f_admission': { x: -27.2, z: 3.1, label: 'Admission' },
      '1f_rehab': { x: -27.2, z: -5.8, label: 'Rehab Ctr' },
      '1f_er_entrance': { x: 27.4, z: 3.1, label: 'ER Entrance' },
      '1f_infectious': { x: 27.4, z: -5.8, label: 'Infectious' },
      '1f_social_work': { x: -24.2, z: -11.6, label: 'Social Work' },
      '1f_med_counseling': { x: -8.0, z: -11.6, label: 'Med Counsel' },
      '1f_radiology': { x: 6.2, z: -11.6, label: 'Radiology' },
      '1f_restroom_n': { x: 24.0, z: -11.6, label: '1F North WC' },
      '1f_dietitian': { x: -21.2, z: -14.6, label: 'Dietitian' },
      '1f_nutrition': { x: -14.0, z: -18.2, label: 'Nutrition Dept' },
      '1f_ultrasound': { x: 21.4, z: -14.6, label: 'ECG / Echo' },
      '1f_mri': { x: 14.0, z: -18.2, label: 'MRI & CT' },
      // 2F
      '2f_sky_lounge': { x: 0, z: 21.4, label: '2F Sky Lounge' },
      '2f_nursing_room': { x: -11.2, z: 15.2, label: 'Nursing Room' },
      '2f_reading_lounge': { x: 11.4, z: 15.2, label: 'Patient Library' },
      '2f_internal_med': { x: -21.6, z: 10.2, label: 'B: Internal Med' },
      '2f_ophthalmology': { x: -11.4, z: 10.2, label: 'A: Ophthal.' },
      '2f_blood_lab': { x: 12.2, z: 10.2, label: 'J: Blood Lab' },
      '2f_dental': { x: 22.0, z: 10.2, label: 'Dental / Oral' },
      '2f_restroom_w': { x: -14.0, z: 2.3, label: '2F West WC' },
      '2f_restroom_e': { x: 15.0, z: 2.3, label: '2F East WC' },
      '2f_orthopedics': { x: -14.5, z: -1.4, label: 'F: Orthopedics' },
      '2f_gift_shop': { x: -13.6, z: -4.2, label: '🎁 Gift Shop' },
      '2f_endoscopy': { x: 15.0, z: -2.4, label: 'L: Endoscopy' },
      '2f_obgyn': { x: -27.2, z: 3.1, label: 'D: OB/GYN' },
      '2f_surgery': { x: -27.2, z: -5.8, label: 'C: Surgery' },
      '2f_cardiovascular': { x: 27.4, z: 3.1, label: 'Cardiovasc.' },
      '2f_cardiology': { x: 27.4, z: -5.8, label: 'M: Cardiology' },
      '2f_dermatology': { x: -24.2, z: -11.6, label: 'H: Derm.' },
      '2f_ent': { x: -8.0, z: -11.6, label: 'G: ENT Clinic' },
      '2f_chemotherapy': { x: 6.2, z: -11.6, label: 'O: Day Treat' },
      '2f_restroom_n': { x: 24.0, z: -11.6, label: '2F North WC' },
      '2f_pediatrics': { x: -21.2, z: -14.6, label: 'Pediatrics' },
      '2f_gcu': { x: -14.0, z: -18.2, label: '★ GCU ★' },
      '2f_icu_waiting': { x: 21.6, z: -14.6, label: 'ICU Waiting' },
      '2f_icu': { x: 14.0, z: -18.2, label: '❤ ICU ❤' },
    };

    const floorRooms = this.layout.rooms.filter((r) => r.floor === floor);
    for (const room of floorRooms) {
      const isSelectedDest = this.activeRoute?.destinationRoomId === room.id;
      const spec = chipOverrides[room.id];
      const lx = spec ? spec.x : room.doorX;
      const lz = spec ? spec.z : room.doorZ;
      const shortLabel = spec
        ? spec.label
        : room.nameEn.length > 14
          ? `${room.nameEn.slice(0, 13)}…`
          : room.nameEn;

      const pillW = Math.max(5.0, shortLabel.length * 0.62 + 1.35);
      const pillH = 2.25;

      const gRoom = svgEl('g', { class: 'map-room-chip', style: 'cursor:pointer' });
      gRoom.addEventListener('click', () => {
        this.destSelect.value = room.id;
        this.recomputeRoute(false);
      });

      gRoom.appendChild(
        svgEl('rect', {
          x: lx - pillW / 2,
          y: lz - pillH / 2,
          width: pillW,
          height: pillH,
          rx: 1.0,
          fill: isSelectedDest ? '#ffe066' : room.accentColor,
          stroke: isSelectedDest ? '#d9485f' : '#ffffff',
          'stroke-width': isSelectedDest ? 0.48 : 0.24,
        })
      );

      const txt = svgEl('text', {
        x: lx,
        y: lz + 0.39,
        'text-anchor': 'middle',
        'font-size': 1.06,
        'font-weight': '800',
        fill: isSelectedDest ? '#3a2525' : '#ffffff',
      });
      txt.textContent = shortLabel;
      gRoom.appendChild(txt);
      svg.appendChild(gRoom);
    }

    // Live Student Position Avatar Dot
    if (
      this.showStudentCheckbox.checked &&
      this.latestSnapshot &&
      this.latestSnapshot.floor === floor
    ) {
      const { x, z } = this.latestSnapshot.pose;
      svg.appendChild(
        svgEl('circle', {
          cx: x,
          cy: z,
          r: 1.35,
          fill: '#4fa3d1',
          'fill-opacity': 0.28,
        })
      );
      svg.appendChild(
        svgEl('circle', {
          cx: x,
          cy: z,
          r: 0.78,
          fill: '#2b82b8',
          stroke: '#ffffff',
          'stroke-width': 0.3,
        })
      );
    }

    scrollViewport.appendChild(svg);
    wrap.append(hdr, scrollViewport);
    return wrap;
  }

  private drawEscalatorLanes(svg: SVGSVGElement): void {
    // Outer escalator well container
    svg.appendChild(
      svgEl('rect', {
        x: 2.0,
        y: -4.4,
        width: 5.5,
        height: 8.4,
        rx: 0.8,
        fill: '#fff3e6',
        stroke: '#e3a576',
        'stroke-width': 0.26,
      })
    );

    // Left lane: UP Escalator (x=3.3)
    svg.appendChild(
      svgEl('rect', {
        x: 2.35,
        y: -4.05,
        width: 2.1,
        height: 7.7,
        rx: 0.45,
        fill: '#e6f6ef',
        stroke: '#9ad4bc',
        'stroke-width': 0.18,
      })
    );

    // Right lane: DOWN Escalator (x=6.1)
    svg.appendChild(
      svgEl('rect', {
        x: 5.05,
        y: -4.05,
        width: 2.1,
        height: 7.7,
        rx: 0.45,
        fill: '#fdece4',
        stroke: '#ebb096',
        'stroke-width': 0.18,
      })
    );

    // Subtle step tread lines inside both escalator lanes
    for (let sz = -3.3; sz <= 3.1; sz += 0.9) {
      svg.appendChild(
        svgEl('line', {
          x1: 2.6,
          y1: sz,
          x2: 4.2,
          y2: sz,
          stroke: '#b6dfd0',
          'stroke-width': 0.14,
        })
      );
      svg.appendChild(
        svgEl('line', {
          x1: 5.3,
          y1: sz,
          x2: 6.9,
          y2: sz,
          stroke: '#f0c5b0',
          'stroke-width': 0.14,
        })
      );
    }

    const upLbl = svgEl('text', {
      x: 3.4,
      y: -2.55,
      'text-anchor': 'middle',
      'font-size': 0.85,
      fill: '#3c8c6f',
      'font-weight': '900',
    });
    upLbl.textContent = '↑UP';
    svg.appendChild(upLbl);

    const dnLbl = svgEl('text', {
      x: 6.1,
      y: 3.1,
      'text-anchor': 'middle',
      'font-size': 0.85,
      fill: '#b55e3c',
      'font-weight': '900',
    });
    dnLbl.textContent = '↓DN';
    svg.appendChild(dnLbl);
  }

  private drawDirectionalRoutePolyline(
    svg: SVGSVGElement,
    pts: Array<[number, number]>,
    stroke: string
  ): void {
    const pointsAttr = pts.map(([x, z]) => `${x},${z}`).join(' ');
    svg.appendChild(
      svgEl('polyline', {
        points: pointsAttr,
        fill: 'none',
        stroke: '#ffffff',
        'stroke-width': 1.25,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.85,
      })
    );
    svg.appendChild(
      svgEl('polyline', {
        points: pointsAttr,
        fill: 'none',
        stroke,
        'stroke-width': 0.72,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );

    // Draw small directional arrowheads along walking segments so travel direction is clear
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2) continue;

      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      const deg = (Math.atan2(dz, dx) * 180) / Math.PI;
      const tri = svgEl('polygon', {
        points: '0.75,0 -0.45,-0.52 -0.45,0.52',
        fill: stroke,
        stroke: '#ffffff',
        'stroke-width': 0.14,
        transform: `translate(${mx}, ${mz}) rotate(${deg})`,
      });
      svg.appendChild(tri);
    }
  }

  /**
   * Draws unmistakable halfway escalator arrows (UP/DOWN) and elevator/stair transfer arrows
   * plus clickable badges that switch straight to the connected floor!
   */
  private drawTransferOverlay(
    svg: SVGSVGElement,
    floor: FloorId,
    transfer: RouteTransferInfo
  ): void {
    const isDeparture = transfer.fromFloor === floor;
    const isArrival = transfer.toFloor === floor;
    if (!isDeparture && !isArrival) return;

    const targetTab: MapViewMode = transfer.fromFloor === floor
      ? transfer.toFloor === 1 ? '1f' : '2f'
      : transfer.fromFloor === 1 ? '1f' : '2f';

    const color = transfer.direction === 'up' ? '#238c6c' : '#d65b33';
    const markerId =
      transfer.direction === 'up' ? `url(#arrow-up-f${floor})` : `url(#arrow-down-f${floor})`;

    const drawArrowSegment = (x1: number, y1: number, x2: number, y2: number) => {
      svg.appendChild(
        svgEl('line', {
          x1,
          y1,
          x2,
          y2,
          stroke: '#ffffff',
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
        })
      );
      svg.appendChild(
        svgEl('line', {
          x1,
          y1,
          x2,
          y2,
          stroke: color,
          'stroke-width': 0.9,
          'stroke-linecap': 'round',
          'marker-end': markerId,
        })
      );
    };

    const drawTransferPill = (cx: number, cy: number, text: string) => {
      const g = svgEl('g', { style: 'cursor:pointer' });
      g.addEventListener('click', () => {
        if (this.viewMode !== 'both') {
          this.setViewMode(targetTab);
        }
      });
      const w = Math.max(5.4, text.length * 0.58 + 1.1);
      g.appendChild(
        svgEl('rect', {
          x: cx - w / 2,
          y: cy - 1.05,
          width: w,
          height: 2.1,
          rx: 1.05,
          fill: color,
          stroke: '#ffffff',
          'stroke-width': 0.28,
        })
      );
      const t = svgEl('text', {
        x: cx,
        y: cy + 0.36,
        'text-anchor': 'middle',
        'font-size': 0.95,
        'font-weight': '900',
        fill: '#ffffff',
      });
      t.textContent = text;
      g.appendChild(t);
      svg.appendChild(g);
    };

    if (transfer.kind === 'escalator') {
      if (transfer.direction === 'up') {
        // UP Escalator lane x = 3.3 (1F bottom z=+6 -> halfway z=-0.2; 2F halfway z=+0.2 -> top z=-7.2)
        if (isDeparture) {
          drawArrowSegment(3.3, 6.0, 3.3, -0.3);
          drawTransferPill(3.3, -2.0, '↑ UP to 2F');
        } else {
          drawArrowSegment(3.3, 0.6, 3.3, -7.2);
          drawTransferPill(3.3, 2.2, '↑ from 1F');
        }
      } else {
        // DOWN Escalator lane x = 6.1 (2F top z=-8 -> halfway z=+0.3; 1F halfway z=-0.3 -> bottom z=+5.4)
        if (isDeparture) {
          drawArrowSegment(6.1, -8.0, 6.1, 0.3);
          drawTransferPill(6.1, 2.1, '↓ DN to 1F');
        } else {
          drawArrowSegment(6.1, -0.6, 6.1, 5.4);
          drawTransferPill(6.1, -2.2, '↓ from 2F');
        }
      }
      return;
    }

    if (transfer.kind === 'elevator') {
      const elev = this.layout.elevators.find((e) => e.id === transfer.transportId);
      if (!elev) return;
      const lobbyX = elev.id === 'elev_central' ? -2.0 : 20.0;
      const lobbyZ = elev.id === 'elev_central' ? -8.0 : -1.0;

      if (isDeparture) {
        drawArrowSegment(lobbyX, lobbyZ, elev.cabX, elev.cabZ);
        drawTransferPill(
          elev.cabX,
          elev.cabZ - 2.3,
          transfer.direction === 'up' ? '↑ ELV to 2F' : '↓ ELV to 1F'
        );
      } else {
        drawArrowSegment(elev.cabX, elev.cabZ, lobbyX, lobbyZ);
        drawTransferPill(
          elev.cabX,
          elev.cabZ - 2.3,
          transfer.direction === 'up' ? '↑ from 1F' : '↓ from 2F'
        );
      }
      return;
    }

    if (transfer.kind === 'stairs') {
      if (isDeparture) {
        drawArrowSegment(-20.0, -1.0, -24.2, -1.0);
        drawTransferPill(
          -24.8,
          -4.1,
          transfer.direction === 'up' ? '↑ Stairs 2F' : '↓ Stairs 1F'
        );
      } else {
        drawArrowSegment(-24.2, -1.0, -20.0, -1.0);
        drawTransferPill(
          -24.8,
          -4.1,
          transfer.direction === 'up' ? '↑ from 1F' : '↓ from 2F'
        );
      }
    }
  }

  private drawStartBadge(svg: SVGSVGElement, x: number, z: number): void {
    svg.appendChild(
      svgEl('circle', {
        cx: x,
        cy: z,
        r: 1.25,
        fill: '#39a884',
        stroke: '#ffffff',
        'stroke-width': 0.35,
      })
    );
    const lbl = svgEl('text', {
      x,
      y: z + 0.34,
      'text-anchor': 'middle',
      'font-size': 0.82,
      'font-weight': '900',
      fill: '#ffffff',
    });
    lbl.textContent = 'S';
    svg.appendChild(lbl);
  }
}
