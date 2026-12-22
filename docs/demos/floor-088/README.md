---
floor: 88
status: draft
ai_assisted: true
ai_role: "依層主方向與 AI 提案的樓層規格，由 AI 撰寫 Demo 的場景、玩法、怪物、Boss、合成音、介面、測試與本文件"
human_curator: "@iotya"
human_reviewed: false
---

# 第 88 層 · 懸臺千門 Demo

從轉移門廣場走上門前町，穿過寺院的大舞台，橫越會響的萬板原，爬完千門坂，到坂頂奧舞台打雙仁王。單純走完主線約 7 分鐘（規格估計），不含對話與戰鬥。樓層設定見 [`floors/floor-088/`](../../../floors/floor-088/README.md)。

## 開啟

在倉庫根目錄執行，再用支援 WebGL 2 的瀏覽器開啟 `http://127.0.0.1:8088/demos/floor-088/`：

```sh
python -c "import http.server as h, functools as f; h.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'; h.ThreadingHTTPServer(('127.0.0.1',8088), f.partial(h.SimpleHTTPRequestHandler, directory='docs')).serve_forever()"
```

不要用 `python -m http.server`：在 Windows 上它把 `.mjs` 送成純文字，瀏覽器不執行，聲音會載不到。頁面啟動失敗時，標題畫面會寫出原因。

不需安裝套件，也不連外。Three.js r170 沿用第 41 層的檔案，天空、後處理、任務日誌、互動目標、動態解析度的規則與打擊回饋用全塔共用模組。

網址參數：`?q=smooth|standard|fine` 指定畫質，`?debug=1` 顯示幀率、繪製次數與座標，`?dynres=0` 關閉動態解析度。

## 操作

| 動作 | 鍵盤與滑鼠 | 觸控 |
|---|---|---|
| 移動、轉向 | WASD、滑鼠（沒鎖定時用拖曳，點一下畫面會再試） | 左下搖桿、右側拖曳 |
| 跑 | Shift | 搖桿推到底 |
| 輕步 | Z 切換，或按住 Ctrl | 輕步 |
| 互動、敲板 | E、Q | 互動、板 |
| 擲木片 | 按住 F 瞄準，放開擲出 | 擲 |
| 攻擊、格擋、劍技、側步 | 左鍵、右鍵、R、Space | 攻、擋、技、步 |
| 藥水、結晶、選單 | H、C、Esc | 藥、無、選單 |

Ctrl+W 會關掉瀏覽器分頁，網頁擋不住。橫越板原請用 Z。

## 範圍

- 做了：三位 NPC 與對話、三座石標的量路、留音或打楔的二選一、板鼬與簷鴞與板隙蟲、每數到一百響一次的鐘（每數 0.6 秒，60 秒一響，響後 8 秒牠們伏低）、雙仁王三階段、擊破後走進登層鋼柱的升降梯間結算、中英文、存檔點、觸控。
- 沒做：完整尺寸的樓層（這是壓縮版，比例見規格的 `compression`）、昏時與夜裡的板原、其他任務、與其他樓層的連通。
- 進度只存在這台瀏覽器的 `localStorage`，鍵是 `sao100_f088_demo_v1`。「從頭開始」會清掉進度，保留設定。
- 舊存檔讀不懂時，原字串先搬到 `sao100_f088_demo_v1_backup` 再從頭開始；存不進去時畫面會提示一次。
- 切到背景時聲音暫停。顯示卡收回繪圖資源時，畫面會停下來說明原因，並給「重新載入」。
- 任何一包模組載不到時，畫面左下會列出缺件，路線仍可走完。

## 規格對照

| 內容 | 規格 | 程式 |
|---|---|---|
| 座標、範圍、存檔點、視線 | `map.yaml` 的 `demo_v0_1` | `config/zones.js`、`config/route.js` |
| 板況、高度、石徑、音帶 | `design-spec.yaml` 的 `demo_v0_1.field`、`board_acoustics` | `config/field-spec.js`、`logic/field.js`、`acoustics/` |
| 風鳴遮蔽 | `design-spec.yaml` 的 `wind_masking` | `logic/gates.js` |
| 鐘的節奏 | `design-spec.yaml` 的 `bell.demo` | `config/field-spec.js`、`acoustics/bell.js` |
| 任務與選擇 | `quests/quest-f088-quiet-board-road.md` | `logic/quest.js`、`logic/dialogue.js` |
| 人物 | `npcs/*.md` | `world/npc.js`、`ui/i18n.js` |
| 怪物、雙仁王 | `design-spec.yaml`、`boss.md` | `creatures/`、`combat/`、`boss/` |
| 聲音 | `audio.md` | `audio/`、`music/` |

規格座標是 x 東、y 北、z 上，只在 `logic/coords.js` 換成 Three.js 座標。

## 測試

```sh
cd docs/demos/floor-088
node --import ./tests/register-three.mjs --test "tests/*.test.mjs"
```

`world-boot` 用假的瀏覽器與不畫圖的渲染器跑完整個入口，驗的是接線，不是畫面。

瀏覽器主控台的 `__f088` 是驗收把手：`state` 看狀態，`teleport('cp-steps')` 傳送，`camera(1)` 到 `camera(8)` 切驗收鏡頭，`step(秒)` 逐格推進，`boss.skipTo(2)` 跳階段，`errors` 列出錯誤。

## 驗證狀況

2026-12-22 在桌機 Chrome 看過（1920×945、標準畫質，約 55 fps，`errors` 為空）：八個驗收鏡頭、三位 NPC 對話、二選一、雙仁王三階段與擊破、結算、選單、存檔續玩，以及直向 414×896 與橫向 844×390 的版面。

同一天的最後一版再看過一次：擊破後不用傳送，從奧舞台走過橋板進升降梯，看到結算；升降梯往外看約 56 fps（176 次繪製、97 萬三角形）；焦點在拉條時按 Esc 關得掉選單；對話時收劍；繪圖資源遺失時顯示原因與「重新載入」。

只有自動測試、沒有在瀏覽器看過：指標鎖定被拒後再試、觸控鍵在對話中不收、存檔失敗與備份的提示、切到背景暫停聲音。

瀏覽器檢查時，Boss 戰與較長的路段用驗收把手跳過或代打；從轉移門一路走到開戰、以及打完 Boss 的完整流程由測試腳本以真實輸入跑過，還沒有真人從頭玩到尾。

未驗證：

- 實機手機與觸控手感、GPU 相容性。
- 真人試玩、戰鬥難度與整趟時間。測試裡的玩家是腳本。
- 聲音的聽感。
- 流暢與精細兩種畫質的幀率。
- 內容與畫面還沒有真人審過。
