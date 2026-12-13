import './styles.css';
/** Metr 2 — склейка интерфейса, движка и хранилища. Этапы 1–4. */
import { LEVEL, CHAIN, GUIDE, CHECK, STRICTNESS, DETECTOR, LATENCY, type GridDuration } from './config/constants';
import {
  type Pattern, type Note, defaultPattern, placeBeats, placeGrid, clampNotesToBar, BEEP_VOICES,
} from './core/pattern';
import { clampBpm, barTicks, barSeconds, type Denominator } from './core/time';
import {
  serializeClick, parseClick, makePreset, type Preset,
  serializeTarget, parseTarget, serializeChain, parseChain, makeChainBundle, uid,
  type Target, type ChainFile,
} from './core/io';
import { type Chain, type TempoPlan, defaultChain } from './core/chain';
import { parseTagDefs, makeTagId, type TagDef } from './core/tags';
import { buildDefaults, applyDefaultMeta, restoreDefaultsInto } from './core/defaults';
import { computeOffsetFromBeats } from './core/calibration';
import type { Result } from './core/matcher';
import { Engine, type SegMeta } from './audio/engine';
import type { HitSource, PlayerHit } from './audio/input/types';
import { TapSource } from './audio/input/tap';
import { MicSource, listInputs, requestPermission, type InputDevice, type ChannelSel } from './audio/input/mic';
import { createRoll } from './ui/roll';
import { createToolbar } from './ui/toolbar';
import { createPresets } from './ui/presets';
import { createTargetEditor } from './ui/target-editor';
import { createChainPanel } from './ui/chain-panel';
import { createCheckPanel, type CheckMode } from './ui/check-panel';
import { showReportModal } from './ui/report-modal';
import { showReviewModal, type ReviewOnset } from './ui/review-view';
import { el } from './ui/dom';
import {
  saveCurrent, loadCurrent, savePresets, loadPresets,
  saveJson, loadJson, downloadJson, downloadWav, pickJsonFile, pickJsonFiles, pickAudioFile,
} from './ui/storage';

const VOICE_LABELS = ['Бип 0', 'Бип 1', 'Бип 2', 'Бип 3', 'Бип 4', 'Сэмпл'];
const MS = 1000;

interface UiState { targetsEnabled: boolean; guideOn: boolean; guideVol: number; guideMode: 'all' | 'countin'; clickSound: boolean; currentTargetId: string; currentChainId: string; }
interface CheckState { strictnessIdx: number; realtime: boolean; dyn: boolean; micDevice: string; micChannel: ChannelSel; micSensDb: number; }

// ── Состояние ──
let pattern: Pattern = loadInitialPattern();
let lastLevel: number = LEVEL.DEFAULT;
let presets: Preset[] = loadPresets();

const uiState: UiState = loadJson<UiState>('metr.ui') ?? { targetsEnabled: false, guideOn: GUIDE.ON_DEFAULT, guideVol: GUIDE.VOL_DEFAULT, guideMode: 'all', clickSound: false, currentTargetId: '', currentChainId: '' };
if (!uiState.guideMode) uiState.guideMode = 'all';
let targets: Target[] = loadTargets();
let chains: Chain[] = loadChainsAndMigrate();
let tagDefs: TagDef[] = parseTagDefs(loadJson<unknown>('metr.tagdefs'));
let targetFilterId: string | null = null;
let chainFilterId: string | null = null;
let targetLevel: number = CHAIN.TARGET_LEVEL_DEFAULT;
// Чистый старт (пустое хранилище): засеять встроенную библиотеку — цепочки-пресеты, их цели и клик.
if (!chains.length) {
  const def = buildDefaults();
  if (def.chains.length) {
    chains = def.chains;
    for (const t of def.targets) if (!targets.some((x) => x.id === t.id)) targets.push(t);
    if (def.click && !loadCurrent()) { pattern = def.click; autosave(); }
    persistTargets(); persistChains();
  }
}
if (!chains.length) chains = [defaultChain(uid('c'))];
if (!targets.length) targets = [makeTarget('Цель 1')];
if (!byId(uiState.currentTargetId)) uiState.currentTargetId = targets[0]!.id;
if (!chains.some((c) => c.id === uiState.currentChainId)) uiState.currentChainId = chains[0]!.id;
migrateDefaultMeta(); // одноразово: имена/теги дефолтов на уже сохранённых целях и цепочках

// проверка
const DB_PER_DECADE = 20;
function dbToSens(db: number): number { return Math.pow(10, db / DB_PER_DECADE); }
const csLoaded = loadJson<CheckState & { micSens?: number }>('metr.check');
const cs: CheckState = csLoaded
  ? { strictnessIdx: csLoaded.strictnessIdx, realtime: csLoaded.realtime, dyn: csLoaded.dyn, micDevice: csLoaded.micDevice, micChannel: csLoaded.micChannel,
      micSensDb: csLoaded.micSensDb ?? (csLoaded.micSens ? Math.round(DB_PER_DECADE * Math.log10(csLoaded.micSens) * 2) / 2 : DETECTOR.SENS_DB_DEFAULT) }
  : { strictnessIdx: STRICTNESS.DEFAULT, realtime: CHECK.REALTIME_DEFAULT, dyn: CHECK.DYN_DEFAULT, micDevice: '', micChannel: 'all', micSensDb: DETECTOR.SENS_DB_DEFAULT };
