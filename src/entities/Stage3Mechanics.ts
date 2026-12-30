import Phaser from 'phaser';
import {
  ConveyorDef,
  DroneDef,
  FragileFloorDef,
  MovingPlatformDef,
} from '../levels/types';
import {
  getConveyorRect,
  getDroneCenter,
  getDroneHitbox,
  getFragileFloorRect,
  getMovingPlatformRect,
  PixelRect,
} from '../sim/mechanicsMath';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';

/**
 * 移动平台实体（水平 / 垂直平滑往返 + 导轨指示虚线）
 */
export class MovingPlatformEntity {
  public readonly def: MovingPlatformDef;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly railGfx: Phaser.GameObjects.Graphics;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public currentRect: PixelRect;
  public lastDeltaY = 0;

  private readonly tileSize: number;

  constructor(scene: Phaser.Scene, def: MovingPlatformDef, tileSize: number) {
    this.def = def;
    this.tileSize = tileSize;
    this.currentRect = getMovingPlatformRect(def, 0, tileSize);

    const w = this.currentRect.right - this.currentRect.left;
    const h = this.currentRect.bottom - this.currentRect.top;
    this.collider = scene.physics.add
      .staticImage(this.currentRect.left + w / 2, this.currentRect.top + h / 2, 'px-blank')
      .setDisplaySize(w, h)
      .setVisible(false);
    this.collider.refreshBody();

    this.railGfx = scene.add.graphics().setDepth(4);
    this.gfx = scene.add.graphics().setDepth(9);
    this.drawGuideRail();
    this.render(0);
  }

  private drawGuideRail(): void {
    const start = getMovingPlatformRect(this.def, 0, this.tileSize);
    const end = getMovingPlatformRect(
      this.def,
      Math.PI / Math.max(0.001, this.def.speed),
      this.tileSize
    );
    const x1 = (start.left + start.right) / 2;
    const y1 = (start.top + start.bottom) / 2;
    const x2 = (end.left + end.right) / 2;
    const y2 = (end.top + end.bottom) / 2;

    const g = this.railGfx;
    g.lineStyle(2, 0xffb703, 0.28);
    g.lineBetween(x1, y1, x2, y2);
    g.fillStyle(0xffb703, 0.45);
    g.fillCircle(x1, y1, 4);
    g.fillCircle(x2, y2, 4);
  }

  public step(elapsedTime: number): void {
    const prevTop = this.currentRect.top;
    this.currentRect = getMovingPlatformRect(this.def, elapsedTime, this.tileSize);
    this.lastDeltaY = this.currentRect.top - prevTop;

    const w = this.currentRect.right - this.currentRect.left;
    const h = this.currentRect.bottom - this.currentRect.top;
    this.collider.setPosition(this.currentRect.left + w / 2, this.currentRect.top + h / 2);
    this.collider.setDisplaySize(w, h);
    this.collider.refreshBody();
  }

  public render(phase: number): void {
    const r = this.currentRect;
    const x = r.left;
    const y = r.top;
    const w = r.right - r.left;
    const h = r.bottom - r.top;

    const g = this.gfx;
    g.clear();

    // 浮空能量外发光
    g.lineStyle(5, 0xffb703, 0.16);
    g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 6);

    // 平台装甲主体
    g.fillStyle(0x281b3d, 1);
    g.fillRoundedRect(x + 1, y + 1, w - 2, h - 2, 6);

    // 顶部/底部双面防滑光条
    const pulse = 0.72 + 0.28 * Math.sin(phase * 5);
    g.fillStyle(0xffb703, 0.85 * pulse);
    g.fillRect(x + 8, y + 3, w - 16, 3);
    g.fillRect(x + 8, y + h - 6, w - 16, 3);

    // 中央推进核心灯
    g.fillStyle(0xc084fc, 0.85);
    g.fillCircle(x + w / 2, y + h / 2, 4.5);
    g.lineStyle(2, 0xffb703, 0.96);
    g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 6);
  }
}

/**
 * 传送带实体（加速带：青绿 >>>；减速校准带：暖琥珀 <）
 * 严格校验不会将玩家推停或反向推出屏幕。
 */
export class ConveyorBeltEntity {
  public readonly def: ConveyorDef;
  public readonly rect: PixelRect;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public readonly isBoost: boolean;

