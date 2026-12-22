// Assembles floor 22's lakeside block. create() needs no renderer, so the tests build the same scene in Node.
import * as T from 'three';
import { ALL_HOUSES } from '../logic/layout.js';
import { buildOuterTrees, buildTrees } from '../logic/forest.js';
import { gustAt, WIND_DIR } from '../logic/wind.js';
import { periodWeights } from '../logic/periods.js';
import { LOOK } from './look.js';
import { createMaterials } from './materials.js';
import { createTerrain } from './terrain-mesh.js';
import { createForest, buildFarTrees } from './trees.js';
import { createUndergrowth } from './undergrowth.js';
import { createDecks } from './decks.js';
import { createHouses, roofRise } from './houses.js';
import { createProps } from './props.js';
import { createLake, fillSkyline } from './water.js';
import { createStream } from './stream.js';
import { createLights } from './lights.js';
import { createSmoke } from './smoke.js';
import { createRim } from './rim.js';
import { createGate } from './gate.js';
import { createShadowProxy } from './shadow-proxy.js';
import { release } from './release.js';
import { FLAGS, HOUSE } from '../logic/floor-data.js';

const mixBy = (table, w) => w.dawn * table.dawn + w.day * table.day + w.dusk * table.dusk + w.night * (table.night ?? table.dusk);

