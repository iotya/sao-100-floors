---
floor: 22
title: "第 22 層湖畔散步 Demo"
version: "0.1"
status: "proposal"
floor_keeper: "@skmcarmen"
ai_assisted: true
ai_role: "AI 依 map.yaml、environment.yaml、audio.md 與設計書撰寫全部程式、程式貼圖、幾何、樂譜轉寫、音效與文字；未經真人試玩與審閱"
human_curator: "@iotya"
human_reviewed: false
license: "程式依倉庫授權；樂譜與音效 JSON 為 CC-BY-SA-4.0"
---

# 第 22 層湖畔散步 Demo v0.1

從 Coral 村的轉移門廣場走到湖邊，坐在棧橋盡頭看湖。玩家是第一人稱，沒有戰鬥、任務和人物。

範圍是 260 × 260 m 的湖畔村落（`floors/floor-022/map.yaml` 的 `demo_v0_1`）：廣場、村道、12 棟木屋（一棟可進入）、登記小屋外觀、湖邊平台、棧橋、棧道、小溪、林間小徑、林間空地。整座湖與對岸只供遠看。生活市集、森林之家 K4、迷宮與 Boss 不在這一版。

所有座標、尺寸、色票都是提案，等層主決定。

## 開啟

在倉庫根目錄執行下面的指令，再開 `http://127.0.0.1:8022/demos/floor-022/`：

```bash
python -c "import http.server as h; h.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'; h.ThreadingHTTPServer(('127.0.0.1',8022), __import__('functools').partial(h.SimpleHTTPRequestHandler, directory='docs')).serve_forever()"
```

不要在 Windows 直接用 `python -m http.server`：它把 `.mjs` 送成 `text/plain`，瀏覽器會拒絕執行共用的音訊模組，整個場景就不會啟動。用其他伺服器時，確認 `.mjs` 的 Content-Type 是 `text/javascript`。直接點開 `index.html`（`file://`）也不行。

場景沒啟動時，封面會寫出原因：檔案讀不到、類型不對、程式執行前出錯，或等了 20 秒還沒開始。

| 網址參數 | 作用 |
|---|---|
| `?debug=1` | 顯示 fps、draw calls、三角形、座標 |
| `?hdr=0` | 後處理的場景貼圖改回 8 位元 |
| `?dynres=0` | 關掉動態解析度 |

動態解析度最低降到 0.7。降兩級後畫面更新沒有變快，就回到原本的解析度並接受目前的速度（瀏覽器或 30 Hz 螢幕鎖住更新率時就是這樣）。規則在 `logic/pixel-scale.js`。

## 操作

| 動作 | 鍵盤與滑鼠 | 觸控 |
|---|---|---|
| 走動、快走 | WASD，Shift | 左下搖桿，推到外圈是快走 |
| 看四周 | 拖曳；或點一下畫面後移動滑鼠；方向鍵 | 拖曳畫面 |
| 坐下、開關門 | E 或 F | 右下按鈕 |
| 站起來 | 任何移動鍵，或 E | 搖桿 |
| 清晨、白天、黃昏、夜晚 | 1、2、3、4 | 選單 |
| 選單 | Esc 或 M | 右上按鈕 |

坐著的時候時間以 60 倍前進，選單可以關。站起來後天色停在當下，只以正常速度前進。

## 時段與方位

太陽用參考日 2023-06-21 計算。選這一年是因為夜晚預設時刻月亮已經落下，光源只剩星海與窗燈。

| 時段 | 定義 | 鐘點 |
|---|---|---:|
| 清晨 | 太陽仰角 +4° | 5.216 |
| 白天 | 仰角最高 | 12.03 |
| 黃昏 | 仰角 +5° | 18.75 |
| 夜晚 | 仰角低於 −18° | 22.6 |

方位一律是羅盤方位：0 是北，90 是東，順時針。local 座標 x 東、y 北、z 上；Three 的 `X = x`、`Y = z`、`Z = -y`，換算只寫在 `logic/coords.js`。

## 檔案

| 路徑 | 內容 |
|---|---|
| `main.js`、`stage.js` | 啟動、每幀流程、驗收把手；世界、天空與輸出的組合 |
| `logic/` | 純邏輯：座標資料、地形、碰撞、行走、時段、風、區域、偏好。不含畫面，可在 Node 執行 |
| `world/` | 場景：地面、湖、溪、樹、木屋、棧道、鋼構、燈、煙。憑眼睛決定的數值集中在 `world/look.js` |
| `player/` | 輸入、走路與坐下 |
| `audio/`、`music/`、`sfx/` | 混音規則、聲景、樂譜與音效 JSON |
| `ui/` | 中英文字、提示、選單 |
| `tests/` | Node 測試 |

地面高度只有一個來源：`logic/walk.js` 的 `walkAt`（Three 座標用 `groundAt`）。

## 接入的共用模組（只引用，沒有複製或修改）

| 模組 | 用途 |
|---|---|
| `../floor-041/three.module.min.js`、`../floor-010/vendor/` | Three.js r170、GLTFLoader、meshopt |
| `../../shared/sky/` | 天空、日月星、日光、環境光、霧。上層底盤下方那一條天空，本層另外調了兩個沒有寫在文件裡的 uniform（`uLayerTau`、`uFogReal`，在 `stage.js`）；共用檔改名時會直接報錯 |
| `../../shared/water/` | 湖面基底。本層在載入時替換它著色器裡的反射段落，共用檔改版而找不到替換位置時會直接報錯 |
| `../floor-001/aincrad-lighting.js` | 後處理。沒有 WebGL 2 時改直接輸出，`state.render` 會寫明 |
| `../../shared/interact/target.js`、`../../shared/dynres/dynres.js` | 互動目標、動態解析度 |
| `../../shared/audio/synth/` | 樂譜播放、音效合成與格式檢查 |
| `../../shared/models/landmarks/landmark_teleport_gate_arch.glb` | 轉移門，縮放到高 9 m。讀不到時留下素面石拱，並記進 `errors` |

