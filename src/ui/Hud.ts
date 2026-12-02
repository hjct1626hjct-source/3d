export interface HudCallbacks {
  onBurstClick?: () => void;
  onAttackClick?: () => void;
  onParryClick?: () => void;
}

export interface TouchMoveInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
}

export class Hud {
  private hudRoot: HTMLElement;
  private burstFill: HTMLElement;
  private burstButton: HTMLButtonElement;
  private touchBurstButton: HTMLButtonElement;
  private touchToggleButton: HTMLButtonElement;
  private stickEl: HTMLElement;
  private stickKnobEl: HTMLElement;

  private activeStickPointerId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  private readonly stickMaxRadius = 42;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchSprint = false;
  private manualOverride: boolean | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks = {}) {
    const hudRoot = document.createElement('div');
    hudRoot.className = 'hud-overlay';
    this.hudRoot = hudRoot;

    hudRoot.innerHTML = `
      <header class="hud-header">
        <div class="hud-brand">
          <svg class="brand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 2L15 8.5L22 12L15 15.5L12 22L9 15.5L2 12L9 8.5L12 2Z" />
          </svg>
          <div>
            <div class="brand-title">BLAZE HORIZON</div>
            <div class="brand-sub">Created by Shun</div>
          </div>
        </div>

        <div class="hud-header-right">
          <button type="button" class="touch-toggle-btn" id="hud-touch-toggle" aria-label="タッチ操作切替">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2" y="6" width="20" height="12" rx="4" />
              <path d="M6 12h4" />
              <path d="M8 10v4" />
              <circle cx="15.5" cy="11" r="0.8" fill="currentColor" />
              <circle cx="17.5" cy="13" r="0.8" fill="currentColor" />
            </svg>
          </button>

          <div class="gauge-panel">
            <div class="gauge-label-row">
              <svg class="gauge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span>BURST GEAR</span>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill" id="hud-burst-fill"></div>
            </div>
          </div>
        </div>
      </header>

      <div class="touch-controls">
        <div class="virtual-stick" id="hud-virtual-stick" aria-label="移動スティック">
          <svg class="stick-ring-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="12 3 9 6 15 6 12 3" />
            <polyline points="12 21 9 18 15 18 12 21" />
            <polyline points="3 12 6 9 6 15 3 12" />
            <polyline points="21 12 18 9 18 15 21 12" />
          </svg>
          <div class="stick-knob" id="hud-stick-knob"></div>
        </div>

        <div class="touch-actions">
          <button type="button" class="touch-btn touch-btn-burst" id="hud-touch-burst" aria-label="Burst Gear">
            <svg class="touch-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span class="touch-btn-label">BURST</span>
          </button>

          <button type="button" class="touch-btn touch-btn-parry" id="hud-touch-parry" aria-label="パリィ">
            <svg class="touch-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span class="touch-btn-label">パリィ</span>
          </button>

          <button type="button" class="touch-btn touch-btn-attack" id="hud-touch-attack" aria-label="斬撃">
            <svg class="touch-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
              <path d="M13 19l6-6" />
              <path d="M16 16l4 4" />
              <path d="M19 21l2-2" />
            </svg>
            <span class="touch-btn-label">斬撃</span>
          </button>
        </div>
      </div>

      <footer class="hud-controls">
        <div class="ctrl-item">
          <svg class="ctrl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="5 9 2 12 5 15" />
            <polyline points="9 5 12 2 15 5" />
            <polyline points="15 19 12 22 9 19" />
            <polyline points="19 9 22 12 19 15" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <line x1="12" y1="2" x2="12" y2="22" />
          </svg>
          <span class="ctrl-key">WASD</span>
          <span class="ctrl-label">移動</span>
        </div>

        <div class="ctrl-item">
          <svg class="ctrl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="13 17 18 12 13 7" />
            <polyline points="6 17 11 12 6 7" />
          </svg>
          <span class="ctrl-key">Shift</span>
          <span class="ctrl-label">疾走</span>
        </div>

        <div class="ctrl-item">
          <svg class="ctrl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
            <path d="M13 19l6-6" />
            <path d="M16 16l4 4" />
            <path d="M19 21l2-2" />
          </svg>
          <span class="ctrl-key">Click / J</span>
          <span class="ctrl-label">斬撃</span>
        </div>

        <div class="ctrl-item">
          <svg class="ctrl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span class="ctrl-key">Right / K</span>
          <span class="ctrl-label">パリィ</span>
        </div>

        <button type="button" class="ctrl-item ctrl-burst" id="hud-burst-btn">
          <svg class="ctrl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
          <span class="ctrl-key">E</span>
          <span class="ctrl-label">Burst Gear</span>
        </button>
      </footer>
    `;

    container.appendChild(hudRoot);

    this.burstFill = hudRoot.querySelector('#hud-burst-fill') as HTMLElement;
    this.burstButton = hudRoot.querySelector('#hud-burst-btn') as HTMLButtonElement;
    this.touchBurstButton = hudRoot.querySelector('#hud-touch-burst') as HTMLButtonElement;
    this.touchToggleButton = hudRoot.querySelector('#hud-touch-toggle') as HTMLButtonElement;
    this.stickEl = hudRoot.querySelector('#hud-virtual-stick') as HTMLElement;
    this.stickKnobEl = hudRoot.querySelector('#hud-stick-knob') as HTMLElement;

    const attackBtn = hudRoot.querySelector('#hud-touch-attack') as HTMLButtonElement;
    const parryBtn = hudRoot.querySelector('#hud-touch-parry') as HTMLButtonElement;

    this.burstButton.addEventListener('click', () => {
      callbacks.onBurstClick?.();
    });

    this.touchToggleButton.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.touchToggleButton.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this.hudRoot.classList.contains('is-touch');
      this.manualOverride = next;
      this.hudRoot.classList.toggle('is-touch', next);
    });

    this.bindTouchButton(attackBtn, () => callbacks.onAttackClick?.());
    this.bindTouchButton(parryBtn, () => callbacks.onParryClick?.());
    this.bindTouchButton(this.touchBurstButton, () => callbacks.onBurstClick?.());

    this.setupVirtualStick();
    this.detectTouchMode();
  }

  private detectTouchMode(): void {
    const isCoarse =
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(any-pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    if (isCoarse) {
      this.hudRoot.classList.add('is-touch');
    }

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (this.manualOverride === null && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
          this.hudRoot.classList.add('is-touch');
        }
      },
      { passive: true },
    );
  }

  private bindTouchButton(button: HTMLButtonElement, action: () => void): void {
    button.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );

    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      button.classList.add('pressed');
      action();
    });

    const release = (): void => {
      button.classList.remove('pressed');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
  }

  private setupVirtualStick(): void {
    this.stickEl.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );

    this.stickEl.addEventListener('pointerdown', (e) => {
      if (this.activeStickPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();

      this.activeStickPointerId = e.pointerId;
      this.stickEl.classList.add('dragging');

      const rect = this.stickEl.getBoundingClientRect();
      this.stickCenterX = rect.left + rect.width / 2;
      this.stickCenterY = rect.top + rect.height / 2;

      this.updateStickPosition(e.clientX, e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activeStickPointerId) return;
      this.updateStickPosition(e.clientX, e.clientY);
    });

    const resetStick = (e: PointerEvent): void => {
      if (e.pointerId !== this.activeStickPointerId) return;
      this.activeStickPointerId = null;
      this.stickEl.classList.remove('dragging');
      this.stickKnobEl.style.transform = 'translate3d(0, 0, 0)';
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchSprint = false;
    };

    window.addEventListener('pointerup', resetStick);
    window.addEventListener('pointercancel', resetStick);
  }

  private updateStickPosition(clientX: number, clientY: number): void {
    const dx = clientX - this.stickCenterX;
    const dy = clientY - this.stickCenterY;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, this.stickMaxRadius);
    const angle = Math.atan2(dy, dx);

    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;
    this.stickKnobEl.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

    const norm = clampedDist / this.stickMaxRadius;
    if (norm < 0.14) {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchSprint = false;
      return;
    }

    this.touchMoveX = knobX / this.stickMaxRadius;
    this.touchMoveZ = -knobY / this.stickMaxRadius;
    this.touchSprint = norm >= 0.72;
  }

  public isTouchMode(): boolean {
    return this.hudRoot.classList.contains('is-touch');
  }

  public getTouchMove(): TouchMoveInput {
    return {
      moveX: this.touchMoveX,
      moveZ: this.touchMoveZ,
      sprint: this.touchSprint,
    };
  }

  public update(burstGauge: number, isBurstActive: boolean): void {
    this.burstFill.style.width = `${Math.max(0, Math.min(100, burstGauge))}%`;
    this.burstFill.classList.toggle('active', isBurstActive);
    this.burstButton.classList.toggle('active', isBurstActive);
    this.touchBurstButton.classList.toggle('active', isBurstActive);
  }
}
