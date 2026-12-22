// 全部介面文字與對白，中英對照。每一列 [中文, English]；tests/world-ui.test.mjs 會檢查兩邊都有字。
const T = {
  'title.floor': ['第 八十八 層', 'Floor 88'], 'title.name': ['懸臺千門', 'The Hanging Stage and the Thousand Gates'],
  'title.lead': ['崖上的木造寺院，會響的木板，千座朱門。先聽，再踩。', 'A timber temple on a cliff, boards that sing, a thousand red gates. Listen first, then step.'],
  'title.start': ['踏出轉移門', 'Step through the gate'], 'title.continue': ['從存檔點繼續', 'Continue from checkpoint'], 'title.restart': ['從頭開始', 'Start over'],
  'title.keys': ['WASD 移動　滑鼠轉向　Shift 跑　Z 輕步（或按住 Ctrl）　E 互動　Q 敲板　F 擲木片　左鍵攻擊　右鍵格擋　R 劍技　Space 側步　H 藥水　C 結晶　Esc 選單', 'WASD move · Mouse look · Shift run · Z sneak (or hold Ctrl) · E interact · Q tap board · F throw chip · LMB attack · RMB guard · R sword skill · Space sidestep · H potion · C crystal · Esc menu'],
  'title.loading': ['正在架起舞台', 'Raising the stage'], 'title.sound': ['建議開聲音；不方便時，板鳴也會畫成漣漪。', 'Sound recommended. Board chirps are also drawn as ripples.'],
  'title.nowebgl': ['這個瀏覽器沒有 WebGL，畫面無法顯示。', 'WebGL is not available, so the scene cannot be shown.'],

  'zone.gate': ['轉移門廣場', 'Gate Plaza'], 'zone.slope': ['門前町', 'Temple Town'], 'zone.temple': ['霜檜懸臺寺', 'Frost-Hinoki Temple'], 'zone.stage': ['大舞台', 'The Great Stage'],
  'zone.steps': ['町外石階', 'Outer Steps'], 'zone.field': ['萬板原・鳴板窪', 'Field of Boards'], 'zone.slope-mouth': ['坂口', 'Slope Mouth'], 'zone.gates': ['千門坂', 'Thousand-Gate Slope'], 'zone.inner-stage': ['坂頂奧舞台', 'The Inner Stage'],

  'obj.title': ['目標', 'Goal'], 'obj.climb': ['上坡，到大舞台', 'Climb to the Great Stage'], 'obj.cross': ['下町外石階，到萬板原', 'Take the outer steps to the Field of Boards'],
  'obj.survey': ['在三座石標量路　{n}／3', 'Survey the three marker stones  {n}/3'], 'obj.yura': ['到坂口找由良', 'Find Yura at the slope mouth'], 'obj.gates': ['穿過千門坂', 'Pass through the Thousand Gates'],
  'obj.boss': ['踏上奧舞台', 'Step onto the Inner Stage'], 'obj.fight': ['讓兩尊一起倒下', 'Bring both guardians down evenly'], 'obj.column': ['走到登層鋼柱', 'Walk to the ascent column'],
  'obj.marker': ['{n} 番石標：走音 {a}／2　巢 {b}／1', 'Marker {n}: detuned {a}/2, nest {b}/1'],

  'hud.potion': ['藥', 'Potion'], 'hud.crystal': ['晶', 'Crystal'], 'hud.chip': ['木片', 'Chips'], 'hud.bell': ['鐘', 'Bell'], 'hud.low': ['低', 'low'], 'hud.high': ['高', 'high'],
  'hud.sneak': ['輕步', 'Sneaking'], 'hud.locked': ['鎖', 'Locked'], 'hud.nochip': ['沒有木片了', 'No chips left'], 'hud.debugNoPost': ['後處理未啟用（非 WebGL2 或畫質為流暢）', 'Post-processing off (no WebGL2, or Smooth quality)'],

  'state.tuned': ['正音', 'True'], 'state.detuned_sharp': ['走音・偏高', 'Detuned, sharp'], 'state.detuned_flat': ['走音・偏低', 'Detuned, flat'], 'state.nest': ['空聲，底下有巢', 'Hollow: a nest below'], 'state.frost_muffled': ['霜悶', 'Frost-muffled'], 'state.wedged': ['釘啞了，沒有聲音', 'Wedged silent'], 'state.band': ['第 {n} 帶', 'Band {n}'],

  'prompt.talk.soji': ['和宗次說話', 'Talk to Soji'], 'prompt.talk.sumi': ['和澄說話', 'Talk to Sumi'], 'prompt.talk.yura': ['和由良說話', 'Talk to Yura'], 'prompt.sample': ['敲樣板', 'Tap the sample board'], 'prompt.read': ['看告示', 'Read the notice'], 'prompt.column': ['踏進升降梯', 'Step into the lift'],

  'name.soji': ['檜垣宗次・修板匠', 'Higaki Soji, board-mender'], 'name.sumi': ['澄・敲鐘人', 'Sumi, bell-ringer'], 'name.yura': ['由良圭・燈籠商', 'Yura Kei, lantern-seller'],
  'talk.next': ['繼續', 'Next'],
  'soji.call': ['腳跟先落。你那是踩，不是走。', 'Heel first. That is stamping, not walking.'],
  'soji.first1': ['腳跟先落。你那是踩，不是走。', 'Heel first. That is stamping, not walking.'], 'soji.first2': ['門口那三片，正的、歪的、空的。閉著眼敲到分得出來，再下原。', 'Three boards by the door: true, bent, hollow. Tap them until you know each with your eyes shut. Then go down.'],
  'soji.first3': ['板子響，板上的東西就來。低的板傳得近，高的傳得遠。站著不動，什麼都不會響。', 'A board sings, and things come. Low boards carry a short way, high ones far. Stand still and nothing sings.'], 'soji.first4': ['木片六片，拿去。落在哪片，哪片替你響。', 'Six chips. Take them. Wherever one lands, that board sings for you.'],
  'soji.refill': ['木片補滿。六片，不多給。', 'Chips, filled up. Six. No more.'], 'soji.sharp': ['這片高了半音。霜咬的。別動它，動了更糟，等日頭曬過再說。', 'This one is half a tone high. Frost bit it. Leave it. Touch it and it gets worse. Wait for the sun.'],
  'soji.nest': ['敲了有空聲，底下有巢。繞過去。', 'Tap it and it sounds hollow. There is a nest below. Go around.'], 'soji.sung': ['三番帶還剩二十六片。……你那四十八個人，腳都放輕一點。', 'Twenty-six left in the third band. ... Your forty-eight. Tell them to step light.'],
  'soji.wedged1': ['板不用釘。打了釘的板不叫板，叫棺材蓋。', 'Boards take no nails. A nailed board is not a board. It is a coffin lid.'], 'soji.wedged2': ['木片沒有了。', 'No more chips.'],
  'sumi.first1': ['九十七、九十八——你站我右邊說，左邊那隻已經還給鐘了——九十九、一百。', 'Ninety-seven, ninety-eight. Talk on my right, the left ear went back to the bell. Ninety-nine, one hundred.'], 'sumi.first2': ['好。你剛才說什麼？', 'Good. What were you saying?'],
  'sumi.first3': ['鐘是給板上的人聽的。響的那幾下牠們會趴下去，趴下去的時候你就走。', 'The bell is for the people on the boards. While it rings they lie flat. When they lie flat, you walk.'], 'sumi.first4': ['一百數一響，響一次夠你數十三下。鐘不看人，你自己數。', 'One stroke each hundred counts, and each stroke is good for thirteen. The bell waits for nobody. Count it yourself.'],
  'sumi.steps': ['踩了幾片？……你不記得。下次記一下，記一下就會少踩。', 'How many boards did you step on? ... You do not remember. Count next time. Counting makes you step on fewer.'], 'sumi.top': ['沒有風的晚上，上面會有兩聲。一聲很脆，喀；一聲拖著，像抽門閂。哪一聲先響沒有規矩。', 'On windless nights there are two sounds from the top. One crisp, a click. One dragging, like a bolt being drawn. There is no rule for which comes first.'],
  'sumi.soji': ['他不等我的鐘了。不等也沒關係，鐘還是在那一數上響——只是我希望他等。', 'He no longer waits for my bell. That is all right, it still rings on that count. I only wish he would wait.'],
  'yura.first1': ['一盞一千二，押金三千，回來退你。回不來，押金我留著買香。開玩笑的。……香另外算。', 'Twelve hundred a lantern, three thousand deposit, back when you are back. If not, I buy incense with it. Joking. ... Incense is extra.'], 'yura.first2': ['兩片板敲給你聽，你分得出哪片高嗎？分得出？那你運氣好。我分不出來。我隊上另外三個分得出來。', 'If I tap two boards, can you tell which is higher? You can? Lucky. I cannot. The other three in my party could.'],
  'yura.first3': ['借出四十一，回來三十八。十二號、二十七號、三十三號。我每天晚上點三盞。', 'Lent forty-one, returned thirty-eight. Numbers twelve, twenty-seven, thirty-three. I light three every night.'], 'yura.needSurvey': ['路沒定，繩不解。原上三座石標，每座敲出兩片走音、一片有巢的，再回來找我。', 'No route, no rope. Three marker stones out there. At each, find two detuned boards and one nest. Then come back.'],
  'yura.offer1': ['量完了？那這條路有兩種走法。板留著響，每一趟等鐘、派人踩響；或者打十二支楔，釘出一條啞路。', 'Surveyed? Then there are two ways. Leave the boards singing, wait for the bell, send someone to draw them off. Or drive twelve wedges and make a silent road.'],
  'yura.offer2': ['板爺會說板不能釘。他說得對，那是他的板。可是四十八個人裡，有幾個耳朵跟我一樣？', 'The old man will say boards take no nails. He is right, they are his boards. But of forty-eight people, how many have ears like mine?'], 'yura.ask': ['這條路怎麼定？選了就不改。', 'How shall the road be? You cannot change it later.'],
  'choice.sung': ['留音：讓板繼續響', 'Keep the song'], 'choice.sungHint': ['得到薄底靴墊，你的腳步變輕。板原不變。', 'Thin sole pads make your steps quieter. The field stays as it is.'],
  'choice.wedged': ['打楔：釘出一條啞路', 'Drive the wedges'], 'choice.wedgedHint': ['十二片板不再出聲，牠們踩上去也沒有聲音。坂裡的燈全部點亮。', 'Twelve boards fall silent, for them as well as for you. Every lamp on the slope is lit.'],
  'yura.sung': ['行。那就每一趟都記。你的名字我寫第一行，寫第一行的人要負責回來。靴墊是板爺寄放的，拿去。', 'Fine. Then I log every crossing. Your name goes on the first line, and the first line has to come back. The sole pads are from the old man. Take them.'],
  'yura.wedged': ['十二支，我帶人去打。坂裡的燈我全點上。啞路上牠們也沒聲音，你記得看。', 'Twelve. I will take people out. I am lighting every lamp on the slope. On the silent road they make no sound either, so use your eyes.'],
  'yura.light': ['坂裡別用耳朵，風把什麼都蓋掉了。看門柱中間那一條一條的光，哪一條忽然暗了，東西就在那後面。', 'Do not use your ears in there, the wind covers everything. Watch the strips of light between the posts. If one goes dark, something is behind it.'],
  'yura.sungAgain': ['繩解了。第一行是你。', 'The rope is down. You are the first line.'], 'yura.wedgedAgain': ['繩解了，燈也點了。', 'The rope is down and the lamps are lit.'], 'yura.end': ['借出四十二，回來三十九。', 'Lent forty-two, returned thirty-nine.'],

  'notice.entry': ['路未定，坂口封繩。要量路的到坂口找燈棚。借出四十一，回來三十八。', 'Route not set. The slope is roped off. Surveyors, find the lantern shed at the slope mouth. Lent forty-one, returned thirty-eight.'],

  'toast.checkpoint': ['已記下存檔點', 'Checkpoint saved'], 'toast.firstSight': ['大舞台', 'The Great Stage'], 'toast.marker': ['{n} 番石標量完了', 'Marker {n} surveyed'], 'toast.survey': ['三座石標都量完了。到坂口找由良。', 'All three markers surveyed. Find Yura at the slope mouth.'],
  'toast.chips': ['取得木片 ×{n}', 'Received {n} chips'], 'toast.sung': ['得到薄底聽板靴墊', 'Received thin listening soles'], 'toast.wedged': ['十二片板釘啞了，坂裡的燈全亮', 'Twelve boards wedged, every slope lamp lit'], 'toast.rope': ['封坂繩解開了', 'The seal rope is down'],
  'toast.saveOff': ['進度存不進這個瀏覽器，關掉分頁就會消失', 'Progress cannot be saved in this browser. It is lost when the tab closes.'], 'toast.saveBroken': ['舊存檔讀不出來，已留一份備份，這次從頭開始', 'The old save could not be read. A backup was kept and you start fresh.'], 'toast.saveSealed': ['舊存檔讀不出來，也備份不了。原檔不動，這次的進度不會保存', 'The old save could not be read or backed up. It is left as it is, and this run will not be saved.'],
  'toast.lost': ['甩掉了', 'You lost them'], 'toast.phase': ['第 {n} 階段', 'Phase {n}'], 'toast.rapid': ['連響：簷鴞聽見了', 'Rapid chirps: the owl heard'],

  'sub.bell': ['〔鐘〕', '[Bell]'], 'sub.pull': ['〔撞木往後拉〕', '[The striker is drawn back]'], 'sub.lull': ['〔風歇〕', '[The wind drops]'], 'sub.weasel': ['〔鼬：板鳴逼近〕', '[Weasel: chirps closing in]'], 'sub.owl': ['〔簷鴞：門楣落霜〕', '[Owl: frost falls from the lintel]'], 'sub.mite': ['〔板下：細碎的爬動〕', '[Under the boards: skittering]'],
  'sub.closed': ['〔下顎鋼扣：喀〕', '[Jaw clasp: click]'], 'sub.open': ['〔下顎鋼扣：鏘——〕', '[Jaw clasp: a long scrape]'], 'sub.open_roar': ['〔吸氣聲〕', '[A deep intake of breath]'], 'sub.stomp': ['〔腳下的板悶響〕', '[The boards below groan]'], 'sub.closed_guard': ['〔鋼臂交叉〕', '[Steel arms cross]'], 'sub.pillar': ['〔鋼棍拖過板面〕', '[A steel pole drags over the boards]'], 'sub.sweep': ['〔肩甲後拉〕', '[A shoulder plate winds back]'], 'sub.exchange': ['〔兩尊背靠背，霜揚起〕', '[Back to back, the frost rises]'], 'sub.break': ['〔板裂〕', '[Boards break]'], 'sub.lock': ['〔胸甲扣合：這一尊暫時打不動〕', '[Chest plates close: this one is locked]'], 'sub.enrage': ['〔霜震落：差太多了，另一尊發狂〕', '[Frost shakes loose: the balance is off, one is enraged]'],

  'fade.dead': ['你倒下了', 'You fell'], 'fade.deadSub': ['回到最近的存檔點', 'Returning to the last checkpoint'], 'fade.deadBoss': ['回到這一階段的開頭', 'Returning to the start of this phase'], 'fade.climb': ['沿檢修梯爬回板面', 'Climbing the service ladder'],
  'menu.title': ['歇腳', 'Rest'], 'menu.resume': ['回到路上', 'Back to the road'], 'menu.respawn': ['回到存檔點', 'Return to checkpoint'], 'menu.restart': ['從頭開始（清除進度）', 'Start over (clears progress)'], 'menu.restartSure': ['再按一次就清除進度', 'Press again to clear progress'],
  'menu.quality': ['畫質', 'Quality'], 'menu.smooth': ['流暢', 'Smooth'], 'menu.standard': ['標準', 'Standard'], 'menu.fine': ['精細', 'Fine'], 'menu.reload': ['畫質會在重新載入後完全套用', 'Quality fully applies after a reload'], 'menu.lang': ['語言', 'Language'],
  'menu.master': ['總音量', 'Master volume'], 'menu.effects': ['音效', 'Effects'], 'menu.ambience': ['環境聲', 'Ambience'], 'menu.music': ['配樂', 'Music'], 'menu.muted': ['靜音', 'Mute'], 'menu.sensitivity': ['轉向靈敏度', 'Look sensitivity'], 'menu.invertY': ['上下反轉', 'Invert vertical look'],
  'menu.reduceFlicker': ['減少閃爍', 'Reduce flicker'], 'menu.reduceMotion': ['減少鏡頭晃動', 'Reduce camera motion'], 'menu.ripples': ['聲音漣漪與耳形記號', 'Sound ripples and ear marks'], 'menu.subtitles': ['聲音字幕', 'Sound subtitles'],
  'touch.attack': ['攻', 'Atk'], 'touch.skill': ['技', 'Skill'], 'touch.guard': ['擋', 'Guard'], 'touch.sidestep': ['步', 'Step'], 'touch.tap': ['板', 'Tap'], 'touch.throwHeld': ['擲', 'Chip'], 'touch.interact': ['互動', 'Use'], 'touch.sneak': ['輕步', 'Sneak'], 'touch.menu': ['選單', 'Menu'], 'touch.potion': ['藥', 'Heal'],

  'lost.title': ['畫面停了', 'The picture stopped'], 'lost.body': ['顯示卡收回了這個分頁的繪圖資源。驅動程式重啟，或同時開太多 3D 分頁時會這樣。', 'The graphics card took back this tab\'s resources. This happens when the driver restarts or too many 3D tabs are open.'], 'lost.saved': ['進度已存好，重新載入後從最近的存檔點繼續。', 'Progress is saved. Reload to continue from the last checkpoint.'], 'lost.unsaved': ['這次的進度沒能存下來。', 'This run could not be saved.'], 'lost.reload': ['重新載入', 'Reload'],

  'result.title': ['帳本', 'The Ledger'], 'result.line': ['「借出四十二，回來三十九。」', '"Lent forty-two, returned thirty-nine."'], 'result.time': ['用時', 'Time'], 'result.steps': ['踩響', 'Boards sounded'], 'result.heard': ['被聽見', 'Times heard'], 'result.bells': ['鐘響', 'Bell strokes'], 'result.broken': ['破板', 'Boards broken'], 'result.deaths': ['倒下', 'Falls'], 'result.choice': ['這條路', 'The road'], 'result.sung': ['留著響', 'Left singing'], 'result.wedged': ['釘到啞', 'Wedged silent'], 'result.none': ['未定', 'Not set'], 'result.stay': ['再走走', 'Keep walking'],
  'missing.title': ['有模組沒有載入', 'Some modules did not load'], 'missing.boss': ['雙仁王與奧舞台板面：未載入，這一段只能走過', 'Twin guardians and stage deck: not loaded, walk-through only'], 'missing.creatures': ['怪物：未載入', 'Creatures: not loaded'], 'missing.audio': ['聲音：未載入', 'Audio: not loaded'], 'missing.combat': ['玩家戰鬥：未載入', 'Player combat: not loaded'], 'missing.acoustics': ['板鳴與鐘：未載入', 'Board chirps and bell: not loaded'], 'missing.sky': ['共用天空：未載入，改用本層罩色', 'Shared sky: not loaded, using this floor\'s veil'], 'missing.post': ['後處理：未載入', 'Post-processing: not loaded'],
};
export const KEYS = Object.freeze(Object.keys(T));
export const LANGS = Object.freeze(['zh', 'en']);
export function createI18n(lang = 'zh') {
  let now = lang;
  return {
    get lang() { return now; },
    set(l) { if (!LANGS.includes(l)) throw new RangeError(`沒有這個語言：${l}`); now = l; },
    t(key, vars = {}) {
      const row = T[key]; if (!row) throw new RangeError(`沒有這條文字：${key}`);
      return row[now === 'en' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
    },
    has: (key) => key in T,
  };
}
export const table = T;
