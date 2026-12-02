import type { ClimateType } from '../data/gameCatalog';
import type { BossHudStatus, InteractableHint } from '../world/TestArena';

export interface HudCallbacks {
  onBurstClick?: () => void;
  onAttackClick?: () => void;
  onParryClick?: () => void;
  onDodgeClick?: () => void;
  onHealClick?: () => void;
  onInteractClick?: () => void;
  onWeaponCycle?: () => void;
  onBossCycle?: () => void;
  onRetryClick?: () => void;
}

export interface TouchMoveInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  potions: number;
  burstGauge: number;
  isBurstActive: boolean;
  dodgeCooldownRatio: number;
  isDead: boolean;
  weaponName: string;
  bossStatus: BossHudStatus | null;
  interactHint: InteractableHint | null;
}

const CLIMATE_LABELS: Record<ClimateType, string> = {
  normal: '通常',
  heat: '灼熱耐性',
  cold: '極寒耐性',
  storm: '雷嵐耐性',
  toxic: '猛毒耐性',
  sand: '砂塵耐性',
};

export class Hud {
  private hudRoot: HTMLElement;
  private hpTextEl: HTMLElement;
  private hpFillEl: HTMLElement;
  private climateIconEl: HTMLElement;
  private climateTextEl: HTMLElement;
  private burstFillEl: HTMLElement;

  private bossPanelEl: HTMLElement;
  private bossNameEl: HTMLElement;
  private bossHpFillEl: HTMLElement;

  private weaponLabelEl: HTMLElement;
  private bossSwitchLabelEl: HTMLElement;

  private stickEl: HTMLElement;
  private stickKnobEl: HTMLElement;

  private dodgeBtn: HTMLButtonElement;
  private burstBtn: HTMLButtonElement;
  private healBtn: HTMLButtonElement;
  private healCountEl: HTMLElement;
  private interactBtn: HTMLButtonElement;
  private interactLabelEl: HTMLElement;
  private touchToggleBtn: HTMLButtonElement;

  private dialogueBoxEl: HTMLElement;
  private dialogueSpeakerEl: HTMLElement;
  private dialogueTextEl: HTMLElement;
  private dialogueLines: string[] = [];
  private dialogueIndex = 0;

  private justParryFlashEl: HTMLElement;
  private flashTimeoutId: number | null = null;
  private retryOverlayEl: HTMLElement;

