import './styles.css';
/** Metr 2 — склейка интерфейса, движка и хранилища. Этап 1: метроном. */
import { LEVEL } from './config/constants';
import {
  type Pattern, type Note, defaultPattern, placeBeats, placeGrid, clampNotesToBar,
  BEEP_VOICES,
} from './core/pattern';
import { clampBpm, type Denominator } from './core/time';
import { type GridDuration } from './config/constants';
import {
  serializeClick, parseClick, makePreset, type Preset,
} from './core/io';
import { Engine } from './audio/engine';
import type { TransportKind } from './audio/transport';
import { createRoll, type RollView } from './ui/roll';
import { createToolbar } from './ui/toolbar';
import { createPresets } from './ui/presets';
import { createDiagnostics } from './ui/diagnostics';
import {
  saveCurrent, loadCurrent, savePresets, loadPresets, saveTransport, loadTransport,
  downloadJson, pickJsonFile, pickAudioFile,
} from './ui/storage';

const VOICE_LABELS = ['Бип 0', 'Бип 1', 'Бип 2', 'Бип 3', 'Бип 4', 'Сэмпл'];

// ── Состояние ──
let pattern: Pattern = loadInitialPattern();
let lastLevel: number = LEVEL.DEFAULT;
let presets: Preset[] = loadPresets();

const engine = new Engine(pattern);
applyPersistedTransport();

// ── DOM ──
const app = document.getElementById('app')!;
const tbEl = section('toolbar');
const rollEl = section('roll');
const presetEl = section('presets');
const diagEl = section('diagnostics');
app.append(tbEl, rollEl, presetEl, diagEl);

const roll = createRoll(rollEl, {
  onEdit(notes: Note[]) { pattern.notes = notes; engine.refresh(); autosave(); },
  onLevelDefault(level: number) { lastLevel = level; },
  defaultLevel: () => lastLevel,
  positionTick: () => (engine.playing ? engine.positionTick() : null),
});

const toolbar = createToolbar(tbEl, {
  getPattern: () => pattern,
  isPlaying: () => engine.playing,
  togglePlay,
  setBpm(bpm) { pattern.bpm = clampBpm(bpm); engine.setBpm(pattern.bpm); toolbar.refresh(); autosave(); },
  setMeter(num, den: Denominator) {
    pattern.meter = { num, den };
    pattern.notes = clampNotesToBar(pattern.notes, pattern.meter);
    engine.refresh(); syncRoll(); toolbar.refresh(); autosave();
  },
  setGrid(duration: GridDuration, triplet) {
    pattern.grid = { duration, triplet };
    syncRoll(); toolbar.refresh(); autosave();
  },
  setMaster(frac) { engine.setMaster(frac); autosave(); },
  placeBeats() { pattern.notes = placeBeats(pattern.meter, pattern.grid); afterNotes(); },
  placeGrid() { pattern.notes = placeGrid(pattern.meter, pattern.grid); afterNotes(); },
  clearNotes() { pattern.notes = []; afterNotes(); },
  loadSample() { void doLoadSample(); },
  clearSample() { engine.clearSample(); syncRoll(); toolbar.refresh(); },
  hasSample: () => engine.hasSample(),
});

const presetsUi = createPresets(presetEl, {
  presets: () => presets,
  savePreset(name) {
    presets = presets.filter((p) => p.name !== name);
    presets.push(makePreset(name, pattern));
    savePresets(presets); presetsUi.refresh();
  },
  loadPreset(name) {
    const p = presets.find((x) => x.name === name);
    if (p) applyFile(p.file);
  },
  deletePreset(name) { presets = presets.filter((p) => p.name !== name); savePresets(presets); presetsUi.refresh(); },
  exportCurrent() { downloadJson(serializeClick(pattern), 'metr-click.json'); },
  importFile() { void doImport(); },
});

const diag = createDiagnostics(diagEl, {
  transportKind: () => engine.transportKind(),
  setTransportKind(k: TransportKind) { engine.setTransportKind(k); saveTransport(k); },
  probeStats: () => engine.probeStats(),
  resetProbe: () => engine.resetProbe(),
});

// ── Первичная отрисовка ──
syncRoll();
toolbar.refresh();
presetsUi.refresh();
diag.refresh();

// ── Клавиатура: Space — транспорт ──
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !isTextTarget(e.target)) { e.preventDefault(); togglePlay(); }
});

// ── Функции ──
function voices(): number { return engine.hasSample() ? BEEP_VOICES + 1 : BEEP_VOICES; }
function rollView(): RollView {
  return { pattern, voices: voices(), labels: VOICE_LABELS.slice(0, voices()) };
}
function syncRoll(): void { roll.update(rollView()); }

function afterNotes(): void { engine.refresh(); syncRoll(); autosave(); }

function togglePlay(): void {
  if (engine.playing) { engine.stop(); roll.stopPlayhead(); toolbar.refresh(); }
  else { void engine.play().then(() => { roll.startPlayhead(); toolbar.refresh(); }); }
}

async function doLoadSample(): Promise<void> {
  try {
    const buf = await pickAudioFile();
    await engine.loadSample(buf);
    syncRoll(); toolbar.refresh();
  } catch (e) { console.warn('Сэмпл не загружен:', e); }
}

async function doImport(): Promise<void> {
  try {
    const raw = await pickJsonFile();
    const res = parseClick(raw);
    if (res.ok) applyFile(serializeClick(res.pattern));
    else alert('Ошибки импорта:\n' + res.errors.join('\n'));
  } catch (e) { console.warn('Импорт отменён:', e); }
}

function applyFile(file: ReturnType<typeof serializeClick>): void {
  const res = parseClick(file);
  if (!res.ok) { alert('Пресет повреждён:\n' + res.errors.join('\n')); return; }
  const next = res.pattern;
  pattern.meter = next.meter; pattern.grid = next.grid;
  pattern.bpm = next.bpm; pattern.master = next.master; pattern.notes = next.notes;
  engine.setBpm(pattern.bpm); engine.setMaster(pattern.master); engine.refresh();
  syncRoll(); toolbar.refresh(); autosave();
}

function autosave(): void { saveCurrent(serializeClick(pattern)); }

function loadInitialPattern(): Pattern {
  const raw = loadCurrent();
  if (raw) { const res = parseClick(raw); if (res.ok) return res.pattern; }
  return defaultPattern();
}

function applyPersistedTransport(): void {
  const k = loadTransport();
  if (k === 'deadon' || k === 'lookahead') engine.setTransportKind(k);
}

function section(name: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = `panel panel-${name}`;
  return d;
}

function isTextTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
}
