import {
  ConveyorDef,
  DoorDef,
  DroneDef,
  FluxRingDef,
  FragileFloorDef,
  GravityFieldDef,
  LaserDef,
  MovingPlatformDef,
  PhaseBlockDef,
  PortalDef,
  SwitchDef,
} from '../levels/types';

export interface PixelRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const LASER_BEAM_THICKNESS = 14;
export const LASER_WARN_WINDOW = 0.35;
export const PHASE_WARN_WINDOW = 0.35;
export const DEFAULT_DOOR_SPEED_TILES = 12;
export const DRONE_HITBOX_SIZE = 24;
export const PORTAL_HITBOX_W = 34;
export const PORTAL_HITBOX_H = 72;
export const FLUX_RING_HITBOX_SIZE = 54;

export function rectsIntersect(a: PixelRect, b: PixelRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * 判定激光在指定关卡时间是否处于激活杀伤态（Phaser 与无头模拟器共用）
 */
export function isLaserActive(def: LaserDef, timeSec: number): boolean {
  if (def.mode === 'static') return true;
  const onDur = def.onDuration ?? 1.2;
  const offDur = def.offDuration ?? 1.2;
  const phase = def.phaseOffset ?? 0;
  const period = onDur + offDur;
  const t = (((timeSec + phase) % period) + period) % period;
  return t < onDur;
}

/**
 * 返回闪烁激光即将开启前的预警强度（0~1），方便玩家提前读秒
 */
export function getLaserWarningRatio(def: LaserDef, timeSec: number): number {
  if (def.mode === 'static') return 0;
  const onDur = def.onDuration ?? 1.2;
  const offDur = def.offDuration ?? 1.2;
  const phase = def.phaseOffset ?? 0;
  const period = onDur + offDur;
  const t = (((timeSec + phase) % period) + period) % period;
  if (t < onDur) return 0;
  const remaining = period - t;
  if (remaining > LASER_WARN_WINDOW) return 0;
  return 1 - remaining / LASER_WARN_WINDOW;
}

export function getLaserHitbox(def: LaserDef, tileSize: number): PixelRect {
  const half = LASER_BEAM_THICKNESS / 2;
  if (def.orientation === 'vertical') {
    const cx = (def.col + 0.5) * tileSize;
    return {
      left: cx - half,
      right: cx + half,
      top: def.row * tileSize + 4,
      bottom: (def.row + def.length) * tileSize - 4,
    };
  }
  const cy = (def.row + 0.5) * tileSize;
  return {
    left: def.col * tileSize + 4,
    right: (def.col + def.length) * tileSize - 4,
    top: cy - half,
    bottom: cy + half,
  };
}

export function getSwitchHitbox(def: SwitchDef, tileSize: number): PixelRect {
  const side = def.side ?? 'floor';
  const left = def.col * tileSize + 2;
  const right = (def.col + 1) * tileSize - 2;
  if (side === 'ceiling') {
    return {
      left,
      right,
      top: def.row * tileSize,
      bottom: def.row * tileSize + 22,
    };
  }
  return {
    left,
    right,
    top: (def.row + 1) * tileSize - 22,
    bottom: (def.row + 1) * tileSize,
  };
}

export function getDoorOpenDistanceTiles(def: DoorDef): number {
  const dx = def.openOffsetCols ?? 0;
  const dy = def.openOffsetRows ?? -def.h;
  return Math.max(0.5, Math.hypot(dx, dy));
}

export function getDoorProgressRate(def: DoorDef): number {
  const speedTiles = def.speed ?? DEFAULT_DOOR_SPEED_TILES;
  return speedTiles / getDoorOpenDistanceTiles(def);
}

export function getDoorRect(def: DoorDef, openProgress: number, tileSize: number): PixelRect {
  const p = Math.max(0, Math.min(1, openProgress));
  const offCols = (def.openOffsetCols ?? 0) * p;
  const offRows = (def.openOffsetRows ?? -def.h) * p;
  const left = (def.col + offCols) * tileSize;
  const top = (def.row + offRows) * tileSize;
  return {
    left,
    right: left + def.w * tileSize,
    top,
    bottom: top + def.h * tileSize,
  };
}

export function getGravityFieldRect(def: GravityFieldDef, tileSize: number): PixelRect {
  return {
    left: def.col * tileSize + 4,
    right: (def.col + def.w) * tileSize - 4,
    top: def.row * tileSize + 4,
    bottom: (def.row + def.h) * tileSize - 4,
  };
}

/**
 * 移动平台平滑往返位置计算（0 -> rangeCols -> 0 周期平滑缓动）
 */
export function getMovingPlatformRect(
  def: MovingPlatformDef,
  timeSec: number,
  tileSize: number
): PixelRect {
  const phase = def.phaseOffset ?? 0;
  const frac = 0.5 - 0.5 * Math.cos(timeSec * def.speed + phase);
  const offsetCols = def.axis === 'x' ? frac * def.rangeCols : 0;
  const offsetRows = def.axis === 'y' ? frac * def.rangeCols : 0;
  const left = (def.col + offsetCols) * tileSize;
  const top = (def.row + offsetRows) * tileSize;
  return {
    left,
    right: left + def.w * tileSize,
    top,
    bottom: top + def.h * tileSize,
  };
}

export function getConveyorRect(def: ConveyorDef, tileSize: number): PixelRect {
  return {
    left: def.col * tileSize,
    right: (def.col + def.w) * tileSize,
    top: def.row * tileSize,
    bottom: (def.row + def.h) * tileSize,
  };
}

export function getFragileFloorRect(def: FragileFloorDef, tileSize: number): PixelRect {
  return {
    left: def.col * tileSize,
    right: (def.col + def.w) * tileSize,
    top: def.row * tileSize,
    bottom: (def.row + def.h) * tileSize,
  };
}

/**
 * 巡逻无人机平滑垂直往返中心与碰撞盒
 */
export function getDroneCenter(
  def: DroneDef,
  timeSec: number,
  tileSize: number
): { x: number; y: number } {
  const phase = def.phaseOffset ?? 0;
  const frac = 0.5 - 0.5 * Math.cos(timeSec * def.speed + phase);
  return {
    x: (def.col + 0.5) * tileSize,
    y: (def.row + 0.5 + frac * def.rangeRows) * tileSize,
  };
}

export function getDroneHitbox(def: DroneDef, timeSec: number, tileSize: number): PixelRect {
  const c = getDroneCenter(def, timeSec, tileSize);
  const half = DRONE_HITBOX_SIZE / 2;
  return {
    left: c.x - half,
    right: c.x + half,
    top: c.y - half,
    bottom: c.y + half,
  };
}

/**
 * 判断玩家当前是否“踩”在某块平台/传送带/脆弱地板上（适配正反重力双面贴合）
 */
export function isPlayerStandingOnSurface(
  playerBox: PixelRect,
  surface: PixelRect,
  gravityDir: 1 | -1
): boolean {
  const horizOverlap = playerBox.right > surface.left + 2 && playerBox.left < surface.right - 2;
  if (!horizOverlap) return false;
  if (gravityDir === 1) {
    return Math.abs(playerBox.bottom - surface.top) <= 4;
  }
  return Math.abs(playerBox.top - surface.bottom) <= 4;
}

/**
 * 空间传送门入口碰撞盒与出口像素中心（Phaser 与无头模拟器共用）
 */
export function getPortalEntryHitbox(def: PortalDef, tileSize: number): PixelRect {
  const cx = def.entryCol * tileSize;
  const cy = def.entryRow * tileSize;
  return {
    left: cx - PORTAL_HITBOX_W / 2,
    right: cx + PORTAL_HITBOX_W / 2,
    top: cy - PORTAL_HITBOX_H / 2,
    bottom: cy + PORTAL_HITBOX_H / 2,
  };
}

export function getPortalExitCenter(
  def: PortalDef,
  tileSize: number
): { x: number; y: number } {
  return {
    x: def.exitCol * tileSize,
    y: def.exitRow * tileSize,
  };
}

/**
 * 相位虚实块矩形与当前实体状态（纯时间确定性函数）
 */
export function getPhaseBlockRect(def: PhaseBlockDef, tileSize: number): PixelRect {
  return {
    left: def.col * tileSize,
    right: (def.col + def.w) * tileSize,
    top: def.row * tileSize,
    bottom: (def.row + def.h) * tileSize,
  };
}

export function isPhaseBlockSolid(def: PhaseBlockDef, timeSec: number): boolean {
  const solidDur = def.solidDuration ?? 1.4;
  const ghostDur = def.ghostDuration ?? 1.4;
  const phase = def.phaseOffset ?? 0;
  const period = solidDur + ghostDur;
  const t = (((timeSec + phase) % period) + period) % period;
  return t < solidDur;
}

/**
 * 返回相位块的详细状态（是否实体、剩余时间占比、切换预警强度 0..1）
 */
export function getPhaseBlockStateInfo(
  def: PhaseBlockDef,
  timeSec: number
): { solid: boolean; remainRatio: number; warnRatio: number } {
  const solidDur = def.solidDuration ?? 1.4;
  const ghostDur = def.ghostDuration ?? 1.4;
  const phase = def.phaseOffset ?? 0;
  const period = solidDur + ghostDur;
  const t = (((timeSec + phase) % period) + period) % period;
  if (t < solidDur) {
    const remaining = solidDur - t;
    const warnRatio =
      remaining <= PHASE_WARN_WINDOW ? 1 - remaining / PHASE_WARN_WINDOW : 0;
    return { solid: true, remainRatio: remaining / solidDur, warnRatio };
  }
  const remaining = period - t;
  const warnRatio =
    remaining <= PHASE_WARN_WINDOW ? 1 - remaining / PHASE_WARN_WINDOW : 0;
  return { solid: false, remainRatio: remaining / ghostDur, warnRatio };
}

/**
 * 空中翻转充能环碰撞盒
 */
export function getFluxRingHitbox(def: FluxRingDef, tileSize: number): PixelRect {
  const cx = def.col * tileSize;
  const cy = def.row * tileSize;
  const half = FLUX_RING_HITBOX_SIZE / 2;
  return {
    left: cx - half,
    right: cx + half,
    top: cy - half,
    bottom: cy + half,
  };
}
