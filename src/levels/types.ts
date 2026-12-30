import { GAME_CONFIG } from '../sim/physicsConfig';

export type GravityDir = 1 | -1;

export interface SolidRect {
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface SpikeDef {
  col: number;
  row: number;
  dir: 'up' | 'down';
  /** 连续尖刺格数，默认为 1 */
  count?: number;
}

export interface CoreDef {
  id: string;
  col: number;
  row: number;
}

export interface LaserDef {
  id: string;
  col: number;
  row: number;
  orientation: 'vertical' | 'horizontal';
  length: number;
  mode: 'static' | 'blink';
  onDuration?: number;
  offDuration?: number;
  phaseOffset?: number;
}

export interface SwitchDef {
  id: string;
  col: number;
  row: number;
  targetDoorId: string;
  mode: 'permanent' | 'timed';
  duration?: number;
  /** 安装面：floor（默认贴底）或 ceiling（贴顶） */
  side?: 'floor' | 'ceiling';
}

export interface DoorDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  openOffsetCols?: number;
  openOffsetRows?: number;
  /** 开关门速度（格/秒，默认 12） */
  speed?: number;
}

export interface GravityFieldDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface MovingPlatformDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  axis: 'x' | 'y';
  rangeCols: number;
  speed: number;
  phaseOffset?: number;
}

export interface ConveyorDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  /** 叠加在基础水平速度上的差值（正值加速，负值小幅减速） */
  speedDelta: number;
}

export interface DroneDef {
  id: string;
  col: number;
  row: number;
  rangeRows: number;
  speed: number;
  phaseOffset?: number;
}

export interface FragileFloorDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  breakDelay?: number;
}

export interface PortalDef {
  id: string;
  entryCol: number;
  entryRow: number;
  exitCol: number;
  exitRow: number;
  /** 传送瞬间是否同步翻转重力，默认 false */
  flipGravity?: boolean;
  /** 配对视觉色调，默认 cyan */
  color?: 'cyan' | 'amber' | 'violet';
}

export interface PhaseBlockDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  /** 实体持续秒数，默认 1.4 */
  solidDuration?: number;
  /** 虚化持续秒数，默认 1.4 */
  ghostDuration?: number;
  /** 初始相位偏移（秒），默认 0 */
  phaseOffset?: number;
  /** 节拍通道组（A=炽红，B=电青） */
  group?: 'A' | 'B';
}

export interface FluxRingDef {
  id: string;
  col: number;
  row: number;
}

export interface LevelSpawn {
  col: number;
  row: number;
  gravityDir?: GravityDir;
}

export interface LevelGoal {
  col: number;
  row: number;
  w?: number;
  h?: number;
}

export interface LevelData {
  id: string;
  chapter: number;
  index: number;
  name: string;
  subtitle?: string;
  tileSize: number;
  widthCols: number;
  heightRows: number;
  /** 三星评价的目标通关时间（秒） */
  targetTime: number;
  spawn: LevelSpawn;
  goal: LevelGoal;
  solids: SolidRect[];
  spikes: SpikeDef[];
  cores: CoreDef[];
  lasers?: LaserDef[];
  switches?: SwitchDef[];
  doors?: DoorDef[];
  gravityFields?: GravityFieldDef[];
  movingPlatforms?: MovingPlatformDef[];
  conveyors?: ConveyorDef[];
  drones?: DroneDef[];
  fragileFloors?: FragileFloorDef[];
  portals?: PortalDef[];
  phaseBlocks?: PhaseBlockDef[];
  fluxRings?: FluxRingDef[];
}

export interface ChapterMeta {
  chapter: number;
  title: string;
  subtitle: string;
  accentColor: string;
}

export const CHAPTER_META: readonly ChapterMeta[] = [
  {
    chapter: 1,
    title: '第 1 章 · 重力校准区',
    subtitle: '基础翻转、激光墙、开关闸门与反重力场',
    accentColor: '#00f5d4',
  },
  {
    chapter: 2,
    title: '第 2 章 · 工业传导工坊',
    subtitle: '传送带、悬浮升降机、脆弱晶格地板与巡逻无人机',
    accentColor: '#ffb703',
  },
  {
    chapter: 3,
    title: '第 3 章 · 极限反应堆',
    subtitle: '空间传送门、相位虚实块、空中充能环与全机关高压终极试炼',
    accentColor: '#ff4d6d',
  },
] as const;

