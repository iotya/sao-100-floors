// 一局遊戲的總控：移動、踩板、敲板、擲木片、互動、存檔點、死亡與 Boss 接線。不含 Three 與 DOM，Node 可直接跑整條路。
// 戰鬥、聲音、怪物、Boss 由外面建好傳進來；缺哪個就少哪一段，路仍然走得完。
import { CHECKPOINTS, INNER_STAGE, PLAYER, ZONES as Z } from '../config/zones.js';
import { FLAGS, createQuest } from './quest.js';
import { createDialogue } from './dialogue.js';
import { createPlaces } from './places.js';
import { NPC_SPOTS } from './world-plan.js';
import { createInteractTargets } from '../../../shared/interact/target.js';
import { yawToForward } from './coords.js';
import { hash2 } from './rng.js';

const LULL = Object.freeze({ period: 25, duration: 6, mask: 0.1 });
export const TALK_RANGE = 4;
export const TAP = Object.freeze({ seconds: 0.6, range: 2.2 });
const FIGHT = new Set(['player-hurt', 'player-guard', 'player-parry', 'player-evade', 'player-moved', 'creature-attack', 'boss-start']), CHIP_RANGE = 18, FOOT = { sneak: 0.62, walk: 0.78, run: 1.15 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createSession({ plan, save, parts = {} }) {
  const { combat = null, acoustics = null, bell = null, chips = null, tracker = null, creatures = null, boss = null, arena = null } = parts;
  const quest = createQuest({ save, plateById: plan.plateById }), stats = save.data.stats;
  const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, zone: Z.gate, mode: 'still', onWood: false, plateId: null, walked: 0, stillFor: 0 };
  let events = [], tap = null, throwing = false, slide = null, climb = null, dead = null, dashing = false, clock = 0, lull = false, bossOn = false, called = false, talkZone = null, plateNow = null;
  const emit = (type, extra = {}) => events.push({ type, x: p.x, y: p.y, z: p.z, ...extra });
  const places = createPlaces({ plan, save, quest });
  const busy = () => Boolean(climb || dead || dialogue.active);
  const targets = createInteractTargets({ margin: 0.4, range: 2.2, blocked: busy });

  const dialogue = createDialogue({
    onGive(npc, what) {
      save.data.met[npc] = true;
      if (what === 'chips') { save.data.chips = PLAYER.chips; emit('ui-chips', { count: PLAYER.chips }); }
      save.write();
    },
    onChoose(id) { quest.set(FLAGS.method, id); quest.set(FLAGS.open, true); applyMethod(); checkpoint('cp-slope-mouth'); emit('ui-choice', { id }); },
    onEnd(npc) { save.data.met[npc] = true; save.write(); emit('ui-talk-end', { npc }); },
  });
  /** 離得太遠、進入戰鬥、傳送或倒下時，對話自動收掉。 */
  function leaveTalk() { const d = dialogue.cancel(); if (d) emit('ui-talk-close', { npc: d.npc }); }
  const strayed = () => { const at = NPC_SPOTS[dialogue.active?.npc]?.pos; return Boolean(at) && Math.hypot(p.x - at[0], -p.z - at[1]) > TALK_RANGE; };
  /** 選擇的立即後果；讀檔時也走這裡。 */
  function applyMethod() {
    const m = quest.get(FLAGS.method);
    tracker?.setSolePads(m === 'sung');
    if (m === 'wedged') for (const id of plan.field.wedgeRoute()) plan.field.setState(id, 'wedged');
    plan.rope.enabled = !quest.get(FLAGS.open); plan.openColumn(Boolean(quest.get(FLAGS.defeated)));
  }
  function place(x, z, yaw, y) {
    const g = plan.groundAt(x, z, y ?? 0);
    Object.assign(p, { x, z, y: g.kind === 'none' ? y ?? 0 : g.y, vx: 0, vz: 0, walked: 0, stillFor: 0 });
    if (yaw !== undefined) p.yaw = yaw;
    p.pitch = 0; p.zone = g.zone ?? p.zone; slide = null; tap = null; tracker?.reset(); leaveTalk();
  }
  function toCheckpoint(id = save.data.checkpoint) { const c = CHECKPOINTS[id]; place(c.pos[0], -c.pos[1], c.yaw, c.pos[2]); }
  function checkpoint(id) { if (save.data.checkpoint === id) return; save.data.checkpoint = id; save.write(); emit('ui-checkpoint', { id }); }

  /** 視線打到的地面點，最遠 reach 公尺；看太遠就取 reach 處。 */
  function aimPoint(reach) {
    const f = yawToForward(p.yaw), slope = Math.tan(p.pitch), eye = p.y + PLAYER.eye;
    for (let d = 0.4; d < reach; d += 0.1) { const x = p.x + f.x * d, z = p.z + f.z * d, g = plan.groundAt(x, z, p.y); if (g.kind !== 'none' && eye + slope * d <= g.y) return { x, z, d }; }
    return { x: p.x + f.x * reach, z: p.z + f.z * reach, d: reach, open: true };
  }
  const tapTarget = () => { const s = places.sampleNear(p); if (s) return s; let a = aimPoint(TAP.range); if (a.open) { const f = yawToForward(p.yaw); a = { x: p.x + f.x * 1.3, z: p.z + f.z * 1.3 }; } return plan.plateAt(a.x, a.z); };
  function startTap(plate = tapTarget()) { if (tap || !plate) return false; tap = { t: 0, plate }; emit('ui-tap', { plateId: plate.id }); return true; }
  function finishTap() {
    const { plate } = tap; tap = null;
    const c = acoustics?.tap(plate);
    if (c) { events.push(c); if (plan.field.byId(plate.id)) creatures?.onChirp(c); }
    if (plate.material === 'stone') return emit('footstep', { ground: 'stone', x: plate.x, y: plate.y, z: plate.z, loudness: 20, mode: 'tap' });
    emit('tap-result', { plateId: plate.id, state: plate.state, band: plate.band, x: plate.x, y: plate.y, z: plate.z });
    if (!plan.field.byId(plate.id) || plate.state === 'wedged') return;
    save.data.marks[plate.id] = plate.state;
    const before = places.survey, now = places.refreshSurvey();
    now.forEach((m, i) => { if (m.done && !before[i].done) emit('ui-marker', { n: i + 1 }); });
    if (now.every((m) => m.done) && quest.set(FLAGS.survey, true)) emit('ui-survey');
    save.write();
  }
  const throwDistance = () => clamp(aimPoint(CHIP_RANGE).d, 2, CHIP_RANGE);

  // ── 移動 ──
  function move(dt, input) {
    const view = combat?.view(), dash = view?.dash, f = yawToForward(p.yaw), scale = view?.moveScale ?? 1, held = busy() || tap;
    const mx = held ? 0 : input.moveX ?? 0, my = held ? 0 : input.moveY ?? 0, len = Math.max(1, Math.hypot(mx, my));
    const wx = (f.x * my - f.z * mx) / len, wz = (f.z * my + f.x * mx) / len, amount = Math.min(1, Math.hypot(mx, my));
    const mode = input.sneak ? 'sneak' : input.run && my > 0.1 ? 'run' : 'walk', speed = PLAYER.speed[mode] * scale, k = 1 - Math.exp(-dt * 11);
    p.vx += (wx * speed - p.vx) * k; p.vz += (wz * speed - p.vz) * k;
    if (amount < 0.05 && Math.hypot(p.vx, p.vz) < 0.05) p.vx = p.vz = 0;
    let landed = false, from = { x: p.x, y: p.y, z: p.z };
    if (slide) {   // 被擊退：Boss 算好落點，這裡只負責把人送過去
      slide.t += dt; const q = Math.min(1, slide.t / slide.seconds), e = 1 - (1 - q) ** 2;
      p.x = slide.from.x + (slide.to.x - slide.from.x) * e; p.z = slide.from.z + (slide.to.z - slide.from.z) * e; p.vx = p.vz = 0;
      if (q >= 1) { slide = null; landed = true; }
    } else {
      const d = dash ? { x: dash.vx * dt, z: dash.vz * dt } : { x: p.vx * dt, z: p.vz * dt };
      let to = d.x || d.z ? plan.moveCircle(p, d, PLAYER.radius) : p;
      if (arena && -to.z > 600 && to.x > 40) to = bossOn && boss.resolveMove ? boss.resolveMove(p, to, PLAYER.radius) : arena.clampMove(p, to, PLAYER.radius);
      p.x = to.x; p.z = to.z;
      if (dashing && !dash) landed = true;
    }
    dashing = Boolean(dash);
    const g = plan.groundAt(p.x, p.z, p.y);
    if (g.kind !== 'none') { p.y = g.y; p.zone = g.zone; }
    const gone = Math.hypot(p.x - from.x, p.z - from.z), moving = gone > 0.002;
    p.speed = dt > 0 ? gone / dt : 0; p.stillFor = moving ? 0 : p.stillFor + dt;
    p.mode = dash ? 'sidestep' : !moving ? 'still' : mode;
    footfall(dt, g, landed, gone);
  }
  function plateOf(g) {
    if (!g.plateId) return null;
    if (!g.plateId.startsWith('a-')) return plan.plateById(g.plateId);
    const ix = Math.floor(p.x / 1.6), iz = Math.floor(p.z / 1.6);
    return { id: g.plateId, x: p.x, y: g.y, z: p.z, material: 'wood', state: 'tuned', band: 11, cents: Math.round((hash2(ix, iz, 88) - 0.5) * 60) };
  }
  function footfall(dt, g, landed, gone) {
    const plate = g.hole ? null : plateOf(g); plateNow = plate; p.onWood = plate?.material === 'wood'; p.plateId = plate?.id ?? null;
    const loud = tracker?.update(plate?.id ?? null, p.mode, landed, dt);
    if (loud != null) {
      const c = acoustics?.step({ actor: 'player', actorId: 'player', x: p.x, z: p.z, loudness: loud, plate });
      if (c) { events.push(c); stats.steps++; if (plan.field.byId(plate.id)) creatures?.onChirp(c); }
    }
    if (plate) { p.walked = 0; return; }
    p.walked += gone;   // 沒有板格的石地：照步幅出聲
    if (p.walked > (FOOT[p.mode] ?? 0.78) || landed) { p.walked = 0; emit('footstep', { ground: g.kind === 'wood-dead' ? 'wedged' : 'stone', mode: p.mode, loudness: p.mode === 'run' ? 24 : 12 }); }
  }

  // ── 死亡、墜落 ──
  function onFell(e) { leaveTalk(); if (e.how === 'hole') climb = { t: 0, seconds: e.returnIn ?? 8, to: e.returnTo ?? CHECKPOINTS['cp-last-gate'] }; }
  function die() { if (dead) return; leaveTalk(); dead = { t: 0, boss: Boolean(boss && bossOn && !boss.logic.view().defeated) }; climb = null; stats.deaths++; tap = null; }
  function recover() {
    const phase = dead.boss ? boss.logic.view().phase : 0; dead = null;
    if (phase) { boss.logic.resetToPhase(phase); place(47, -624, -Math.PI / 2, 42); } else { creatures?.reset(); toCheckpoint(); }
    if (save.data.met.soji && quest.get(FLAGS.method) !== 'wedged') save.data.chips = PLAYER.chips;
    combat?.revive({ hp: PLAYER.hpMax }); emit('ui-respawn', { boss: Boolean(phase) });
  }

  // ── 走到哪裡就發生什麼 ──
  function progress() {
    const y = -p.z;
    if (p.zone === Z.stage) { if (quest.set(FLAGS.firstSight, true)) emit('ui-first-sight'); if (['cp-gate'].includes(save.data.checkpoint)) checkpoint('cp-stage'); }
    if (p.zone === Z.steps && y > 246) { quest.reachSteps(); if (['cp-gate', 'cp-stage'].includes(save.data.checkpoint)) checkpoint('cp-steps'); }
    if (p.zone === Z.slopeMouth && ['cp-gate', 'cp-stage', 'cp-steps'].includes(save.data.checkpoint)) checkpoint('cp-slope-mouth');
    if (p.zone === Z.gates && p.x > 32 && y > 620) checkpoint('cp-last-gate');
    if (!called && !save.data.met.soji && p.mode === 'run' && Math.hypot(p.x - 3, y - 80) < 6) { called = true; emit('ui-callout', { key: 'soji.call' }); }
    if (bell && !save.data.met.sumi && !talkZone && Math.hypot(p.x - 25, y - 180) < 9) {   // 第一次走近鐘樓時，讓她正好數到快一百
      talkZone = 'sumi'; const left = bell.view().toNext; if (left > 5) bell.update(left - 5);
    }
    if (p.zone === Z.innerStage && !bossOn && !quest.get(FLAGS.defeated) && p.x > INNER_STAGE.rect.x0 + 1.4) {
      bossOn = true; leaveTalk();
      if (boss) boss.logic.start(); else emit('ui-missing-boss');
    }
  }
  function handle(e) {
    if (dialogue.active && FIGHT.has(e.type)) leaveTalk();
    if (e.type === 'creature-alert') stats.heard++;
    else if (e.type === 'bell-ring') stats.bells++;
    else if (e.type === 'board-break') stats.broken += e.cells?.length ?? 0;
    else if (e.type === 'player-moved') slide = { from: { x: p.x, z: p.z }, to: { x: e.x, z: e.z }, seconds: e.seconds ?? 0.3, t: 0 };
    else if (e.type === 'player-fell') onFell(e);
    else if (e.type === 'player-dead') die();
    else if (e.type === 'boss-defeated') { quest.set(FLAGS.defeated, true); save.write(); applyMethod(); }
    else if (e.type === 'player-hitbox') {
      const hits = [...(creatures?.applyPlayerHit(e) ?? []), ...(boss && bossOn ? boss.logic.applyPlayerHit(e) : [])];
      if (hits.length) emit('hit-landed', { hits, hitbox: e });
    }
  }
  const windMask = () => {
    if (p.zone !== Z.gates) return 0;
    const q = plan.gatePath.project(p.x, -p.z);
    if ((q.s > plan.gatePath.length - 1.5 && p.x > 36) || -p.z > 629.5) return 0;
    return lull ? LULL.mask : plan.gatePath.windAt(q.s);
  };

  toCheckpoint(); applyMethod();
  return {
    player: p, quest, dialogue, targets, places, stats,
    get tapping() { return tap; }, get throwing() { return throwing; }, get climbing() { return climb; }, get dead() { return dead; },
    get bossOn() { return bossOn; }, get lull() { return lull; }, get plate() { return plateNow; },
    busy, windMask, checkpoint, toCheckpoint, place, applyMethod, startTap, tapTarget,
    lantern: () => Boolean(quest.get(FLAGS.method)) && p.zone === Z.gates,
    armed: () => [Z.field, Z.slopeMouth, Z.gates, Z.innerStage].includes(p.zone) || bossOn,
    aim: () => (chips && throwing ? chips.aim({ x: p.x, y: p.y + 1.45, z: p.z }, p.yaw, throwDistance()) : null),
    /** 驗收把手用：略過劇情直接給旗標。 */
    setFlag(id, value) { quest.set(id, value); if (id === FLAGS.method) quest.set(FLAGS.open, true); applyMethod(); },
    interact() { const t = targets.current; return t ? targets.dispatch({ id: 'world.interact', target: t.id }) : 'rejected'; },
    talk(npc) { dialogue.open(npc, { flags: save.data.flags, met: save.data.met, chips: save.data.chips }); emit('ui-talk', { npc }); },
    /** 放棄 Boss 戰的狀態（傳送離開奧舞台時）。 */
    leaveBoss() { bossOn = false; },
    joinBoss() { bossOn = true; leaveTalk(); },
    /** 驗收把手傳送前：放下爬梯、倒地與被擊退的狀態。 */
    settle() { climb = dead = slide = null; if (combat?.view().state === 'dead') combat.revive({ hp: PLAYER.hpMax }); },
    /** 選單的「回到存檔點」：Boss 戰中回到這一階段開頭。 */
    respawn() { climb = null; slide = null; dead = { t: 9, boss: Boolean(boss && bossOn && !boss.logic.view().defeated) }; },
    update(dt, input = {}) {
      clock += dt; stats.time += dt;
      const on = clock % LULL.period > LULL.period - LULL.duration;
      if (on !== lull) { lull = on; emit('wind-lull', { on }); }
      if (!busy() && !slide) { p.yaw = input.yaw ?? p.yaw; p.pitch = input.pitch ?? p.pitch; }
      const free = !busy() && !slide, f = yawToForward(p.yaw), mx = input.moveX ?? 0, my = input.moveY ?? 0;
      if (combat) {
        const can = free && !tap && !throwing && this.armed();
        for (const e of combat.update(dt, {
          attack: can && input.attack, skill: can && input.skill, guard: can && input.guard, sidestep: free && input.sidestep, potion: free && input.potion, crystal: free && input.crystal,
          moveX: f.x * my - f.z * mx, moveZ: f.z * my + f.x * mx, yaw: p.yaw, pos: { x: p.x, y: p.y, z: p.z },
        })) events.push(e);
      }
      if (free && input.tap) startTap();
      if (tap && (tap.t += dt) >= TAP.seconds) finishTap();
      if (chips) {
        if (free && input.throwHeld && save.data.chips > 0) throwing = true;
        else if (throwing) {
          if (free && !input.throwCancel) { chips.throwChip({ x: p.x, y: p.y + 1.45, z: p.z }, p.yaw, throwDistance()); save.data.chips--; save.write(); emit('ui-throw'); }
          throwing = false;
        }
        for (const c of chips.update(dt)) { events.push(c); if (c.type === 'chirp') creatures?.onChirp(c); }
      }
      if (!climb && !dead) move(dt, input);
      if (acoustics) events.push(...acoustics.update(dt));
      if (bell) events.push(...bell.update(dt));
      const alive = !dead && !climb, who = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, onWood: p.onWood, still: p.stillFor > 0.05, alive };
      if (creatures && -p.z > 200) events.push(...creatures.update(dt, { player: who, combat }));
      if (boss && (bossOn || -p.z > 560)) events.push(...boss.update(dt, { player: { ...who, alive: alive && bossOn }, combat, camera: input.camera }));
      for (let i = 0; i < events.length; i++) handle(events[i]);
      if (climb && (climb.t += dt) >= climb.seconds) { const to = climb.to; climb = null; place(to.x, to.z, -Math.PI / 2, to.y); combat?.revive({ hp: combat.view().hp }); emit('ui-climbed'); }
      if (dead && (dead.t += dt) >= 2.6) recover();
      if (dialogue.active && strayed()) leaveTalk();
      progress();
      targets.update(places.candidates(p, { talk: this.talk, tap: startTap, emit, bossDone: quest.get(FLAGS.defeated) }));
      const out = events; events = []; return out;
    },
  };
}
