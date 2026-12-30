export interface LevelRecord {
  cleared: boolean;
  stars: number;
  bestCores: number;
  bestTime: number | null;
}

export interface SaveData {
  version: number;
  muted: boolean;
  records: Record<string, LevelRecord>;
}

const STORAGE_KEY = 'anti_gravity_lab_save_v1';

function createDefaultSave(): SaveData {
  return {
    version: 1,
    muted: false,
    records: {},
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      version: 1,
      muted: Boolean(parsed.muted),
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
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
  targetTime: number
): { starsEarned: number; starDetails: [boolean, boolean, boolean]; isNewBest: boolean } {
  const star1 = true;
  const star2 = coresCollected >= 3;
  const star3 = clearTime <= targetTime;
  const starsEarned = Number(star1) + Number(star2) + Number(star3);

  const data = loadSaveData();
  const prev = data.records[levelId];
  const isNewBest =
    !prev ||
    starsEarned > prev.stars ||
    prev.bestTime === null ||
    clearTime < prev.bestTime;

  data.records[levelId] = {
    cleared: true,
    stars: Math.max(prev?.stars ?? 0, starsEarned),
    bestCores: Math.max(prev?.bestCores ?? 0, coresCollected),
    bestTime:
      prev?.bestTime !== null && prev?.bestTime !== undefined
        ? Math.min(prev.bestTime, clearTime)
        : clearTime,
  };

  saveSaveData(data);
  return {
    starsEarned,
    starDetails: [star1, star2, star3],
    isNewBest,
  };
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
