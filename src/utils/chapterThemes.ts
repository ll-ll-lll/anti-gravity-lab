export interface ChapterVisualTheme {
  chapter: number;
  bgDeep: number;
  bgBand: number;
  gridLine: number;
  pillarFill: number;
  windowFill: number;
  solidFill: number;
  solidInner: number;
  solidEdge: number;
  particlePrimary: number;
  particleSecondary: number;
  topAccent: number;
  bottomAccent: number;
  styleVariant: 'lab' | 'foundry' | 'reactor';
}

const CHAPTER_THEMES: Record<number, ChapterVisualTheme> = {
  // 第 1 章：冷青蓝科幻实验室
  1: {
    chapter: 1,
    bgDeep: 0x060b16,
    bgBand: 0x0b162c,
    gridLine: 0x152847,
    pillarFill: 0x0d1b36,
    windowFill: 0x071022,
    solidFill: 0x111e38,
    solidInner: 0x182b4f,
    solidEdge: 0x00f5d4,
    particlePrimary: 0x00f5d4,
    particleSecondary: 0xff2a85,
    topAccent: 0x00f5d4,
    bottomAccent: 0xff2a85,
    styleVariant: 'lab',
  },
  // 第 2 章：暖琥珀 + 霓虹紫 工业传导工坊
  2: {
    chapter: 2,
    bgDeep: 0x10081a,
    bgBand: 0x1a0e2a,
    gridLine: 0x2c1845,
    pillarFill: 0x221238,
    windowFill: 0x120920,
    solidFill: 0x241736,
    solidInner: 0x35224f,
    solidEdge: 0xffb703,
    particlePrimary: 0xffb703,
    particleSecondary: 0xc084fc,
    topAccent: 0xc084fc,
    bottomAccent: 0xffb703,
    styleVariant: 'foundry',
  },
  // 第 3 章：深红高压 极限反应堆（为阶段 4 预留）
  3: {
    chapter: 3,
    bgDeep: 0x16070c,
    bgBand: 0x240b14,
    gridLine: 0x3d1423,
    pillarFill: 0x2c0e19,
    windowFill: 0x16060b,
    solidFill: 0x2c111b,
    solidInner: 0x451a2a,
    solidEdge: 0xff4d6d,
    particlePrimary: 0xff4d6d,
    particleSecondary: 0x00f5d4,
    topAccent: 0xff4d6d,
    bottomAccent: 0x00f5d4,
    styleVariant: 'reactor',
  },
};

export function getChapterTheme(chapter: number): ChapterVisualTheme {
  return CHAPTER_THEMES[chapter] ?? CHAPTER_THEMES[1];
}
