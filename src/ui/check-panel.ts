/** Панель проверки попадания: режим, строгость, выбор источника (кнопка/микрофон), калибровка, отчёт. */
import { el, clear } from './dom';
import { presets } from '../core/strictness';
import type { InputDevice, ChannelSel } from '../audio/input/mic';

export type CheckMode = 'off' | 'button' | 'mic';

export interface CheckHost {
  mode(): CheckMode;
  setMode(m: CheckMode): void;
  strictnessIndex(): number;
  setStrictness(i: number): void;
  realtime(): boolean;
  setRealtime(b: boolean): void;
  dyn(): boolean;
  setDyn(b: boolean): void;
  micInputs(): InputDevice[];
  refreshInputs(): void;
  micDevice(): string;
  setMicDevice(id: string): void;
  micChannels(): number;
  micChannel(): ChannelSel;
  setMicChannel(c: ChannelSel): void;
  micSensDb(): number;
  setMicSensDb(db: number): void;
  micLevel(): number;
  calibrateLoopback(): void;
  calibrateTap(): void;
  resetCalibration(): void;
  showReport(): void;
  recording(): boolean;
  setRecording(b: boolean): void;
}

const PCT = 100;
const SENS_DB_MIN = -12, SENS_DB_MAX = 12, SENS_DB_STEP = 0.5, SENS_NUM_STEP = 0.1;

