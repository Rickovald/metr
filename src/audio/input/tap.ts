/** Источник «Кнопка»: pointerdown по кнопке и любая клавиша кроме Space. */
import type { HitSource, PlayerHit } from './types';

export interface TapDeps {
  button: HTMLElement;
  /** Перевод performance.now()-времени события в время AudioContext. */
  perfToCtx: (perfMs: number) => number;
  /** Доп. поправка задержки (из калибровки), сек. */
  offsetSec: () => number;
}

export class TapSource implements HitSource {
  private onHit: ((h: PlayerHit) => void) | null = null;
  private readonly down = (ev: PointerEvent): void => { ev.preventDefault(); this.emit(ev.timeStamp); };
  private readonly key = (ev: KeyboardEvent): void => {
    if (ev.code === 'Space' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement || ev.target instanceof HTMLTextAreaElement) return;
    this.emit(ev.timeStamp);
  };

  constructor(private deps: TapDeps) {}

  start(onHit: (h: PlayerHit) => void): void {
    this.onHit = onHit;
    this.deps.button.addEventListener('pointerdown', this.down);
    window.addEventListener('keydown', this.key);
  }
  stop(): void {
    this.deps.button.removeEventListener('pointerdown', this.down);
    window.removeEventListener('keydown', this.key);
    this.onHit = null;
  }
  level(): number { return 0; }

  private emit(perfMs: number): void {
    this.onHit?.({ time: this.deps.perfToCtx(perfMs) + this.deps.offsetSec() });
  }
}
