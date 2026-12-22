// Floor 22 lakeside, v0.1: start-up, the frame loop and the review handle window.__f022.
import * as T from 'three';
import { loadPreset, loadSkyData } from '../../shared/sky/sky-render.js';
import { createInteractTargets } from '../../shared/interact/target.js';
import { enabled as dynresOn } from '../../shared/dynres/dynres.js';
import { createCamera, createStage } from './stage.js';
import { FLAGS, SEATS } from './logic/floor-data.js';
import { toThree } from './logic/coords.js';
import { createClock } from './logic/clock.js';
import { DOOR_SPOT, createDoor } from './logic/door.js';
import { trunkSolids } from './logic/forest.js';
import { PERIODS, PERIOD_HOURS, periodWeights } from './logic/periods.js';
import { createPixelScale } from './logic/pixel-scale.js';
import { pixelRatioOf } from './logic/quality.js';
import { PREFS_KEY, createPrefs } from './logic/prefs.js';
import { createSolids } from './logic/solids.js';
import { windAt } from './logic/wind.js';
import { indoors, zoneAt } from './logic/zones.js';
import { createWalker } from './player/walker.js';
import { createInput } from './player/input.js';
import { createAudio } from './audio/engine.js';
import { createText } from './ui/text.js';
import { createFade, createHud, createScents } from './ui/hud.js';
import { createMenu } from './ui/menu.js';

