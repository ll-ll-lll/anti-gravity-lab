import level101Raw from './data/level-1-01.json';
import { CHAPTER_META, LevelData, validateLevelData } from './types';

export { CHAPTER_META, validateLevelData };
export type { ChapterMeta, LevelData } from './types';

const RAW_LEVELS: Array<{ label: string; data: unknown }> = [
  { label: 'level-1-01.json', data: level101Raw },
];

export const ALL_LEVELS: readonly LevelData[] = RAW_LEVELS.map(({ label, data }) =>
  validateLevelData(data, label)
);

export function getLevelById(id: string): LevelData | undefined {
  return ALL_LEVELS.find((lvl) => lvl.id === id);
}

export function getLevelsByChapter(chapter: number): LevelData[] {
  return ALL_LEVELS.filter((lvl) => lvl.chapter === chapter).sort((a, b) => a.index - b.index);
}

export function getNextLevelId(currentId: string): string | null {
  const idx = ALL_LEVELS.findIndex((lvl) => lvl.id === currentId);
  if (idx < 0 || idx + 1 >= ALL_LEVELS.length) {
    return null;
  }
  return ALL_LEVELS[idx + 1].id;
}
