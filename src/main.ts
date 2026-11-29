import './styles.css';
/** Metr 2 — склейка интерфейса, движка и хранилища. Этапы 1–2: метроном + цели/цепочки. */
import { LEVEL, CHAIN, GUIDE } from './config/constants';
import {
  type Pattern, type Note, defaultPattern, placeBeats, placeGrid, clampNotesToBar,
  BEEP_VOICES,
} from './core/pattern';
import { clampBpm, barTicks, type Denominator } from './core/time';
import { type GridDuration } from './config/constants';
import {
  serializeClick, parseClick, makePreset, type Preset,
  serializeTarget, parseTarget, serializeChain, parseChain, makeChainBundle, uid,
  type Target, type ChainFile,
} from './core/io';
import { type Chain, type TempoPlan, defaultChain } from './core/chain';
import { Engine, type SegMeta } from './audio/engine';
import type { TransportKind } from './audio/transport';
import { createRoll } from './ui/roll';
import { createToolbar } from './ui/toolbar';
import { createPresets } from './ui/presets';
import { createDiagnostics } from './ui/diagnostics';
import { createTargetEditor } from './ui/target-editor';
import { createChainPanel } from './ui/chain-panel';
import { el } from './ui/dom';
import {
  saveCurrent, loadCurrent, savePresets, loadPresets, saveTransport, loadTransport,
  saveJson, loadJson, downloadJson, pickJsonFile, pickAudioFile,
} from './ui/storage';

const VOICE_LABELS = ['Бип 0', 'Бип 1', 'Бип 2', 'Бип 3', 'Бип 4', 'Сэмпл'];

interface UiState { targetsEnabled: boolean; guideOn: boolean; guideVol: number; currentTargetId: string; }

// ── Состояние ──
let pattern: Pattern = loadInitialPattern();
let lastLevel: number = LEVEL.DEFAULT;
let presets: Preset[] = loadPresets();

const ui: UiState = loadJson<UiState>('metr.ui') ?? { targetsEnabled: false, guideOn: GUIDE.ON_DEFAULT, guideVol: GUIDE.VOL_DEFAULT, currentTargetId: '' };
let targets: Target[] = loadTargets();
let chain: Chain = loadChainState();
let chainLib: ChainFile[] = loadJson<ChainFile[]>('metr.chainlib') ?? [];
let targetLevel: number = CHAIN.TARGET_LEVEL_DEFAULT;
if (!targets.length) targets = [makeTarget('Цель 1')];
if (!byId(ui.currentTargetId)) ui.currentTargetId = targets[0]!.id;

const engine = new Engine(pattern);
engine.setGuide(ui.guideOn, ui.guideVol);
applyPersistedTransport();

// ── DOM ──
const app = document.getElementById('app')!;
const tbEl = panel('toolbar');
const toggleRow = el('div', { class: 'tb-row' });
const rollEl = panel('roll');
const targetsEl = panel('targets');
const presetEl = panel('presets');
const diagEl = panel('diagnostics');
app.append(tbEl, rollEl, toggleRow, targetsEl, presetEl, diagEl);

const targetsChk = el('input', { type: 'checkbox', onchange: () => setTargetsEnabled(targetsChk.checked) }) as HTMLInputElement;
toggleRow.append(el('label', { class: 'big-toggle' }, [targetsChk, el('span', {}, [' Цели и проверка попадания'])]));

// целевой редактор + цепочка внутри targetsEl
const editorBox = el('div', {});
const chainBox = el('div', { class: 'chain-box' });
targetsEl.append(editorBox, chainBox);

const roll = createRoll(rollEl, {
  onEdit(notes: Note[]) { pattern.notes = notes; engine.refresh(); autosave(); },
  onLevelDefault(level: number) { lastLevel = level; },
  defaultLevel: () => lastLevel,
  positionTick: clickPositionTick,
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
  setGrid(duration: GridDuration, triplet) { pattern.grid = { duration, triplet }; syncRoll(); toolbar.refresh(); autosave(); },
  setMaster(frac) { engine.setMaster(frac); autosave(); },
  placeBeats() { pattern.notes = placeBeats(pattern.meter, pattern.grid); afterNotes(); },
  placeGrid() { pattern.notes = placeGrid(pattern.meter, pattern.grid); afterNotes(); },
  clearNotes() { pattern.notes = []; afterNotes(); },
  loadSample() { void doLoadSample(); },
  clearSample() { engine.clearSample(); syncRoll(); toolbar.refresh(); },
  hasSample: () => engine.hasSample(),
});

