export class Hud {
  private burstFill: HTMLElement;
  private burstButton: HTMLButtonElement;
  private onBurstClick?: () => void;

  constructor(container: HTMLElement, onBurstClick?: () => void) {
    this.onBurstClick = onBurstClick;

    const hudRoot = document.createElement('div');
    hudRoot.className = 'hud-overlay';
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
      </header>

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
    this.burstButton.addEventListener('click', () => {
      this.onBurstClick?.();
    });
  }

  public update(burstGauge: number, isBurstActive: boolean): void {
    this.burstFill.style.width = `${Math.max(0, Math.min(100, burstGauge))}%`;
    this.burstFill.classList.toggle('active', isBurstActive);
    this.burstButton.classList.toggle('active', isBurstActive);
  }
}
