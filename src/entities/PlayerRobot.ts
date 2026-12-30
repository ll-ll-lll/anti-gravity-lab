import Phaser from 'phaser';
import { GravityDir } from '../levels/types';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';

interface TrailSample {
  x: number;
  y: number;
  color: number;
  alpha: number;
}

/**
 * 玩家小机器人实体：
 * - 使用精确的 28×28 Arcade Physics 碰撞盒
 * - 程序化绘制圆润可爱的霓虹实验室机器人，眼睛朝向、天线位置与轻微形变随重力方向与速度动态变化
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

  public onFlip(newGravityDir: GravityDir): void {
    this.gravityDir = newGravityDir;
    // 翻转瞬间的纵向拉伸弹性形变
    this.scaleX = 0.78;
    this.scaleY = 1.28;
  }

  public onLand(): void {
    // 落地瞬间的横向压扁缓冲形变
    this.scaleX = 1.24;
    this.scaleY = 0.78;
  }

  public setDead(dead: boolean): void {
    this.visual.setVisible(!dead);
    if (dead) {
      this.trail.length = 0;
      this.trailGfx.clear();
    }
  }

  public sync(dt: number, isGrounded: boolean): void {
    this.runPhase += dt * 15;

    // 弹性恢复
    const spring = Math.min(1, dt * 16);
    this.scaleX += (this.targetScaleX - this.scaleX) * spring;
    this.scaleY += (this.targetScaleY - this.scaleY) * spring;

    // 空中高速下落时轻微拉伸
    const vyNorm = Math.min(1, Math.abs(this.body.velocity.y) / GAME_CONFIG.MAX_FALL_SPEED);
    const dynamicScaleX = this.scaleX * (1 - vyNorm * 0.1);
    const dynamicScaleY = this.scaleY * (1 + vyNorm * 0.12);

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
    const bob = isGrounded ? Math.sin(this.runPhase) * 1.1 : 0;

    this.visual.setPosition(cx, cy + bob * this.gravityDir);
    this.visual.setScale(dynamicScaleX, dynamicScaleY);

    // 更新尾迹
    this.trailTimer += dt;
    if (this.trailTimer >= 0.022 && this.visual.visible) {
      this.trailTimer = 0;
      const accent = this.gravityDir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
      this.trail.push({ x: cx - 8, y: cy, color: accent, alpha: 0.45 });
      if (this.trail.length > 12) {
        this.trail.shift();
      }
    }

    this.trailGfx.clear();
    for (let i = 0; i < this.trail.length; i++) {
      const s = this.trail[i];
      s.alpha = Math.max(0, s.alpha - dt * 1.8);
      if (s.alpha <= 0.01) continue;
      const radius = 3 + (i / Math.max(1, this.trail.length)) * 7;
      this.trailGfx.fillStyle(s.color, s.alpha * 0.55);
      this.trailGfx.fillCircle(s.x, s.y, radius);
    }

    this.redraw(this.body.velocity.y);
  }

  private redraw(vy: number): void {
    const g = this.gfx;
    g.clear();

    const dir = this.gravityDir; // 1 = 正常重力(脚朝下), -1 = 反转重力(脚朝上)
    const accent = dir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
    const secondary = dir === 1 ? PALETTE.NEON_MAGENTA : PALETTE.NEON_CYAN;

    // 外层微光圈
    g.fillStyle(accent, 0.14);
    g.fillCircle(0, 0, 22);

    // 无敌模式金色护盾环
    if (this.invincibleVisual) {
      g.lineStyle(2.2, PALETTE.NEON_AMBER, 0.9);
      g.strokeCircle(0, 0, 23);
    }

    // 头顶小天线（随重力翻转到对应顶部）
    const topY = -15 * dir;
    const tipY = -22 * dir;
    g.lineStyle(2, accent, 0.9);
    g.beginPath();
    g.moveTo(-2, topY);
    g.lineTo(-4, tipY);
    g.strokePath();
    g.fillStyle(secondary, 1);
    g.fillCircle(-4, tipY, 3.2);

    // 底部推进磁浮足（贴近地面的一侧）
    const footY = 14 * dir;
    const wheelPulse = 0.65 + 0.35 * Math.sin(this.runPhase * 1.2);
    g.fillStyle(accent, 0.75 * wheelPulse);
    g.fillRoundedRect(-9, footY - 2, 18, 4, 2);

    // 圆润机身主体
    g.fillStyle(0x13223e, 1);
    g.fillRoundedRect(-15, -14, 30, 28, 10);

    // 机身霓虹外描边
    g.lineStyle(2.4, accent, 1);
    g.strokeRoundedRect(-15, -14, 30, 28, 10);

    // 面罩护目镜（略微偏向右前方，体现向右冲刺）
    g.fillStyle(0x050a14, 0.95);
    g.fillRoundedRect(-7, -8, 19, 14, 5);
    g.lineStyle(1, accent, 0.45);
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
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(-0.2, eyeY - 1.3, 1.1);
      g.fillCircle(7.5, eyeY - 1.3, 1.1);
    }

    // 背面推进喷口指示灯
    g.fillStyle(secondary, 0.85);
    g.fillRoundedRect(-16, -4, 3, 8, 1.5);
  }

  public destroy(): void {
    this.trailGfx.destroy();
    this.visual.destroy(true);
    this.collider.destroy();
  }
}
