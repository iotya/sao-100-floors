// 驗收把手 window.__f088：狀態唯讀，另有傳送、步進、鏡頭、鐘、Boss 的操作。
import { CAMERAS } from '../config/route.js';
import { CHECKPOINTS, INNER_STAGE } from '../config/zones.js';
import { LOOK } from '../config/look.js';
import { headingToYaw, toThree } from '../logic/coords.js';

const RAD = Math.PI / 180;
export function installHandle({ app, session, parts, errors, missing }) {
  const need = (what, name) => { if (!what) throw new Error(`${name} 沒有載入`); return what; };
  const moveTo = (x, z, yaw, pitch, y) => { session.settle(); app.syncFade(); session.place(x, z, yaw, y ?? 0); session.player.pitch = pitch; app.input.setLook(yaw, pitch); app.rig.snap(); };
  const inner = () => { const p = session.player; if (p.zone !== 'inner-stage') moveTo(48, -624, -Math.PI / 2, 0, 42); };
  const handle = {
    errors, missing, look: LOOK, cameras: CAMERAS, checkpoints: Object.keys(CHECKPOINTS),
    get state() {
      const p = session.player, boss = parts.boss?.view() ?? null;
      return {
        position: { x: p.x, y: p.y, z: p.z }, yawDeg: p.yaw / RAD, pitchDeg: p.pitch / RAD, zone: p.zone, mode: p.mode, plate: session.plate && { ...session.plate }, playing: app.playing, paused: app.paused,
        flags: { ...session.quest.save.data.flags }, checkpoint: session.quest.save.data.checkpoint, objective: session.quest.objective(), survey: session.places.survey.map((m) => ({ ...m })), chips: session.quest.save.data.chips, stats: { ...session.stats },
        bell: parts.bell?.view() ?? null, windMask: session.windMask(), lull: session.lull, lastChirp: parts.acoustics?.last(1)[0] ?? null, combat: parts.combat?.view() ?? null, creatures: parts.creatures?.view() ?? [],
        boss: boss && { phase: boss.phase, started: boss.started, defeated: boss.defeated, balance: boss.balance, sharedHp: boss.sharedHp, broken: parts.arena.brokenCells().length, tilt: boss.tilt, guardians: boss.guardians.map((g) => ({ id: g.id, role: g.role, bars: g.bars, hpInBar: g.hpInBar, locked: g.locked, enraged: g.enraged, move: g.move, x: g.pos.x, z: g.pos.z })) },
      };
    },
    /** teleport('cp-steps') 或 teleport(x, z, yawDeg, pitchDeg)，後者用 Three 座標（z = −北）。 */
    teleport(a, z, yawDeg = 0, pitchDeg = 0) {
      app.freeCamera(null);
      if (typeof a === 'string') { const c = CHECKPOINTS[a]; if (!c) throw new RangeError(`沒有這個存檔點：${a}`); moveTo(c.pos[0], -c.pos[1], c.yaw, 0, c.pos[2]); } else moveTo(a, z, yawDeg * RAD, pitchDeg * RAD, z < -600 ? 42 : 0);
      const r = INNER_STAGE.rect; if (session.player.x < r.x0 - 1 || -session.player.z < r.y0) session.leaveBoss();
      app.render(); return handle.state.position;
    },
    timeScale(n) { app.timeScale = Math.max(0, Math.min(8, n)); }, setTime(hour) { app.setHour(hour); }, setPaused(b) { app.setPaused(Boolean(b)); },
    /** 用固定 1/60 秒同步推進，再畫一張。input 可給 { moveY: 1, run: true } 之類的輸入。 */
    step(seconds, input) { const n = Math.max(1, Math.round(seconds * 60)); for (let i = 0; i < n; i++) app.tick(1 / 60, input ? { yaw: session.player.yaw, pitch: session.player.pitch, ...input } : undefined); app.render(); return handle.state.position; },
    stats: () => app.stats(), begin: () => app.begin(), setFlag(id, value) { session.setFlag(id, value); app.syncWorld(); }, ringBell() { need(parts.bell, '鐘').ring(); },
    talk: (npc) => { session.talk(npc); app.syncPanels(); }, tap: () => session.startTap(), /** 劍舉起多少（0–1）。 */ sword: () => app.sword(), /** 直接扣玩家的血。 */ hurt: (damage) => need(parts.combat, '玩家戰鬥').receive({ damage, unavoidable: true }),
    boss: { skipTo(phase) { inner(); need(parts.boss, '雙仁王').logic.debug.skipTo(phase); session.joinBoss(); }, forceExchange(half) { inner(); need(parts.boss, '雙仁王').logic.debug.forceExchange(half === true || half === 'half'); session.joinBoss(); } },
    /** camera(1–8) 切到驗收鏡頭；camera(0) 回到玩家視角。 */
    camera(n) {
      if (!n) { app.freeCamera(null); app.render(); return null; }
      const c = CAMERAS[n - 1]; if (!c) throw new RangeError(`沒有第 ${n} 號鏡頭`);
      const eye = toThree(...c.eye), to = toThree(...c.look), dx = to.x - eye.x, dz = to.z - eye.z, yaw = headingToYaw(dx, dz), pitch = Math.atan2(to.y - eye.y, Math.hypot(dx, dz));
      moveTo(eye.x, eye.z, yaw, pitch, eye.y - 1.6); app.freeCamera({ eye, yaw, pitch }); app.begin(); app.tick(1 / 60); app.render(); return c.name;
    },
  };
  window.__f088 = handle; return handle;
}
