---
floor: 88
audio_pack_id: "audio-floor-088"
composer_or_curator: "@iotya"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "依層主在認領 Issue #625 寫下的聲音描述（鶯張木板、梵鐘、千門風鳴）起草編曲規格；BPM、調性、配器與 Prompt 皆為 AI 提案，待層主確認"
human_curator: "@iotya"
human_reviewed: false
---

# 🎵 第 88 層音樂與聲景規格（Audio & Music Spec）

> v0.1 只有編曲規格與可復現的 Prompt，沒有音檔。全部為原創描述，不引用任何既有曲目，也不使用官方原聲帶或無授權音檔。

**全層的編曲原則：** 這一層的玩法靠耳朵。鶯張木板的鳴聲、梵鐘與 Boss 的前搖都是遊戲資訊，配樂要讓出空間：旋律樂器避開板鳴所在的高音域，樂句之間留白，任何時候都不蓋過前搖音。

## 1. 主城主題曲（Town Theme）：懸臺門前町

- **情緒關鍵詞**：坡道上的日常、冷空氣裡的暖燈、安靜而有人氣
- **BPM / 拍號 / 調性**：84 BPM · 4/4 拍 · D 都節音階（D–E♭–G–A–B♭）
- **主奏樂器**：箏主奏、篠笛對旋律、三味線撥奏伴奏、木魚輕拍、低音提琴鋪底
- **結構與循環點（Loop）**：40 小節，約 1:54 無縫循環
- **聲景搭配**：遠處梵鐘由環境音層播放，不寫進樂譜；樂曲在每 8 小節的尾拍留一拍空白給鐘聲
- **AI / 編曲參考 Prompt**：`Original quiet hillside temple-town theme, koto lead, shinobue counter-melody, plucked shamisen, soft wooden fish percussion, upright bass pad, D miyako-bushi scale (D, E-flat, G, A, B-flat), cold clear air with warm lantern light, 84 BPM, 4/4, loopable, sparse arrangement with rests`

## 2. 野外與迷宮氛圍（Field & Labyrinth）

### 野外：萬板原

- **設計**：玩家腳下的鶯張木板本身就是高音旋律，配樂只給低音與長音。尺八長音加低音箏的持續音，樂句之間有長休止。
- **BPM / 拍號 / 調性**：60 BPM · 自由拍感（記譜 4/4）· A 小調五聲
- **動態變奏**：白天（尺八與低音箏，最疏）→ 黃昏（加入弦樂長音）→ 夜晚（只剩低音持續音與風聲）
- **戰鬥銜接**：怪物被板鳴引來時加入太鼓的低音滾奏，不加旋律
- **AI / 編曲參考 Prompt**：`Original sparse field ambience, breathy shakuhachi long tones, low bass koto drone, long silences between phrases, A minor pentatonic, 60 BPM, leaves the high register empty, cold open plateau`

### 迷宮：千門坂

- **壓迫感設計**：無旋律。門洞隧道的風鳴是主體，音樂只疊一層笙的持續和音與很低的弦樂持續音，音高貼著風鳴的基音。玩家在原野上習慣依賴的板聲在這裡聽不清楚，配樂不提供任何節拍。
- **AI / 編曲參考 Prompt**：`Original labyrinth drone, no melody, no pulse, sustained sho clusters over a very low string drone, blends with tunnel wind tone, uneasy and continuous`

## 3. 守層 Boss 戰配樂（Boss Battle）：懸臺雙仁王

兩尊各有一個動機：吼王是尺八的強吹短句，默王是拍子木與休止。

