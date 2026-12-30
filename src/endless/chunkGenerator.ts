import {
  ConveyorDef,
  CoreDef,
  DroneDef,
  FluxRingDef,
  FragileFloorDef,
  GravityFieldDef,
  LaserDef,
  MovingPlatformDef,
  PhaseBlockDef,
  PortalDef,
  SolidRect,
  SpikeDef,
} from '../levels/types';

export interface EndlessChunkSpec {
  id: string;
  tier: 1 | 2 | 3;
  startCol: number;
  widthCols: number;
  solids: SolidRect[];
  spikes: SpikeDef[];
  cores: CoreDef[];
  lasers: LaserDef[];
  gravityFields: GravityFieldDef[];
  movingPlatforms: MovingPlatformDef[];
  conveyors: ConveyorDef[];
  drones: DroneDef[];
  fragileFloors: FragileFloorDef[];
  portals: PortalDef[];
  phaseBlocks: PhaseBlockDef[];
  fluxRings: FluxRingDef[];
}

interface RawTemplate {
  name: string;
  tier: 1 | 2 | 3;
  widthCols: number;
  build: (s: number, uid: string) => Omit<EndlessChunkSpec, 'id' | 'tier' | 'startCol' | 'widthCols'>;
}

function emptyChunk(): Omit<EndlessChunkSpec, 'id' | 'tier' | 'startCol' | 'widthCols'> {
  return {
    solids: [],
    spikes: [],
    cores: [],
    lasers: [],
    gravityFields: [],
    movingPlatforms: [],
    conveyors: [],
    drones: [],
    fragileFloors: [],
    portals: [],
    phaseBlocks: [],
    fluxRings: [],
  };
}

/**
 * 12 套手工打磨、100% 保证无缝衔接与人类可通过的无尽模块化走廊模板。
 * 每段首尾均带安全平直跑道（上下实心无刺），确保任意两段拼接都不会产生死局。
 */