  constructor(scene: Phaser.Scene, def: ConveyorDef, tileSize: number) {
    this.def = def;
    this.rect = getConveyorRect(def, tileSize);
    this.isBoost = def.speedDelta >= 0;

    const w = this.rect.right - this.rect.left;
    const h = this.rect.bottom - this.rect.top;
    this.collider = scene.physics.add
      .staticImage(this.rect.left + w / 2, this.rect.top + h / 2, 'px-blank')
      .setDisplaySize(w, h)
      .setVisible(false);
    this.collider.refreshBody();

    this.gfx = scene.add.graphics().setDepth(8);
    this.render(0);
  }

  public render(phase: number): void {
    const r = this.rect;
    const x = r.left;
    const y = r.top;
    const w = r.right - r.left;
    const h = r.bottom - r.top;

    const accent = this.isBoost ? 0x00f5a0 : 0xff9f1c;
    const fill = this.isBoost ? 0x0d2c2b : 0x331f0f;

    const g = this.gfx;
    g.clear();

    g.fillStyle(fill, 1);
    g.fillRoundedRect(x + 1, y + 1, w - 2, h - 2, 5);
    g.lineStyle(2, accent, 0.92);
    g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 5);

    // 滚动方向箭头（加速向右高速滚动，减速向左缓速警示）
    const spacing = 22;
    const scrollSpeed = this.isBoost ? 95 : -42;
    const offset = (((phase * scrollSpeed) % spacing) + spacing) % spacing;
    const dir = this.isBoost ? 1 : -1;
    const cy = y + h / 2;

    g.lineStyle(2.2, accent, 0.9);
    for (let px = x + 10 + offset; px < x + w - 10; px += spacing) {
      g.beginPath();
      g.moveTo(px - 5 * dir, cy - 6);
      g.lineTo(px + 4 * dir, cy);
      g.lineTo(px - 5 * dir, cy + 6);
      g.strokePath();
    }
  }
}

/**
 * 上下巡逻无人机实体（平滑垂直巡逻 + 虚线轨道提示 + 激光扫描眼）
 */
export class PatrolDroneEntity {
  public readonly def: DroneDef;
  public readonly railGfx: Phaser.GameObjects.Graphics;
  public readonly gfx: Phaser.GameObjects.Graphics;
  private readonly tileSize: number;

  constructor(scene: Phaser.Scene, def: DroneDef, tileSize: number) {
    this.def = def;
    this.tileSize = tileSize;
    this.railGfx = scene.add.graphics().setDepth(4);
    this.gfx = scene.add.graphics().setDepth(15);
    this.drawTrack();
    this.render(0, 0);
  }

  private drawTrack(): void {
    const start = getDroneCenter(this.def, 0, this.tileSize);
    const end = getDroneCenter(
      this.def,
      Math.PI / Math.max(0.001, this.def.speed),
      this.tileSize
    );
    const g = this.railGfx;
    g.lineStyle(1.5, PALETTE.NEON_MAGENTA, 0.28);
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    for (let y = minY; y < maxY; y += 14) {
      g.lineBetween(start.x, y, start.x, Math.min(maxY, y + 7));
    }
    g.fillStyle(PALETTE.NEON_MAGENTA, 0.45);
    g.fillCircle(start.x, start.y, 3.5);
    g.fillCircle(end.x, end.y, 3.5);
  }

  public getHitboxAt(elapsedTime: number): PixelRect {
    return getDroneHitbox(this.def, elapsedTime, this.tileSize);
  }

  public render(elapsedTime: number, phase: number): void {
    const { x, y } = getDroneCenter(this.def, elapsedTime, this.tileSize);
    const g = this.gfx;
    g.clear();

    // 外圈红粉警戒光环
    const pulse = 0.75 + 0.25 * Math.sin(phase * 9);
    g.fillStyle(PALETTE.NEON_MAGENTA, 0.2 * pulse);
    g.fillCircle(x, y, 22);

    // 两侧旋翼光条
    const wingW = 7 + 3 * Math.sin(phase * 28);
    g.lineStyle(2.5, 0xff94c2, 0.9);
    g.lineBetween(x - 12 - wingW, y - 10, x - 12 + wingW, y - 10);
    g.lineBetween(x + 12 - wingW, y - 10, x + 12 + wingW, y - 10);

    // 菱形机械机身
    g.fillStyle(0x2d0c24, 1);
    g.fillPoints(
      [
        new Phaser.Geom.Point(x, y - 15),
        new Phaser.Geom.Point(x + 16, y),
        new Phaser.Geom.Point(x, y + 15),
        new Phaser.Geom.Point(x - 16, y),
      ],
      true
    );
    g.lineStyle(2.2, PALETTE.NEON_MAGENTA, 1);
    g.strokePoints(
      [
        new Phaser.Geom.Point(x, y - 15),
        new Phaser.Geom.Point(x + 16, y),
        new Phaser.Geom.Point(x, y + 15),
        new Phaser.Geom.Point(x - 16, y),
      ],
      true
    );

    // 中央警告扫描眼
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(x, y, 4.5);
    g.fillStyle(PALETTE.NEON_MAGENTA, 1);
    g.fillCircle(x, y, 2.4);
  }
}

