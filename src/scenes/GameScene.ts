import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { GhostRobot } from '../entities/GhostRobot';
import {
  drawSolidBlocks,
  drawSpikesVisual,
  EnergyCoreVisual,
  GoalPortalVisual,
  LabBackground,
} from '../entities/LabVisuals';
import { PlayerRobot } from '../entities/PlayerRobot';
import { SpeedLinesOverlay } from '../entities/SpeedLinesOverlay';
import {
  GravityFieldEntity,
  LaserWallEntity,
  MovingDoorEntity,
  SwitchPadEntity,
} from '../entities/Stage2Mechanics';
import {
  ConveyorBeltEntity,
  FragileFloorEntity,
  MovingPlatformEntity,
  PatrolDroneEntity,
} from '../entities/Stage3Mechanics';
import {
  FluxRingEntity,
  PhaseBlockEntity,
  WarpPortalEntity,
} from '../entities/Stage4Mechanics';
import { ALL_LEVELS, getLevelById, getNextLevelId, LevelData } from '../levels';
import { GravityDir } from '../levels/types';
import { isPlayerStandingOnSurface, rectsIntersect } from '../sim/mechanicsMath';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { gameHudDom, MechanicHintChip } from '../ui/GameHudDom';
import { getChapterTheme } from '../utils/chapterThemes';
import { RENDER_SCALE } from '../utils/display';
import { toggleFullscreen } from '../utils/fullscreen';
import { getLevelRecord, recordLevelClear } from '../utils/storage';

function buildLevelHints(level: LevelData, hasGhost: boolean): MechanicHintChip[] {
  const hints: MechanicHintChip[] = [];
  if (level.portals && level.portals.length > 0) {
    hints.push({ text: '🌀 传送门：穿入瞬移（带⇅翻转重力）', tone: 'hot' });
  }
  if (level.phaseBlocks && level.phaseBlocks.length > 0) {
    hints.push({ text: '▦ 相位块：虚实交替（闪烁预警）', tone: 'hot' });
  }
  if (level.fluxRings && level.fluxRings.length > 0) {
    hints.push({ text: '⇅ 充能环：穿过可在半空再翻一次', tone: 'cool' });
  }
  if (level.fragileFloors && level.fragileFloors.length > 0) {
    hints.push({ text: '❖ 脆晶板：踩踏后迅速碎裂', tone: 'warm' });
  }
  if (level.conveyors && level.conveyors.length > 0) {
    hints.push({ text: '» 传送带：改变冲刺速度', tone: 'warm' });
  }
  if (level.gravityFields && level.gravityFields.length > 0) {
    hints.push({ text: '⚡ 反重力场：进入自动翻转', tone: 'cool' });
  }
  if (hasGhost) {
    hints.push({ text: '★ 幽灵残影：同场竞速历史最快纪录', tone: 'warm' });
  }
  return hints.slice(0, 4);
}

export interface GameSceneData {
  levelId?: string;
  attemptCount?: number;
  deathCount?: number;
  waitToStart?: boolean;
}

interface DebugSnapshot {
  levelId: string;
  elapsedTime: number;
  targetTime: number;
  x: number;
  y: number;
  vy: number;
  gravityDir: GravityDir;
  grounded: boolean;
  coresCollected: number;
  attemptCount: number;
  deathCount: number;
  isWaitingToStart: boolean;
  isPaused: boolean;
  isDead: boolean;
  isCleared: boolean;
}

declare global {
  interface Window {
    __AGL_DEBUG__?: () => DebugSnapshot;
  }
}

const IS_DEV = import.meta.env.DEV;

export class GameScene extends Phaser.Scene {
  private level!: LevelData;
  private worldWidth: number = GAME_CONFIG.WIDTH;
  private worldHeight: number = GAME_CONFIG.HEIGHT;

  private bg!: LabBackground;
  private player!: PlayerRobot;
  private ghost?: GhostRobot;
  private speedLines!: SpeedLinesOverlay;
  private solidsGroup!: Phaser.Physics.Arcade.StaticGroup;
  private spikesGroup!: Phaser.Physics.Arcade.StaticGroup;
  private cores: EnergyCoreVisual[] = [];
  private lasers: LaserWallEntity[] = [];
  private doors: MovingDoorEntity[] = [];
  private switches: SwitchPadEntity[] = [];
  private gravityFields: GravityFieldEntity[] = [];
  private movingPlatforms: MovingPlatformEntity[] = [];
  private conveyors: ConveyorBeltEntity[] = [];
  private drones: PatrolDroneEntity[] = [];
  private fragileFloors: FragileFloorEntity[] = [];
  private portals: WarpPortalEntity[] = [];
  private phaseBlocks: PhaseBlockEntity[] = [];
  private fluxRings: FluxRingEntity[] = [];
  private goal!: GoalPortalVisual;
  private visualPhase = 0;

  // 核心玩法状态
  private gravityDir: GravityDir = 1;
  private flipCooldownTimer = 0;
  private flipBufferTimer = 0;
  private coyoteTimer = 0;
  private startGraceTimer = 0;
  private hasAirFlip = false;
  private currentSpeedX: number = GAME_CONFIG.BASE_SPEED_X;
  private recordedFlipTimes: number[] = [];
  private wasGrounded = false;
  private elapsedTime = 0;
  private coresCollected = 0;
  private attemptCount = 1;
  private deathCount = 0;
  private isWaitingToStart = true;
  private isDead = false;
  private isCleared = false;
  private isPaused = false;
  private pausedDuringDeath = false;

