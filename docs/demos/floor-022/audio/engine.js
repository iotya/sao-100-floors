// WebAudio graph: music, outdoor bed, close sounds, and two small rooms (woods, timber cabin). Silent until the first gesture.
import { createSceneMusic } from '../../../shared/audio/synth/scene-music.mjs';
import { trackFor } from '../logic/zones.js';
import { createBank, stepSound } from './bank.js';
import { createAmbience } from './ambience.js';
import { levelsAt } from './mix.js';

const SEAT_DUCK = 0.5; // -6 dB once the visitor has settled

/** Impulse response of a small space: decaying noise with its top rolled off. */
function room(context, seconds, cut, density) {
  const rate = context.sampleRate, n = Math.floor(rate * seconds), b = context.createBuffer(2, n, rate), a = 1 - Math.exp(-2 * Math.PI * cut / rate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, x = Math.random() < density ? Math.random() * 2 - 1 : 0; y += a * (x - y); d[i] = y * Math.pow(1 - t, 2.6) * (i < rate * 0.004 ? 0 : 1); } }
  return b;
}

export function createAudio({ base, prefs, report }) {
  const bank = createBank(base, report); let context = null, nodes = null, ambience = null, variant = 0, track = null, last = null, silent = false;
  const line = () => (context && !prefs().muted ? context : null);
  const music = createSceneMusic(line, bank.scores, {
    trackOf: (kind, s) => trackFor(kind === 'town' ? (s.zone === 'indoor' ? 'indoor' : 'cabins') : 'forest', s.period),
    defaultFade: 3, chooser: { linger: 4, zoneKinds: { cabins: 'town', indoor: 'town' } }, out: () => nodes.music,
  });
  const ease = (param, v, seconds = 0.35) => param.setTargetAtTime(v, context.currentTime, seconds / 3);

  function build() {
    const c = context, gain = v => { const g = c.createGain(); g.gain.value = v; return g; }, low = hz => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = 0.5; return f; };
    const limiter = c.createDynamicsCompressor(); limiter.threshold.value = -8; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.2;
    const master = gain(0); master.connect(limiter).connect(c.destination);
    const musicIn = gain(1), musicCut = low(18000), musicVol = gain(0); musicIn.connect(musicCut).connect(musicVol).connect(master);
    const outdoor = gain(1), outdoorCut = low(18000), ambienceVol = gain(0); outdoor.connect(outdoorCut).connect(ambienceVol); ambienceVol.connect(master);
    const near = gain(1); near.connect(ambienceVol);
    const woods = c.createConvolver(), cabin = c.createConvolver(), woodsSend = gain(0), cabinSend = gain(0);
    woods.buffer = room(c, 0.38, 2600, 0.35); cabin.buffer = room(c, 0.5, 1900, 0.8);
    for (const [send, rev, level] of [[woodsSend, woods, 0.5], [cabinSend, cabin, 0.75]]) { near.connect(send).connect(rev); const back = gain(level); rev.connect(back).connect(ambienceVol); }
    outdoorCut.connect(woodsSend);
    nodes = { master, music: musicIn, musicCut, musicVol, outdoor, outdoorCut, near, woodsSend, cabinSend, ambienceVol, limiter };
    ambience = createAmbience(c, bank, { outdoor, near });
  }
  function play(id, { level = 1, pan = 0, jitter = 0.06, to = 'near' } = {}) {
    if (!line()) return false; const buffer = bank.buffer(context, id); if (!buffer) return false;
    const s = context.createBufferSource(), g = context.createGain(), p = context.createStereoPanner(); s.buffer = buffer; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter; g.gain.value = level; p.pan.value = pan;
    s.connect(g).connect(p).connect(nodes[to]); s.start(); return true;
  }
  return {
    bank, load: bank.load,
    /** Call from a click or a key press. */
    unlock() {
      if (!context) {
        const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) { report('audio', new Error('WebAudio is not available')); return; }
        context = new C({ latencyHint: 'interactive' }); build(); music.start();
      }
      if (context.state === 'suspended' && !silent) context.resume();
    },
    /** Hidden tab or paused world. */
    setSilent(v) { silent = v; if (!context) return; if (v) context.suspend(); else context.resume(); },
    step(surface, { run = false, depth = 0 } = {}) { variant = 1 + (variant + Math.floor(Math.random() * 2)) % 3; play(stepSound(surface, variant, prefs().proposedSounds), { level: (surface === 'dirt' ? 0.34 : 0.46) * (run ? 1.25 : 1) * (depth > 0.05 ? 1.3 : 1) }); },
    door(kind) { play(kind === 'open' ? 'door_open' : 'door_close', { level: 0.6, jitter: 0.02 }); },
    sit() { play('sit', { level: 0.4 }); },
    /** listener: { x, y, bearing }. Returns the score that belongs here now. */
    update(dt, { listener, zone, period, weights, t, door, calm }) {
      const p = prefs(); track = music.update({ zone, period }, dt); if (!context) return track;
      last = levelsAt({ ...listener, zone, t, weights, door, proposed: p.proposedSounds });
      ease(nodes.master.gain, p.muted ? 0 : 1, 0.15); ease(nodes.musicVol.gain, p.music * (calm ? SEAT_DUCK : 1), calm ? 3 : 0.6); ease(nodes.ambienceVol.gain, p.ambience, 0.3);
      ease(nodes.musicCut.frequency, last.musicCut, 0.8); ease(nodes.outdoorCut.frequency, last.outdoorCut, 0.5); ease(nodes.woodsSend.gain, last.woodsRoom, 0.8); ease(nodes.cabinSend.gain, last.woodRoom, 0.4);
      ambience.update(dt, last, play); return track;
    },
    get track() { return track; },
    describe() { return { context: context?.state ?? 'not started', playing: music.playing, levels: last, scores: Object.keys(bank.scores).length, effects: Object.keys(bank.effects).length }; },
  };
}