let checkMode: CheckMode = 'off';
let micInputs: InputDevice[] = [];
let micChannels = 1;
let source: HitSource | null = null;
let calibOffsets: Record<string, number> = loadJson<Record<string, number>>('metr.calib2') ?? {};
let calibrating = false;
let calibBuf: number[] = [];
let hadResults = false;
let previewing = false;
let micOnsets = 0;
let recordArmed = false;
let recActive = false;
let recOnsets: Array<{ time: number; peakDb?: number }> = [];

const engine = new Engine(pattern);
engine.setGuide(uiState.guideOn, uiState.guideVol);
engine.setGuideMode(uiState.guideMode);
engine.setClickSound(!!uiState.clickSound);
engine.setStrictness(cs.strictnessIdx);
engine.setDynCheck(cs.dyn);

// ── DOM ──
const app = document.getElementById('app')!;
const tbEl = mkPanel('toolbar');
const rollEl = mkPanel('roll');
const toggleRow = el('div', { class: 'tb-row' });
const targetsEl = mkPanel('targets');
const presetEl = mkPanel('presets');
app.append(tbEl, rollEl, toggleRow, targetsEl, presetEl);

const targetsChk = el('input', { type: 'checkbox', onchange: () => setTargetsEnabled(targetsChk.checked) }) as HTMLInputElement;
toggleRow.append(el('label', { class: 'big-toggle' }, [targetsChk, el('span', {}, [' Цели и проверка попадания'])]));

const editorBox = el('div', {});
const chainBox = el('div', { class: 'chain-box' });
const checkBox = el('div', { class: 'check-box' });
targetsEl.append(editorBox, chainBox, checkBox);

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
  setMeter(num, den: Denominator) { pattern.meter = { num, den }; pattern.notes = clampNotesToBar(pattern.notes, pattern.meter); engine.refresh(); syncRoll(); toolbar.refresh(); autosave(); },
  setGrid(duration: GridDuration, triplet) { pattern.grid = { duration, triplet }; syncRoll(); toolbar.refresh(); autosave(); },
  setMaster(frac) { engine.setMaster(frac); autosave(); },
  placeBeats() { pattern.notes = placeBeats(pattern.meter, pattern.grid); afterNotes(); },
  placeGrid() { pattern.notes = placeGrid(pattern.meter, pattern.grid); afterNotes(); },
  clearNotes() { pattern.notes = []; afterNotes(); },
  loadSample() { void doLoadSample(); },
  clearSample() { engine.clearSample(); syncRoll(); toolbar.refresh(); },
  hasSample: () => engine.hasSample(),
  clickSound: () => engine.clickSoundOn(),
  setClickSound(on) { uiState.clickSound = on; engine.setClickSound(on); toolbar.refresh(); persistUi(); },
});

const editor = createTargetEditor(editorBox, {
  currentTarget: curTarget,
  targetList: () => filteredTargets(),
  selectTarget(id) { uiState.currentTargetId = id; persistUi(); editor.refresh(); },
  newTarget() { const t = makeTarget(`Цель ${targets.length + 1}`); targets.push(t); uiState.currentTargetId = t.id; persistTargets(); persistUi(); editor.refresh(); chainPanel.refresh(); },
  renameTarget(name) { curTarget().name = name; persistTargets(); editor.refresh(); chainPanel.refresh(); },
  deleteTarget(id) { deleteTarget(id); },
  setTargetMeter(num, den) { const p = curTarget().pattern; p.meter = { num, den }; p.notes = clampNotesToBar(p.notes, p.meter); persistTargets(); editor.refresh(); },
  setTargetGrid(duration, triplet) { curTarget().pattern.grid = { duration, triplet }; persistTargets(); editor.refresh(); },
  exportTarget() { downloadJson(serializeTarget(curTarget()), `${slug(curTarget().name)}.target.json`); },
  importTarget() { void doImportMany(); },
  onTargetEdit(notes) { curTarget().pattern.notes = notes; persistTargets(); },
  targetDefaultLevel: () => targetLevel,
  setTargetDefaultLevel(l) { targetLevel = l; },
  targetPositionTick,
  guideOn: () => uiState.guideOn,
  guideVol: () => uiState.guideVol,
  setGuide(on, vol) { uiState.guideOn = on; uiState.guideVol = vol; engine.setGuide(on, vol); persistUi(); },
  guideMode: () => uiState.guideMode,
  setGuideMode(m) { uiState.guideMode = m; engine.setGuideMode(m); persistUi(); editor.refresh(); },
  previewTarget: () => togglePreview(),
  isPreviewing: () => previewing,
  allTags: () => tagDefs,
  targetTags: () => curTarget().tags,
  toggleTargetTag(id) { toggleTag(curTarget().tags, id); persistTargets(); editor.refresh(); },
  createTargetTag(color, label) { const d = makeTag(color, label); curTarget().tags.push(d.id); persistTagDefs(); persistTargets(); editor.refresh(); chainPanel.refresh(); },
  deleteTag(id) { deleteTagDef(id); },
  targetFilter: () => targetFilterId,
  setTargetFilter(id) { targetFilterId = id; const list = filteredTargets(); if (!list.some((t) => t.id === uiState.currentTargetId) && list[0]) uiState.currentTargetId = list[0].id; persistUi(); editor.refresh(); },
});

