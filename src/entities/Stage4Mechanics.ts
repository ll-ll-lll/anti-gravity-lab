import Phaser from 'phaser';
import { FluxRingDef, PhaseBlockDef, PortalDef } from '../levels/types';
import {
  getFluxRingHitbox,
  getPhaseBlockRect,
  getPhaseBlockStateInfo,
  getPortalEntryHitbox,
  getPortalExitCenter,
  isPhaseBlockSolid,
  PixelRect,
} from '../sim/mechanicsMath';

const PORTAL_COLORS: Record<'cyan' | 'amber' | 'violet', { main: number; glow: number; css: string }> = {
  cyan: { main: 0x38bdf8, glow: 0x00f5d4, css: '#38bdf8' },
  amber: { main: 0xffb703, glow: 0xff6b35, css: '#ffb703' },
  violet: { main: 0xc084fc, glow: 0xff4d6d, css: '#c084fc' },
};

/**
 * 第 3 章专属机关 1：空间传送门（单向折跃 A -> B，支持传送瞬间同步翻转重力）
 */
export class WarpPortalEntity {
  public readonly def: PortalDef;
  public readonly entryHitbox: PixelRect;
  public readonly exitCenter: { x: number; y: number };
  public readonly entryCenter: { x: number; y: number };
  public readonly tetherGfx: Phaser.GameObjects.Graphics;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public readonly entryLabel: Phaser.GameObjects.Text;
  public readonly exitLabel: Phaser.GameObjects.Text;
  public readonly accentColor: number;
  public triggered = false;
  private flashTimer = 0;

  constructor(scene: Phaser.Scene, def: PortalDef, tileSize: number, index: number) {
    this.def = def;
    this.entryHitbox = getPortalEntryHitbox(def, tileSize);
    this.exitCenter = getPortalExitCenter(def, tileSize);
    this.entryCenter = { x: def.entryCol * tileSize, y: def.entryRow * tileSize };

    const paletteKey = def.color ?? (index % 3 === 0 ? 'cyan' : index % 3 === 1 ? 'amber' : 'violet');
    const pal = PORTAL_COLORS[paletteKey];
    this.accentColor = pal.main;

    this.tetherGfx = scene.add.graphics().setDepth(5);
    this.gfx = scene.add.graphics().setDepth(13);

    this.drawTether(pal.main);

    // 标号徽章，便于高速奔跑时一眼分辨配对入口/出口
    const tag = def.flipGravity ? `${index + 1}⇅` : `${index + 1}`;
    this.entryLabel = scene.add
      .text(this.entryCenter.x, this.entryCenter.y - 46, `IN ${tag}`, {
        fontSize: '11px',
        fontStyle: 'bold',
        color: pal.css,
      })
      .setOrigin(0.5)
      .setDepth(14);
    this.exitLabel = scene.add
      .text(this.exitCenter.x, this.exitCenter.y - 46, `OUT ${tag}`, {
        fontSize: '11px',
        fontStyle: 'bold',
        color: pal.css,
      })
      .setOrigin(0.5)
      .setDepth(14);

    this.render(0, 0);
  }

  public destroy(): void {
    this.tetherGfx.destroy();
    this.gfx.destroy();
    this.entryLabel.destroy();
    this.exitLabel.destroy();
  }

  private drawTether(color: number): void {
    const g = this.tetherGfx;
    const dx = this.exitCenter.x - this.entryCenter.x;
    const dy = this.exitCenter.y - this.entryCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;

    const steps = Math.max(6, Math.floor(dist / 24));
    g.lineStyle(1.5, color, 0.22);
    for (let i = 0; i < steps; i += 2) {
      const t0 = i / steps;
      const t1 = Math.min(1, (i + 1) / steps);
      g.lineBetween(
        this.entryCenter.x + dx * t0,
        this.entryCenter.y + dy * t0,
        this.entryCenter.x + dx * t1,
        this.entryCenter.y + dy * t1
      );
    }
  }

