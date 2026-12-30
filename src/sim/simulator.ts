import { GravityDir, LevelData } from '../levels/types';
import { GAME_CONFIG } from './physicsConfig';

export interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface CompiledLevelGeometry {
  worldWidth: number;
  worldHeight: number;
  solids: RectBox[];
  spikes: RectBox[];
  cores: RectBox[];
  goal: RectBox;
}

export interface SimState {
  x: number;
  y: number;
  vy: number;
  gravityDir: GravityDir;
  grounded: boolean;
  cooldown: number;
  time: number;
  coresMask: number;
  alive: boolean;
  cleared: boolean;
}

export interface LevelVerificationResult {
  levelId: string;
  levelName: string;
  solvable: boolean;
  minClearTime: number | null;
  minClearFlipTimes: number[];
  allCoresSolvable: boolean;
  allCoresClearTime: number | null;
  allCoresFlipTimes: number[];
  targetTime: number;
  targetTimeValid: boolean;
  exploredStates: number;
}

function rectsOverlap(a: RectBox, b: RectBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function playerRect(x: number, y: number): RectBox {
  const hw = GAME_CONFIG.PLAYER_WIDTH / 2;
  const hh = GAME_CONFIG.PLAYER_HEIGHT / 2;
  return { left: x - hw, right: x + hw, top: y - hh, bottom: y + hh };
}

export function compileLevelGeometry(level: LevelData): CompiledLevelGeometry {
  const ts = level.tileSize;
  const solids: RectBox[] = level.solids.map((s) => ({
    left: s.col * ts,
    right: (s.col + s.w) * ts,
    top: s.row * ts,
    bottom: (s.row + s.h) * ts,
  }));

  const spikes: RectBox[] = [];
  for (const sp of level.spikes) {
    const count = sp.count ?? 1;
    for (let i = 0; i < count; i++) {
      const cx = (sp.col + i + 0.5) * ts;
      const cy =
        sp.dir === 'up'
          ? (sp.row + 1) * ts - GAME_CONFIG.SPIKE_HITBOX_H / 2
          : sp.row * ts + GAME_CONFIG.SPIKE_HITBOX_H / 2;
      spikes.push({
        left: cx - GAME_CONFIG.SPIKE_HITBOX_W / 2,
        right: cx + GAME_CONFIG.SPIKE_HITBOX_W / 2,
        top: cy - GAME_CONFIG.SPIKE_HITBOX_H / 2,
        bottom: cy + GAME_CONFIG.SPIKE_HITBOX_H / 2,
      });
    }
  }

  const cores: RectBox[] = level.cores.map((c) => {
    const cx = c.col * ts;
    const cy = c.row * ts;
    return { left: cx - 14, right: cx + 14, top: cy - 14, bottom: cy + 14 };
  });

  const gw = (level.goal.w ?? 2) * ts;
  const gh = (level.goal.h ?? 3) * ts;
  const gx = level.goal.col * ts;
  const gy = level.goal.row * ts;
  const goal: RectBox = {
    left: gx + 5,
    right: gx + gw - 5,
    top: gy + 4,
    bottom: gy + gh - 4,
  };

  return {
    worldWidth: level.widthCols * ts,
    worldHeight: level.heightRows * ts,
    solids,
    spikes,
    cores,
    goal,
  };
}

export function createInitialSimState(level: LevelData): SimState {
  const ts = level.tileSize;
  return {
    x: level.spawn.col * ts,
    y: level.spawn.row * ts,
    vy: 0,
    gravityDir: level.spawn.gravityDir ?? 1,
    grounded: false,
    cooldown: 0,
    time: 0,
    coresMask: 0,
    alive: true,
    cleared: false,
  };
}

/**
 * 固定时间步长纯物理推进（与 Phaser Arcade Physics 参数与规则保持一致）
 */
export function stepSimFrame(
  geom: CompiledLevelGeometry,
  prev: SimState,
  triggerFlip: boolean,
  dt = GAME_CONFIG.SIM_FIXED_DT
): SimState {
  if (!prev.alive || prev.cleared) return prev;

  let { x, y, vy, gravityDir, grounded, cooldown, time, coresMask } = prev;
  const hw = GAME_CONFIG.PLAYER_WIDTH / 2;
  const hh = GAME_CONFIG.PLAYER_HEIGHT / 2;

  if (triggerFlip && grounded && cooldown <= 0) {
    gravityDir = gravityDir === 1 ? -1 : 1;
    cooldown = GAME_CONFIG.FLIP_COOLDOWN;
    vy = gravityDir * GAME_CONFIG.FLIP_INITIAL_VY;
    grounded = false;
  }

  cooldown = Math.max(0, cooldown - dt);
  time += dt;

  // 1. 水平自动移动并解算 X 轴静态碰撞
  x += GAME_CONFIG.BASE_SPEED_X * dt;
  let box = playerRect(x, y);
  for (const s of geom.solids) {
    if (rectsOverlap(box, s)) {
      // 自动向右移动，碰撞静态块左侧
      x = s.left - hw;
      box = playerRect(x, y);
    }
  }

  // 2. 垂直重力积分并解算 Y 轴静态碰撞
  vy += gravityDir * GAME_CONFIG.GRAVITY_Y * dt;
  if (vy > GAME_CONFIG.MAX_FALL_SPEED) vy = GAME_CONFIG.MAX_FALL_SPEED;
  if (vy < -GAME_CONFIG.MAX_FALL_SPEED) vy = -GAME_CONFIG.MAX_FALL_SPEED;

  y += vy * dt;
  grounded = false;
  box = playerRect(x, y);

  for (const s of geom.solids) {
    if (!rectsOverlap(box, s)) continue;
    if (vy >= 0) {
      y = s.top - hh;
      vy = 0;
      if (gravityDir === 1) grounded = true;
    } else {
      y = s.bottom + hh;
      vy = 0;
      if (gravityDir === -1) grounded = true;
    }
    box = playerRect(x, y);
  }

  // 3. 边界死亡检测
  if (y < -36 || y > geom.worldHeight + 36) {
    return { x, y, vy, gravityDir, grounded, cooldown, time, coresMask, alive: false, cleared: false };
  }

  // 4. 尖刺死亡检测
  for (const sp of geom.spikes) {
    if (rectsOverlap(box, sp)) {
      return { x, y, vy, gravityDir, grounded, cooldown, time, coresMask, alive: false, cleared: false };
    }
  }

  // 5. 能量核心收集检测
  for (let i = 0; i < geom.cores.length; i++) {
    if ((coresMask & (1 << i)) === 0 && rectsOverlap(box, geom.cores[i])) {
      coresMask |= 1 << i;
    }
  }

  // 6. 终点舱门检测
  const cleared = rectsOverlap(box, geom.goal);

  return {
    x,
    y,
    vy,
    gravityDir,
    grounded,
    cooldown,
    time,
    coresMask,
    alive: true,
    cleared,
  };
}

interface SearchNode {
  state: SimState;
  flipTimes: number[];
}

/**
 * 固定步长分支搜索（翻转 / 不翻转），验证关卡是否至少存在一条不死通关路径，
 * 并同时寻找最快通关时间与集齐 3 核心的路径。
 */
export function verifyLevelSolvable(
  level: LevelData,
  options?: { maxTimeSec?: number; decisionFrames?: number; maxStates?: number }
): LevelVerificationResult {
  const geom = compileLevelGeometry(level);
  const maxTimeSec = options?.maxTimeSec ?? Math.max(25, (geom.worldWidth / GAME_CONFIG.BASE_SPEED_X) * 2.5);
  const decisionFrames = options?.decisionFrames ?? 3; // 每 0.05s 一个决策点（20Hz 人类可操作频率）
  const maxStates = options?.maxStates ?? 120_000;

  const start = createInitialSimState(level);
  const queue: SearchNode[] = [{ state: start, flipTimes: [] }];
  const visited = new Set<string>();

  let minClearTime: number | null = null;
  let minClearFlipTimes: number[] = [];
  let allCoresClearTime: number | null = null;
  let allCoresFlipTimes: number[] = [];
  let exploredStates = 0;
  let head = 0;

  const allCoresMask = (1 << level.cores.length) - 1;

  while (head < queue.length && exploredStates < maxStates) {
    const node = queue[head++];
    const st = node.state;
    exploredStates++;

    if (st.time > maxTimeSec) continue;

    // 分支选项：不翻转；若当前着地且冷却就绪，则增加“翻转”分支
    const actions: boolean[] = st.grounded && st.cooldown <= 0 ? [false, true] : [false];

    for (const doFlip of actions) {
      let cur = st;
      for (let f = 0; f < decisionFrames; f++) {
        cur = stepSimFrame(geom, cur, f === 0 && doFlip, GAME_CONFIG.SIM_FIXED_DT);
        if (!cur.alive || cur.cleared) break;
      }

      if (!cur.alive) continue;

      const nextFlips = doFlip ? [...node.flipTimes, Number(st.time.toFixed(2))] : node.flipTimes;

      if (cur.cleared) {
        if (minClearTime === null || cur.time < minClearTime) {
          minClearTime = cur.time;
          minClearFlipTimes = nextFlips;
        }
        if (cur.coresMask === allCoresMask) {
          if (allCoresClearTime === null || cur.time < allCoresClearTime) {
            allCoresClearTime = cur.time;
            allCoresFlipTimes = nextFlips;
          }
        }
        // 已找到最快通关且已验证全核心路径时即可提前结束
        if (minClearTime !== null && allCoresClearTime !== null) {
          return {
            levelId: level.id,
            levelName: level.name,
            solvable: true,
            minClearTime,
            minClearFlipTimes,
            allCoresSolvable: true,
            allCoresClearTime,
            allCoresFlipTimes,
            targetTime: level.targetTime,
            targetTimeValid: level.targetTime >= minClearTime,
            exploredStates,
          };
        }
        continue;
      }

      // 状态去重桶（保留核心收集组合，确保不会剪枝掉 3 核心路线）
      const key = `${Math.round(cur.x / 6)}|${Math.round(cur.y / 6)}|${Math.round(cur.vy / 100)}|${cur.gravityDir}|${cur.grounded ? 1 : 0}|${cur.cooldown > 0 ? 1 : 0}|${cur.coresMask}`;
      if (visited.has(key)) continue;
      visited.add(key);

      queue.push({ state: cur, flipTimes: nextFlips });
    }
  }

  return {
    levelId: level.id,
    levelName: level.name,
    solvable: minClearTime !== null,
    minClearTime,
    minClearFlipTimes,
    allCoresSolvable: allCoresClearTime !== null,
    allCoresClearTime,
    allCoresFlipTimes,
    targetTime: level.targetTime,
    targetTimeValid: minClearTime !== null && level.targetTime >= minClearTime,
    exploredStates,
  };
}
