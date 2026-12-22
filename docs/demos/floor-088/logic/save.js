// 存檔：整個 Demo 只用一個鍵 sao100_f088_demo_v1。storage 由外面給（瀏覽器是 localStorage，測試是假物件）。
import { SAVE_KEY, CHECKPOINTS, PLAYER } from '../config/zones.js';

export const SAVE_VERSION = 1;
const DEFAULT_SETTINGS = Object.freeze({
  quality: 'standard', lang: 'zh', master: 0.8, effects: 1, ambience: 0.8, music: 0.6, muted: false,
  reduceFlicker: false, reduceMotion: false, ripples: true, subtitles: true, sensitivity: 1, invertY: false,
});
export const freshSave = () => ({
  version: SAVE_VERSION, flags: {}, checkpoint: 'cp-gate', marks: {}, met: {}, chips: 0, questLog: null,
  stats: { time: 0, steps: 0, heard: 0, bells: 0, broken: 0, deaths: 0 }, settings: { ...DEFAULT_SETTINGS },
});

/** 只收認得的欄位；型別不對的整欄用預設值，不讓壞存檔把遊戲弄當。 */
export function normalise(raw) {
  const out = freshSave();
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return out;
  const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  for (const [k, v] of Object.entries(object(raw.flags))) if (/^flag_f088_[a-z0-9_]+$/.test(k) && ['boolean', 'string', 'number'].includes(typeof v)) out.flags[k] = v;
  for (const [k, v] of Object.entries(object(raw.marks))) if (/^[a-z0-9-]+$/i.test(k) && typeof v === 'string') out.marks[k] = v;
  for (const [k, v] of Object.entries(object(raw.met))) if (v === true) out.met[k] = true;
  for (const k of Object.keys(out.stats)) if (Number.isFinite(raw.stats?.[k])) out.stats[k] = Math.max(0, raw.stats[k]);
  for (const [k, d] of Object.entries(DEFAULT_SETTINGS)) if (typeof raw.settings?.[k] === typeof d && (typeof d !== 'number' || Number.isFinite(raw.settings[k]))) out.settings[k] = raw.settings[k];
  if (raw.checkpoint in CHECKPOINTS) out.checkpoint = raw.checkpoint;
  if (Number.isInteger(raw.chips)) out.chips = Math.max(0, Math.min(PLAYER.chips, raw.chips));
  if (typeof raw.questLog === 'string') out.questLog = raw.questLog;
  return out;
}

export function createSave(storage) {
  let status = storage ? 'ok' : 'memory', data = freshSave(), had = false;
  if (storage) {
    const text = storage.getItem(SAVE_KEY);
    if (text != null) {
      let parsed = null;
      try { parsed = JSON.parse(text); } catch (e) { status = `存檔不是有效的 JSON（${e.message}），已改用新進度`; }
      had = parsed?.version === SAVE_VERSION; data = normalise(parsed);
    }
  }
  const write = () => {
    if (!storage) return false;
    try { storage.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch (e) { status = `存檔寫入失敗：${e.message}`; return false; }
  };
  return {
    get data() { return data; },
    get status() { return status; },
    /** 開頁時就有可接續的進度。 */
    get resumable() { return had && (data.checkpoint !== 'cp-gate' || Object.keys(data.flags).length > 0 || Object.keys(data.met).length > 0); },
    write,
    /** 重新開始：清掉進度，保留設定。 */
    restart() { data = { ...freshSave(), settings: data.settings }; write(); },
    /** 給共用任務日誌的 storage：內容收進同一個鍵，不另開存檔。 */
    questStorage: { getItem: () => data.questLog, setItem: (_, v) => { data.questLog = v; if (storage && !write()) throw new Error(status); } },
  };
}
