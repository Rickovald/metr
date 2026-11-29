/** Исходник AudioWorkletProcessor-детектора атак. Грузится через Blob-URL (работает и в single-file). */
import { DETECTOR } from '../../config/constants';

export const ONSET_PROCESSOR_NAME = 'metr-onset';

/** Код процессора как строка (исполняется в контексте AudioWorkletGlobalScope). */
export const ONSET_PROCESSOR_SRC = `
const K_MAD = ${DETECTOR.K_MAD};
const REARM = ${DETECTOR.REARM};
const FLOOR = ${DETECTOR.FLOOR};
const PREEMPH = 0.97;
function median(a){ if(!a.length) return 0; const s=[...a].sort((x,y)=>x-y); return s[s.length>>1]; }
class OnsetProcessor extends AudioWorkletProcessor {
  constructor(opt){
    super();
    const p = (opt && opt.processorOptions) || {};
    this.sens = p.sens || 1;
    this.guard = (p.guardMs || 30) / 1000;
    this.hop = p.hop || 128;
    this.histLen = Math.max(8, Math.floor(((p.threshWindowMs||1000)/1000) * sampleRate / this.hop));
    this.prevX = 0; this.slow = 0; this.lvl = 0; this.lastOnset = -1; this.armed = true;
    this.hist = [];
    this.port.onmessage = (e)=>{ if(e.data && e.data.sens!==undefined) this.sens = e.data.sens; };
  }
  process(inputs){
    const input = inputs[0];
    const ch = input && input[0];
    if(!ch){ return true; }
    let energy=0, peak=0, px=this.prevX;
    for(let i=0;i<ch.length;i++){
      const x=ch[i]; const y=x - PREEMPH*px; px=x;
      energy += y*y; const a = x<0?-x:x; if(a>peak) peak=a;
    }
    this.prevX = px;
    const rms = Math.sqrt(energy/ch.length);
    this.lvl = 0.85*this.lvl + 0.15*rms;
    const nov = Math.max(0, rms - this.slow);
    this.slow = 0.9*this.slow + 0.1*rms;
    this.hist.push(nov); if(this.hist.length>this.histLen) this.hist.shift();
    const thr = this.threshold() / Math.max(0.0001, this.sens);
    const t = currentTime;
    if(this.armed && nov > thr && peak > FLOOR && (this.lastOnset<0 || (t-this.lastOnset) > this.guard)){
      this.lastOnset = t; this.armed = false;
      const db = 20*Math.log10(peak + 1e-9);
      this.port.postMessage({ type:'onset', time:t, peakDb:db });
    } else if(!this.armed && nov < thr*REARM){
      this.armed = true; // перевзвод после спада — один удар = одно срабатывание
    }
    // уровень для индикатора — изредка
    if((currentFrame % (this.hop*8)) === 0){ this.port.postMessage({ type:'level', level: Math.min(1, this.lvl*4) }); }
    return true;
  }
  threshold(){
    if(this.hist.length<8) return 1e9;
    const med = median(this.hist);
    const mad = median(this.hist.map(v=> v>med? v-med : med-v));
    return med + K_MAD*(mad || med || 1e-6) + 1e-6;
  }
}
registerProcessor('${ONSET_PROCESSOR_NAME}', OnsetProcessor);
`;
