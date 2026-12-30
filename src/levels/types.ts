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
}

export interface DoorDef {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
  openOffsetCols?: number;
  openOffsetRows?: number;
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
    subtitle: '基础翻转、尖刺规避与核心收集',
    accentColor: '#00f5d4',
  },
  {
    chapter: 2,
    title: '第 2 章 · 脉冲机关区',
    subtitle: '激光脉冲、开关闸门与反重力场',
    accentColor: '#ff2a85',
  },
  {
    chapter: 3,
    title: '第 3 章 · 极限反应堆',
    subtitle: '移动平台、传送带、无人机与脆板',
    accentColor: '#ffc857',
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
    throw new Error(`[${sourceLabel}] 每关必须包含恰好 3 个能量核心（当前 ${Array.isArray(d.cores) ? d.cores.length : 0} 个）`);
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

  if (Array.isArray(d.conveyors)) {
    for (const cv of d.conveyors as ConveyorDef[]) {
      const resultingSpeed = GAME_CONFIG.BASE_SPEED_X + cv.speedDelta;
      if (resultingSpeed < GAME_CONFIG.MIN_CONVEYOR_SPEED_X) {
        throw new Error(
          `[${sourceLabel}] 传送带 ${cv.id} 会导致速度过低（${resultingSpeed} px/s），禁止推停或反向推出屏幕`
        );
      }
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
    lasers: (d.lasers as LaserDef[] | undefined) ?? [],
    switches: (d.switches as SwitchDef[] | undefined) ?? [],
    doors: (d.doors as DoorDef[] | undefined) ?? [],
    gravityFields: (d.gravityFields as GravityFieldDef[] | undefined) ?? [],
    movingPlatforms: (d.movingPlatforms as MovingPlatformDef[] | undefined) ?? [],
    conveyors: (d.conveyors as ConveyorDef[] | undefined) ?? [],
    drones: (d.drones as DroneDef[] | undefined) ?? [],
    fragileFloors: (d.fragileFloors as FragileFloorDef[] | undefined) ?? [],
  };
}
