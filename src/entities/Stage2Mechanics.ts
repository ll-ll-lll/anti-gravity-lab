import Phaser from 'phaser';
import { DoorDef, GravityFieldDef, LaserDef, SwitchDef } from '../levels/types';
import {
  getDoorProgressRate,
  getDoorRect,
  getGravityFieldRect,
  getLaserHitbox,
  getLaserWarningRatio,
  getSwitchHitbox,
  isLaserActive,
  PixelRect,
} from '../sim/mechanicsMath';
import { PALETTE } from '../sim/physicsConfig';

const PAIR_COLORS = [0x22ff99, 0xffc857, 0x38bdf8, 0xc084fc] as const;

/**
 * 激光墙实体（固定 / 周期性闪烁 + 开启前 0.35s 脉冲预警）
 */
export class LaserWallEntity {
  public readonly def: LaserDef;
  public readonly hitbox: PixelRect;
  public readonly gfx: Phaser.GameObjects.Graphics;
  private readonly tileSize: number;

  constructor(scene: Phaser.Scene, def: LaserDef, tileSize: number) {
    this.def = def;
    this.tileSize = tileSize;
    this.hitbox = getLaserHitbox(def, tileSize);
    this.gfx = scene.add.graphics().setDepth(11);
    this.render(0, 0);
  }

  public isActiveAt(elapsedTime: number): boolean {
    return isLaserActive(this.def, elapsedTime);
  }

  public render(elapsedTime: number, pulsePhase: number): void {
    const g = this.gfx;
    g.clear();

    const ts = this.tileSize;
    const active = isLaserActive(this.def, elapsedTime);
    const warn = getLaserWarningRatio(this.def, elapsedTime);
    const isVert = this.def.orientation === 'vertical';

    const x1 = isVert ? (this.def.col + 0.5) * ts : this.def.col * ts;
    const y1 = isVert ? this.def.row * ts : (this.def.row + 0.5) * ts;
    const x2 = isVert ? x1 : (this.def.col + this.def.length) * ts;
    const y2 = isVert ? (this.def.row + this.def.length) * ts : y1;

    if (active) {
      const flicker = 0.88 + 0.12 * Math.sin(pulsePhase * 28);
      // 外层品红强光晕
      g.lineStyle(18, PALETTE.NEON_MAGENTA, 0.25 * flicker);
      g.lineBetween(x1, y1, x2, y2);
      // 中层高饱和激光束
      g.lineStyle(10, PALETTE.NEON_MAGENTA, 0.92 * flicker);
      g.lineBetween(x1, y1, x2, y2);
      // 中心炽白光芯
      g.lineStyle(3.5, 0xffe4f0, 0.98);
      g.lineBetween(x1, y1, x2, y2);
    } else if (warn > 0) {
      // 即将激活前的闪烁预警虚线
      const blink = Math.sin(pulsePhase * 42) > -0.2 ? 1 : 0.35;
      g.lineStyle(4, PALETTE.NEON_AMBER, (0.35 + warn * 0.55) * blink);
      this.drawDashedLine(g, x1, y1, x2, y2, 10, 8);
    } else {
      // 熄灭态微弱参考轨迹
      g.lineStyle(1.5, PALETTE.NEON_MAGENTA, 0.22);
      this.drawDashedLine(g, x1, y1, x2, y2, 6, 10);
    }

    // 两端激光发射器底座
    const capColor = active ? PALETTE.NEON_MAGENTA : warn > 0 ? PALETTE.NEON_AMBER : 0x4b6387;
    this.drawEmitterCap(g, x1, y1, isVert, capColor);
    this.drawEmitterCap(g, x2, y2, isVert, capColor);
  }

  private drawEmitterCap(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    isVert: boolean,
    accent: number
  ): void {
    const w = isVert ? 24 : 12;
    const h = isVert ? 12 : 24;
    g.fillStyle(0x162744, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    g.lineStyle(1.8, accent, 0.95);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    g.fillStyle(accent, 0.95);
    g.fillCircle(x, y, 3);
  }

  private drawDashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist <= 0) return;
    const ux = dx / dist;
    const uy = dy / dist;
    for (let d = 0; d < dist; d += dash + gap) {
      const end = Math.min(dist, d + dash);
      g.lineBetween(x1 + ux * d, y1 + uy * d, x1 + ux * end, y1 + uy * end);
    }
  }
}

/**
 * 移动门实体（与压力开关联动，使用可刷新静态体保证绝对刚性不偏移）
 */
export class MovingDoorEntity {
  public readonly def: DoorDef;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public readonly accentColor: number;
  public openProgress = 0;

  private readonly tileSize: number;
  private readonly progressRate: number;
  private lastRenderedProgress = -1;