  public onWarp(scene: Phaser.Scene, flashCam: Phaser.Cameras.Scene2D.Camera): void {
    this.triggered = true;
    this.flashTimer = 0.35;

    for (const pt of [this.entryCenter, this.exitCenter]) {
      const burst = scene.add.particles(pt.x, pt.y, 'particle-glow', {
        speed: { min: 80, max: 240 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.95, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [this.accentColor, 0xffffff],
        lifespan: 280,
        emitting: false,
      });
      burst.setDepth(24);
      flashCam.ignore(burst);
      burst.explode(14);
      scene.time.delayedCall(320, () => burst.destroy());
    }
  }

  public render(phase: number, dt: number): void {
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }

    const g = this.gfx;
    g.clear();

    const drawPortalRing = (cx: number, cy: number, isEntry: boolean) => {
      const pulse = 0.8 + 0.2 * Math.sin(phase * 6 + (isEntry ? 0 : Math.PI));
      const flashBoost = this.flashTimer > 0 ? 0.55 : 0;
      const rx = 18 * (1 + flashBoost * 0.25);
      const ry = 36 * (1 + flashBoost * 0.12);

      // 外围等离子光晕
      g.fillStyle(this.accentColor, (isEntry ? 0.24 : 0.16) * pulse + flashBoost * 0.25);
      g.fillEllipse(cx, cy, rx * 2.5, ry * 2.2);

      // 漩涡暗核
      g.fillStyle(0x0b0714, 0.88);
      g.fillEllipse(cx, cy, rx * 1.4, ry * 1.6);

      // 双层发光门框
      g.lineStyle(3.2, this.accentColor, this.triggered && isEntry ? 0.45 : 0.98);
      g.strokeEllipse(cx, cy, rx * 1.75, ry * 1.85);
      g.lineStyle(1.4, 0xffffff, this.triggered && isEntry ? 0.35 : 0.85);
      g.strokeEllipse(cx, cy, rx * 1.25, ry * 1.4);

      // 旋转能量弧点
      for (let k = 0; k < 4; k++) {
        const ang = phase * (isEntry ? 4.2 : -4.2) + (k * Math.PI) / 2;
        const px = cx + Math.cos(ang) * rx * 0.9;
        const py = cy + Math.sin(ang) * ry * 0.92;
        g.fillStyle(0xffffff, 0.9);
        g.fillCircle(px, py, 2.6);
      }

      // 进/出方向小箭头
      const arrowDir = isEntry ? 1 : 1;
      const arrowOff = isEntry ? -24 : 24;
      g.lineStyle(2, this.accentColor, 0.85);
      g.beginPath();
      g.moveTo(cx + arrowOff - 5 * arrowDir, cy - 6);
      g.lineTo(cx + arrowOff + 4 * arrowDir, cy);
      g.lineTo(cx + arrowOff - 5 * arrowDir, cy + 6);
      g.strokePath();
    };

    drawPortalRing(this.entryCenter.x, this.entryCenter.y, true);
    drawPortalRing(this.exitCenter.x, this.exitCenter.y, false);
  }
}

/**
 * 第 3 章专属机关 2：相位虚实块（按固定节拍在实体/虚空之间切换，切换前 0.35s 闪烁预警）
 */
export class PhaseBlockEntity {
  public readonly def: PhaseBlockDef;
  public readonly rect: PixelRect;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly gfx: Phaser.GameObjects.Graphics;
  public solid = true;
  private readonly primaryColor: number;
  private readonly fillColor: number;

  constructor(scene: Phaser.Scene, def: PhaseBlockDef, tileSize: number) {
    this.def = def;
    this.rect = getPhaseBlockRect(def, tileSize);
    const isB = def.group === 'B';
    this.primaryColor = isB ? 0x38bdf8 : 0xff4d6d;
    this.fillColor = isB ? 0x0d2842 : 0x3d1020;

    const w = this.rect.right - this.rect.left;
    const h = this.rect.bottom - this.rect.top;
    this.collider = scene.physics.add
      .staticImage(this.rect.left + w / 2, this.rect.top + h / 2, 'px-blank')
      .setDisplaySize(w, h)
      .setVisible(false);
    this.collider.refreshBody();

    this.gfx = scene.add.graphics().setDepth(9);
    this.step(0);
    this.render(0, 0);
  }

  public step(elapsedTime: number): void {
    const nextSolid = isPhaseBlockSolid(this.def, elapsedTime);
    if (nextSolid !== this.solid) {
      this.solid = nextSolid;
      if (this.collider.body) {
        this.collider.body.enable = nextSolid;
      }
    }
  }