const editor = createTargetEditor(editorBox, {
  currentTarget: curTarget,
  targetList: () => targets,
  selectTarget(id) { ui.currentTargetId = id; persistUi(); editor.refresh(); },
  newTarget() { const t = makeTarget(`Цель ${targets.length + 1}`); targets.push(t); ui.currentTargetId = t.id; persistTargets(); persistUi(); editor.refresh(); chainPanel.refresh(); },
  renameTarget(name) { curTarget().name = name; persistTargets(); editor.refresh(); chainPanel.refresh(); },
  deleteTarget(id) { deleteTarget(id); },
  setTargetMeter(num, den) { const p = curTarget().pattern; p.meter = { num, den }; p.notes = clampNotesToBar(p.notes, p.meter); persistTargets(); editor.refresh(); },
  setTargetGrid(duration, triplet) { curTarget().pattern.grid = { duration, triplet }; persistTargets(); editor.refresh(); },
  exportTarget() { downloadJson(serializeTarget(curTarget()), `${slug(curTarget().name)}.target.json`); },
  importTarget() { void doImportTarget(); },
  onTargetEdit(notes) { curTarget().pattern.notes = notes; persistTargets(); },
  targetDefaultLevel: () => targetLevel,
  setTargetDefaultLevel(l) { targetLevel = l; },
  targetPositionTick,
  guideOn: () => ui.guideOn,
  guideVol: () => ui.guideVol,
  setGuide(on, vol) { ui.guideOn = on; ui.guideVol = vol; engine.setGuide(on, vol); persistUi(); },
});

const chainPanel = createChainPanel(chainBox, {
  chain: () => chain,
  targetList: () => targets.map((t) => ({ id: t.id, name: t.name })),
  addSegment() { chain.segments.push({ target: curTarget().id, bars: CHAIN.SEG_BARS_DEFAULT }); persistChain(); chainPanel.refresh(); },
  removeSegment(i) { chain.segments.splice(i, 1); persistChain(); chainPanel.refresh(); },
  moveSegment(i, dir) { const j = i + dir; if (j < 0 || j >= chain.segments.length) return; const a = chain.segments; [a[i], a[j]] = [a[j]!, a[i]!]; persistChain(); chainPanel.refresh(); },
  setSegmentTarget(i, t) { const s = chain.segments[i]; if (s) s.target = t; persistChain(); chainPanel.refresh(); },
  setSegmentBars(i, bars) { const s = chain.segments[i]; if (s) s.bars = bars; persistChain(); chainPanel.refresh(); },
  setLaps(n) { chain.laps = n; persistChain(); },
  setCountIn(on, bars) { chain.countIn = { on, bars }; persistChain(); },
  setTempo(plan: TempoPlan | null) { chain.tempo = plan; persistChain(); },
  renameChain(name) { chain.name = name; persistChain(); },
  chainList: () => chainLib.map((c) => ({ id: c.id, name: c.name })),
  saveChain() { saveChainToLib(); },
  loadChain(id) { loadChainFromLib(id); },
  deleteChain(id) { chainLib = chainLib.filter((c) => c.id !== id); persistChainLib(); chainPanel.refresh(); },
  exportChain() { downloadJson(bundle(), `${slug(chain.name)}.chain.json`); },
  importChain() { void doImportChain(); },
});

const presetsUi = createPresets(presetEl, {
  presets: () => presets,
  savePreset(name) { presets = presets.filter((p) => p.name !== name); presets.push(makePreset(name, pattern)); savePresets(presets); presetsUi.refresh(); },
  loadPreset(name) { const p = presets.find((x) => x.name === name); if (p) applyClickFile(p.file); },
  deletePreset(name) { presets = presets.filter((p) => p.name !== name); savePresets(presets); presetsUi.refresh(); },
  exportCurrent() { downloadJson(serializeClick(pattern), 'metr-click.json'); },
  importFile() { void doImportClick(); },
});

const diag = createDiagnostics(diagEl, {
  transportKind: () => engine.transportKind(),
  setTransportKind(k: TransportKind) { engine.setTransportKind(k); saveTransport(k); },
  probeStats: () => engine.probeStats(),
  resetProbe: () => engine.resetProbe(),
});

// сегмент/конец цепочки
engine.onSegment((meta) => onSegment(meta));
engine.onEnd(() => { stopPlayheads(); chainPanel.setStatus('Готово'); toolbar.refresh(); });