## 讀寫範圍

只寫一個 `localStorage` 鍵 `f022.demo.prefs.v1`，內容是偏好：語言、畫質、音量、靜音、時段模式、坐著時天色是否前進、氣味字幕、提案聲音、減少閃動、轉頭速度。不存進度，不讀寫其他樓層或共用的鍵，不連外部網址。

## 提案與開關

| 提案 | 關掉的地方 |
|---|---|
| 村旁的小溪與原木小橋（規格只寫「清澈溪流」，位置是提案） | `logic/floor-data.js` 的 `FLAGS.hasStream` |
| c05 可以進入（沒有住戶設定） | `FLAGS.c05Enterable` |
| 溪流聲、爐火聲、夯土腳步聲（`environment.yaml` 沒有列） | `FLAGS.proposedSounds` 是預設值，選單可改 |
| 上層底盤邊緣的尺寸：側面 72 m、桁架 56 m、肋距 110 m、肋寬 16 m（設計書是 25、12、48、3 m 以上，從棧橋看太細，讀不出是鋼構） | `logic/floor-data.js` 的 `UPPER_RIM` |
| 登記小屋門楣上方的木牌只刻一本翻開的登記簿，沒有文字；要放的字留給層主 | `REGISTRY_HUT.signText` |
| 尺寸、轉移門高度 | `logic/floor-data.js` |
| 色票 | `logic/palette.js` |

`environment.yaml:35` 說白天湖面倒映上層底盤的淡淡陰影，黃昏逆光可看見護欄與桁架。白天的陰影在 150 m 外做成不超過 6% 的明暗差；強弱與季節變化 PENDING，等層主決定。

氣味字幕逐字引用 `environment.yaml:41`、`:44`、`:47`。英文是本 Demo 自己的翻譯。

## 與設計書不同的地方

- c05 的門朝 100°，平面是長方形，牆上沒有正朝東北的一面。看湖的窗開在朝 10° 的牆上，從座位往 56° 看得到棧橋盡頭，右側視線到約 75° 為止。
- 棧道的前 9 m 依 `map.yaml` 的座標落在岸上，那幾根樁立在沙石裡；其餘的樁都在水裡。
- 清晨從廣場往 47° 看（V1），太陽被右側木屋擋住，看不到湖面的光路；走到湖邊或棧橋才看得到。
- V1 在標準畫質約 50 萬個三角形，超過設計目標 45 萬，低於上限 100 萬。
- 音樂 `town_quiet` 由清晨與夜晚共用，是 `audio.md` 第 6 節寫明的簡化。

## 驗收把手

`window.__f022`：

- `state`、`stats()`、`errors`
- `teleport(X, Z, yawDeg, pitchDeg)`：Three 座標，所以 local (x, y) 要傳 `(x, -y)`。不是有限數字時拋 `TypeError`
- `setTime(hour)`，也接受 `'dawn'`、`'day'`、`'dusk'`、`'night'`
- `setPaused(b)`、`step(seconds)`：以 1/60 秒推進後畫一張
- `sit(seatId)`、`stand()`、`look(yawDeg, pitchDeg)`、`seats`
- `hold({ forward, strafe, run })`：固定移動輸入，配合 `step`；`hold(null)` 放開
- `setDoor(b)`、`interact()`

設計書第 9 節的鏡頭：

| 鏡頭 | 指令 |
|---|---|
| V1 | `setTime('dawn'); teleport(-86, 36, 47, -3)` |
| V2 | `setTime('day'); teleport(-24, -20, 37, -4)` |
| V3 | `setTime('dusk'); sit('seat_pier_end'); look(330, 1)` |
| V4 | `setTime('night'); sit('seat_boardwalk_edge'); look(285, 0)` |
| V5 | `setTime('day'); teleport(38, -9, 180, -2)` |
| V6 | `setTime('day'); teleport(92, 85, 255, -6)` |
| V7 | `setTime('dawn'); sit('seat_clearing_log'); look(15, -5)` |
| V8 | `setTime('dusk'); sit('seat_cabin_window'); look(56, 0)` |

## 檢查

在倉庫根目錄執行：

```bash
node --test "docs/demos/floor-022/tests/*.test.mjs"
node docs/shared/audio/synth/cli.mjs check docs/demos/floor-022/music docs/demos/floor-022/sfx
python scripts/validate_demos.py
```

## 未驗證

- 2026-12-22 在 Chrome（1920×945、標準畫質）看過一輪八個鏡頭、走路、選單與音訊啟動。之後的修改（鋼構、黃昏天際、木牌、樹皮、地板、窗光、動態解析度、啟動失敗訊息）只用離線的 OpenGL 程式與 Node 測試檢查過，還沒有再開瀏覽器。
- 精細與流暢畫質的實際 fps、手機、觸控、滑鼠鎖定。
- 聲音沒有人聽過。樂譜與音效只通過格式與響度檢查，聲景的音量平衡是估的。
- 選單版面、字型、鍵盤焦點與螢幕閱讀器。
