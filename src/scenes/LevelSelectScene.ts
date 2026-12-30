import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { LabBackground } from '../entities/LabVisuals';
import { CHAPTER_META, getLevelsByChapter } from '../levels';
import { GAME_CONFIG, PALETTE } from '../sim/physicsConfig';
import { gameHudDom } from '../ui/GameHudDom';
import { getChapterTheme } from '../utils/chapterThemes';
import { applyHiDpiCamera } from '../utils/display';
import { getLevelRecord } from '../utils/storage';
import { createNeonButton } from './uiHelpers';

export interface LevelSelectSceneData {
  chapter?: number;
}

export class LevelSelectScene extends Phaser.Scene {
  private bg!: LabBackground;
  private activeChapter = 1;
  private gridContainer!: Phaser.GameObjects.Container;
  private chapterSubtitle!: Phaser.GameObjects.Text;
  private tabButtons: Phaser.GameObjects.Container[] = [];

  constructor() {
    super('LevelSelectScene');
  }

  public init(data?: LevelSelectSceneData): void {
    if (data?.chapter && data.chapter >= 1 && data.chapter <= 3) {
      this.activeChapter = data.chapter;
    }
  }

  public create(): void {
    gameHudDom.unmountGameplay();
    this.scale.refresh();
    applyHiDpiCamera(this);
    soundEngine.setBgmDucked(false);
    soundEngine.playBgm('menu');
    this.rebuildBackground();

    // 标题与返回
    this.add
      .text(80, 62, '章节选关 // SECTOR SELECT', {
        fontSize: '30px',
        fontStyle: 'bold',
        color: PALETTE.TEXT_PRIMARY,
      })
      .setOrigin(0, 0.5);

    createNeonButton(this, {
      x: GAME_CONFIG.WIDTH - 125,
      y: 62,
      width: 150,
      height: 44,
      label: '← 返回主菜单',
      accent: PALETTE.NEON_MAGENTA,
      fontSize: '16px',
      onClick: () => this.scene.start('MenuScene'),
    });

    this.chapterSubtitle = this.add
      .text(80, 178, '', {
        fontSize: '15px',
        color: PALETTE.TEXT_MUTED,
      })
      .setOrigin(0, 0.5);

    this.gridContainer = this.add.container(0, 0);

    this.renderChapterTabs();
    this.renderChapterLevels(this.activeChapter);

    this.input.keyboard?.on('keydown-ESC', () => {
      this.scene.start('MenuScene');
    });
  }

  private rebuildBackground(): void {
    this.bg?.destroy();
    const theme = getChapterTheme(this.activeChapter);
    this.bg = new LabBackground(this, GAME_CONFIG.WIDTH, GAME_CONFIG.HEIGHT, theme);
  }

  private renderChapterTabs(): void {
    this.tabButtons.forEach((b) => b.destroy());
    this.tabButtons = [];

    CHAPTER_META.forEach((meta, idx) => {
      const selected = meta.chapter === this.activeChapter;
      const theme = getChapterTheme(meta.chapter);
      const accent = selected ? theme.solidEdge : 0x3b527a;
      const btn = createNeonButton(this, {
        x: 215 + idx * 320,
        y: 128,
        width: 295,
        height: 46,
        label: meta.title,
        accent,
        fontSize: '16px',
        onClick: () => {
          if (this.activeChapter === meta.chapter) return;
          this.activeChapter = meta.chapter;
          this.rebuildBackground();
          this.renderChapterTabs();
          this.renderChapterLevels(this.activeChapter);
        },
      });
      this.tabButtons.push(btn);
    });
  }

  private renderChapterLevels(chapter: number): void {
    this.gridContainer.removeAll(true);

    const meta = CHAPTER_META.find((c) => c.chapter === chapter);
    const levels = getLevelsByChapter(chapter);
    const levelByIndex = new Map(levels.map((l) => [l.index, l]));

    const chapterStars = levels.reduce((sum, l) => sum + (getLevelRecord(l.id)?.stars ?? 0), 0);
    this.chapterSubtitle.setText(
      `${meta?.subtitle ?? ''}   |   本章星级：★ ${chapterStars} / 30`
    );

    const startX = 180;
    const startY = 300;
    const gapX = 230;
    const gapY = 200;

    for (let slot = 1; slot <= 10; slot++) {
      const col = (slot - 1) % 5;
      const row = Math.floor((slot - 1) / 5);
      const x = startX + col * gapX;
      const y = startY + row * gapY;

      const level = levelByIndex.get(slot);
      const card = this.createLevelCard(
        x,
        y,
        chapter,
        slot,
        level?.id ?? null,
        level?.name ?? '即将开放'
      );
      this.gridContainer.add(card);
    }
  }

  private createLevelCard(
    x: number,
    y: number,
    chapter: number,
    slot: number,
    levelId: string | null,
    name: string
  ): Phaser.GameObjects.Container {
    const w = 198;
    const h = 158;
    const available = levelId !== null;
    const rec = levelId ? getLevelRecord(levelId) : null;
    const stars = rec?.stars ?? 0;
    const theme = getChapterTheme(chapter);
    const meta = CHAPTER_META.find((c) => c.chapter === chapter);
    const accentHex = theme.solidEdge;
    const accentCss = meta?.accentColor ?? PALETTE.CSS_CYAN;

    const bg = this.add.graphics();
    const draw = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(theme.solidFill, available ? 0.94 : 0.45);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      const border = available ? (hover ? accentHex : theme.solidEdge) : 0x24344d;
      bg.lineStyle(hover && available ? 2.6 : 1.6, border, available ? (hover ? 1 : 0.65) : 0.45);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    };
    draw(false);

    const codeText = this.add
      .text(0, available ? -44 : -22, `${chapter}-${String(slot).padStart(2, '0')}`, {
        fontSize: '26px',
        fontStyle: 'bold',
        color: available ? accentCss : '#4c6180',
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, codeText];

    if (available && levelId) {
      const nameText = this.add
        .text(0, -6, name, {
          fontSize: '15px',
          color: PALETTE.TEXT_PRIMARY,
        })
        .setOrigin(0.5);

      const starStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      const starText = this.add
        .text(0, 30, starStr, {
          fontSize: '22px',
          color: stars > 0 ? PALETTE.CSS_AMBER : '#4b6584',
          letterSpacing: 4,
        })
        .setOrigin(0.5);

      const timeText = this.add
        .text(0, 58, rec?.bestTime != null ? `最佳 ${rec.bestTime.toFixed(2)}s` : '点击进入', {
          fontSize: '12px',
          color: PALETTE.TEXT_MUTED,
        })
        .setOrigin(0.5);

      children.push(nameText, starText, timeText);
    } else {
      const soonText = this.add
        .text(0, 22, '即将开放', {
          fontSize: '16px',
          color: '#627a9c',
        })
        .setOrigin(0.5);
      children.push(soonText);
    }

    const container = this.add.container(x, y, children);

    if (available && levelId) {
      const hit = this.add.rectangle(0, 0, w, h, 0xffffff, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => {
        draw(true);
        container.setScale(1.04);
      });
      hit.on('pointerout', () => {
        draw(false);
        container.setScale(1);
      });
      hit.on('pointerup', () => {
        this.scene.start('GameScene', { levelId });
      });
      container.add(hit);
    }

    return container;
  }

  public update(_time: number, delta: number): void {
    this.bg.update(Math.min(delta / 1000, 0.05), 0);
  }
}
