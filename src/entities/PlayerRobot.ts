import Phaser from 'phaser';
import { GravityDir } from '../levels/types';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';

interface TrailSample {
  x: number;
  y: number;
  color: number;
  alpha: number;
}

/** 视觉放大倍率（约 1.4 倍），保持 28×28 物理碰撞盒与关卡通过性不变 */
const ROBOT_VISUAL_SCALE = 1.4;

/**
 * 玩家小机器人实体：
 * - 使用精确的 28×28 Arcade Physics 碰撞盒
 * - 视觉放大至 1.4 倍，带高对比白色描边、青/粉重力主题色、增强霓虹拖尾与重力方向小箭头
 */
export class PlayerRobot {
  public readonly collider: Phaser.GameObjects.Zone;
  public readonly visual: Phaser.GameObjects.Container;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly trailGfx: Phaser.GameObjects.Graphics;

  private gravityDir: GravityDir = 1;
  private scaleX = 1;
  private scaleY = 1;
  private targetScaleX = 1;
  private targetScaleY = 1;
  private blinkTimer = 2.4;
  private isBlinking = false;
  private runPhase = 0;
  private trailTimer = 0;
  private readonly trail: TrailSample[] = [];
  private invincibleVisual = false;
  private airFlipCharged = false;

  constructor(scene: Phaser.Scene, x: number, y: number, initialGravity: GravityDir = 1) {
    this.gravityDir = initialGravity;

    // 无缩放 Zone 碰撞代理，确保 Arcade Physics Body 精确为 28×28
    this.collider = scene.add.zone(x, y, GAME_CONFIG.PLAYER_WIDTH, GAME_CONFIG.PLAYER_HEIGHT);
    scene.physics.add.existing(this.collider, false);

    const body = this.body;
    body.setSize(GAME_CONFIG.PLAYER_WIDTH, GAME_CONFIG.PLAYER_HEIGHT);
    body.setMaxVelocity(GAME_CONFIG.MAX_CONVEYOR_SPEED_X, GAME_CONFIG.MAX_FALL_SPEED);
    body.setAllowGravity(true);

    this.trailGfx = scene.add.graphics().setDepth(18);
    this.gfx = scene.add.graphics();
    this.visual = scene.add.container(x, y, [this.gfx]).setDepth(20);

    this.redraw(0);
  }

  public get body(): Phaser.Physics.Arcade.Body {
    return this.collider.body as Phaser.Physics.Arcade.Body;
  }

  public setInvincibleVisual(active: boolean): void {
    this.invincibleVisual = active;
  }

  public setAirFlipCharge(charged: boolean): void {
    this.airFlipCharged = charged;
  }

  public clearTrail(): void {
    this.trail.length = 0;
    this.trailGfx.clear();
  }

  public onFlip(newGravityDir: GravityDir): void {
    this.gravityDir = newGravityDir;
    // 翻转瞬间的纵向拉伸弹性形变
    this.scaleX = 0.78;
    this.scaleY = 1.26;
  }

  public onLand(): void {
    // 落地瞬间的横向压扁缓冲形变
    this.scaleX = 1.22;
    this.scaleY = 0.8;
  }

  public setDead(dead: boolean): void {
    this.visual.setVisible(!dead);
    if (dead) {
      this.trail.length = 0;
      this.trailGfx.clear();
    }
  }