const chainPanel = createChainPanel(chainBox, {
  chain: () => curChain(),
  targetList: () => targets.map((t) => ({ id: t.id, name: t.name })),
  activeTargetId: () => uiState.currentTargetId,
  focusTarget(id) { if (byId(id)) { uiState.currentTargetId = id; persistUi(); editor.refresh(); chainPanel.refresh(); } },
  addSegment() { curChain().segments.push({ target: curTarget().id, bars: CHAIN.SEG_BARS_DEFAULT }); persistChains(); chainPanel.refresh(); },
  removeSegment(i) { curChain().segments.splice(i, 1); persistChains(); chainPanel.refresh(); },
  moveSegment(i, dir) { const a = curChain().segments; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; persistChains(); chainPanel.refresh(); },
  setSegmentTarget(i, t) { const s = curChain().segments[i]; if (s) s.target = t; persistChains(); chainPanel.refresh(); },
  setSegmentBars(i, bars) { const s = curChain().segments[i]; if (s) s.bars = bars; persistChains(); chainPanel.refresh(); },
  setLaps(n) { curChain().laps = n; persistChains(); },
  setCountIn(on, bars) { curChain().countIn = { on, bars }; persistChains(); },
  setSegCountIn(on, bars) { curChain().segCountIn = { on, bars }; persistChains(); },
  setTempo(plan: TempoPlan | null) { curChain().tempo = plan; persistChains(); },
  renameChain(name) { curChain().name = name; persistChains(); chainPanel.refresh(); },
  chainList: () => filteredChains().map((c) => ({ id: c.id, name: c.name })),
  currentChainId: () => curChain().id,
  selectChain(id) { uiState.currentChainId = id; persistUi(); chainPanel.refresh(); },
  newChain() { const c = defaultChain(uid('c')); chains.push(c); uiState.currentChainId = c.id; persistChains(); persistUi(); chainPanel.refresh(); },
  duplicateChain() { const c = cloneChain(curChain()); c.id = uid('c'); c.name = curChain().name + ' (копия)'; chains.push(c); uiState.currentChainId = c.id; persistChains(); persistUi(); chainPanel.refresh(); },
  deleteChain(id) { chains = chains.filter((c) => c.id !== id); if (!chains.length) chains = [defaultChain(uid('c'))]; if (!chains.some((c) => c.id === uiState.currentChainId)) uiState.currentChainId = chains[0]!.id; persistChains(); persistUi(); chainPanel.refresh(); },
  exportChain() { downloadJson(bundle(curChain()), `${slug(curChain().name)}.chain.json`); },
  importChain() { void doImportMany(); },
  restoreDefaults() {
    const r = restoreDefaultsInto(chains, targets);
    if (!byId(uiState.currentTargetId)) uiState.currentTargetId = targets[0]!.id;
    if (!chains.some((c) => c.id === uiState.currentChainId)) uiState.currentChainId = chains[0]!.id;
    persistTargets(); persistChains(); persistUi(); editor.refresh(); chainPanel.refresh();
    chainPanel.setStatus(r.chains || r.targets ? `Дефолты восстановлены: +${r.chains} цепочек, +${r.targets} целей` : 'Дефолты обновлены к исходным');
  },
  allTags: () => tagDefs,
  chainTags: () => curChain().tags,
  toggleChainTag(id) { toggleTag(curChain().tags, id); persistChains(); chainPanel.refresh(); },
  createChainTag(color, label) { const d = makeTag(color, label); curChain().tags.push(d.id); persistTagDefs(); persistChains(); chainPanel.refresh(); editor.refresh(); },
  deleteTag(id) { deleteTagDef(id); },
  chainFilter: () => chainFilterId,
  setChainFilter(id) { chainFilterId = id; const list = filteredChains(); if (!list.some((c) => c.id === uiState.currentChainId) && list[0]) uiState.currentChainId = list[0].id; persistUi(); chainPanel.refresh(); },
});

const checkPanel = createCheckPanel(checkBox, {
  mode: () => checkMode,
  setMode(m) { void setCheckMode(m); },
  strictnessIndex: () => cs.strictnessIdx,
  setStrictness(i) { cs.strictnessIdx = i; engine.setStrictness(i); persistCheck(); },
  realtime: () => cs.realtime,
  setRealtime(b) { cs.realtime = b; persistCheck(); },
  dyn: () => cs.dyn,
  setDyn(b) { cs.dyn = b; engine.setDynCheck(b); persistCheck(); },
  micInputs: () => micInputs,
  refreshInputs() { void doRefreshInputs(); },
  micDevice: () => cs.micDevice,
  setMicDevice(id) { void setMicDevice(id); },
  micChannels: () => micChannels,
  micChannel: () => cs.micChannel,
  setMicChannel(c) { void setMicChannel(c); },
  micSensDb: () => cs.micSensDb,
  setMicSensDb(db) { cs.micSensDb = db; (source as MicSource | null)?.setSens?.(dbToSens(db)); persistCheck(); },
  micLevel: () => source?.level() ?? 0,
  calibrateLoopback() { void startCalibration('loopback'); },
  calibrateTap() { void startCalibration('tap'); },
  resetCalibration() { resetCalibration(); },
  showReport() { openReport(); },
  recording: () => recordArmed,
  setRecording(b) { recordArmed = b; },
});

