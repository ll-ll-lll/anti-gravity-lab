import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import {
  drawSolidBlocks,
  drawSpikesVisual,
  EnergyCoreVisual,
  GoalPortalVisual,
  LabBackground,
} from '../entities/LabVisuals';
import { PlayerRobot } from '../entities/PlayerRobot';
import { ALL_LEVELS, getLevelById, getNextLevelId, LevelData } from '../levels';
import { GravityDir } from '../levels/types';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { RENDER_SCALE } from '../utils/display';
import { recordLevelClear } from '../utils/storage';
import { createNeonButton } from './uiHelpers';

interface GameSceneData {
  levelId?: string;
}

const IS_DEV = import.meta.env.DEV;

export class GameScene extends Phaser.Scene {
  private level!: LevelData;
  private worldWidth: number = GAME_CONFIG.WIDTH;
  private worldHeight: number = GAME_CONFIG.HEIGHT;

  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private bg!: LabBackground;
  private player!: PlayerRobot;
  private solidsGroup!: Phaser.Physics.Arcade.StaticGroup;
  private spikesGroup!: Phaser.Physics.Arcade.StaticGroup;
  private cores: EnergyCoreVisual[] = [];
  private goal!: GoalPortalVisual;

  // 核心玩法状态
  private gravityDir: GravityDir = 1;
  private flipCooldownTimer = 0;
  private flipBufferTimer = 0;
  private wasGrounded = false;
  private elapsedTime = 0;
  private coresCollected = 0;
  private isDead = false;
  private isCleared = false;
  private isPaused = false;

  // 调试模式状态
  private isInvincible = false;

  // 镜头微倾效果
  private cameraTilt = 0;
  private cameraTiltVelocity = 0;