- **Phase 1**：132 BPM · 4/4 拍 · D 小調。太鼓與三味線的固定音型推進，兩個動機分別放在左右聲道，對應兩尊的站位。
- **Phase 2（開閉互換）**：138 BPM。每次〈交位〉時兩個動機交換樂器與聲道；編曲本身不提示誰開誰閉，判斷仍然要靠下顎鋼扣的聲音。
- **Phase 3（拔柱與傾斜）**：144 BPM。兩個動機合併成齊奏，加入低音弦樂的下行固定音型與梵鐘重擊；太鼓改為每小節一擊，讓出〈柱棍橫掃〉拖過木板的連續板鳴。
- **混音規則**：開口吼的哨音、下顎鋼扣聲、踏破前的板聲出現時，配樂在相同頻段自動壓低。
- **AI / 編曲參考 Prompt**：`Original two-guardian boss battle, taiko and shamisen ostinato, two contrasting motifs panned left and right (overblown shakuhachi bursts versus wooden clappers and silence), D minor, 132 BPM rising to 144 BPM, final section in unison with descending low strings and temple bell hits, leaves space for sound cues`

## 4. 玩法音效（Gameplay Sound Cues）

這一節的聲音是遊戲資訊，不是配樂。數值以 [`design-spec.yaml`](./design-spec.yaml) 的 `board_acoustics`、`bell`、`wind_masking` 為準；以下只寫聽起來該是什麼樣子，沒有音檔。

### 鶯張板

- **音高**：萬板原分成 12 個音高帶，由低處到高處依序是 A5、C6、D6、E6、G6、A6、C7、D7、E7、G7、A7、C8（880–4186 Hz），是 A 小調五聲，與野外配樂同調。同一帶內每片板再偏 ±30 音分。野外配樂的旋律樂器不進入 880 Hz 以上的音域。
- **一聲板鳴的形狀**：很短的上滑音。起音 4 毫秒內到頂，音高在 40 毫秒內上滑約四度，再略為回落，總長約 0.12 秒；起音帶一點 3–5 kHz 的摩擦聲，是扣件擦過的聲音。腳離開板子時有一聲較輕的回音，兩聲合起來就是鶯張板特有的「啾、啾」。
- **五種板況的聽感**：

| 板況 | 聽感 |
| :--- | :--- |
| 正音 | 乾淨的一聲上滑鳥鳴 |
| 霜悶 | 悶、短、沒有上滑，像隔著布 |
| 走音・偏高 | 比鄰片高兩個音，帶一點金屬的「叮」 |
| 走音・偏低 | 比鄰片低兩個音，尾音帶喀啦聲，拖約 0.22 秒 |
| 巢板 | 鳥鳴底下多一聲空的「咚」，之後有細碎的刮擦聲 |

- **石板**：短促的硬質腳步聲，沒有音高。
- **啞板（已打楔）**：完全不響。主線《靜板路》選擇打楔後，原野的板鳴會缺一條。

### 梵鐘

- 低而長的一聲，基音約 110–130 Hz，帶緩慢的拍音，餘韻約 9 秒；其中前 8 秒蓋過板鳴所在的頻段，這段時間聽板鼬與簷鴞伏低不動。
- 撞木後拉時繩與木頭有一聲吱呀，只在寺境內聽得到。
- 白天每一百數一響，午時歇半個時辰，夜裡不撞。在千門坂內聽不到。

### 千門坂的風鳴

- 持續的低頻風鳴，基音約 90 Hz 與其八度；陣風來時音高上揚。它蓋過腳步聲與怪物的前搖音，蓋過多少依分段不同。
- **風歇**：大約每二十五數風會停一次，約六數。這時風鳴退到幾乎聽不到，是坂裡唯一能用耳朵的時候。
- 走出最後一門，風鳴在一步之內消失。

### 雙仁王

- **下顎鋼扣**：鎖上是短促的「喀」（約 0.08 秒，2.5 kHz 附近）；鬆開是拖長的「鏘」（約 0.4 秒）。這兩聲是第二階段唯一可靠的辨識依據，任何時候都不被配樂蓋過，並帶有方位。
- **開口吼的前搖**：喉部鋼片的哨音在 1.5 秒內由低升高，升到頂就是吼。
- **踏破的前搖**：落點那幾片板先發出走音的悶響。
- **腳步**：兩尊每一步都踩響舞台的板，比玩家的板鳴低一個八度，位置聽得出來。
- **柱棍橫掃的前搖**：棍尾拖過木板，沿途的板連續鳴響，由遠而近。
