import level101Raw from './data/level-1-01.json';
import level102Raw from './data/level-1-02.json';
import level103Raw from './data/level-1-03.json';
import level104Raw from './data/level-1-04.json';
import level105Raw from './data/level-1-05.json';
import level106Raw from './data/level-1-06.json';
import level107Raw from './data/level-1-07.json';
import level108Raw from './data/level-1-08.json';
import level109Raw from './data/level-1-09.json';
import level110Raw from './data/level-1-10.json';
import { CHAPTER_META, LevelData, validateLevelData } from './types';

export { CHAPTER_META, validateLevelData };
export type { ChapterMeta, LevelData } from './types';

const RAW_LEVELS: Array<{ label: string; data: unknown }> = [
  { label: 'level-1-01.json', data: level101Raw },
  { label: 'level-1-02.json', data: level102Raw },
  { label: 'level-1-03.json', data: level103Raw },
  { label: 'level-1-04.json', data: level104Raw },
  { label: 'level-1-05.json', data: level105Raw },
  { label: 'level-1-06.json', data: level106Raw },
  { label: 'level-1-07.json', data: level107Raw },
  { label: 'level-1-08.json', data: level108Raw },
  { label: 'level-1-09.json', data: level109Raw },
  { label: 'level-1-10.json', data: level110Raw },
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
