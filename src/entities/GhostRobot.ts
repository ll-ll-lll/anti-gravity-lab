import Phaser from 'phaser';
import { LevelData } from '../levels/types';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import {
  CompiledLevelGeometry,
  compileLevelGeometry,
  createInitialSimState,
  SimState,
  stepSimFrame,
} from '../sim/simulator';

interface GhostTrailPt {
  x: number;
  y: number;
  alpha: number;
}

/**
 * 个人最佳幽灵残影（Ghost Replay）：
 * 使用无头物理模拟器逐帧回放玩家历史最快通关时的翻转序列，
 * 以半透明全息轮廓与金色光痕与玩家同场竞速。
 */
export class GhostRobot {
  private readonly geom: CompiledLevelGeometry;
  private readonly flipTimes: number[];
  private state: SimState;
  private flipIdx = 0;
  private bufferTimer = 0;

  private readonly trailGfx: Phaser.GameObjects.Graphics;
  private readonly bodyGfx: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly trail: GhostTrailPt[] = [];
  private trailAccum = 0;
  private active = true;

  constructor(scene: Phaser.Scene, level: LevelData, bestFlipTimes: number[]) {
    this.geom = compileLevelGeometry(level);
    this.flipTimes = bestFlipTimes.slice().sort((a, b) => a - b);
    this.state = createInitialSimState(level);

    this.trailGfx = scene.add.graphics().setDepth(16);
    this.bodyGfx = scene.add.graphics().setDepth(17);
    this.label = scene.add
      .text(this.state.x, this.state.y - 34, 'BEST', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffe082',
      })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setDepth(17);

    this.render(0);
  }

  public step(dt: number): void {
    if (!this.active || !this.state.alive || this.state.cleared) return;

    while (this.flipIdx < this.flipTimes.length && this.state.time >= this.flipTimes[this.flipIdx] - 0.008) {
      this.bufferTimer = GAME_CONFIG.FLIP_BUFFER;
      this.flipIdx++;
    }

    const canFlip = (this.state.grounded || this.state.hasAirFlip) && this.state.cooldown <= 0;
    const doFlip = this.bufferTimer > 0 && canFlip;
    if (doFlip) {
      this.bufferTimer = 0;
    } else {
      this.bufferTimer = Math.max(0, this.bufferTimer - dt);
    }

    const prevX = this.state.x;
    this.state = stepSimFrame(this.geom, this.state, doFlip, dt);

    // 传送门瞬移时清空残影拖尾避免拉丝
    if (Math.abs(this.state.x - prevX) > 80) {
      this.trail.length = 0;
    }

    if (!this.state.alive || this.state.cleared) {
      this.active = false;
      this.bodyGfx.clear();
      this.label.setVisible(false);
    }
  }

  public render(dt: number): void {
    this.trailAccum += dt;
    const feetOffset = -5.5 * this.state.gravityDir;
    const vy = this.state.y + feetOffset;

    if (this.active && this.trailAccum >= 0.024) {
      this.trailAccum = 0;
      this.trail.push({ x: this.state.x - 8, y: vy, alpha: 0.45 });
      if (this.trail.length > 12) this.trail.shift();
    }

    this.trailGfx.clear();
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      p.alpha = Math.max(0, p.alpha - dt * 1.9);
      if (p.alpha <= 0.01) continue;
      const r = 4 + ((i + 1) / Math.max(1, this.trail.length)) * 8;
      this.trailGfx.fillStyle(PALETTE.NEON_AMBER, p.alpha * 0.35);
      this.trailGfx.fillCircle(p.x, p.y, r);
    }

    if (!this.active) return;

    const g = this.bodyGfx;
    g.clear();

    const x = this.state.x;
    const y = vy;
    const dir = this.state.gravityDir;
    const scale = 1.4;
    const w = 30 * scale;
    const h = 28 * scale;

    // 全息半透明轮廓机身
    g.fillStyle(PALETTE.NEON_AMBER, 0.14);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 12);
    g.lineStyle(2, PALETTE.NEON_AMBER, 0.65);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 12);

    // 全息双眼
    g.fillStyle(0xfff4c2, 0.72);
    g.fillRoundedRect(x - 2, y - 4 + dir * 2, 5, 7, 2);
    g.fillRoundedRect(x + 8, y - 4 + dir * 2, 5, 7, 2);

    this.label.setPosition(x, y - 28 * dir);
  }

  public destroy(): void {
    this.trailGfx.destroy();
    this.bodyGfx.destroy();
    this.label.destroy();
  }
}
