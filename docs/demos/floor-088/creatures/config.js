// ai_assisted: true · ai_role: 怪物行為、程式化模型與動作 · human_curator: "@iotya" · human_reviewed: false
// 三種怪物的數值。取自 floors/floor-088/design-spec.yaml 的 monster_hearing 與 monsters；
// 標「本層補充」的是規格沒寫、實作必須決定的值。
export const MITE = Object.freeze({
  hp: 1200, exp: 380, col: [90, 130], respawn: 240, radius: 0.2,
  reaction: 0.4, swarm: 6, chirpsPerSecond: 3, quiet: 12, triggerLoudness: 50,
  range: 2.7,                    // 兩片板的範圍
  speed: 2.2, chase: 1.1,        // 本層補充：個體亂爬與蟲群中心移動的速度
  bite: { id: 'ankle_bite', telegraph: 0.8, shape: { kind: 'circle', radius: 1.2 }, damage: 450, cooldown: 2.2, slow: { mult: 0.8, seconds: 3, maxStacks: 2 } },
});

export const WEASEL = Object.freeze({
  hp: 16000, exp: 2900, col: [2300, 2800], respawn: 300, radius: 0.3, hurtRadius: 0.45,
  reaction: 0.6, run: 7.6, walk: 2, trot: 3.2, stoneFactor: 0.75,
  search: 4, sight: 3.5, sightStillOnStone: 1.5, loseInterest: 6,
  lock: { count: 3, window: 8, radius: 10 }, feast: 5,
  ring: 5, swap: 2,
  searchRadius: 2.5,              // 搜索時散開多遠。石島寬 5.4 m，加上近看 1.5 m 仍留得下站定的位置
  lead: 0.6, leash: 16,           // 本層補充：鎖定後的預判秒數、千門坂伏擊離開藏身處的上限
  snap: { id: 'ankle_snap', telegraph: 0.8, shape: { kind: 'cone', angle: 90, radius: 2.2 }, damage: 1900, recovery: 0.6 },
  pounce: {
    id: 'pounce', telegraph: 1, length: 6, width: 1.2, air: 0.42, damage: 3400, knockdown: 0.8,
    recovery: { hit: 0.8, parried: 1.5, frost: 1.4, whiffed: 0.8 },
  },
});

export const OWL = Object.freeze({
  hp: 38000, exp: 6400, col: [4400, 5200], respawn: 600, hurtRadius: 0.8,
  hearing: 55, cooldown: 10, chainGap: 0.6, hush: 12,   // 本層補充：連響中斷的判定、伏低噤聲的範圍
  swoop: { id: 'silent_swoop', telegraph: 1.4, release: 0.4, length: 12, width: 2, seconds: 0.62, damage: 5600, knockdown: 1.2, stuck: 2.5 },
  climb: 2.6,
});
