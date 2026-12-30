import Phaser from 'phaser';
import { GravityDir, SolidRect, SpikeDef } from '../levels/types';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { ChapterVisualTheme, getChapterTheme } from '../utils/chapterThemes';

/**
 * 生成运行时通用程序化贴图（纯代码，零外部图片资源）
 */
export function ensureProceduralTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('px-blank')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 4, 4);
    g.generateTexture('px-blank', 4, 4);
    g.destroy();
  }

  if (!scene.textures.exists('particle-glow')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 0.25);
    g.fillCircle(8, 8, 8);
    g.fillStyle(0xffffff, 0.7);
    g.fillCircle(8, 8, 5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 2.5);
    g.generateTexture('particle-glow', 16, 16);
    g.destroy();
  }

  if (!scene.textures.exists('particle-shard')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillPoints(
      [
        new Phaser.Geom.Point(6, 0),
        new Phaser.Geom.Point(12, 6),
        new Phaser.Geom.Point(6, 12),
        new Phaser.Geom.Point(0, 6),
      ],
      true
    );
    g.generateTexture('particle-shard', 12, 12);
    g.destroy();
  }
}

interface AmbientDot {
  x: number;
  y: number;
  speed: number;
  size: number;
  color: number;
  alpha: number;
}

/**
 * 科幻反重力实验室动态背景：
 * - 深色实验室网格、竖向光柱与电路线条
 * - 漂浮粒子方向随重力翻转实时反向
 */
export class LabBackground {
  public readonly staticGfx: Phaser.GameObjects.Graphics;
  public readonly particleGfx: Phaser.GameObjects.Graphics;
  private readonly dots: AmbientDot[] = [];
  private readonly theme: ChapterVisualTheme;
  private currentDriftDir = -1; // 正常重力时粒子缓慢向上飘，反转重力时向下飘
  private targetDriftDir = -1;

  constructor(
    scene: Phaser.Scene,
    _worldWidth: number,
    _worldHeight: number,
    theme: ChapterVisualTheme = getChapterTheme(1)
  ) {
    this.theme = theme;
    this.staticGfx = scene.add.graphics().setDepth(-20);
    this.particleGfx = scene.add.graphics().setDepth(-15);

    this.drawStaticBackdrop();

    for (let i = 0; i < 54; i++) {
      this.dots.push({
        x: Math.random() * GAME_CONFIG.WIDTH,
        y: Math.random() * GAME_CONFIG.HEIGHT,
        speed: 22 + Math.random() * 58,
        size: 1.4 + Math.random() * 2.4,
        color: i % 3 === 0 ? theme.particleSecondary : theme.particlePrimary,
        alpha: 0.2 + Math.random() * 0.42,
      });
    }
  }