const presetsUi = createPresets(presetEl, {
  presets: () => presets,
  savePreset(name) { presets = presets.filter((p) => p.name !== name); presets.push(makePreset(name, pattern)); savePresets(presets); presetsUi.refresh(); },
  loadPreset(name) { const p = presets.find((x) => x.name === name); if (p) applyClickFile(p.file); },
  deletePreset(name) { presets = presets.filter((p) => p.name !== name); savePresets(presets); presetsUi.refresh(); },
  exportCurrent() { downloadJson(serializeClick(pattern), 'metr-click.json'); },
  importFile() { void doImportClick(); },
});

engine.onSegment((meta) => onSegment(meta));
engine.onDetectorHint((ms) => { if (source instanceof MicSource) source.setRefractory(ms); });
engine.onEnd(() => { stopPlayheads(); chainPanel.setStatus('Готово'); toolbar.refresh(); endSession(); });
engine.onResult((r) => onCheckResult(r));

// ── Первичная отрисовка ──
targetsChk.checked = uiState.targetsEnabled;
applyTargetsVisibility();
syncRoll(); toolbar.refresh(); presetsUi.refresh(); editor.refresh(); chainPanel.refresh(); checkPanel.refresh();

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !isTextTarget(e.target)) { e.preventDefault(); togglePlay(); }
});

// ── Клик ──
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
  if (previewing) return engine.playing ? engine.positionTick() : null;
  const cp = engine.chainPosition();
  if (cp && (cp.meta.iter.phase === 'seg' || cp.meta.iter.phase === 'segcountin') && cp.meta.iter.target === uiState.currentTargetId) return cp.tickInBar;
  return null;
}

function togglePlay(): void {
  if (engine.playing) { const wasPreview = previewing; previewing = false; engine.stop(); stopPlayheads(); chainPanel.setStatus('—'); toolbar.refresh(); editor.refresh(); if (!wasPreview) endSession(); return; }
  if (canPlayChain()) {
    hadResults = false; editor.clearMarks();
    if (recordArmed && checkMode === 'mic' && source instanceof MicSource) { recOnsets = []; recActive = true; source.startRecording(); }
    void engine.playChain(curChain(), targetsMap()).then(() => { roll.startPlayhead(); editor.startPlayhead(); startStatus(); toolbar.refresh(); });
  } else {
    void engine.play().then(() => { roll.startPlayhead(); toolbar.refresh(); });
  }
}
function canPlayChain(): boolean { const c = curChain(); return uiState.targetsEnabled && c.segments.length > 0 && c.segments.every((s) => !!byId(s.target)); }

function togglePreview(): void {
  if (previewing) { previewing = false; engine.stop(); stopPlayheads(); editor.refresh(); toolbar.refresh(); return; }
  if (engine.playing) { engine.stop(); stopPlayheads(); chainPanel.setStatus('—'); }
  previewing = true;
  void engine.previewTarget(curTarget().pattern).then(() => { editor.startPlayhead(); editor.refresh(); toolbar.refresh(); });
}
function stopPlayheads(): void { roll.stopPlayhead(); editor.stopPlayhead(); stopStatus(); }

let statusRaf = 0;
function startStatus(): void { if (!statusRaf) statusRaf = requestAnimationFrame(statusTick); }
function stopStatus(): void { if (statusRaf) cancelAnimationFrame(statusRaf); statusRaf = 0; }
function statusTick(): void {
  engine.pollMisses();
  if (checkMode !== 'off') checkPanel.setCheckDebug(engine.checkDebug());
  const cp = engine.chainPosition();
  if (cp) {
    const it = cp.meta.iter;
    if (it.phase === 'countin') chainPanel.setStatus(`Отсчёт… ${it.n + 1} · ${Math.round(it.bpm)} BPM`);
    else if (it.phase === 'segcountin') chainPanel.setStatus(`Подготовка → сегмент ${it.segIndex + 1}/${curChain().segments.length} (${targetName(it.target)}) · превью · такт ${cp.barInSeg + 1}/${it.bars} · ${Math.round(it.bpm)} BPM`);
    else {
      const laps = curChain().laps > 0 ? `/${curChain().laps}` : '';
      chainPanel.setStatus(`Круг ${it.lap + 1}${laps} · сегмент ${it.segIndex + 1}/${curChain().segments.length} (${targetName(it.target)}) · такт ${cp.barInSeg + 1}/${it.bars} · ${Math.round(it.bpm)} BPM`);
    }
  }
  statusRaf = requestAnimationFrame(statusTick);
}

function onSegment(meta: SegMeta | null): void {
  if (meta && (meta.iter.phase === 'seg' || meta.iter.phase === 'segcountin') && byId(meta.iter.target)) { uiState.currentTargetId = meta.iter.target; editor.refresh(); editor.clearMarks(); }
}

function onCheckResult(r: Result): void {
  if (!cs.realtime) return;
  const color = r.kind === 'miss' ? '#ff5a3c' : r.kind === 'extra' ? '#b06cff'
    : r.klass === 'exact' ? '#2fae57' : r.klass === 'close' ? '#ffc40c' : '#ff9a3c';
  const side = r.kind === 'hit' && r.devSec !== undefined ? (r.devSec < 0 ? 'early' : r.devSec > 0 ? 'late' : '') : '';
  const tick = r.meta?.noteTick ?? engine.chainPosition()?.tickInBar ?? 0;
  editor.addMark(tick, color, side);
}

