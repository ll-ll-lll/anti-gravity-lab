export interface LevelRecord {
  cleared: boolean;
  stars: number;
  bestCores: number;
  bestTime: number | null;
  /** 个人最佳通关时的手动翻转时间戳序列（用于幽灵残影竞速） */
  bestFlipTimes?: number[];
}

export interface EndlessRecord {
  bestDistance: number;
  bestCores: number;
  runs: number;
}

export interface SaveData {
  version: number;
  muted: boolean;
  bgmMuted: boolean;
  records: Record<string, LevelRecord>;
  endless: EndlessRecord;
}

const STORAGE_KEY = 'anti_gravity_lab_save_v1';

function createDefaultSave(): SaveData {
  return {
    version: 1,
    muted: false,
    bgmMuted: false,
    records: {},
    endless: {
      bestDistance: 0,
      bestCores: 0,
      runs: 0,
    },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const endless = parsed.endless && typeof parsed.endless === 'object' ? parsed.endless : undefined;
    return {
      version: 1,
      muted: Boolean(parsed.muted),
      bgmMuted: Boolean(parsed.bgmMuted),
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      endless: {
        bestDistance: typeof endless?.bestDistance === 'number' ? endless.bestDistance : 0,
        bestCores: typeof endless?.bestCores === 'number' ? endless.bestCores : 0,
        runs: typeof endless?.runs === 'number' ? endless.runs : 0,
      },
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 忽略无痕模式或配额异常
  }
}

export function recordLevelClear(
  levelId: string,
  coresCollected: number,
  clearTime: number,
  targetTime: number,
  flipTimes?: number[]
): {
  starsEarned: number;
  starDetails: [boolean, boolean, boolean];
  isNewBest: boolean;
  isNewBestTime: boolean;
} {
  const star1 = true;
  const star2 = coresCollected >= 3;
  const star3 = clearTime <= targetTime;
  const starsEarned = Number(star1) + Number(star2) + Number(star3);

  const data = loadSaveData();
  const prev = data.records[levelId];
  const isNewBestTime = prev?.bestTime === null || prev?.bestTime === undefined || clearTime < prev.bestTime;
  const isNewBest = !prev || starsEarned > prev.stars || isNewBestTime;

  // 若刷新最短通关时间或首次通关，则保存对应的翻转序列作为幽灵残影回放
  const shouldUpdateGhost =
    Array.isArray(flipTimes) &&
    (isNewBestTime || !prev?.bestFlipTimes || prev.bestFlipTimes.length === 0);

  data.records[levelId] = {
    cleared: true,
    stars: Math.max(prev?.stars ?? 0, starsEarned),
    bestCores: Math.max(prev?.bestCores ?? 0, coresCollected),
    bestTime:
      prev?.bestTime !== null && prev?.bestTime !== undefined
        ? Math.min(prev.bestTime, clearTime)
        : clearTime,
    bestFlipTimes: shouldUpdateGhost
      ? flipTimes.map((t) => Number(t.toFixed(3)))
      : prev?.bestFlipTimes,
  };

  saveSaveData(data);
  return {
    starsEarned,
    starDetails: [star1, star2, star3],
    isNewBest,
    isNewBestTime,
  };
}

export function recordEndlessRun(
  distanceMeters: number,
  coresCollected: number
): { isNewBestDistance: boolean; record: EndlessRecord } {
  const data = loadSaveData();
  const dist = Math.max(0, Math.floor(distanceMeters));
  const isNewBestDistance = dist > data.endless.bestDistance;
  data.endless = {
    bestDistance: Math.max(data.endless.bestDistance, dist),
    bestCores: Math.max(data.endless.bestCores, coresCollected),
    runs: data.endless.runs + 1,
  };
  saveSaveData(data);
  return { isNewBestDistance, record: data.endless };
}

export function getEndlessRecord(): EndlessRecord {
  return loadSaveData().endless;
}

export function getLevelRecord(levelId: string): LevelRecord | null {
  const data = loadSaveData();
  return data.records[levelId] ?? null;
}

export function getTotalStars(): number {
  const data = loadSaveData();
  return Object.values(data.records).reduce((sum, rec) => sum + rec.stars, 0);
}

export function setMutedPreference(muted: boolean): void {
  const data = loadSaveData();
  data.muted = muted;
  saveSaveData(data);
}

export function setBgmMutedPreference(bgmMuted: boolean): void {
  const data = loadSaveData();
  data.bgmMuted = bgmMuted;
  saveSaveData(data);
}
