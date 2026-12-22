// ai_assisted: true · ai_role: 雙仁王的畫面：姿勢播放、跟隨晃動、霜屑與白霧 · human_curator: "@iotya" · human_reviewed: false
// 輸入是 twins.view()；這裡不決定任何規則。每一尊三次繪製（鋼、亮鋼、木），兩尊共用同一份幾何。
import * as THREE from 'three';
import { buildGuardianGeometry, guardianMaterials } from './guardian-geometry.js';
import { createRig } from './guardian-rig.js';
import { EASE, POSES, blend, breathe, sampleTrack } from './guardian-poses.js';
import { POLE } from './guardian-limbs.js';
import { BOSS, MOVES } from './moves.js';

const clamp = THREE.MathUtils.clamp, D = Math.PI / 180;
const BREATH = 2.6;

export function createGuardianView(ctx, { arena, fx }) {
  const group = new THREE.Group(), geo = buildGuardianGeometry();
  group.name = 'twin-guardians';
  const surface = (x, z) => arena.surfaceAt(clamp(x, arena.config.x0, arena.config.x1), clamp(z, arena.config.z0, arena.config.z1)).y;
  let maps = null, time = 0;

  const actors = [0, 1].map(i => {
    const rig = createRig(), mats = guardianMaterials(ctx, maps);
    maps ??= mats.maps;
    const mesh = new THREE.SkinnedMesh(geo, mats.list);
    mesh.name = `guardian-${i}`; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.add(rig.bones.root); mesh.bind(rig.skeleton, new THREE.Matrix4());
    group.add(mesh);
    return {
      i, rig, mats, mesh, pose: null, from: POSES.open, key: null, keyT: 0, jaw: i ? 0 : 28, clasp: i ? 1 : 0, sway: 0, dip: 0, frost: 1,
      breathAt: i * 1.3, look: 0, nod: 0, tremor: 0, dropPole: null, trail: 0
    };
  });

  const wp = new THREE.Vector3(), wd = new THREE.Vector3();
  const at = (a, bone, x = 0, y = 0, z = 0) => wp.set(x, y, z).applyMatrix4(a.rig.bones[bone].matrixWorld);

  // 棍倒下的方向：先試身前，會戳出欄杆就往右後方轉，直到整根都落在板面上。
  function lieAngle(g) {
    const A = arena.config, m = 0.7;
    return [10, -30, -75, -120, -170].find(az => [POLE.tip, -POLE.butt].every(l => {
      const x = g.pos.x + Math.cos(g.yaw) * 1.75 - Math.sin(g.yaw + az * D) * l, z = g.pos.z - Math.sin(g.yaw) * 1.75 - Math.cos(g.yaw + az * D) * l;
      return x > A.x0 + m && x < A.x1 - m && z > A.z0 + m && z < A.z1 - m;
    })) ?? 10;
  }

  function stanceOf(g, state) { return state.poles && !state.defeated ? POSES.pole : g.role === 'open' ? POSES.open : POSES.closed; }

  function poseFor(a, g, state, dt) {
    const seq = state.sequence, base = stanceOf(g, state);
    let id = null, t = 0, key = `stance:${g.role}:${state.poles}`;
    if (g.move) { id = g.move; t = g.moveT; key = `move:${id}`; }
    else if (seq?.type === 'pull' && seq.stage === 'pull') { id = 'pull'; t = seq.t; key = 'pull'; }
    else if (seq?.type === 'defeat') { id = 'defeat'; t = seq.t; key = 'defeat'; }
    else if (seq?.type === 'exchange' && seq.stage === 'spin' && seq.t < BOSS.exchange.apart) key = 'spin';
    // 同一招連續使用時 moveT 會倒回去，也算新的一次。
    if (key !== a.key || (id && t < a.lastT - 0.05)) { a.lower = !id && a.key === 'move:closed_guard'; a.from = a.pose ?? base; a.key = key; a.keyT = 0; }
    a.lastT = t; a.keyT += dt;
    if (id === 'defeat' && !a.dropPole && a.from.pole) { a.dropPole = a.from.pole; a.lieAz = lieAngle(g); }
    let pose = id ? sampleTrack(id, t, { from: a.from, side: g.side, base }) : a.lower ? sampleTrack('guard_lower', a.keyT, { from: a.from, base: key === 'spin' ? POSES.exchange : base }) : blend(a.from, key === 'spin' ? POSES.exchange : base, EASE.io(clamp(a.keyT / 0.55, 0, 1)));
    // 下顎與鋼扣有自己的速度：鎖上 0.08 秒、鬆開 0.4 秒，跟聲音一致。
    if (!id && key !== 'defeat') {
      const open = g.role === 'open' && state.phase < 3;
      const move = (v, to, up, down) => (to > v ? Math.min(to, v + dt * up) : Math.max(to, v - dt * down));
      a.jaw = move(a.jaw, open ? 28 : 0, 70, 350); a.clasp = move(a.clasp, open ? 0 : 1, 12.5, 2.5);
      pose = { ...pose, jaw: a.jaw, clasp: a.clasp };
    } else { a.jaw = pose.jaw; a.clasp = pose.clasp; }
    return { pose, id, t };
  }

  function effects(a, g, state, id, t, dt) {

    // 白霧：開口的從嘴裡一大團，閉口的從鼻孔兩道細縫。這是遠看也分得出開閉的第二個訊號。
    a.breathAt -= dt;
    if (a.breathAt <= 0 && state.started && !state.defeated && id !== 'open_roar') {
      a.breathAt += BREATH;
      const open = g.role === 'open' && state.phase < 3;
      wd.set(0, open ? -0.1 : -0.75, -1).transformDirection(a.rig.bones.head.matrixWorld);
      if (open) { const m = at(a, 'head', 0, 0.05, -0.5); fx.puff({ x: m.x, y: m.y, z: m.z, n: 9, spread: 0.12, v: [wd.x * 1.5, wd.y * 1.5 + 0.15, wd.z * 1.5], jitter: 0.25, size: 0.34, life: 1.1, alpha: 0.42 }); }
      else for (const k of [-1, 1]) { const m = at(a, 'head', k * 0.06, 0.18, -0.55); fx.puff({ x: m.x, y: m.y, z: m.z, n: 3, spread: 0.02, v: [wd.x * 1.7, wd.y * 1.7, wd.z * 1.7], jitter: 0.08, size: 0.11, life: 0.6, alpha: 0.5 }); }
    }
    // 狂暴：全身的霜一次震落，之後二十秒才慢慢結回來。
    if (g.enraged && a.frost > 0.99) for (const b of ['head', 'paulL', 'paulR', 'halo', 'pelvis']) { const m = at(a, b, 0, 0.3, 0); fx.puff({ x: m.x, y: m.y, z: m.z, n: 16, spread: 0.55, v: [0, -0.4, 0], jitter: 1.1, size: 0.4, life: 1.3, alpha: 0.5, sink: 2.5 }); }
    a.frost = g.enraged ? Math.max(0, a.frost - dt * 3) : Math.min(1, a.frost + dt / 20);
    a.mats.uFrost.value = a.frost;
    // 掃的時候，手或棍尾拖出一道霜。
    const swinging = g.stage === 'active' && MOVES[g.move]?.swing, dragging = id === 'pillar_sweep' && g.stage === 'telegraph' && t > 0.6;
    if (swinging || dragging) {
      const pole = id === 'pillar_sweep', m = pole ? at(a, 'pole', 0, 0, -POLE.tip) : at(a, 'wristR', 0, -0.4, 0);
      const y = pole ? m.y : Math.max(surface(m.x, m.z) + 0.3, m.y - 0.6);
      fx.puff({ x: m.x, y, z: m.z, n: dragging ? 1 : 4, spread: 0.3, v: [0, 0.4, 0], jitter: 0.6, size: dragging ? 0.3 : 0.55, life: 0.6, alpha: 0.28 });
    }
    // 交位揚起的霜幕：遮住 1.5 秒，但上半身的輪廓仍在。
    if (state.sequence?.type === 'exchange' && state.sequence.veil && a.i === 0) {
      const s = state.sequence;
      for (let k = 0; k < 4; k++) { const r = 1.6 + (k % 2) * 1.1, an = time * 7 + k * 1.6; fx.puff({ x: s.x + Math.cos(an) * r, y: surface(s.x, s.z) + 0.5 + (k % 3) * 1.1, z: s.z + Math.sin(an) * r, n: 2, spread: 0.7, v: [-Math.sin(an) * 3, 0.9, Math.cos(an) * 3], jitter: 0.6, size: 1.35, life: 1.0, alpha: 0.4 }); }
    }
    // 拔柱：檜木外皮裂開掉落。
    if (id === 'pull' && t > 3.2 && t < 5.4 && (a.trail += dt) > 0.12) {
      a.trail = 0;
      const m = at(a, 'pole', 0, 0, -1 - 5 * Math.abs(Math.sin(t * 7)));
      fx.shards({ x: m.x, y: m.y, z: m.z, n: 3, spread: 0.3, up: 1.4, out: 1.3, size: 0.8 });
    }
  }

  const view = {
    group, geometry: geo, actors,
    triangles: geo.userData.triangles, rivets: geo.userData.rivets,
    onEvent(e, state) {
      const y = e.y ?? 0;
      if (e.type === 'boss-step') fx.puff({ x: e.x, y: y + 0.08, z: e.z, n: 9, spread: 0.55, v: [0, 0.35, 0], jitter: 1.5, size: 0.42, life: 0.8, alpha: 0.32, drag: 3 });
      else if (e.type === 'boss-strike' && e.moveId === 'open_roar') {
        const g = state.guardians.find(q => q.id === e.id);
        fx.roar({ x: g.pos.x, y: g.pos.y, z: g.pos.z, yaw: e.yaw, tilt: arena.tiltDeg() * D });
      } else if (e.type === 'boss-strike' && /stomp|slam/.test(e.moveId)) {
        fx.puff({ x: e.x, y: y + 0.2, z: e.z, n: 26, spread: 0.9, v: [0, 0.8, 0], jitter: 3.4, size: 0.75, life: 1.1, alpha: 0.36, drag: 2.6 });
        const a = actors[state.guardians.findIndex(q => q.id === e.id)];
        if (a && e.moveId === 'pillar_slam') a.tremor = 1;
      } else if (e.type === 'boss-lock') {
        const a = actors[state.guardians.findIndex(q => q.id === e.id)], m = a && at(a, 'spine2', 0, 0.3, -0.7);
        if (m) fx.puff({ x: m.x, y: m.y, z: m.z, n: 10, spread: 0.5, jitter: 0.8, size: 0.3, life: 0.7, alpha: 0.45 });
      }
    },
    update(dt, state) {
      time += dt;
      const tilt = arena.tiltDeg() * D;
      state.guardians.forEach((g, i) => {
        const a = actors[i];
        const { pose, id, t } = poseFor(a, g, state, dt);
        a.pose = pose;
        // 重心：抬左腳時身體送到右邊；兩腳都著地時最低。
        const swing = g.feet.find(f => f.swinging && f.lift > 0.02), stomp = id === 'stomp_break' || id === 'twin_stomp', k = Math.min(1, dt * 7);
        a.sway += ((swing && !stomp ? -swing.side : 0) - a.sway) * k; a.dip += ((swing || stomp ? 0 : Math.min(1, Math.hypot(g.vel.x, g.vel.z))) - a.dip) * k;
        let shown = state.started && !state.defeated ? breathe(pose, time + i * 1.3, { sway: a.sway, dip: a.dip }) : pose;
        // 鎖階：胸腹鋼殼扣合，胸甲完全閉死，只剩一道細縫。
        if (g.locked && !state.defeated) shown = { ...shown, chest: 0, ribs: 0 };
        a.tremor = Math.max(0, a.tremor - dt * 1.4);
        if (a.tremor && shown.pole) shown = { ...shown, pole: { ...shown.pole, el: shown.pole.el + Math.sin(time * 95) * a.tremor * 0.8 } };
        if (a.dropPole && id === 'defeat') {
          // 手鬆開，棍沿著板面躺平。
          const q = EASE.in(clamp((t - 0.35) / 0.75, 0, 1)), lie = { g: [1.75, 0.26, -0.2], az: a.lieAz, el: 0 };
          const f = { x: -Math.sin(g.yaw + lie.az * D), z: -Math.cos(g.yaw + lie.az * D) }, r = { x: Math.cos(g.yaw), z: -Math.sin(g.yaw) };
          const slope = -Math.tan(tilt);
          lie.el = Math.atan(slope * f.x) / D; lie.g[1] += slope * (r.x * 1.75);
          const p = a.dropPole;
          shown = { ...shown, hold: 1 - clamp(t / 0.35, 0, 1), pole: { g: p.g.map((v, n) => v + (lie.g[n] - v) * q), az: p.az + (lie.az - p.az) * q, el: p.el + (lie.el - p.el) * q } };
        }
        if (!state.defeated) a.dropPole = null;
        const away = Math.hypot(state.player.x - g.pos.x, state.player.z - g.pos.z);
        a.nod += (-Math.atan2(3.6, Math.max(2.5, away)) * 0.75 - a.nod) * Math.min(1, dt * 4);
        a.look += (g.look - a.look) * Math.min(1, dt * 9);
        // 剛踏破的那隻腳陷進洞裡，等它自己拔出來。
        const feet = g.feet.map(f => ({ ...f, sink: !f.swinging && arena.surfaceAt(f.x, f.z)?.broken ? 0.28 : 0 }));
        a.rig.solve(shown, {
          x: g.pos.x, y: surface(g.pos.x, g.pos.z), z: g.pos.z, yaw: g.yaw, tilt, feet, ground: surface, look: state.started ? a.look : 0, nod: state.started ? a.nod : 0,
          time: time + i * 7.3, dt, enraged: g.enraged, gust: 0.35
        });
        if (dt > 0) effects(a, g, state, id, t, dt);
      });
    },
    dispose() { geo.dispose(); for (const a of actors) { a.mats.list.forEach(m => m.dispose()); a.rig.skeleton.dispose(); } Object.values(maps).forEach(t => t?.dispose()); }
  };
  return view;
}
