import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { EndlessScene } from './scenes/EndlessScene';
import { GameScene } from './scenes/GameScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { MenuScene } from './scenes/MenuScene';
import { GAME_CONFIG, PALETTE } from './sim/physicsConfig';
import { installCrispTextDefaults, RENDER_SCALE } from './utils/display';

installCrispTextDefaults();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: GAME_CONFIG.WIDTH * RENDER_SCALE,
  height: GAME_CONFIG.HEIGHT * RENDER_SCALE,
  backgroundColor: PALETTE.BG_DEEP,
  render: {
    antialias: true,
    antialiasGL: true,
    roundPixels: false,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_CONFIG.WIDTH * RENDER_SCALE,
    height: GAME_CONFIG.HEIGHT * RENDER_SCALE,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      fps: 60,
      debug: false,
    },
  },
  input: {
    activePointers: 2,
  },
  scene: [BootScene, MenuScene, LevelSelectScene, GameScene, EndlessScene],
};

const game = new Phaser.Game(config);

const refreshScale = () => {
  window.requestAnimationFrame(() => {
    game.scale.refresh();
  });
};

window.addEventListener('resize', refreshScale);
window.addEventListener('orientationchange', () => {
  setTimeout(refreshScale, 120);
});
document.addEventListener('fullscreenchange', refreshScale);
document.addEventListener('webkitfullscreenchange', refreshScale);
window.addEventListener('agl-fullscreen-change', refreshScale);
window.addEventListener('agl-hud-layout-change', refreshScale);