// ── Проверка: источники ──
async function setCheckMode(m: CheckMode): Promise<void> {
  await stopSource();
  checkMode = m;
  engine.setCheckActive(m !== 'off');
  checkPanel.refresh();
  if (m === 'button') startTap();
  else if (m === 'mic') await startMic();
}
function startTap(): void {
  source = new TapSource({ button: checkPanel.tapButton, perfToCtx: (p) => engine.perfToCtx(p), offsetSec: () => 0 });
  source.start(onSourceHit);
}
/** Запуск микрофона. При ошибке режим НЕ сбрасывается — показываем причину. */
async function startMic(): Promise<void> {
  micOnsets = 0; checkPanel.setOnsetCount(0);
  if (!MicSource.available()) {
    checkPanel.setMicStatus('Микрофон недоступен в этом контексте. Нужен https или http://localhost — внутри предпросмотра-артефакта микрофон заблокирован браузером. Запустите приложение: npm run dev.');
    return;
  }
  checkPanel.setMicStatus('Запрашиваю доступ к микрофону…');
  try {
    await engine.resume();
    const s = new MicSource(engine.audioContext(), cs.micDevice, cs.micChannel, dbToSens(cs.micSensDb));
    await s.start(onSourceHit);
    source = s;
    micChannels = s.channelCount();
    if (cs.micChannel !== 'all' && cs.micChannel >= micChannels) cs.micChannel = 'all';
    try { micInputs = await listInputs(); if (!cs.micDevice && micInputs[0]) cs.micDevice = micInputs[0].deviceId; } catch { /* метки позже */ }
    persistCheck();
    const hintMs = s.inputLatencyHintSec() * MS;
    checkPanel.setMicStatus(`Готово. Каналов: ${micChannels}. Задержка входа по данным карты: ${hintMs > 0 ? hintMs.toFixed(0) + ' мс' : 'не сообщается, использую оценку'}.`);
    checkPanel.refresh();
  } catch (e) {
    source = null;
    checkPanel.setMicStatus('Не удалось включить микрофон: ' + errMsg(e) + '. Проверьте разрешение в браузере и выбранный вход.');
    checkPanel.refresh();
  }
}
async function doRefreshInputs(): Promise<void> {
  try {
    if (MicSource.available()) await requestPermission();
    micInputs = await listInputs();
    if (!cs.micDevice && micInputs[0]) cs.micDevice = micInputs[0].deviceId;
    persistCheck(); checkPanel.refresh();
    if (checkMode === 'mic' && !source) await startMic();
  } catch (e) { checkPanel.setMicStatus('Нет доступа к аудиовходам: ' + errMsg(e)); }
}
async function setMicDevice(id: string): Promise<void> { cs.micDevice = id; persistCheck(); if (checkMode === 'mic') { await stopSource(); await startMic(); } }
async function setMicChannel(c: ChannelSel): Promise<void> { cs.micChannel = c; persistCheck(); if (checkMode === 'mic') { await stopSource(); await startMic(); } }
async function stopSource(): Promise<void> { source?.stop(); source = null; }
function errMsg(e: unknown): string {
  if (e instanceof Error) return e.name === 'NotAllowedError' ? 'доступ запрещён' : e.name === 'NotFoundError' ? 'устройство не найдено' : e.message;
  return String(e);
}

function onSourceHit(h: PlayerHit): void {
  if (checkMode === 'mic') { micOnsets += 1; checkPanel.setOnsetCount(micOnsets); }
  if (recActive) recOnsets.push({ time: h.time, peakDb: h.peakDb });
  if (calibrating) { calibBuf.push(h.time); return; } // raw-время удара для калибровки
  if (!engine.inChain()) return; // проверка только во время цепочки
  hadResults = true;
  engine.onPlayerHit(h.time + calibOffset(), h.peakDb);
}
function calibOffset(): number { const v = calibOffsets[inputKey()]; return v !== undefined ? v : autoBaselineSec(); }
// Авто-база (player-independent): задержка входного тракта из API + детерминированная задержка детектора.
function autoBaselineSec(): number {
  if (checkMode !== 'mic') return 0;
  const hint = source instanceof MicSource ? source.inputLatencyHintSec() : 0;
  return -(hint + LATENCY.AUTO_DSP_MS / MS);
}
function inputKey(): string { return checkMode === 'mic' ? `mic:${cs.micDevice}:${cs.micChannel}` : 'button'; }