const TEMPLATES: readonly RawTemplate[] = [
  // ---------- TIER 1 (0m ~ 220m) ----------
  {
    name: 'dual-spikes',
    tier: 1,
    widthCols: 30,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 30, h: 1 },
        { col: s, row: 17, w: 30, h: 1 },
      ],
      spikes: [
        { col: s + 7, row: 16, dir: 'up', count: 3 },
        { col: s + 17, row: 1, dir: 'down', count: 3 },
      ],
      cores: [
        { id: `${uid}-c1`, col: s + 12.5, row: 1.6 },
        { id: `${uid}-c2`, col: s + 22.5, row: 16.3 },
      ],
    }),
  },
  {
    name: 'blink-lasers',
    tier: 1,
    widthCols: 32,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 32, h: 1 },
        { col: s, row: 17, w: 32, h: 1 },
      ],
      spikes: [
        { col: s + 8, row: 1, dir: 'down', count: 3 },
        { col: s + 20, row: 16, dir: 'up', count: 3 },
      ],
      lasers: [
        {
          id: `${uid}-l1`,
          col: s + 14,
          row: 9,
          orientation: 'vertical',
          length: 8,
          mode: 'blink',
          onDuration: 0.9,
          offDuration: 1.5,
          phaseOffset: 0.3,
        },
        {
          id: `${uid}-l2`,
          col: s + 24,
          row: 1,
          orientation: 'vertical',
          length: 8,
          mode: 'blink',
          onDuration: 0.9,
          offDuration: 1.5,
          phaseOffset: 1.2,
        },
      ],
      cores: [{ id: `${uid}-c1`, col: s + 17.0, row: 1.6 }],
    }),
  },
  {
    name: 'gravity-bounce',
    tier: 1,
    widthCols: 30,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 30, h: 1 },
        { col: s, row: 17, w: 30, h: 1 },
      ],
      spikes: [
        { col: s + 9, row: 16, dir: 'up', count: 4 },
        { col: s + 20, row: 1, dir: 'down', count: 3 },
      ],
      gravityFields: [{ id: `${uid}-gf1`, col: s + 6, row: 11, w: 2, h: 6 }],
      cores: [{ id: `${uid}-c1`, col: s + 15.0, row: 1.6 }],
    }),
  },
  {
    name: 'mid-island',
    tier: 1,
    widthCols: 32,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 32, h: 1 },
        { col: s, row: 17, w: 32, h: 1 },
        { col: s + 11, row: 10, w: 10, h: 1 },
      ],
      spikes: [
        { col: s + 9, row: 16, dir: 'up', count: 3 },
        { col: s + 19, row: 1, dir: 'down', count: 3 },
      ],
      cores: [
        { id: `${uid}-c1`, col: s + 16.0, row: 9.4 },
        { id: `${uid}-c2`, col: s + 25.5, row: 16.3 },
      ],
    }),
  },

  // ---------- TIER 2 (220m ~ 550m) ----------
  {
    name: 'conveyor-rush',
    tier: 2,
    widthCols: 34,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 34, h: 1 },
        { col: s, row: 17, w: 34, h: 1 },
      ],
      conveyors: [
        { id: `${uid}-cv1`, col: s + 5, row: 17, w: 8, h: 1, speedDelta: 110 },
        { id: `${uid}-cv2`, col: s + 18, row: 0, w: 8, h: 1, speedDelta: 110 },
      ],
      spikes: [
        { col: s + 14, row: 16, dir: 'up', count: 3 },
        { col: s + 27, row: 1, dir: 'down', count: 3 },
      ],
      cores: [
        { id: `${uid}-c1`, col: s + 21.0, row: 1.6 },
        { id: `${uid}-c2`, col: s + 30.0, row: 16.3 },
      ],
    }),
  },
  {
    name: 'fragile-bridge',
    tier: 2,
    widthCols: 32,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 32, h: 1 },
        { col: s, row: 17, w: 9, h: 1 },
        { col: s + 23, row: 17, w: 9, h: 1 },
      ],
      fragileFloors: [
        { id: `${uid}-ff1`, col: s + 9, row: 17, w: 5, h: 1, breakDelay: 0.8 },
        { id: `${uid}-ff2`, col: s + 14, row: 17, w: 4, h: 1, breakDelay: 0.8 },
        { id: `${uid}-ff3`, col: s + 18, row: 17, w: 5, h: 1, breakDelay: 0.8 },
      ],
      spikes: [
        { col: s + 10, row: 1, dir: 'down', count: 3 },
        { col: s + 25, row: 16, dir: 'up', count: 3 },
      ],
      cores: [{ id: `${uid}-c1`, col: s + 16.0, row: 16.3 }],
    }),
  },
  {
    name: 'drone-corridor',
    tier: 2,
    widthCols: 34,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 34, h: 1 },
        { col: s, row: 17, w: 34, h: 1 },
      ],
      spikes: [
        { col: s + 9, row: 16, dir: 'up', count: 3 },
        { col: s + 22, row: 1, dir: 'down', count: 3 },
      ],
      drones: [
        { id: `${uid}-dr1`, col: s + 16, row: 3, rangeRows: 11, speed: 2.2, phaseOffset: 0.6 },
        { id: `${uid}-dr2`, col: s + 27, row: 3, rangeRows: 11, speed: 2.3, phaseOffset: 2.6 },
      ],
      cores: [
        { id: `${uid}-c1`, col: s + 14.5, row: 1.6 },
        { id: `${uid}-c2`, col: s + 26.0, row: 16.3 },
      ],
    }),
  },
  {
    name: 'lift-abyss',
    tier: 2,
    widthCols: 32,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 12, h: 1 },
        { col: s + 20, row: 0, w: 12, h: 1 },
        { col: s, row: 17, w: 10, h: 1 },
        { col: s + 22, row: 17, w: 10, h: 1 },
      ],
      movingPlatforms: [
        {
          id: `${uid}-mp1`,
          col: s + 11,
          row: 10,
          w: 9,
          h: 1,
          axis: 'x',
          rangeCols: 3,
          speed: 1.9,
          phaseOffset: 0.4,
        },
      ],
      spikes: [{ col: s + 25, row: 1, dir: 'down', count: 3 }],
      cores: [{ id: `${uid}-c1`, col: s + 16.0, row: 9.2 }],
    }),
  },

  // ---------- TIER 3 (550m+) ----------
  {
    name: 'flux-abyss',
    tier: 3,
    widthCols: 34,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 9, h: 1 },
        { col: s + 23, row: 0, w: 11, h: 1 },
        { col: s, row: 17, w: 34, h: 1 },
      ],
      spikes: [
        { col: s + 12, row: 16, dir: 'up', count: 4 },
        { col: s + 25, row: 1, dir: 'down', count: 3 },
      ],
      fluxRings: [{ id: `${uid}-fr1`, col: s + 13.5, row: 10.8 }],
      cores: [
        { id: `${uid}-c1`, col: s + 19.5, row: 16.3 },
        { id: `${uid}-c2`, col: s + 29.0, row: 16.3 },
      ],
    }),
  },
  {
    name: 'phase-rhythm',
    tier: 3,
    widthCols: 34,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 10, h: 1 },
        { col: s + 24, row: 0, w: 10, h: 1 },
        { col: s, row: 17, w: 10, h: 1 },
        { col: s + 24, row: 17, w: 10, h: 1 },
      ],
      phaseBlocks: [
        {
          id: `${uid}-pb1`,
          col: s + 10,
          row: 0,
          w: 14,
          h: 1,
          solidDuration: 2.2,
          ghostDuration: 0.9,
          phaseOffset: 0.0,
          group: 'A',
        },
        {
          id: `${uid}-pb2`,
          col: s + 10,
          row: 17,
          w: 14,
          h: 1,
          solidDuration: 2.2,
          ghostDuration: 0.9,
          phaseOffset: 1.5,
          group: 'B',
        },
      ],
      spikes: [{ col: s + 26, row: 16, dir: 'up', count: 3 }],
      cores: [{ id: `${uid}-c1`, col: s + 17.0, row: 1.6 }],
    }),
  },
  {
    name: 'portal-wall',
    tier: 3,
    widthCols: 34,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 34, h: 1 },
        { col: s, row: 17, w: 34, h: 1 },
        // 中央封死隔墙，上下均设安全传送门入口，无论从哪条轨道进入都可无缝穿墙折跃
        { col: s + 15, row: 1, w: 2, h: 16 },
      ],
      portals: [
        {
          id: `${uid}-p1`,
          entryCol: s + 13.4,
          entryRow: 15.5,
          exitCol: s + 18.4,
          exitRow: 2.4,
          flipGravity: true,
          color: 'cyan',
        },
        {
          id: `${uid}-p2`,
          entryCol: s + 13.4,
          entryRow: 2.4,
          exitCol: s + 18.4,
          exitRow: 15.5,
          flipGravity: true,
          color: 'amber',
        },
      ],
      spikes: [
        { col: s + 7, row: 16, dir: 'up', count: 2 },
        { col: s + 25, row: 1, dir: 'down', count: 3 },
      ],
      cores: [
        { id: `${uid}-c1`, col: s + 21.5, row: 1.6 },
        { id: `${uid}-c2`, col: s + 21.5, row: 16.3 },
      ],
    }),
  },
  {
    name: 'reactor-gauntlet',
    tier: 3,
    widthCols: 36,
    build: (s, uid) => ({
      ...emptyChunk(),
      solids: [
        { col: s, row: 0, w: 36, h: 1 },
        { col: s, row: 17, w: 36, h: 1 },
      ],
      conveyors: [{ id: `${uid}-cv1`, col: s + 6, row: 17, w: 7, h: 1, speedDelta: 120 }],
      spikes: [
        { col: s + 14, row: 16, dir: 'up', count: 3 },
        { col: s + 25, row: 1, dir: 'down', count: 3 },
      ],
      lasers: [
        {
          id: `${uid}-l1`,
          col: s + 21,
          row: 9,
          orientation: 'vertical',
          length: 8,
          mode: 'blink',
          onDuration: 0.9,
          offDuration: 1.4,
          phaseOffset: 0.5,
        },
      ],
      drones: [
        { id: `${uid}-dr1`, col: s + 30, row: 3, rangeRows: 11, speed: 2.5, phaseOffset: 1.1 },
      ],
      cores: [{ id: `${uid}-c1`, col: s + 19.5, row: 1.6 }],
    }),
  },
];