  // 死亡重开计时器与粒子引用（用于死亡动画期间立即响应暂停/重开）
  private deathRespawnTimer?: Phaser.Time.TimerEvent;
  private deathShards?: Phaser.GameObjects.Particles.ParticleEmitter;

  // 调试模式状态
  private isInvincible = false;

  // 镜头微倾效果
  private cameraTilt = 0;
  private cameraTiltVelocity = 0;

  // 死亡红闪与传送青闪遮罩
  private flashCam!: Phaser.Cameras.Scene2D.Camera;
  private deathFlash?: Phaser.GameObjects.Rectangle;
  private warpFlash?: Phaser.GameObjects.Rectangle;

  constructor() {
    super('GameScene');
  }

  public init(data?: GameSceneData): void {
    const requested = data?.levelId ? getLevelById(data.levelId) : undefined;
    this.level = requested ?? ALL_LEVELS[0];

    this.gravityDir = this.level.spawn.gravityDir ?? 1;
    this.flipCooldownTimer = 0;
    this.flipBufferTimer = 0;
    this.coyoteTimer = 0;
    this.startGraceTimer = 0;
    this.hasAirFlip = false;
    this.currentSpeedX = GAME_CONFIG.BASE_SPEED_X;
    this.recordedFlipTimes = [];
    this.ghost = undefined;
    this.wasGrounded = false;
    this.elapsedTime = 0;
    this.coresCollected = 0;
    this.attemptCount = data?.attemptCount ?? 1;
    this.deathCount = data?.deathCount ?? 0;
    this.isWaitingToStart = data?.waitToStart ?? true;
    this.isDead = false;
    this.isCleared = false;
    this.isPaused = false;
    this.pausedDuringDeath = false;
    this.deathRespawnTimer = undefined;
    this.deathShards = undefined;
    this.isInvincible = false;
    this.cameraTilt = 0;
    this.cameraTiltVelocity = 0;
    this.visualPhase = 0;
    this.cores = [];
    this.lasers = [];
    this.doors = [];
    this.switches = [];
    this.gravityFields = [];
    this.movingPlatforms = [];
    this.conveyors = [];
    this.drones = [];
    this.fragileFloors = [];
    this.portals = [];
    this.phaseBlocks = [];
    this.fluxRings = [];
  }