// ── Калибровка ──
type CalibMode = 'loopback' | 'tap';
let calibToken = 0;
// loopback — игрок молчит, клик попадает на вход (лупбэк карты, патч-кабель out→in,
//   колонки/микрофон); меряем приход самого клика → round-trip, не зависит от игры.
// tap — игрок стучит ровные четверти (для DI без маршрутизации клика на вход);
//   честно включает собственный сдвиг игрока (тянешь/спешишь).
async function startCalibration(mode: CalibMode): Promise<void> {
  if (checkMode === 'off') { alert('Сначала выберите источник проверки (Кнопка или Микрофон).'); return; }
  if (engine.playing) engine.stop();
  stopPlayheads();
  const token = ++calibToken;
  calibBuf = []; calibrating = false;
  engine.beginCalib();
  await engine.play();
  roll.startPlayhead(); toolbar.refresh();
  const barSec = barSeconds(pattern.meter, pattern.bpm);
  const settleMs = LATENCY.CALIB_COUNTIN_BARS * barSec * MS;
  const measureMs = LATENCY.CALIB_BARS_DEFAULT * barSec * MS;
  chainPanel.setStatus(mode === 'loopback'
    ? `Калибровка по клику: НЕ играйте — клик должен попадать на ВХОД (лупбэк карты / кабель out→in / колонки у микрофона)…`
    : `Калибровка по ударам: отсчёт ${LATENCY.CALIB_COUNTIN_BARS} такта, затем стучите ровные четверти…`);
  window.setTimeout(() => {
    if (token !== calibToken || !engine.playing) return;
    calibBuf = []; calibrating = true;
    chainPanel.setStatus(mode === 'loopback'
      ? `Калибровка по клику: слушаю клик на входе ${LATENCY.CALIB_BARS_DEFAULT} такта…`
      : `Калибровка по ударам: считаю — ровные четверти ${LATENCY.CALIB_BARS_DEFAULT} такта…`);
    window.setTimeout(() => {
      if (token !== calibToken) return;
      calibrating = false;
      const beats = engine.endCalib();
      engine.stop(); stopPlayheads(); toolbar.refresh();
      finishCalibration(mode, beats);
    }, measureMs);
  }, settleMs);
}
function finishCalibration(mode: CalibMode, beats: number[]): void {
  const heard = calibBuf.length;
  const c = computeOffsetFromBeats(calibBuf, beats, engine.outputLatencySec());
  if (c.n < LATENCY.CALIB_MIN_HITS) {
    chainPanel.setStatus(mode === 'loopback'
      ? `Калибровка по клику: клик не слышен на входе (${heard}/${beats.length}). Включите лупбэк карты, патч-кабель out→in, или колонки/микрофон. Пока авто-оценка ${(autoBaselineSec() * MS).toFixed(0)} мс.`
      : `Калибровка по ударам: мало ударов (${c.n}). Стучите ровнее и громче.`);
    return;
  }
  if (mode === 'loopback' && heard < beats.length * LATENCY.CALIB_LOOPBACK_MINFRAC) {
    chainPanel.setStatus(`Калибровка по клику: клик слышен слабо (${heard}/${beats.length}) — проверьте маршрут/громкость. Авто-оценка ${(autoBaselineSec() * MS).toFixed(0)} мс.`); return;
  }
  if (Math.abs(c.offsetSec) * MS > LATENCY.CALIB_MAX_MS) {
    chainPanel.setStatus(`Калибровка: сдвиг ${(c.offsetSec * MS).toFixed(0)} мс вне нормы (±${LATENCY.CALIB_MAX_MS} мс) — не сохранено.`); return;
  }
  calibOffsets[inputKey()] = c.offsetSec; persistCalib();
  const tag = mode === 'loopback' ? 'по клику' : 'по ударам (вкл. твой сдвиг)';
  chainPanel.setStatus(`Калибровка ${tag}: сдвиг ${(c.offsetSec * MS).toFixed(1)} мс, разброс ${c.spreadMs.toFixed(1)} мс (${c.n})`);
}
function resetCalibration(): void {
  calibToken += 1; calibrating = false;
  delete calibOffsets[inputKey()]; persistCalib();
  if (engine.playing) { engine.stop(); stopPlayheads(); toolbar.refresh(); }
  chainPanel.setStatus(`Калибровка сброшена — действует авто-оценка ${(autoBaselineSec() * MS).toFixed(0)} мс`);
}

// ── Запись для анализа и пост-сессионный разбор ──
let lastRec: { samples: Float32Array; startTime: number; sampleRate: number } | null = null;

function finishRecording(): boolean {
  if (!recActive) return false;
  recActive = false;
  if (!(source instanceof MicSource)) { lastRec = null; return false; }
  const rec = source.stopRecording();
  if (rec.samples.length === 0) { chainPanel.setStatus('Запись пуста (нет аудио со входа)'); lastRec = null; return false; }
  lastRec = rec;
  return true;
}

/** Конец сессии: записанную — в разбор, остальные — в текстовый отчёт. */
function endSession(): void {
  const recorded = finishRecording();
  if (recorded && lastRec && engine.expectedFull().length > 0) openReview();
  else maybeReport();
}