  private drawStaticBackdrop(): void {
    const g = this.staticGfx;
    const t = this.theme;
    const pad = 90;
    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;

    g.fillStyle(t.bgDeep, 1);
    g.fillRect(-pad, -pad, w + pad * 2, h + pad * 2);

    // 远景光带
    g.fillStyle(t.bgBand, 0.72);
    g.fillRect(-pad, 80, w + pad * 2, h - 160);

    // 细网格线
    g.lineStyle(1, t.gridLine, 0.48);
    for (let x = -80; x <= w + 80; x += 40) {
      g.beginPath();
      g.moveTo(x, -pad);
      g.lineTo(x, h + pad);
      g.strokePath();
    }
    for (let y = -80; y <= h + 80; y += 40) {
      g.beginPath();
      g.moveTo(-pad, y);
      g.lineTo(w + pad, y);
      g.strokePath();
    }

    if (t.styleVariant === 'foundry') {
      // 第 2 章工业工坊风格：斜向钢结构桁架 + 大型齿轮剪影
      for (let x = 90; x < w; x += 280) {
        g.fillStyle(t.pillarFill, 0.8);
        g.fillRect(x, -pad, 42, h + pad * 2);
        g.lineStyle(1.2, t.solidEdge, 0.22);
        g.strokeRect(x, -pad, 42, h + pad * 2);

        // 柱内斜向桁架交叉线
        g.lineStyle(1, t.solidEdge, 0.16);
        for (let y = 40; y < h - 40; y += 56) {
          g.lineBetween(x + 4, y, x + 38, y + 48);
          g.lineBetween(x + 38, y, x + 4, y + 48);
        }

        // 远景工业飞轮/齿轮环剪影
        const gx = x + 150;
        const gy = x % 560 === 90 ? 260 : 460;
        g.lineStyle(3, t.particleSecondary, 0.12);
        g.strokeCircle(gx, gy, 72);
        g.lineStyle(1.5, t.solidEdge, 0.16);
        g.strokeCircle(gx, gy, 46);
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          g.lineBetween(
            gx + Math.cos(ang) * 46,
            gy + Math.sin(ang) * 46,
            gx + Math.cos(ang) * 78,
            gy + Math.sin(ang) * 78
          );
        }
      }
    } else if (t.styleVariant === 'reactor') {
      // 第 3 章极限反应堆风格：同心反应堆核心环 + 高压冷却蜂窝 + 炽红等离子导管
      for (let x = 90; x < w; x += 260) {
        // 远景反应堆核心同心圆
        const rx = x + 130;
        const ry = x % 520 === 90 ? 250 : 470;
        g.lineStyle(4, t.solidEdge, 0.13);
        g.strokeCircle(rx, ry, 86);
        g.lineStyle(2, t.particleSecondary, 0.14);
        g.strokeCircle(rx, ry, 58);
        g.lineStyle(1.5, 0xff9f1c, 0.16);
        g.strokeCircle(rx, ry, 34);
        // 辐射加强筋
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3 + 0.2;
          g.lineBetween(
            rx + Math.cos(ang) * 34,
            ry + Math.sin(ang) * 34,
            rx + Math.cos(ang) * 86,
            ry + Math.sin(ang) * 86
          );
        }

        // 高压能量导管柱
        g.fillStyle(t.pillarFill, 0.86);
        g.fillRect(x, -pad, 40, h + pad * 2);
        g.lineStyle(1.4, t.solidEdge, 0.3);
        g.strokeRect(x, -pad, 40, h + pad * 2);

        // 导管内炽红脉冲核心与横向散热槽
        g.lineStyle(3, t.solidEdge, 0.24);
        g.lineBetween(x + 20, -pad, x + 20, h + pad);
        g.lineStyle(1, t.particleSecondary, 0.2);
        for (let y = 30; y < h - 30; y += 36) {
          g.lineBetween(x + 6, y, x + 34, y);
        }
      }
    } else {
      // 第 1 章实验室风格：立柱与观察窗格
      for (let x = 120; x < w; x += 260) {
        g.fillStyle(t.pillarFill, 0.75);
        g.fillRect(x, -pad, 34, h + pad * 2);
        g.lineStyle(1, t.solidEdge, 0.16);
        g.strokeRect(x, -pad, 34, h + pad * 2);

        g.fillStyle(t.windowFill, 0.85);
        g.fillRoundedRect(x + 64, 140, 140, 440, 10);
        g.lineStyle(1, t.solidEdge, 0.12);
        g.strokeRoundedRect(x + 64, 140, 140, 440, 10);
      }
    }

    // 顶部/底部微弱霓虹氛围线
    g.lineStyle(2, t.topAccent, 0.22);
    g.lineBetween(-pad, 42, w + pad, 42);
    g.lineStyle(2, t.bottomAccent, 0.2);
    g.lineBetween(-pad, h - 42, w + pad, h - 42);
  }

  public setGravityDir(gravityDir: GravityDir): void {
    // 正常重力(+1)时粒子逆重力向上(-1)飘；反转重力(-1)时粒子向下(+1)飘
    this.targetDriftDir = -gravityDir;
  }

  public update(dt: number, viewX: number, viewY = 0): void {
    this.currentDriftDir += (this.targetDriftDir - this.currentDriftDir) * Math.min(1, dt * 8);

    this.staticGfx.setPosition(viewX, viewY);
    this.particleGfx.setPosition(viewX, viewY);

    const g = this.particleGfx;
    g.clear();

    const w = GAME_CONFIG.WIDTH;
    const h = GAME_CONFIG.HEIGHT;

    for (const d of this.dots) {
      d.y += d.speed * this.currentDriftDir * dt;
      // 视差水平流动
      const px = ((d.x - viewX * 0.18) % w + w) % w;
      if (d.y < -10) d.y = h + 10;
      if (d.y > h + 10) d.y = -10;

      g.fillStyle(d.color, d.alpha);
      g.fillCircle(px, d.y, d.size);

      // 粒子拖动微光尾丝
      g.lineStyle(1, d.color, d.alpha * 0.5);
      g.lineBetween(px, d.y, px, d.y - this.currentDriftDir * d.size * 3.5);
    }
  }

  public destroy(): void {
    this.staticGfx.destroy();
    this.particleGfx.destroy();
  }
}

