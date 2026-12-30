import Phaser from 'phaser';
import { ensureProceduralTextures } from '../entities/LabVisuals';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  public create(): void {
    ensureProceduralTextures(this);
    this.scene.start('MenuScene');
  }
}