function openReview(): void {
  const rec = lastRec; if (!rec) return;
  const secs = (rec.samples.length / rec.sampleRate).toFixed(1);
  chainPanel.setStatus(`Запись готова: ${secs} c · разбор открыт`);
  showReviewModal({
    samples: rec.samples, sampleRate: rec.sampleRate, startCtxTime: rec.startTime,
    expected: engine.expectedFull(),
    onsets: recOnsets.map((o) => ({ time: o.time, peakDb: o.peakDb })),
    strictnessName: STRICTNESS.PRESETS[cs.strictnessIdx]?.name ?? '',
    bpm: curChain().tempo?.start ?? pattern.bpm,
    beatsPerBar: pattern.meter.num,
    gridDiv: Number(pattern.grid.duration.split('/')[1]) || 8,
    gridTup: pattern.grid.triplet ? 3 : 1,
  }, {
    onReport: () => openReport(),
    onDownload: (onsets: ReviewOnset[], nudgeSec: number) => {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      downloadWav(rec.samples, rec.sampleRate, `metr-live-${stamp}.wav`);
      downloadJson(captureJson(rec.sampleRate, rec.startTime, onsets, nudgeSec), `metr-live-${stamp}.json`);
    },
  });
}
function captureJson(sampleRate: number, audioStartCtxTime: number, editedOnsets?: ReviewOnset[], nudgeSec = 0): unknown {
  return {
    app: 'metr', kind: 'live-capture', version: 1,
    recorded: new Date().toISOString(),
    sampleRate, audioStartCtxTime, outputLatencySec: engine.outputLatencySec(), sensDb: cs.micSensDb, sens: dbToSens(cs.micSensDb),
    note: 'времена expected/onsets/results — в шкале AudioContext.currentTime; sampleIndex = round((time - audioStartCtxTime) * sampleRate)',
    bpm: curChain().tempo?.start ?? pattern.bpm, strictness: STRICTNESS.PRESETS[cs.strictnessIdx]?.name, strictnessIdx: cs.strictnessIdx,
    detector: DETECTOR,
    chain: { name: curChain().name, laps: curChain().laps, countIn: curChain().countIn, segCountIn: curChain().segCountIn, tempo: curChain().tempo, segments: curChain().segments },
    guideMode: uiState.guideMode, guideOn: engine.guideEnabled(),
    targets: targets.map((t) => ({ id: t.id, name: t.name, meter: t.pattern.meter, notes: t.pattern.notes })),
    expected: engine.expectedLog(),
    onsets: recOnsets,
    editedOnsets, nudgeSec,
    results: engine.checkResults(),
  };
}

// ── Отчёт ──
function maybeReport(): void { if (checkMode !== 'off' && hadResults) openReport(); }
function openReport(): void {
  const rep = engine.report();
  showReportModal(rep, engine.checkResults(), () => downloadJson({ app: 'metr', kind: 'report', version: 1, strictness: STRICTNESS.PRESETS[cs.strictnessIdx]?.name, report: rep }, 'metr-report.json'));
}

// ── Цели ──
function curTarget(): Target { return byId(uiState.currentTargetId) ?? targets[0]!; }
function byId(id: string): Target | undefined { return targets.find((t) => t.id === id); }
function targetName(id: string): string { return byId(id)?.name ?? '?'; }
function targetsMap(): Map<string, Pattern> { return new Map(targets.map((t) => [t.id, t.pattern])); }
function makeTarget(name: string): Target { return { id: uid('t'), name, pattern: { meter: { ...pattern.meter }, grid: { ...pattern.grid }, bpm: pattern.bpm, master: 1, notes: [] }, tags: [] }; }
function deleteTarget(id: string): void {
  targets = targets.filter((t) => t.id !== id);
  if (!targets.length) targets = [makeTarget('Цель 1')];
  if (!byId(uiState.currentTargetId)) uiState.currentTargetId = targets[0]!.id;
  for (const c of chains) c.segments = c.segments.filter((s) => byId(s.target));
  persistTargets(); persistChains(); persistUi(); editor.refresh(); chainPanel.refresh();
}

// ── Цепочка/библиотека ──
function cloneChain(c: Chain): Chain { return { id: c.id, name: c.name, segments: c.segments.map((s) => ({ ...s })), laps: c.laps, countIn: { ...c.countIn }, segCountIn: { ...c.segCountIn }, tempo: c.tempo ? { ...c.tempo } : null, tags: [...c.tags] }; }
function curChain(): Chain { return chains.find((c) => c.id === uiState.currentChainId) ?? chains[0]!; }
function bundle(c: Chain): ChainFile { return makeChainBundle(c, new Map(targets.map((t) => [t.id, t])), pattern); }

// ── Импорт ──
async function doLoadSample(): Promise<void> { try { const buf = await pickAudioFile(); await engine.loadSample(buf); syncRoll(); toolbar.refresh(); } catch (e) { console.warn('Сэмпл не загружен:', e); } }
async function doImportClick(): Promise<void> { try { const raw = await pickJsonFile(); const res = parseClick(raw); if (res.ok) applyClickFile(serializeClick(res.pattern)); else alert('Ошибки импорта:\n' + res.errors.join('\n')); } catch (e) { console.warn('Импорт отменён:', e); } }
async function doImportMany(): Promise<void> {
  try {
    const files = await pickJsonFiles();
    let nt = 0, nc = 0, ncl = 0; const errs: string[] = [];
    for (const { name, data } of files) {
      if (!data || typeof data !== 'object') { errs.push(`${name}: не JSON-объект`); continue; }
      const kind = (data as { kind?: unknown }).kind;
      if (kind === 'target') {
        const r = parseTarget(data);
        if (r.ok) { const t = r.target; if (byId(t.id)) t.id = uid('t'); targets.push(t); uiState.currentTargetId = t.id; nt++; }
        else errs.push(`${name}: ${r.errors.join('; ')}`);
      } else if (kind === 'chain') {
        const r = parseChain(data);
        if (r.ok) {
          for (const t of r.targets) if (!byId(t.id)) targets.push(t);
          let c = r.chain; if (chains.some((x) => x.id === c.id)) { c = cloneChain(c); c.id = uid('c'); }
          chains.push(c); uiState.currentChainId = c.id;
          if (r.click) applyClickFile(serializeClick(r.click)); nc++;
        } else errs.push(`${name}: ${r.errors.join('; ')}`);
      } else if (kind === 'click') {
        const r = parseClick(data);
        if (r.ok) { applyClickFile(serializeClick(r.pattern)); ncl++; }
        else errs.push(`${name}: ${r.errors.join('; ')}`);
      } else errs.push(`${name}: неизвестный тип (kind=${String(kind)})`);
    }
    persistTargets(); persistChains(); persistUi(); editor.refresh(); chainPanel.refresh();
    const parts = [nt ? `${nt} целей` : '', nc ? `${nc} цепочек` : '', ncl ? `${ncl} кликов` : ''].filter(Boolean);
    chainPanel.setStatus(parts.length ? `Импортировано: ${parts.join(', ')}` : 'Ничего не импортировано');
    if (errs.length) alert('Пропущены файлы:\n' + errs.join('\n'));
  } catch (e) { console.warn('Импорт отменён:', e); }
}