/**
 * 绘制静态实验室结构块（随章节主题切换装甲配色与发光描边）
 */
export function drawSolidBlocks(
  scene: Phaser.Scene,
  solids: SolidRect[],
  tileSize: number,
  theme: ChapterVisualTheme = getChapterTheme(1)
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(5);

  for (const s of solids) {
    const x = s.col * tileSize;
    const y = s.row * tileSize;
    const w = s.w * tileSize;
    const h = s.h * tileSize;

    // 外围柔和霓虹发光层
    g.lineStyle(6, theme.solidEdge, 0.14);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // 装甲本体
    g.fillStyle(theme.solidFill, 1);
    g.fillRect(x, y, w, h);

    // 内部网格刻线
    g.lineStyle(1, theme.solidInner, 0.85);
    for (let cx = x + tileSize; cx < x + w; cx += tileSize) {
      g.lineBetween(cx, y + 2, cx, y + h - 2);
    }
    for (let cy = y + tileSize; cy < y + h; cy += tileSize) {
      g.lineBetween(x + 2, cy, x + w - 2, cy);
    }

    // 边角铆钉点缀 / 反应堆高压散热斜纹
    if (theme.styleVariant === 'reactor') {
      g.lineStyle(1.2, 0xff9f1c, 0.22);
      for (let cx = x + 16; cx < x + w; cx += 24) {
        g.lineBetween(cx, y + 2, cx - 10, y + h - 2);
      }
    } else {
      g.fillStyle(theme.solidEdge, 0.38);
      for (let c = 0; c < s.w; c++) {
        for (let r = 0; r < s.h; r++) {
          if ((c + r) % 2 === 0 && (s.w <= 10 || c % 2 === 0)) {
            g.fillRect(x + c * tileSize + 5, y + r * tileSize + 5, 3, 3);
          }
        }
      }
    }

    // 主主题色边框
    g.lineStyle(2, theme.solidEdge, 0.92);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  return g;
}

/**
 * 绘制品红发光尖刺阵列
 */
export function drawSpikesVisual(
  scene: Phaser.Scene,
  spikes: SpikeDef[],
  tileSize: number
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(8);

  for (const sp of spikes) {
    const count = sp.count ?? 1;
    for (let i = 0; i < count; i++) {
      const x = (sp.col + i) * tileSize;
      const y = sp.row * tileSize;

      // 每个 40px 格内绘制两枚利落的双尖刺
      const subCount = 2;
      const subW = tileSize / subCount;
      for (let k = 0; k < subCount; k++) {
        const sx = x + k * subW;
        const baseY = sp.dir === 'up' ? y + tileSize : y;
        const tipY = sp.dir === 'up' ? y + 10 : y + tileSize - 10;
        const midX = sx + subW / 2;

        // 外发光
        g.fillStyle(PALETTE.NEON_MAGENTA, 0.22);
        g.fillTriangle(sx, baseY, midX, tipY + (sp.dir === 'up' ? -4 : 4), sx + subW, baseY);

        // 主刺体
        g.fillStyle(0x4b0d2d, 1);
        g.fillTriangle(sx + 2, baseY, midX, tipY, sx + subW - 2, baseY);

        // 霓虹品红高亮描边
        g.lineStyle(2, PALETTE.NEON_MAGENTA, 1);
        g.strokeTriangle(sx + 2, baseY, midX, tipY, sx + subW - 2, baseY);

        // 亮白核心线
        g.lineStyle(1, 0xffb3d4, 0.85);
        g.lineBetween(midX, tipY + (sp.dir === 'up' ? 3 : -3), midX, baseY + (sp.dir === 'up' ? -5 : 5));
      }
    }
  }

  return g;
}

/**
 * 可收集的能量核心实体
 */
export class EnergyCoreVisual {
  public readonly container: Phaser.GameObjects.Container;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  public readonly id: string;
  public collected = false;
  private readonly baseY: number;
  private readonly ring: Phaser.GameObjects.Graphics;
  private phase: number;

  constructor(scene: Phaser.Scene, id: string, x: number, y: number, index: number) {
    this.id = id;
    this.baseY = y;
    this.phase = index * 1.4;

    this.collider = scene.physics.add
      .staticImage(x, y, 'px-blank')
      .setDisplaySize(28, 28)
      .setVisible(false);
    this.collider.refreshBody();

    const outer = scene.add.graphics();
    outer.fillStyle(PALETTE.NEON_AMBER, 0.22);
    outer.fillCircle(0, 0, 22);

    this.ring = scene.add.graphics();
    this.ring.lineStyle(1.8, PALETTE.NEON_AMBER, 0.85);
    this.ring.strokeCircle(0, 0, 15);
    this.ring.fillStyle(0xfff4c2, 1);
    this.ring.fillCircle(15, 0, 2.8);

    const gem = scene.add.graphics();
    gem.fillStyle(PALETTE.NEON_AMBER, 0.98);
    gem.fillPoints(
      [
        new Phaser.Geom.Point(0, -12),
        new Phaser.Geom.Point(10, 0),
        new Phaser.Geom.Point(0, 12),
        new Phaser.Geom.Point(-10, 0),
      ],
      true
    );
    gem.fillStyle(0xfff3b0, 0.85);
    gem.fillPoints(
      [
        new Phaser.Geom.Point(0, -7),
        new Phaser.Geom.Point(5.5, 0),
        new Phaser.Geom.Point(0, 7),
        new Phaser.Geom.Point(-5.5, 0),
      ],
      true
    );
    gem.lineStyle(2, 0xffffff, 0.95);
    gem.strokePoints(
      [
        new Phaser.Geom.Point(0, -12),
        new Phaser.Geom.Point(10, 0),
        new Phaser.Geom.Point(0, 12),
        new Phaser.Geom.Point(-10, 0),
      ],
      true
    );

    this.container = scene.add.container(x, y, [outer, this.ring, gem]).setDepth(12);
  }

  public update(dt: number): void {
    if (this.collected) return;
    this.phase += dt * 3.4;
    this.container.y = this.baseY + Math.sin(this.phase) * 5;
    this.ring.rotation += dt * 2.2;
  }

  public collect(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter | null {
    if (this.collected) return null;
    this.collected = true;
    this.collider.disableBody(true, true);

    // 拾取爆发粒子
    const emitter = scene.add.particles(this.container.x, this.container.y, 'particle-glow', {
      speed: { min: 70, max: 210 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [PALETTE.NEON_CYAN, PALETTE.NEON_AMBER, 0xffffff],
      lifespan: 320,
      quantity: 14,
      emitting: false,
    });
    emitter.setDepth(25);
    emitter.explode(14);
    scene.time.delayedCall(380, () => emitter.destroy());

    scene.tweens.add({
      targets: this.container,
      scaleX: 1.8,
      scaleY: 1.8,
      alpha: 0,
      duration: 180,
      ease: 'Cubic.Out',
      onComplete: () => this.container.setVisible(false),
    });

    return emitter;
  }
}

/**
 * 终点舱门视觉特效
 */
export class GoalPortalVisual {
  public readonly container: Phaser.GameObjects.Container;
  public readonly collider: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  private readonly pulseGfx: Phaser.GameObjects.Graphics;
  private readonly w: number;
  private readonly h: number;
  private phase = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
    this.w = w;
    this.h = h;

    const cx = x + w / 2;
    const cy = y + h / 2;

    this.collider = scene.physics.add
      .staticImage(cx, cy, 'px-blank')
      .setDisplaySize(w - 10, h - 8)
      .setVisible(false);
    this.collider.refreshBody();

    const frame = scene.add.graphics();
    frame.fillStyle(0x091a2e, 0.85);
    frame.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    frame.lineStyle(3, PALETTE.NEON_CYAN, 1);
    frame.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);

    // 门框角落品红高光
    frame.lineStyle(2, PALETTE.NEON_MAGENTA, 0.9);
    frame.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);

    this.pulseGfx = scene.add.graphics();

    const label = scene.add
      .text(0, -h / 2 - 18, 'EXIT', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE.CSS_CYAN,
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    this.container = scene.add.container(cx, cy, [frame, this.pulseGfx, label]).setDepth(10);
  }

  public update(dt: number): void {
    this.phase += dt * 4;
    const g = this.pulseGfx;
    g.clear();

    const alpha = 0.2 + 0.14 * Math.sin(this.phase);
    g.fillStyle(PALETTE.NEON_CYAN, alpha);
    g.fillRect(-this.w / 2 + 10, -this.h / 2 + 10, this.w - 20, this.h - 20);

    // 流动的向右能量光波纹
    const offset = ((this.phase * 14) % 24) - 12;
    g.lineStyle(2, 0xffffff, 0.55);
    g.beginPath();
    g.moveTo(offset - 8, -16);
    g.lineTo(offset + 6, 0);
    g.lineTo(offset - 8, 16);
    g.strokePath();
  }
}
