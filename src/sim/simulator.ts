import { DoorDef, GravityDir, GravityFieldDef, LaserDef, LevelData, SwitchDef } from '../levels/types';
import {
  getDoorProgressRate,
  getDoorRect,
  getGravityFieldRect,
  getLaserHitbox,
  getSwitchHitbox,
  isLaserActive,
  PixelRect,
  rectsIntersect,
} from './mechanicsMath';
import { GAME_CONFIG } from './physicsConfig';

export interface CompiledLaser {
  def: LaserDef;
  hitbox: PixelRect;
}

export interface CompiledSwitch {
  def: SwitchDef;
  hitbox: PixelRect;
  targetDoorIndex: number;
}

export interface CompiledDoor {
  def: DoorDef;
  progressRate: number;
}

export interface CompiledGravityField {
  def: GravityFieldDef;
  hitbox: PixelRect;
}

export interface CompiledLevelGeometry {
  tileSize: number;
  worldWidth: number;
  worldHeight: number;
  solids: PixelRect[];
  spikes: PixelRect[];
  cores: PixelRect[];
  lasers: CompiledLaser[];
  doors: CompiledDoor[];
  switches: CompiledSwitch[];
  gravityFields: CompiledGravityField[];
  hasBlinkLasers: boolean;
  goal: PixelRect;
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
  /** 开关状态：0=关闭，-1=永久开启，>0=限时剩余秒数 */
  switchTimers: number[];
  /** 移动门开启进度 0..1 */
  doorProgress: number[];
  /** 当前身处的反重力场位掩码（进出防抖） */
  inFieldMask: number;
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

function playerRect(x: number, y: number): PixelRect {
  const hw = GAME_CONFIG.PLAYER_WIDTH / 2;
  const hh = GAME_CONFIG.PLAYER_HEIGHT / 2;
  return { left: x - hw, right: x + hw, top: y - hh, bottom: y + hh };
}

export function compileLevelGeometry(level: LevelData): CompiledLevelGeometry {
  const ts = level.tileSize;
  const solids: PixelRect[] = level.solids.map((s) => ({
    left: s.col * ts,
    right: (s.col + s.w) * ts,
    top: s.row * ts,
    bottom: (s.row + s.h) * ts,
  }));

  const spikes: PixelRect[] = [];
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

  const cores: PixelRect[] = level.cores.map((c) => {
    const cx = c.col * ts;
    const cy = c.row * ts;
    return { left: cx - 14, right: cx + 14, top: cy - 14, bottom: cy + 14 };
  });

  const lasers: CompiledLaser[] = (level.lasers ?? []).map((def) => ({
    def,
    hitbox: getLaserHitbox(def, ts),
  }));

  const doorIndexById = new Map<string, number>();
  const doors: CompiledDoor[] = (level.doors ?? []).map((def, idx) => {
    doorIndexById.set(def.id, idx);
    return { def, progressRate: getDoorProgressRate(def) };
  });

  const switches: CompiledSwitch[] = (level.switches ?? []).map((def) => ({
    def,
    hitbox: getSwitchHitbox(def, ts),
    targetDoorIndex: doorIndexById.get(def.targetDoorId) ?? -1,
  }));

  const gravityFields: CompiledGravityField[] = (level.gravityFields ?? []).map((def) => ({
    def,
    hitbox: getGravityFieldRect(def, ts),
  }));

  const gw = (level.goal.w ?? 2) * ts;
  const gh = (level.goal.h ?? 3) * ts;
  const gx = level.goal.col * ts;
  const gy = level.goal.row * ts;
  const goal: PixelRect = {
    left: gx + 5,
    right: gx + gw - 5,
    top: gy + 4,
    bottom: gy + gh - 4,
  };

  return {
    tileSize: ts,
    worldWidth: level.widthCols * ts,
    worldHeight: level.heightRows * ts,
    solids,
    spikes,
    cores,
    lasers,
    doors,
    switches,
    gravityFields,
    hasBlinkLasers: lasers.some((l) => l.def.mode === 'blink'),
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
    switchTimers: (level.switches ?? []).map(() => 0),
    doorProgress: (level.doors ?? []).map(() => 0),
    inFieldMask: 0,
    alive: true,
    cleared: false,
  };
}

/**
 * 固定时间步长纯物理推进（与 Phaser 运行时共用参数、激光/开关/门/反重力场规则）
 */
export function stepSimFrame(
  geom: CompiledLevelGeometry,
  prev: SimState,
  triggerFlip: boolean,
  dt = GAME_CONFIG.SIM_FIXED_DT
): SimState {
  if (!prev.alive || prev.cleared) return prev;

  let { x, y, vy, gravityDir, grounded, cooldown, time, coresMask, inFieldMask } = prev;
  const switchTimers = prev.switchTimers.slice();
  const doorProgress = prev.doorProgress.slice();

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

  // 计算当前所有移动门实心矩形
  const doorRects: PixelRect[] = geom.doors.map((d, i) =>
    getDoorRect(d.def, doorProgress[i], geom.tileSize)
  );

  // 1. 水平自动移动并解算 X 轴静态 + 移动门碰撞
  x += GAME_CONFIG.BASE_SPEED_X * dt;
  let box = playerRect(x, y);
  for (const s of geom.solids) {
    if (rectsIntersect(box, s)) {
      x = s.left - hw;
      box = playerRect(x, y);
    }
  }
  for (const d of doorRects) {
    if (rectsIntersect(box, d)) {
      x = d.left - hw;
      box = playerRect(x, y);
    }
  }

  // 2. 垂直重力积分并解算 Y 轴静态 + 移动门碰撞
  vy += gravityDir * GAME_CONFIG.GRAVITY_Y * dt;
  if (vy > GAME_CONFIG.MAX_FALL_SPEED) vy = GAME_CONFIG.MAX_FALL_SPEED;
  if (vy < -GAME_CONFIG.MAX_FALL_SPEED) vy = -GAME_CONFIG.MAX_FALL_SPEED;

  y += vy * dt;
  grounded = false;
  box = playerRect(x, y);

  const resolveY = (s: PixelRect) => {
    if (!rectsIntersect(box, s)) return;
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
  };

  for (const s of geom.solids) resolveY(s);
  for (const d of doorRects) resolveY(d);

  // 3. 边界死亡检测
  if (y < -36 || y > geom.worldHeight + 36) {
    return {
      x,
      y,
      vy,
      gravityDir,
      grounded,
      cooldown,
      time,
      coresMask,
      switchTimers,
      doorProgress,
      inFieldMask,
      alive: false,
      cleared: false,
    };
  }

  // 4. 尖刺死亡检测
  for (const sp of geom.spikes) {
    if (rectsIntersect(box, sp)) {
      return {
        x,
        y,
        vy,
        gravityDir,
        grounded,
        cooldown,
        time,
        coresMask,
        switchTimers,
        doorProgress,
        inFieldMask,
        alive: false,
        cleared: false,
      };
    }
  }

  // 5. 压力开关步进与触发 + 移动门平滑开合
  for (let i = 0; i < geom.switches.length; i++) {
    const sw = geom.switches[i];
    if (sw.def.mode === 'timed' && switchTimers[i] > 0) {
      switchTimers[i] = Math.max(0, switchTimers[i] - dt);
    }
    if (rectsIntersect(box, sw.hitbox)) {
      if (sw.def.mode === 'permanent') {
        switchTimers[i] = -1;
      } else {
        switchTimers[i] = sw.def.duration ?? 2.2;
      }
    }
  }
  for (let dIdx = 0; dIdx < geom.doors.length; dIdx++) {
    let shouldOpen = false;
    for (let sIdx = 0; sIdx < geom.switches.length; sIdx++) {
      if (geom.switches[sIdx].targetDoorIndex === dIdx && switchTimers[sIdx] !== 0) {
        shouldOpen = true;
        break;
      }
    }
    const rate = geom.doors[dIdx].progressRate;
    if (shouldOpen) {
      doorProgress[dIdx] = Math.min(1, doorProgress[dIdx] + rate * dt);
    } else {
      doorProgress[dIdx] = Math.max(0, doorProgress[dIdx] - rate * dt);
    }
  }

  // 6. 反重力场进入自动翻转（单次进出防抖）
  for (let i = 0; i < geom.gravityFields.length; i++) {
    const bit = 1 << i;
    const inside = rectsIntersect(box, geom.gravityFields[i].hitbox);
    if (inside && (inFieldMask & bit) === 0) {
      inFieldMask |= bit;
      gravityDir = gravityDir === 1 ? -1 : 1;
      cooldown = 0.12;
      vy = gravityDir * GAME_CONFIG.FLIP_INITIAL_VY;
      grounded = false;
    } else if (!inside && (inFieldMask & bit) !== 0) {
      inFieldMask &= ~bit;
    }
  }

  // 7. 激光墙激活杀伤检测
  for (const laser of geom.lasers) {
    if (isLaserActive(laser.def, time) && rectsIntersect(box, laser.hitbox)) {
      return {
        x,
        y,
        vy,
        gravityDir,
        grounded,
        cooldown,
        time,
        coresMask,
        switchTimers,
        doorProgress,
        inFieldMask,
        alive: false,
        cleared: false,
      };
    }
  }

  // 8. 能量核心收集检测
  for (let i = 0; i < geom.cores.length; i++) {
    if ((coresMask & (1 << i)) === 0 && rectsIntersect(box, geom.cores[i])) {
      coresMask |= 1 << i;
    }
  }

  // 9. 终点舱门检测
  const cleared = rectsIntersect(box, geom.goal);

  return {
    x,
    y,
    vy,
    gravityDir,
    grounded,
    cooldown,
    time,
    coresMask,
    switchTimers,
    doorProgress,
    inFieldMask,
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
  const maxTimeSec =
    options?.maxTimeSec ?? Math.max(25, (geom.worldWidth / GAME_CONFIG.BASE_SPEED_X) * 2.5);
  const decisionFrames = options?.decisionFrames ?? 3; // 每 0.05s 一个决策点（20Hz 人类可操作频率）
  const maxStates = options?.maxStates ?? 180_000;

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

      const nextFlips = doFlip
        ? [...node.flipTimes, Number(st.time.toFixed(2))]
        : node.flipTimes;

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

      // 状态去重桶（包含核心掩码、开关/门状态与闪烁激光相位）
      const swSig = cur.switchTimers.length
        ? cur.switchTimers.map((t) => (t < 0 ? 'P' : Math.ceil(t * 2))).join(',')
        : '';
      const doorSig = cur.doorProgress.length
        ? cur.doorProgress.map((p) => Math.round(p * 4)).join(',')
        : '';
      const timeSig = geom.hasBlinkLasers ? Math.floor(cur.time * 5) : 0;
      const key =
        `${Math.round(cur.x / 6)}|${Math.round(cur.y / 6)}|${Math.round(cur.vy / 100)}|` +
        `${cur.gravityDir}|${cur.grounded ? 1 : 0}|${cur.cooldown > 0 ? 1 : 0}|` +
        `${cur.coresMask}|${cur.inFieldMask}|${swSig}|${doorSig}|${timeSig}`;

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
