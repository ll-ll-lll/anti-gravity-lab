import { GravityDir } from '../levels/types';
import {
  isFullscreenActive,
  onFullscreenChange,
  toggleFullscreen,
} from '../utils/fullscreen';

export interface HudCallbacks {
  onToggleMute: () => boolean;
  onToggleBgm: () => boolean;
  onRestart: () => void;
  onTogglePause: () => void;
  onStageTap: () => void;
}

export interface MechanicHintChip {
  text: string;
  tone?: 'cool' | 'warm' | 'hot';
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
  isNewBestTime?: boolean;
  hasNextLevel: boolean;
  onReplay: () => void;
  onNext: () => void;
  onLevelSelect: () => void;
}

export interface PauseModalData {
  pausedDuringDeath: boolean;
  attemptCount: number;
  deathCount: number;
  isEndless?: boolean;
  endlessDistance?: number;
  onResume: () => void;
  onRestart: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
}

export interface EndlessOverModalData {
  distanceMeters: number;
  bestDistance: number;
  isNewBest: boolean;
  coresCollected: number;
  maxSpeedMult: number;
  flipCount: number;
  onReplay: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
}

/**
 * 响应式 DOM HUD 与弹窗管理器：
 * - 在桌面、390×844 竖屏与 844×390 横屏下保持 HUD 无重叠且所有按钮触控区 >= 44×44px
 * - 移动端使用 passive:false 的 touchstart 零延迟触发翻转，并附带即时触控波纹反馈
 * - 顶部按钮独立拦截指针与触摸事件，绝不误触翻转；内置全屏切换按钮
 */
class GameHudDom {
  private callbacks: HudCallbacks | null = null;
  private initialized = false;
  private stageBound = false;
  private gameplayMounted = false;
  private hudCollapsed = false;
  private miniCores = 0;
  private miniRightText = '0.00s';
  private toastTimer: number | null = null;
  private lastTouchTimestamp = 0;

  private hudEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private levelCodeEl!: HTMLElement;
  private levelNameEl!: HTMLElement;
  private coresContainerEl!: HTMLElement;
  private coreEls: HTMLElement[] = [];
  private endlessCoresEl!: HTMLElement;
  private endlessCoreCountEl!: HTMLElement;
  private timerEl!: HTMLElement;
  private statsEl!: HTMLElement;
  private attemptsEl!: HTMLElement;
  private deathsEl!: HTMLElement;
  private gravityLabelEl!: HTMLElement;
  private cdFillEl!: HTMLElement;
  private fsBtn!: HTMLButtonElement;
  private fsIconEl!: HTMLElement;
  private fsLabelEl!: HTMLElement;
  private bgmBtn!: HTMLButtonElement;
  private bgmIconEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private muteIconEl!: HTMLElement;
  private restartBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;
  private collapseBtn!: HTMLButtonElement;
  private collapsedDockEl!: HTMLElement;
  private expandBtn!: HTMLButtonElement;
  private miniInfoEl!: HTMLElement;
  private startBannerEl!: HTMLElement;
  private startBannerTitleEl!: HTMLElement;
  private startBannerSubEl!: HTMLElement;
  private startBannerHintsEl!: HTMLElement;
  private milestoneToastEl!: HTMLElement;
  private mobileHintEl!: HTMLElement;
  private devBarEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private modalCardEl!: HTMLElement;

