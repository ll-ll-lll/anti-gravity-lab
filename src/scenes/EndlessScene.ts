import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import {
  createEndlessStarterChunk,
  EndlessChunkSpec,
  generateNextEndlessChunk,
} from '../endless/chunkGenerator';
import {
  drawSolidBlocks,
  drawSpikesVisual,
  EnergyCoreVisual,
  LabBackground,
} from '../entities/LabVisuals';
import { PlayerRobot } from '../entities/PlayerRobot';
import { SpeedLinesOverlay } from '../entities/SpeedLinesOverlay';
import { GravityFieldEntity, LaserWallEntity } from '../entities/Stage2Mechanics';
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
import { GravityDir } from '../levels/types';
import { isPlayerStandingOnSurface, rectsIntersect } from '../sim/mechanicsMath';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { gameHudDom } from '../ui/GameHudDom';
import { getChapterTheme } from '../utils/chapterThemes';
import { RENDER_SCALE } from '../utils/display';
import { toggleFullscreen } from '../utils/fullscreen';
import { getEndlessRecord, recordEndlessRun } from '../utils/storage';

interface ActiveEndlessChunk {
  endX: number;
  solidBodies: Phaser.Physics.Arcade.Image[];
  spikeBodies: Phaser.Physics.Arcade.Image[];
  graphics: Phaser.GameObjects.Graphics[];
  cores: EnergyCoreVisual[];
  lasers: LaserWallEntity[];
  gravityFields: GravityFieldEntity[];
  movingPlatforms: MovingPlatformEntity[];
  conveyors: ConveyorBeltEntity[];
  drones: PatrolDroneEntity[];
  fragileFloors: FragileFloorEntity[];
  portals: WarpPortalEntity[];
  phaseBlocks: PhaseBlockEntity[];
  fluxRings: FluxRingEntity[];
  colliders: Phaser.Physics.Arcade.Collider[];
}

const MILESTONES = [
  { dist: 100, label: '🔥 100m 达成 · 速度持续攀升！' },
  { dist: 180, label: '⚙️ 180m · 解锁工业传导高阶走廊！' },
  { dist: 320, label: '⚡ 320m · 高速冲刺区间开启！' },
  { dist: 450, label: '☢️ 450m · 极限反应堆段全面解锁！' },
  { dist: 700, label: '🚀 700m · 反应堆超频极限！' },
  { dist: 1000, label: '🏆 1000m · 传说级实验员！' },
] as const;

export interface EndlessSceneData {
  waitToStart?: boolean;
}

/**
 * 无尽极限模式场景（Endless Reactor Run）：
 * - 流式生成模块化走廊并自动回收身后区块，长期运行内存恒定
 * - 速度随冲刺距离平滑提升（1.00× -> 1.50×），渐进解锁全部 3 大章节机关
 */
export class EndlessScene extends Phaser.Scene {
  private readonly ts = GAME_CONFIG.TILE_SIZE;
  private readonly worldHeight = 18 * GAME_CONFIG.TILE_SIZE;
  private readonly startX = 2.5 * GAME_CONFIG.TILE_SIZE;

  private bg!: LabBackground;
  private player!: PlayerRobot;
  private speedLines!: SpeedLinesOverlay;
  private flashCam!: Phaser.Cameras.Scene2D.Camera;
  private deathFlash?: Phaser.GameObjects.Rectangle;
  private warpFlash?: Phaser.GameObjects.Rectangle;

  private chunks: ActiveEndlessChunk[] = [];
  private nextStartCol = 0;
  private chunkCounter = 0;
  private lastTemplateName = '';

  private gravityDir: GravityDir = 1;
  private flipCooldownTimer = 0;
  private flipBufferTimer = 0;
  private coyoteTimer = 0;
  private startGraceTimer = 0;
  private hasAirFlip = false;
  private wasGrounded = false;
  private elapsedTime = 0;
  private visualPhase = 0;
  private distanceMeters = 0;
  private bestDistanceAtStart = 0;
  private coresCollected = 0;
  private flipCount = 0;
  private currentSpeedX: number = GAME_CONFIG.BASE_SPEED_X;
  private maxSpeedMult = 1;
  private nextMilestoneIdx = 0;

