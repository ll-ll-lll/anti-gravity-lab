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
import level201Raw from './data/level-2-01.json';
import level202Raw from './data/level-2-02.json';
import level203Raw from './data/level-2-03.json';
import level204Raw from './data/level-2-04.json';
import level205Raw from './data/level-2-05.json';
import level206Raw from './data/level-2-06.json';
import level207Raw from './data/level-2-07.json';
import level208Raw from './data/level-2-08.json';
import level209Raw from './data/level-2-09.json';
import level210Raw from './data/level-2-10.json';
import level301Raw from './data/level-3-01.json';
import level302Raw from './data/level-3-02.json';
import level303Raw from './data/level-3-03.json';
import level304Raw from './data/level-3-04.json';
import level305Raw from './data/level-3-05.json';
import level306Raw from './data/level-3-06.json';
import level307Raw from './data/level-3-07.json';
import level308Raw from './data/level-3-08.json';
import level309Raw from './data/level-3-09.json';
import level310Raw from './data/level-3-10.json';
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
  { label: 'level-2-01.json', data: level201Raw },
  { label: 'level-2-02.json', data: level202Raw },
  { label: 'level-2-03.json', data: level203Raw },
  { label: 'level-2-04.json', data: level204Raw },
  { label: 'level-2-05.json', data: level205Raw },
  { label: 'level-2-06.json', data: level206Raw },
  { label: 'level-2-07.json', data: level207Raw },
  { label: 'level-2-08.json', data: level208Raw },
  { label: 'level-2-09.json', data: level209Raw },
  { label: 'level-2-10.json', data: level210Raw },
  { label: 'level-3-01.json', data: level301Raw },
  { label: 'level-3-02.json', data: level302Raw },
  { label: 'level-3-03.json', data: level303Raw },
  { label: 'level-3-04.json', data: level304Raw },
  { label: 'level-3-05.json', data: level305Raw },
  { label: 'level-3-06.json', data: level306Raw },
  { label: 'level-3-07.json', data: level307Raw },
  { label: 'level-3-08.json', data: level308Raw },
  { label: 'level-3-09.json', data: level309Raw },
  { label: 'level-3-10.json', data: level310Raw },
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