function applyClickFile(file: ReturnType<typeof serializeClick>): void {
  const res = parseClick(file);
  if (!res.ok) { alert('Пресет повреждён:\n' + res.errors.join('\n')); return; }
  const next = res.pattern;
  pattern.meter = next.meter; pattern.grid = next.grid; pattern.bpm = next.bpm; pattern.master = next.master; pattern.notes = next.notes;
  engine.setBpm(pattern.bpm); engine.setMaster(pattern.master); engine.refresh();
  syncRoll(); toolbar.refresh(); autosave();
}

// ── Цели вкл/выкл ──
function setTargetsEnabled(on: boolean): void { uiState.targetsEnabled = on; persistUi(); applyTargetsVisibility(); }
function applyTargetsVisibility(): void { targetsEl.style.display = uiState.targetsEnabled ? '' : 'none'; }

// ── Хранилище ──
function autosave(): void { saveCurrent(serializeClick(pattern)); }
function persistTargets(): void { saveJson('metr.targets', targets.map(serializeTarget)); }
function persistChains(): void { saveJson('metr.chains', chains.map(serializeChain)); }
function persistUi(): void { saveJson('metr.ui', uiState); }
function persistTagDefs(): void { saveJson('metr.tagdefs', tagDefs); }
function filteredTargets(): Target[] { const f = targetFilterId; return f ? targets.filter((t) => t.tags.includes(f)) : targets; }
function filteredChains(): Chain[] { const f = chainFilterId; return f ? chains.filter((c) => c.tags.includes(f)) : chains; }
function toggleTag(arr: string[], id: string): void { const i = arr.indexOf(id); if (i < 0) arr.push(id); else arr.splice(i, 1); }
function makeTag(color: string, label: string): TagDef { const d: TagDef = label ? { id: makeTagId(), color, label } : { id: makeTagId(), color }; tagDefs.push(d); return d; }
function deleteTagDef(id: string): void {
  tagDefs = tagDefs.filter((t) => t.id !== id);
  for (const t of targets) t.tags = t.tags.filter((x) => x !== id);
  for (const c of chains) c.tags = c.tags.filter((x) => x !== id);
  if (targetFilterId === id) targetFilterId = null;
  if (chainFilterId === id) chainFilterId = null;
  persistTagDefs(); persistTargets(); persistChains(); editor.refresh(); chainPanel.refresh();
}
function persistCheck(): void { saveJson('metr.check', cs); }
function persistCalib(): void { saveJson('metr.calib2', calibOffsets); }

/** Одноразово переносит стандартные имена и теги дефолтов на уже сохранённые цели/цепочки (по id). */
function migrateDefaultMeta(): void {
  const VER = 1;
  if ((loadJson<number>('metr.seedmeta') ?? 0) >= VER) return;
  if (applyDefaultMeta(chains, targets)) { persistChains(); persistTargets(); }
  saveJson('metr.seedmeta', VER);
}
function loadInitialPattern(): Pattern { const raw = loadCurrent(); if (raw) { const res = parseClick(raw); if (res.ok) return res.pattern; } return defaultPattern(); }
function loadTargets(): Target[] { const arr = loadJson<unknown[]>('metr.targets'); if (!Array.isArray(arr)) return []; const out: Target[] = []; for (const raw of arr) { const r = parseTarget(raw); if (r.ok) out.push(r.target); } return out; }
function loadChainsAndMigrate(): Chain[] {
  const stored = loadJson<unknown[]>('metr.chains');
  if (Array.isArray(stored)) {
    const out: Chain[] = [];
    for (const raw of stored) { const r = parseChain(raw); if (r.ok) out.push(r.chain); }
    if (out.length) return out;
  }
  // миграция со старой схемы (metr.chain + metr.chainlib), с переносом встроенных целей
  const out: Chain[] = [];
  const lib = loadJson<unknown[]>('metr.chainlib');
  if (Array.isArray(lib)) for (const raw of lib) {
    const r = parseChain(raw);
    if (r.ok) { out.push(r.chain); for (const t of r.targets) if (!targets.some((x) => x.id === t.id)) targets.push(t); }
  }
  const active = loadJson<unknown>('metr.chain');
  if (active) { const r = parseChain(active); if (r.ok && !out.some((c) => c.id === r.chain.id)) out.push(r.chain); }
  return out; // посев дефолтов — в init (buildDefaults)
}

// ── Утилиты ──
function mkPanel(name: string): HTMLDivElement { const d = document.createElement('div'); d.className = `panel panel-${name}`; return d; }
function isTextTarget(t: EventTarget | null): boolean { const e = t as HTMLElement | null; return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT'); }
function slug(s: string): string { return (s || 'metr').replace(/[^\wЀ-ӿ-]+/g, '_').slice(0, 40); }