/**
 * 脆弱地板实体（站立 0.8s 后碎裂，重开时自动恢复）
 */
export class FragileFloorEntity {
  public readonly def: FragileFloorDef;
  public readonly rect: PixelRect;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public readonly breakDelay: number;
  public cracking = false;
  public crackTimer = 0;
  public broken = false;

  constructor(scene: Phaser.Scene, def: FragileFloorDef, tileSize: number) {
    this.def = def;
    this.rect = getFragileFloorRect(def, tileSize);
    this.breakDelay = def.breakDelay ?? GAME_CONFIG.FRAGILE_BREAK_DELAY;

    const w = this.rect.right - this.rect.left;
    const h = this.rect.bottom - this.rect.top;
    this.collider = scene.physics.add
      .staticImage(this.rect.left + w / 2, this.rect.top + h / 2, 'px-blank')
      .setDisplaySize(w, h)
      .setVisible(false);
    this.collider.refreshBody();

    this.gfx = scene.add.graphics().setDepth(8);
    this.render(0);
  }

  public triggerCrack(): void {
    if (!this.broken && !this.cracking) {
      this.cracking = true;
    }
  }

  /** 推进碎裂计时；当本帧碎裂时返回 true */
  public step(dt: number): boolean {
    if (this.broken || !this.cracking) return false;
    this.crackTimer += dt;
    if (this.crackTimer >= this.breakDelay) {
      this.broken = true;
      this.collider.disableBody(true, true);
      this.gfx.clear();
      return true;
    }
    return false;
  }

  public render(phase: number): void {
    if (this.broken) return;

    const r = this.rect;
    const ratio = this.cracking ? Math.min(1, this.crackTimer / this.breakDelay) : 0;
    const shakeX = this.cracking ? Math.sin(phase * 65) * (1.2 + ratio * 2.4) : 0;
    const shakeY = this.cracking ? Math.cos(phase * 58) * (0.8 + ratio * 1.4) : 0;

    const x = r.left + shakeX;
    const y = r.top + shakeY;
    const w = r.right - r.left;
    const h = r.bottom - r.top;

    const edgeColor = ratio > 0.5 ? PALETTE.NEON_MAGENTA : ratio > 0 ? 0xffb703 : 0x7dd3fc;
    const fillColor = ratio > 0.5 ? 0x3b132a : 0x162942;

    const g = this.gfx;
    g.clear();

    // 半透明晶格玻璃块
    g.fillStyle(fillColor, 0.88);
    g.fillRoundedRect(x + 1, y + 1, w - 2, h - 2, 4);

    // 内部晶格斜纹
    g.lineStyle(1, edgeColor, 0.35 + ratio * 0.45);
    for (let cx = x + 14; cx < x + w - 6; cx += 20) {
      g.lineBetween(cx, y + 3, cx - 8, y + h - 3);
    }

    // 碎裂进度裂纹与警告条
    if (this.cracking) {
      g.lineStyle(2, 0xffffff, 0.65 + ratio * 0.35);
      const midX = x + w / 2;
      g.beginPath();
      g.moveTo(midX - 18 * ratio, y + 2);
      g.lineTo(midX - 4, y + h * 0.5);
      g.lineTo(midX + 16 * ratio, y + h - 2);
      g.strokePath();

      // 底部倒计时耗尽条
      g.fillStyle(edgeColor, 0.95);
      g.fillRect(x + 4, y + h - 6, (w - 8) * (1 - ratio), 3);
    }

    g.lineStyle(2, edgeColor, 0.92);
    g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 4);
  }
}