export function validateLevelData(raw: unknown, sourceLabel = 'level'): LevelData {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`[${sourceLabel}] 关卡数据必须为 JSON 对象`);
  }
  const d = raw as Record<string, unknown>;
  const reqStr = (k: string) => {
    if (typeof d[k] !== 'string' || d[k].trim() === '') {
      throw new Error(`[${sourceLabel}] 缺少有效字符串字段 "${k}"`);
    }
    return d[k] as string;
  };
  const reqPosNum = (k: string) => {
    if (typeof d[k] !== 'number' || !Number.isFinite(d[k]) || d[k] <= 0) {
      throw new Error(`[${sourceLabel}] 字段 "${k}" 必须为正数`);
    }
    return d[k] as number;
  };

  const id = reqStr('id');
  const chapter = reqPosNum('chapter');
  const index = reqPosNum('index');
  const name = reqStr('name');
  const tileSize = reqPosNum('tileSize');
  const widthCols = reqPosNum('widthCols');
  const heightRows = reqPosNum('heightRows');
  const targetTime = reqPosNum('targetTime');

  if (tileSize !== GAME_CONFIG.TILE_SIZE) {
    throw new Error(`[${sourceLabel}] tileSize 必须为 ${GAME_CONFIG.TILE_SIZE}，当前为 ${tileSize}`);
  }

  const spawn = d.spawn as LevelSpawn | undefined;
  if (!spawn || typeof spawn.col !== 'number' || typeof spawn.row !== 'number') {
    throw new Error(`[${sourceLabel}] spawn 坐标无效`);
  }
  if (spawn.gravityDir !== undefined && spawn.gravityDir !== 1 && spawn.gravityDir !== -1) {
    throw new Error(`[${sourceLabel}] spawn.gravityDir 只能为 1 或 -1`);
  }

  const goal = d.goal as LevelGoal | undefined;
  if (!goal || typeof goal.col !== 'number' || typeof goal.row !== 'number') {
    throw new Error(`[${sourceLabel}] goal 坐标无效`);
  }

  if (!Array.isArray(d.solids) || d.solids.length === 0) {
    throw new Error(`[${sourceLabel}] solids 不能为空`);
  }
  for (const s of d.solids as SolidRect[]) {
    if (
      typeof s.col !== 'number' ||
      typeof s.row !== 'number' ||
      typeof s.w !== 'number' ||
      typeof s.h !== 'number' ||
      s.w <= 0 ||
      s.h <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 solid 矩形定义`);
    }
  }

  if (!Array.isArray(d.spikes)) {
    throw new Error(`[${sourceLabel}] spikes 必须为数组`);
  }
  for (const sp of d.spikes as SpikeDef[]) {
    if (
      typeof sp.col !== 'number' ||
      typeof sp.row !== 'number' ||
      (sp.dir !== 'up' && sp.dir !== 'down')
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 spike 定义`);
    }
  }

  if (!Array.isArray(d.cores) || d.cores.length !== 3) {
    throw new Error(
      `[${sourceLabel}] 每关必须包含恰好 3 个能量核心（当前 ${Array.isArray(d.cores) ? d.cores.length : 0} 个）`
    );
  }
  const coreIds = new Set<string>();
  for (const c of d.cores as CoreDef[]) {
    if (typeof c.id !== 'string' || typeof c.col !== 'number' || typeof c.row !== 'number') {
      throw new Error(`[${sourceLabel}] 存在非法 core 定义`);
    }
    if (coreIds.has(c.id)) {
      throw new Error(`[${sourceLabel}] core id 重复: ${c.id}`);
    }
    coreIds.add(c.id);
  }

  const lasers = (d.lasers as LaserDef[] | undefined) ?? [];
  for (const l of lasers) {
    if (
      typeof l.id !== 'string' ||
      typeof l.col !== 'number' ||
      typeof l.row !== 'number' ||
      (l.orientation !== 'vertical' && l.orientation !== 'horizontal') ||
      typeof l.length !== 'number' ||
      l.length <= 0 ||
      (l.mode !== 'static' && l.mode !== 'blink')
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 laser 定义: ${JSON.stringify(l)}`);
    }
    if (l.mode === 'blink') {
      const onDur = l.onDuration ?? 1.2;
      const offDur = l.offDuration ?? 1.2;
      if (onDur <= 0 || offDur <= 0) {
        throw new Error(`[${sourceLabel}] 闪烁激光 ${l.id} 的 onDuration/offDuration 必须为正数`);
      }
    }
  }

  const doors = (d.doors as DoorDef[] | undefined) ?? [];
  const doorMap = new Map<string, DoorDef>();
  for (const door of doors) {
    if (
      typeof door.id !== 'string' ||
      typeof door.col !== 'number' ||
      typeof door.row !== 'number' ||
      typeof door.w !== 'number' ||
      typeof door.h !== 'number' ||
      door.w <= 0 ||
      door.h <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 door 定义: ${JSON.stringify(door)}`);
    }
    if (doorMap.has(door.id)) {
      throw new Error(`[${sourceLabel}] door id 重复: ${door.id}`);
    }
    doorMap.set(door.id, door);
  }

  const switches = (d.switches as SwitchDef[] | undefined) ?? [];
  for (const sw of switches) {
    if (
      typeof sw.id !== 'string' ||
      typeof sw.col !== 'number' ||
      typeof sw.row !== 'number' ||
      typeof sw.targetDoorId !== 'string' ||
      (sw.mode !== 'permanent' && sw.mode !== 'timed')
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 switch 定义: ${JSON.stringify(sw)}`);
    }
    const target = doorMap.get(sw.targetDoorId);
    if (!target) {
      throw new Error(`[${sourceLabel}] 开关 ${sw.id} 指向不存在的门 ${sw.targetDoorId}`);
    }
    if (sw.mode === 'timed' && (typeof sw.duration !== 'number' || sw.duration <= 0.5)) {
      throw new Error(`[${sourceLabel}] 限时开关 ${sw.id} 的 duration 必须大于 0.5 秒`);
    }
    // 开关应在目标门左侧留出足够反应距离（至少 4 格）
    if (target.col - sw.col < 4) {
      throw new Error(
        `[${sourceLabel}] 开关 ${sw.id}（col=${sw.col}）与目标门 ${target.id}（col=${target.col}）反应距离不足 4 格`
      );
    }
  }

  const gravityFields = (d.gravityFields as GravityFieldDef[] | undefined) ?? [];
  for (const gf of gravityFields) {
    if (
      typeof gf.id !== 'string' ||
      typeof gf.col !== 'number' ||
      typeof gf.row !== 'number' ||
      typeof gf.w !== 'number' ||
      typeof gf.h !== 'number' ||
      gf.w <= 0 ||
      gf.h <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 gravityField 定义: ${JSON.stringify(gf)}`);
    }
  }

  const movingPlatforms = (d.movingPlatforms as MovingPlatformDef[] | undefined) ?? [];
  for (const mp of movingPlatforms) {
    if (
      typeof mp.id !== 'string' ||
      typeof mp.col !== 'number' ||
      typeof mp.row !== 'number' ||
      typeof mp.w !== 'number' ||
      typeof mp.h !== 'number' ||
      mp.w <= 0 ||
      mp.h <= 0 ||
      (mp.axis !== 'x' && mp.axis !== 'y') ||
      typeof mp.rangeCols !== 'number' ||
      typeof mp.speed !== 'number' ||
      mp.speed <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 movingPlatform 定义: ${JSON.stringify(mp)}`);
    }
  }

  const conveyors = (d.conveyors as ConveyorDef[] | undefined) ?? [];
  for (const cv of conveyors) {
    if (
      typeof cv.id !== 'string' ||
      typeof cv.col !== 'number' ||
      typeof cv.row !== 'number' ||
      typeof cv.w !== 'number' ||
      typeof cv.h !== 'number' ||
      cv.w <= 0 ||
      cv.h <= 0 ||
      typeof cv.speedDelta !== 'number'
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 conveyor 定义: ${JSON.stringify(cv)}`);
    }
    const resultingSpeed = GAME_CONFIG.BASE_SPEED_X + cv.speedDelta;
    if (resultingSpeed < GAME_CONFIG.MIN_CONVEYOR_SPEED_X) {
      throw new Error(
        `[${sourceLabel}] 传送带 ${cv.id} 会导致速度过低（${resultingSpeed} px/s），禁止推停或反向推出屏幕`
      );
    }
    if (resultingSpeed > GAME_CONFIG.MAX_CONVEYOR_SPEED_X) {
      throw new Error(
        `[${sourceLabel}] 传送带 ${cv.id} 叠加后速度过高（${resultingSpeed} px/s > ${GAME_CONFIG.MAX_CONVEYOR_SPEED_X}）`
      );
    }
  }

  const drones = (d.drones as DroneDef[] | undefined) ?? [];
  for (const dr of drones) {
    if (
      typeof dr.id !== 'string' ||
      typeof dr.col !== 'number' ||
      typeof dr.row !== 'number' ||
      typeof dr.rangeRows !== 'number' ||
      typeof dr.speed !== 'number' ||
      dr.speed <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 drone 定义: ${JSON.stringify(dr)}`);
    }
  }

  const fragileFloors = (d.fragileFloors as FragileFloorDef[] | undefined) ?? [];
  for (const ff of fragileFloors) {
    if (
      typeof ff.id !== 'string' ||
      typeof ff.col !== 'number' ||
      typeof ff.row !== 'number' ||
      typeof ff.w !== 'number' ||
      typeof ff.h !== 'number' ||
      ff.w <= 0 ||
      ff.h <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 fragileFloor 定义: ${JSON.stringify(ff)}`);
    }
    if (ff.breakDelay !== undefined && (typeof ff.breakDelay !== 'number' || ff.breakDelay <= 0.1)) {
      throw new Error(`[${sourceLabel}] 脆弱地板 ${ff.id} breakDelay 无效`);
    }
  }

  const portals = (d.portals as PortalDef[] | undefined) ?? [];
  for (const pt of portals) {
    if (
      typeof pt.id !== 'string' ||
      typeof pt.entryCol !== 'number' ||
      typeof pt.entryRow !== 'number' ||
      typeof pt.exitCol !== 'number' ||
      typeof pt.exitRow !== 'number'
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 portal 定义: ${JSON.stringify(pt)}`);
    }
  }

  const phaseBlocks = (d.phaseBlocks as PhaseBlockDef[] | undefined) ?? [];
  for (const pb of phaseBlocks) {
    if (
      typeof pb.id !== 'string' ||
      typeof pb.col !== 'number' ||
      typeof pb.row !== 'number' ||
      typeof pb.w !== 'number' ||
      typeof pb.h !== 'number' ||
      pb.w <= 0 ||
      pb.h <= 0
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 phaseBlock 定义: ${JSON.stringify(pb)}`);
    }
    const solidDur = pb.solidDuration ?? 1.4;
    const ghostDur = pb.ghostDuration ?? 1.4;
    if (solidDur <= 0.2 || ghostDur <= 0.2) {
      throw new Error(`[${sourceLabel}] 相位块 ${pb.id} 持续时间过短`);
    }
  }

  const fluxRings = (d.fluxRings as FluxRingDef[] | undefined) ?? [];
  for (const fr of fluxRings) {
    if (
      typeof fr.id !== 'string' ||
      typeof fr.col !== 'number' ||
      typeof fr.row !== 'number'
    ) {
      throw new Error(`[${sourceLabel}] 存在非法 fluxRing 定义: ${JSON.stringify(fr)}`);
    }
  }

  return {
    id,
    chapter,
    index,
    name,
    subtitle: typeof d.subtitle === 'string' ? d.subtitle : undefined,
    tileSize,
    widthCols,
    heightRows,
    targetTime,
    spawn,
    goal,
    solids: d.solids as SolidRect[],
    spikes: d.spikes as SpikeDef[],
    cores: d.cores as CoreDef[],
    lasers,
    switches,
    doors,
    gravityFields,
    movingPlatforms,
    conveyors,
    drones,
    fragileFloors,
    portals,
    phaseBlocks,
    fluxRings,
  };
}