window.__f022boot?.started(); // the plain script in index.html stops waiting
const query = new URLSearchParams(location.search), $ = id => document.getElementById(id), DEBUG = query.get('debug') === '1', RAD = Math.PI / 180;
const errors = [], report = (where, e) => { errors.push(`${where}: ${e?.message ?? e}`); console.warn(`[f022] ${where}`, e); };
addEventListener('error', e => errors.push(`error: ${e.message} (${e.filename?.split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', e => errors.push(`rejection: ${e.reason?.message ?? e.reason}`));

const storage = (() => { try { return window.localStorage; } catch (e) { report('localStorage is blocked, preferences will not be kept', e); return null; } })();
const coarse = matchMedia('(pointer: coarse)').matches, lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const firstVisit = !storage?.getItem(PREFS_KEY), prefs = createPrefs(storage, report);
if (firstVisit && coarse) prefs.set({ quality: 'smooth' }); // phones start light; the menu can raise it
const P = () => prefs.value; let text = createText(P().lang); const t = k => text.t(k);

const canvas = $('view'), hudRoot = $('hud'), cover = $('cover'); cover.classList.add('loading');
const pause = () => new Promise(r => setTimeout(r, 30)); // lets the page paint between heavy steps, also in a hidden tab
const still = () => (P().reduceFlicker === 'auto' ? lessMotion.matches : P().reduceFlicker);

function words() {
  document.documentElement.lang = P().lang === 'zh' ? 'zh-Hant' : 'en'; document.title = t('title');
  $('place').textContent = t('place'); $('title').textContent = t('title'); $('start').textContent = t('start'); $('hint').textContent = t(coarse ? 'start.hint.touch' : 'start.hint'); $('sound').textContent = t('start.sound'); $('menu-button').textContent = t('menu'); $('reload').textContent = t('reload');
}
$('reload').addEventListener('click', () => location.reload());
/** Says on the cover what went wrong. A reload helps in every case but a missing WebGL 2. */
function fail(message, e, again = true) { $('status').textContent = message; $('reload').hidden = !again; if (e) { $('failure').hidden = false; $('failure').textContent = String(e.stack ?? e); } }

async function boot() {
  words(); $('status').textContent = t('loading');
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' }); if (!gl) { fail(t('nowebgl'), null, false); errors.push('no WebGL 2'); return; }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.debug.onShaderError = (g, program, vs, fs) => errors.push(`shader: ${(g.getProgramInfoLog(program) || '').trim()} ${(g.getShaderInfoLog(vs) || '').trim()} ${(g.getShaderInfoLog(fs) || '').trim()}`.slice(0, 600));
  let broken = false, quiet = () => {}; // quiet: closes the menu and stops the sound, once there are any
  /** The picture cannot go on: cover it, say why, offer a reload. */
  function halt(key, e = null) {
    if (broken) return; broken = true; quiet(); cover.classList.remove('gone', 'loading'); cover.classList.add('stopped'); $('start').hidden = true; fail(t(key), e); $('reload').focus();
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); errors.push('WebGL context lost'); halt('graphics.lost'); });
  const camera = createCamera(), clock = createClock({ mode: P().timeMode });
  await pause(); $('status').textContent = t('loading.sky');
  const [preset] = await Promise.all([loadPreset(new URL('./sky-preset.json', import.meta.url).href), loadSkyData()]);
  $('status').textContent = t('loading'); await pause();
  const make = () => createStage({ renderer, camera, preset, name: P().quality, hdr: query.get('hdr') !== '0', still: P().reduceFlicker, report });
  let stage = make(), rebuilding = false;

  const solids = createSolids(trunkSolids(stage.world.trees)), door = createDoor(solids.door), walker = createWalker(solids, { bob: !lessMotion.matches });
  const audio = createAudio({ base: import.meta.url, prefs: P, report }), hud = createHud(hudRoot, { onAction: () => act() }), scents = createScents(), fade = createFade();
  audio.load().catch(e => report('audio files', e));
  let started = false, paused = false, wind = 40, now = { zone: 'cabins', track: null, windSpeed: 0, atEdge: false };

  // ── picture size ──
  const dynres = createPixelScale({ on: dynresOn(query.get('dynres')), apply: () => resize() });
  function resize() {
    const w = innerWidth || 1280, h = innerHeight || 720; renderer.setPixelRatio(pixelRatioOf(stage.quality, devicePixelRatio, coarse) * dynres.scale); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 74 : 62; camera.updateProjectionMatrix(); stage.frame.resize();
  }
  addEventListener('resize', resize); resize();

  // ── interaction ──
  const targets = createInteractTargets({ blocked: () => menu.open || !started });
  const sit = id => { if (!walker.sit(id)) return false; audio.sit(); return true; };
  const things = [
    ...SEATS.filter(s => !s.cabin || FLAGS.c05Enterable).map(s => ({ id: s.id, range: 1.9, at: s, prompt: 'prompt.sit', free: () => !walker.seat && indoors(walker.x, walker.y) === Boolean(s.cabin), use: () => sit(s.id) })),
    ...(DOOR_SPOT && FLAGS.c05Enterable ? [{ id: 'c05_door', range: 1.9, at: DOOR_SPOT, get prompt() { return door.open ? 'prompt.close' : 'prompt.open'; }, free: () => !walker.seat, use: () => { const k = door.toggle(walker); if (k) audio.door(k); } }] : []),
  ];
  const candidates = () => things.map(o => ({ id: o.id, range: o.range, distance: Math.hypot(o.at.x - walker.x, o.at.y - walker.y, (o.at.z - walker.z) * 0.5), available: o.free, prompt: t(o.prompt), use: o.use }));
  function act() { if (walker.seat) { walker.stand(); return; } const c = targets.current; if (c) targets.dispatch({ id: 'world.interact', target: c.id }); }

  // ── preferences ──
  function change(patch) {
    const before = P(), after = prefs.set(patch);
    if ('timeMode' in patch) clock.setMode(after.timeMode);
    if (after.lang !== before.lang) { text = createText(after.lang); words(); menu.language(t); }
    if (after.reduceFlicker !== before.reduceFlicker) stage.setStill(after.reduceFlicker, still());
    if (after.quality !== before.quality) rebuild();
  }
  async function rebuild() {
    if (rebuilding || broken) return; rebuilding = true; const worked = stage.name; cover.classList.remove('gone'); cover.classList.add('loading'); $('status').textContent = t('loading'); await pause();
    try { while (stage.name !== P().quality) { stage.dispose(); stage = make(); stage.setStill(P().reduceFlicker, still()); await pause(); } } catch (e) {
      report('quality change', e); prefs.set({ quality: worked }); halt('quality.failed', e); return; // still `rebuilding`: nothing may touch the half-built stage
    }
    if (broken) return; resize(); dynres.reset(performance.now()); cover.classList.remove('loading'); if (started) cover.classList.add('gone'); $('status').textContent = ''; rebuilding = false; tick(1 / 60, true); stage.render();
  }
  const menu = createMenu($('menu'), { get: P, change, onClose: () => { input.clear(); canvas.focus({ preventScroll: true }); } }); menu.language(t);
  $('menu-button').addEventListener('click', () => { if (!broken) menu.show(); });
  const input = createInput({
    canvas, stick: $('stick'), knob: $('knob'), enabled: () => started && !menu.open && !rebuilding && !broken, sensitivity: () => P().sensitivity,
    on: { action: act, period: n => { change({ timeMode: PERIODS[n - 1] }); menu.refresh(); }, lock: e => console.info('[f022] pointer lock refused, dragging still works', e), menu: code => { if (!started || broken) return false; if (menu.open) menu.close(); else if (code === 'Escape' && document.pointerLockElement) return false; else { document.exitPointerLock?.(); input.clear(); menu.show(); } return true; } },
  });
  for (const type of ['pointerdown', 'pointermove']) addEventListener(type, e => { if (e.pointerType && e.pointerType !== 'mouse') fade.touch(); });
  quiet = () => { menu.close(); input.clear(); document.exitPointerLock?.(); audio.setSilent(true); };
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { if (started) audio.unlock(); });
  document.addEventListener('visibilitychange', () => { audio.setSilent(document.hidden || paused || broken); dynres.reset(performance.now()); });
  lessMotion.addEventListener?.('change', () => { walker.bob = !lessMotion.matches; stage.setStill(P().reduceFlicker, still()); });
  stage.setStill(P().reduceFlicker, still());

  // ── one step of the world; `full` also updates the scene and the camera ──
  let sceneLag = 0;
  function tick(dt, full = true) {
    const look = input.takeLook(dt); if (look.yaw || look.pitch) walker.turn(look.yaw, look.pitch);
    const live = started && !menu.open, happened = walker.update(dt, live ? input.read() : { forward: 0, strafe: 0, run: false });
    if (happened.step) audio.step(happened.step, { run: walker.body.speed > 2.2, depth: walker.body.depth });
    door.update(dt); clock.update(dt, { seated: walker.seat !== null, flow: P().seatTime }); wind += dt; sceneLag += dt;
    const zone = zoneAt(walker.x, walker.y, walker.seat ? { seat_pier_end: 'pierEnd', seat_boardwalk_edge: 'boardwalk' }[walker.seat.id] : walker.body.platform), period = clock.period, weights = periodWeights(clock.hour);
    const track = audio.update(dt, { listener: walker, zone, period, weights, t: wind, door: door.amount, calm: walker.calm });
    now = { zone, period, track, windSpeed: windAt(wind), atEdge: happened.atEdge };
    const shown = targets.update(candidates()); hud.prompt(walker.seat ? (coarse ? t('prompt.stand') : '') : shown?.prompt ?? ''); hud.calm(fade.update(dt, walker.calm) && !menu.open);
    const scent = scents.update(started ? dt : 0, zone, P().scents && started); hud.scent(scent ? t(`scent.${scent}`) : null); hud.edge(dt, happened.atEdge, t('edge'));
    if (!full) return;
    const e = walker.eye, c = toThree(e.x, e.y, e.z); camera.position.set(c.x, c.y, c.z); camera.rotation.set(walker.pitch * RAD, -walker.bearing * RAD, 0); camera.updateMatrixWorld();
    const swing = stage.world.houses.door; if (swing) swing.rotation.y = swing.userData.base + door.angle;
    stage.update(sceneLag, wind, { hour: clock.hour, period, moving: clock.moving, player: walker }); sceneLag = 0;
  }

  let last = performance.now(), fps = 0, debugLeft = 0;
  function loop(stamp) {
    requestAnimationFrame(loop); const ms = stamp - last; last = stamp; if (paused || rebuilding || broken || ms <= 0) return;
    tick(Math.min(ms / 1000, 0.1)); stage.render(); if (!document.hidden) dynres.sample(stamp, ms);
    fps += (1000 / ms - fps) * 0.08;
    if (DEBUG && (debugLeft -= ms) <= 0) { debugLeft = 250; const s = handle.stats(), v = handle.state; hud.debug(`${s.fps} fps  ${s.drawCalls} draws  ${(s.triangles / 1000).toFixed(0)}k tris  x${s.scale}\nlocal ${v.x}, ${v.y}, ${v.z}  bearing ${v.yawDeg}\n${v.zone} / ${v.surface} / ${v.period} ${v.hour}\nwind ${v.windSpeed}  track ${v.track}\nerrors ${errors.length}`); }
  }

  const numbers = (what, o) => { for (const [k, v] of Object.entries(o)) if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${what}: ${k} must be a finite number, got ${String(v)}`); };
  const round = (v, n = 2) => +v.toFixed(n);
  const handle = {
    errors,
    get state() {
      return {
        ready: true, started, paused, x: round(walker.x), y: round(walker.y), z: round(walker.z), X: round(walker.x), Z: round(-walker.y), eye: round(walker.eye.z), yawDeg: round(walker.bearing, 1), pitchDeg: round(walker.pitch, 1),
        zone: now.zone, surface: walker.body.surface, platform: walker.body.platform, depth: round(walker.body.depth), speed: round(walker.body.speed), seated: walker.seat?.id ?? null, indoor: walker.indoor, door: door.open, atEdge: now.atEdge,
        period: clock.period, hour: round(clock.hour, 3), timeMode: clock.mode, windSpeed: round(now.windSpeed), track: now.track, prompt: targets.current?.prompt ?? null, calm: walker.calm, quality: stage.name, render: stage.frame.mode, hooks: { ...stage.hooks }, gateModel: stage.world.gate.loaded, audio: audio.describe(),
      };
    },
    /** x, z are Three.js metres: x = local x, z = -(local y). yaw is a compass bearing, pitch is positive upward. */
    teleport(x, z, yawDeg = walker.bearing, pitchDeg = 0) { numbers('teleport', { x, z, yawDeg, pitchDeg }); begin(false); walker.teleport(x, -z); walker.look(yawDeg, pitchDeg); show(); return handle.state; },
    look(yawDeg, pitchDeg = 0) { numbers('look', { yawDeg, pitchDeg }); walker.look(yawDeg, pitchDeg); show(); return handle.state; },
    /** Clock hour 0..24, or 'dawn' | 'day' | 'dusk' | 'night'. No fade. */
    setTime(hour) { const h = PERIOD_HOURS[hour] ?? hour; if (!Number.isFinite(h)) throw new TypeError('setTime needs an hour or a period name'); clock.jump(h); for (let i = 0; i < 3; i++) { tick(1 / 60); stage.sky.refreshLighting({ environment: true }); } show(); return handle.state; },
    setPaused(v) { paused = Boolean(v); audio.setSilent(paused || document.hidden || broken); if (!paused) last = performance.now(); return paused; },
    /** Advance `seconds` in steps of 1/60 s, then draw once. */
    step(seconds = 1 / 60) { const n = Math.max(1, Math.round(seconds * 60)); for (let i = 1; i <= n; i++) tick(1 / 60, i === n || i % 6 === 0); stage.render(); return handle.state; },
    stats() { const s = stage.frame.stats; return { fps: round(fps, 0), drawCalls: s.draws, triangles: s.triangles, scale: dynres.scale, acceptedFrameMs: round(dynres.accepted, 1), pixels: [canvas.width, canvas.height], geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 }; },
    sit(id) { begin(false); if (!sit(id)) throw new RangeError(`unknown seat ${id}: ${SEATS.map(s => s.id).join(', ')}`); return handle.step(1); },
    stand() { walker.stand(); return handle.step(0.6); },
    /** Hold a walking input, e.g. { forward: 1 }; null lets go. Use with step(). */
    hold(v) { begin(false); input.hold(v); },
    setDoor(open) { door.set(open); show(); return handle.state; },
    interact() { act(); return handle.step(1); },
    seats: SEATS.map(s => s.id),
  };
  function show() { tick(1 / 60); stage.render(); }
  function begin(sound = true) { if (sound) audio.unlock(); if (started) return; started = true; cover.classList.add('gone'); hudRoot.classList.remove('hidden'); canvas.focus({ preventScroll: true }); }

  tick(1 / 60); stage.render(); tick(1 / 60); stage.render();
  window.__f022 = handle; cover.classList.remove('loading'); $('start').addEventListener('click', () => begin()); if (!broken) { $('status').textContent = ''; $('start').hidden = false; $('start').focus({ preventScroll: true }); }
  if (DEBUG) hud.debug('');
  last = performance.now(); requestAnimationFrame(loop);
}
boot().catch(e => { errors.push(`boot: ${e.message}`); console.error(e); fail(t('loading.failed'), e); window.__f022 ??= { errors, state: { ready: false } }; });