  constructor(
    scene: Phaser.Scene,
    def: DoorDef,
    tileSize: number,
    pairIndex: number
  ) {
    this.def = def;
    this.tileSize = tileSize;
    this.progressRate = getDoorProgressRate(def);
    this.accentColor = PAIR_COLORS[pairIndex % PAIR_COLORS.length];

    const rect = getDoorRect(def, 0, tileSize);
    const w = rect.right - rect.left;
    const h = rect.bottom - rect.top;
    this.collider = scene.physics.add
      .staticImage(rect.left + w / 2, rect.top + h / 2, 'px-blank')
      .setDisplaySize(w, h)
      .setVisible(false);
    this.collider.refreshBody();

    this.gfx = scene.add.graphics().setDepth(9);
    this.render(false, 0);
  }

  public step(dt: number, shouldOpen: boolean): void {
    const target = shouldOpen ? 1 : 0;
    if (this.openProgress !== target) {
      if (this.openProgress < target) {
        this.openProgress = Math.min(1, this.openProgress + this.progressRate * dt);
      } else {
        this.openProgress = Math.max(0, this.openProgress - this.progressRate * dt);
      }

      const rect = getDoorRect(this.def, this.openProgress, this.tileSize);
      const w = rect.right - rect.left;
      const h = rect.bottom - rect.top;
      this.collider.setPosition(rect.left + w / 2, rect.top + h / 2);
      this.collider.setDisplaySize(w, h);
      this.collider.refreshBody();
    }
  }

  public render(isOpenCommand: boolean, remainingRatio: number): void {
    if (
      Math.abs(this.openProgress - this.lastRenderedProgress) < 0.001 &&
      remainingRatio <= 0 &&
      !isOpenCommand
    ) {
      return;
    }
    this.lastRenderedProgress = this.openProgress;

    const rect = getDoorRect(this.def, this.openProgress, this.tileSize);
    const x = rect.left;
    const y = rect.top;
    const w = rect.right - rect.left;
    const h = rect.bottom - rect.top;

    const g = this.gfx;
    g.clear();

    // 原始关闭位置淡色虚影轨槽
    const closed = getDoorRect(this.def, 0, this.tileSize);
    g.lineStyle(1, this.accentColor, 0.22);
    g.strokeRect(closed.left + 2, closed.top + 2, closed.right - closed.left - 4, closed.bottom - closed.top - 4);

    // 移动门装甲本体
    g.fillStyle(0x16243d, 1);
    g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 4);

    // 发光边框
    g.lineStyle(2.4, this.accentColor, isOpenCommand ? 1 : 0.85);
    g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 4);

    // 中央门闩光条
    g.fillStyle(this.accentColor, isOpenCommand ? 0.9 : 0.45);
    g.fillRoundedRect(x + w / 2 - 4, y + 10, 8, Math.max(8, h - 20), 3);

    // 若为限时开启，在门体侧绘制剩余开启倒计时条
    if (remainingRatio > 0 && remainingRatio < 1) {
      const barH = Math.max(4, (h - 20) * remainingRatio);
      g.fillStyle(0xffffff, 0.9);
      g.fillRect(x + w / 2 - 1.5, y + h - 10 - barH, 3, barH);
    }
  }
}

/**
 * 压力开关实体（永久开启或限时开启 + 视觉电路导引线）
 */
export class SwitchPadEntity {
  public readonly def: SwitchDef;
  public readonly hitbox: PixelRect;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public readonly wireGfx: Phaser.GameObjects.Graphics;
  public readonly accentColor: number;
  public activated = false;
  public remainingTime = 0;

  private readonly tileSize: number;

  constructor(
    scene: Phaser.Scene,
    def: SwitchDef,
    targetDoor: MovingDoorEntity,
    tileSize: number
  ) {
    this.def = def;
    this.tileSize = tileSize;
    this.hitbox = getSwitchHitbox(def, tileSize);
    this.accentColor = targetDoor.accentColor;

    this.wireGfx = scene.add.graphics().setDepth(4);
    this.gfx = scene.add.graphics().setDepth(10);
    this.drawWire(targetDoor);
    this.render();
  }

  private drawWire(targetDoor: MovingDoorEntity): void {
    const g = this.wireGfx;
    const sx = (this.def.col + 0.5) * this.tileSize;
    const sy =
      (this.def.side ?? 'floor') === 'ceiling'
        ? this.def.row * this.tileSize + 6
        : (this.def.row + 1) * this.tileSize - 6;
    const dx = (targetDoor.def.col + targetDoor.def.w / 2) * this.tileSize;
    const dy = (targetDoor.def.row + targetDoor.def.h / 2) * this.tileSize;

    g.lineStyle(1.5, this.accentColor, 0.28);
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(dx, sy);
    g.lineTo(dx, dy);
    g.strokePath();
  }

  /**
   * 玩家触碰开关触发；返回 true 表示状态从关变为开（用于播放音效）
   */
  public trigger(): boolean {
    if (this.def.mode === 'permanent') {
      if (this.activated) return false;
      this.activated = true;
      this.render();
      return true;
    }

    const dur = this.def.duration ?? 2.2;
    const wasOff = !this.activated;
    this.activated = true;
    this.remainingTime = dur;
    this.render();
    return wasOff;
  }