  private isWaitingToStart = true;
  private isDead = false;
  private isPaused = false;
  private cameraTilt = 0;
  private cameraTiltVelocity = 0;

  constructor() {
    super('EndlessScene');
  }

  public init(data?: EndlessSceneData): void {
    this.chunks = [];
    this.nextStartCol = 0;
    this.chunkCounter = 0;
    this.lastTemplateName = '';
    this.gravityDir = 1;
    this.flipCooldownTimer = 0;
    this.flipBufferTimer = 0;
    this.coyoteTimer = 0;
    this.startGraceTimer = 0;
    this.hasAirFlip = false;
    this.wasGrounded = false;
    this.elapsedTime = 0;
    this.visualPhase = 0;
    this.distanceMeters = 0;
    this.bestDistanceAtStart = getEndlessRecord().bestDistance;
    this.coresCollected = 0;
    this.flipCount = 0;
    this.currentSpeedX = GAME_CONFIG.BASE_SPEED_X;
    this.maxSpeedMult = 1;
    this.nextMilestoneIdx = 0;
    this.isWaitingToStart = data?.waitToStart ?? true;
    this.isDead = false;
    this.isPaused = false;
    this.cameraTilt = 0;
    this.cameraTiltVelocity = 0;
  }

  public create(): void {
    soundEngine.setBgmDucked(false);
    soundEngine.playBgm('endless');

    gameHudDom.mountEndless(soundEngine.isMuted(), soundEngine.isBgmMuted(), {
      onToggleMute: () => soundEngine.toggleMute(),
      onToggleBgm: () => soundEngine.toggleBgm(),
      onRestart: () => {
        soundEngine.unlock();
        soundEngine.playUiClick();
        this.restartRun(false);
      },
      onTogglePause: () => {
        soundEngine.unlock();
        soundEngine.playUiClick();
        this.togglePause();
      },
      onStageTap: () => this.handlePrimaryAction(),
    });
    gameHudDom.setEndlessStats(0, this.bestDistanceAtStart, 0, 1);
    gameHudDom.setGravity(this.gravityDir, 1, false);
    gameHudDom.setStartBannerContent(
      '全机关无缝流式生成 · 冲刺越远速度越快，解锁传送门与空中充能环！',
      [
        { text: `🏆 当前最佳：${this.bestDistanceAtStart}m`, tone: 'warm' },
        { text: '⚡ 速度最高 1.50×', tone: 'hot' },
        { text: '🌀 传送门 / ⇅ 充能环 / ▦ 相位块全收录', tone: 'cool' },
      ],
      '∞ 无尽极限模式 · 按 空格 / 点击 开跑'
    );
    gameHudDom.setWaitingToStart(this.isWaitingToStart);
    this.scale.refresh();

    // 无限右边界（仅保留左墙碰撞，上下自由掉出死亡）
    this.physics.world.setBounds(0, -160, 1e9, this.worldHeight + 320, true, false, false, false);

    const theme = getChapterTheme(3);
    this.bg = new LabBackground(this, GAME_CONFIG.WIDTH, this.worldHeight, theme);
    this.bg.setGravityDir(this.gravityDir);

    // 创建玩家机器人
    this.player = new PlayerRobot(this, this.startX, 16.5 * this.ts, this.gravityDir);
    this.player.body.setAllowGravity(true);
    this.player.body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
    this.player.body.setVelocityX(this.isWaitingToStart ? 0 : GAME_CONFIG.BASE_SPEED_X);

    this.speedLines = new SpeedLinesOverlay(this);

    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.setBounds(0, 0, 1e9, this.worldHeight);
    cam.startFollow(this.player.collider, true, 0.14, 0.08, -220, 0);

    // 独立闪屏层镜头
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

    // 预生成起始走廊与前 3 个随机区块
    this.spawnChunk(createEndlessStarterChunk());
    this.ensureChunksAhead();

    this.physics.world.on('worldstep', this.handleWorldStep, this);
    this.bindKeyboard();

    window.__AGL_DEBUG__ = () => ({
      levelId: 'ENDLESS',
      elapsedTime: this.elapsedTime,
      targetTime: 0,
      x: Math.round(this.player.body.center.x),
      y: Math.round(this.player.body.center.y),
      vy: Math.round(this.player.body.velocity.y),
      gravityDir: this.gravityDir,
      grounded: this.isPlayerGrounded(),
      coresCollected: this.coresCollected,
      attemptCount: 1,
      deathCount: this.isDead ? 1 : 0,
      isWaitingToStart: this.isWaitingToStart,
      isPaused: this.isPaused,
      isDead: this.isDead,
      isCleared: false,
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.physics?.world?.off('worldstep', this.handleWorldStep, this);
      this.tweens?.resumeAll();
    });
  }

