import type { NavigationEngine } from '../../application/navigationEngine';
import type { HospitalViewport } from '../three/hospitalViewport';

/**
 * Ergonomic iPad Safari & Desktop pointer controller for Tap-to-Walk + 360° swipe look.
 * Cleanly separates single taps (walk / open elevator / tap sign) from finger drags (look around).
 */
export class IpadTouchController {
  private activePointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private movedDistance = 0;
  private pointerDownTime = 0;

  private readonly onPointerDown: (e: PointerEvent) => void;
  private readonly onPointerMove: (e: PointerEvent) => void;
  private readonly onPointerUp: (e: PointerEvent) => void;
  private readonly onKeyDown: (e: KeyboardEvent) => void;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly engine: NavigationEngine,
    private readonly viewport: HospitalViewport
  ) {
    this.canvas.style.touchAction = 'none';

    this.onPointerDown = (e: PointerEvent) => {
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.movedDistance = 0;
      this.pointerDownTime = performance.now();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture isn't supported
      }
    };

    this.onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.movedDistance += Math.hypot(dx, dy);

      // Natural iPad drag-to-look sensitivity (drag right looks left like Street View / pulling the world!)
      const sensitivity = e.pointerType === 'touch' ? 0.0048 : 0.0038;
      this.engine.applyLookDelta(dx * sensitivity, dy * sensitivity * 0.72);
    };

    this.onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      const elapsed = performance.now() - this.pointerDownTime;
      const isTap = this.movedDistance < 14 && elapsed < 500;
      this.activePointerId = null;

      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }

      if (isTap) {
        this.viewport.handleTap(e.clientX, e.clientY);
      }
    };

    this.onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.engine.quickTurn('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.engine.quickTurn('right');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        this.engine.quickTurn('around');
      } else if (e.key === ' ') {
        this.engine.recenterLook();
      }
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