  // HUD 元素（均由独立零滚动 uiCam 渲染）
  private timerText!: Phaser.GameObjects.Text;
  private coreIcons: Phaser.GameObjects.Text[] = [];
  private gravityBadge!: Phaser.GameObjects.Text;
  private cooldownBarFill!: Phaser.GameObjects.Rectangle;
  private debugText?: Phaser.GameObjects.Text;
  private pauseOverlayObjects: Phaser.GameObjects.GameObject[] = [];
  private deathFlash?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('GameScene');
  }

  public init(data?: GameSceneData): void {
    const requested = data?.levelId ? getLevelById(data.levelId) : undefined;
    this.level = requested ?? ALL_LEVELS[0];

    this.gravityDir = this.level.spawn.gravityDir ?? 1;
    this.flipCooldownTimer = 0;
    this.flipBufferTimer = 0;
    this.wasGrounded = false;
    this.elapsedTime = 0;
    this.coresCollected = 0;
    this.isDead = false;
    this.isCleared = false;
    this.isPaused = false;
    this.isInvincible = false;
    this.cameraTilt = 0;
    this.cameraTiltVelocity = 0;
    this.cores = [];
    this.coreIcons = [];
    this.pauseOverlayObjects = [];
  }

  private addUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.cameras.main.ignore(obj);
    return obj;
  }

  public create(): void {
    const ts = this.level.tileSize;
    this.worldWidth = this.level.widthCols * ts;
    this.worldHeight = this.level.heightRows * ts;

    // 边界：允许左右有墙壁碰撞，上下不设世界硬边界以便掉出边界触发死亡
    this.physics.world.setBounds(0, -160, this.worldWidth, this.worldHeight + 320, true, true, false, false);

    // 动态科幻背景
    this.bg = new LabBackground(this, this.worldWidth, this.worldHeight);
    this.bg.setGravityDir(this.gravityDir);

    // 构建关卡静态地形（数据完全来自 JSON）
    this.solidsGroup = this.physics.add.staticGroup();
    for (const s of this.level.solids) {
      const w = s.w * ts;
      const h = s.h * ts;
      const cx = s.col * ts + w / 2;
      const cy = s.row * ts + h / 2;
      const block = this.solidsGroup.create(cx, cy, 'px-blank') as Phaser.Physics.Arcade.Image;
      block.setDisplaySize(w, h).setVisible(false).refreshBody();
    }
    drawSolidBlocks(this, this.level.solids, ts);

    // 构建尖刺危险区
    this.spikesGroup = this.physics.add.staticGroup();
    for (const sp of this.level.spikes) {
      const count = sp.count ?? 1;
      for (let i = 0; i < count; i++) {
        const cx = (sp.col + i + 0.5) * ts;
        const cy =
          sp.dir === 'up'
            ? (sp.row + 1) * ts - GAME_CONFIG.SPIKE_HITBOX_H / 2
            : sp.row * ts + GAME_CONFIG.SPIKE_HITBOX_H / 2;
        const hit = this.spikesGroup.create(cx, cy, 'px-blank') as Phaser.Physics.Arcade.Image;
        hit
          .setDisplaySize(GAME_CONFIG.SPIKE_HITBOX_W, GAME_CONFIG.SPIKE_HITBOX_H)
          .setVisible(false)
          .refreshBody();
      }
    }
    drawSpikesVisual(this, this.level.spikes, ts);

    // 构建 3 个可选能量核心
    this.level.cores.forEach((c, idx) => {
      const core = new EnergyCoreVisual(this, c.id, c.col * ts, c.row * ts, idx);
      this.cores.push(core);
    });

    // 构建终点舱门
    const goalW = (this.level.goal.w ?? 2) * ts;
    const goalH = (this.level.goal.h ?? 3) * ts;
    this.goal = new GoalPortalVisual(
      this,
      this.level.goal.col * ts,
      this.level.goal.row * ts,
      goalW,
      goalH
    );

    // 创建玩家小机器人
    const spawnX = this.level.spawn.col * ts;
    const spawnY = this.level.spawn.row * ts;
    this.player = new PlayerRobot(this, spawnX, spawnY, this.gravityDir);
    this.player.body.setAllowGravity(true);
    this.player.body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
    this.player.body.setVelocityX(GAME_CONFIG.BASE_SPEED_X);

    // 碰撞与重叠检测
    this.physics.add.collider(this.player.collider, this.solidsGroup);

    this.physics.add.overlap(this.player.collider, this.spikesGroup, () => {
      if (!this.isInvincible) {
        this.triggerDeath();
      }
    });

    for (const core of this.cores) {
      this.physics.add.overlap(this.player.collider, core.collider, () => {
        if (!core.collected && !this.isDead && !this.isCleared) {
          const emitter = core.collect(this);
          if (emitter) this.uiCam.ignore(emitter);
          this.coresCollected += 1;
          soundEngine.playCore(this.coresCollected);
          this.updateCoreHud();
        }
      });
    }

    this.physics.add.overlap(this.player.collider, this.goal.collider, () => {
      if (!this.isDead && !this.isCleared) {
        this.triggerLevelClear();
      }
    });

    // 世界主镜头：2× 高清缩放 + 平滑水平跟随（右侧预留视野便于提前预判）
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.setBounds(0, 0, this.worldWidth, this.worldHeight);
    cam.startFollow(this.player.collider, true, 0.14, 0.08, -220, 0);

    // 独立 UI 镜头：零滚动、零倾斜、2× 高清映射，彻底避免滚动后按钮点击偏移
    this.uiCam = this.cameras
      .add(0, 0, GAME_CONFIG.WIDTH * RENDER_SCALE, GAME_CONFIG.HEIGHT * RENDER_SCALE)
      .setOrigin(0, 0)
      .setZoom(RENDER_SCALE);
    this.uiCam.ignore([...this.children.list]);

    // 死亡红色瞬闪遮罩
    this.deathFlash = this.addUi(
      this.add
        .rectangle(
          GAME_CONFIG.WIDTH / 2,
          GAME_CONFIG.HEIGHT / 2,
          GAME_CONFIG.WIDTH,
          GAME_CONFIG.HEIGHT,
          PALETTE.NEON_MAGENTA,
          0
        )
        .setDepth(90)
    );

    this.createHud();
    this.bindControls();
  }

  private createHud(): void {
    // 顶部半透明 HUD 条（高度 40px，精确对齐第 0 行天花板带，不遮挡下方尖刺）
    const hudBg = this.addUi(this.add.graphics().setDepth(50));
    hudBg.fillStyle(0x050a14, 0.82);
    hudBg.fillRect(0, 0, GAME_CONFIG.WIDTH, 40);
    hudBg.lineStyle(1, PALETTE.NEON_CYAN, 0.45);
    hudBg.lineBetween(0, 40, GAME_CONFIG.WIDTH, 40);

    // 关卡名称
    this.addUi(
      this.add
        .text(20, 20, `${this.level.id}  ${this.level.name}`, {
          fontSize: '16px',
          fontStyle: 'bold',
          color: PALETTE.TEXT_PRIMARY,
        })
        .setOrigin(0, 0.5)
        .setDepth(52)
    );

    // 能量核心计数（3 槽位）
    this.addUi(
      this.add
        .text(340, 20, '核心:', {
          fontSize: '13px',
          color: PALETTE.TEXT_MUTED,
        })
        .setOrigin(0, 0.5)
        .setDepth(52)
    );

    for (let i = 0; i < 3; i++) {
      const icon = this.addUi(
        this.add
          .text(392 + i * 26, 20, '◆', {
            fontSize: '18px',
            color: '#2e415e',
          })
          .setOrigin(0.5)
          .setDepth(52)
      );
      this.coreIcons.push(icon);
    }

    // 计时器 & 目标时间
    this.timerText = this.addUi(
      this.add
        .text(630, 20, `00.00s / 目标 ${this.level.targetTime.toFixed(1)}s`, {
          fontSize: '16px',
          fontStyle: 'bold',
          color: PALETTE.CSS_CYAN,
        })
        .setOrigin(0.5)
        .setDepth(52)
    );

    // 重力方向与冷却指示
    this.gravityBadge = this.addUi(
      this.add
        .text(868, 13, '重力 ↓', {
          fontSize: '13px',
          fontStyle: 'bold',
          color: PALETTE.CSS_CYAN,
        })
        .setOrigin(0.5)
        .setDepth(52)
    );

    const cdBg = this.addUi(
      this.add.rectangle(868, 30, 76, 5, 0x1a2942, 1).setDepth(52)
    );
    cdBg.setStrokeStyle(1, PALETTE.NEON_CYAN, 0.4);

    this.cooldownBarFill = this.addUi(
      this.add
        .rectangle(830, 30, 76, 5, PALETTE.NEON_CYAN, 1)
        .setOrigin(0, 0.5)
        .setDepth(53)
    );

    // 右上角：静音 + 重开 + 暂停 按钮（独立拦截指针事件，避免误触发翻转）
    this.createHudMiniButton(1015, 20, 74, soundEngine.isMuted() ? '🔇 静音' : '🔊 音效', (labelObj) => {
      const muted = soundEngine.toggleMute();
      labelObj.setText(muted ? '🔇 静音' : '🔊 音效');
    });

    this.createHudMiniButton(1102, 20, 74, '↻ 重开', () => {
      this.restartLevel();
    });

    this.createHudMiniButton(1196, 20, 88, '❚❚ 暂停', () => {
      this.togglePause();
    });

    // 开发模式调试信息栏（贴合底部装甲带内侧，不遮挡地板发光顶边）
    if (IS_DEV) {
      this.debugText = this.addUi(
        this.add
          .text(
            46,
            GAME_CONFIG.HEIGHT - 4,
            'DEV [R]重开 [I]无敌:OFF [N]跳关/结算',
            {
              fontSize: '11px',
              color: '#9bb4d4',
              backgroundColor: '#050a14bb',
              padding: { x: 6, y: 2 },
            }
          )
          .setOrigin(0, 1)
          .setDepth(55)
      );
    }
  }

  private createHudMiniButton(
    x: number,
    y: number,
    w: number,
    initialLabel: string,
    onClick: (labelObj: Phaser.GameObjects.Text) => void
  ): void {
    const rect = this.addUi(
      this.add
        .rectangle(x, y, w, 26, PALETTE.BG_PANEL, 0.9)
        .setStrokeStyle(1.4, PALETTE.NEON_CYAN, 0.7)
        .setDepth(52)
        .setInteractive({ useHandCursor: true })
    );

    const label = this.addUi(
      this.add
        .text(x, y, initialLabel, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: PALETTE.TEXT_PRIMARY,
        })
        .setOrigin(0.5)
        .setDepth(53)
    );

    rect.on(
      'pointerdown',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        soundEngine.unlock();
      }
    );

    rect.on(
      'pointerup',
      (_p: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        soundEngine.playUiClick();
        onClick(label);
      }
    );
  }

  private bindControls(): void {
    const requestFlip = () => {
      soundEngine.unlock();
      if (this.isDead || this.isCleared || this.isPaused) return;
      this.flipBufferTimer = GAME_CONFIG.FLIP_BUFFER;
    };

    // 键盘唯一核心操作：空格 / ↑
    this.input.keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (this.isCleared) {
        soundEngine.playUiClick();
        const nextId = getNextLevelId(this.level.id);
        if (nextId) {
          this.scene.restart({ levelId: nextId });
        } else {
          this.restartLevel();
        }
        return;
      }
      requestFlip();
    });

    this.input.keyboard?.on('keydown-UP', (event: KeyboardEvent) => {
      if (event.repeat) return;
      requestFlip();
    });

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (!this.isCleared) return;
      soundEngine.playUiClick();
      const nextId = getNextLevelId(this.level.id);
      if (nextId) {
        this.scene.restart({ levelId: nextId });
      } else {
        this.restartLevel();
      }
    });

    // 鼠标点击 / 触屏点按画布（避开顶部 44px 逻辑高度 HUD 区域）
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.y <= 44 * RENDER_SCALE) return;
      requestFlip();
    });

    // 暂停菜单快捷键（通关界面按 Esc 返回选关）
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.isCleared) {
        soundEngine.playUiClick();
        this.scene.start('LevelSelectScene');
        return;
      }
      this.togglePause();
    });

    // 快速重开
    this.input.keyboard?.on('keydown-R', () => {
      soundEngine.unlock();
      this.restartLevel();
    });

    // 开发模式调试快捷键
    if (IS_DEV) {
      this.input.keyboard?.on('keydown-I', () => {
        this.isInvincible = !this.isInvincible;
        this.player.setInvincibleVisual(this.isInvincible);
        soundEngine.playSwitch();
      });

      this.input.keyboard?.on('keydown-N', () => {
        if (this.isCleared) return;
        const nextId = getNextLevelId(this.level.id);
        if (nextId) {
          this.scene.restart({ levelId: nextId });
        } else {
          this.triggerLevelClear();
        }
      });
    }
  }

  private isPlayerGrounded(): boolean {
    const body = this.player.body;
    return this.gravityDir === 1 ? body.blocked.down : body.blocked.up;
  }

  private executeGravityFlip(): void {
    this.gravityDir = this.gravityDir === 1 ? -1 : 1;
    this.flipBufferTimer = 0;
    this.flipCooldownTimer = GAME_CONFIG.FLIP_COOLDOWN;

    const body = this.player.body;
    body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
    body.setVelocityY(this.gravityDir * GAME_CONFIG.FLIP_INITIAL_VY);

    this.player.onFlip(this.gravityDir);
    this.bg.setGravityDir(this.gravityDir);
    soundEngine.playFlip(this.gravityDir);

    // 翻转重力时的画面轻微倾斜脉冲
    this.cameraTiltVelocity += this.gravityDir === -1 ? -0.18 : 0.18;

    // 脚下电磁翻转火花粒子
    const sparkColor = this.gravityDir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
    const emitter = this.add.particles(body.center.x, body.center.y, 'particle-glow', {
      speed: { min: 60, max: 180 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [sparkColor, 0xffffff],
      lifespan: 200,
      emitting: false,
    });
    emitter.setDepth(19);
    this.uiCam.ignore(emitter);
    emitter.explode(10);
    this.time.delayedCall(260, () => emitter.destroy());

    // 更新 HUD 重力指示
    this.gravityBadge.setText(this.gravityDir === 1 ? '重力 ↓' : '重力 ↑');
    this.gravityBadge.setColor(this.gravityDir === 1 ? PALETTE.CSS_CYAN : PALETTE.CSS_MAGENTA);
    this.cooldownBarFill.setFillStyle(
      this.gravityDir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA
    );
  }

  private triggerDeath(): void {
    if (this.isDead || this.isCleared) return;
    this.isDead = true;

    const body = this.player.body;
    const px = body.center.x;
    const py = body.center.y;

    body.setEnable(false);
    this.player.setDead(true);

    soundEngine.playDeath();
    this.cameras.main.shake(150, 0.0085);

    if (this.deathFlash) {
      this.deathFlash.setAlpha(0.28);
      this.tweens.add({
        targets: this.deathFlash,
        alpha: 0,
        duration: 240,
        ease: 'Quad.Out',
      });
    }

    // 爆裂霓虹粒子
    const shards = this.add.particles(px, py, 'particle-shard', {
      speed: { min: 110, max: 360 },
      angle: { min: 0, max: 360 },
      rotate: { min: 0, max: 360 },
      scale: { start: 1.1, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [PALETTE.NEON_MAGENTA, PALETTE.NEON_CYAN, 0xffffff],
      lifespan: 380,
      emitting: false,
    });
    shards.setDepth(30);
    this.uiCam.ignore(shards);
    shards.explode(22);

    // 0.42s（< 0.5s）快速重开当前关
    this.time.delayedCall(GAME_CONFIG.DEATH_RESTART_DELAY_MS, () => {
      shards.destroy();
      this.restartLevel();
    });
  }

  private triggerLevelClear(): void {
    if (this.isCleared || this.isDead) return;
    this.isCleared = true;

    const body = this.player.body;
    body.setVelocity(0, 0);
    body.setAllowGravity(false);
    body.setEnable(false);

    // 结算时归正主镜头倾角
    this.cameraTilt = 0;
    this.cameraTiltVelocity = 0;
    this.cameras.main.setRotation(0);

    soundEngine.playClear();

    const clearTime = this.elapsedTime;
    const result = recordLevelClear(
      this.level.id,
      this.coresCollected,
      clearTime,
      this.level.targetTime
    );

    // 庆祝粒子
    const celebration = this.add.particles(body.center.x, body.center.y, 'particle-glow', {
      speed: { min: 90, max: 280 },
      scale: { start: 1, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [PALETTE.NEON_CYAN, PALETTE.NEON_AMBER, PALETTE.NEON_MAGENTA],
      lifespan: 600,
      emitting: false,
    });
    celebration.setDepth(30);
    this.uiCam.ignore(celebration);
    celebration.explode(28);

    this.showClearOverlay(clearTime, result.starsEarned, result.starDetails);
  }

  private showClearOverlay(
    clearTime: number,
    starsEarned: number,
    starDetails: [boolean, boolean, boolean]
  ): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    this.addUi(
      this.add
        .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x030712, 0.72)
        .setDepth(100)
    );

    const panel = this.addUi(this.add.graphics().setDepth(101));
    panel.fillStyle(PALETTE.BG_PANEL, 0.96);
    panel.fillRoundedRect(cx - 280, cy - 220, 560, 440, 18);
    panel.lineStyle(2.5, PALETTE.NEON_CYAN, 0.95);
    panel.strokeRoundedRect(cx - 280, cy - 220, 560, 440, 18);

    this.addUi(
      this.add
        .text(cx, cy - 168, `实验通关 // ${this.level.id}`, {
          fontSize: '30px',
          fontStyle: 'bold',
          color: PALETTE.CSS_CYAN,
        })
        .setOrigin(0.5)
        .setDepth(102)
    );

    const starsStr = `${'★'.repeat(starsEarned)}${'☆'.repeat(3 - starsEarned)}`;
    this.addUi(
      this.add
        .text(cx, cy - 110, starsStr, {
          fontSize: '46px',
          color: PALETTE.CSS_AMBER,
          letterSpacing: 12,
        })
        .setOrigin(0.5)
        .setDepth(102)
    );

    const lines = [
      `${starDetails[0] ? '✔' : '✖'}  ① 抵达终点舱门`,
      `${starDetails[1] ? '✔' : '✖'}  ② 集齐能量核心（${this.coresCollected} / 3）`,
      `${starDetails[2] ? '✔' : '✖'}  ③ 目标时间内通关（${clearTime.toFixed(2)}s / ≤ ${this.level.targetTime.toFixed(1)}s）`,
    ];

    lines.forEach((line, i) => {
      this.addUi(
        this.add
          .text(cx - 205, cy - 42 + i * 36, line, {
            fontSize: '18px',
            color: starDetails[i] ? PALETTE.TEXT_PRIMARY : PALETTE.TEXT_MUTED,
          })
          .setOrigin(0, 0.5)
          .setDepth(102)
      );
    });

    const nextId = getNextLevelId(this.level.id);

    const replayBtn = createNeonButton(this, {
      x: nextId ? cx - 120 : cx - 110,
      y: cy + 122,
      width: 200,
      height: 50,
      label: '↻ 再来一次',
      accent: PALETTE.NEON_CYAN,
      fontSize: '17px',
      onClick: () => this.restartLevel(),
    });
    this.addUi(replayBtn.setDepth(105));

    const rightBtn = createNeonButton(this, {
      x: nextId ? cx + 120 : cx + 110,
      y: cy + 122,
      width: 200,
      height: 50,
      label: nextId ? '下一关 ▶' : '☰ 返回选关',
      accent: PALETTE.NEON_MAGENTA,
      fontSize: '17px',
      onClick: () => {
        if (nextId) {
          this.scene.restart({ levelId: nextId });
        } else {
          this.scene.start('LevelSelectScene');
        }
      },
    });
    this.addUi(rightBtn.setDepth(105));

    this.addUi(
      this.add
        .text(cx, cy + 180, '进度已自动保存（Enter/Space 重玩 · Esc 返回选关）', {
          fontSize: '13px',
          color: PALETTE.TEXT_MUTED,
        })
        .setOrigin(0.5)
        .setDepth(102)
    );
  }

  private togglePause(): void {
    if (this.isDead || this.isCleared) return;

    this.isPaused = !this.isPaused;
    if (this.isPaused) {
      this.physics.world.pause();
      this.showPauseOverlay();
    } else {
      this.physics.world.resume();
      this.pauseOverlayObjects.forEach((o) => o.destroy());
      this.pauseOverlayObjects = [];
    }
  }

  private showPauseOverlay(): void {
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    const addPause = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.addUi(obj);
      this.pauseOverlayObjects.push(obj);
      return obj;
    };

    addPause(
      this.add
        .rectangle(cx, cy, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, 0x030712, 0.72)
        .setDepth(100)
    );

    const panel = addPause(this.add.graphics().setDepth(101));
    panel.fillStyle(PALETTE.BG_PANEL, 0.96);
    panel.fillRoundedRect(cx - 210, cy - 190, 420, 380, 16);
    panel.lineStyle(2, PALETTE.NEON_CYAN, 0.9);
    panel.strokeRoundedRect(cx - 210, cy - 190, 420, 380, 16);

    addPause(
      this.add
        .text(cx, cy - 135, '实验暂停', {
          fontSize: '28px',
          fontStyle: 'bold',
          color: PALETTE.TEXT_PRIMARY,
        })
        .setOrigin(0.5)
        .setDepth(102)
    );

    addPause(
      createNeonButton(this, {
        x: cx,
        y: cy - 58,
        width: 260,
        height: 48,
        label: '▶ 继续实验',
        accent: PALETTE.NEON_CYAN,
        fontSize: '18px',
        onClick: () => this.togglePause(),
      }).setDepth(105)
    );

    addPause(
      createNeonButton(this, {
        x: cx,
        y: cy + 8,
        width: 260,
        height: 48,
        label: '↻ 重新开始当前关',
        accent: PALETTE.NEON_CYAN,
        fontSize: '18px',
        onClick: () => this.restartLevel(),
      }).setDepth(105)
    );

    addPause(
      createNeonButton(this, {
        x: cx,
        y: cy + 74,
        width: 260,
        height: 48,
        label: '☰ 选择关卡',
        accent: PALETTE.NEON_MAGENTA,
        fontSize: '18px',
        onClick: () => this.scene.start('LevelSelectScene'),
      }).setDepth(105)
    );

    addPause(
      createNeonButton(this, {
        x: cx,
        y: cy + 140,
        width: 260,
        height: 44,
        label: '⌂ 返回主菜单',
        accent: 0x5c759e,
        fontSize: '16px',
        onClick: () => this.scene.start('MenuScene'),
      }).setDepth(105)
    );
  }

  private restartLevel(): void {
    this.physics.world.resume();
    this.scene.restart({ levelId: this.level.id });
  }

  private updateCoreHud(): void {
    for (let i = 0; i < 3; i++) {
      const lit = i < this.coresCollected;
      this.coreIcons[i]?.setColor(lit ? PALETTE.CSS_AMBER : '#2e415e');
    }
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);

    const view = this.cameras.main.worldView;
    this.bg.update(dt, view.x, view.y);
    this.goal.update(dt);
    for (const c of this.cores) {
      c.update(dt);
    }

    if (this.isPaused || this.isDead || this.isCleared) {
      return;
    }

    // 相机微倾阻尼弹簧动画
    const tiltTarget = this.gravityDir === 1 ? 0 : -0.008;
    const springForce = (tiltTarget - this.cameraTilt) * 65 - this.cameraTiltVelocity * 11;
    this.cameraTiltVelocity += springForce * dt;
    this.cameraTilt = Phaser.Math.Clamp(this.cameraTilt + this.cameraTiltVelocity * dt, -0.036, 0.036);
    this.cameras.main.setRotation(this.cameraTilt);

    this.elapsedTime += dt;
    this.timerText.setText(
      `${this.elapsedTime.toFixed(2)}s / 目标 ${this.level.targetTime.toFixed(1)}s`
    );
    this.timerText.setColor(
      this.elapsedTime <= this.level.targetTime ? PALETTE.CSS_CYAN : PALETTE.CSS_MAGENTA
    );

    // 自动持续向右移动（不能停下或回头）
    const body = this.player.body;
    body.setVelocityX(GAME_CONFIG.BASE_SPEED_X);

    // 冷却与 0.1s 预输入缓冲递减
    if (this.flipCooldownTimer > 0) {
      this.flipCooldownTimer = Math.max(0, this.flipCooldownTimer - dt);
    }
    if (this.flipBufferTimer > 0) {
      this.flipBufferTimer = Math.max(0, this.flipBufferTimer - dt);
    }

    const grounded = this.isPlayerGrounded();
    if (grounded && !this.wasGrounded) {
      this.player.onLand();
    }
    this.wasGrounded = grounded;

    // 仅限着地时触发翻转（支持 0.1s 预输入缓冲 + 0.25s 冷却）
    if (this.flipBufferTimer > 0 && this.flipCooldownTimer <= 0 && grounded) {
      this.executeGravityFlip();
    }

    // 更新冷却进度条
    const readyRatio = 1 - this.flipCooldownTimer / GAME_CONFIG.FLIP_COOLDOWN;
    this.cooldownBarFill.setDisplaySize(76 * Phaser.Math.Clamp(readyRatio, 0, 1), 5);

    // 同步可爱机器人视觉形变与拖尾
    this.player.sync(dt, grounded);

    // 掉出上下边界立即死亡
    if (body.center.y < -36 || body.center.y > this.worldHeight + 36) {
      if (this.isInvincible) {
        // 无敌模式下掉出边界自动翻转拉回
        this.player.collider.setPosition(
          body.center.x,
          Phaser.Math.Clamp(body.center.y, 60, this.worldHeight - 80)
        );
        this.executeGravityFlip();
      } else {
        this.triggerDeath();
        return;
      }
    }

    // DEV 调试实时信息
    if (this.debugText) {
      this.debugText.setText(
        `DEV [R]重开 [I]无敌:${this.isInvincible ? 'ON' : 'OFF'} [N]跳关 | ` +
          `x=${Math.round(body.center.x)} y=${Math.round(body.center.y)} vy=${Math.round(body.velocity.y)} ` +
          `ground=${grounded ? 'Y' : 'N'} buf=${this.flipBufferTimer.toFixed(2)}`
      );
    }
  }
}
