import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { PALETTE } from '../sim/physicsConfig';

export interface NeonButtonOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  accent?: number;
  fontSize?: string;
  onClick: () => void;
}

/**
 * 创建统一风格的霓虹科幻按钮（支持鼠标悬停与移动端触屏）
 */
export function createNeonButton(
  scene: Phaser.Scene,
  opts: NeonButtonOptions
): Phaser.GameObjects.Container {
  const accent = opts.accent ?? PALETTE.NEON_CYAN;
  const { width: w, height: h } = opts;

  const bg = scene.add.graphics();
  const draw = (hovered: boolean, pressed: boolean) => {
    bg.clear();
    const fillAlpha = pressed ? 0.32 : hovered ? 0.2 : 0.1;
    bg.fillStyle(PALETTE.BG_PANEL, 0.92);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    bg.fillStyle(accent, fillAlpha);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    bg.lineStyle(hovered ? 2.5 : 1.8, accent, hovered ? 1 : 0.8);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
  };
  draw(false, false);

  const text = scene.add
    .text(0, 0, opts.label, {
      fontSize: opts.fontSize ?? '20px',
      fontStyle: 'bold',
      color: PALETTE.TEXT_PRIMARY,
      letterSpacing: 1,
    })
    .setOrigin(0.5);

  const hit = scene.add
    .rectangle(0, 0, w, h, 0xffffff, 0)
    .setInteractive({ useHandCursor: true });

  const container = scene.add.container(opts.x, opts.y, [bg, text, hit]);

  hit.on('pointerover', () => {
    draw(true, false);
    container.setScale(1.03);
  });

  hit.on('pointerout', () => {
    draw(false, false);
    container.setScale(1);
  });

  hit.on('pointerdown', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    soundEngine.unlock();
    draw(true, true);
    container.setScale(0.98);
  });

  hit.on('pointerup', (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    draw(true, false);
    container.setScale(1.03);
    soundEngine.playUiClick();
    opts.onClick();
  });

  return container;
}