  public create(): void {
    const ts = this.level.tileSize;
    this.worldWidth = this.level.widthCols * ts;
    this.worldHeight = this.level.heightRows * ts;

    // 切换本章节专属背景音乐（首交互自动启动）
    soundEngine.setBgmDucked(false);
    soundEngine.playChapterBgm(this.level.chapter);

    // 检查是否存在历史最快通关幽灵轨迹
    const prevRec = getLevelRecord(this.level.id);
    const ghostFlips =
      prevRec?.bestFlipTimes && prevRec.bestFlipTimes.length > 0 ? prevRec.bestFlipTimes : null;

    // 挂载响应式 DOM HUD 并刷新画布适配剩余高度
    gameHudDom.mountGameplay(
      this.level.id,
      this.level.name,
      soundEngine.isMuted(),
      soundEngine.isBgmMuted(),
      {
        onToggleMute: () => soundEngine.toggleMute(),
        onToggleBgm: () => soundEngine.toggleBgm(),
        onRestart: () => {
          soundEngine.unlock();
          soundEngine.playUiClick();
          this.handleRestartAction();
        },
        onTogglePause: () => {
          soundEngine.unlock();
          soundEngine.playUiClick();
          this.togglePause();
        },
        onStageTap: () => this.handlePrimaryAction(),
      }
    );
    gameHudDom.setCores(0);
    gameHudDom.setTimer(0, this.level.targetTime);
    gameHudDom.setRunStats(this.attemptCount, this.deathCount);
    gameHudDom.setGravity(this.gravityDir, 1, false);
    gameHudDom.setStartBannerContent(
      this.level.subtitle,
      buildLevelHints(this.level, ghostFlips !== null)
    );
    gameHudDom.setWaitingToStart(this.isWaitingToStart);
    this.scale.refresh();

    // 边界：允许左右有墙壁碰撞，上下不设世界硬边界以便掉出边界触发死亡
    this.physics.world.setBounds(
      0,
      -160,
      this.worldWidth,
      this.worldHeight + 320,
      true,
      true,
      false,
      false
    );

    // 按章节切换视觉风格背景
    const theme = getChapterTheme(this.level.chapter);
    this.bg = new LabBackground(this, this.worldWidth, this.worldHeight, theme);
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
    drawSolidBlocks(this, this.level.solids, ts, theme);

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

    // 构建 3 个金黄色可选能量核心
    this.level.cores.forEach((c, idx) => {
      const core = new EnergyCoreVisual(this, c.id, c.col * ts, c.row * ts, idx);
      this.cores.push(core);
    });

    // 构建移动门与压力开关（阶段 2 机关）
    const doorMap = new Map<string, MovingDoorEntity>();
    (this.level.doors ?? []).forEach((doorDef, idx) => {
      const door = new MovingDoorEntity(this, doorDef, ts, idx);
      this.doors.push(door);
      doorMap.set(doorDef.id, door);
    });
    for (const swDef of this.level.switches ?? []) {
      const targetDoor = doorMap.get(swDef.targetDoorId);
      if (targetDoor) {
        this.switches.push(new SwitchPadEntity(this, swDef, targetDoor, ts));
      }
    }

    // 构建反重力场（进入即触发翻转）
    for (const gfDef of this.level.gravityFields ?? []) {
      this.gravityFields.push(new GravityFieldEntity(this, gfDef, ts));
    }

    // 构建激光墙（固定 / 周期闪烁）
    for (const laserDef of this.level.lasers ?? []) {
      this.lasers.push(new LaserWallEntity(this, laserDef, ts));
    }

    // 构建阶段 3 机关：移动平台、传送带、脆弱地板、上下巡逻无人机
    for (const mpDef of this.level.movingPlatforms ?? []) {
      this.movingPlatforms.push(new MovingPlatformEntity(this, mpDef, ts));
    }
    for (const cvDef of this.level.conveyors ?? []) {
      this.conveyors.push(new ConveyorBeltEntity(this, cvDef, ts));
    }
    for (const ffDef of this.level.fragileFloors ?? []) {
      this.fragileFloors.push(new FragileFloorEntity(this, ffDef, ts));
    }
    for (const drDef of this.level.drones ?? []) {
      this.drones.push(new PatrolDroneEntity(this, drDef, ts));
    }

    // 构建阶段 4（第 3 章）专属机关：空间传送门、相位虚实块、空中翻转充能环
    (this.level.portals ?? []).forEach((ptDef, idx) => {
      this.portals.push(new WarpPortalEntity(this, ptDef, ts, idx));
    });
    for (const pbDef of this.level.phaseBlocks ?? []) {
      this.phaseBlocks.push(new PhaseBlockEntity(this, pbDef, ts));
    }
    (this.level.fluxRings ?? []).forEach((frDef, idx) => {
      this.fluxRings.push(new FluxRingEntity(this, frDef, ts, idx));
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
    this.player.body.setVelocityX(this.isWaitingToStart ? 0 : GAME_CONFIG.BASE_SPEED_X);

    // 若存在历史最佳记录，则生成个人最佳幽灵残影同场竞速
    if (ghostFlips) {
      this.ghost = new GhostRobot(this, this.level, ghostFlips);
    }
    this.speedLines = new SpeedLinesOverlay(this);

    // 碰撞与重叠检测
    this.physics.add.collider(this.player.collider, this.solidsGroup);
    for (const door of this.doors) {
      this.physics.add.collider(this.player.collider, door.collider);
    }
    for (const mp of this.movingPlatforms) {
      this.physics.add.collider(this.player.collider, mp.collider);
    }
    for (const cv of this.conveyors) {
      this.physics.add.collider(this.player.collider, cv.collider);
    }
    for (const ff of this.fragileFloors) {
      this.physics.add.collider(this.player.collider, ff.collider);
    }
    for (const pb of this.phaseBlocks) {
      this.physics.add.collider(this.player.collider, pb.collider);
    }

    this.physics.add.overlap(this.player.collider, this.spikesGroup, () => {
      if (!this.isInvincible && !this.isWaitingToStart) {
        this.triggerDeath();
      }
    });

    for (const core of this.cores) {
      this.physics.add.overlap(this.player.collider, core.collider, () => {
        if (!core.collected && !this.isDead && !this.isCleared && !this.isWaitingToStart) {
          const emitter = core.collect(this);
          if (emitter) this.flashCam.ignore(emitter);
          this.coresCollected += 1;
          soundEngine.playCore(this.coresCollected);
          gameHudDom.setCores(this.coresCollected);
        }
      });
    }

    this.physics.add.overlap(this.player.collider, this.goal.collider, () => {
      if (!this.isDead && !this.isCleared && !this.isWaitingToStart) {
        this.triggerLevelClear();
      }
    });

    // 世界主镜头：高清缩放 + 平滑水平跟随
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.setBounds(0, 0, this.worldWidth, this.worldHeight);
    cam.startFollow(this.player.collider, true, 0.14, 0.08, -220, 0);

    // 独立闪屏层镜头（承载死亡红闪与传送门青闪）
    this.flashCam = this.cameras
      .add(0, 0, GAME_CONFIG.WIDTH * RENDER_SCALE, GAME_CONFIG.HEIGHT * RENDER_SCALE)
      .setOrigin(0, 0)
      .setZoom(RENDER_SCALE);
    this.flashCam.ignore([...this.children.list]);

    this.deathFlash = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        GAME_CONFIG.HEIGHT / 2,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        PALETTE.NEON_MAGENTA,
        0
      )
      .setDepth(90);
    this.warpFlash = this.add
      .rectangle(
        GAME_CONFIG.WIDTH / 2,
        GAME_CONFIG.HEIGHT / 2,
        GAME_CONFIG.WIDTH,
        GAME_CONFIG.HEIGHT,
        0x38bdf8,
        0
      )
      .setDepth(89);
    cam.ignore(this.deathFlash);
    cam.ignore(this.warpFlash);

    // 绑定固定物理步长事件，确保计时器与物理位移在任意帧率下 1:1 真实同步
    this.physics.world.on('worldstep', this.handleWorldStep, this);

    this.bindKeyboardControls();

    // 暴露只读运行态快照供自动化测试核验计时器与状态
    window.__AGL_DEBUG__ = () => ({
      levelId: this.level.id,
      elapsedTime: this.elapsedTime,
      targetTime: this.level.targetTime,
      x: Math.round(this.player.body.center.x),
      y: Math.round(this.player.body.center.y),
      vy: Math.round(this.player.body.velocity.y),
      gravityDir: this.gravityDir,
      grounded: this.isPlayerGrounded(),
      coresCollected: this.coresCollected,
      attemptCount: this.attemptCount,
      deathCount: this.deathCount,
      isWaitingToStart: this.isWaitingToStart,
      isPaused: this.isPaused,
      isDead: this.isDead,
      isCleared: this.isCleared,
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      // ArcadePhysics.shutdown() 会先于或同步于此回调将 this.physics.world 置空并清理所有监听
      this.physics?.world?.off('worldstep', this.handleWorldStep, this);
      this.deathRespawnTimer?.remove(false);
      this.deathRespawnTimer = undefined;
      this.deathShards = undefined;
      this.tweens?.resumeAll();
    });
  }

  private bindKeyboardControls(): void {
    // 键盘核心操作：空格 / ↑
    this.input.keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (this.isCleared) {
        soundEngine.playUiClick();
        const nextId = getNextLevelId(this.level.id);
        if (nextId) {
          this.goToLevel(nextId, true);
        } else {
          this.restartLevel({ keepStats: false, waitToStart: true });
        }
        return;
      }
      this.handlePrimaryAction();
    });

