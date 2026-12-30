import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { LabBackground } from '../entities/LabVisuals';
import { ALL_LEVELS } from '../levels';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { gameHudDom } from '../ui/GameHudDom';
import { applyHiDpiCamera } from '../utils/display';
import { getLevelRecord, getTotalStars } from '../utils/storage';
import { createNeonButton } from './uiHelpers';

export class MenuScene extends Phaser.Scene {
  private bg!: LabBackground;
  private demoRobot!: Phaser.GameObjects.Container;
  private demoGravity: 1 | -1 = 1;
  private flipDemoTimer = 0;
  private muteLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('MenuScene');
  }

  public create(): void {
    gameHudDom.unmountGameplay();
    this.scale.refresh();
    applyHiDpiCamera(this);
    const cx = GAME_CONFIG.WIDTH / 2;
    const cy = GAME_CONFIG.HEIGHT / 2;

    this.bg = new LabBackground(this, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT);
    this.bg.setGravityDir(1);

    // 实验室装饰扫描框
    const frame = this.add.graphics();
    frame.lineStyle(1.5, PALETTE.NEON_CYAN, 0.35);
    frame.strokeRoundedRect(36, 36, GAME_CONFIG.WIDTH - 72, GAME_CONFIG.HEIGHT - 72, 18);

    // 顶部状态栏
    const totalStars = getTotalStars();
    const maxStars = ALL_LEVELS.length * 3;
    this.add
      .text(72, 68, `SECTOR 01 // 反重力实验设施`, {
        fontSize: '14px',
        color: PALETTE.CSS_CYAN,
        letterSpacing: 2,
      })
      .setOrigin(0, 0.5);

    this.add
      .text(72, 94, `已收集星级: ★ ${totalStars} / ${maxStars}`, {
        fontSize: '14px',
        color: PALETTE.TEXT_MUTED,
      })
      .setOrigin(0, 0.5);

    // 静音开关
    this.createMuteButton(GAME_CONFIG.WIDTH - 130, 78);

    // 主标题（带霓虹发光层次）
    this.add
      .text(cx - 180, cy - 145, 'ANTI-GRAVITY LAB', {
        fontSize: '20px',
        fontStyle: 'bold',
        color: PALETTE.CSS_MAGENTA,
        letterSpacing: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(cx - 180, cy - 86, '反重力实验室', {
        fontSize: '64px',
        fontStyle: 'bold',
        color: PALETTE.TEXT_PRIMARY,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, PALETTE.CSS_CYAN, 18, false, true);

    this.add
      .text(
        cx - 180,
        cy - 18,
        '自动疾驰 · 着地翻转重力 · 收集能量核心冲向出口舱门',
        {
          fontSize: '18px',
          color: PALETTE.TEXT_MUTED,
        }
      )
      .setOrigin(0.5);

    // 自动定位到第一关未通关的关卡，若均未通关则为 1-01 重力校准
    const nextTarget =
      ALL_LEVELS.find((lvl) => !getLevelRecord(lvl.id)?.cleared) ?? ALL_LEVELS[0];
    const ctaLabel =
      nextTarget.id === '1-01'
        ? '▶ 开始实验（1-01 重力校准）'
        : `▶ 继续实验（${nextTarget.id} ${nextTarget.name}）`;

    // 按钮组
    createNeonButton(this, {
      x: cx - 180,
      y: cy + 72,
      width: 340,
      height: 58,
      label: ctaLabel,
      accent: PALETTE.NEON_CYAN,
      fontSize: '19px',
      onClick: () => {
        this.scene.start('GameScene', { levelId: nextTarget.id });
      },
    });

    createNeonButton(this, {
      x: cx - 180,
      y: cy + 148,
      width: 340,
      height: 52,
      label: '☰  选择关卡',
      accent: PALETTE.NEON_MAGENTA,
      fontSize: '18px',
      onClick: () => {
        this.scene.start('LevelSelectScene');
      },
    });

    // 右侧展示舱：动态展示圆润可爱机器人随重力翻转
    this.createPreviewChamber(cx + 310, cy + 20);

    // 底部操作说明
    this.add
      .text(
        cx,
        GAME_CONFIG.HEIGHT - 68,
        '操作：空格 / ↑ / 鼠标左键 / 触屏点按 翻转重力（仅着地可翻转 · 0.1s 预输入缓冲 · 0.25s 冷却）',
        {
          fontSize: '15px',
          color: PALETTE.TEXT_MUTED,
        }
      )
      .setOrigin(0.5);

    // 键盘回车 / 空格快速开始
    const startKey = () => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      this.scene.start('GameScene', { levelId: nextTarget.id });
    };
    this.input.keyboard?.once('keydown-ENTER', startKey);
    this.input.keyboard?.once('keydown-SPACE', startKey);
  }

  private createMuteButton(x: number, y: number): void {
    const bg = this.add.graphics();
    const redraw = () => {
      bg.clear();
      bg.fillStyle(PALETTE.BG_PANEL, 0.9);
      bg.fillRoundedRect(-64, -20, 128, 40, 8);
      bg.lineStyle(1.5, soundEngine.isMuted() ? PALETTE.NEON_MAGENTA : PALETTE.NEON_CYAN, 0.8);
      bg.strokeRoundedRect(-64, -20, 128, 40, 8);
    };
    redraw();

    this.muteLabel = this.add
      .text(0, 0, soundEngine.isMuted() ? '🔇 音效: 关' : '🔊 音效: 开', {
        fontSize: '15px',
        fontStyle: 'bold',
        color: PALETTE.TEXT_PRIMARY,
      })
      .setOrigin(0.5);

    const hit = this.add.rectangle(0, 0, 128, 40, 0xffffff, 0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      const muted = soundEngine.toggleMute();
      this.muteLabel.setText(muted ? '🔇 音效: 关' : '🔊 音效: 开');
      redraw();
    });

    this.add.container(x, y, [bg, this.muteLabel, hit]);
  }

  private createPreviewChamber(x: number, y: number): void {
    const chamber = this.add.graphics();
    chamber.fillStyle(0x091326, 0.9);
    chamber.fillRoundedRect(x - 140, y - 180, 280, 360, 16);
    chamber.lineStyle(2, PALETTE.NEON_CYAN, 0.7);
    chamber.strokeRoundedRect(x - 140, y - 180, 280, 360, 16);

    // 上下磁力导轨
    chamber.fillStyle(PALETTE.SOLID_FILL, 1);
    chamber.fillRect(x - 122, y - 156, 244, 18);
    chamber.fillRect(x - 122, y + 138, 244, 18);
    chamber.lineStyle(2, PALETTE.NEON_MAGENTA, 0.9);
    chamber.strokeRect(x - 122, y - 156, 244, 18);
    chamber.lineStyle(2, PALETTE.NEON_CYAN, 0.9);
    chamber.strokeRect(x - 122, y + 138, 244, 18);

    this.add
      .text(x, y - 196, 'UNIT-09 // GRAVITY PREVIEW', {
        fontSize: '12px',
        color: PALETTE.CSS_CYAN,
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    this.demoRobot = this.add.container(x, y + 95);
    this.drawDemoRobot(1);
  }

  private drawDemoRobot(dir: 1 | -1): void {
    this.demoRobot.removeAll(true);
    const g = this.add.graphics();
    const accent = dir === 1 ? PALETTE.NEON_CYAN : PALETTE.NEON_MAGENTA;
    const secondary = dir === 1 ? PALETTE.NEON_MAGENTA : PALETTE.NEON_CYAN;

    g.fillStyle(accent, 0.16);
    g.fillCircle(0, 0, 44);

    // 天线
    g.lineStyle(3, accent, 1);
    g.lineBetween(-4, -26 * dir, -8, -42 * dir);
    g.fillStyle(secondary, 1);
    g.fillCircle(-8, -42 * dir, 6);

    // 机身
    g.fillStyle(0x13223e, 1);
    g.fillRoundedRect(-28, -26, 56, 52, 18);
    g.lineStyle(3, accent, 1);
    g.strokeRoundedRect(-28, -26, 56, 52, 18);

    // 护目镜与眼睛
    g.fillStyle(0x050a14, 1);
    g.fillRoundedRect(-14, -14, 34, 24, 9);
    g.fillStyle(accent, 1);
    g.fillRoundedRect(-4, -6 + dir * 2, 7, 11, 3);
    g.fillRoundedRect(10, -6 + dir * 2, 7, 11, 3);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(0, -8 + dir * 2, 2);
    g.fillCircle(14, -8 + dir * 2, 2);

    this.demoRobot.add(g);
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.bg.update(dt, 0);

    this.flipDemoTimer += dt;
    if (this.flipDemoTimer >= 2.2) {
      this.flipDemoTimer = 0;
      this.demoGravity = this.demoGravity === 1 ? -1 : 1;
      this.bg.setGravityDir(this.demoGravity);
      this.drawDemoRobot(this.demoGravity);

      const targetY =
        GAME_CONFIG.HEIGHT / 2 + 20 + (this.demoGravity === 1 ? 95 : -95);
      this.tweens.add({
        targets: this.demoRobot,
        y: targetY,
        scaleX: { from: 0.82, to: 1 },
        scaleY: { from: 1.24, to: 1 },
        duration: 320,
        ease: 'Cubic.InOut',
      });
    }
  }
}
