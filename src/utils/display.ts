import Phaser from 'phaser';

/**
 * 2× 高清内部渲染倍率（2560×1440 缓冲区），逻辑坐标仍保持 1280×720。
 * 保证在桌面 1080p/2K/4K/Retina 屏幕与手机高分屏上文字与霓虹矢量线条均锐利清晰。
 */
export const RENDER_SCALE = 2;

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
 * 非滚动场景（主菜单 / 选关界面）应用 2× 高清镜头映射
 */
export function applyHiDpiCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);
}
