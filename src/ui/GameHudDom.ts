import { GravityDir } from '../levels/types';

export interface HudCallbacks {
  onToggleMute: () => boolean;
  onRestart: () => void;
  onTogglePause: () => void;
  onStageTap: () => void;
}

export interface ClearModalData {
  levelId: string;
  levelName: string;
  clearTime: number;
  targetTime: number;
  coresCollected: number;
  starsEarned: number;
  starDetails: [boolean, boolean, boolean];
  attemptCount: number;
  deathCount: number;
  hasNextLevel: boolean;
  onReplay: () => void;
  onNext: () => void;
  onLevelSelect: () => void;
}

export interface PauseModalData {
  pausedDuringDeath: boolean;
  attemptCount: number;
  deathCount: number;
  onResume: () => void;
  onRestart: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
}

/**
 * 响应式 DOM HUD 与弹窗管理器：
 * - 在桌面、390×844 竖屏与 844×390 横屏下保持 HUD 无重叠且所有按钮触控区 >= 44×44px
 * - 顶部按钮独立拦截指针事件，绝不误触翻转；点击画布/空白区域触发翻转或开跑
 */
class GameHudDom {
  private callbacks: HudCallbacks | null = null;
  private initialized = false;
  private stageBound = false;

  private hudEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private levelCodeEl!: HTMLElement;
  private levelNameEl!: HTMLElement;
  private coreEls: HTMLElement[] = [];
  private timerEl!: HTMLElement;
  private attemptsEl!: HTMLElement;
  private deathsEl!: HTMLElement;
  private gravityLabelEl!: HTMLElement;
  private cdFillEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private muteIconEl!: HTMLElement;
  private restartBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;
  private startBannerEl!: HTMLElement;
  private mobileHintEl!: HTMLElement;
  private devBarEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private modalCardEl!: HTMLElement;

