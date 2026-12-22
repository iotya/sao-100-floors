// Score and effect files, and effects turned into sample buffers on first use.
import { check, renderEffect } from '../../../shared/audio/synth/synth.mjs';

export const SURFACE_SOUND = { boardwalk: 'boardwalk', needles: 'needles', shallows: 'shallows', dirt: 'dirt', floor: 'floor' };
export const MUSIC_IDS = ['town', 'town_quiet', 'field', 'field_night'];
const three = name => [1, 2, 3].map(i => `${name}_${i}`);
export const SFX_IDS = [...Object.values(SURFACE_SOUND).flatMap(s => three(`step_${s}`)), ...three('mallet'), ...three('bird'), 'door_open', 'door_close', 'sit', 'ripple'];

/** Which effect a footstep plays. The packed-earth sound is a proposal; without it the needle sound stands in. */
export const stepSound = (surface, variant, proposed) => `step_${SURFACE_SOUND[surface === 'dirt' && !proposed ? 'needles' : surface] ?? 'dirt'}_${variant}`;

export function createBank(base, report) {
  const scores = {}, effects = {}, buffers = new Map();
  const get = async (dir, id, into) => {
    const r = await fetch(new URL(`${dir}/${id}.json`, base)); if (!r.ok) { report(`audio ${dir}/${id}`, new Error(`HTTP ${r.status}`)); return; }
    const data = await r.json(), bad = check(data); if (bad.length) report(`audio ${dir}/${id}`, new Error(bad.join('; '))); else into[id] = data;
  };
  return {
    scores, effects,
    load: () => Promise.all([...MUSIC_IDS.map(id => get('music', id, scores)), ...SFX_IDS.map(id => get('sfx', id, effects))]),
    /** AudioBuffer of an effect, or null while its file has not arrived. */
    buffer(context, id) {
      if (!effects[id]) return null;
      if (!buffers.has(id)) { const { samples, sampleRate } = renderEffect(effects[id]), b = context.createBuffer(1, samples.length, sampleRate); b.copyToChannel(samples, 0); buffers.set(id, b); }
      return buffers.get(id);
    },
  };
}
