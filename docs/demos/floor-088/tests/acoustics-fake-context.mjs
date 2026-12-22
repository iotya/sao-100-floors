// ai_assisted: true · ai_role: C 包測試 · human_curator: "@iotya" · human_reviewed: false
// 最小的假 AudioContext：只有用得到的節點，並照真的規矩檢查參數（非有限值、指數滑音到 0、沒接好就報錯）。
import assert from 'node:assert/strict';

export class FakeAudioContext {
  static made = 0;
  static last = null;
  constructor() {
    FakeAudioContext.made++; FakeAudioContext.last = this;
    Object.assign(this, { currentTime: 0, sampleRate: 8000, state: 'suspended', started: 0, targets: [] });
    this.destination = this.#node();
    const p = () => this.#param(0);
    this.listener = { positionX: p(), positionY: p(), positionZ: p(), forwardX: p(), forwardY: p(), forwardZ: p(), upX: p(), upY: p(), upZ: p() };
  }
  advance(dt) { this.currentTime += dt; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  #param(value) {
    const ctx = this, ok = (v, t) => { assert.ok(Number.isFinite(v) && Number.isFinite(t) && t >= 0, `參數 ${v} @ ${t}`); };
    return {
      isParam: true, value,
      setValueAtTime(v, t) { ok(v, t); this.value = v; },
      linearRampToValueAtTime(v, t) { ok(v, t); },
      exponentialRampToValueAtTime(v, t) { ok(v, t); assert.ok(v > 0, '指數滑音的目標必須大於 0'); },
      setTargetAtTime(v, t, k) { ok(v, t); assert.ok(k > 0); ctx.targets.push(v); },
      cancelScheduledValues() {},
    };
  }
  #node(params = {}) {
    return { ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, this.#param(v)])), connect(to) { assert.ok(to && (to.connect || to.isParam), '接到不存在的節點'); return to; }, disconnect() {} };
  }
  #source(params) {
    const ctx = this;
    return Object.assign(this.#node(params), {
      begun: false,
      start(t = 0, offset = 0) { assert.ok(!this.begun && t >= 0 && offset >= 0); this.begun = true; ctx.started++; },
      stop(t = 0) { assert.ok(this.begun, '還沒 start 就 stop'); assert.ok(Number.isFinite(t)); },
    });
  }
  createGain() { return this.#node({ gain: 1 }); }
  createOscillator() { return this.#source({ frequency: 440, detune: 0 }); }
  createBufferSource() { return this.#source({ playbackRate: 1 }); }
  createBiquadFilter() { return this.#node({ frequency: 350, Q: 1, gain: 0 }); }
  createPanner() { return this.#node({ positionX: 0, positionY: 0, positionZ: 0 }); }
  createStereoPanner() { return this.#node({ pan: 0 }); }
  createWaveShaper() { return this.#node(); }
  createDynamicsCompressor() { return this.#node({ threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
  createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
}