  public sync(dt: number, isGrounded: boolean, isMoving = true): void {
    this.runPhase += dt * (isMoving ? 15 : 6);

    // 弹性恢复
    const spring = Math.min(1, dt * 16);
    this.scaleX += (this.targetScaleX - this.scaleX) * spring;
    this.scaleY += (this.targetScaleY - this.scaleY) * spring;

    // 空中高速下落时轻微拉伸
    const vyNorm = Math.min(1, Math.abs(this.body.velocity.y) / GAME_CONFIG.MAX_FALL_SPEED);
    const dynamicScaleX = this.scaleX * (1 - vyNorm * 0.09) * ROBOT_VISUAL_SCALE;
    const dynamicScaleY = this.scaleY * (1 + vyNorm * 0.11) * ROBOT_VISUAL_SCALE;

    // 眨眼计时
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.isBlinking) {
        this.isBlinking = false;
        this.blinkTimer = 2.0 + Math.random() * 2.5;
      } else {
        this.isBlinking = true;
        this.blinkTimer = 0.11;
      }
    }

    const cx = this.body.center.x;
    const cy = this.body.center.y;
    // 视觉放大至 1.4× 后微调垂直偏移，让机器人双足与地面/天花板齐平贴合而不陷地
    const feetAlignOffset = -5.5 * this.gravityDir;
    const bob = isGrounded && isMoving ? Math.sin(this.runPhase) * 1.1 : 0;
    const visualY = cy + feetAlignOffset + bob * this.gravityDir;

    this.visual.setPosition(cx, visualY);
    this.visual.setScale(dynamicScaleX, dynamicScaleY);

    // 增强版移动拖尾（静止待机时不拖尾）
    this.trailTimer += dt;
    if (isMoving && this.trailTimer >= 0.018 && this.visual.visible) {
      this.trailTimer = 0;
      const accent = this.gravityDir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
      this.trail.push({ x: cx - 10, y: visualY, color: accent, alpha: 0.72 });
      if (this.trail.length > 16) {
        this.trail.shift();
      }
    }

    this.trailGfx.clear();
    for (let i = 0; i < this.trail.length; i++) {
      const s = this.trail[i];
      s.alpha = Math.max(0, s.alpha - dt * 2.3);
      if (s.alpha <= 0.01) continue;
      const progress = (i + 1) / Math.max(1, this.trail.length);
      const radius = 4 + progress * 11;
      // 外层青/粉霓虹拖尾
      this.trailGfx.fillStyle(s.color, s.alpha * 0.42);
      this.trailGfx.fillCircle(s.x, s.y, radius);
      // 内核白色高光拖尾
      this.trailGfx.fillStyle(0xffffff, s.alpha * 0.32);
      this.trailGfx.fillCircle(s.x, s.y, radius * 0.45);
    }

    this.redraw(this.body.velocity.y);
  }

  private redraw(vy: number): void {
    const g = this.gfx;
    g.clear();

    const dir = this.gravityDir; // 1 = 重力向下(青色), -1 = 重力向上(粉色)
    const accent = dir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
    const bodyFill = dir === 1 ? 0x0d2b3b : 0x36102d;
    const secondary = dir === 1 ? PALETTE.NEON_MAGENTA : PALETTE.NEON_CYAN;

    // 外层霓虹光晕
    g.fillStyle(accent, 0.22);
    g.fillCircle(0, 0, 22);

    // 无敌模式金色护盾环
    if (this.invincibleVisual) {
      g.lineStyle(2, PALETTE.NEON_AMBER, 0.95);
      g.strokeCircle(0, 0, 23);
    }

    // 空中翻转充能环就绪光环（穿过第 3 章充能环后显示）
    if (this.airFlipCharged) {
      const chargePulse = 0.75 + 0.25 * Math.sin(this.runPhase * 2.2);
      g.lineStyle(2.6, 0x00f5d4, 0.95 * chargePulse);
      g.strokeCircle(0, 0, 25);
      g.lineStyle(1.4, 0xffd166, 0.9 * chargePulse);
      g.strokeCircle(0, 0, 28);
    }

    // 头顶小天线（位于背离重力的一侧）
    const topY = -14 * dir;
    const tipY = -20 * dir;
    g.lineStyle(2, 0xffffff, 0.9);
    g.beginPath();
    g.moveTo(-3, topY);
    g.lineTo(-5, tipY);
    g.strokePath();
    g.fillStyle(accent, 1);
    g.fillCircle(-5, tipY, 3);
    g.lineStyle(1, 0xffffff, 0.95);
    g.strokeCircle(-5, tipY, 3);

    // 底部推进磁浮足（贴近重力方向一侧）
    const footY = 13.5 * dir;
    const wheelPulse = 0.7 + 0.3 * Math.sin(this.runPhase * 1.2);
    g.fillStyle(accent, 0.9 * wheelPulse);
    g.fillRoundedRect(-9, footY - 2, 18, 4, 2);

    // 圆润机身主体（重力向下青色调，向上粉色调）
    g.fillStyle(bodyFill, 1);
    g.fillRoundedRect(-15, -14, 30, 28, 10);

    // 内层青/粉霓虹描边
    g.lineStyle(3.2, accent, 0.95);
    g.strokeRoundedRect(-15, -14, 30, 28, 10);

    // 外层清晰纯白描边（提升深色实验室背景辨识度）
    g.lineStyle(1.6, 0xffffff, 0.98);
    g.strokeRoundedRect(-16, -15, 32, 30, 11);

    // 面罩护目镜（略微偏向右前方，体现向右冲刺）
    g.fillStyle(0x050a14, 0.96);
    g.fillRoundedRect(-7, -8, 19, 14, 5);
    g.lineStyle(1.1, accent, 0.65);
    g.strokeRoundedRect(-7, -8, 19, 14, 5);

    // 灵动双眼：随重力方向与垂直速度轻微偏移
    const vyShift = Phaser.Math.Clamp(vy / 500, -1.8, 1.8);
    const eyeY = -1 + dir * 1.2 + vyShift;
    const eyeH = this.isBlinking ? 1.2 : 5.2;

    g.fillStyle(accent, 1);
    g.fillRoundedRect(-2.5, eyeY - eyeH / 2, 4.2, eyeH, 2);
    g.fillRoundedRect(5.2, eyeY - eyeH / 2, 4.2, eyeH, 2);

    // 眼睛高光点
    if (!this.isBlinking) {
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(-0.2, eyeY - 1.3, 1.1);
      g.fillCircle(7.5, eyeY - 1.3, 1.1);
    }

    // 背面推进喷口指示灯
    g.fillStyle(secondary, 0.9);
    g.fillRoundedRect(-16.5, -4, 3, 8, 1.5);

    // 重力方向小箭头指示器：
    // 重力向下(+1)时在机器人上方空旷处显示青色向下箭头 ▼；
    // 重力向上(-1)时在机器人下方空旷处显示粉色向上箭头 ▲，永不被地板/天花板遮挡
    const arrowBob = Math.sin(this.runPhase * 0.7) * 1.6 * dir;
    const arrowBaseY = -25 * dir + arrowBob;
    const arrowTipY = arrowBaseY + 6.5 * dir;

    g.fillStyle(accent, 0.96);
    g.fillTriangle(-5.5, arrowBaseY, 5.5, arrowBaseY, 0, arrowTipY);
    g.lineStyle(1.2, 0xffffff, 0.95);
    g.strokeTriangle(-5.5, arrowBaseY, 5.5, arrowBaseY, 0, arrowTipY);
  }

  public destroy(): void {
    this.trailGfx.destroy();
    this.visual.destroy(true);
    this.collider.destroy();
  }
}
