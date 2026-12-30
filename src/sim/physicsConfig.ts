/**
 * 共享物理与游戏常量配置
 * Phaser 运行时（GameScene）与 Node 无头验证器（simulator）共用同一套参数，确保模拟与实机一致。
 */
export const GAME_CONFIG = {
  /** 逻辑分辨率（16:9） */
  WIDTH: 1280,
  HEIGHT: 720,

  /** 统一网格尺寸（px） */
  TILE_SIZE: 40,

  /** 玩家碰撞盒尺寸（px），略小于 40×40 网格，保证窄通道流畅通过 */
  PLAYER_WIDTH: 28,
  PLAYER_HEIGHT: 28,

  /** 自动向右移动速度（px/s） */
  BASE_SPEED_X: 290,

  /** 传送带叠加后的最低合法水平速度（禁止停下或倒退） */
  MIN_CONVEYOR_SPEED_X: 150,
  MAX_CONVEYOR_SPEED_X: 460,

  /** 利落跟手的重力加速度（px/s²）与最大下落速度（px/s） */
  GRAVITY_Y: 2600,
  MAX_FALL_SPEED: 980,

  /** 翻转瞬间的小幅脱离初速度（px/s），消除起跳粘滞感 */
  FLIP_INITIAL_VY: 150,

  /** 翻转冷却时间（s）、预输入缓冲时间（s）与离地土狼宽容时间（s） */
  FLIP_COOLDOWN: 0.25,
  FLIP_BUFFER: 0.16,
  COYOTE_TIME: 0.085,

  /** 死亡后自动重开延迟（ms，要求 <= 500ms） */
  DEATH_RESTART_DELAY_MS: 420,

  /** 脆弱地板站立碎裂时间（s） */
  FRAGILE_BREAK_DELAY: 0.8,

  /** 尖刺碰撞盒宽/高（px），略做宽容裁切以提升手感 */
  SPIKE_HITBOX_W: 24,
  SPIKE_HITBOX_H: 20,

  /** 无头物理模拟固定时间步长（60Hz） */
  SIM_FIXED_DT: 1 / 60,
} as const;

export const PALETTE = {
  BG_DEEP: 0x060b16,
  BG_PANEL: 0x0d1629,
  GRID_LINE: 0x152847,
  SOLID_FILL: 0x111e38,
  SOLID_INNER: 0x182b4f,
  NEON_CYAN: 0x00f5d4,
  NEON_MAGENTA: 0xff2a85,
  NEON_AMBER: 0xffc857,
  NEON_VIOLET: 0x8b5cf6,
  TEXT_PRIMARY: '#eaf6ff',
  TEXT_MUTED: '#87a2c4',
  CSS_CYAN: '#00f5d4',
  CSS_MAGENTA: '#ff2a85',
  CSS_AMBER: '#ffc857',
} as const;