    this.input.keyboard?.on('keydown-UP', (event: KeyboardEvent) => {
      if (event.repeat) return;
      this.handlePrimaryAction();
    });

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.isWaitingToStart) {
        this.handlePrimaryAction();
        return;
      }
      if (!this.isCleared) return;
      soundEngine.playUiClick();
      const nextId = getNextLevelId(this.level.id);
      if (nextId) {
        this.goToLevel(nextId, true);
      } else {
        this.restartLevel({ keepStats: false, waitToStart: true });
      }
    });

    // 暂停菜单快捷键（通关界面按 Esc 返回选关）
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.isCleared) {
        soundEngine.playUiClick();
        this.leaveToScene('LevelSelectScene');
        return;
      }
      this.togglePause();
    });

    // 快速重开（含死亡动画期间立即响应）
    this.input.keyboard?.on('keydown-R', () => {
      soundEngine.unlock();
      this.handleRestartAction();
    });

    // F 键快捷切换全屏
    this.input.keyboard?.on('keydown-F', () => {
      soundEngine.unlock();
      void toggleFullscreen();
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
        if (this.isWaitingToStart) {
          this.beginRun();
        }
        const nextId = getNextLevelId(this.level.id);
        if (nextId) {
          this.goToLevel(nextId, true);
        } else {
          this.triggerLevelClear();
        }
      });
    }
  }

  /**
   * 统一处理主输入（空格 / ↑ / 触摸画布或空白区域）：
   * - 静止待机时：首次输入启动奔跑（不原地误翻转），随后沿安全跑道向右疾驰
   * - 奔跑中：写入 0.1s 预输入缓冲，着地且冷却就绪时执行翻转
   */
  private handlePrimaryAction(): void {
    soundEngine.unlock();
    if (this.isDead || this.isCleared || this.isPaused) return;
    if (this.isWaitingToStart) {
      this.beginRun();
      return;
    }
    if (this.startGraceTimer > 0) return;
    this.flipBufferTimer = GAME_CONFIG.FLIP_BUFFER;
  }

  private beginRun(): void {
    if (!this.isWaitingToStart) return;
    this.isWaitingToStart = false;
    this.flipBufferTimer = 0;
    this.flipCooldownTimer = 0;
    // 开跑后 0.22s 内忽略重复输入缓冲，确保按空格启动绝不连带误翻转
    this.startGraceTimer = 0.22;
    gameHudDom.setWaitingToStart(false);
    this.player.body.setVelocityX(GAME_CONFIG.BASE_SPEED_X);
    soundEngine.playUiClick();
  }

  /**
   * 物理固定步长回调（真实步长 stepDt = 1/60s）：
   * 保证真实 dt 计时器与角色水平/垂直物理位移在任意设备与帧率下完全一致。
   */
  private handleWorldStep(stepDt: number): void {
    if (this.isPaused || this.isDead || this.isCleared) return;

    const body = this.player.body;
    if (this.isWaitingToStart) {
      body.setVelocityX(0);
      return;
    }

    // 真实 dt（秒）累加，同步推进幽灵残影
    this.elapsedTime += stepDt;
    this.ghost?.step(stepDt);

    // 玩家当前碰撞盒
    let playerBox = {
      left: body.left,
      right: body.right,
      top: body.top,
      bottom: body.bottom,
    };

    // 0. 移动平台步进（若玩家贴合在垂直移动平台上，随平台平滑上下承托）
    for (const mp of this.movingPlatforms) {
      const riding = isPlayerStandingOnSurface(playerBox, mp.currentRect, this.gravityDir);
      mp.step(this.elapsedTime);
      if (riding && mp.lastDeltaY !== 0) {
        this.player.collider.y += mp.lastDeltaY;
        body.y += mp.lastDeltaY;
        body.prev.y += mp.lastDeltaY;
        body.prevFrame.y += mp.lastDeltaY;
        body.updateCenter();
        playerBox = {
          left: body.left,
          right: body.right,
          top: body.top,
          bottom: body.bottom,
        };
      }
    }

    // 自动持续向右移动（叠加传送带速度修正，保证永远不会推停或反向推出屏幕）
    let targetSpeedX: number = GAME_CONFIG.BASE_SPEED_X;
    for (const cv of this.conveyors) {
      if (isPlayerStandingOnSurface(playerBox, cv.rect, this.gravityDir)) {
        targetSpeedX = Phaser.Math.Clamp(
          GAME_CONFIG.BASE_SPEED_X + cv.def.speedDelta,
          GAME_CONFIG.MIN_CONVEYOR_SPEED_X,
          GAME_CONFIG.MAX_CONVEYOR_SPEED_X
        );
        break;
      }
    }
    this.currentSpeedX = targetSpeedX;
    body.setVelocityX(targetSpeedX);

    if (this.startGraceTimer > 0) {
      this.startGraceTimer = Math.max(0, this.startGraceTimer - stepDt);
    }

    // 冷却与 0.1s 预输入缓冲递减
    if (this.flipCooldownTimer > 0) {
      this.flipCooldownTimer = Math.max(0, this.flipCooldownTimer - stepDt);
    }
    if (this.flipBufferTimer > 0) {
      this.flipBufferTimer = Math.max(0, this.flipBufferTimer - stepDt);
    }

    const grounded = this.isPlayerGrounded();
    if (grounded) {
      this.coyoteTimer = GAME_CONFIG.COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - stepDt);
    }

    if (grounded && !this.wasGrounded) {
      this.player.onLand();
      // 着地瞬间脚底轻质电磁火花（首帧落地不触发）
      if (this.elapsedTime > 0.15) {
        const footY = this.gravityDir === 1 ? body.bottom : body.top;
        const landSparks = this.add.particles(body.center.x, footY, 'particle-glow', {
          speedX: { min: -140, max: 40 },
          speedY: { min: -40 * this.gravityDir, max: -10 * this.gravityDir },
          scale: { start: 0.45, end: 0 },
          alpha: { start: 0.85, end: 0 },
          tint: [this.gravityDir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA, 0xffffff],
          lifespan: 180,
          emitting: false,
        });
        landSparks.setDepth(19);
        this.flashCam.ignore(landSparks);
        landSparks.explode(5);
        this.time.delayedCall(220, () => landSparks.destroy());
      }
    }
    this.wasGrounded = grounded;

    // 着地、土狼宽容期内或持有空中充能环时触发手动翻转（0.16s 预输入缓冲 + 0.085s 离地宽容 + 0.25s 冷却）
    const canGroundFlip = grounded || this.coyoteTimer > 0;
    const canFlipNow = canGroundFlip || this.hasAirFlip;
    if (this.flipBufferTimer > 0 && this.flipCooldownTimer <= 0 && canFlipNow) {
      this.recordedFlipTimes.push(Math.max(0.01, Number((this.elapsedTime - stepDt).toFixed(3))));
      if (!canGroundFlip && this.hasAirFlip) {
        this.hasAirFlip = false;
        this.player.setAirFlipCharge(false);
      }
      this.coyoteTimer = 0;
      this.executeGravityFlip(false);
    }

    // 0b. 相位虚实块按时间节拍切换实体/虚空碰撞状态
    for (const pb of this.phaseBlocks) {
      pb.step(this.elapsedTime);
    }

    // 1. 压力开关与移动门联动
    for (const sw of this.switches) {
      sw.step(stepDt);
      if (rectsIntersect(playerBox, sw.hitbox)) {
        const newlyTriggered = sw.trigger();
        if (newlyTriggered) {
          soundEngine.playSwitch();
          const swSparks = this.add.particles(body.center.x, body.center.y, 'particle-glow', {
            speed: { min: 50, max: 150 },
            scale: { start: 0.7, end: 0 },
            alpha: { start: 0.95, end: 0 },
            tint: [sw.accentColor, 0xffffff],
            lifespan: 220,
            emitting: false,
          });
          swSparks.setDepth(22);
          this.flashCam.ignore(swSparks);
          swSparks.explode(10);
          this.time.delayedCall(260, () => swSparks.destroy());
        }
      }
    }
    for (const door of this.doors) {
      const shouldOpen = this.switches.some(
        (sw) => sw.def.targetDoorId === door.def.id && sw.activated
      );
      door.step(stepDt, shouldOpen);
    }

    // 2. 反重力场（进入即触发翻转，单次进出防抖）
    for (const gf of this.gravityFields) {
      const inside = rectsIntersect(playerBox, gf.hitbox);
      if (inside && !gf.playerInside) {
        gf.playerInside = true;
        gf.onTriggerFlash();
        this.executeGravityFlip(true);
      } else if (!inside && gf.playerInside) {
        gf.playerInside = false;
      }
    }

    // 2b. 空间传送门（单向瞬移至出口，可选同步翻转重力）
    for (const portal of this.portals) {
      if (portal.triggered) continue;
      if (rectsIntersect(playerBox, portal.entryHitbox)) {
        portal.onWarp(this, this.flashCam);
        soundEngine.playPortal();
        if (this.warpFlash) {
          this.warpFlash.setFillStyle(portal.accentColor, 1);
          this.warpFlash.setAlpha(0.18);
          this.tweens.add({
            targets: this.warpFlash,
            alpha: 0,
            duration: 180,
            ease: 'Quad.Out',
          });
        }
        const nx = portal.exitCenter.x;
        const ny = portal.exitCenter.y;
        // 必须使用 body.reset(nx, ny) 同步更新 position/prev/prevFrame/autoFrame/center，
        // 避免 Phaser Arcade Body.postUpdate() 用旧 prevFrame 二次叠加瞬移位移导致飞出边界死亡
        body.reset(nx, ny);
        this.player.clearTrail();

        if (portal.def.flipGravity) {
          this.gravityDir = this.gravityDir === 1 ? -1 : 1;
          this.flipCooldownTimer = 0.12;
          this.player.onFlip(this.gravityDir);
          this.bg.setGravityDir(this.gravityDir);
          gameHudDom.setGravity(this.gravityDir, 0.5, this.hasAirFlip);
        }
        body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
        body.setVelocityX(targetSpeedX);
        body.setVelocityY(portal.def.flipGravity ? this.gravityDir * GAME_CONFIG.FLIP_INITIAL_VY : 0);

        playerBox = {
          left: body.left,
          right: body.right,
          top: body.top,
          bottom: body.bottom,
        };
        break;
      }
    }

    // 2c. 空中翻转充能环（穿过即充能 1 次空中翻转重力并清零冷却）
    for (const ring of this.fluxRings) {
      if (!ring.collected && rectsIntersect(playerBox, ring.hitbox)) {
        ring.collect(this, this.flashCam);
        this.hasAirFlip = true;
        this.flipCooldownTimer = 0;
        this.player.setAirFlipCharge(true);
        soundEngine.playFluxCharge();
      }
    }

    // 3. 脆弱地板（踩上即开始 0.8s 碎裂倒计时，碎裂时爆出晶格碎片）
    for (const ff of this.fragileFloors) {
      if (!ff.broken && isPlayerStandingOnSurface(playerBox, ff.rect, this.gravityDir)) {
        ff.triggerCrack();
      }
      const shattered = ff.step(stepDt);
      if (shattered) {
        soundEngine.playShatter();
        const cx = (ff.rect.left + ff.rect.right) / 2;
        const cy = (ff.rect.top + ff.rect.bottom) / 2;
        const shards = this.add.particles(cx, cy, 'particle-shard', {
          speed: { min: 60, max: 210 },
          angle: { min: 0, max: 360 },
          rotate: { min: 0, max: 360 },
          scale: { start: 0.9, end: 0 },
          alpha: { start: 0.95, end: 0 },
          tint: [0x7dd3fc, 0xffb703, 0xffffff],
          lifespan: 340,
          emitting: false,
        });
        shards.setDepth(24);
        this.flashCam.ignore(shards);
        shards.explode(14);
        this.time.delayedCall(380, () => shards.destroy());
      }
    }

    // 4. 激光墙与巡逻无人机碰撞杀伤检测
    if (!this.isInvincible) {
      for (const laser of this.lasers) {
        if (laser.isActiveAt(this.elapsedTime) && rectsIntersect(playerBox, laser.hitbox)) {
          this.triggerDeath();
          return;
        }
      }
      for (const drone of this.drones) {
        if (rectsIntersect(playerBox, drone.getHitboxAt(this.elapsedTime))) {
          this.triggerDeath();
          return;
        }
      }
    }

    // 掉出上下边界立即死亡
    if (body.center.y < -36 || body.center.y > this.worldHeight + 36) {
      if (this.isInvincible) {
        this.player.collider.setPosition(
          body.center.x,
          Phaser.Math.Clamp(body.center.y, 60, this.worldHeight - 80)
        );
        this.executeGravityFlip(true);
      } else {
        this.triggerDeath();
      }
    }
  }

  private isPlayerGrounded(): boolean {
    const body = this.player.body;
    return this.gravityDir === 1 ? body.blocked.down : body.blocked.up;
  }

  private executeGravityFlip(fromField = false): void {
    this.gravityDir = this.gravityDir === 1 ? -1 : 1;
    this.flipBufferTimer = 0;
    this.coyoteTimer = 0;
    this.flipCooldownTimer = fromField ? 0.12 : GAME_CONFIG.FLIP_COOLDOWN;

    const body = this.player.body;
    body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
    body.setVelocityY(this.gravityDir * GAME_CONFIG.FLIP_INITIAL_VY);

    this.player.onFlip(this.gravityDir);
    this.bg.setGravityDir(this.gravityDir);
    soundEngine.playFlip(this.gravityDir);

    // 翻转重力时的画面轻微倾斜脉冲
    this.cameraTiltVelocity += this.gravityDir === -1 ? -0.18 : 0.18;

    // 脚下电磁翻转火花粒子
    const sparkColor = fromField
      ? PALETTE.NEON_VIOLET
      : this.gravityDir === 1
        ? PALETTE.NEON_CYAN
        : PALETTE.NEON_MAGENTA;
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
    this.flashCam.ignore(emitter);
    emitter.explode(10);
    this.time.delayedCall(260, () => emitter.destroy());

    gameHudDom.setGravity(this.gravityDir, fromField ? 0.5 : 0);
  }

  private triggerDeath(): void {
    if (this.isDead || this.isCleared) return;
    this.isDead = true;

    // 死亡瞬间冻结计时并累加死亡次数
    this.deathCount += 1;
    gameHudDom.setTimer(this.elapsedTime, this.level.targetTime);
    gameHudDom.setRunStats(this.attemptCount, this.deathCount);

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
    this.flashCam.ignore(shards);
    shards.explode(22);
    this.deathShards = shards;

    // 0.42s（< 0.5s）快速重开当前关（期间若点暂停或重开会被立即取消并响应）
    this.deathRespawnTimer = this.time.delayedCall(GAME_CONFIG.DEATH_RESTART_DELAY_MS, () => {
      this.deathRespawnTimer = undefined;
      this.deathShards?.destroy();
      this.deathShards = undefined;
      this.restartLevel({ keepStats: true, waitToStart: false });
    });
  }

  private triggerLevelClear(): void {
    if (this.isCleared || this.isDead) return;
    this.isCleared = true;

    // 冻结最终通关计时，HUD、结算弹窗与三星判定共用同一数值
    const clearTime = this.elapsedTime;
    gameHudDom.setTimer(clearTime, this.level.targetTime);

    const body = this.player.body;
    body.setVelocity(0, 0);
    body.setAllowGravity(false);
    body.setEnable(false);

    // 结算时归正主镜头倾角
    this.cameraTilt = 0;
    this.cameraTiltVelocity = 0;
    this.cameras.main.setRotation(0);

    soundEngine.playClear();

    const result = recordLevelClear(
      this.level.id,
      this.coresCollected,
      clearTime,
      this.level.targetTime,
      this.recordedFlipTimes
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
    this.flashCam.ignore(celebration);
    celebration.explode(28);

    const nextId = getNextLevelId(this.level.id);
    gameHudDom.showClearModal({
      levelId: this.level.id,
      levelName: this.level.name,
      clearTime,
      targetTime: this.level.targetTime,
      coresCollected: this.coresCollected,
      starsEarned: result.starsEarned,
      starDetails: result.starDetails,
      attemptCount: this.attemptCount,
      deathCount: this.deathCount,
      isNewBestTime: result.isNewBestTime,
      hasNextLevel: nextId !== null,
      onReplay: () => {
        soundEngine.playUiClick();
        this.restartLevel({ keepStats: false, waitToStart: true });
      },
      onNext: () => {
        soundEngine.playUiClick();
        if (nextId) {
          this.goToLevel(nextId, true);
        }
      },
      onLevelSelect: () => {
        soundEngine.playUiClick();
        this.leaveToScene('LevelSelectScene');
      },
    });
  }

  /**
   * 立即响应重开操作（包括死亡动画期间、暂停期间与正常运行期间）
   */
  private handleRestartAction(): void {
    this.deathRespawnTimer?.remove(false);
    this.deathRespawnTimer = undefined;
    this.deathShards?.destroy();
    this.deathShards = undefined;
    gameHudDom.hideModal();

    if (this.isCleared) {
      this.restartLevel({ keepStats: false, waitToStart: true });
      return;
    }

    const shouldWait = this.isWaitingToStart && !this.isDead;
    this.restartLevel({ keepStats: true, waitToStart: shouldWait });
  }

  /**
   * 暂停/恢复切换：在死亡动画期间同样立即生效（取消自动重生定时并弹出暂停菜单）
   */
  private togglePause(): void {
    if (this.isCleared) return;

    if (!this.isPaused) {
      this.isPaused = true;
      soundEngine.setBgmDucked(true);
      this.pausedDuringDeath = this.isDead;
      if (this.deathRespawnTimer) {
        this.deathRespawnTimer.remove(false);
        this.deathRespawnTimer = undefined;
      }
      this.physics.world.pause();
      this.tweens.pauseAll();
      gameHudDom.showPauseModal({
        pausedDuringDeath: this.pausedDuringDeath,
        attemptCount: this.attemptCount,
        deathCount: this.deathCount,
        onResume: () => {
          soundEngine.playUiClick();
          this.togglePause();
        },
        onRestart: () => {
          soundEngine.playUiClick();
          this.handleRestartAction();
        },
        onLevelSelect: () => {
          soundEngine.playUiClick();
          this.leaveToScene('LevelSelectScene');
        },
        onMainMenu: () => {
          soundEngine.playUiClick();
          this.leaveToScene('MenuScene');
        },
      });
    } else {
      this.isPaused = false;
      soundEngine.setBgmDucked(false);
      gameHudDom.hideModal();
      this.tweens.resumeAll();
      this.physics.world.resume();

      if (this.pausedDuringDeath) {
        this.pausedDuringDeath = false;
        this.restartLevel({ keepStats: true, waitToStart: false });
      }
    }
  }

  private restartLevel(opts: { keepStats: boolean; waitToStart: boolean }): void {
    this.deathRespawnTimer?.remove(false);
    this.deathRespawnTimer = undefined;
    this.tweens.resumeAll();
    this.physics.world.resume();
    gameHudDom.hideModal();

    const nextAttempts = opts.keepStats ? this.attemptCount + 1 : 1;
    const nextDeaths = opts.keepStats ? this.deathCount : 0;

    this.scene.restart({
      levelId: this.level.id,
      attemptCount: nextAttempts,
      deathCount: nextDeaths,
      waitToStart: opts.waitToStart,
    });
  }

  private goToLevel(levelId: string, waitToStart: boolean): void {
    this.tweens.resumeAll();
    this.physics.world.resume();
    gameHudDom.hideModal();
    this.scene.restart({
      levelId,
      attemptCount: 1,
      deathCount: 0,
      waitToStart,
    });
  }

  private leaveToScene(sceneKey: 'MenuScene' | 'LevelSelectScene'): void {
    this.deathRespawnTimer?.remove(false);
    this.deathRespawnTimer = undefined;
    this.tweens.resumeAll();
    this.physics.world.resume();
    gameHudDom.unmountGameplay();
    this.scale.refresh();
    if (sceneKey === 'LevelSelectScene') {
      this.scene.start(sceneKey, { chapter: this.level.chapter });
    } else {
      this.scene.start(sceneKey);
    }
  }

  public update(_time: number, delta: number): void {
    const animDt = Math.min(delta / 1000, 0.05);
    this.visualPhase += animDt;

    const view = this.cameras.main.worldView;
    this.bg.update(animDt, view.x, view.y);
    this.goal.update(animDt);
    for (const c of this.cores) {
      c.update(animDt);
    }
    for (const laser of this.lasers) {
      laser.render(this.elapsedTime, this.visualPhase);
    }
    for (const gf of this.gravityFields) {
      gf.render(this.visualPhase, animDt);
    }
    for (const mp of this.movingPlatforms) {
      mp.render(this.visualPhase);
    }
    for (const cv of this.conveyors) {
      cv.render(this.visualPhase);
    }
    for (const ff of this.fragileFloors) {
      ff.render(this.visualPhase);
    }
    for (const drone of this.drones) {
      drone.render(this.elapsedTime, this.visualPhase);
    }
    for (const portal of this.portals) {
      portal.render(this.visualPhase, animDt);
    }
    for (const pb of this.phaseBlocks) {
      pb.render(this.elapsedTime, this.visualPhase);
    }
    for (const ring of this.fluxRings) {
      ring.render(this.visualPhase);
    }
    for (const door of this.doors) {
      let isOpenCmd = false;
      let maxRemain = 0;
      for (const sw of this.switches) {
        if (sw.def.targetDoorId === door.def.id && sw.activated) {
          isOpenCmd = true;
          maxRemain = Math.max(maxRemain, sw.getRemainingRatio());
        }
      }
      door.render(isOpenCmd, maxRemain);
    }

    if (this.isPaused || this.isDead || this.isCleared) {
      return;
    }

    const grounded = this.isPlayerGrounded();

    // 静止待机态：只更新机器人呼吸/眨眼/箭头动画，不计时、不移动
    if (this.isWaitingToStart) {
      this.player.sync(animDt, grounded, false);
      gameHudDom.setTimer(0, this.level.targetTime);
      gameHudDom.setGravity(this.gravityDir, 1);
      if (IS_DEV) {
        const body = this.player.body;
        gameHudDom.setDevText(
          `DEV [R]重开 [I]无敌:${this.isInvincible ? 'ON' : 'OFF'} [N]跳关 | ` +
            `t=0.00s x=${Math.round(body.center.x)} y=${Math.round(body.center.y)} vy=0 g=${grounded ? 'Y' : 'N'} (WAIT)`
        );
      }
      return;
    }

    // 相机微倾阻尼弹簧动画
    const tiltTarget = this.gravityDir === 1 ? 0 : -0.008;
    const springForce = (tiltTarget - this.cameraTilt) * 65 - this.cameraTiltVelocity * 11;
    this.cameraTiltVelocity += springForce * animDt;
    this.cameraTilt = Phaser.Math.Clamp(
      this.cameraTilt + this.cameraTiltVelocity * animDt,
      -0.036,
      0.036
    );
    this.cameras.main.setRotation(this.cameraTilt);

    // 刷新 DOM HUD 计时、冷却条与空中充能状态
    gameHudDom.setTimer(this.elapsedTime, this.level.targetTime);
    const readyRatio = 1 - this.flipCooldownTimer / GAME_CONFIG.FLIP_COOLDOWN;
    gameHudDom.setGravity(this.gravityDir, readyRatio, this.hasAirFlip);

    // 渲染个人最佳幽灵残影与高速速度线特效
    this.ghost?.render(animDt);
    const speedIntensity =
      this.currentSpeedX > 330 ? Math.min(1, (this.currentSpeedX - 310) / 140) : 0;
    this.speedLines.update(
      animDt,
      view.x,
      view.y,
      speedIntensity,
      getChapterTheme(this.level.chapter).solidEdge
    );

    // 同步可爱机器人视觉形变与拖尾
    this.player.sync(animDt, grounded, true);

    if (IS_DEV) {
      const body = this.player.body;
      gameHudDom.setDevText(
        `DEV [R]重开 [I]无敌:${this.isInvincible ? 'ON' : 'OFF'} [N]跳关 | ` +
          `t=${this.elapsedTime.toFixed(2)}s x=${Math.round(body.center.x)} y=${Math.round(body.center.y)} ` +
          `vy=${Math.round(body.velocity.y)} g=${grounded ? 'Y' : 'N'}`
      );
    }
  }
}
