import Phaser from 'phaser';

/**
 * 自适应高清内部渲染倍率：
 * - 普通 1x 桌面屏使用 1.5×（1920×1080 缓冲区），兼顾锐利度与高帧率；
 * - Retina / 高分屏使用 2×（2560×1440 缓冲区）。
 * 所有逻辑坐标与物理计算仍保持 1280×720。
 */
export const RENDER_SCALE =
  typeof window !== 'undefined'
    ? Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2)
    : 2;

export const DEFAULT_FONT_FAMILY =
  "'PingFang SC', 'Microsoft YaHei', 'Segoe UI', 'Hiragino Sans GB', system-ui, sans-serif";

let textPatched = false;

/**
 * 为全局 Phaser.Text 注入高分屏 resolution 与清晰无衬线字体默认配置
 */
export function installCrispTextDefaults(): void {
  if (textPatched) return;
  textPatched = true;

  const factoryProto = Phaser.GameObjects.GameObjectFactory.prototype;
  const originalText = factoryProto.text;

  factoryProto.text = function (
    this: Phaser.GameObjects.GameObjectFactory,
    x: number,
    y: number,
    text: string | string[],
    style?: Phaser.Types.GameObjects.Text.TextStyle
  ): Phaser.GameObjects.Text {
    const mergedStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: DEFAULT_FONT_FAMILY,
      resolution: RENDER_SCALE,
      ...style,
    };
    return originalText.call(this, x, y, text, mergedStyle);
  };
}

/**
 * 非滚动场景（主菜单 / 选关界面）应用高清镜头映射
 */
export function applyHiDpiCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
}