  public render(elapsedTime: number, phase: number): void {
    const info = getPhaseBlockStateInfo(this.def, elapsedTime);
    const r = this.rect;
    const x = r.left;
    const y = r.top;
    const w = r.right - r.left;
    const h = r.bottom - r.top;

    const g = this.gfx;
    g.clear();

    const flicker = info.warnRatio > 0 ? (Math.sin(phase * 48) > 0 ? 1 : 0.35) : 1;

    if (info.solid) {
      // 实体态：实心高压能量装甲 + 顶部剩余时间倒计时条
      g.fillStyle(this.fillColor, 0.92 * flicker);
      g.fillRoundedRect(x + 1, y + 1, w - 2, h - 2, 5);

      // 内部斜向能量纹
      g.lineStyle(1.2, this.primaryColor, 0.35 * flicker);
      for (let cx = x + 12; cx < x + w - 4; cx += 18) {
        g.lineBetween(cx, y + 3, cx - 8, y + h - 3);
      }

      // 进度耗尽条
      g.fillStyle(0xffffff, 0.85 * flicker);
      g.fillRect(x + 4, y + 3, (w - 8) * info.remainRatio, 3);

      g.lineStyle(2.2, this.primaryColor, 0.95 * flicker);
      g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 5);
    } else {
      // 虚化态：清晰虚线框 + 即将实体化时的充电微光
      const chargeAlpha = info.warnRatio > 0 ? 0.14 + info.warnRatio * 0.25 * flicker : 0.05;
      g.fillStyle(this.primaryColor, chargeAlpha);
      g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 5);

      g.lineStyle(1.6, this.primaryColor, info.warnRatio > 0 ? 0.78 * flicker : 0.38);
      // 四边虚线
      const step = 12;
      for (let px = x + 2; px < x + w - 4; px += step) {
        g.lineBetween(px, y + 2, Math.min(x + w - 2, px + 6), y + 2);
        g.lineBetween(px, y + h - 2, Math.min(x + w - 2, px + 6), y + h - 2);
      }
      for (let py = y + 2; py < y + h - 4; py += step) {
        g.lineBetween(x + 2, py, x + 2, Math.min(y + h - 2, py + 6));
        g.lineBetween(x + w - 2, py, x + w - 2, Math.min(y + h - 2, py + 6));
      }
    }
  }
}

/**
 * 第 3 章专属机关 3：空中翻转充能环（穿过即获得 1 次空中翻转重力权限并清零冷却）
 */
export class FluxRingEntity {
  public readonly def: FluxRingDef;
  public readonly hitbox: PixelRect;
  public readonly center: { x: number; y: number };
  public readonly gfx: Phaser.GameObjects.Graphics;
  public collected = false;
  private readonly phaseOffset: number;

  constructor(scene: Phaser.Scene, def: FluxRingDef, tileSize: number, index: number) {
    this.def = def;
    this.hitbox = getFluxRingHitbox(def, tileSize);
    this.center = { x: def.col * tileSize, y: def.row * tileSize };
    this.phaseOffset = index * 1.1;
    this.gfx = scene.add.graphics().setDepth(13);
    this.render(0);
  }

  public collect(scene: Phaser.Scene, flashCam: Phaser.Cameras.Scene2D.Camera): void {
    if (this.collected) return;
    this.collected = true;
    this.gfx.clear();

    const burst = scene.add.particles(this.center.x, this.center.y, 'particle-glow', {
      speed: { min: 90, max: 250 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0x00f5d4, 0xffd166, 0xffffff],
      lifespan: 300,
      emitting: false,
    });
    burst.setDepth(24);
    flashCam.ignore(burst);
    burst.explode(16);
    scene.time.delayedCall(340, () => burst.destroy());
  }

  public render(phase: number): void {
    if (this.collected) return;

    const g = this.gfx;
    g.clear();

    const t = phase + this.phaseOffset;
    const cx = this.center.x;
    const cy = this.center.y + Math.sin(t * 4) * 3.5;
    const r = 19 + Math.sin(t * 6) * 1.5;

    // 外层脉冲光晕
    g.fillStyle(0x00f5d4, 0.16);
    g.fillCircle(cx, cy, r + 9);

    // 主脉冲环
    g.lineStyle(3, 0x00f5d4, 0.96);
    g.strokeCircle(cx, cy, r);
    g.lineStyle(1.6, 0xffd166, 0.92);
    g.strokeCircle(cx, cy, r - 5);

    // 轨道卫星亮点
    for (let k = 0; k < 2; k++) {
      const ang = t * 4.5 + k * Math.PI;
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 3);
    }

    // 中央双向翻转箭头图标 ⇅
    g.lineStyle(2, 0xffffff, 0.95);
    // 向上箭
    g.lineBetween(cx - 4, cy + 5, cx - 4, cy - 6);
    g.lineBetween(cx - 8, cy - 2, cx - 4, cy - 6);
    g.lineBetween(cx, cy - 2, cx - 4, cy - 6);
    // 向下箭
    g.lineBetween(cx + 4, cy - 5, cx + 4, cy + 6);
    g.lineBetween(cx, cy + 2, cx + 4, cy + 6);
    g.lineBetween(cx + 8, cy + 2, cx + 4, cy + 6);
  }
}