  private bindKeyboard(): void {
    this.input.keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (this.isDead) {
        soundEngine.playUiClick();
        this.restartRun(false);
        return;
      }
      this.handlePrimaryAction();
    });

    this.input.keyboard?.on('keydown-UP', (event: KeyboardEvent) => {
      if (event.repeat) return;
      this.handlePrimaryAction();
    });

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.isDead) {
        soundEngine.playUiClick();
        this.restartRun(false);
        return;
      }
      if (this.isWaitingToStart) {
        this.handlePrimaryAction();
      }
    });

    this.input.keyboard?.on('keydown-R', () => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      this.restartRun(false);
    });

    this.input.keyboard?.on('keydown-F', () => {
      soundEngine.unlock();
      void toggleFullscreen();
    });

    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.isDead) {
        soundEngine.playUiClick();
        this.leaveToScene('MenuScene');
        return;
      }
      this.togglePause();
    });
  }

  private handlePrimaryAction(): void {
    soundEngine.unlock();
    if (this.isDead || this.isPaused) return;
    if (this.isWaitingToStart) {
      this.isWaitingToStart = false;
      this.flipBufferTimer = 0;
      this.flipCooldownTimer = 0;
      this.startGraceTimer = 0.22;
      gameHudDom.setWaitingToStart(false);
      this.player.body.setVelocityX(GAME_CONFIG.BASE_SPEED_X);
      soundEngine.playUiClick();
      return;
    }
    if (this.startGraceTimer > 0) return;
    this.flipBufferTimer = GAME_CONFIG.FLIP_BUFFER;
  }

  private ensureChunksAhead(): void {
    const px = this.player.body.center.x;
    while (this.nextStartCol * this.ts < px + 2400) {
      const { spec, templateName } = generateNextEndlessChunk(
        this.nextStartCol,
        ++this.chunkCounter,
        this.distanceMeters,
        this.lastTemplateName
      );
      this.lastTemplateName = templateName;
      this.spawnChunk(spec);
    }

    // 回收身后已离开镜头 1200px 的旧区块，保持内存恒定
    while (this.chunks.length > 0 && this.chunks[0].endX < px - 1200) {
      const old = this.chunks.shift()!;
      this.destroyChunk(old);
    }
  }

  private spawnChunk(spec: EndlessChunkSpec): void {
    const ts = this.ts;
    const theme = getChapterTheme(spec.tier);
    const active: ActiveEndlessChunk = {
      endX: (spec.startCol + spec.widthCols) * ts,
      solidBodies: [],
      spikeBodies: [],
      graphics: [],
      cores: [],
      lasers: [],
      gravityFields: [],
      movingPlatforms: [],
      conveyors: [],
      drones: [],
      fragileFloors: [],
      portals: [],
      phaseBlocks: [],
      fluxRings: [],
      colliders: [],
    };

    const prevCount = this.children.list.length;

    // 静态地形块
    for (const s of spec.solids) {
      const w = s.w * ts;
      const h = s.h * ts;
      const block = this.physics.add
        .staticImage(s.col * ts + w / 2, s.row * ts + h / 2, 'px-blank')
        .setDisplaySize(w, h)
        .setVisible(false);
      block.refreshBody();
      active.solidBodies.push(block);
      active.colliders.push(this.physics.add.collider(this.player.collider, block));
    }
    active.graphics.push(drawSolidBlocks(this, spec.solids, ts, theme));

    // 尖刺
    for (const sp of spec.spikes) {
      const count = sp.count ?? 1;
      for (let i = 0; i < count; i++) {
        const cx = (sp.col + i + 0.5) * ts;
        const cy =
          sp.dir === 'up'
            ? (sp.row + 1) * ts - GAME_CONFIG.SPIKE_HITBOX_H / 2
            : sp.row * ts + GAME_CONFIG.SPIKE_HITBOX_H / 2;
        const hit = this.physics.add
          .staticImage(cx, cy, 'px-blank')
          .setDisplaySize(GAME_CONFIG.SPIKE_HITBOX_W, GAME_CONFIG.SPIKE_HITBOX_H)
          .setVisible(false);
        hit.refreshBody();
        active.spikeBodies.push(hit);
        active.colliders.push(
          this.physics.add.overlap(this.player.collider, hit, () => {
            if (!this.isWaitingToStart) this.triggerDeath();
          })
        );
      }
    }
    if (spec.spikes.length > 0) {
      active.graphics.push(drawSpikesVisual(this, spec.spikes, ts));
    }

    // 核心
    spec.cores.forEach((c, idx) => {
      const core = new EnergyCoreVisual(this, c.id, c.col * ts, c.row * ts, idx);
      active.cores.push(core);
      active.colliders.push(
        this.physics.add.overlap(this.player.collider, core.collider, () => {
          if (!core.collected && !this.isDead && !this.isWaitingToStart) {
            const em = core.collect(this);
            if (em) this.flashCam.ignore(em);
            this.coresCollected += 1;
            soundEngine.playCore(this.coresCollected);
          }
        })
      );
    });

    // 激光 / 反重力场 / 移动平台 / 传送带 / 脆晶 / 无人机 / 传送门 / 相位块 / 充能环
    for (const l of spec.lasers) {
      active.lasers.push(new LaserWallEntity(this, l, ts));
    }
    for (const gf of spec.gravityFields) {
      active.gravityFields.push(new GravityFieldEntity(this, gf, ts));
    }
    for (const mpDef of spec.movingPlatforms) {
      const mp = new MovingPlatformEntity(this, mpDef, ts);
      active.movingPlatforms.push(mp);
      active.colliders.push(this.physics.add.collider(this.player.collider, mp.collider));
    }
    for (const cvDef of spec.conveyors) {
      const cv = new ConveyorBeltEntity(this, cvDef, ts);
      active.conveyors.push(cv);
      active.colliders.push(this.physics.add.collider(this.player.collider, cv.collider));
    }
    for (const ffDef of spec.fragileFloors) {
      const ff = new FragileFloorEntity(this, ffDef, ts);
      active.fragileFloors.push(ff);
      active.colliders.push(this.physics.add.collider(this.player.collider, ff.collider));
    }
    for (const drDef of spec.drones) {
      active.drones.push(new PatrolDroneEntity(this, drDef, ts));
    }
    spec.portals.forEach((ptDef, idx) => {
      active.portals.push(new WarpPortalEntity(this, ptDef, ts, idx));
    });
    for (const pbDef of spec.phaseBlocks) {
      const pb = new PhaseBlockEntity(this, pbDef, ts);
      active.phaseBlocks.push(pb);
      active.colliders.push(this.physics.add.collider(this.player.collider, pb.collider));
    }
    spec.fluxRings.forEach((frDef, idx) => {
      active.fluxRings.push(new FluxRingEntity(this, frDef, ts, idx));
    });

    // 确保新生成的区块对象被闪屏层镜头忽略
    if (this.flashCam) {
      const added = this.children.list.slice(prevCount);
      if (added.length > 0) this.flashCam.ignore(added);
    }

    this.nextStartCol = spec.startCol + spec.widthCols;
    this.chunks.push(active);
  }

  private destroyChunk(chunk: ActiveEndlessChunk): void {
    for (const c of chunk.colliders) c.destroy();
    for (const b of chunk.solidBodies) b.destroy();
    for (const s of chunk.spikeBodies) s.destroy();
    for (const g of chunk.graphics) g.destroy();
    for (const core of chunk.cores) {
      core.collider.destroy();
      core.container.destroy(true);
    }
    for (const l of chunk.lasers) l.gfx.destroy();
    for (const gf of chunk.gravityFields) gf.gfx.destroy();
    for (const mp of chunk.movingPlatforms) {
      mp.collider.destroy();
      mp.railGfx.destroy();
      mp.gfx.destroy();
    }
    for (const cv of chunk.conveyors) {
      cv.collider.destroy();
      cv.gfx.destroy();
    }
    for (const ff of chunk.fragileFloors) {
      ff.collider.destroy();
      ff.gfx.destroy();
    }
    for (const dr of chunk.drones) {
      dr.railGfx.destroy();
      dr.gfx.destroy();
    }
    for (const pt of chunk.portals) {
      pt.destroy();
    }
    for (const pb of chunk.phaseBlocks) {
      pb.collider.destroy();
      pb.gfx.destroy();
    }
    for (const fr of chunk.fluxRings) fr.gfx.destroy();
  }

  private handleWorldStep(stepDt: number): void {
    if (this.isPaused || this.isDead) return;

    const body = this.player.body;
    if (this.isWaitingToStart) {
      body.setVelocityX(0);
      return;
    }

    this.elapsedTime += stepDt;
    this.distanceMeters = Math.max(
      this.distanceMeters,
      Math.floor((body.center.x - this.startX) / this.ts)
    );

    // 检查里程碑播报
    if (
      this.nextMilestoneIdx < MILESTONES.length &&
      this.distanceMeters >= MILESTONES[this.nextMilestoneIdx].dist
    ) {
      gameHudDom.showMilestoneToast(MILESTONES[this.nextMilestoneIdx].label, 2400);
      soundEngine.playSwitch();
      this.nextMilestoneIdx++;
    }

    // 流式生成前方走廊 & 回收旧走廊
    this.ensureChunksAhead();

    let playerBox = {
      left: body.left,
      right: body.right,
      top: body.top,
      bottom: body.bottom,
    };

    // 渐进基础速度（290 -> 435 px/s，1.00× -> 1.50×）
    const baseRunSpeed = Math.min(435, GAME_CONFIG.BASE_SPEED_X + this.distanceMeters * 0.16);
    let targetSpeedX = baseRunSpeed;

    for (const chunk of this.chunks) {
      for (const mp of chunk.movingPlatforms) {
        const riding = isPlayerStandingOnSurface(playerBox, mp.currentRect, this.gravityDir);
        mp.step(this.elapsedTime);
        if (riding && mp.lastDeltaY !== 0) {
          this.player.collider.y += mp.lastDeltaY;
          body.y += mp.lastDeltaY;
          body.prev.y += mp.lastDeltaY;
          body.prevFrame.y += mp.lastDeltaY;
          body.updateCenter();
          playerBox = { left: body.left, right: body.right, top: body.top, bottom: body.bottom };
        }
      }
      for (const cv of chunk.conveyors) {
        if (isPlayerStandingOnSurface(playerBox, cv.rect, this.gravityDir)) {
          targetSpeedX = Phaser.Math.Clamp(baseRunSpeed + cv.def.speedDelta, 180, 470);
          break;
        }
      }
    }

    this.currentSpeedX = targetSpeedX;
    this.maxSpeedMult = Math.max(this.maxSpeedMult, baseRunSpeed / GAME_CONFIG.BASE_SPEED_X);
    body.setVelocityX(targetSpeedX);

    if (this.startGraceTimer > 0) this.startGraceTimer = Math.max(0, this.startGraceTimer - stepDt);
    if (this.flipCooldownTimer > 0) this.flipCooldownTimer = Math.max(0, this.flipCooldownTimer - stepDt);
    if (this.flipBufferTimer > 0) this.flipBufferTimer = Math.max(0, this.flipBufferTimer - stepDt);

    const grounded = this.isPlayerGrounded();
    if (grounded) {
      this.coyoteTimer = GAME_CONFIG.COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - stepDt);
    }
    if (grounded && !this.wasGrounded) {
      this.player.onLand();
    }
    this.wasGrounded = grounded;

    const canGroundFlip = grounded || this.coyoteTimer > 0;
    const canFlipNow = canGroundFlip || this.hasAirFlip;
    if (this.flipBufferTimer > 0 && this.flipCooldownTimer <= 0 && canFlipNow) {
      if (!canGroundFlip && this.hasAirFlip) {
        this.hasAirFlip = false;
        this.player.setAirFlipCharge(false);
      }
      this.coyoteTimer = 0;
      this.flipCount += 1;
      this.executeGravityFlip(false);
    }

    // 步进所有活动区块内的动态机关
    for (const chunk of this.chunks) {
      for (const pb of chunk.phaseBlocks) {
        pb.step(this.elapsedTime);
      }
      for (const gf of chunk.gravityFields) {
        const inside = rectsIntersect(playerBox, gf.hitbox);
        if (inside && !gf.playerInside) {
          gf.playerInside = true;
          gf.onTriggerFlash();
          this.executeGravityFlip(true);
        } else if (!inside && gf.playerInside) {
          gf.playerInside = false;
        }
      }
      for (const portal of chunk.portals) {
        if (portal.triggered) continue;
        if (rectsIntersect(playerBox, portal.entryHitbox)) {
          portal.onWarp(this, this.flashCam);
          soundEngine.playPortal();
          if (this.warpFlash) {
            this.warpFlash.setFillStyle(portal.accentColor, 1);
            this.warpFlash.setAlpha(0.18);
            this.tweens.add({ targets: this.warpFlash, alpha: 0, duration: 180, ease: 'Quad.Out' });
          }
          body.reset(portal.exitCenter.x, portal.exitCenter.y);
          this.player.clearTrail();
          if (portal.def.flipGravity) {
            this.gravityDir = this.gravityDir === 1 ? -1 : 1;
            this.flipCooldownTimer = 0.12;
            this.player.onFlip(this.gravityDir);
            this.bg.setGravityDir(this.gravityDir);
          }
          body.setGravityY(this.gravityDir * GAME_CONFIG.GRAVITY_Y);
          body.setVelocityX(targetSpeedX);
          body.setVelocityY(
            portal.def.flipGravity ? this.gravityDir * GAME_CONFIG.FLIP_INITIAL_VY : 0
          );
          playerBox = { left: body.left, right: body.right, top: body.top, bottom: body.bottom };
          break;
        }
      }
      for (const ring of chunk.fluxRings) {
        if (!ring.collected && rectsIntersect(playerBox, ring.hitbox)) {
          ring.collect(this, this.flashCam);
          this.hasAirFlip = true;
          this.flipCooldownTimer = 0;
          this.player.setAirFlipCharge(true);
          soundEngine.playFluxCharge();
        }
      }
      for (const ff of chunk.fragileFloors) {
        if (!ff.broken && isPlayerStandingOnSurface(playerBox, ff.rect, this.gravityDir)) {
          ff.triggerCrack();
        }
        if (ff.step(stepDt)) {
          soundEngine.playShatter();
        }
      }
      for (const laser of chunk.lasers) {
        if (laser.isActiveAt(this.elapsedTime) && rectsIntersect(playerBox, laser.hitbox)) {
          this.triggerDeath();
          return;
        }
      }
      for (const drone of chunk.drones) {
        if (rectsIntersect(playerBox, drone.getHitboxAt(this.elapsedTime))) {
          this.triggerDeath();
          return;
        }
      }
    }

    if (body.center.y < -36 || body.center.y > this.worldHeight + 36) {
      this.triggerDeath();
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
    this.cameraTiltVelocity += this.gravityDir === -1 ? -0.18 : 0.18;

    const sparkColor = fromField
      ? PALETTE.NEON_VIOLET
      : this.gravityDir === 1
        ? PALETTE.NEON_CYAN
        : PALETTE.NEON_MAGENTA;
    const em = this.add.particles(body.center.x, body.center.y, 'particle-glow', {
      speed: { min: 60, max: 180 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [sparkColor, 0xffffff],
      lifespan: 200,
      emitting: false,
    });
    em.setDepth(19);
    this.flashCam.ignore(em);
    em.explode(10);
    this.time.delayedCall(260, () => em.destroy());
  }

  private triggerDeath(): void {
    if (this.isDead) return;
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
      this.tweens.add({ targets: this.deathFlash, alpha: 0, duration: 240, ease: 'Quad.Out' });
    }

    const shards = this.add.particles(px, py, 'particle-shard', {
      speed: { min: 110, max: 360 },
      angle: { min: 0, max: 360 },
      rotate: { min: 0, max: 360 },
      scale: { start: 1.1, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [PALETTE.NEON_MAGENTA, PALETTE.NEON_AMBER, 0xffffff],
      lifespan: 380,
      emitting: false,
    });
    shards.setDepth(30);
    this.flashCam.ignore(shards);
    shards.explode(22);

    const { isNewBestDistance, record } = recordEndlessRun(
      this.distanceMeters,
      this.coresCollected
    );

    this.time.delayedCall(340, () => {
      if (!this.isDead) return;
      gameHudDom.showEndlessOverModal({
        distanceMeters: this.distanceMeters,
        bestDistance: record.bestDistance,
        isNewBest: isNewBestDistance,
        coresCollected: this.coresCollected,
        maxSpeedMult: this.maxSpeedMult,
        flipCount: this.flipCount,
        onReplay: () => {
          soundEngine.playUiClick();
          this.restartRun(false);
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
    });
  }

  private togglePause(): void {
    if (this.isDead) return;
    if (!this.isPaused) {
      this.isPaused = true;
      soundEngine.setBgmDucked(true);
      this.physics.world.pause();
      this.tweens.pauseAll();
      gameHudDom.showPauseModal({
        pausedDuringDeath: false,
        attemptCount: 1,
        deathCount: 0,
        isEndless: true,
        endlessDistance: this.distanceMeters,
        onResume: () => {
          soundEngine.playUiClick();
          this.togglePause();
        },
        onRestart: () => {
          soundEngine.playUiClick();
          this.restartRun(false);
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
    }
  }

  private restartRun(waitToStart: boolean): void {
    this.tweens.resumeAll();
    this.physics.world.resume();
    gameHudDom.hideModal();
    this.scene.restart({ waitToStart });
  }

  private leaveToScene(sceneKey: 'MenuScene' | 'LevelSelectScene'): void {
    this.tweens.resumeAll();
    this.physics.world.resume();
    soundEngine.setBgmDucked(false);
    gameHudDom.unmountGameplay();
    this.scale.refresh();
    this.scene.start(sceneKey);
  }

  public update(_time: number, delta: number): void {
    const animDt = Math.min(delta / 1000, 0.05);
    this.visualPhase += animDt;

    const view = this.cameras.main.worldView;
    this.bg.update(animDt, view.x, view.y);

    for (const chunk of this.chunks) {
      for (const c of chunk.cores) c.update(animDt);
      for (const l of chunk.lasers) l.render(this.elapsedTime, this.visualPhase);
      for (const gf of chunk.gravityFields) gf.render(this.visualPhase, animDt);
      for (const mp of chunk.movingPlatforms) mp.render(this.visualPhase);
      for (const cv of chunk.conveyors) cv.render(this.visualPhase);
      for (const ff of chunk.fragileFloors) ff.render(this.visualPhase);
      for (const dr of chunk.drones) dr.render(this.elapsedTime, this.visualPhase);
      for (const pt of chunk.portals) pt.render(this.visualPhase, animDt);
      for (const pb of chunk.phaseBlocks) pb.render(this.elapsedTime, this.visualPhase);
      for (const fr of chunk.fluxRings) fr.render(this.visualPhase);
    }

    if (this.isPaused || this.isDead) return;

    const grounded = this.isPlayerGrounded();
    if (this.isWaitingToStart) {
      this.player.sync(animDt, grounded, false);
      return;
    }

    const tiltTarget = this.gravityDir === 1 ? 0 : -0.008;
    const springForce = (tiltTarget - this.cameraTilt) * 65 - this.cameraTiltVelocity * 11;
    this.cameraTiltVelocity += springForce * animDt;
    this.cameraTilt = Phaser.Math.Clamp(
      this.cameraTilt + this.cameraTiltVelocity * animDt,
      -0.036,
      0.036
    );
    this.cameras.main.setRotation(this.cameraTilt);

    const speedMult = this.currentSpeedX / GAME_CONFIG.BASE_SPEED_X;
    gameHudDom.setEndlessStats(
      this.distanceMeters,
      this.bestDistanceAtStart,
      this.coresCollected,
      speedMult
    );
    const readyRatio = 1 - this.flipCooldownTimer / GAME_CONFIG.FLIP_COOLDOWN;
    gameHudDom.setGravity(this.gravityDir, readyRatio, this.hasAirFlip);

    const speedIntensity =
      this.currentSpeedX > 325 ? Math.min(1, (this.currentSpeedX - 310) / 140) : 0;
    this.speedLines.update(animDt, view.x, view.y, speedIntensity, 0xff4d6d);

    this.player.sync(animDt, grounded, true);
  }
}
