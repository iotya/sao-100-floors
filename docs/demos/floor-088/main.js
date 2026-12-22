// 第 88 層《懸臺千門》Demo 入口：載入、主迴圈、把各模組接在一起。
// ai_assisted: true · ai_role: 世界、外殼與整合 · human_curator: "@iotya" · human_reviewed: false
import * as THREE from 'three';
import { QUALITY, LOOK, SUN_MS } from './config/look.js';
import { ZONES as Z } from './config/zones.js';
import { createWorldPlan } from './logic/world-plan.js';
import { createSave } from './logic/save.js';
import { createSession } from './logic/session.js';
import { loadModules, buildParts } from './logic/modules.js';
import { FLAGS } from './logic/quest.js';
import { createRng } from './logic/rng.js';
import { createWorld } from './world/index.js';
import { createChipsView } from './world/chips-view.js';
import { createFallbackDeck, createStageSwitch } from './world/fallback-deck.js';
import { createInput } from './player/input.js';
import { createCameraRig } from './player/camera.js';
import { createViewModel } from './player/viewmodel.js';
import { createI18n } from './ui/i18n.js';
import { createHud } from './ui/hud.js';
import { createPanels } from './ui/panels.js';
import { createTouch } from './ui/touch.js';
import { installHandle } from './ui/debug-handle.js';
import { createPixelScale } from './logic/pixel-scale.js';

const errors = [], params = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), FOV = 62;
addEventListener('error', (e) => errors.push({ type: 'error', message: e.message, at: `${e.filename}:${e.lineno}` }));
addEventListener('unhandledrejection', (e) => errors.push({ type: 'rejection', message: String(e.reason?.stack ?? e.reason) }));
window.__f088 = { errors, loading: true };
window.__f088boot?.started();   // index.html 的守門程式不用再等
const breathe = () => new Promise((r) => { setTimeout(r, 0); });

function openStorage() { try { const s = window.localStorage; s.getItem('probe'); return s; } catch (e) { errors.push({ type: 'storage', message: `瀏覽器不給存檔空間：${e.message}` }); return null; } }