  private spawnTapRipple(clientX: number, clientY: number): void {
    const el = document.createElement('div');
    el.className = 'stage-tap-ripple';
    el.style.left = `${clientX}px`;
    el.style.top = `${clientY}px`;
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 280);
  }

  private syncFullscreenUi(active: boolean): void {
    if (!this.fsIconEl || !this.fsLabelEl) return;
    this.fsIconEl.textContent = active ? '✕' : '⛶';
    this.fsLabelEl.textContent = active ? '退全屏' : '全屏';
    this.fsBtn.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
  }

  private updateMiniInfo(): void {
    if (!this.miniInfoEl) return;
    this.miniInfoEl.textContent = `◆${this.miniCores} · ${this.miniRightText}`;
  }

  public isHudCollapsed(): boolean {
    return this.hudCollapsed;
  }

  public setHudCollapsed(collapsed: boolean): void {
    if (!this.ensureInit()) return;
    this.hudCollapsed = collapsed;
    const shouldCollapse = this.gameplayMounted && collapsed;
    this.hudEl.classList.toggle('collapsed', shouldCollapse);
    this.collapsedDockEl.classList.toggle('visible', shouldCollapse);
    // 通知 Phaser 立即重算画布尺寸，释放/回收顶部 HUD 占据的高度
    window.dispatchEvent(new Event('agl-hud-layout-change'));
  }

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
    this.coresContainerEl = document.getElementById('hud-cores')!;
    this.coreEls = Array.from(document.querySelectorAll('#hud-cores .hud-core-gem'));
    this.endlessCoresEl = document.getElementById('hud-endless-cores')!;
    this.endlessCoreCountEl = document.getElementById('hud-endless-core-count')!;
    this.timerEl = document.getElementById('hud-timer')!;
    this.statsEl = document.getElementById('hud-stats')!;
    this.attemptsEl = document.getElementById('hud-attempts')!;
    this.deathsEl = document.getElementById('hud-deaths')!;
    this.gravityLabelEl = document.getElementById('hud-gravity-label')!;
    this.cdFillEl = document.getElementById('hud-cd-fill')!;
    this.fsBtn = document.getElementById('hud-btn-fullscreen') as HTMLButtonElement;
    this.fsIconEl = document.getElementById('hud-fs-icon')!;
    this.fsLabelEl = document.getElementById('hud-fs-label')!;
    this.bgmBtn = document.getElementById('hud-btn-bgm') as HTMLButtonElement;
    this.bgmIconEl = document.getElementById('hud-bgm-icon')!;
    this.muteBtn = document.getElementById('hud-btn-mute') as HTMLButtonElement;
    this.muteIconEl = document.getElementById('hud-mute-icon')!;
    this.restartBtn = document.getElementById('hud-btn-restart') as HTMLButtonElement;
    this.pauseBtn = document.getElementById('hud-btn-pause') as HTMLButtonElement;
    this.collapseBtn = document.getElementById('hud-btn-collapse') as HTMLButtonElement;
    this.collapsedDockEl = document.getElementById('hud-collapsed-dock')!;
    this.expandBtn = document.getElementById('hud-btn-expand') as HTMLButtonElement;
    this.miniInfoEl = document.getElementById('hud-mini-info')!;
    this.startBannerEl = document.getElementById('start-banner')!;
    this.startBannerTitleEl = document.getElementById('start-banner-title')!;
    this.startBannerSubEl = document.getElementById('start-banner-sub')!;
    this.startBannerHintsEl = document.getElementById('start-banner-hints')!;
    this.milestoneToastEl = document.getElementById('milestone-toast')!;
    this.mobileHintEl = document.getElementById('mobile-tap-hint')!;
    this.devBarEl = document.getElementById('dev-bar')!;
    this.modalEl = document.getElementById('game-modal')!;
    this.modalCardEl = document.getElementById('game-modal-card')!;

    this.hudEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.hudEl.addEventListener('touchstart', (e) => {
      e.stopPropagation();
    });
    this.collapsedDockEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.collapsedDockEl.addEventListener('touchstart', (e) => {
      e.stopPropagation();
    });

    this.fsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fsBtn.blur();
      void toggleFullscreen().then(({ active, pseudo }) => {
        this.syncFullscreenUi(active);
        if (pseudo && active && this.gameplayMounted) {
          this.showMilestoneToast('已切换沉浸全屏并折叠顶栏 · 点右上角 ▼ 展开', 2200);
        }
      });
    });
    this.syncFullscreenUi(isFullscreenActive());
    onFullscreenChange((active) => {
      this.syncFullscreenUi(active);
      if (this.gameplayMounted) {
        if (active) {
          this.setHudCollapsed(true);
          this.showMilestoneToast('全屏已自动折叠顶栏至右上角 · 点 ▼ 展开', 2000);
        } else {
          this.setHudCollapsed(false);
        }
      }
    });

    this.bgmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.bgmBtn.blur();
      if (!this.callbacks) return;
      const bgmMuted = this.callbacks.onToggleBgm();
      this.setBgmMuted(bgmMuted);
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

    this.collapseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.collapseBtn.blur();
      this.setHudCollapsed(true);
    });

    this.expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.expandBtn.blur();
      this.setHudCollapsed(false);
    });

    if (!this.stageBound) {
      this.stageBound = true;
      // 移动端使用 passive:false 的 touchstart，消除手势判定延迟、双击缩放与点按卡滞
      this.stageEl.addEventListener(
        'touchstart',
        (e) => {
          if (!this.callbacks) return;
          if (this.modalEl.classList.contains('visible')) return;
          e.preventDefault();
          this.lastTouchTimestamp = performance.now();
          const t = e.changedTouches[0];
          if (t) this.spawnTapRipple(t.clientX, t.clientY);
          this.callbacks.onStageTap();
        },
        { passive: false }
      );

      // 桌面端鼠标 / 触控笔点击（跳过已由 touchstart 处理的触摸事件，避免重复触发）
      this.stageEl.addEventListener('pointerdown', (e) => {
        if (!this.callbacks) return;
        if (this.modalEl.classList.contains('visible')) return;
        if (e.pointerType === 'touch') return;
        if (performance.now() - this.lastTouchTimestamp < 450) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.spawnTapRipple(e.clientX, e.clientY);
        this.callbacks.onStageTap();
      });
    }

    this.modalEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.modalEl.addEventListener('touchstart', (e) => {
      e.stopPropagation();
    });

    this.initialized = true;
    return true;
  }

  public mountGameplay(
    levelId: string,
    levelName: string,
    muted: boolean,
    bgmMuted: boolean,
    callbacks: HudCallbacks
  ): void {
    if (!this.ensureInit()) return;
    this.gameplayMounted = true;
    this.callbacks = callbacks;
    this.levelCodeEl.textContent = levelId;
    this.levelNameEl.textContent = levelName;
    this.coresContainerEl.style.display = 'inline-flex';
    this.endlessCoresEl.style.display = 'none';
    this.statsEl.innerHTML = `<span>尝试 <strong id="hud-attempts">1</strong></span><span>死亡 <strong id="hud-deaths">0</strong></span>`;
    this.attemptsEl = document.getElementById('hud-attempts')!;
    this.deathsEl = document.getElementById('hud-deaths')!;
    this.miniCores = 0;
    this.miniRightText = '0.00s';
    this.updateMiniInfo();
    this.setMuted(muted);
    this.setBgmMuted(bgmMuted);
    this.hudEl.classList.add('visible');
    this.mobileHintEl.classList.add('visible');
    this.setHudCollapsed(isFullscreenActive());
    this.hideToast();
    this.hideModal();
  }

  public mountEndless(
    muted: boolean,
    bgmMuted: boolean,
    callbacks: HudCallbacks
  ): void {
    if (!this.ensureInit()) return;
    this.gameplayMounted = true;
    this.callbacks = callbacks;
    this.levelCodeEl.textContent = '∞';
    this.levelNameEl.textContent = '无尽反应堆';
    this.coresContainerEl.style.display = 'none';
    this.endlessCoresEl.style.display = 'inline-flex';
    this.endlessCoreCountEl.textContent = '0';
    this.miniCores = 0;
    this.miniRightText = '0m';
    this.updateMiniInfo();
    this.setMuted(muted);
    this.setBgmMuted(bgmMuted);
    this.hudEl.classList.add('visible');
    this.mobileHintEl.classList.add('visible');
    this.setHudCollapsed(isFullscreenActive());
    this.hideToast();
    this.hideModal();
  }

  public unmountGameplay(): void {
    if (!this.ensureInit()) return;
    this.gameplayMounted = false;
    this.callbacks = null;
    this.setHudCollapsed(false);
    this.hudEl.classList.remove('visible');
    this.startBannerEl.classList.remove('visible');
    this.mobileHintEl.classList.remove('visible');
    this.devBarEl.classList.remove('visible');
    this.hideToast();
    this.hideModal();
  }

  public setMuted(muted: boolean): void {
    if (!this.ensureInit()) return;
    this.muteIconEl.textContent = muted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('muted-off', muted);
  }

  public setBgmMuted(bgmMuted: boolean): void {
    if (!this.ensureInit()) return;
    this.bgmIconEl.textContent = bgmMuted ? '🔇' : '🎵';
    this.bgmBtn.classList.toggle('muted-off', bgmMuted);
  }

  public setCores(count: number): void {
    if (!this.ensureInit()) return;
    this.miniCores = count;
    this.updateMiniInfo();
    this.coreEls.forEach((el, idx) => {
      el.classList.toggle('collected', idx < count);
    });
  }

  public setTimer(elapsedSec: number, targetSec: number): void {
    if (!this.ensureInit()) return;
    this.miniRightText = `${elapsedSec.toFixed(2)}s`;
    this.updateMiniInfo();
    this.timerEl.textContent = `${elapsedSec.toFixed(2)}s / ${targetSec.toFixed(1)}s`;
    this.timerEl.classList.toggle('over', elapsedSec > targetSec);
  }

  public setRunStats(attempts: number, deaths: number): void {
    if (!this.ensureInit()) return;
    if (this.attemptsEl) this.attemptsEl.textContent = String(attempts);
    if (this.deathsEl) this.deathsEl.textContent = String(deaths);
  }

  public setEndlessStats(
    distanceM: number,
    bestDistanceM: number,
    cores: number,
    speedMult: number
  ): void {
    if (!this.ensureInit()) return;
    this.miniCores = cores;
    this.miniRightText = `${distanceM}m`;
    this.updateMiniInfo();
    this.endlessCoreCountEl.textContent = String(cores);
    this.timerEl.textContent = `${distanceM}m`;
    this.timerEl.classList.remove('over');
    this.statsEl.innerHTML = `<span>最佳 <strong>${Math.max(distanceM, bestDistanceM)}m</strong></span><span>速度 <strong>${speedMult.toFixed(2)}×</strong></span>`;
  }

  public setGravity(dir: GravityDir, readyRatio: number, airFlipCharged = false): void {
    if (!this.ensureInit()) return;
    const isUp = dir === -1;
    this.gravityLabelEl.textContent = airFlipCharged
      ? '⇅ 空中充能'
      : isUp
        ? '重力 ↑'
        : '重力 ↓';
    this.gravityLabelEl.classList.toggle('up', isUp && !airFlipCharged);
    this.gravityLabelEl.classList.toggle('charged', airFlipCharged);
    this.cdFillEl.classList.toggle('up', isUp && !airFlipCharged);
    this.cdFillEl.classList.toggle('charged', airFlipCharged);
    const clamped = airFlipCharged ? 1 : Math.max(0, Math.min(1, readyRatio));
    this.cdFillEl.style.transform = `scaleX(${clamped})`;
  }

  public setStartBannerContent(
    subtitle?: string,
    hints: MechanicHintChip[] = [],
    title = '按 空格 / ↑ / 点击屏幕 开始奔跑'
  ): void {
    if (!this.ensureInit()) return;
    this.startBannerTitleEl.textContent = title;
    this.startBannerSubEl.textContent =
      subtitle && subtitle.trim()
        ? subtitle
        : '开始后角色将自动向右移动 · 着地时可翻转重力';
    this.startBannerHintsEl.innerHTML = '';
    for (const h of hints) {
      const chip = document.createElement('span');
      chip.className = `hint-chip ${h.tone === 'warm' ? 'warm' : h.tone === 'hot' ? 'hot' : ''}`.trim();
      chip.textContent = h.text;
      this.startBannerHintsEl.append(chip);
    }
  }

  public setWaitingToStart(waiting: boolean): void {
    if (!this.ensureInit()) return;
    this.startBannerEl.classList.toggle('visible', waiting);
  }

  public showMilestoneToast(text: string, durationMs = 2200): void {
    if (!this.ensureInit()) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.milestoneToastEl.textContent = text;
    this.milestoneToastEl.classList.add('visible');
    this.toastTimer = window.setTimeout(() => {
      this.milestoneToastEl.classList.remove('visible');
      this.toastTimer = null;
    }, durationMs);
  }

  public hideToast(): void {
    if (!this.ensureInit()) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.milestoneToastEl.classList.remove('visible');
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
    title.textContent = data.isEndless ? '无尽模式已暂停' : '实验暂停';

    const sub = document.createElement('div');
    sub.className = 'modal-sub';
    sub.textContent = data.isEndless
      ? `当前已冲刺 ${data.endlessDistance ?? 0} 米`
      : data.pausedDuringDeath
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
      mkBtn('▶ 继续冲刺', '', data.onResume),
      mkBtn(data.isEndless ? '↻ 重新开始无尽挑战' : '↻ 重新开始当前关', '', data.onRestart),
      mkBtn('☰ 关卡模式选关', 'magenta', data.onLevelSelect),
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
    sub.textContent = data.isNewBestTime
      ? `${data.levelName}  ·  ★ 刷新最快纪录（幽灵残影已更新）`
      : data.levelName;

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
    foot.textContent = '成绩与最佳幽灵轨迹已保存（Enter/Space 下一关 · Esc 返回选关）';

    this.modalCardEl.append(title, sub, stars, list, stats, actions, foot);
    this.modalEl.classList.add('visible');
  }

  public showEndlessOverModal(data: EndlessOverModalData): void {
    if (!this.ensureInit()) return;
    this.modalCardEl.innerHTML = '';

    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = data.isNewBest ? '★ 无尽模式 · 刷新纪录！' : '无尽极限 · 冲刺结束';

    const sub = document.createElement('div');
    sub.className = 'modal-sub';
    sub.textContent = `历史最高距离：${data.bestDistance} 米`;

    const dist = document.createElement('div');
    dist.className = 'modal-stars';
    dist.style.fontSize = '38px';
    dist.style.letterSpacing = '2px';
    dist.textContent = `${data.distanceMeters} m`;

    const stats = document.createElement('div');
    stats.className = 'modal-stats-bar';
    stats.innerHTML =
      `<span>能量核心 <strong>◆ ${data.coresCollected}</strong></span>` +
      `<span>最高倍速 <strong>${data.maxSpeedMult.toFixed(2)}×</strong></span>` +
      `<span>翻转 <strong>${data.flipCount}</strong> 次</span>`;

    const actions = document.createElement('div');
    actions.className = 'modal-actions';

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
      mkBtn('↻ 再冲一次', '', data.onReplay),
      mkBtn('☰ 关卡模式', 'magenta', data.onLevelSelect),
      mkBtn('⌂ 主菜单', 'muted', data.onMainMenu)
    );

    const foot = document.createElement('div');
    foot.className = 'modal-footnote';
    foot.textContent = '按 Space / Enter / R 立即再来一局 · Esc 返回主菜单';

    this.modalCardEl.append(title, sub, dist, stats, actions, foot);
    this.modalEl.classList.add('visible');
  }

  public hideModal(): void {
    if (!this.ensureInit()) return;
    this.modalEl.classList.remove('visible');
  }
}

export const gameHudDom = new GameHudDom();