  private activeStickPointerId: number | null = null;
  private stickCenterX = 0;
  private stickCenterY = 0;
  private readonly stickMaxRadius = 42;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchSprint = false;
  private manualOverride: boolean | null = null;
  private lastClimate: ClimateType | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks = {}) {
    const hudRoot = document.createElement('div');
    hudRoot.className = 'hud-overlay';
    this.hudRoot = hudRoot;

    hudRoot.innerHTML = `
      <div class="just-parry-flash" id="hud-just-parry-flash"></div>

      <div class="hud-top">
        <div class="hud-top-left">
          <div class="status-card">
            <div class="brand-row">
              <div class="brand-left">
                <svg class="brand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 2L15 8.5L22 12L15 15.5L12 22L9 15.5L2 12L9 8.5L12 2Z" />
                </svg>
                <div>
                  <div class="brand-title">BLAZE HORIZON</div>
                  <div class="brand-sub">Created by Shun</div>
                </div>
              </div>
              <div class="climate-badge" id="hud-climate-badge">
                <span id="hud-climate-icon"></span>
                <span id="hud-climate-text">通常</span>
              </div>
            </div>

            <div class="hp-row">
              <span>HP</span>
              <span id="hud-hp-text">1000 / 1000</span>
            </div>
            <div class="hp-track">
              <div class="hp-fill" id="hud-hp-fill"></div>
            </div>

            <div class="gauge-label-row">
              <div class="gauge-label-left">
                <svg class="gauge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                <span>BURST GEAR</span>
              </div>
            </div>
            <div class="gauge-track">
              <div class="gauge-fill" id="hud-burst-fill"></div>
            </div>
          </div>
        </div>

        <div class="boss-panel" id="hud-boss-panel">
          <div class="boss-header-row">
            <span class="boss-name" id="hud-boss-name">黒曜の騎士</span>
            <span class="boss-break-badge">BREAK 2.0x</span>
          </div>
          <div class="boss-hp-track">
            <div class="boss-hp-fill" id="hud-boss-hp-fill"></div>
          </div>
        </div>

        <div class="hud-top-right">
          <button type="button" class="top-pill-btn" id="hud-weapon-cycle" aria-label="武器切替">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
              <path d="M13 19l6-6" />
            </svg>
            <span id="hud-weapon-label">片手剣</span>
          </button>

          <button type="button" class="top-pill-btn" id="hud-boss-cycle" aria-label="ボス切替">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2l3 5 5-2-2 6 4 4-6 1-4 6-4-6-6-1 4-4-2-6 5 2z" />
            </svg>
            <span id="hud-boss-switch-label">ボス切替</span>
          </button>

          <button type="button" class="top-pill-btn touch-toggle-btn" id="hud-touch-toggle" aria-label="タッチ操作切替">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2" y="6" width="20" height="12" rx="4" />
              <path d="M6 12h4" />
              <path d="M8 10v4" />
              <circle cx="15.5" cy="11" r="0.8" fill="currentColor" />
              <circle cx="17.5" cy="13" r="0.8" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hud-bottom-left">
          <div class="virtual-stick" id="hud-virtual-stick" aria-label="移動スティック">
            <svg class="stick-ring-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="12 3 9 6 15 6 12 3" />
              <polyline points="12 21 9 18 15 18 12 21" />
              <polyline points="3 12 6 9 6 15 3 12" />
              <polyline points="21 12 18 9 18 15 21 12" />
            </svg>
            <div class="stick-knob" id="hud-stick-knob"></div>
          </div>
        </div>

        <div class="dialogue-box" id="hud-dialogue-box">
          <div class="dialogue-speaker" id="hud-dialogue-speaker"></div>
          <div class="dialogue-text" id="hud-dialogue-text"></div>
          <div class="dialogue-next">タップして続ける</div>
        </div>

        <div class="action-pad">
          <button type="button" class="action-btn action-btn-interact" id="hud-btn-interact" aria-label="調べる">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span class="action-btn-label" id="hud-interact-label">話す</span>
            <span class="action-btn-key">F</span>
          </button>

          <button type="button" class="action-btn action-btn-heal" id="hud-btn-heal" aria-label="回復">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M10 2v3l-4.5 7.5A4 4 0 0 0 9 19h6a4 4 0 0 0 3.5-6.5L14 5V2z" />
              <path d="M8.5 2h7" />
              <path d="M12 11v4" />
              <path d="M10 13h4" />
            </svg>
            <span class="action-btn-label" id="hud-heal-count">回復 3</span>
            <span class="action-btn-key">R</span>
          </button>

          <button type="button" class="action-btn action-btn-burst" id="hud-btn-burst" aria-label="Burst Gear">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span class="action-btn-label">BURST</span>
            <span class="action-btn-key">E</span>
          </button>

          <button type="button" class="action-btn action-btn-dodge" id="hud-btn-dodge" aria-label="回避">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M13 4v4l5-4v16l-5-4v4l-8-8z" />
            </svg>
            <span class="action-btn-label">回避</span>
            <span class="action-btn-key">Space</span>
          </button>

          <button type="button" class="action-btn action-btn-parry" id="hud-btn-parry" aria-label="パリィ">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span class="action-btn-label">パリィ</span>
            <span class="action-btn-key">K / 右</span>
          </button>

          <button type="button" class="action-btn action-btn-attack" id="hud-btn-attack" aria-label="斬撃">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
              <path d="M13 19l6-6" />
              <path d="M16 16l4 4" />
              <path d="M19 21l2-2" />
            </svg>
            <span class="action-btn-label">斬撃</span>
            <span class="action-btn-key">J / 左</span>
          </button>
        </div>
      </div>

      <div class="retry-overlay" id="hud-retry-overlay">
        <div class="retry-title">戦闘不能</div>
        <button type="button" class="retry-btn" id="hud-retry-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
          </svg>
          <span>リトライ</span>
        </button>
      </div>
    `;

    container.appendChild(hudRoot);

    this.hpTextEl = hudRoot.querySelector('#hud-hp-text') as HTMLElement;
    this.hpFillEl = hudRoot.querySelector('#hud-hp-fill') as HTMLElement;
    this.climateIconEl = hudRoot.querySelector('#hud-climate-icon') as HTMLElement;
    this.climateTextEl = hudRoot.querySelector('#hud-climate-text') as HTMLElement;
    this.burstFillEl = hudRoot.querySelector('#hud-burst-fill') as HTMLElement;

    this.bossPanelEl = hudRoot.querySelector('#hud-boss-panel') as HTMLElement;
    this.bossNameEl = hudRoot.querySelector('#hud-boss-name') as HTMLElement;
    this.bossHpFillEl = hudRoot.querySelector('#hud-boss-hp-fill') as HTMLElement;

    this.weaponLabelEl = hudRoot.querySelector('#hud-weapon-label') as HTMLElement;
    this.bossSwitchLabelEl = hudRoot.querySelector('#hud-boss-switch-label') as HTMLElement;

    this.stickEl = hudRoot.querySelector('#hud-virtual-stick') as HTMLElement;
    this.stickKnobEl = hudRoot.querySelector('#hud-stick-knob') as HTMLElement;

    const attackBtn = hudRoot.querySelector('#hud-btn-attack') as HTMLButtonElement;
    const parryBtn = hudRoot.querySelector('#hud-btn-parry') as HTMLButtonElement;
    this.dodgeBtn = hudRoot.querySelector('#hud-btn-dodge') as HTMLButtonElement;
    this.burstBtn = hudRoot.querySelector('#hud-btn-burst') as HTMLButtonElement;
    this.healBtn = hudRoot.querySelector('#hud-btn-heal') as HTMLButtonElement;
    this.healCountEl = hudRoot.querySelector('#hud-heal-count') as HTMLElement;
    this.interactBtn = hudRoot.querySelector('#hud-btn-interact') as HTMLButtonElement;
    this.interactLabelEl = hudRoot.querySelector('#hud-interact-label') as HTMLElement;
    this.touchToggleBtn = hudRoot.querySelector('#hud-touch-toggle') as HTMLButtonElement;

    this.dialogueBoxEl = hudRoot.querySelector('#hud-dialogue-box') as HTMLElement;
    this.dialogueSpeakerEl = hudRoot.querySelector('#hud-dialogue-speaker') as HTMLElement;
    this.dialogueTextEl = hudRoot.querySelector('#hud-dialogue-text') as HTMLElement;

    this.justParryFlashEl = hudRoot.querySelector('#hud-just-parry-flash') as HTMLElement;
    this.retryOverlayEl = hudRoot.querySelector('#hud-retry-overlay') as HTMLElement;

    const weaponCycleBtn = hudRoot.querySelector('#hud-weapon-cycle') as HTMLButtonElement;
    const bossCycleBtn = hudRoot.querySelector('#hud-boss-cycle') as HTMLButtonElement;
    const retryBtn = hudRoot.querySelector('#hud-retry-btn') as HTMLButtonElement;

    this.bindActionBtn(attackBtn, () => callbacks.onAttackClick?.());
    this.bindActionBtn(parryBtn, () => callbacks.onParryClick?.());
    this.bindActionBtn(this.dodgeBtn, () => callbacks.onDodgeClick?.());
    this.bindActionBtn(this.burstBtn, () => callbacks.onBurstClick?.());
    this.bindActionBtn(this.healBtn, () => callbacks.onHealClick?.());
    this.bindActionBtn(this.interactBtn, () => callbacks.onInteractClick?.());

    this.bindSimpleBtn(weaponCycleBtn, () => callbacks.onWeaponCycle?.());
    this.bindSimpleBtn(bossCycleBtn, () => callbacks.onBossCycle?.());
    this.bindSimpleBtn(retryBtn, () => callbacks.onRetryClick?.());

    this.touchToggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.touchToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !this.hudRoot.classList.contains('is-touch');
      this.manualOverride = next;
      this.hudRoot.classList.toggle('is-touch', next);
    });

    this.dialogueBoxEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.dialogueBoxEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.advanceDialogue();
    });

    this.setupVirtualStick();
    this.detectTouchMode();
    this.setClimate('normal');
  }

  private bindSimpleBtn(btn: HTMLButtonElement, action: () => void): void {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      action();
    });
  }

  private bindActionBtn(btn: HTMLButtonElement, action: () => void): void {
    btn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      btn.classList.add('pressed');
      action();
    });
    const release = (): void => btn.classList.remove('pressed');
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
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

  public showDialogue(speaker: string, lines: string[]): void {
    if (lines.length === 0) return;
    this.dialogueSpeakerEl.textContent = speaker;
    this.dialogueLines = lines;
    this.dialogueIndex = 0;
    this.dialogueTextEl.textContent = lines[0];
    this.dialogueBoxEl.classList.add('visible');
  }

  public advanceDialogue(): void {
    if (!this.dialogueBoxEl.classList.contains('visible')) return;
    this.dialogueIndex += 1;
    if (this.dialogueIndex >= this.dialogueLines.length) {
      this.dialogueBoxEl.classList.remove('visible');
      return;
    }
    this.dialogueTextEl.textContent = this.dialogueLines[this.dialogueIndex];
  }

  public isDialogueOpen(): boolean {
    return this.dialogueBoxEl.classList.contains('visible');
  }

  public triggerJustParryFlash(): void {
    this.justParryFlashEl.classList.add('active');
    if (this.flashTimeoutId !== null) {
      window.clearTimeout(this.flashTimeoutId);
    }
    this.flashTimeoutId = window.setTimeout(() => {
      this.justParryFlashEl.classList.remove('active');
      this.flashTimeoutId = null;
    }, 90);
  }

  private setClimate(climate: ClimateType): void {
    if (this.lastClimate === climate) return;
    this.lastClimate = climate;
    this.climateTextEl.textContent = CLIMATE_LABELS[climate];

    const icons: Record<ClimateType, string> = {
      normal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
      heat: `<svg viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2"><path d="M12 2c2 4-2 6 0 10 2-1.5 3-3.5 3-5.5 2.5 2 4 5 4 8a7 7 0 1 1-14 0c0-4.5 3-8.5 7-12.5z"/></svg>`,
      cold: `<svg viewBox="0 0 24 24" fill="none" stroke="#67e8f9" stroke-width="2"><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07"/></svg>`,
      storm: `<svg viewBox="0 0 24 24" fill="none" stroke="#fde047" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
      toxic: `<svg viewBox="0 0 24 24" fill="none" stroke="#a3e635" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M9.5 15a3.5 3.5 0 0 1 5 0"/></svg>`,
      sand: `<svg viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2"><path d="M3 8h13a3 3 0 1 0-3-3M2 12h17a2 2 0 1 1-2 2M4 16h10"/></svg>`,
    };
    this.climateIconEl.innerHTML = icons[climate];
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

  public update(state: HudState): void {
    const hpPct = Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100));
    this.hpTextEl.textContent = `${Math.ceil(state.hp)} / ${state.maxHp}`;
    this.hpFillEl.style.width = `${hpPct}%`;

    this.burstFillEl.style.width = `${Math.max(0, Math.min(100, state.burstGauge))}%`;
    this.burstFillEl.classList.toggle('active', state.isBurstActive);
    this.burstBtn.classList.toggle('active', state.isBurstActive);

    this.dodgeBtn.classList.toggle('cooldown', state.dodgeCooldownRatio > 0);
    this.healCountEl.textContent = `回復 ${state.potions}`;
    this.weaponLabelEl.textContent = state.weaponName;

    if (state.bossStatus) {
      this.bossPanelEl.style.display = 'block';
      this.bossNameEl.textContent = state.bossStatus.name;
      this.bossSwitchLabelEl.textContent = state.bossStatus.name;
      const bossPct = Math.max(
        0,
        Math.min(100, (state.bossStatus.hp / state.bossStatus.maxHp) * 100),
      );
      this.bossHpFillEl.style.width = `${bossPct}%`;
      this.bossPanelEl.classList.toggle('broken', state.bossStatus.isBroken);
      this.setClimate(state.bossStatus.climate);
    } else {
      this.bossPanelEl.style.display = 'none';
    }

    if (state.interactHint) {
      this.interactBtn.classList.add('visible');
      this.interactLabelEl.textContent = state.interactHint.type === 'chest' ? '開ける' : '話す';
    } else {
      this.interactBtn.classList.remove('visible');
    }

    this.retryOverlayEl.classList.toggle('visible', state.isDead);
  }
}