async function boot() {
  const save = createSave(openStorage()), settings = () => save.data.settings, i18n = createI18n(settings().lang);
  if (save.status !== 'ok') errors.push({ type: 'save', message: save.status });
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => settings().reduceMotion || calmQuery.matches;
  let app = null, ready = false;
  const panels = createPanels({ i18n, save, on: {
    start: (fresh) => { if (fresh) return restart(); app.begin(); }, next: () => app.next(), choose: (id) => app.choose(id), resume: () => app.toggleMenu(false), respawn: () => { app.session.respawn(); app.toggleMenu(false); },
    restart, reload: () => location.reload(), closeResult: () => { panels.hideResult(); app.resultOpen = false; app.input.lock(); }, setting: (k, v) => { settings()[k] = v; save.write(); app?.applySettings(); if (k === 'lang') { i18n.set(v); panels.redraw(ready); app?.relabel(); } },
  } });
  function restart() { save.restart(); location.reload(); }
  panels.drawTitle(false); panels.progress(0.05);

  const canvas = $('view'), gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  if (!gl) { panels.fail(i18n.t('title.nowebgl')); errors.push({ type: 'webgl', message: 'WebGL2 不可用' }); return; }
  let broken = false;
  /** 畫面救不回來：停下迴圈與聲音、把進度寫下，說明原因並給「重新載入」。 */
  function halt() { if (broken) return; const playingNow = Boolean(app?.started), kept = playingNow && save.write(); broken = true; app?.stop(); panels.lost(playingNow ? (kept ? 'lost.saved' : 'lost.unsaved') : null); }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); errors.push({ type: 'webgl', message: 'WebGL context lost' }); halt(); });
  const q = QUALITY[params.get('q')] ?? QUALITY[settings().quality] ?? QUALITY.standard, renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 3000), rig = createCameraRig(camera); scene.add(camera);

  // 模組與場景
  const mods = await loadModules(errors), missing = mods.missing; if (missing.includes('audio')) window.__f088boot?.type((m) => errors.push({ type: 'server', message: m })); panels.progress(0.15); await breathe();
  const plan = createWorldPlan(); panels.progress(0.25); await breathe();
  const manager = new THREE.LoadingManager(), loader = new THREE.TextureLoader(manager); let asked = false;
  manager.onError = (url) => errors.push({ type: 'texture', message: url });
  const texturesDone = new Promise((r) => { manager.onLoad = r; });
  const ctx = { THREE, renderer, quality: q, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), loadTexture: (url) => { asked = true; return loader.load(url); }, makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) };
  const world = createWorld(ctx, plan); scene.add(world.group); scene.fog = world.fog; scene.background = new THREE.Color(LOOK.mid); panels.progress(0.6); await breathe();
  const rng = createRng(8801), parts = buildParts(mods, { plan, ctx, rng }), session = createSession({ plan, save, parts });
  if (parts.creatures) scene.add(parts.creatures.group);
  // 奧舞台：近看用 Boss 模組的板面與雙仁王，遠看（或模組缺件）用一片平的板面
  const farDeck = createFallbackDeck(world.mats).group; scene.add(farDeck); if (parts.boss) scene.add(parts.boss.group);
  const chipsView = createChipsView(world.mats), hands = createViewModel(world.mats); scene.add(chipsView.group); camera.add(hands.group); panels.progress(0.7); await breathe();
  const audio = mods.audio?.createAudio({ onError: (e) => errors.push({ type: 'audio', message: String(e?.message ?? e) }) }) ?? null, feel = mods.combat?.createCombatFeel({ vibrate: navigator.vibrate ? (p) => navigator.vibrate(p) : null, reducedMotion: calm() }) ?? null;

  // 共用天空與後處理：載不到時改用本層自己的罩色與直接渲染，並列進缺件
  let sky = null, pipeline = null, skyMs = SUN_MS;
  const [skyMod, light] = await Promise.allSettled([import('../../shared/sky/sky-render.js'), q.post ? import('../floor-001/aincrad-lighting.js') : null]);
  if (skyMod.status === 'fulfilled') {
    const { AincradSky, loadSkyData, loadPreset } = skyMod.value; await loadSkyData(); const preset = await loadPreset(new URL('./config/sky-preset.json', import.meta.url).href);
    sky = new AincradSky({ renderer, scene, camera, preset, quality: q.sky, reduceFlicker: settings().reduceFlicker || 'auto' }); sky.envIntensity = LOOK.envIntensity; sky.setEnvironment(true); world.sky.setSharedSky(true);
  } else { missing.push('sky'); errors.push({ type: 'missing-module', module: 'sky', message: String(skyMod.reason) }); }
  if (light.status === 'rejected') { missing.push('post'); errors.push({ type: 'missing-module', module: 'post', message: String(light.reason) }); } else if (light.value) { pipeline = light.value.createAincradCinemaPipeline(renderer, camera); pipeline?.setMood?.('dawn'); }
  if (asked) await texturesDone; panels.progress(0.85); await breathe();

  const hud = createHud($('hud'), i18n);
  let started = false, menuOpen = false, freeCam = null, ratio = 1, lastYaw = 0, occludeT = 0, presses = [], night = false, frames = 0, fps = 0, fpsT = 0, last = performance.now(), saveT = 0;
  const playing = () => started && !broken && !menuOpen && !app.paused && !app.resultOpen && !session.dialogue.active;
  const input = createInput({ canvas, settings, isPlaying: playing, onMenu: () => { if (started && !broken && !app.resultOpen && !session.dialogue.choosing()) { if (session.dialogue.active) app.next(); else app.toggleMenu(!menuOpen); } }, onNext: () => session.dialogue.active && !session.dialogue.choosing() && document.activeElement?.tagName !== 'BUTTON' && (app.next(), true) });
  const touch = createTouch($('touch'), input, i18n), coarse = matchMedia('(pointer: coarse)');
  const resize = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, q.pixelRatio) * ratio; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const dynres = createPixelScale({ on: params.get('dynres') !== '0', now: performance.now(), apply: (s) => { ratio = s; resize(); } });
  addEventListener('resize', resize); resize();

  // 奧舞台：170 m 內用 Boss 的板面；離開 60 m 以上而且不在畫面裡，就整組不畫
  const stageSwitch = createStageSwitch(), showStage = () => { camera.updateMatrixWorld(); const b = parts.boss?.view(), on = stageSwitch(camera, Boolean(b), b && (!session.bossOn || b.defeated) ? b.guardians : null); farDeck.visible = on.far; if (b) { parts.boss.group.visible = on.boss; parts.boss.guardians.group.visible = on.guardians; } };
  const v = new THREE.Vector3(), project = (x, y, z) => { v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const side = v.x / Math.max(0.1, Math.abs(v.z)), front = v.z < -0.3; v.applyMatrix4(camera.projectionMatrix); return { side: front ? side : Math.sign(side || 1) * 99, visible: front && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1, x: (v.x * 0.5 + 0.5) * innerWidth, y: Math.max(116, (0.5 - v.y * 0.5) * innerHeight) }; };

  app = {
    input, rig, session, paused: false, resultOpen: false, timeScale: 1, get playing() { return playing(); }, get started() { return started; },
    stop() { input.clear(); input.unlock(); audio?.setHidden(true); },
    begin() { if (started || broken) return; started = true; panels.hideTitle(); $('hud').hidden = false; touch.show(coarse.matches); audio?.unlock(); app.applySettings(); input.setLook(session.player.yaw, 0); input.lock(); last = performance.now(); },
    next() { session.dialogue.next(); app.syncPanels(); }, choose(id) { session.dialogue.choose(id); app.syncPanels(); },
    toggleMenu(open) { if (menuOpen === open) return; menuOpen = open; input.clear(); panels.menu(open); audio?.setMuted(open || settings().muted); if (open) input.unlock(); else input.lock(); dynres.reset(performance.now()); },
    setPaused(b) { app.paused = b; input.clear(); }, setHour(h) { skyMs = SUN_MS + (h - 6.9167) * 3.6e6; },
    freeCamera(c) { freeCam = c; $('hud').hidden = Boolean(c) || !started; hands.group.visible = !c; },
    syncPanels() { panels.dialogue(session.dialogue); if (session.dialogue.active) { input.clear(); input.unlock(); } else if (started) input.lock(); world.npcs.setTalking(session.dialogue.active?.npc ?? null); },
    /** 旗標與記號 → 畫面。讀檔、選擇之後都呼叫。 */
    syncWorld() {
      const m = session.quest.get(FLAGS.method); if (m === 'wedged') { for (const id of plan.field.wedgeRoute()) world.plain.refresh(id); world.lanterns.setTag('gate', true); }
      world.gates.openRope(Boolean(session.quest.get(FLAGS.open))); world.gates.openDoor(Boolean(session.quest.get(FLAGS.defeated))); world.details.setMarks(save.data.marks);
    },
    applySettings() {
      const s = settings(), reduce = s.reduceFlicker || calm(); world.sky.setReduceFlicker(reduce); sky?.setReduceFlicker(s.reduceFlicker ? true : 'auto'); world.rings.setEnabled(s.ripples); feel?.feel.setReducedMotion(calm());
      if (audio) { for (const [kind, key] of [['master', 'master'], ['sfx', 'effects'], ['ambience', 'ambience'], ['music', 'music']]) audio.setVolume(kind, s[key]); audio.setMuted(menuOpen || s.muted); }
    },
    relabel() { hud.relabel(); touch.relabel(); },
    tick(dt, forced) {
      const inp = forced ?? (playing() ? input.read() : { yaw: session.player.yaw, pitch: session.player.pitch }), p = session.player, fx = feel?.step(dt, calm()) ?? { camera: null, scale: 1 }, d = dt * fx.scale;
      if (inp.interact) session.interact();
      const events = session.update(d, { ...inp, camera }); for (const e of events) onEvent(e);
      if (session.dead || session.climbing) input.setLook(p.yaw, p.pitch);
      const bell = parts.bell?.view(), back = bell && bell.toNext < 2 ? 1 - bell.toNext / 2 : 0; world.temple.pull(back); world.npcs.setPull(back);
      presses = presses.filter((s) => { s.t += d; const k = Math.max(0, 1 - s.t / 0.3); world.plain.press(s.id, k); return k > 0; });
      if ((occludeT -= dt) <= 0 && -p.z > 430) { occludeT = 0.12; world.gates.light.occlude((parts.creatures?.view() ?? []).filter((c) => c.state !== 'dead' && c.z < -446)); }
      const aim = session.aim(); chipsView.update(parts.chips?.view() ?? [], aim ? parts.chips.path(aim, 17) : null);
      night = session.lantern(); world.update(dt, { player: p, yaw: p.yaw, calm: calm(), night, pixelRatio: renderer.getPixelRatio() });
      if (freeCam) { camera.position.set(freeCam.eye.x, freeCam.eye.y, freeCam.eye.z); camera.rotation.set(freeCam.pitch, freeCam.yaw, 0, 'YXZ'); camera.updateMatrixWorld(); } else rig.update(dt, p, { sneak: inp.sneak, dead: Boolean(session.dead), calm: calm(), shake: fx.camera });
      const fov = FOV - (freeCam ? 0 : fx.camera?.fov ?? 0); if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      hands.update(d, { armed: session.armed() && !freeCam && !session.dialogue.active, combat: parts.combat?.view(), speed: p.speed, calm: calm(), dYaw: p.yaw - lastYaw, pitch: p.pitch, tap: session.tapping, throwing: session.throwing }); lastYaw = p.yaw;
      audio?.update(dt, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, zone: p.zone, windMask: session.windMask(), bossPhase: session.bossOn && !parts.boss?.view().defeated ? parts.boss?.view().phase ?? 0 : 0 });
      sky?.update(skyMs, dt); if (sky) world.lights.fromSky(sky, scene); world.lights.follow(p, world.lanterns, dt, night);
      hud.update(dt, { player: p, combat: parts.combat?.view(), chips: save.data.chips, objective: session.quest.objective(), marker: session.places.markerNear(p), bell, bellKnown: Boolean(save.data.met.sumi), boss: session.bossOn ? parts.boss?.view() : null, bossOn: Boolean(parts.boss) && session.bossOn && !session.quest.get(FLAGS.defeated), project, tap: session.tapping, sneak: Boolean(inp.sneak), prompt: playing() ? session.targets.current : null, calm: calm() });
      app.syncFade();
      const notice = started ? save.takeNotice() : null; if (notice) { hud.say(notice, { seconds: 8, talk: true }); if (notice === 'toast.saveOff' && save.status !== 'memory') errors.push({ type: 'save', message: save.status }); }
    },
    syncFade() {
      const fadeKey = session.climbing ? 'fade.climb' : session.dead && session.dead.t > 0.8 ? 'fade.dead' : null; if (fadeKey !== app.fadeKey) { app.fadeKey = fadeKey; panels.fade(fadeKey, session.dead ? (session.dead.boss ? 'fade.deadBoss' : 'fade.deadSub') : null); }
    },
    render() { showStage(); renderer.info.reset(); if (pipeline) pipeline.render(scene, camera); else renderer.render(scene, camera); },
    sword: () => hands.view().drawn,
    stats: () => ({ fps, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pixelRatio: renderer.getPixelRatio(), dynres: ratio, post: Boolean(pipeline), sharedSky: Boolean(sky), quality: q.label }),
  };

  const TOAST = { 'ui-checkpoint': () => 'toast.checkpoint', 'ui-first-sight': () => 'toast.firstSight', 'ui-survey': () => 'toast.survey', 'ui-choice': (e) => `toast.${e.id}` };
  function onEvent(e) {
    const p = session.player; audio?.handle(e); feel?.handle(e, p); hands.event(e.type); hud.handle(e, { player: p, mask: session.windMask(), settings: settings(), armedBoss: session.bossOn });
    if (e.type in TOAST) hud.pop(i18n.t(TOAST[e.type](e)));
    switch (e.type) {
      case 'chirp': world.rings.chirp(e); if (e.plateId && plan.field.byId(e.plateId) && !presses.some((s) => s.id === e.plateId)) presses.push({ id: e.plateId, t: 0 }); if (/^(shop|rack)-/.test(e.plateId ?? '')) world.details.knock(e.plateId); break;
      case 'creature-alert': if (settings().ripples) world.rings.alert(e.x, e.y + (e.kind === 'owl' ? 1.6 : 0.95), e.z); break;
      case 'bell-ring': world.temple.strike(); break;
      case 'tap-result': world.details.setMarks(save.data.marks); break;
      case 'wind-lull': world.ambient.setLull(e.on); world.gates.light.setGust(e.on ? 0.1 : 1); break;
      case 'hit-landed': feel?.landed(e.hits, e.hitbox); break;
      case 'ui-marker': hud.pop(i18n.t('toast.marker', { n: '一二三'[e.n - 1] })); break;
      case 'ui-chips': hud.pop(i18n.t('toast.chips', { n: e.count })); break;
      case 'ui-choice': app.syncWorld(); hud.say('toast.rope', { seconds: 4 }); break;
      case 'ui-callout': case 'ui-read': hud.say(e.key, { seconds: 5, talk: true }); break;
      case 'ui-talk': case 'ui-talk-close': app.syncPanels(); break;
      case 'ui-respawn': case 'ui-climbed': input.setLook(p.yaw, 0); rig.snap(); break;
      case 'boss-phase': hud.pop(i18n.t('toast.phase', { n: e.n })); break;
      case 'boss-defeated': app.syncWorld(); break;
      case 'ui-finish': app.resultOpen = true; input.clear(); input.unlock(); panels.result(session.stats, session.quest.get(FLAGS.method)); break;
      case 'ui-missing-boss': panels.missing(missing); break;
      default:
    }
  }

  document.addEventListener('visibilitychange', () => audio?.setHidden(document.hidden || broken));   // 切到背景就停聲音
  app.syncWorld(); app.applySettings(); installHandle({ app, session, parts, errors, missing }); panels.missing(missing);
  app.tick(1 / 60); app.render(); await breathe(); if (sky) await sky.precompile();   // 先畫一次，天空才知道要為後處理的 render target 編譯
  panels.progress(1); app.render(); ready = true; panels.drawTitle(true);
  if (params.get('debug') === '1') $('debug').hidden = false;

  function frame(now) {
    if (broken) return; requestAnimationFrame(frame); const ms = now - last; last = now; if (document.hidden || app.paused) return;
    const dt = Math.min(0.05, Math.max(0, ms / 1000)); dynres.sample(now, ms); frames++;
    if ((fpsT += ms) >= 500) { fps = Math.round(frames * 1000 / fpsT); frames = fpsT = 0; if (!$('debug').hidden) { const s = app.stats(), p = session.player; $('debug').textContent = `${s.fps} fps  ${s.drawCalls} calls  ${(s.triangles / 1000).toFixed(0)}k tris  x${s.pixelRatio.toFixed(2)}\n${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}  ${p.zone}  ${pipeline ? '' : i18n.t('hud.debugNoPost')}\nerrors ${errors.length}`; } }
    const live = started && !menuOpen && !app.resultOpen; let left = live ? dt * app.timeScale : 0; while (left > 1e-6) { const s = Math.min(0.05, left); app.tick(s); left -= s; }
    if (!started) { world.update(dt, { player: session.player, yaw: session.player.yaw, calm: calm(), pixelRatio: renderer.getPixelRatio() }); sky?.update(skyMs, dt); }
    app.render(); if (live && (saveT += dt) > 10) { saveT = 0; save.write(); }
  }
  requestAnimationFrame(frame);
}
boot().catch((e) => { errors.push({ type: 'boot', message: String(e?.stack ?? e) }); document.querySelector('#title .load span').textContent = `載入失敗：${e?.message ?? e}`; console.error(e); });