  private ensureInit(): boolean {
    if (typeof document === 'undefined') return false;
    if (this.initialized) return true;

    const hud = document.getElementById('game-hud');
    const stage = document.getElementById('game-stage');
    if (!hud || !stage) return false;

    this.hudEl = hud;
    this.stageEl = stage;
    this.levelCodeEl = document.getElementById('hud-level-code')!;
    this.levelNameEl = document.getElementById('hud-level-name')!;
    this.coreEls = Array.from(document.querySelectorAll('#hud-cores .hud-core-gem'));
    this.timerEl = document.getElementById('hud-timer')!;
    this.attemptsEl = document.getElementById('hud-attempts')!;
    this.deathsEl = document.getElementById('hud-deaths')!;
    this.gravityLabelEl = document.getElementById('hud-gravity-label')!;
    this.cdFillEl = document.getElementById('hud-cd-fill')!;
    this.muteBtn = document.getElementById('hud-btn-mute') as HTMLButtonElement;
    this.muteIconEl = document.getElementById('hud-mute-icon')!;
    this.restartBtn = document.getElementById('hud-btn-restart') as HTMLButtonElement;
    this.pauseBtn = document.getElementById('hud-btn-pause') as HTMLButtonElement;
    this.startBannerEl = document.getElementById('start-banner')!;
    this.mobileHintEl = document.getElementById('mobile-tap-hint')!;
    this.devBarEl = document.getElementById('dev-bar')!;
    this.modalEl = document.getElementById('game-modal')!;
    this.modalCardEl = document.getElementById('game-modal-card')!;

    // 阻止顶部 HUD 区域任何指针事件冒泡或触发翻转
    this.hudEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.muteBtn.blur();
      if (!this.callbacks) return;
      const muted = this.callbacks.onToggleMute();
      this.setMuted(muted);
    });

    this.restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.restartBtn.blur();
      this.callbacks?.onRestart();
    });

    this.pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pauseBtn.blur();
      this.callbacks?.onTogglePause();
    });

    // 空白区域与画布统一触控翻转（仅在 GameScene 挂载回调且无弹窗时生效）
    if (!this.stageBound) {
      this.stageBound = true;
      this.stageEl.addEventListener('pointerdown', (e) => {
        if (!this.callbacks) return;
        if (this.modalEl.classList.contains('visible')) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.callbacks.onStageTap();
      });
    }

    this.modalEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    this.initialized = true;
    return true;
  }

  public mountGameplay(
    levelId: string,
    levelName: string,
    muted: boolean,
    callbacks: HudCallbacks
  ): void {
    if (!this.ensureInit()) return;
    this.callbacks = callbacks;
    this.levelCodeEl.textContent = levelId;
    this.levelNameEl.textContent = levelName;
    this.setMuted(muted);
    this.hudEl.classList.add('visible');
    this.mobileHintEl.classList.add('visible');
    this.hideModal();
  }

  public unmountGameplay(): void {
    if (!this.ensureInit()) return;
    this.callbacks = null;
    this.hudEl.classList.remove('visible');
    this.startBannerEl.classList.remove('visible');
    this.mobileHintEl.classList.remove('visible');
    this.devBarEl.classList.remove('visible');
    this.hideModal();
  }

  public setMuted(muted: boolean): void {
    if (!this.ensureInit()) return;
    this.muteIconEl.textContent = muted ? '🔇' : '🔊';
  }

  public setCores(count: number): void {
    if (!this.ensureInit()) return;
    this.coreEls.forEach((el, idx) => {
      el.classList.toggle('collected', idx < count);
    });
  }

  public setTimer(elapsedSec: number, targetSec: number): void {
    if (!this.ensureInit()) return;
    this.timerEl.textContent = `${elapsedSec.toFixed(2)}s / ${targetSec.toFixed(1)}s`;
    this.timerEl.classList.toggle('over', elapsedSec > targetSec);
  }

  public setRunStats(attempts: number, deaths: number): void {
    if (!this.ensureInit()) return;
    this.attemptsEl.textContent = String(attempts);
    this.deathsEl.textContent = String(deaths);
  }

  public setGravity(dir: GravityDir, readyRatio: number): void {
    if (!this.ensureInit()) return;
    const isUp = dir === -1;
    this.gravityLabelEl.textContent = isUp ? '重力 ↑' : '重力 ↓';
    this.gravityLabelEl.classList.toggle('up', isUp);
    this.cdFillEl.classList.toggle('up', isUp);
    const clamped = Math.max(0, Math.min(1, readyRatio));
    this.cdFillEl.style.transform = `scaleX(${clamped})`;
  }

  public setWaitingToStart(waiting: boolean): void {
    if (!this.ensureInit()) return;
    this.startBannerEl.classList.toggle('visible', waiting);
  }

  public setDevText(text: string | null): void {
    if (!this.ensureInit()) return;
    if (!text) {
      this.devBarEl.classList.remove('visible');
      return;
    }
    this.devBarEl.textContent = text;
    this.devBarEl.classList.add('visible');
  }

  public showPauseModal(data: PauseModalData): void {
    if (!this.ensureInit()) return;
    this.modalCardEl.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = '实验暂停';

    const sub = document.createElement('div');
    sub.className = 'modal-sub';
    sub.textContent = data.pausedDuringDeath
      ? '已于碰撞瞬间暂停，继续将立即重生并开始下一次尝试'
      : `当前进度：第 ${data.attemptCount} 次尝试 · 已死亡 ${data.deathCount} 次`;

    const actions = document.createElement('div');
    actions.className = 'modal-actions stack';

    const mkBtn = (label: string, cls: string, onClick: () => void) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `modal-btn ${cls}`.trim();
      btn.textContent = label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      return btn;
    };

    actions.append(
      mkBtn('▶ 继续实验', '', data.onResume),
      mkBtn('↻ 重新开始当前关', '', data.onRestart),
      mkBtn('☰ 选择关卡', 'magenta', data.onLevelSelect),
      mkBtn('⌂ 返回主菜单', 'muted', data.onMainMenu)
    );

    this.modalCardEl.append(title, sub, actions);
    this.modalEl.classList.add('visible');
  }

  public showClearModal(data: ClearModalData): void {
    if (!this.ensureInit()) return;
    this.modalCardEl.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = `实验通关 // ${data.levelId}`;

    const sub = document.createElement('div');
    sub.className = 'modal-sub';
    sub.textContent = data.levelName;

    const stars = document.createElement('div');
    stars.className = 'modal-stars';
    stars.textContent = `${'★'.repeat(data.starsEarned)}${'☆'.repeat(3 - data.starsEarned)}`;

    const list = document.createElement('ul');
    list.className = 'modal-checklist';
    const items = [
      { ok: data.starDetails[0], text: '① 抵达终点舱门' },
      { ok: data.starDetails[1], text: `② 集齐能量核心（${data.coresCollected} / 3）` },
      {
        ok: data.starDetails[2],
        text: `③ 目标时间内通关（${data.clearTime.toFixed(2)}s / ≤ ${data.targetTime.toFixed(1)}s）`,
      },
    ];
    for (const item of items) {
      const li = document.createElement('li');
      li.className = item.ok ? 'ok' : '';
      li.textContent = `${item.ok ? '✔' : '✖'}  ${item.text}`;
      list.append(li);
    }

    const stats = document.createElement('div');
    stats.className = 'modal-stats-bar';
    stats.innerHTML = `<span>尝试次数：<strong>${data.attemptCount}</strong></span><span>死亡次数：<strong>${data.deathCount}</strong></span>`;

    const actions = document.createElement('div');
    actions.className = 'modal-actions';

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'modal-btn';
    replayBtn.textContent = '↻ 再来一次';
    replayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      data.onReplay();
    });
    actions.append(replayBtn);

    if (data.hasNextLevel) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'modal-btn magenta';
      nextBtn.textContent = '下一关 ▶';
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        data.onNext();
      });
      actions.append(nextBtn);
    }

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = data.hasNextLevel ? 'modal-btn muted' : 'modal-btn magenta';
    selectBtn.textContent = '☰ 返回选关';
    selectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      data.onLevelSelect();
    });
    actions.append(selectBtn);

    const foot = document.createElement('div');
    foot.className = 'modal-footnote';
    foot.textContent = '成绩已自动保存（Enter/Space 重玩 · Esc 返回选关）';

    this.modalCardEl.append(title, sub, stars, list, stats, actions, foot);
    this.modalEl.classList.add('visible');
  }

  public hideModal(): void {
    if (!this.ensureInit()) return;
    this.modalEl.classList.remove('visible');
  }
}

export const gameHudDom = new GameHudDom();