export function createWorld({ quality, anisotropy = 4 }) {
  const scene = new T.Scene(), mats = createMaterials({ anisotropy }), trees = buildTrees(), outer = buildOuterTrees(), far = buildFarTrees();
  scene.name = 'floor-022'; scene.fog = new T.FogExp2(0xb8c4cc, 0.00016);
  const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xffffff, 0x554433, 1); sun.name = 'sun'; sun.castShadow = true;
  const S = LOOK.shadow; sun.shadow.mapSize.set(quality.shadow, quality.shadow); sun.shadow.bias = S.bias; sun.shadow.normalBias = S.normalBias; sun.shadow.radius = S.radius; Object.assign(sun.shadow.camera, { near: 1, far: 420 });
  scene.add(sun, sun.target, hemi);
  const terrain = createTerrain(mats, trees), forest = createForest(mats, trees, outer, far, quality), under = createUndergrowth(mats, quality), decks = createDecks(mats), houses = createHouses(mats), props = createProps(mats), lake = createLake(), stream = FLAGS.hasStream ? createStream(mats) : null, lights = createLights(mats), smoke = createSmoke(), rim = createRim(anisotropy), gate = createGate(mats);
  scene.add(terrain.group, forest.group, under.group, decks.group, houses.group, props.group, lake.mesh, lights.group, smoke.mesh, rim, gate.group, createShadowProxy()); if (stream) scene.add(stream.mesh);
  scene.traverse(o => { o.updateMatrix(); if (o !== sun && o !== sun.target && !o.isInstancedMesh) o.matrixAutoUpdate = true; });
  const tops = [...trees, ...outer, ...far].map(t => ({ x: t.x, y: t.y, top: t.z + t.h * 0.94, w: t.h * 0.13 })).concat(ALL_HOUSES.map(h => ({ x: h.x, y: h.y, top: h.floorZ + HOUSE.wall + roofRise(h), w: 3.5 })));
  let sky = null, skyCube = () => null, skylineAt = null, calm = 1; const focus = new T.Vector3(), v = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), key = new T.Color(), lastSun = new T.Vector3(), lastFocus = new T.Vector3(1e9, 0, 0);
  const viewOf = camera => { camera.getWorldDirection(v); const flat = Math.hypot(v.x, v.z), half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect); const wide = flat > 0.8 ? half / flat + 0.12 : Math.PI; return { x: camera.position.x, z: camera.position.z, fx: flat > 1e-4 ? v.x / flat : 0, fz: flat > 1e-4 ? v.z / flat : -1, cos: wide >= Math.PI / 2 ? -1 : Math.cos(wide) }; };

  function placeSun(player, view) {
    const half = quality.shadowHalf, L = sky ? sky.lighting.keyDir : v.set(0.3, 0.8, 0.2).normalize(), cam = sun.shadow.camera;
    focus.set(player.x + view.fx * half * 0.55, player.z, -player.y + view.fz * half * 0.55);
    if (cam.right !== half) { Object.assign(cam, { left: -half, right: half, top: half, bottom: -half }); cam.updateProjectionMatrix(); }
    // snap to whole texels in light space so edges do not crawl while walking
    e1.set(0, 1, 0).cross(L).normalize(); e2.copy(L).cross(e1); const texel = 2 * half / quality.shadow, a = Math.round(focus.dot(e1) / texel) * texel, b = Math.round(focus.dot(e2) / texel) * texel, c = focus.dot(L);
    focus.set(0, 0, 0).addScaledVector(e1, a).addScaledVector(e2, b).addScaledVector(L, c);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(L, 260); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    if (lastSun.distanceToSquared(L) > 1e-6 || lastFocus.distanceToSquared(focus) > 0.5) { forest.updateShadow(focus, L, half); lastSun.copy(L); lastFocus.copy(focus); }
  }

  return {
    scene, sun, hemi, mats, trees, terrain, forest, under, decks, houses, props, lake, stream, lights, smoke, rim, gate, viewOf,
    /** cube(): the sky picture the lake reflects, or null while there is none. */
    setSky(s, cube) { sky = s; skyCube = cube; },
    setCalm(v2) { calm = v2; mats.shared.uSway.value = LOOK.tree.sway * v2; },
    /** t: seconds of wind and water. player: { x, y, z } local. hour: clock. */
    update(dt, t, { camera, player, hour }) {
      const view = viewOf(camera), w = periodWeights(hour), gust = gustAt(t), U = mats.shared;
      U.uWindTime.value = t; U.uGust.value = gust; U.uWindDir.value.set(WIND_DIR[0], -WIND_DIR[1]);
      forest.update(view); under.update(view); props.update(t, gust, calm); smoke.update(dt, t, w, calm); lights.update(t, w, lake, quality.points); gate.update(player.x, player.y);
      if (stream) stream.uniforms.uFlow.value = t;
      let sunUp = 1; rim.material.color.setScalar(mixBy(LOOK.rim.tone, w));
      if (sky) {
        const L = sky.lighting; sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 260, target: focus });
        sun.intensity *= mixBy(LOOK.sun, w); hemi.intensity *= mixBy(LOOK.hemi, w); scene.environmentIntensity = mixBy(LOOK.env, w);
        sunUp = Math.max(0, L.keyDir.y); key.copy(L.keyColor).multiplyScalar(sun.intensity); U.uSunDir.value.copy(L.keyDir); U.uSunColor.value.copy(key).multiplyScalar(0.32);
        const u = lake.uniforms; u.uSkyCube.value = skyCube(); u.uHasCube.value = u.uSkyCube.value ? 1 : 0;
        u.uSunTint.value.copy(L.keyColor); u.uSunPower.value = L.isMoon ? 0 : LOOK.water.glitter * sun.intensity * 2.2; u.uDomeShade.value = LOOK.water.domeShadow * w.day; u.uCalm.value = (LOOK.water.calm + (LOOK.water.gusty - LOOK.water.calm) * gust) * (0.6 + 0.4 * calm);
        // light inside the water: sky from above plus the share of sun that enters
        u.uBodyLight.value.copy(L.hemiSky).multiplyScalar(0.34).add(v2color.copy(key).multiplyScalar(0.075 * Math.sqrt(sunUp)));
        u.uTreeTint.value.set(0.05, 0.075, 0.06).multiply(L.hemiSky).add(v2color.copy(key).multiplyScalar(0.0035));
        const smokeU = smoke.uniforms; smokeU.uSky.value.copy(L.hemiSky).multiplyScalar(0.75); smokeU.uSun.value.copy(key).multiplyScalar(0.3); smokeU.uSunDir.value.copy(L.sunDir);
        lake.water.update(dt * (0.7 + 0.6 * gust), { sun: L.keyDir, night: L.night });
        terrain.uniforms.uCaustic.value = w.day;
      }
      placeSun(player, view);
      if (!skylineAt || Math.hypot(skylineAt.x - player.x, skylineAt.y - player.y) > 7) { skylineAt = { x: player.x, y: player.y }; fillSkyline(lake, tops, player.x, player.y); }
      return { gust, weights: w, view };
    },
    /** Objects the lake mirror leaves out. */
    mirrorHidden(skyGroup) { return [lake.mesh, terrain.far, terrain.near, under.group, lights.patch, decks.group.getObjectByName('deck-frame'), stream?.mesh, skyGroup].filter(Boolean); },
    /** The sky's cube, light and meshes belong to the sky, the mirror picture to the frame: both are let go here, not disposed. */
    dispose() {
      lake.uniforms.uSkyCube.value = null; lake.uniforms.uMirror.value = lake.blank; scene.environment = null;
      gate.dispose(); release(scene, sky?.group); mats.dispose(); terrain.splat.dispose(); // the last two sit in compiled shaders, where release() cannot see them
    },
  };
}
const v2color = new T.Color();