// ── Первичная отрисовка ──
targetsChk.checked = ui.targetsEnabled;
applyTargetsVisibility();
syncRoll(); toolbar.refresh(); presetsUi.refresh(); editor.refresh(); chainPanel.refresh(); diag.refresh();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !isTextTarget(e.target)) { e.preventDefault(); togglePlay(); }
});

// ── Функции: клик ──
function voices(): number { return engine.hasSample() ? BEEP_VOICES + 1 : BEEP_VOICES; }
function syncRoll(): void { roll.update({ pattern, voices: voices(), labels: VOICE_LABELS.slice(0, voices()) }); }
function afterNotes(): void { engine.refresh(); syncRoll(); autosave(); }
function clickBarTicks(): number { return barTicks(pattern.meter); }

function clickPositionTick(): number | null {
  if (!engine.playing) return null;
  const pt = engine.positionTick();
  return engine.inChain() ? pt % clickBarTicks() : pt;
}
function targetPositionTick(): number | null {
  const cp = engine.chainPosition();
  if (cp && cp.meta.iter.phase === 'seg' && cp.meta.iter.target === ui.currentTargetId) return cp.tickInBar;
  return null;
}

function togglePlay(): void {
  if (engine.playing) { engine.stop(); stopPlayheads(); chainPanel.setStatus('—'); toolbar.refresh(); return; }
  if (canPlayChain()) {
    void engine.playChain(chain, targetsMap()).then(() => { roll.startPlayhead(); editor.startPlayhead(); startStatus(); toolbar.refresh(); });
  } else {
    void engine.play().then(() => { roll.startPlayhead(); toolbar.refresh(); });
  }
}
function canPlayChain(): boolean {
  return ui.targetsEnabled && chain.segments.length > 0 && chain.segments.every((s) => !!byId(s.target));
}
function stopPlayheads(): void { roll.stopPlayhead(); editor.stopPlayhead(); stopStatus(); }

let statusRaf = 0;
function startStatus(): void { if (!statusRaf) statusRaf = requestAnimationFrame(statusTick); }
function stopStatus(): void { if (statusRaf) cancelAnimationFrame(statusRaf); statusRaf = 0; }
function statusTick(): void {
  const cp = engine.chainPosition();
  if (cp) {
    const it = cp.meta.iter;
    if (it.phase === 'countin') chainPanel.setStatus(`Отсчёт… ${it.n + 1} · ${Math.round(it.bpm)} BPM`);
    else {
      const laps = chain.laps > 0 ? `/${chain.laps}` : '';
      chainPanel.setStatus(`Круг ${it.lap + 1}${laps} · сегмент ${it.segIndex + 1}/${chain.segments.length} (${targetName(it.target)}) · такт ${cp.barInSeg + 1}/${it.bars} · ${Math.round(it.bpm)} BPM`);
    }
  }
  statusRaf = requestAnimationFrame(statusTick);
}

function onSegment(meta: SegMeta | null): void {
  if (meta && meta.iter.phase === 'seg' && byId(meta.iter.target)) {
    ui.currentTargetId = meta.iter.target;
    editor.refresh();
  }
}

// ── Функции: цели ──
function curTarget(): Target { return byId(ui.currentTargetId) ?? targets[0]!; }
function byId(id: string): Target | undefined { return targets.find((t) => t.id === id); }
function targetName(id: string): string { return byId(id)?.name ?? '?'; }
function targetsMap(): Map<string, Pattern> { return new Map(targets.map((t) => [t.id, t.pattern])); }

function makeTarget(name: string): Target {
  return { id: uid('t'), name, pattern: { meter: { ...pattern.meter }, grid: { ...pattern.grid }, bpm: pattern.bpm, master: 1, notes: [] } };
}
function deleteTarget(id: string): void {
  targets = targets.filter((t) => t.id !== id);
  if (!targets.length) targets = [makeTarget('Цель 1')];
  if (!byId(ui.currentTargetId)) ui.currentTargetId = targets[0]!.id;
  chain.segments = chain.segments.filter((s) => byId(s.target));
  persistTargets(); persistChain(); persistUi(); editor.refresh(); chainPanel.refresh();
}