/**
 * 创建开局安全起始走廊（22 格平直跑道 + 首组引导尖刺与核心）
 */
export function createEndlessStarterChunk(): EndlessChunkSpec {
  return {
    id: 'starter',
    tier: 1,
    startCol: 0,
    widthCols: 28,
    solids: [
      { col: 0, row: 0, w: 1, h: 18 },
      { col: 1, row: 0, w: 27, h: 1 },
      { col: 1, row: 17, w: 27, h: 1 },
    ],
    spikes: [{ col: 16, row: 16, dir: 'up', count: 3 }],
    cores: [{ id: 'start-c1', col: 21.0, row: 1.6 }],
    lasers: [],
    gravityFields: [],
    movingPlatforms: [],
    conveyors: [],
    drones: [],
    fragileFloors: [],
    portals: [],
    phaseBlocks: [],
    fluxRings: [],
  };
}

/**
 * 按当前冲刺距离渐进解锁更高难度走廊模板，并避免连续两次抽到完全相同的模板
 */
export function generateNextEndlessChunk(
  startCol: number,
  chunkIndex: number,
  distanceMeters: number,
  lastTemplateName: string
): { spec: EndlessChunkSpec; templateName: string } {
  const maxTier: 1 | 2 | 3 = distanceMeters >= 450 ? 3 : distanceMeters >= 180 ? 2 : 1;

  // 随距离提升高阶模板权重，让后期节奏越来越刺激
  const pool: RawTemplate[] = [];
  for (const tpl of TEMPLATES) {
    if (tpl.tier > maxTier) continue;
    if (tpl.name === lastTemplateName) continue;
    const weight =
      maxTier === 3
        ? tpl.tier === 3
          ? 3
          : tpl.tier === 2
            ? 2
            : 1
        : maxTier === 2
          ? tpl.tier === 2
            ? 3
            : 1
          : 2;
    for (let i = 0; i < weight; i++) {
      pool.push(tpl);
    }
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? TEMPLATES[0];
  const uid = `ch${chunkIndex}`;
  return {
    templateName: chosen.name,
    spec: {
      id: uid,
      tier: chosen.tier,
      startCol,
      widthCols: chosen.widthCols,
      ...chosen.build(startCol, uid),
    },
  };
}
