'use strict';

(() => {
  const app = document.getElementById('app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const LV = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'];
  const LV_NAME = { T1: '1級', T2: '2級', T3: '3級', T4: '4級', T5: '5級', T6: '6級' };
  const DESC = {
    T1: ['初級入門', '四十音、問候、點餐與基本句型', 'TOPIK I · 80+', 'CEFR A1'],
    T2: ['日常基礎', '旅遊購物、約會、生活會話', 'TOPIK I · 140+', 'CEFR A2'],
    T3: ['中級實用', '校園職場、公共場所、表達意見', 'TOPIK II · 120+', 'CEFR B1'],
    T4: ['中高級流利', '商務簡報、新聞文章、文化議題', 'TOPIK II · 150+', 'CEFR B2'],
    T5: ['高級進階', '經濟政策、科技評論、正式書面語', 'TOPIK II · 190+', 'CEFR C1'],
    T6: ['母語精通', '學術論文、四字成語、細膩修辭', 'TOPIK II · 230+', 'CEFR C2']
  };

  const W = {}, G = {}, WID = {}, GID = {}, LOADED = {};
  for (const l of LV) { W[l] = []; G[l] = []; LOADED[l] = false; }

  /* ---------- 狀態與儲存 ---------- */
  const KEY = 'korean-ladder-v1';
  const SW_CACHE = 'korean-ladder-v5'; // 必須與 sw.js 的 CACHE_NAME 相同
  const DEF_PREFS = () => ({
    lv: 'T1', dir: 'kz', nc: 15, vg: 'f', vn: '',
    rate: 0.92, autoPlay: true, theme: 'auto', vsrc: 'auto'
  });
  const DEF_STATE = () => ({ ...DEF_PREFS(), srs: {}, wrong: {}, gd: {}, days: {}, tr: {}, nd: {}, trSyl: true, trFont: 'pen', vwh: false });

  let S = DEF_STATE();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      S = Object.assign(DEF_STATE(), raw);
      if (!LV.includes(S.lv)) S.lv = 'T1';
      if (!['f', 'm'].includes(S.vg)) S.vg = 'f';
      if (!['auto', 'light', 'dark'].includes(S.theme)) S.theme = 'auto';
      if (!['auto', 'local', 'online'].includes(S.vsrc)) S.vsrc = 'auto';
      if (typeof S.srs !== 'object' || !S.srs) S.srs = {};
      if (typeof S.wrong !== 'object' || !S.wrong) S.wrong = {};
      if (typeof S.gd !== 'object' || !S.gd) S.gd = {};
      if (typeof S.days !== 'object' || !S.days) S.days = {};
      if (typeof S.tr !== 'object' || !S.tr) S.tr = {};
      if (typeof S.nd !== 'object' || !S.nd) S.nd = {};
    }
  } catch (_) {}

  let saveWarned = false;
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      saveWarned = false;
    } catch (_) {
      if (!saveWarned) {
        saveWarned = true;
        toast('瀏覽器儲存空間不足，請到「補充 → 進度與離線」下載備份檔');
      }
    }
  }

  /* ---------- 主題與語音鈕 ---------- */
  function applyTheme() {
    const root = document.documentElement;
    if (S.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', S.theme);
    const btn = document.getElementById('themeBtn');
    if (btn) {
      btn.textContent = S.theme === 'light' ? '☀' : S.theme === 'dark' ? '☾' : '◐';
      btn.title = '主題：' + ({ auto: '跟隨系統', light: '淺色模式', dark: '深色模式' }[S.theme]);
    }
    const meta = document.getElementById('themeMeta');
    if (meta) {
      const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      meta.content = dark ? '#121316' : '#fbfaf6';
    }
  }

  function applyVoiceBtn() {
    const btn = document.getElementById('vgBtn');
    if (btn) {
      btn.textContent = S.vg === 'm' ? '男聲' : '女聲';
      btn.title = S.vg === 'm' ? '目前：韓語男聲（點一下切女聲）' : '目前：韓語女聲（點一下切男聲）';
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2100);
  }

  /* ---------- SM-2 智慧記憶曲線 ---------- */
  const DAY = 864e5;
  const dk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const bump = () => { const t = dk(new Date()); S.days[t] = (S.days[t] || 0) + 1; };
  // 每日新卡額度：S.nd = { d: '今天日期', T1: 今天已學新卡數, ... }，跨日自動歸零
  function newToday(l) {
    const t = dk(new Date());
    if (S.nd.d !== t) S.nd = { d: t };
    return S.nd[l] || 0;
  }
  const newLeft = l => Math.max(0, (S.nc || 15) - newToday(l));

  function streak() {
    const d = new Date();
    if (!S.days[dk(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (S.days[dk(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function status(id) {
    const s = S.srs[id];
    if (!s) return 0;
    return (s[0] >= 3 && s[1] >= 14) ? 2 : 1;
  }
  function isDue(id) {
    const s = S.srs[id];
    return !!(s && s[3] <= Date.now());
  }
  function sm2Next(rec, g) {
    let [reps, ivl, ef] = Array.isArray(rec) ? rec : [0, 0, 2.5];
    ef = Number.isFinite(ef) ? ef : 2.5;
    if (g === 0) {
      reps = 0; ivl = 0;
      ef = Math.max(1.3, +(ef - 0.2).toFixed(2));
      return [reps, ivl, ef, Date.now()];
    }
    if (g === 1) {
      reps = Math.max(1, reps);
      ivl = ivl ? Math.max(1, Math.round(ivl * 1.2)) : 1;
      ef = Math.max(1.3, +(ef - 0.15).toFixed(2));
      return [reps, ivl, ef, Date.now() + ivl * DAY];
    }
    if (g === 2) {
      ivl = reps === 0 ? 1 : reps === 1 ? 6 : Math.max(1, Math.round(ivl * ef));
      reps += 1;
      return [reps, ivl, ef, Date.now() + ivl * DAY];
    }
    ivl = reps === 0 ? 4 : Math.max(4, Math.round(ivl * ef * 1.3));
    reps += 1;
    ef = Math.min(3.0, +(ef + 0.15).toFixed(2));
    return [reps, ivl, ef, Date.now() + ivl * DAY];
  }
  function grade(id, g) {
    S.srs[id] = sm2Next(S.srs[id], g);
    bump();
    save();
  }
  function previewDays(id, g) {
    if (g === 0) return '本輪重考';
    return sm2Next(S.srs[id], g)[1] + ' 天後';
  }

  /* ---------- 工具函式 ---------- */
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const plain = s => String(s || '').replace(/[【】]/g, '');
  const markEx = s => esc(s).replace(/【(.+?)】/g, '<mark>$1</mark>');

  /* ---------- 韓語 TTS（智慧自然人聲 ＋ 0.7x 慢速跟讀） ---------- */
  const ttsOK = ('speechSynthesis' in window);
  const MALE = /injoon|hyunsu|bongjin|gookmin|jimin|male|남|남성/i;
  const FEMALE = /sunhi|yuna|sora|heami|seoyeon|ji-?min|yu-?jin|female|여|여성|google/i;
  const NAT = /natural|online|neural|enhanced|premium|siri|고품질|향상/i;
  let VOICES = [];

  function loadVoices() {
    if (!ttsOK) return [];
    try {
      VOICES = speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang) || /korea|한국/i.test(v.name));
    } catch (_) { VOICES = []; }
    return VOICES;
  }
  // 有語音清單但沒有任何韓文語音 → 'missing'；清單是空的（部分瀏覽器）就不下判斷
  let VOICE_STATE = 'unknown', voiceToasted = false;
  function checkVoices() {
    if (!ttsOK) return;
    let all = [];
    try { all = speechSynthesis.getVoices(); } catch (_) {}
    if (!all.length) return;
    const prev = VOICE_STATE;
    VOICE_STATE = VOICES.length ? 'ok' : 'missing';
    if (prev !== VOICE_STATE && cur === 'home') home();
  }
  function voiceGuide() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return '<b>iPhone／iPad</b>：設定 → 輔助使用 → 朗讀內容 → 聲音 → 韓文，下載任一韓文語音（例如 Yuna）後重新開啟本 App。';
    if (/Android/.test(ua)) return '<b>Android</b>：設定 → 系統 → 語言 → 文字轉語音輸出，引擎選「Google 語音服務」，再進齒輪 → 安裝語音資料 → 韓文。（選單名稱依手機品牌略有不同）';
    if (/Windows/.test(ua)) return '<b>Windows</b>：設定 → 時間與語言 → 語音 → 新增語音 → 韓文（한국어），裝好後重新開啟瀏覽器；或改用 Chrome／Edge，通常內建線上韓文語音。';
    if (/Mac/.test(ua)) return '<b>Mac</b>：系統設定 → 輔助使用 → 朗讀內容 → 系統聲音 → 管理聲音，勾選韓文語音（例如 Yuna）。';
    return '請在系統的「文字轉語音」設定中安裝韓文（한국어）語音，或改用 Chrome／Edge 瀏覽器。';
  }

  const vGender = v => MALE.test(v.name) ? 'm' : FEMALE.test(v.name) ? 'f' : '?';

  function pickVoice() {
    const vs = VOICES.length ? VOICES : loadVoices();
    if (!vs.length) return null;
    if (S.vn) {
      const hit = vs.find(v => v.name === S.vn);
      if (hit) return hit;
    }
    const g = S.vg || 'f';
    // 流暢優先：本機語音不需要網路，幾乎零延遲；線上（雲端）自然語音較像真人但受網路影響
    const wantLocal = S.vsrc === 'local' || (S.vsrc === 'auto' && TTS.slowOnline);
    const src = v => wantLocal ? (v.localService ? 30 : 0) : S.vsrc === 'online' ? (v.localService ? 0 : 30) : 0;
    const sc = v => src(v) + (vGender(v) === g ? 15 : 0) + (NAT.test(v.name) ? 10 : 0) + (v.localService ? 0 : 2);
    return vs.slice().sort((a, b) => sc(b) - sc(a))[0];
  }

  // ---- 發音引擎狀態：延遲量測、防重複觸發、引擎暖機 ----
  const TTS = { slowOnline: false, lat: [], last: '', lastAt: 0, timer: 0, warmed: false, lastVoice: '', lastLat: null };
  function noteLatency(v, ms) {
    TTS.lastVoice = v ? v.name : '系統預設';
    TTS.lastLat = Math.round(ms);
    if (!v || v.localService || S.vsrc !== 'auto' || TTS.slowOnline) return;
    TTS.lat.push(ms);
    if (TTS.lat.length > 4) TTS.lat.shift();
    const slow = TTS.lat.filter(x => x > 900).length;
    if (slow >= 2 && VOICES.some(x => x.localService)) {
      TTS.slowOnline = true;
      toast('線上語音反應較慢，已改用本機語音（可在「補充 → 語音設定」調整）');
    }
  }
  function warmTTS() {
    if (TTS.warmed || !ttsOK) return;
    TTS.warmed = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.lang = 'ko-KR';
      const v = pickVoice();
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (_) {}
  }

  function say(text, slow = false) {
    if (!ttsOK) { toast('此瀏覽器不支援語音朗讀'); return; }
    if (VOICE_STATE === 'missing' && !voiceToasted) {
      voiceToasted = true;
      toast('這台裝置沒有韓文語音，可能聽不到發音；安裝方法請看首頁');
    }
    const t = plain(text);
    const key = t + (slow ? '|s' : '');
    const now = performance.now();
    // 自動播放與手動點擊幾乎同時觸發時，只唸一次，避免被切斷重來
    if (key === TTS.last && now - TTS.lastAt < 400 && (speechSynthesis.speaking || speechSynthesis.pending)) return;
    TTS.last = key;
    TTS.lastAt = now;
    clearTimeout(TTS.timer);
    try {
      const busy = speechSynthesis.speaking || speechSynthesis.pending;
      if (busy) speechSynthesis.cancel();
      const go = () => {
        try {
          const u = new SpeechSynthesisUtterance(t);
          u.lang = 'ko-KR';
          const base = S.rate || 0.92;
          u.rate = slow ? Math.max(0.55, +(base * 0.72).toFixed(2)) : base;
          const v = pickVoice();
          if (v) {
            u.voice = v;
            // 用女聲模擬男聲時才降音高；線上語音變調容易破音，所以只在本機語音上做
            if ((S.vg || 'f') === 'm' && vGender(v) !== 'm' && !S.vn && v.localService) u.pitch = 0.72;
          }
          const t0 = performance.now();
          u.onstart = () => noteLatency(v, performance.now() - t0);
          u.onerror = e => {
            if (e && /network|synthesis/.test(e.error || '') && v && !v.localService && S.vsrc === 'auto' && !TTS.slowOnline && VOICES.some(x => x.localService)) {
              TTS.slowOnline = true;
              toast('線上語音連線失敗，已改用本機語音');
              say(text, slow);
            }
          };
          speechSynthesis.speak(u);
          if (speechSynthesis.paused) speechSynthesis.resume();
        } catch (_) {}
      };
      // Chrome／Android 在 cancel() 後立刻 speak() 常會吃掉字頭或卡住，稍等一下再唸
      if (busy) TTS.timer = setTimeout(go, 90);
      else go();
    } catch (_) {}
  }

  const SPK_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7"/></svg>';
  const spk = (t, sm = false) => `<button type="button" class="spk${sm ? ' sm' : ''}" data-say="${esc(t)}" aria-label="正常速度朗讀" title="朗讀">${SPK_ICON}</button>`;
  const spkSlow = (t, sm = false) => `<button type="button" class="spk slow${sm ? ' sm' : ''}" data-say="${esc(t)}" data-slow="1" aria-label="慢速跟讀朗讀" title="慢速 0.7x 跟讀">0.7x</button>`;
  const STAR = '<span class="star" title="TOPIK 核心高頻">★</span>';

  /* ---------- 漸進式資料載入 ---------- */
  const loadPromises = {};
  async function loadLevel(l) {
    if (LOADED[l]) return;
    if (loadPromises[l]) return loadPromises[l];
    loadPromises[l] = (async () => {
      const [vr, gr] = await Promise.all([
        fetch(`data/v${l}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
        fetch(`data/g${l}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      ]);
      W[l] = vr.map(([w, pron, pos, m, col, ex, zh, k], i) => {
        const o = { id: `${l}|${w}`, n: i, lv: l, w, pron: pron || '', pos: pos || '', m: m || '', col: col || '', ex: ex || '', zh: zh || '', k: !!k };
        WID[o.id] = o;
        return o;
      });
      G[l] = gr.map(([p, m, c, ex, zh, tip, k], i) => {
        const o = { id: `${l}g:${p}`, n: i, lv: l, p, m, c: c || '', ex: ex || '', zh: zh || '', tip: tip || '', k: !!k };
        GID[o.id] = o;
        return o;
      });
      LOADED[l] = true;
      if (migrateGram(l)) save();
    })().catch(err => { delete loadPromises[l]; throw err; });
    return loadPromises[l];
  }

  // 舊版文法 id 用陣列順序（T1g0），改為句型字串（T1g:-이에요 / -예요）；把舊紀錄搬到新 id
  function migrateGram(l) {
    let changed = false;
    const re = new RegExp(`^${l}g(\\d+)$`);
    for (const k of Object.keys(S.gd)) {
      const mm = k.match(re);
      if (!mm) continue;
      const g = G[l][+mm[1]];
      if (g) S.gd[g.id] = S.gd[k];
      delete S.gd[k];
      changed = true;
    }
    for (const k of Object.keys(S.wrong)) {
      if (!k.startsWith('g:')) continue;
      const mm = k.slice(2).match(re);
      if (!mm) continue;
      const g = G[l][+mm[1]];
      if (g) S.wrong['g:' + g.id] = S.wrong[k];
      delete S.wrong[k];
      changed = true;
    }
    return changed;
  }

  async function ensureAllLoaded() {
    await Promise.all(LV.map(l => loadLevel(l)));
  }

  /* ---------- 路由與狀態變數 ---------- */
  let cur = 'home', C = null, Q = null, XT = 'voice';
  const wf = { q: '', f: 'all', pos: 'all', all: false, g: 0 };
  const gf = { q: '', f: 'all' };
  let cg = 0;
  let cleanupSwipe = null;

  function clearSwipeHandlers() {
    if (cleanupSwipe) { cleanupSwipe(); cleanupSwipe = null; }
  }

  function groupOpts(sel, withAll = true) {
    const ws = W[S.lv];
    const size = 40;
    const n = Math.max(1, Math.ceil(ws.length / size));
    let o = withAll ? `<option value="-1" ${sel < 0 ? 'selected' : ''}>全部 ${ws.length} 字</option>` : '';
    for (let i = 0; i < n; i++) {
      const a = i * size + 1;
      const b = Math.min((i + 1) * size, ws.length);
      const m = ws.slice(i * size, i * size + size).filter(x => status(x.id) === 2).length;
      o += `<option value="${i}" ${sel === i ? 'selected' : ''}>第 ${i + 1} 組（${a}–${b}）・已熟 ${m}</option>`;
    }
    return o;
  }

  function lvBar() {
    document.getElementById('lvs').innerHTML = LV.map(l =>
      `<button type="button" role="tab" style="--c:var(--c-${l})" aria-selected="${S.lv === l}" class="${S.lv === l ? 'on' : ''}" data-setlv="${l}">${LV_NAME[l]}</button>`
    ).join('');
    document.documentElement.style.setProperty('--lv', `var(--c-${S.lv})`);
  }

  async function setLv(l) {
    if (!LV.includes(l)) return;
    S.lv = l;
    C = null;
    Q = null;
    wf.g = 0;
    cg = 0;
    save();
    lvBar();
    if (!LOADED[l]) {
      app.innerHTML = `<div class="empty" style="padding:70px 16px">正在載入 TOPIK ${LV_NAME[l]} 教材…</div>`;
      await loadLevel(l);
    }
    render();
  }

  /* ---------- 首頁 ---------- */
  function home() {
    const l = S.lv, ws = W[l];
    const due = ws.filter(x => isDue(x.id)).length;
    const nw = ws.filter(x => !S.srs[x.id]).length;
    const masteredAll = Object.keys(S.srs).filter(k => status(k) === 2).length;
    const totalW = LV.reduce((a, v) => a + W[v].length, 0);
    const totalG = LV.reduce((a, v) => a + G[v].length, 0);
    const allLoaded = LV.every(v => LOADED[v]);

    const steps = LV.map((v, i) => {
      const w = W[v];
      const m = w.filter(x => status(x.id) === 2).length;
      const pct = w.length ? Math.round(m / w.length * 100) : 0;
      const meta = LOADED[v]
        ? `${DESC[v][1]}・${w.length} 字・${G[v].length} 文法`
        : `${DESC[v][1]}・載入中…`;
      return `<button type="button" class="step ${l === v ? 'on' : ''}" style="--i:${i};--c:var(--c-${v})" data-setlv="${v}">
        <b>${LV_NAME[v]}</b>
        <span class="t">${DESC[v][0]} <span style="opacity:.8;font-weight:500;font-size:12px">(${DESC[v][2]})</span><small>${meta}</small></span>
        <span class="p">已熟 ${pct}%</span>
        <span class="bar"><i style="width:${pct}%"></i></span>
      </button>`;
    }).reverse().join('');

    app.innerHTML = `
      <h1>一階一階，爬上 TOPIK 6級</h1>
      <p class="mute">採用 SM-2 智慧記憶曲線，每個單字皆標示「實際發音變化」與搭配表達，支援聽力辨字、韓文聽寫與完整離線使用。</p>
      ${VOICE_STATE === 'missing' && !S.vwh ? `<section class="panel vwarn" role="alert">
        <b>🔇 這台裝置找不到韓文語音</b>
        <p>聽力測驗、聽寫與描紅的發音都需要系統內建的韓文語音，目前可能聽不到聲音。安裝方法：</p>
        <p>${voiceGuide()}</p>
        <div class="acts"><button type="button" class="btn sm" id="vwTest" data-say="안녕하세요">🔊 測試發音</button><button type="button" class="btn sm" id="vwHide">知道了，不再提醒</button></div>
      </section>` : ''}
      <div class="ladder">${steps}<div class="floor"></div></div>
      <section class="panel">
        <div class="head-row">
          <h2>TOPIK ${LV_NAME[l]}・${DESC[l][0]}</h2>
          <div><span class="badge">${DESC[l][2]}</span> <span class="badge soft">${DESC[l][3]}</span></div>
        </div>
        <p class="mute">今天待複習 <b>${due}</b> 張・尚未學過 <b>${nw}</b> 張・共 ${ws.length} 字、${G[l].length} 項文法</p>
        <div class="stats">
          <div class="stat"><b>${streak()}</b><span>連續學習天數</span></div>
          <div class="stat"><b>${S.days[dk(new Date())] || 0}</b><span>今日練習次數</span></div>
          <div class="stat"><b>${masteredAll}</b><span>已熟單字（全部）</span></div>
          <div class="stat"><b>${Object.keys(S.wrong).length}</b><span>錯題本</span></div>
        </div>
        <div class="acts">
          <a class="btn pri" href="#cards">開始背單字卡</a>
          <button type="button" class="btn ai" data-startq="listen">🎧 ${LV_NAME[l]} 聽力辨字</button>
          <button type="button" class="btn ai" data-startq="wx">📝 ${LV_NAME[l]} 例句填空</button>
          <button type="button" class="btn ai" data-startq="dict">⌨️ ${LV_NAME[l]} 韓文聽寫</button>
          <a class="btn" href="#words">${LV_NAME[l]} 單字表</a>
          <a class="btn" href="#grammar">${LV_NAME[l]} 文法句型</a>
          <a class="btn ai" href="#trace" style="grid-column:1/-1">✍️ 描紅練習（四十音＋單字，含發音）</a>
        </div>
      </section>
      <section class="note">
        <b>高效率韓語學習節奏</b>
        <ul>
          <li><b>新手先看四十音＋收尾音</b>：到「補充 → 四十音發音表」與「收尾音／發音變化」點字跟讀，馬上看得懂韓劇招牌！</li>
          <li><b>注意「實際發音」</b>：韓文連音、鼻音化與硬音化很多，單字卡背面都有標出 <code>[實際發音]</code>，搭配 0.7x 慢速跟讀最有效。</li>
          <li><b>聽力＋例句雙軌練習</b>：通勤做「🎧 聽力辨字」與「📝 同詞性例句填空」，有韓文鍵盤時再挑戰「⌨️ 韓文聽寫」。</li>
          <li><b>錯題精準回考</b>：錯題本會記住當初答錯的原題型，考到會才移除。</li>
        </ul>
      </section>
      <p class="foot">${allLoaded ? `共收錄 ${totalW} 個精選韓語單字（100% 附實際發音標示、詞性、搭配表達與雙語例句）、${totalG} 項 TOPIK 文法句型。` : '正在背景載入其餘級別教材…'}<br>學習進度儲存在本機瀏覽器，支援完整離線 PWA，可在「補充 → 進度與離線」匯出 JSON 備份。</p>`;
  }

  /* ---------- 單字表 ---------- */
  function words() {
    const POS_LIST = ['all', '名詞', '動詞', '形容詞', '副詞', '代詞', '助詞', '表達'];
    app.innerHTML = `
      <h1>TOPIK ${LV_NAME[S.lv]} 單字表</h1>
      <p class="mute">每字皆標示 <code>[實際發音]</code>、羅馬拼音、搭配表達與例句；點喇叭聽標準發音，點 0.7x 慢速跟讀。</p>
      <div class="tools">
        <input type="search" id="wq" placeholder="搜尋韓文、發音、羅馬拼音或中文" value="${esc(wf.q)}">
        <label class="chk"><input type="checkbox" id="wall" ${wf.all ? 'checked' : ''}>全部級別（1–6級）</label>
      </div>
      <div class="seg" id="wfs">${[['all', '全部'], ['k', '★核心'], ['0', '未學'], ['1', '學習中'], ['2', '已熟']].map(([k, t]) => `<button type="button" data-wf="${k}" class="${wf.f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="tools">
        <select id="wg" class="sel" aria-label="選擇單字分組">${groupOpts(wf.g)}</select>
        <select id="wpos" class="sel" style="flex:0 1 130px" aria-label="篩選詞性">${POS_LIST.map(p => `<option value="${p}" ${wf.pos === p ? 'selected' : ''}>${p === 'all' ? '全部詞性' : p}</option>`).join('')}</select>
      </div>
      <p class="mute" id="wc"></p>
      <ul class="wl" id="wl"></ul>
      <button type="button" class="btn" id="wmore" style="width:100%;margin-top:10px;display:none">顯示更多</button>`;

    let lim = 80;
    const draw = () => {
      const q = wf.q.trim().toLowerCase();
      const useAll = wf.all;
      const ignoreGroup = Boolean(q || useAll || wf.f === 'k' || wf.pos !== 'all');
      const wgEl = document.getElementById('wg');
      if (wgEl) wgEl.disabled = ignoreGroup;

      let src = useAll ? LV.flatMap(l => W[l]) : W[S.lv];
      if (!ignoreGroup && wf.g >= 0) src = src.slice(wf.g * 40, wf.g * 40 + 40);

      const list = src.filter(x => {
        if (q && !`${x.w} ${x.pron} ${x.m} ${x.col} ${x.ex} ${x.zh}`.toLowerCase().includes(q)) return false;
        if (wf.pos !== 'all' && x.pos !== wf.pos) return false;
        if (wf.f === 'k') return x.k;
        if (wf.f !== 'all') return String(status(x.id)) === wf.f;
        return true;
      });

      const reason = useAll ? '（跨級別不分組）' : q ? '（搜尋時不分組）' : wf.f === 'k' ? '（核心模式不分組）' : wf.pos !== 'all' ? '（篩選詞性時不分組）' : '';
      document.getElementById('wc').textContent = `共 ${list.length} 個單字${reason}`;

      const shown = list.slice(0, lim);
      document.getElementById('wl').innerHTML = list.length ? shown.map(x => {
        const st = status(x.id);
        return `<li>
          <div class="spks">${spk(x.w)}${spkSlow(x.w, true)}</div>
          <div class="wcol">
            <div><span class="krw">${esc(x.w)}</span>${x.k ? STAR : ''}${x.lv !== S.lv ? `<span class="tag" style="--c:var(--c-${x.lv})">${LV_NAME[x.lv]}</span>` : ''}</div>
            <div><span class="pos">${esc(x.pos)}</span><span class="pron">${esc(x.pron)}</span></div>
          </div>
          <div class="mcol">
            <div class="mn">${esc(x.m)}</div>
            ${x.col ? `<div class="col">搭配：<b>${esc(x.col)}</b></div>` : ''}
          </div>
          <i class="dot s${st}" title="${['未學', '學習中', '已熟'][st]}"></i>
          ${x.ex ? `<div class="exs"><div class="spks">${spk(x.ex, true)}${spkSlow(x.ex, true)}</div><div><div class="ko">${markEx(x.ex)}</div><div>${esc(x.zh)}</div></div></div>` : ''}
        </li>`;
      }).join('') : '<li class="empty">找不到符合條件的單字</li>';

      const mb = document.getElementById('wmore');
      mb.style.display = list.length > lim ? 'flex' : 'none';
      mb.textContent = `顯示更多（還有 ${list.length - lim} 個）`;
    };

    document.getElementById('wq').oninput = e => { wf.q = e.target.value; lim = 80; draw(); };
    document.getElementById('wall').onchange = async e => {
      wf.all = e.target.checked;
      if (wf.all) {
        document.getElementById('wc').textContent = '載入全部級別中…';
        await ensureAllLoaded();
      }
      lim = 80;
      draw();
    };
    document.getElementById('wg').onchange = e => { wf.g = +e.target.value; lim = 80; draw(); };
    document.getElementById('wpos').onchange = e => { wf.pos = e.target.value; lim = 80; draw(); };
    document.getElementById('wmore').onclick = () => { lim += 120; draw(); };
    document.getElementById('wfs').onclick = e => {
      const b = e.target.closest('[data-wf]');
      if (!b) return;
      wf.f = b.dataset.wf;
      lim = 80;
      document.querySelectorAll('#wfs button').forEach(x => x.classList.toggle('on', x === b));
      draw();
    };
    draw();
  }

  /* ---------- 單字卡（SM-2 ＋ 防呆手勢） ---------- */
  function buildDeck(mode) {
    const ws = W[S.lv];
    let q;
    if (mode === 'due') q = shuffle(ws.filter(x => isDue(x.id))).concat(ws.filter(x => !S.srs[x.id]).slice(0, newLeft(S.lv)));
    else if (mode === 'weak') q = shuffle(ws.filter(x => S.srs[x.id] && status(x.id) === 1));
    else if (mode === 'grp') q = shuffle(ws.slice(cg * 40, cg * 40 + 40));
    else if (mode === 'key') q = shuffle(ws.filter(x => x.k));
    else q = shuffle(ws.slice());
    C = { lv: S.lv, mode, q, i: 0, flip: false, res: [0, 0, 0, 0], busy: false };
  }

  function cards() {
    clearSwipeHandlers();
    if (!C || C.lv !== S.lv) buildDeck('due');
    const modes = [['due', '今日複習＋新卡'], ['key', '★核心單字'], ['grp', '分組練習'], ['weak', '學習中'], ['all', '全部隨機']];
    let body;

    if (!C.q.length) {
      body = `<div class="panel empty">
        <b>${C.mode === 'due' ? '今天的卡片全部完成了！🎉' : '這個模式目前沒有卡片'}</b>
        ${C.mode === 'due' && W[S.lv].some(x => !S.srs[x.id]) ? `<p>今天的 ${S.nc || 15} 張新卡額度已用完，明天會再發新卡；想多背可以調高「每天新卡」。</p>` : ''}
        <p>可以試試「聽力辨字」、「例句填空」，或改用「全部隨機」自由複習。</p>
        <div class="acts"><button type="button" class="btn pri" data-mode="all">全部隨機</button><a class="btn ai" href="#quiz">去做測驗</a></div>
      </div>`;
    } else if (C.i >= C.q.length) {
      const [a, b, c, d] = C.res;
      const tot = a + b + c + d;
      body = `<div class="panel" style="text-align:center">
        <div class="score">${tot}</div>
        <p>這一輪共完成 ${tot} 次記憶評分</p>
        <div class="stats">
          <div class="stat"><b style="color:var(--ok)">${c + d}</b><span>記得／超熟</span></div>
          <div class="stat"><b style="color:var(--warn)">${b}</b><span>困難</span></div>
          <div class="stat"><b style="color:var(--shu)">${a}</b><span>忘了</span></div>
          <div class="stat"><b>${streak()}</b><span>連續天數</span></div>
        </div>
        <div class="acts">
          <button type="button" class="btn pri" data-mode="${C.mode}">再來一輪</button>
          <button type="button" class="btn ai" data-startq="listen">立刻聽力辨字</button>
        </div>
      </div>`;
    } else {
      const x = C.q[C.i];
      const kz = S.dir === 'kz';
      const pct = Math.round(C.i / C.q.length * 100);
      const frontBody = kz
        ? `<div class="big">${esc(x.w)}</div><div class="card-pron"><span class="pos">${esc(x.pos)}</span></div><div class="spks" style="margin-top:4px">${spk(x.w)}${spkSlow(x.w, true)}</div>`
        : `<div class="big zh">${esc(x.m)}</div><div class="card-pron"><span class="pos">${esc(x.pos)}</span></div>`;

      const backBody = `
        <div class="big" style="font-size:clamp(30px,8vw,48px)">${esc(x.w)}</div>
        <div class="card-pron"><span class="pos">${esc(x.pos)}</span>${esc(x.pron)}</div>
        <div class="mean">${esc(x.m)}</div>
        ${x.col ? `<div class="card-col">搭配：<b>${esc(x.col)}</b></div>` : ''}
        ${x.ex ? `<div class="cardex"><div class="spks">${spk(x.ex, true)}${spkSlow(x.ex, true)}</div><div><div class="ko">${markEx(x.ex)}</div><div class="zh">${esc(x.zh)}</div></div></div>` : ''}
        <div class="spks" style="margin-top:4px">${spk(x.w)}${spkSlow(x.w, true)}</div>`;

      body = `
        <div class="prog"><i style="width:${pct}%"></i></div>
        <div class="deck">
          <div id="sw">
            <span class="swipe-tag no" id="swNo">忘了</span>
            <span class="swipe-tag yes" id="swYes">記得</span>
            <div class="card ${C.flip ? 'flipped' : ''}" id="card" tabindex="0" aria-label="單字卡，按空白鍵翻面">
              <div class="face front">
                <span class="cnt">${C.i + 1} / ${C.q.length}</span>
                <span class="stamp">${LV_NAME[x.lv]}${x.k ? ' ★' : ''}</span>
                ${frontBody}
                <span class="hint">點卡片翻面・翻面後左滑忘了、右滑記得</span>
              </div>
              <div class="face back">
                <span class="cnt">${C.i + 1} / ${C.q.length}</span>
                <span class="stamp">${LV_NAME[x.lv]}${x.k ? ' ★' : ''}</span>
                ${backBody}
              </div>
            </div>
          </div>
        </div>
        <div class="grades${C.flip ? '' : ' locked'}" id="grades">
          <p class="grades-hint">先翻面確認答案，再選擇記憶程度</p>
          <button type="button" class="g0" data-g="0">忘了<small>${previewDays(x.id, 0)}</small></button>
          <button type="button" class="g1" data-g="1">困難<small>${previewDays(x.id, 1)}</small></button>
          <button type="button" class="g2" data-g="2">記得<small>${previewDays(x.id, 2)}</small></button>
          <button type="button" class="g3" data-g="3">超熟<small>${previewDays(x.id, 3)}</small></button>
        </div>`;
    }

    app.innerHTML = `
      <h1>TOPIK ${LV_NAME[S.lv]} 單字卡</h1>
      <div class="seg">${modes.map(([k, t]) => `<button type="button" data-mode="${k}" class="${C.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="tools">
        ${C.mode === 'grp' ? `<select id="cg" class="sel" aria-label="選擇分組">${groupOpts(cg, false)}</select>` : ''}
        ${C.mode === 'due' ? `<label class="chk" for="nc">每天新卡</label><select id="nc" class="sel" style="flex:0 0 auto">${[10, 15, 20, 30, 50].map(n => `<option value="${n}" ${n === (S.nc || 15) ? 'selected' : ''}>${n} 張</option>`).join('')}</select><span class="mute" style="font-size:13px">今天已學 ${newToday(S.lv)} 張</span>` : ''}
        <label class="chk"><input type="checkbox" id="cAuto" ${S.autoPlay ? 'checked' : ''}>自動發音</label>
      </div>
      <div class="seg">
        <button type="button" data-dir="kz" class="${S.dir === 'kz' ? 'on' : ''}">韓 → 中</button>
        <button type="button" data-dir="zk" class="${S.dir === 'zk' ? 'on' : ''}">中 → 韓</button>
        <button type="button" data-vg="f" class="${(S.vg || 'f') === 'f' ? 'on' : ''}">女聲</button>
        <button type="button" data-vg="m" class="${S.vg === 'm' ? 'on' : ''}">男聲</button>
      </div>
      ${body}`;

    const cgs = document.getElementById('cg');
    if (cgs) cgs.onchange = e => { cg = +e.target.value; buildDeck('grp'); cards(); };
    const ncs = document.getElementById('nc');
    if (ncs) ncs.onchange = e => { S.nc = +e.target.value; save(); buildDeck('due'); cards(); };
    const cAuto = document.getElementById('cAuto');
    if (cAuto) cAuto.onchange = e => { S.autoPlay = e.target.checked; save(); };

    const sw = document.getElementById('sw');
    if (!sw) return;

    if (S.autoPlay && S.dir === 'kz' && C.i < C.q.length && !C.flip) {
      say(C.q[C.i].w);
    }

    const swNo = document.getElementById('swNo');
    const swYes = document.getElementById('swYes');
    let sx = null, sy = null, dx = 0, lockedAxis = null;

    const resetVisual = () => {
      sw.style.transition = 'transform .22s ease';
      sw.style.transform = '';
      if (swNo) swNo.style.opacity = '0';
      if (swYes) swYes.style.opacity = '0';
    };

    const onDown = e => {
      if (C.busy || e.button > 0 || e.target.closest('.spk,button,a')) return;
      sx = e.clientX; sy = e.clientY; dx = 0; lockedAxis = null;
      sw.style.transition = 'none';
    };
    const onMove = e => {
      if (sx === null || C.busy) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!lockedAxis && Math.hypot(mx, my) > 8) {
        lockedAxis = Math.abs(mx) >= Math.abs(my) ? 'x' : 'y';
      }
      if (lockedAxis !== 'x') return;
      dx = mx;
      sw.style.transform = `translateX(${dx}px) rotate(${dx / 24}deg)`;
      const ratio = Math.min(1, Math.abs(dx) / 90);
      if (swNo) swNo.style.opacity = dx < -15 ? String(ratio) : '0';
      if (swYes) swYes.style.opacity = dx > 15 ? String(ratio) : '0';
    };
    const onEnd = () => {
      if (sx === null) return;
      sx = null; sy = null;
      if (C.busy) { resetVisual(); return; }
      if (lockedAxis === 'x' && Math.abs(dx) > 85 && !C.flip) {
        resetVisual();
        flip();
        toast('先看答案，再滑動評分');
      } else if (lockedAxis === 'x' && Math.abs(dx) > 85) {
        C.busy = true;
        sw.style.transition = 'transform .22s ease';
        sw.style.transform = `translateX(${dx > 0 ? 520 : -520}px) rotate(${dx > 0 ? 18 : -18}deg)`;
        const g = dx > 0 ? 2 : 0;
        setTimeout(() => doGrade(g), 170);
      } else {
        resetVisual();
        if (!lockedAxis && Math.abs(dx) < 6) flip();
      }
    };
    const onCancel = () => { sx = null; sy = null; dx = 0; lockedAxis = null; resetVisual(); };

    sw.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onCancel);
    cleanupSwipe = () => {
      sw.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onCancel);
    };
  }

  function flip() {
    if (!C || C.busy || C.i >= C.q.length) return;
    C.flip = !C.flip;
    const c = document.getElementById('card');
    if (c) c.classList.toggle('flipped', C.flip);
    const gr = document.getElementById('grades');
    if (gr) gr.classList.toggle('locked', !C.flip);
    if (C.flip && S.autoPlay) {
      const x = C.q[C.i];
      if (x && S.dir === 'zk') say(x.w);
    }
  }

  function doGrade(g) {
    if (!C || C.i >= C.q.length) return;
    if (!C.flip) { flip(); toast('先看答案，再評分'); return; }
    const x = C.q[C.i];
    if (!S.srs[x.id]) { newToday(x.lv); S.nd[x.lv] = (S.nd[x.lv] || 0) + 1; }
    grade(x.id, g);
    C.res[g]++;
    if (g === 0) {
      const pos = Math.min(C.q.length, C.i + 4);
      C.q.splice(pos, 0, x);
    }
    C.i++;
    C.flip = false;
    C.busy = false;
    cards();
  }

  /* ---------- 文法 ---------- */
  function grammar() {
    const gs = G[S.lv];
    const done = gs.filter(g => S.gd[g.id]).length;
    app.innerHTML = `
      <h1>TOPIK ${LV_NAME[S.lv]} 文法與句型</h1>
      <p class="mute">共 ${gs.length} 項・已學 ${done} 項。點開看接續規則、雙語例句與收尾音／易錯提醒。</p>
      <div class="tools"><input type="search" id="gq" placeholder="搜尋文法、接續方式、中文或例句" value="${esc(gf.q)}"></div>
      <div class="seg" id="gfs">${[['all', '全部'], ['k', '★核心'], ['no', '未學'], ['yes', '已學']].map(([k, t]) => `<button type="button" data-gf="${k}" class="${gf.f === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="gl" id="gl"></div>
      <div class="acts" style="margin-top:16px">
        <button type="button" class="btn pri" data-startq="gf">練習 ${LV_NAME[S.lv]} 文法填空</button>
        <button type="button" class="btn ai" data-startq="gm">練習文法意思</button>
      </div>`;

    const draw = () => {
      const q = gf.q.trim().toLowerCase();
      const list = gs.filter(g => {
        if (q && !`${g.p} ${g.m} ${g.c} ${g.ex} ${g.zh} ${g.tip}`.toLowerCase().includes(q)) return false;
        if (gf.f === 'k') return g.k;
        if (gf.f === 'yes') return !!S.gd[g.id];
        if (gf.f === 'no') return !S.gd[g.id];
        return true;
      });
      document.getElementById('gl').innerHTML = list.length ? list.map(g => `
        <details class="g" data-gid="${esc(g.id)}">
          <summary>
            <span class="gp">${esc(g.p)}${g.k ? STAR : ''}</span>
            <span class="gm">${esc(g.m)}</span>
            ${S.gd[g.id] ? '<span class="gdone">已學 ✓</span>' : ''}
          </summary>
          <div class="gb">
            <span class="conn">接續：${esc(g.c)}</span>
            <div class="ex">
              <div class="spks">${spk(g.ex, true)}${spkSlow(g.ex, true)}</div>
              <div><p class="ko">${markEx(g.ex)}</p><p class="zh">${esc(g.zh)}</p></div>
            </div>
            ${g.tip ? `<div class="gtip"><b>易錯提醒：</b>${esc(g.tip)}</div>` : ''}
            <div class="seg"><button type="button" data-gd="${esc(g.id)}" class="${S.gd[g.id] ? 'on' : ''}">${S.gd[g.id] ? '已標記為學會 ✓' : '標記為學會'}</button></div>
          </div>
        </details>`).join('') : '<p class="empty">找不到符合條件的文法</p>';
    };

    document.getElementById('gq').oninput = e => { gf.q = e.target.value; draw(); };
    document.getElementById('gfs').onclick = e => {
      const b = e.target.closest('[data-gf]');
      if (!b) return;
      gf.f = b.dataset.gf;
      document.querySelectorAll('#gfs button').forEach(x => x.classList.toggle('on', x === b));
      draw();
    };
    document.getElementById('gl').onclick = e => {
      const b = e.target.closest('[data-gd]');
      if (!b) return;
      const id = b.dataset.gd;
      if (S.gd[id]) delete S.gd[id];
      else S.gd[id] = 1;
      save();
      draw();
      const nd = document.querySelector(`#gl details[data-gid="${CSS.escape(id)}"]`);
      if (nd) nd.open = true;
    };
    draw();
  }

  /* ---------- 四十音常數（可供測驗與補充表共用） ---------- */
  const HG_C1 = [
    ['ㄱ', 'g / k', '가', '기역'], ['ㄴ', 'n', '나', '니은'], ['ㄷ', 'd / t', '다', '디귿'], ['ㄹ', 'r / l', '라', '리을'],
    ['ㅁ', 'm', '마', '미음'], ['ㅂ', 'b / p', '바', '비읍'], ['ㅅ', 's', '사', '시옷'], ['ㅇ', '無聲 / ng', '아', '이응'],
    ['ㅈ', 'j', '자', '지읒'], ['ㅊ', 'ch', '차', '치읓'], ['ㅋ', 'k', '카', '키읔'], ['ㅌ', 't', '타', '티읕'],
    ['ㅍ', 'p', '파', '피읖'], ['ㅎ', 'h', '하', '히읗']
  ];
  const HG_C2 = [
    ['ㄲ', 'kk', '까', '쌍기역'], ['ㄸ', 'tt', '따', '쌍디귿'], ['ㅃ', 'pp', '빠', '쌍비읍'], ['ㅆ', 'ss', '싸', '쌍시옷'], ['ㅉ', 'jj', '짜', '쌍지읒']
  ];
  const HG_V1 = [
    ['ㅏ', 'a', '아', '基本母音'], ['ㅑ', 'ya', '야', '基本母音'], ['ㅓ', 'eo', '어', '基本母音'], ['ㅕ', 'yeo', '여', '基本母音'],
    ['ㅗ', 'o', '오', '基本母音'], ['ㅛ', 'yo', '요', '基本母音'], ['ㅜ', 'u', '우', '基本母音'], ['ㅠ', 'yu', '유', '基本母音'],
    ['ㅡ', 'eu', '으', '基本母音'], ['ㅣ', 'i', '이', '基本母音']
  ];
  const HG_V2 = [
    ['ㅐ', 'ae', '애', '複合母音'], ['ㅒ', 'yae', '얘', '複合母音'], ['ㅔ', 'e', '에', '複合母音'], ['ㅖ', 'ye', '예', '複合母音'],
    ['ㅘ', 'wa', '와', '複合母音'], ['ㅙ', 'wae', '왜', '複合母音'], ['ㅚ', 'oe', '외', '複合母音'], ['ㅝ', 'wo', '워', '複合母音'],
    ['ㅞ', 'we', '웨', '複合母音'], ['ㅟ', 'wi', '위', '複合母音'], ['ㅢ', 'ui', '의', '複合母音']
  ];

  /* ---------- ✍️ 描紅練習（字母＋本級單字：畫布描寫、發音、評分、漏描標示） ---------- */
  const TR_MODES = [['c1', '子音'], ['c2', '緊音'], ['v1', '基本母音'], ['v2', '複合母音'], ['w', '單字']];
  const T = { mode: 'c1', i: 0, lv: null, items: [], strokes: [], hide: false, res: null, said: '', g: null, si: 0, ss: [] };
  // 逐字描：單字拆成一個音節一格，描完自動換下一個字
  const trParts = it => [...it.text.replace(/\s/g, '')];
  const trSylOn = () => T.mode === 'w' && S.trSyl !== false && trParts(T.items[T.i]).length > 1;
  function trTgt() {
    const it = T.items[T.i];
    return trSylOn() ? { text: trParts(it)[T.si] || trParts(it)[0] } : it;
  }
  // 描紅範本字體：手寫體（나눔바른펜精簡版，像韓國人實際的筆跡）或印刷體（Noto Sans KR）
  const TR_FONTS = {
    pen: { css: '"KL Pen", "Noto Sans KR", sans-serif', w: 400, load: '"KL Pen"' },
    print: { css: '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', w: 500, load: '"Noto Sans KR"' }
  };
  const trFont = () => TR_FONTS[S.trFont] || TR_FONTS.pen;
  // 筆寬與容錯以「螢幕上的 CSS 像素」計算，手機上的長單字也不會變得過嚴
  const INK_CSS = 12, INK_TOL_CSS = 14, TPL_TOL_CSS = 20;
  function trPx() {
    const cv = document.getElementById('trc');
    const w = cv ? cv.getBoundingClientRect().width : 0;
    return w ? T.g.W / w : 1.3;
  }

  function trItems(mode) {
    const hg = { c1: HG_C1, c2: HG_C2, v1: HG_V1, v2: HG_V2 }[mode];
    if (hg) {
      const cons = mode === 'c1' || mode === 'c2';
      return hg.map(([ch, rom, syl, desc]) => ({
        key: 'h:' + ch, text: ch, rom, pr: '', say: syl, name: cons ? desc : '',
        sub: cons ? `字母名稱 ${desc}・範例音節 ${syl}` : `${desc}・範例音節 ${syl}`
      }));
    }
    return W[S.lv].filter(x => x.w.replace(/\s/g, '').length <= 4).map(x => {
      const mm = x.pron.match(/^\[(.+?)\]\s*(.*)$/);
      return {
        key: 't:' + x.id, text: x.w, rom: mm ? mm[2] : x.pron, pr: mm ? mm[1] : '', say: x.w, name: '',
        sub: `${x.pos}・${x.m}`, ex: x.ex, zh: x.zh
      };
    });
  }

  function trGeom(it) {
    const n = [...it.text.replace(/\s/g, '')].length;
    return n <= 1 ? { W: 600, H: 600 } : { W: Math.min(1500, 160 + n * 330), H: 520 };
  }

  // 設定字型並回傳範本的字級與基線（以實際字形外框置中，ㅡ、ㅗ 等扁字也會落在格子中央）
  function trLayout(ctx, it, g) {
    const F = trFont();
    ctx.font = `${F.w} 100px ${F.css}`;
    const w100 = ctx.measureText(it.text).width || 100;
    const fs = Math.min(g.H * 0.74, (g.W * 0.86) / w100 * 100);
    ctx.font = `${F.w} ${fs}px ${F.css}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(it.text);
    const asc = m.actualBoundingBoxAscent || fs * 0.8;
    const des = m.actualBoundingBoxDescent || fs * 0.1;
    return { fs, x: g.W / 2, y: g.H / 2 + (asc - des) / 2 };
  }

  function trInk(ctx, strokes, width, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      if (!s.length) continue;
      if (s.length === 1) {
        ctx.beginPath();
        ctx.arc(s[0][0], s[0][1], width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s[0][0], s[0][1]);
      for (let k = 1; k < s.length; k++) ctx.lineTo(s[k][0], s[k][1]);
      ctx.stroke();
    }
  }

  function trPaint() {
    const cv = document.getElementById('trc');
    if (!cv || !T.g) return;
    const it = trTgt(), g = T.g, ctx = cv.getContext('2d');
    ctx.setTransform(cv.width / g.W, 0, 0, cv.height / g.H, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    ctx.save();
    ctx.strokeStyle = 'rgba(128,128,128,.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(0, g.H / 2); ctx.lineTo(g.W, g.H / 2);
    if (g.W === g.H) { ctx.moveTo(g.W / 2, 0); ctx.lineTo(g.W / 2, g.H); }
    ctx.stroke();
    ctx.restore();
    if (!T.hide) {
      const L = trLayout(ctx, it, g);
      ctx.fillStyle = 'rgba(128,128,128,.24)';
      ctx.fillText(it.text, L.x, L.y);
    }
    if (T.res && T.res.miss) ctx.drawImage(T.res.miss, 0, 0, g.W, g.H);
    trInk(ctx, T.strokes, INK_CSS * trPx(), getComputedStyle(cv).color || '#1a9268');
  }

  function trScore() {
    const it = trTgt(), g = T.g;
    const px = trPx();
    const k = 0.5, w = Math.round(g.W * k), h = Math.round(g.H * k);
    const layer = draw => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.setTransform(k, 0, 0, k, 0, 0);
      draw(x);
      return x.getImageData(0, 0, w, h).data;
    };
    const tpl = layer(x => { const L = trLayout(x, it, g); x.fillStyle = '#000'; x.fillText(it.text, L.x, L.y); });
    const tplWide = layer(x => {
      const L = trLayout(x, it, g);
      x.fillStyle = '#000'; x.strokeStyle = '#000'; x.lineWidth = TPL_TOL_CSS * px; x.lineJoin = 'round';
      x.fillText(it.text, L.x, L.y); x.strokeText(it.text, L.x, L.y);
    });
    const ink = layer(x => trInk(x, T.strokes, INK_CSS * px, '#000'));
    const inkWide = layer(x => trInk(x, T.strokes, (INK_CSS + INK_TOL_CSS) * px, '#000'));
    const miss = document.createElement('canvas');
    miss.width = w; miss.height = h;
    const mctx = miss.getContext('2d');
    const md = mctx.createImageData(w, h);
    let tp = 0, cov = 0, ip = 0, iin = 0;
    for (let p = 3; p < tpl.length; p += 4) {
      if (tpl[p] > 128) {
        tp++;
        if (inkWide[p] > 40) cov++;
        else { md.data[p - 3] = 230; md.data[p - 2] = 60; md.data[p - 1] = 40; md.data[p] = 150; }
      }
      if (ink[p] > 128) { ip++; if (tplWide[p] > 40) iin++; }
    }
    mctx.putImageData(md, 0, 0);
    if (!ip || !tp) return null;
    const c = cov / tp, a = iin / ip;
    const score = Math.round(100 * Math.pow(Math.min(1, c / 0.95), 1.5) * Math.pow(Math.min(1, a / 0.9), 1.2));
    return { score, cov: c, acc: a, miss };
  }

  function trMsg() {
    const el = document.getElementById('trMsg');
    if (!el) return;
    const r = T.res;
    if (!r) { el.innerHTML = T.strokes.length ? '<span class="mute">描完按「檢查」看分數</span>' : (T.hide ? '<span class="mute">默寫模式：憑記憶寫出這個字，再按「檢查」</span>' : '<span class="mute">用手指或滑鼠沿著淡色範本描寫</span>'); return; }
    const [col, txt] = r.score >= 90 ? ['var(--ok)', '완벽해요！描得非常漂亮']
      : r.score >= 75 ? ['var(--ok)', '잘했어요！注意紅色漏描的地方']
      : r.score >= 50 ? ['var(--warn)', '加油！照著範本慢慢描，紅色是漏掉的筆畫']
      : ['var(--shu)', '再試一次，先清除再沿著範本描'];
    const extra = r.word != null ? `<br><b>整個單字平均 ${r.word} 分</b>` : r.nextSyl ? '<br><small>👉 換下一個字…</small>' : '';
    el.innerHTML = `<b style="font-size:24px;color:${col}">${r.score}</b> 分・${txt}<br><small class="mute">覆蓋 ${Math.round(r.cov * 100)}%・準確 ${Math.round(r.acc * 100)}%</small>${extra}`;
  }

  function trSetItem(i) {
    T.i = (i + T.items.length) % T.items.length;
    T.si = 0;
    T.ss = [];
    T.strokes = [];
    T.res = null;
    trace();
  }

  function trace() {
    if (T.lv !== S.lv || !T.items.length) {
      T.items = trItems(T.mode);
      T.lv = S.lv;
      T.si = 0;
      T.ss = [];
      if (T.i >= T.items.length) T.i = 0;
    }
    if (!T.items.length) {
      app.innerHTML = '<h1>✍️ 描紅練習</h1><p class="empty">這個級別沒有適合描紅的短單字</p>';
      return;
    }
    const it = T.items[T.i];
    const syl = trSylOn(), parts = trParts(it), tgt = trTgt();
    if (T.si >= parts.length) T.si = 0;
    T.g = trGeom(tgt);
    const best = S.tr[it.key];
    const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1)) * Math.min(1, 900 / T.g.W);
    app.innerHTML = `
      <h1>✍️ 描紅練習</h1>
      <p class="mute">跟著淡色範本用手指或滑鼠描寫，按「檢查」看分數，紅色是漏描的地方。熟練後按「默寫」隱藏範本挑戰自己。</p>
      <div class="seg" id="trm">${TR_MODES.map(([k, t]) => `<button type="button" data-trm="${k}" class="${T.mode === k ? 'on' : ''}">${k === 'w' ? `${LV_NAME[S.lv]} ${t}` : t}</button>`).join('')}</div>
      <div class="tr-opts">
        <div class="seg tr-fonts" id="trFont" role="group" aria-label="範本字體">
          <button type="button" data-trf="pen" class="${S.trFont !== 'print' ? 'on' : ''}">✍️ 手寫體</button>
          <button type="button" data-trf="print" class="${S.trFont === 'print' ? 'on' : ''}">🔤 印刷體</button>
        </div>
      ${T.mode === 'w' ? `<label class="chk tr-sylopt"><input type="checkbox" id="trSyl" ${S.trSyl !== false ? 'checked' : ''}>逐字描（一格一個字，手機上比較好寫）</label>` : ''}
      </div>
      <div class="tr-head">
        <div>
          <div class="tr-big${S.trFont !== 'print' ? ' pen' : ''}">${syl ? parts.map((ch, k) => `<button type="button" class="tr-syl${k === T.si ? ' on' : ''}${T.ss[k] != null ? ' ok' : ''}" data-trs="${k}" title="描第 ${k + 1} 個字">${esc(ch)}</button>`).join('') : esc(it.text)}</div>
          <div>${it.pr ? `<span class="pron">[${esc(it.pr)}]</span> ` : ''}<span class="pron">${esc(it.rom)}</span></div>
          <div class="mute" style="margin:0">${esc(it.sub)}</div>
        </div>
        <div class="spks">${spk(it.say)}${spkSlow(it.say)}${it.name ? `<button type="button" class="btn sm" data-say="${esc(it.name)}" title="唸出字母名稱">名稱</button>` : ''}</div>
      </div>
      <div class="tr-pad${T.g.W > T.g.H ? ' wide' : ''}">
        <canvas id="trc" width="${Math.round(T.g.W * scale)}" height="${Math.round(T.g.H * scale)}" aria-label="描紅畫布：${esc(tgt.text)}"></canvas>
        <span class="tr-cnt">${T.i + 1} / ${T.items.length}${syl ? `・第 ${T.si + 1}／${parts.length} 字` : ''}${T.hide ? '・默寫中' : ''}</span>
        ${best != null ? `<span class="tr-best">最佳 ${best} 分</span>` : ''}
      </div>
      <div class="tr-msg" id="trMsg"></div>
      <div class="tr-bar" id="trb">
        <button type="button" class="btn sm" data-tr="prev">‹ 上一個</button>
        <button type="button" class="btn sm" data-tr="undo">復原一筆</button>
        <button type="button" class="btn sm" data-tr="clear">清除</button>
        <button type="button" class="btn sm" data-tr="hide">${T.hide ? '顯示範本' : '默寫'}</button>
        <button type="button" class="btn sm pri" data-tr="check">檢查</button>
        <button type="button" class="btn sm" data-tr="next">下一個 ›</button>
      </div>
      <div class="tr-chips" id="trChips">${T.items.map((x, i) => `<button type="button" data-tri="${i}" class="${i === T.i ? 'on' : ''} ${(S.tr[x.key] || 0) >= 75 ? 'done' : ''}" title="${esc(x.text)}">${esc(x.text)}</button>`).join('')}</div>
      ${it.ex ? `<div class="cardex" style="margin-top:12px"><div class="spks">${spk(it.ex, true)}${spkSlow(it.ex, true)}</div><div><div class="ko">${markEx(it.ex)}</div><div class="zh">${esc(it.zh)}</div></div></div>` : ''}
      <section class="note">
        <b>韓文書寫小口訣</b>
        <ul>
          <li>筆順原則：<b>由上而下、由左而右</b>。</li>
          <li>手寫時 <b>ㅈ</b> 常寫成「ㄱ＋一撇」、<b>ㅊ</b>／<b>ㅎ</b> 的頂點常寫成短橫，和印刷體不同，兩種都正確。</li>
          <li><b>ㅇ</b> 從頂端起筆，逆時針一筆畫圓。</li>
          <li>組成音節時，子音在左或上、母音在右或下，收尾音（받침）寫在最下方。</li>
        </ul>
      </section>`;

    const cv = document.getElementById('trc');
    let stroke = null;
    const pt = e => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * T.g.W / r.width, (e.clientY - r.top) * T.g.H / r.height];
    };
    cv.onpointerdown = e => {
      if (e.button > 0) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      stroke = [pt(e)];
      T.strokes.push(stroke);
      T.res = null;
      trPaint();
      trMsg();
    };
    cv.onpointermove = e => {
      if (!stroke) return;
      const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
      for (const ev of (evs.length ? evs : [e])) stroke.push(pt(ev));
      trPaint();
    };
    cv.onpointerup = cv.onpointercancel = () => { stroke = null; };

    document.getElementById('trm').onclick = e => {
      const b = e.target.closest('[data-trm]');
      if (!b || b.dataset.trm === T.mode) return;
      T.mode = b.dataset.trm;
      T.items = trItems(T.mode);
      T.i = 0;
      T.si = 0;
      T.ss = [];
      T.strokes = [];
      T.res = null;
      trace();
    };
    document.getElementById('trFont').onclick = e => {
      const b = e.target.closest('[data-trf]');
      if (!b || b.dataset.trf === (S.trFont || 'pen')) return;
      S.trFont = b.dataset.trf;
      save();
      T.strokes = [];
      T.res = null;
      trace();
    };
    const sylBox = document.getElementById('trSyl');
    if (sylBox) sylBox.onchange = e => { S.trSyl = e.target.checked; save(); T.si = 0; T.ss = []; T.strokes = []; T.res = null; trace(); };
    app.querySelectorAll('[data-trs]').forEach(b => {
      b.onclick = () => { T.si = +b.dataset.trs; T.strokes = []; T.res = null; trace(); };
    });
    document.getElementById('trChips').onclick = e => {
      const b = e.target.closest('[data-tri]');
      if (b) trSetItem(+b.dataset.tri);
    };
    document.getElementById('trb').onclick = e => {
      const b = e.target.closest('[data-tr]');
      if (!b) return;
      const a = b.dataset.tr;
      if (a === 'prev') return trSetItem(T.i - 1);
      if (a === 'next') return trSetItem(T.i + 1);
      if (a === 'undo') { T.strokes.pop(); T.res = null; trPaint(); trMsg(); return; }
      if (a === 'clear') { T.strokes = []; T.res = null; trPaint(); trMsg(); return; }
      if (a === 'hide') { T.hide = !T.hide; T.res = null; trace(); return; }
      if (a === 'check') {
        const r = trScore();
        if (!r) { toast('先在格子裡描寫看看'); return; }
        T.res = r;
        bump();
        if (syl) {
          T.ss[T.si] = r.score;
          document.querySelector(`[data-trs="${T.si}"]`)?.classList.add('ok');
          if (T.si < parts.length - 1) {
            r.nextSyl = true;
            save(); trPaint(); trMsg();
            say(parts[T.si]);
            const at = T.i, si = T.si;
            setTimeout(() => {
              if (cur !== 'trace' || T.i !== at || T.si !== si || T.res !== r) return;
              T.si++; T.strokes = []; T.res = null; trace();
            }, 1100);
            return;
          }
          r.word = Math.round(parts.reduce((a, _, k) => a + (T.ss[k] || 0), 0) / parts.length);
        }
        const total = r.word != null ? r.word : r.score;
        if (total > (S.tr[it.key] || 0)) S.tr[it.key] = total;
        save();
        trPaint();
        trMsg();
        const bs = document.querySelector('.tr-best');
        if (bs) bs.textContent = `最佳 ${S.tr[it.key]} 分`;
        else document.querySelector('.tr-pad')?.insertAdjacentHTML('beforeend', `<span class="tr-best">最佳 ${S.tr[it.key]} 分</span>`);
        if (total >= 75) document.querySelector(`#trChips [data-tri="${T.i}"]`)?.classList.add('done');
        if (syl || total >= 90) say(it.say);
      }
    };

    const chips = document.getElementById('trChips');
    const chip = chips.querySelector('.on');
    if (chip) chips.scrollLeft = chip.offsetLeft - chips.clientWidth / 2 + chip.offsetWidth / 2;
    trPaint();
    trMsg();
    if (document.fonts && document.fonts.load) {
      document.fonts.load(`${trFont().w} 100px ${trFont().load}`, tgt.text).then(() => trPaint()).catch(() => {});
    }
    if (S.autoPlay && T.said !== it.key) { T.said = it.key; say(it.say); }
  }

  /* ---------- 測驗引擎（12 種題型：聽力、聽寫、同詞性干擾、四十音、記憶原題型錯題本） ---------- */
  const BR = /【(.+?)】/;
  const QT = [
    ['listen', '🎧 聽力辨字', '只聽發音選出正確韓文與中文（支援 0.7x 慢速）'],
    ['wx', '📝 例句填空', '同詞性干擾選項，考驗語境與活用形'],
    ['dict', '⌨️ 韓文聽寫', '聽發音＋看中文輸入韓文，逐字標示拼法差異'],
    ['col', '🔗 搭配表達測驗', '選出最道地的韓文搭配單字'],
    ['key', '★ 核心單字', '本級 TOPIK 高頻核心字混合韓翻中／中翻韓'],
    ['ko2zh', '看韓選中', '同詞性干擾，訓練閱讀即時反應'],
    ['zh2ko', '看中選韓', '同詞性干擾，強化中翻韓檢索'],
    ['gk', '★ 核心文法', '本級 TOPIK 高頻文法填空'],
    ['gf', '文法填空', '真實例句挖空選出正確語尾／助詞'],
    ['gm', '文法意思', '選出文法的核心中文含義'],
    ['hangul', '🔤 四十音辨識', '子音、緊音與母音發音辨識（不分級）'],
    ['wr', '📌 錯題本複習', '精準重考原本答錯的題型，答對才移除']
  ];

  function samePosChoices(ans, items, mapFn, targetPos) {
    const s = new Set([ans]);
    const same = targetPos ? shuffle(items.filter(y => y.pos === targetPos)) : [];
    const rest = shuffle(items.slice());
    for (const pool of [same, rest]) {
      for (const y of pool) {
        if (s.size >= 4) break;
        const v = mapFn(y);
        if (v && v !== ans) s.add(v);
      }
      if (s.size >= 4) break;
    }
    return shuffle([...s]);
  }

  // 從搭配表達中挖出含詞幹的詞塊；標點留在題目中，不放進選項
  const PUNCT = /[,.!?，。、！？]+$/;
  function colBlank(x) {
    const full = (x.col || '').split(' / ')[0].trim();
    if (!full) return null;
    const stem = x.w.endsWith('다') && x.w.length >= 2 ? x.w.slice(0, -1) : x.w;
    const tokens = full.split(/\s+/);
    if (tokens.length < 2) return null; // 搭配只有一個詞塊時挖空沒有語境，改出例句填空
    const ti = tokens.findIndex(tok => tok.includes(stem));
    if (ti < 0) return null;
    const raw = tokens[ti];
    const tail = (raw.match(PUNCT) || [''])[0];
    const tok = raw.slice(0, raw.length - tail.length);
    if (!tok) return null;
    tokens[ti] = '＿＿＿' + tail;
    return { full, tok, blanked: tokens.join(' ') };
  }

  function buildWordQ(x, t) {
    const pool = W[x.lv];
    const expHtml = `<b>${esc(x.w)}</b> <span class="pron">${esc(x.pron)}</span> <span class="pos">${esc(x.pos)}</span>：${esc(x.m)}` +
      (x.col ? `<br><small style="color:var(--mute)">搭配：${esc(x.col)}</small>` : '') +
      (x.ex ? `<br>${markEx(x.ex)}<br><span style="color:var(--mute)">${esc(x.zh)}</span>` : '');
    const base = { key: 'w:' + x.id, qt: t, exp: expHtml, say: x.w, sayEx: x.ex || x.w };

    if (t === 'listen') {
      const opts = samePosChoices(`${x.w} — ${x.m}`, pool, y => `${y.w} — ${y.m}`, x.pos);
      return { ...base, mode: 'listen', p: x.w, sub: '點擊播放聽韓文發音，選出正確單字與中文', ans: `${x.w} — ${x.m}`, opts, kr: 0 };
    }
    if (t === 'dict') {
      return { ...base, mode: 'dict', p: x.m, pos: x.pos, pron: x.pron, sub: `${x.pos}  ${x.m}`, ans: x.w, hintUsed: false };
    }
    if (t === 'wx') {
      const m = x.ex.match(BR);
      if (!m) return buildWordQ(x, 'ko2zh');
      const opts = samePosChoices(m[1], pool.filter(y => y.ex && BR.test(y.ex)), y => (y.ex.match(BR) || [])[1], x.pos);
      return { ...base, p: x.ex.replace(BR, '＿＿＿'), cls: 'sent', sub: x.zh, ans: m[1], opts, kr: 1, say: x.ex };
    }
    if (t === 'col') {
      const c = colBlank(x);
      if (!c) return buildWordQ(x, 'wx');
      // 干擾選項也取自其他單字搭配中的「同形態詞塊」，避免辭典形 vs 活用形一眼看穿
      const opts = samePosChoices(c.tok, pool, y => { const d = colBlank(y); return d && d.tok; }, x.pos);
      return { ...base, p: c.blanked, cls: 'sent', sub: `選出正確搭配字（提示：${x.m}）`, ans: c.tok, opts, kr: 1, say: c.full };
    }
    if (t === 'zh2ko') {
      return { ...base, p: x.m, cls: 'zh', sub: `詞性：${x.pos}・選出對應韓文`, ans: x.w, opts: samePosChoices(x.w, pool, y => y.w, x.pos), kr: 1 };
    }
    return { ...base, p: x.w, sub: `${x.pos}・選出中文意思`, ans: x.m, opts: samePosChoices(x.m, pool, y => y.m, x.pos), kr: 0 };
  }

  function buildGramQ(g, t) {
    const expHtml = `<b>${esc(g.p)}</b>：${esc(g.m)}<br>${markEx(g.ex)}<br><span style="color:var(--mute)">${esc(g.zh)}</span>` +
      (g.tip ? `<br><small style="color:var(--warn)">提醒：${esc(g.tip)}</small>` : '');
    const base = { key: 'g:' + g.id, qt: t, exp: expHtml, say: g.ex, sayEx: g.ex };
    if (t === 'gm') {
      const opts = samePosChoices(g.m, G[g.lv], y => y.m, null);
      return { ...base, p: g.p, sub: `接續：${g.c}`, ans: g.m, opts, kr: 0 };
    }
    const m = g.ex.match(BR) || ['', ''];
    const opts = samePosChoices(m[1], G[g.lv], y => (y.ex.match(BR) || [])[1], null);
    return { ...base, p: g.ex.replace(BR, '＿＿＿'), cls: 'sent', sub: g.zh, ans: m[1], opts, kr: 1 };
  }

  async function mkQ(t) {
    const l = S.lv;
    if (t === 'wr') {
      await ensureAllLoaded();
      return shuffle(Object.entries(S.wrong)).map(([k, origType]) => {
        if (k.startsWith('w:')) {
          const x = WID[k.slice(2)];
          if (!x) return null;
          const qt = typeof origType === 'string' ? origType : 'ko2zh';
          return buildWordQ(x, qt);
        }
        const g = GID[k.slice(2)];
        if (!g) return null;
        return buildGramQ(g, origType === 'gm' ? 'gm' : 'gf');
      }).filter(Boolean).slice(0, 10);
    }
    if (t === 'hangul') {
      const pool = [...HG_C1, ...HG_C2, ...HG_V1, ...HG_V2];
      return shuffle(pool.slice()).slice(0, 10).map(([ch, rom, syl, desc]) => ({
        key: null, qt: 'hangul', p: ch, sub: `${desc}・選出正確羅馬拼音`,
        ans: rom, opts: samePosChoices(rom, pool, y => y[1], null), kr: 0,
        exp: `<b>${esc(ch)}</b> ＝ ${esc(rom)}（範例音節：${esc(syl)}）`, say: syl, sayEx: syl
      }));
    }
    if (t === 'key') return shuffle(W[l].filter(x => x.k)).slice(0, 10).map(x => buildWordQ(x, Math.random() < 0.5 ? 'ko2zh' : 'zh2ko'));
    if (['listen', 'dict', 'wx', 'col', 'ko2zh', 'zh2ko'].includes(t)) {
      const pool = t === 'col' ? W[l].filter(x => x.col) : W[l];
      return shuffle(pool.slice()).slice(0, 10).map(x => buildWordQ(x, t));
    }
    if (t === 'gk') return shuffle(G[l].filter(g => g.k)).slice(0, 10).map(g => buildGramQ(g, 'gf'));
    if (t === 'gf' || t === 'gm') return shuffle(G[l].slice()).slice(0, 10).map(g => buildGramQ(g, t));
    return [];
  }

  async function startQuiz(t) {
    const items = await mkQ(t);
    if (!items.length) {
      toast(t === 'wr' ? '錯題本是空的，太棒了！' : '這個題型目前沒有足夠題目');
      return;
    }
    Q = { t, items, i: 0, ok: 0, picked: null, wrong: [] };
    if (location.hash !== '#quiz') location.hash = 'quiz';
    else quiz();
  }

  const norm = s => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const sameAns = (a, b) => norm(a) === norm(b);

  function diffSpelling(typed, ans) {
    const a = [...norm(typed)];
    const b = [...norm(ans)];
    let html = '';
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const ca = a[i] || '';
      const cb = b[i] || '';
      if (ca === cb) html += `<span class="okc">${esc(cb)}</span>`;
      else if (!ca) html += `<span class="missc">${esc(cb)}</span>`;
      else html += `<span class="badc">${esc(ca)}</span>`;
    }
    return html + ` <span style="font-size:14px;color:var(--mute)">→ 正解：<b>${esc(ans)}</b></span>`;
  }

  function quiz() {
    if (!Q) {
      const wn = Object.keys(S.wrong).length;
      app.innerHTML = `
        <h1>TOPIK ${LV_NAME[S.lv]} 練習測驗</h1>
        <p class="mute">每回 10 題，選擇題優先採用同詞性干擾項；答錯會記住原題型存進錯題本。</p>
        <a class="qt tr-entry" href="#trace"><b>✍️ 描紅練習</b><span>照著範本描寫四十音與 ${LV_NAME[S.lv]} 單字，邊寫邊聽發音，自動評分並標出漏描處</span></a>
        <div class="qtypes">${QT.map(([k, t, d]) => `
          <button type="button" class="qt" data-startq="${k}">
            <b>${t}${k === 'wr' ? `（${wn}）` : ''}</b>
            <span>${d}${k === 'wr' ? '（跨全部級別）' : ''}</span>
          </button>`).join('')}
        </div>`;
      return;
    }

    if (Q.i >= Q.items.length) {
      const n = Q.items.length, pct = Math.round(Q.ok / n * 100);
      app.innerHTML = `
        <h1>練習結果</h1>
        <div class="score">${Q.ok}/${n}</div>
        <p style="text-align:center">${pct >= 90 ? '太厲害了！可以準備挑戰下一級！' : pct >= 60 ? '不錯！把答錯的題目點喇叭跟讀幾次。' : '沒關係，先多翻幾輪單字卡再回來挑戰。'}</p>
        ${Q.wrong.length ? `<h2>答錯的題目（已加入錯題本）</h2><ul class="wrongs">${Q.wrong.map(w => `<li>${w.exp}</li>`).join('')}</ul>` : ''}
        <div class="acts" style="margin-top:16px">
          <button type="button" class="btn pri" data-startq="${Q.t}">再來一回</button>
          <button type="button" class="btn" data-qmenu="1">換題型</button>
        </div>`;
      return;
    }

    const it = Q.items[Q.i];
    const done = Q.picked !== null;
    const isCorrect = done && sameAns(Q.picked, it.ans);

    let promptHtml = '';
    if (it.mode === 'listen') {
      promptHtml = `
        <div class="listen-hero">${spk(it.say)}${spkSlow(it.say)}</div>
        <div class="qs">${done ? `<b style="font-size:22px;color:var(--ink)">${esc(it.p)}</b>` : esc(it.sub)}</div>`;
    } else if (it.mode === 'dict') {
      const chars = [...it.ans];
      const hintMask = it.hintUsed ? `${chars[0]}${' □'.repeat(Math.max(0, chars.length - 1))}（共 ${chars.length} 字）` : '';
      promptHtml = `
        <div class="listen-hero">${spk(it.say)}${spkSlow(it.say)}</div>
        <div class="qp zh">${esc(it.p)}</div>
        <div class="qs"><span class="pos">${esc(it.pos)}</span> ${it.hintUsed ? `<span class="pron">${esc(it.pron)}</span> ・ 提示：<b>${esc(hintMask)}</b>` : '聽發音並輸入正確韓文單字'}</div>`;
    } else {
      promptHtml = `<div class="qp ${it.cls || ''}">${esc(it.p)}</div><div class="qs">${esc(it.sub)}</div>`;
    }

    let answerHtml = '';
    if (it.mode === 'dict') {
      if (!done) {
        answerHtml = `
          <form class="dict-box" id="dictForm" autocomplete="off">
            <input type="text" id="dictIn" class="dict-in" placeholder="輸入韓文拼字（例：감사하다）…" autocomplete="off" spellcheck="false" autofocus>
            <div class="acts">
              <button type="submit" class="btn pri">確認送出</button>
              <button type="button" class="btn" id="dictHint" ${it.hintUsed ? 'disabled' : ''}>顯示發音與首字提示</button>
            </div>
          </form>`;
      } else {
        answerHtml = isCorrect
          ? `<div class="dict-diff"><span class="okc">✓ ${esc(it.ans)}</span></div>`
          : `<div class="dict-diff">${diffSpelling(Q.picked, it.ans)}</div>`;
      }
    } else {
      answerHtml = `<div class="opts">${it.opts.map((o, i) => {
        let cls = '';
        if (done) {
          if (o === it.ans) cls = 'right';
          else if (o === Q.picked) cls = 'wrong';
        }
        return `<button type="button" class="opt ${it.kr ? 'krf' : ''} ${cls}" data-opt="${i}" ${done ? 'disabled' : ''}>
          <span class="okb">${i + 1}</span><span>${esc(o)}</span>
        </button>`;
      }).join('')}</div>`;
    }

    app.innerHTML = `
      <div class="prog"><i style="width:${Math.round(Q.i / Q.items.length * 100)}%"></i></div>
      <div class="head-row" style="margin-bottom:4px">
        <span class="mute" style="margin:0">第 ${Q.i + 1} / ${Q.items.length} 題・答對 ${Q.ok}</span>
        <button type="button" class="btn sm" data-qmenu="1">結束測驗</button>
      </div>
      <div class="qcard">${promptHtml}</div>
      ${answerHtml}
      ${done ? `
        <div class="exp">
          <div class="spks">${spk(it.sayEx, true)}${spkSlow(it.sayEx, true)}</div>
          <div>${isCorrect ? '<b style="color:var(--ok)">答對了！</b>' : '<b style="color:var(--shu)">再記一下：</b>'}<br>${it.exp}</div>
        </div>
        <button type="button" class="btn pri" style="width:100%;margin-top:12px" data-next="1">${Q.i + 1 < Q.items.length ? '下一題（Enter）' : '查看結果（Enter）'}</button>` : ''}`;

    if (!done && (it.mode === 'listen' || it.mode === 'dict')) {
      say(it.say);
    }
    if (!done && it.mode === 'dict') {
      const form = document.getElementById('dictForm');
      const inp = document.getElementById('dictIn');
      if (inp) inp.focus();
      if (form) {
        form.onsubmit = e => {
          e.preventDefault();
          const val = (inp.value || '').trim();
          if (!val) { toast('請輸入韓文拼字，或按「顯示提示」'); inp.focus(); return; }
          submitAnswer(val);
        };
      }
      const hb = document.getElementById('dictHint');
      if (hb) hb.onclick = () => { it.hintUsed = true; quiz(); };
    }
    if (done) {
      const nb = document.querySelector('[data-next]');
      if (nb) nb.focus();
    }
  }

  function submitAnswer(val) {
    if (!Q || Q.picked !== null) return;
    const it = Q.items[Q.i];
    Q.picked = val;
    const ok = sameAns(val, it.ans);
    if (ok) {
      Q.ok++;
      if (Q.t === 'wr' && it.key) delete S.wrong[it.key];
    } else {
      if (it.key) S.wrong[it.key] = it.qt || 'ko2zh';
      Q.wrong.push(it);
    }
    bump();
    save();
    quiz();
  }

  /* ---------- 補充資料（韓語工具箱 9 大分頁） ---------- */
  const XS = [
    ['voice', '語音設定'],
    ['hangul', '四十音表'],
    ['batchim', '收尾音'],
    ['sound', '發音變化'],
    ['speech', '敬語語尾'],
    ['irreg', '不規則活用'],
    ['num', '數字與量詞'],
    ['topik', 'TOPIK 資訊'],
    ['data', '進度與離線']
  ];

  const BATCHIM = [
    ['[ㄱ]', 'ㄱ, ㅋ, ㄲ', '박 / 부엌 / 밖', '不爆破收尾音 -k（舌根擋住氣流）'],
    ['[ㄴ]', 'ㄴ', '산 / 눈', '舌尖抵上齒齦鼻音 -n'],
    ['[ㄷ]', 'ㄷ, ㅅ, ㅆ, ㅈ, ㅊ, ㅌ, ㅎ', '곧 / 옷 / 꽃 / 밭', '最多字母歸在此類！不爆破 -t'],
    ['[ㄹ]', 'ㄹ', '달 / 물', '舌尖輕彈上顎 -l'],
    ['[ㅁ]', 'ㅁ', '밤 / 마음', '閉唇鼻音 -m'],
    ['[ㅂ]', 'ㅂ, ㅍ', '밥 / 앞 / 잎', '閉唇不爆破 -p'],
    ['[ㅇ]', 'ㅇ', '방 / 공항', '後鼻音 -ng（如同英文 sing）']
  ];

  const SOUNDS = [
    ['連音化 (연음)', '收尾音遇到母音 ㅇ 時，直接移到下一字當首音', '한국어 [한구거]、먹어요 [머거요]', '한국어, 먹어요'],
    ['鼻音化 (비음화)', 'ㄱ/ㄷ/ㅂ 收尾音遇 ㄴ/ㅁ 時，變鼻音 ㅇ/ㄴ/ㅁ', '한국말 [한궁말]、입니다 [임니다]、작년 [장년]', '한국말, 입니다, 작년'],
    ['硬音化 (경음화)', 'ㄱ/ㄷ/ㅂ 收尾音遇 ㄱ/ㄷ/ㅂ/ㅅ/ㅈ 時，後字變緊音', '학교 [학꾜]、식당 [식땅]、국밥 [국빱]', '학교, 식당, 국밥'],
    ['激音化 (격음화)', 'ㅎ 與 ㄱ/ㄷ/ㅂ/ㅈ 相遇合併成 ㅋ/ㅌ/ㅍ/ㅊ', '좋다 [조타]、축하 [추카]、입학 [이팍]', '좋다, 축하, 입학'],
    ['流音化 (유음화)', 'ㄴ 與 ㄹ 相鄰時，兩者都唸成 ㄹ', '신라 [실라]、연락 [열락]、설날 [설랄]', '연락, 설날'],
    ['ㅎ 脫落 (ㅎ 탈락)', 'ㅎ 收尾音遇到母音時完全不發音', '좋아요 [조아요]、많아요 [마나요]', '좋아요, 많아요']
  ];

  const SPEECH = [
    ['格式體（最正式）', '-ㅂ니다 / -습니다', '新聞播報、演講、簡報、軍隊', '갑니다 / 먹습니다'],
    ['非格式敬語（最常用）', '-아/어요', '日常對話、職場同事、對長輩朋友', '가요 / 먹어요'],
    ['尊稱敬語（抬高主語）', '-(으)세요 / -(으)십니다', '對老師、客戶、長輩表達尊敬', '가세요 / 드세요'],
    ['半語（平語 반말）', '-아/어', '同齡好友、比自己小的人、家人', '가 / 먹어']
  ];

  const IRREG = [
    ['ㅂ 不規則', 'ㅂ 遇母音變 우（돕다/곱다 變 오）', '춥다 → 추워요、어렵다 → 어려워요', '추워요, 어려워요'],
    ['ㄷ 不規則', 'ㄷ 遇母音變 ㄹ（例外：닫다/받다/믿다）', '듣다 → 들어요、걷다 → 걸어요', '들어요, 걸어요'],
    ['ㅅ 不規則', 'ㅅ 遇母音脫落（例外：웃다/씻다/벗다）', '짓다 → 지어요、낫다 → 나아요', '지어요, 나아요'],
    ['ㅎ 不規則', '形容詞 ㅎ 遇母音脫落並縮音（例外：좋다）', '어떻다 → 어때요、빨갛다 → 빨개요', '어때요, 빨개요'],
    ['르 不規則', '르 遇 -아/어 變 ㄹ라 / ㄹ러', '모르다 → 몰라요、빠르다 → 빨라요', '몰라요, 빨라요'],
    ['ㅡ 不規則', 'ㅡ 遇 -아/어 脫落，看前一音節決定 아/어', '쓰다 → 써요、바쁘다 → 바빠요、예쁘다 → 예뻐요', '바빠요, 예뻐요'],
    ['ㄹ 脫落', 'ㄹ 遇 ㄴ/ㅂ/ㅅ 結尾時脫落', '살다 → 삽니다 / 사세요、알다 → 아세요', '삽니다, 아세요']
  ];

  const NUMS = [
    ['1', '하나 (한)', '일', '固有數詞用於「幾點、年齡、量詞計數」'],
    ['2', '둘 (두)', '이', '1–4 與 20 接量詞時會變形：한/두/세/네/스무'],
    ['3', '셋 (세)', '삼', '例：한 시（1點）、두 명（2人）、세 개（3個）'],
    ['4', '넷 (네)', '사', '漢字數詞用於「幾分、年月日、金額、樓層、電話」'],
    ['5', '다섯', '오', '例：3點25分 ＝ 세 시 이십오 분'],
    ['6', '여섯', '육', '常用量詞：개（個）、명/분（人/位）'],
    ['7', '일곱', '칠', '常用量詞：마리（動物）、잔（杯）、병（瓶）'],
    ['8', '여덟', '팔', '常用量詞：권（書）、장（紙張）、대（機器/車）'],
    ['9', '아홉', '구', '常用量詞：번（次）、살（歲，接固有數詞）'],
    ['10', '열', '십', '例：열 살（10歲）、스무 살（20歲）、만 원（1萬韓元）']
  ];

  const tbl = (h, rows, jcols = [], mcols = []) => `
    <div class="scroll"><table>
      <thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${jcols.includes(i) ? 'j' : mcols.includes(i) ? 'm' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;

  async function extra() {
    let b = '';
    if (XT === 'voice') {
      const vs = loadVoices();
      const curV = pickVoice();
      const fm = vs.filter(v => vGender(v) === 'f').length;
      const ml = vs.filter(v => vGender(v) === 'm').length;
      b = `
        <div class="vbox">
          <div>
            <b>聲音性別</b>
            <div class="seg">
              <button type="button" data-vg="f" class="${(S.vg || 'f') === 'f' ? 'on' : ''}">女聲</button>
              <button type="button" data-vg="m" class="${S.vg === 'm' ? 'on' : ''}">男聲</button>
            </div>
          </div>
          <div>
            <b>標準語速 <span id="rv">${(S.rate || 0.92).toFixed(2)}</span>x</b>
            <input type="range" class="range" id="rate" min="0.6" max="1.3" step="0.05" value="${S.rate || 0.92}">
          </div>
          <div>
            <b>語音來源</b>
            <div class="seg" style="margin-bottom:4px">
              ${[['auto', '自動'], ['local', '流暢優先（本機）'], ['online', '自然優先（線上）']].map(([k, t]) => `<button type="button" data-vsrc="${k}" class="${S.vsrc === k ? 'on' : ''}">${t}</button>`).join('')}
            </div>
            <small class="mute">發音卡頓或延遲時選「流暢優先」：本機語音不需要網路，按下就唸。「自動」會先用較自然的線上語音，偵測到太慢時自動改用本機語音。</small>
            ${!vs.some(v => v.localService) && vs.length ? '<p class="mute" style="margin:6px 0 0">⚠️ 這台裝置只有線上韓語語音，網路慢時會卡頓；安裝本機韓文語音可改善（方法見下方）。</p>' : ''}
          </div>
          <div class="vrow">
            <button type="button" class="btn pri sm" data-say="안녕하세요. 오늘도 한국어 공부를 함께 열심히 해 봐요.">試聽標準速</button>
            <button type="button" class="btn sm" data-say="안녕하세요. 오늘도 한국어 공부를 함께 열심히 해 봐요." data-slow="1">試聽 0.7x 慢速</button>
            <span class="mute" style="margin:0">目前使用：${curV ? `${esc(curV.name)}（${curV.localService ? '本機' : '線上'}）` : '裝置無韓語語音'}${TTS.lastLat != null ? `・上次反應 ${TTS.lastLat} ms` : ''}${TTS.slowOnline ? '・已因延遲改用本機' : ''}</span>
          </div>
        </div>
        <h2>這台裝置上的韓語語音（女 ${fm}・男 ${ml}）</h2>
        ${vs.length ? `<div class="vbox">
          <label class="chk"><input type="radio" name="vn" data-vn="" ${!S.vn ? 'checked' : ''}> 自動（依上方「語音來源」挑選）</label>
          ${vs.map(v => `<label class="chk" style="white-space:normal"><input type="radio" name="vn" data-vn="${esc(v.name)}" ${S.vn === v.name ? 'checked' : ''}> ${esc(v.name)} <span class="tag">${{ f: '女', m: '男', '?': '未知' }[vGender(v)]}</span>${NAT.test(v.name) ? '<span class="tag" style="--c:var(--c-T1)">自然</span>' : ''}<span class="tag">${v.localService ? '本機' : '線上'}</span></label>`).join('')}
        </div>` : '<p class="empty">目前瀏覽器未偵測到韓語語音。</p>'}
        <div class="note">
          <b>怎麼取得最接近真人的韓語發音？</b>
          <ul>
            <li><b>iPhone / iPad</b>：設定 → 輔助使用 → 朗讀內容 → 聲音 → 韓文，下載 <b>Yuna（女）</b> 或 <b>Sora</b> 的「加強版」，再重新整理頁面。</li>
            <li><b>Windows / Mac Edge</b>：內建微軟雲端自然語音 <b>SunHi（女）</b>、<b>InJoon（男）</b>，非常自然道地。</li>
            <li><b>Android</b>：設定 → 文字轉語音 → Google 語音服務 → 下載韓文語音包。</li>
          </ul>
        </div>`;
    } else if (XT === 'hangul') {
      const btn = ([ch, rom, syl, desc]) => `<button type="button" class="hg-btn" data-say="${esc(syl)}"><b>${esc(ch)}</b><span>${esc(rom)}</span><small>${esc(desc)}</small></button>`;
      b = `<p class="mute">點任一字母即可聽發音（子音會搭配母音 ㅏ 唸出，方便聽辨氣音與緊音差異）。</p>
        <h2>基本子音（14）</h2><div class="hg-grid">${HG_C1.map(btn).join('')}</div>
        <h2>緊音／雙子音（5）</h2><div class="hg-grid">${HG_C2.map(btn).join('')}</div>
        <h2>基本母音（10）</h2><div class="hg-grid">${HG_V1.map(btn).join('')}</div>
        <h2>複合母音（11）</h2><div class="hg-grid">${HG_V2.map(btn).join('')}</div>
        <div class="acts" style="margin-top:16px">
          <button type="button" class="btn pri" data-startq="hangul">開始四十音辨識小測驗</button>
          <a class="btn ai" href="#trace">✍️ 四十音描紅練習</a>
        </div>`;
    } else if (XT === 'batchim') {
      b = `<p class="mute">無論字尾寫哪個子音，當它放在字底當「收尾音（받침）」且後面沒接母音時，只會發出這 7 種代表音之一！</p>` + tbl(
        ['代表音', '包含字母', '範例字（點讀）', '發音要領'],
        BATCHIM.map(([rep, ls, ex, tip]) => [esc(rep), esc(ls), `<div class="ex" style="margin:0">${spk(ex, true)}<span>${esc(ex)}</span></div>`, esc(tip)]),
        [0]
      ) + `<div class="note">小提醒：雙收尾音如 <b>닭 [닥]</b>、<b>읽다 [익따]</b>、<b>없다 [업따]</b>、<b>앉다 [안따]</b> 單獨或接子音時只唸其中一個音，遇母音時後一個子音會連過去（如 앉아요 [안자요]）。</div>`;
    } else if (XT === 'sound') {
      b = `<p class="mute">韓文最常讓人聽不懂的原因就是發音變化！把這 6 條規則記熟，聽力會立刻進步。</p>` + tbl(
        ['規則名稱', '觸發條件', '實例與 [實際發音]'],
        SOUNDS.map(([n, c, ex, sayTxt]) => [esc(n), esc(c), `<div class="ex" style="margin:0">${spk(sayTxt, true)}<span>${esc(ex)}</span></div>`]),
        [0]
      );
    } else if (XT === 'speech') {
      b = `<p class="mute">韓語非常重視輩分與場合，日常最安全萬用的是「非格式敬語 -아/어요」。</p>` + tbl(
        ['語階', '代表語尾', '適用場合', '範例（點讀）'],
        SPEECH.map(([lv, f, u, ex]) => [esc(lv), esc(f), esc(u), `<div class="ex" style="margin:0">${spk(ex, true)}<span>${esc(ex)}</span></div>`]),
        [1]
      );
    } else if (XT === 'irreg') {
      b = `<p class="mute">遇到母音語尾（-아/어요）時，這 7 類動詞／形容詞詞幹會發生規則性變形。</p>` + tbl(
        ['類型', '變化規則', '範例（點讀）'],
        IRREG.map(([t, r, ex, sayTxt]) => [esc(t), esc(r), `<div class="ex" style="margin:0">${spk(sayTxt, true)}<span>${esc(ex)}</span></div>`]),
        [0]
      );
    } else if (XT === 'num') {
      b = `<p class="mute">韓語有兩套數字系統：固有數詞（하나, 둘...）與漢字數詞（일, 이...），記住「小時用固有、分鐘用漢字」就對了一大半！</p>` + tbl(
        ['數字', '固有數詞', '漢字數詞', '用法與量詞提醒'],
        NUMS.map(([n, k, s, tip]) => [esc(n), `<div class="ex" style="margin:0">${spk(k.split(' ')[0], true)}<span>${esc(k)}</span></div>`, `<div class="ex" style="margin:0">${spk(s, true)}<span>${esc(s)}</span></div>`, esc(tip)]),
        [0]
      );
    } else if (XT === 'topik') {
      b = tbl(
        ['級別', '組別', '合格總分', '對應 CEFR 與能力'],
        [
          ['1級', 'TOPIK I（滿分 200）', '80 分以上', 'A1・基本自我介紹、購物點餐'],
          ['2級', 'TOPIK I（滿分 200）', '140 分以上', 'A2・日常生活、打電話、旅遊溝通'],
          ['3級', 'TOPIK II（滿分 300）', '120 分以上', 'B1・公共設施、日常文章與社交'],
          ['4級', 'TOPIK II（滿分 300）', '150 分以上', 'B2・一般職場、新聞理解、文化議題'],
          ['5級', 'TOPIK II（滿分 300）', '190 分以上', 'C1・專業領域研究、正式書寫與演講'],
          ['6級', 'TOPIK II（滿分 300）', '230 分以上', 'C2・高階學術與專業工作流暢表達']
        ].map(r => r.map(esc)),
        [0]
      ) + `<div class="note">TOPIK I 考「聽力＋閱讀」；TOPIK II 考「聽力＋閱讀＋寫作」。台灣每年舉辦多場測驗，實際日期與報名請以 TOPIK 台灣考區官方公告為準。</div>`;
    } else if (XT === 'data') {
      const n = Object.keys(S.srs).length;
      const swSupported = 'serviceWorker' in navigator;
      b = `
        <div class="vbox">
          <b>離線 PWA 狀態</b>
          <p class="mute" id="swStat" style="margin:0">${swSupported ? '檢查離線快取中…' : '此環境不支援 Service Worker 離線快取'}</p>
          <div class="acts">
            <button type="button" class="btn pri" id="btnOffline">下載全部教材供離線使用</button>
            <button type="button" class="btn" id="btnExportFile">下載 JSON 備份檔</button>
          </div>
          <input type="file" id="impFile" accept=".json,application/json" hidden>
        </div>
        <p class="mute" style="margin-top:14px">已學過 ${n} 個單字・${Object.keys(S.gd).length} 項文法・錯題 ${Object.keys(S.wrong).length} 題。學習進度只存在本機瀏覽器。</p>
        <h2>備份碼匯出</h2>
        <textarea id="exp" rows="3" readonly>${esc(JSON.stringify(S))}</textarea>
        <div class="acts" style="margin-top:8px">
          <button type="button" class="btn ai" data-copy="1">複製備份碼</button>
          <button type="button" class="btn" id="btnImportFile">從 JSON 檔案還原</button>
        </div>
        <h2>備份碼匯入</h2>
        <textarea id="imp" rows="3" placeholder="貼上備份碼後按「匯入」"></textarea>
        <div class="acts" style="margin-top:8px">
          <button type="button" class="btn pri" data-imp="1">匯入備份碼</button>
          <button type="button" class="btn" data-reset="0" id="rst">重設學習進度</button>
        </div>`;
    }

    app.innerHTML = `<h1>補充資料</h1><div class="seg">${XS.map(([k, t]) => `<button type="button" data-xt="${k}" class="${XT === k ? 'on' : ''}">${t}</button>`).join('')}</div>${b}`;

    if (XT === 'data') {
      updateCacheStat();
      const bo = document.getElementById('btnOffline');
      if (bo) bo.onclick = async () => {
        toast('正在下載並快取全部 12 份教材…');
        await ensureAllLoaded();
        if ('caches' in window) {
          try {
            const cache = await caches.open(SW_CACHE);
            const urls = LV.flatMap(l => [`data/v${l}.json`, `data/g${l}.json`]);
            await cache.addAll(urls);
            toast('全部教材已離線快取完成！搭捷運沒網路也能背韓文');
            updateCacheStat();
          } catch (_) {
            toast('已載入全部教材（離線快取需透過 GitHub Pages 或 localhost 啟用）');
          }
        } else {
          toast('已載入全部教材');
        }
      };
      const be = document.getElementById('btnExportFile');
      if (be) be.onclick = () => {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `korean-ladder-backup-${dk(new Date())}.json`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
        toast('已下載備份檔');
      };
      const bi = document.getElementById('btnImportFile');
      const fi = document.getElementById('impFile');
      if (bi && fi) {
        bi.onclick = () => fi.click();
        fi.onchange = async e => {
          const file = e.target.files[0];
          e.target.value = '';
          if (!file) return;
          try { importBackupText(await file.text()); }
          catch (_) { toast('無法讀取這個檔案'); }
        };
      }
    }
  }

  async function updateCacheStat() {
    const el = document.getElementById('swStat');
    if (!el) return;
    if (!('caches' in window)) {
      el.textContent = '此環境不支援離線快取（放上 GitHub Pages 即可啟用離線 PWA）';
      return;
    }
    try {
      const keys = await caches.keys();
      let dataCount = 0;
      for (const k of keys) {
        const c = await caches.open(k);
        const reqs = await c.keys();
        dataCount += reqs.filter(r => /data\/[vg]T[1-6]\.json/.test(r.url)).length;
      }
      const swOn = navigator.serviceWorker && navigator.serviceWorker.controller;
      el.innerHTML = swOn
        ? `<span class="badge ok">離線就緒</span> 已快取 ${Math.min(12, dataCount)} / 12 份教材，搭捷運沒網路也能正常開啟。`
        : `已快取 ${Math.min(12, dataCount)} / 12 份教材（重新整理一次即可啟用離線模式）。`;
    } catch (_) {
      el.textContent = '無法讀取快取狀態';
    }
  }

  function importBackupText(txt) {
    try {
      const o = JSON.parse(txt);
      if (!o || typeof o !== 'object' || typeof o.srs !== 'object') throw new Error('bad');
      S = Object.assign(DEF_STATE(), {
        vg: S.vg, vn: S.vn, rate: S.rate, nc: S.nc, autoPlay: S.autoPlay, theme: S.theme, vsrc: S.vsrc
      }, o);
      if (!LV.includes(S.lv)) S.lv = 'T1';
      for (const l of LV) if (LOADED[l]) migrateGram(l);
      save();
      C = null;
      Q = null;
      lvBar();
      applyTheme();
      applyVoiceBtn();
      toast('進度匯入成功！');
      extra();
    } catch (_) {
      toast('備份格式不正確，無法匯入');
    }
  }

  /* ---------- 路由與事件委派 ---------- */
  const V = { home, words, cards, grammar, quiz, extra, trace };
  function render() {
    if (cur !== 'cards') clearSwipeHandlers();
    V[cur]();
  }
  async function go() {
    const r = (location.hash || '#home').slice(1);
    cur = V[r] ? r : 'home';
    document.querySelectorAll('.bn a').forEach(a => a.classList.toggle('on', a.dataset.v === (cur === 'trace' ? 'quiz' : cur)));
    if (!LOADED[S.lv]) await loadLevel(S.lv);
    render();
    window.scrollTo(0, 0);
  }

  document.getElementById('vgBtn').onclick = () => {
    S.vg = S.vg === 'm' ? 'f' : 'm';
    S.vn = '';
    save();
    applyVoiceBtn();
    toast(S.vg === 'm' ? '已切換為韓語男聲' : '已切換為韓語女聲');
    say(S.vg === 'm' ? '남성 목소리입니다.' : '여성 목소리입니다.');
    if (cur === 'cards' || (cur === 'extra' && XT === 'voice')) render();
  };

  document.getElementById('themeBtn').onclick = () => {
    const order = ['auto', 'light', 'dark'];
    S.theme = order[(order.indexOf(S.theme) + 1) % order.length];
    save();
    applyTheme();
    toast('主題：' + ({ auto: '跟隨系統', light: '淺色模式', dark: '深色模式' }[S.theme]));
  };

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-vn]')) {
      S.vn = t.dataset.vn;
      save();
      say('이 목소리로 읽어 드립니다.');
      extra();
    }
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'rate') {
      S.rate = +t.value;
      save();
      const rv = document.getElementById('rv');
      if (rv) rv.textContent = S.rate.toFixed(2);
    }
  });

  document.addEventListener('click', e => {
    if (e.target.closest('#vwHide')) { S.vwh = true; save(); home(); return; }
    const vsb = e.target.closest('[data-vsrc]');
    if (vsb) {
      S.vsrc = vsb.dataset.vsrc;
      S.vn = '';
      TTS.slowOnline = false;
      TTS.lat = [];
      save();
      extra();
      say('안녕하세요. 반갑습니다.');
      return;
    }
    const t = e.target.closest('[data-say],[data-setlv],[data-mode],[data-dir],[data-vg],[data-g],[data-startq],[data-qmenu],[data-opt],[data-next],[data-xt],[data-copy],[data-imp],[data-reset]');
    if (!t) return;
    const d = t.dataset;
    if (d.say !== undefined) { e.stopPropagation(); say(d.say, d.slow === '1'); return; }
    if (d.setlv) { setLv(d.setlv); return; }
    if (d.mode) { buildDeck(d.mode); cards(); return; }
    if (d.dir) { S.dir = d.dir; save(); if (C) C.flip = false; cards(); return; }
    if (d.vg) {
      S.vg = d.vg; S.vn = ''; save(); applyVoiceBtn();
      render();
      say(d.vg === 'm' ? '남성 목소리입니다.' : '여성 목소리입니다.');
      return;
    }
    if (d.g !== undefined) { if (!C || C.busy) return; doGrade(+d.g); return; }
    if (d.startq) { startQuiz(d.startq); return; }
    if (d.qmenu) { Q = null; quiz(); return; }
    if (d.opt !== undefined) { submitAnswer(Q.items[Q.i].opts[+d.opt]); return; }
    if (d.next) { Q.i++; Q.picked = null; quiz(); window.scrollTo(0, 0); return; }
    if (d.xt) { XT = d.xt; extra(); return; }
    if (d.copy) {
      const ta = document.getElementById('exp');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ta.value).then(() => toast('已複製備份碼'), () => { ta.select(); toast('請手動複製選取文字'); });
      } else { ta.select(); toast('請手動複製選取文字'); }
      return;
    }
    if (d.imp) { importBackupText(document.getElementById('imp').value); return; }
    if (d.reset !== undefined) {
      if (d.reset === '0') {
        t.dataset.reset = '1';
        t.textContent = '再按一次確認重設（保留語音偏好）';
        t.classList.add('pri');
        return;
      }
      S = Object.assign(DEF_STATE(), {
        lv: S.lv, dir: S.dir, nc: S.nc, vg: S.vg, vn: S.vn, rate: S.rate, autoPlay: S.autoPlay, theme: S.theme, vsrc: S.vsrc
      });
      save();
      C = null;
      Q = null;
      toast('已重設學習進度（語音與介面偏好已保留）');
      extra();
    }
  });

  document.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select,[contenteditable]')) return;
    // 焦點停在按鈕/連結上時，空白鍵與 Enter 交給按鈕本身，其他快捷鍵照常運作
    if (e.target.closest('button,a') && (e.key === ' ' || e.key === 'Enter')) return;
    if (cur === 'cards' && C && !C.busy && C.i < C.q.length) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
      else if (e.key === '1' || e.key === 'ArrowLeft') doGrade(0);
      else if (e.key === '2' || e.key === 'ArrowDown') doGrade(1);
      else if (e.key === '3' || e.key === 'ArrowRight') doGrade(2);
      else if (e.key === '4' || e.key === 'ArrowUp') doGrade(3);
      else if (e.key.toLowerCase() === 'r') say(C.q[C.i].w);
    } else if (cur === 'quiz' && Q && Q.i < Q.items.length) {
      const it = Q.items[Q.i];
      if (Q.picked === null && it.mode !== 'dict' && /^[1-4]$/.test(e.key)) {
        const i = +e.key - 1;
        if (i < it.opts.length) submitAnswer(it.opts[i]);
      } else if (Q.picked !== null && e.key === 'Enter') {
        e.preventDefault();
        Q.i++;
        Q.picked = null;
        quiz();
      } else if (e.key.toLowerCase() === 'r' && it.say) {
        say(it.say);
      }
    }
  });

  // 第一次點擊時先暖機語音引擎，第一次發音不會延遲
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, warmTTS, { once: true, capture: true }));

  /* ---------- 啟動與 Service Worker ---------- */
  try {
    loadVoices();
    if (ttsOK) {
      setTimeout(checkVoices, 1500);
      speechSynthesis.onvoiceschanged = () => {
        loadVoices();
        checkVoices();
        if (cur === 'extra' && XT === 'voice') extra();
      };
    }
  } catch (_) {}

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  applyTheme();
  applyVoiceBtn();
  lvBar();
  window.addEventListener('hashchange', go);

  app.innerHTML = '<div class="empty" style="padding:80px 16px"><div class="logo" style="margin:0 auto 14px;width:54px;height:54px;font-size:26px">한</div>正在載入韓語教材…</div>';
  loadLevel(S.lv)
    .then(() => {
      go();
      ensureAllLoaded().then(() => {
        if (cur === 'home') home();
      }).catch(() => {});
    })
    .catch(() => {
      app.innerHTML = '<div class="empty"><b>資料載入失敗</b><p>若直接雙擊本機 index.html，瀏覽器可能擋下 JSON 讀取；請放上 GitHub Pages 或使用本機 HTTP 伺服器開啟。</p></div>';
    });
})();