// ── Функции: цепочка/библиотека ──
function bundle(): ChainFile { return makeChainBundle(chain, new Map(targets.map((t) => [t.id, t])), pattern); }
function saveChainToLib(): void {
  const b = bundle();
  chainLib = chainLib.filter((c) => c.id !== b.id);
  chainLib.push(b);
  persistChainLib(); chainPanel.refresh();
}
function loadChainFromLib(id: string): void {
  const b = chainLib.find((c) => c.id === id);
  if (b) applyChainFile(b);
}
function applyChainFile(file: ChainFile): void {
  const res = parseChain(file);
  if (!res.ok) { alert('Цепочка повреждена:\n' + res.errors.join('\n')); return; }
  for (const t of res.targets) if (!byId(t.id)) targets.push(t);
  chain = res.chain;
  if (res.click) applyClickFile(serializeClick(res.click));
  const first = chain.segments[0]?.target;
  if (first && byId(first)) ui.currentTargetId = first;
  persistTargets(); persistChain(); persistUi();
  editor.refresh(); chainPanel.refresh();
}

// ── Импорт/применение ──
async function doLoadSample(): Promise<void> {
  try { const buf = await pickAudioFile(); await engine.loadSample(buf); syncRoll(); toolbar.refresh(); }
  catch (e) { console.warn('Сэмпл не загружен:', e); }
}
async function doImportClick(): Promise<void> {
  try { const raw = await pickJsonFile(); const res = parseClick(raw); if (res.ok) applyClickFile(serializeClick(res.pattern)); else alert('Ошибки импорта:\n' + res.errors.join('\n')); }
  catch (e) { console.warn('Импорт отменён:', e); }
}
async function doImportTarget(): Promise<void> {
  try {
    const raw = await pickJsonFile(); const res = parseTarget(raw);
    if (!res.ok) { alert('Ошибки цели:\n' + res.errors.join('\n')); return; }
    const t = res.target;
    if (byId(t.id)) t.id = uid('t'); // конфликт id → копия
    targets.push(t); ui.currentTargetId = t.id;
    persistTargets(); persistUi(); editor.refresh(); chainPanel.refresh();
  } catch (e) { console.warn('Импорт цели отменён:', e); }
}
async function doImportChain(): Promise<void> {
  try { const raw = await pickJsonFile(); applyChainFile(raw as ChainFile); }
  catch (e) { console.warn('Импорт цепочки отменён:', e); }
}

function applyClickFile(file: ReturnType<typeof serializeClick>): void {
  const res = parseClick(file);
  if (!res.ok) { alert('Пресет повреждён:\n' + res.errors.join('\n')); return; }
  const next = res.pattern;
  pattern.meter = next.meter; pattern.grid = next.grid;
  pattern.bpm = next.bpm; pattern.master = next.master; pattern.notes = next.notes;
  engine.setBpm(pattern.bpm); engine.setMaster(pattern.master); engine.refresh();
  syncRoll(); toolbar.refresh(); autosave();
}

// ── Цели вкл/выкл ──
function setTargetsEnabled(on: boolean): void {
  ui.targetsEnabled = on; persistUi(); applyTargetsVisibility();
}
function applyTargetsVisibility(): void {
  targetsEl.style.display = ui.targetsEnabled ? '' : 'none';
}

// ── Хранилище ──
function autosave(): void { saveCurrent(serializeClick(pattern)); }
function persistTargets(): void { saveJson('metr.targets', targets.map(serializeTarget)); }
function persistChain(): void { saveJson('metr.chain', serializeChain(chain)); }
function persistChainLib(): void { saveJson('metr.chainlib', chainLib); }
function persistUi(): void { saveJson('metr.ui', ui); }

function loadInitialPattern(): Pattern {
  const raw = loadCurrent();
  if (raw) { const res = parseClick(raw); if (res.ok) return res.pattern; }
  return defaultPattern();
}
function loadTargets(): Target[] {
  const arr = loadJson<unknown[]>('metr.targets');
  if (!Array.isArray(arr)) return [];
  const out: Target[] = [];
  for (const raw of arr) { const r = parseTarget(raw); if (r.ok) out.push(r.target); }
  return out;
}
function loadChainState(): Chain {
  const raw = loadJson<unknown>('metr.chain');
  if (raw) { const r = parseChain(raw); if (r.ok) return r.chain; }
  return defaultChain(uid('c'));
}
function applyPersistedTransport(): void {
  const k = loadTransport();
  if (k === 'deadon' || k === 'lookahead') engine.setTransportKind(k);
}

// ── Утилиты ──
function panel(name: string): HTMLDivElement { const d = document.createElement('div'); d.className = `panel panel-${name}`; return d; }
function isTextTarget(t: EventTarget | null): boolean { const e = t as HTMLElement | null; return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT'); }
function slug(s: string): string { return (s || 'metr').replace(/[^\wЀ-ӿ-]+/g, '_').slice(0, 40); }