export function createCheckPanel(container: HTMLElement, host: CheckHost) {
  const modeWrap = el('span', { class: 'seg' });
  const strictSel = el('select', { class: 'diag-select', onchange: (e) => host.setStrictness(Number((e.target as HTMLSelectElement).value)) }) as HTMLSelectElement;
  presets().forEach((p, i) => strictSel.append(el('option', { value: i }, [p.name])));
  const rtChk = el('input', { type: 'checkbox', onchange: () => host.setRealtime(rtChk.checked) }) as HTMLInputElement;
  const dynChk = el('input', { type: 'checkbox', onchange: () => host.setDyn(dynChk.checked) }) as HTMLInputElement;
  const calibClickBtn = el('button', { class: 'btn', title: 'По клику: клик должен попадать на вход (лупбэк карты / кабель out→in / колонки у микрофона), вы молчите — не зависит от игры', onclick: () => host.calibrateLoopback() }, ['клик']);
  const calibTapBtn = el('button', { class: 'btn', title: 'По ударам: стучите ровные четверти (для DI без маршрутизации клика). Внимание: включает и ваш собственный сдвиг тянешь/спешишь', onclick: () => host.calibrateTap() }, ['удары']);
  const calibResetBtn = el('button', { class: 'btn btn-x', title: 'Сбросить калибровку (вернуть авто-оценку)', onclick: () => host.resetCalibration() }, ['⟲']);
  const reportBtn = el('button', { class: 'btn', onclick: () => host.showReport() }, ['Отчёт']);

  const row = el('div', { class: 'tb-row' }, [
    el('label', {}, ['ПРОВЕРКА']), modeWrap,
    el('span', { class: 'tb-group' }, [el('label', {}, ['СТРОГОСТЬ']), strictSel]),
    el('label', { class: 'inline-chk' }, [rtChk, el('span', {}, [' реалтайм-метки'])]),
    el('label', { class: 'inline-chk' }, [dynChk, el('span', {}, [' динамика'])]),
    el('span', { class: 'tb-group' }, [el('label', {}, ['КАЛИБРОВКА']), calibClickBtn, calibTapBtn, calibResetBtn]),
    reportBtn,
  ]);

  // Живая диагностика связки «удар → сопоставление» (видна при включённой проверке)
  const checkDbg = el('div', { class: 'check-dbg muted' }, ['—']);

  // Кнопка для ударов
  const tapButton = el('button', { class: 'tap-button' }, ['СТУЧИ ЗДЕСЬ (или любая клавиша, кроме пробела)']);
  const buttonArea = el('div', { class: 'check-area' }, [tapButton]);

  // Микрофон
  const deviceSel = el('select', { class: 'diag-select', onchange: (e) => host.setMicDevice((e.target as HTMLSelectElement).value) }) as HTMLSelectElement;
  const refreshBtn = el('button', { class: 'btn', onclick: () => host.refreshInputs() }, ['Обновить']);
  const channelSel = el('select', { class: 'diag-select', onchange: (e) => { const v = (e.target as HTMLSelectElement).value; host.setMicChannel(v === 'all' ? 'all' : Number(v)); } }) as HTMLSelectElement;
  const sens = el('input', { type: 'range', class: 'master-range', min: SENS_DB_MIN, max: SENS_DB_MAX, step: SENS_DB_STEP,
    oninput: (e) => { const v = Number((e.target as HTMLInputElement).value); sensNum.value = String(v); host.setMicSensDb(v); } }) as HTMLInputElement;
  const sensNum = el('input', { type: 'number', class: 'db-input', min: SENS_DB_MIN, max: SENS_DB_MAX, step: SENS_NUM_STEP,
    onchange: (e) => { let v = Number((e.target as HTMLInputElement).value); if (!Number.isFinite(v)) v = 0; v = Math.max(SENS_DB_MIN, Math.min(SENS_DB_MAX, v)); sens.value = String(v); sensNum.value = String(v); host.setMicSensDb(v); } }) as HTMLInputElement;
  const levelBar = el('div', { class: 'level-fill' });
  const onsetCount = el('span', { class: 'onset-count' }, ['⚡ 0']);
  const recChk = el('input', { type: 'checkbox', onchange: () => host.setRecording(recChk.checked) }) as HTMLInputElement;
  const micStatus = el('div', { class: 'mic-status muted' }, ['']);
  const micArea = el('div', { class: 'check-area' }, [
    el('div', { class: 'plashka' }, ['🎧 Играйте в наушниках, лучше через аудиокарту по кабелю — клик из колонок даёт ложные удары.']),
    micStatus,
    el('div', { class: 'tb-row' }, [
      el('span', { class: 'tb-group' }, [el('label', {}, ['ВХОД']), deviceSel, refreshBtn]),
      el('span', { class: 'tb-group' }, [el('label', {}, ['КАНАЛ']), channelSel]),
      el('span', { class: 'tb-group' }, [el('label', {}, ['ЧУВСТВ.']), sens, sensNum, el('span', { class: 'unit' }, ['дБ'])]),
      el('span', { class: 'tb-group' }, [el('label', {}, ['УРОВЕНЬ']), el('div', { class: 'level-meter' }, [levelBar])]),
      el('span', { class: 'tb-group' }, [el('label', {}, ['АТАК ПОЙМАНО']), onsetCount]),
    ]),
    el('div', { class: 'muted mic-hint' }, ['Играйте — счётчик должен расти на каждую атаку. Если не растёт при движении уровня — поднимите чувствительность; если ловит лишнее — опустите.']),
    el('label', { class: 'inline-chk rec-row' }, [recChk, el('span', {}, [' ⏺ Запись для анализа (WAV + JSON скачаются по «Стоп»)'])]),
  ]);

  container.append(row, checkDbg, buttonArea, micArea);

  function segBtn(label: string, m: CheckMode): HTMLButtonElement {
    return el('button', { class: host.mode() === m ? 'seg-btn active' : 'seg-btn', onclick: () => host.setMode(m) }, [label]);
  }

  function refresh(): void {
    const m = host.mode();
    clear(modeWrap);
    modeWrap.append(segBtn('Выкл', 'off'), segBtn('Кнопка', 'button'), segBtn('Микрофон', 'mic'));
    strictSel.value = String(host.strictnessIndex());
    rtChk.checked = host.realtime();
    dynChk.checked = host.dyn();
    buttonArea.style.display = m === 'button' ? '' : 'none';
    micArea.style.display = m === 'mic' ? '' : 'none';
    checkDbg.style.display = m === 'off' ? 'none' : '';

    clear(deviceSel);
    const inputs = host.micInputs();
    if (!inputs.length) deviceSel.append(el('option', { value: '' }, ['— нажмите «Обновить» —']));
    for (const d of inputs) {
      const opt = el('option', { value: d.deviceId }, [d.label]);
      if (d.deviceId === host.micDevice()) opt.setAttribute('selected', '');
      deviceSel.append(opt);
    }
    deviceSel.value = host.micDevice();

    clear(channelSel);
    const ch = host.micChannels();
    channelSel.append(el('option', { value: 'all' }, [ch > 1 ? `Все входы (${ch})` : 'Моно']));
    for (let i = 0; i < ch; i++) channelSel.append(el('option', { value: i }, [`Вход ${i + 1}`]));
    const cur = host.micChannel();
    channelSel.value = cur === 'all' ? 'all' : String(cur);
    { const db = host.micSensDb(); sens.value = String(db); sensNum.value = String(db); }
    recChk.checked = host.recording();
  }

  let meter = 0;
  function levelTick(): void {
    if (host.mode() === 'mic') { levelBar.style.width = `${Math.round(Math.min(1, host.micLevel()) * PCT)}%`; }
    meter = requestAnimationFrame(levelTick);
  }
  meter = requestAnimationFrame(levelTick);
  void meter;

  function setMicStatus(text: string): void { micStatus.textContent = text; }
  function setOnsetCount(n: number): void { onsetCount.textContent = `⚡ ${n}`; }
  function setCheckDebug(text: string): void { checkDbg.textContent = text; }

  return { refresh, tapButton, setMicStatus, setOnsetCount, setCheckDebug };
}
