import Phaser from 'phaser';
import { GAME_CONFIG } from '../sim/physicsConfig';

interface SpeedStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

/**
 * 动态速度线特效层（在高速加速带或无尽模式高倍率提速时于画面边缘流过）
 */
export class SpeedLinesOverlay {
  public readonly gfx: Phaser.GameObjects.Graphics;
  private readonly streaks: SpeedStreak[] = [];
  private intensity = 0;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(40);
    for (let i = 0; i < 18; i++) {
      // 集中在屏幕上下边缘带，绝不遮挡中间跑道视野
      const topBand = i % 2 === 0;
      const y = topBand ? 24 + Math.random() * 140 : GAME_CONFIG.HEIGHT - 24 - Math.random() * 140;
      this.streaks.push({
        x: Math.random() * GAME_CONFIG.WIDTH,
        y,
        len: 70 + Math.random() * 120,
        speed: 900 + Math.random() * 700,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
  }

  public update(dt: number, viewX: number, viewY: number, targetIntensity: number, accentColor: number): void {
    this.intensity += (targetIntensity - this.intensity) * Math.min(1, dt * 8);
    this.gfx.setPosition(viewX, viewY);
    this.gfx.clear();

    if (this.intensity <= 0.02) return;

    for (const s of this.streaks) {
      s.x -= s.speed * (0.6 + this.intensity) * dt;
      if (s.x + s.len < -40) {
        s.x = GAME_CONFIG.WIDTH + 40 + Math.random() * 120;
      }
      this.gfx.lineStyle(2, accentColor, s.alpha * this.intensity * 0.75);
      this.gfx.lineBetween(s.x, s.y, s.x + s.len, s.y);
      this.gfx.lineStyle(1, 0xffffff, s.alpha * this.intensity * 0.45);
      this.gfx.lineBetween(s.x + 8, s.y, s.x + s.len * 0.55, s.y);
    }
  }

  public destroy(): void {
    this.gfx.destroy();
  }
}
