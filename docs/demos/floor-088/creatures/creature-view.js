// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 把邏輯層的狀態畫出來：位置內插、姿勢、簷鴞的影子、霜屑。只讀邏輯，不改邏輯。
// 頭上的耳形記號與漣漪在 world/sound-rings.js。
import * as THREE from 'three';
import { yawTo, wrapAngle } from '../combat/hit.js';
import { createRng } from '../logic/rng.js';
import { OWL, WEASEL } from './config.js';
import { STEP } from './logic.js';
import { createWeaselModel, weaselMaterial } from './weasel-model.js';
import { poseWeasel, newPoseState } from './weasel-pose.js';
import { createOwlModel, owlMaterial, owlShadowGeometry } from './owl-model.js';
import { poseOwl, newOwlPose } from './owl-pose.js';
import { createMiteSwarm } from './mite-model.js';
import { createFrost } from './frost.js';

const DRAW_DISTANCE = 150;
const MELT_AT = 1.3, MELT_SECONDS = 0.8;       // 死後躺多久才化成霜
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.max(0, Math.min(1, v));

export function createCreatureView(ctx, logic) {
  const { env } = logic, group = new THREE.Group(), rng = createRng(8804);
  group.name = 'f088-creatures';
  const frost = createFrost(rng);
  const fur = weaselMaterial(), feathers = owlMaterial();
  group.add(frost.points);

  // ── 鼬 ──
  const weasels = env.packs.flatMap(p => p.members.map((_, i) => {
    const { mesh, bones } = createWeaselModel(fur);
    mesh.name = `weasel-${p.id}-${i}`;
    group.add(mesh);
    return { pack: p, i, mesh, bones, pose: newPoseState(rng() * 0.98 + 0.01), y: null, tilt: 0, melted: false };
  }));
  function drawWeasel(w, dt, k, eye) {
    // 重生會換一批新的個體，所以每幀都從群裡重新取
    const m = w.pack.members[w.i], { mesh } = w;
    const x = mix(m.px, m.x, k), z = mix(m.pz, m.z, k), melt = m.state === 'dead' ? clamp01((m.deadFor - MELT_AT) / MELT_SECONDS) : 0;
    mesh.visible = melt < 1 && Math.hypot(x - eye.x, z - eye.z) < DRAW_DISTANCE;
    if (melt > 0 && !w.melted) frost.burst(x, m.y + 0.2, z, 34, 0.7);
    w.melted = melt > 0;
    if (!mesh.visible) { w.y = null; return; }

    const yaw = m.pyaw + wrapAngle(m.yaw - m.pyaw) * k, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    // 板面一階一階地高低，畫面上把起伏抹平，身體順著前後腳的高差傾斜
    const front = env.ground(x + fx * 0.35, z + fz * 0.35, m.y), rear = env.ground(x - fx * 0.35, z - fz * 0.35, m.y);
    const slope = Math.abs(front - rear) < 0.7 ? Math.atan2(front - rear, 0.7) : 0, smooth = 1 - Math.exp(-dt * 14);
    w.tilt += (slope - w.tilt) * smooth;
    w.y = w.y == null || Math.abs(m.y - w.y) > 1 ? m.y : mix(w.y, m.y, smooth);
    const hop = m.state === 'leap' ? Math.sin(clamp01(m.t / WEASEL.pounce.air) * Math.PI) * 0.55 : 0;
    mesh.position.set(x, w.y + hop, z);
    mesh.rotation.set(w.tilt, yaw, 0, 'YXZ');
    mesh.scale.set(1 - melt * 0.35, Math.max(0.02, 1 - melt), 1 - melt * 0.35);

    const heard = m.ear && m.ear.until > env.now ? m.ear : m.look;
    poseWeasel(w.pose, w.bones, {
      state: m.state, move: m.move?.id, speed: m.speed, turn: wrapAngle(m.yaw - m.pyaw) / STEP, hurt: m.hurt,
      listen: heard ? { yaw: wrapAngle(yawTo(heard.x - x, heard.z - z) - yaw) } : null,
    }, dt);
  }

  // ── 鴞 ──
  const owl = env.owl ? { ...createOwlModel(feathers), pose: newOwlPose(), heard: null, melted: false } : null;
  const shade = new THREE.Mesh(owlShadowGeometry(), new THREE.MeshBasicMaterial({ color: '#060812', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  if (owl) { owl.mesh.name = 'owl'; shade.name = 'owl-shadow'; shade.visible = false; shade.renderOrder = 6; group.add(owl.mesh, shade); }

  /** 影子走在本體前面：前搖一開始就從門下滑出來，比牠早到落點。 */
  function drawShadow(o) {
    const flying = o.state === 'telegraph' && o.t > OWL.swoop.release || o.state === 'swoop';
    shade.visible = flying;
    if (!flying) return;
    const { telegraph, release, seconds } = OWL.swoop, to = o.target;
    let x, z, near;
    if (o.state === 'telegraph') {
      const s = clamp01((o.t - release) / (telegraph - release - 0.2));
      x = mix(env.spawns.owl.x, to.x, s); z = mix(env.spawns.owl.z, to.z, s); near = s * 0.7;
    } else {
      const lead = clamp01((o.t + 0.12) / seconds), { start, end } = o.line, s = clamp01(o.t / 0.12);
      x = mix(to.x, mix(start.x, end.x, lead), s); z = mix(to.z, mix(start.z, end.z, lead), s); near = 0.7 + lead * 0.3;
    }
    const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
    let top = -Infinity;
    for (const a of [-1.4, -0.7, 0, 0.7, 1.4]) top = Math.max(top, env.field.plateAt(x + fz * a, z - fx * a)?.y ?? -Infinity);
    shade.position.set(x, (top === -Infinity ? env.ground(x, z, to.y ?? o.y) : top) + 0.04, z);
    shade.rotation.y = o.yaw;
    shade.scale.setScalar(1.5 - near * 0.4);
    shade.material.opacity = 0.3 + near * 0.35;
  }
  function drawOwl(dt, k) {
    const o = env.owl, x = mix(o.px, o.x, k), y = mix(o.py, o.y, k), z = mix(o.pz, o.z, k), { mesh, pose } = owl;
    const melt = o.state === 'dead' ? clamp01((o.deadFor - 2) / MELT_SECONDS) : 0;
    if (melt > 0 && !owl.melted) frost.burst(x, y + 0.3, z, 60, 1.2);
    owl.melted = melt > 0;
    mesh.visible = melt < 1;
    drawShadow(o);
    if (o.state === 'telegraph' && o.t < OWL.swoop.release + 0.3) frost.fall(env.spawns.owl.x, env.spawns.owl.y - 0.1, env.spawns.owl.z, 90 * dt, 1.6);
    if (!mesh.visible) return;
    const yaw = o.pyaw + wrapAngle(o.yaw - o.pyaw) * k;
    mesh.position.set(x, y + pose.lift, z);
    mesh.rotation.set(0, yaw, 0);
    mesh.scale.setScalar(Math.max(0.02, 1 - melt));
    mesh.castShadow = !shade.visible;
    const h = owl.heard && owl.heard.until > env.now ? owl.heard : null;
    poseOwl(pose, owl.bones, { state: o.state, t: o.t, spread: o.spread, hurt: o.hurt, listen: h ? { yaw: wrapAngle(yawTo(h.x - x, h.z - z) - yaw) } : null }, dt);
  }

  // ── 蟲 ──
  const count = env.nests.reduce((n, nest) => n + nest.mites.length, 0), swarm = count ? createMiteSwarm(count) : null, gait = new Map();
  if (swarm) group.add(...swarm.meshes);
  function drawMites(dt, k) {
    swarm.begin();
    for (const nest of env.nests) for (const m of nest.mites) {
      if (m.state === 'hidden' || (m.state === 'dead' && m.deadFor > 2)) continue;
      const stride = ((gait.get(m.id) ?? 0) + (m.speed / 0.16) * dt) % 1;
      gait.set(m.id, stride);
      // 竄出前先在板縫裡頂起來
      const rise = m.state === 'stir' ? -0.12 + 0.1 * clamp01(m.t / 0.4) + Math.sin(m.t * 70) * 0.006 : 0;
      swarm.add({
        x: mix(m.px, m.x, k), y: mix(m.py, m.y, k) + rise, z: mix(m.pz, m.z, k), yaw: m.pyaw + wrapAngle(m.yaw - m.pyaw) * k, stride,
        raise: m.state === 'telegraph' ? clamp01(m.t / 0.25) : 0, flip: m.state === 'dead' ? clamp01(m.deadFor / 0.2) : 0,
        size: m.state === 'dead' ? 1 - clamp01((m.deadFor - 1.3) / 0.7) : 1,
      });
    }
    swarm.end();
  }

  return {
    group,
    /** 鴞停著時也會把頭轉向最近的板鳴。 */
    onChirp(c) { if (owl && c && Math.hypot(c.x - env.spawns.owl.x, c.z - env.spawns.owl.z) <= OWL.hearing) owl.heard = { x: c.x, z: c.z, until: env.now + 3 }; },
    onEvent(e) {
      if (e.type === 'chirp') this.onChirp(e);
      if (e.type === 'creature-hurt') frost.burst(e.x, e.y + (e.kind === 'mite' ? 0.08 : 0.35), e.z, 9, 0.5);
      if (e.type === 'creature-attack' && e.moveId === 'pounce') frost.burst(e.x, e.y + 0.05, e.z, 12, 0.6);
      if (e.type === 'creature-attack' && e.kind === 'owl') frost.burst(e.x, e.y + 0.05, e.z, 30, 1.2);
      if (e.type === 'creature-alert' && e.kind === 'mite') frost.burst(e.x, e.y + 0.03, e.z, 14, 0.6);
    },
    update(dt, eye) {
      const k = clamp01(logic.alpha());
      for (const w of weasels) drawWeasel(w, dt, k, eye);
      if (owl) drawOwl(dt, k);
      if (swarm) drawMites(dt, k);
      frost.update(dt);
    },
    dispose() {
      fur.dispose(); feathers.dispose(); shade.geometry.dispose(); shade.material.dispose(); frost.dispose(); swarm?.dispose();
      for (const w of weasels) w.mesh.skeleton.dispose();
      owl?.mesh.skeleton.dispose();
      group.removeFromParent();
    },
  };
}
