// ai_assisted: true · ai_role: 合成音配方與播放 · human_curator: "@iotya" · human_reviewed: false
// 聲音入口。unlock() 要在使用者手勢裡呼叫，之前不建立 AudioContext。
// 沒有 Web Audio 時 available 為 false，其餘方法照樣可以呼叫，只是沒有作用。
import { createRng } from '../logic/rng.js';
import { createCueMap } from './cues.js';
import { noiseBuffer, playLayers, createPanner, place, orient, softClip } from './graph.js';
import { createBeds } from './beds.js';
import { createMusic, expandScores, SCORE_FILES } from './music.js';

export const MAX_VOICES = 26;
const MASK_DEPTH = 0.94;                 // windMask 為 1 時，提示音剩多少（1 − 這個值）
const VOLUMES = { master: 1, sfx: 1, music: 1, ambience: 1 };
const MUSIC_LEVEL = 0.5, DUCKED = 0.3;

async function loadScores() {
  const entries = await Promise.all(Object.entries(SCORE_FILES).map(async ([id, file]) => {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error(`music ${file}: HTTP ${response.status}`);
    return [id, await response.json()];
  }));
  return expandScores(Object.fromEntries(entries));
}

/**
 * listener 可省略；給了 { context } 就沿用那個 AudioContext（例如 THREE.AudioListener）。
 * AudioContextClass、scores 給測試注入。onError 收到樂譜載入失敗之類的錯誤。
 */
export function createAudio({ listener = null, AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext, scores = null, onError = e => console.error('[f088 audio]', e) } = {}) {
  const rng = createRng(8850), map = createCueMap({ rng }), volumes = { ...VOLUMES }, unknown = new Set();
  const state = { zone: 'gate', windMask: 0, bossPhase: 0, clock: 0 };
  let io = null, muted = false, voices = [], duckUntil = 0, disposed = false;

  function build() {
    const context = listener?.context ?? new AudioContextClass(), t = context.currentTime;
    const gain = (v, out) => { const g = context.createGain(); g.gain.setValueAtTime(v, t); if (out) g.connect(out); return g; };
    const clip = softClip(context), press = context.createDynamicsCompressor();
    for (const [k, v] of Object.entries({ threshold: -16, knee: 12, ratio: 5, attack: 0.003, release: 0.18 })) press[k].setValueAtTime(v, t);
    clip.connect(context.destination);
    const master = gain(muted ? 0 : volumes.master, clip);
    press.connect(master);
    const sfx = gain(volumes.sfx, press), ambience = gain(volumes.ambience, press), music = gain(volumes.music * MUSIC_LEVEL, press);
    // 880 Hz 以上留給板鳴：兩段低通疊起來
    const low = [0, 1].map(() => { const b = context.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(880, t); b.Q.setValueAtTime(-3, t); return b; });
    const duck = gain(1, low[0]);
    low[0].connect(low[1]); low[1].connect(music);
    const noise = noiseBuffer(context, rng);
    io = { context, master, sfx, ambience, music, duck, noise, bus: { cue: gain(1, sfx), boss: gain(1, sfx), self: gain(1, sfx) }, beds: null, score: null };
    io.beds = createBeds(context, { ambience, boss: io.bus.boss, noise, rng });
    const ready = s => { if (!disposed) io.score = createMusic(context, duck, s); };
    if (scores) ready(scores);
    else loadScores().then(ready, onError);
  }

  function play(cue) {
    const { context, bus, noise } = io, now = context.currentTime;
    voices = voices.filter(v => v.end > now);
    if (voices.length >= MAX_VOICES) {
      const weakest = voices.reduce((a, b) => (b.priority < a.priority || (b.priority === a.priority && b.end < a.end) ? b : a));
      if (weakest.priority > cue.priority) return;
      weakest.out.gain.setTargetAtTime(0, now, 0.008);
      weakest.handle.stop(now + 0.05);
      voices.splice(voices.indexOf(weakest), 1);
    }
    const out = context.createGain();
    out.gain.setValueAtTime(cue.gain, now);
    if (cue.pos) {
      const pan = createPanner(context, { pos: cue.pos, ref: cue.ref, rolloff: cue.rolloff, sharp: cue.priority >= 3 });
      out.connect(pan); pan.connect(bus[cue.bus]);
    } else out.connect(bus[cue.bus]);
    const handle = playLayers(context, cue.layers, out, now + 0.005 + cue.delay, { noise, rng });
    voices.push({ out, handle, end: handle.end, priority: cue.priority });
    if (cue.duck) duckUntil = Math.max(duckUntil, now + cue.duck);
  }

  const audio = {
    available: Boolean(listener?.context ?? AudioContextClass),
    unknown,                                 // 收到過、卻沒有對應聲音的事件型別，除錯用
    get voices() { return voices.length; },
    get playing() { return io?.score?.playing ?? null; },
    unlock() {
      if (!audio.available || disposed) return false;
      if (!io) build();
      if (io.context.state === 'suspended') io.context.resume().catch(onError);
      return true;
    },
    handle(event) {
      const cues = map.cuesFor(event, state);
      if (!cues) { unknown.add(event.type); return; }
      if (!io) return;
      const t = io.context.currentTime;
      if (event.type === 'boss-enrage') io.beds.enrage(event.id, event.on, event, t);
      else if (event.type.startsWith('boss-') && event.id != null && event.x != null) io.beds.follow(event.id, event, t);
      if (event.type === 'boss-defeated' || event.type === 'player-dead') io.beds.calm(t);
      for (const cue of cues) play(cue);
    },
    update(dt, { x, y, z, yaw, zone, windMask = 0, bossPhase = 0 }) {
      Object.assign(state, { zone, windMask, bossPhase }); state.clock += dt;
      if (!io) return;
      const { context } = io, t = context.currentTime;
      place(context.listener, { x, y: y + 1.6, z }, t); orient(context.listener, yaw, t);
      io.bus.cue.gain.setTargetAtTime(1 - Math.max(0, Math.min(1, windMask)) * MASK_DEPTH, t, 0.15);
      io.duck.gain.setTargetAtTime(t < duckUntil ? DUCKED : 1, t, t < duckUntil ? 0.04 : 0.4);
      io.beds.update(t, state);
      io.score?.update(state);
    },
    /** kind：master、sfx、music、ambience；v 為 0–1。 */
    setVolume(kind, v) {
      if (!(kind in volumes)) throw new RangeError(`unknown volume: ${kind}`);
      volumes[kind] = Math.max(0, Math.min(1, v));
      if (!io) return;
      const level = kind === 'master' && muted ? 0 : volumes[kind] * (kind === 'music' ? MUSIC_LEVEL : 1);
      io[kind].gain.setTargetAtTime(level, io.context.currentTime, 0.03);
    },
    setMuted(b) { muted = b; if (io) io.master.gain.setTargetAtTime(b ? 0 : volumes.master, io.context.currentTime, 0.03); },
    /** 分頁藏起來時停掉整個 AudioContext，回來再接著播。還沒 unlock 就沒有東西可停。 */
    setHidden(b) { if (io) (b ? io.context.suspend() : io.context.resume()).catch(onError); },
    dispose() {
      disposed = true;
      if (!io) return;
      io.beds.stop(); io.score?.stop();
      if (!listener?.context) io.context.close().catch(onError);
      io = null; voices = [];
    },
  };
  return audio;
}