  public step(dt: number): void {
    if (this.def.mode === 'timed' && this.activated) {
      this.remainingTime = Math.max(0, this.remainingTime - dt);
      if (this.remainingTime <= 0) {
        this.activated = false;
      }
      this.render();
    }
  }

  public getRemainingRatio(): number {
    if (this.def.mode !== 'timed' || !this.activated) return 0;
    const dur = this.def.duration ?? 2.2;
    return Math.max(0, Math.min(1, this.remainingTime / dur));
  }

  public render(): void {
    const g = this.gfx;
    g.clear();

    const ts = this.tileSize;
    const x = this.def.col * ts;
    const y = this.def.row * ts;
    const isCeiling = (this.def.side ?? 'floor') === 'ceiling';
    const padH = this.activated ? 6 : 12;
    const padY = isCeiling ? y + 4 : y + ts - 4 - padH;

    // 底座
    g.fillStyle(0x1b2d4d, 1);
    g.fillRoundedRect(x + 2, isCeiling ? y : y + ts - 6, ts - 4, 6, 2);

    // 发光压板
    g.fillStyle(this.accentColor, this.activated ? 1 : 0.65);
    g.fillRoundedRect(x + 5, padY, ts - 10, padH, 3);
    g.lineStyle(1.5, 0xffffff, this.activated ? 0.95 : 0.6);
    g.strokeRoundedRect(x + 5, padY, ts - 10, padH, 3);

    // 激活状态微光扩散
    if (this.activated) {
      g.fillStyle(this.accentColor, 0.24);
      g.fillCircle(x + ts / 2, isCeiling ? y + 10 : y + ts - 10, 18);
    }

    // 限时开关倒计时条
    if (this.def.mode === 'timed' && this.activated) {
      const ratio = this.getRemainingRatio();
      const barY = isCeiling ? y + 18 : y + ts - 22;
      g.fillStyle(0x0a1324, 0.9);
      g.fillRect(x + 4, barY, ts - 8, 4);
      g.fillStyle(this.accentColor, 1);
      g.fillRect(x + 4, barY, (ts - 8) * ratio, 4);
    }
  }
}

/**
 * 反重力场实体：进入瞬间自动翻转玩家重力（支持空中翻转，单次进入防抖不震荡）
 */
export class GravityFieldEntity {
  public readonly def: GravityFieldDef;
  public readonly hitbox: PixelRect;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public playerInside = false;
  private flashAlpha = 0;
  private readonly tileSize: number;

  constructor(scene: Phaser.Scene, def: GravityFieldDef, tileSize: number) {
    this.def = def;
    this.tileSize = tileSize;
    this.hitbox = getGravityFieldRect(def, tileSize);
    this.gfx = scene.add.graphics().setDepth(7);
    this.render(0);
  }

  public onTriggerFlash(): void {
    this.flashAlpha = 0.75;
  }

  public render(phase: number, dt = 0): void {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    }

    const ts = this.tileSize;
    const x = this.def.col * ts;
    const y = this.def.row * ts;
    const w = this.def.w * ts;
    const h = this.def.h * ts;

    const g = this.gfx;
    g.clear();

    // 半透明紫青反重力场域背景
    g.fillStyle(PALETTE.NEON_VIOLET, 0.18 + this.flashAlpha * 0.45);
    g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 8);

    // 霓虹虚线边框 + 外发光
    g.lineStyle(2, PALETTE.NEON_VIOLET, 0.85);
    g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 8);
    g.lineStyle(1, PALETTE.NEON_CYAN, 0.5 + this.flashAlpha * 0.5);
    g.strokeRoundedRect(x + 6, y + 6, w - 12, h - 12, 6);

    // 动态上下对流波纹箭头
    const cx = x + w / 2;
    const waveShift = ((phase * 38) % 28) - 14;
    const numRows = Math.max(1, Math.floor(h / 52));
    for (let i = 0; i < numRows; i++) {
      const cy = y + ((i + 0.5) * h) / numRows;
      // 向上霓虹青箭头
      const upY = cy - 6 - waveShift * 0.4;
      g.lineStyle(2, PALETTE.NEON_CYAN, 0.72);
      g.beginPath();
      g.moveTo(cx - 10, upY + 6);
      g.lineTo(cx, upY - 4);
      g.lineTo(cx + 10, upY + 6);
      g.strokePath();

      // 向下霓虹粉箭头
      const dnY = cy + 6 + waveShift * 0.4;
      g.lineStyle(2, PALETTE.NEON_MAGENTA, 0.72);
      g.beginPath();
      g.moveTo(cx - 10, dnY - 6);
      g.lineTo(cx, dnY + 4);
      g.lineTo(cx + 10, dnY - 6);
      g.strokePath();
    }
  }
}
