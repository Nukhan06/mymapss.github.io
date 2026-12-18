/* =========================================================
   Mymaps — РАС бар балаларға арналған интерактивті оқу қосымшасы
   Интерфейс пен дауыстау тілі: қазақша.
   Барлық мәліметтер браузерде сақталады (localStorage).
   ========================================================= */
'use strict';

/* ---------- Қойма ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('mymaps_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('mymaps_' + k, JSON.stringify(v)); }
};

/* ---------- Баптаулар ---------- */
const DEFAULT_SETTINGS = {
  sound: true, autoSpeak: true, rate: 0.85, anim: 'medium', imgScale: 1, teacherPin: '1234'
};
let settings = Object.assign({}, DEFAULT_SETTINGS, LS.get('settings', {}));

/* ---------- Суреттер (Noto Emoji, Apache 2.0 лицензиясы) ---------- */
const A = cp => `assets/img/emoji_u${cp}.png`;
function pic(cp, emoji, cls = '') {
  return `<img class="pic ${cls}" src="${A(cp)}" alt="" draggable="false" onerror="this.outerHTML='${emoji}'">`;
}

/* ---------- Модульдер мен суреттер ---------- */
const MODULES = {
  pairs:    { name: 'Жұпты тап',            cp: '1f9e9', emoji: '🧩', hasRight: true },
  groups:   { name: 'Топтарға бөл',          cp: '1f9fa', emoji: '🧺', hasRight: true },
  instruct: { name: 'Нұсқауды орында',       cp: '1f3af', emoji: '🎯', hasRight: true },
  order:    { name: 'Алдымен не, кейін не?', cp: '1f305', emoji: '🌅', hasRight: true },
  need:     { name: 'Не керек, таңда',       cp: '1f4ac', emoji: '💬', hasRight: false }
};
const DEFAULT_ROUTE = ['pairs', 'groups', 'instruct', 'order', 'need'];

/* Карта станциялары (фэнтези) */
const MAP_STOPS = [
  { id: 'pairs',    place: 'Жұптар орманы', cp: '1f332' },
  { id: 'groups',   place: 'Топтар көлі',   cp: '1f3dc' },
  { id: 'instruct', place: 'Нұсқау тауы',   cp: '26f0' },
  { id: 'order',    place: 'Ретті ауылы',   cp: '1f3d4' },
  { id: 'need',     place: 'Құпия сарай',   cp: '1f3f0' }
];

/* Атаулар (дауыстау үшін) */
const NAMES = {
  '1f436': 'ит', '1f431': 'мысық', '1f430': 'қоян', '1f43b': 'аю',
  '1f34e': 'алма', '1f34c': 'банан', '1f347': 'жүзім', '1f34a': 'апельсин',
  '1f697': 'көлік', '2708': 'ұшақ', '1f686': 'пойыз', '1f680': 'зымыран',
  '1f353': 'құлпынай', '1f955': 'сәбіз', '1f954': 'картоп', '1f345': 'қызанақ', '1f952': 'қияр',
  '1f98a': 'түлкі', '1f43a': 'қасқыр',
  '1f534': 'қызыл доп', '1f535': 'көк текше', '1fa86': 'қуыршақ',
  '1f4d5': 'кітап', '1f9f8': 'аяққап аю', '270f': 'қарындаш',
  '1fa91': 'орындық', '1f6cf': 'төсек', '1f9fa': 'себет', '1f4e6': 'қорап',
  '1f37d': 'ыдыс', '1f392': 'рюкзак', '1f95b': 'сүт стаканы',
  '1faa5': 'тіс щеткасы', '1f455': 'кімешек', '1f373': 'таңғы ас',
  '1f4d6': 'оқу', '1f4da': 'кітаптар',
  '1f64b': 'мен көмек керек', '2795': 'тағы', '1f319': 'демалғым келеді', '2705': 'бітті'
};

/* ---------- Деректер ---------- */
let children = LS.get('children', [{ code: 'ASD-001', name: '1-ші бала' }]);
/* Балаларды «1-ші бала, 2-ші бала…» деп атау (ескі кодтарды сақтап) */
children.forEach((c, i) => { if (!c.name) c.name = (i + 1) + '-ші бала'; });
let records  = LS.get('records', []);
let stars    = LS.get('stars', {});
let routes   = LS.get('routes', {});
let obsList  = LS.get('observations', []);

function childName(code) {
  const c = children.find(x => x.code === code);
  return c ? c.name : code;
}

let state = {
  child: LS.get('lastChild', null),
  screen: 'profile',
  session: null,
  data: null,
  starsAtSessionStart: 0
};

function routeOf(code) {
  if (!routes[code]) routes[code] = { steps: DEFAULT_ROUTE.slice(), current: 0 };
  return routes[code];
}
function saveAll() {
  LS.set('children', children); LS.set('records', records); LS.set('stars', stars);
  LS.set('routes', routes); LS.set('observations', obsList); LS.set('settings', settings);
  LS.set('lastChild', state.child);
}

/* ---------- Дауыс: ЖИ нейродауыс (клиптер) + резервті синтез ---------- */
let AUDIO_KEYS = new Set();
fetch('assets/audio/manifest.json').then(r => r.ok ? r.json() : []).then(keys => AUDIO_KEYS = new Set(keys)).catch(() => {});

const audioPlayer = new Audio();
audioPlayer.preload = 'auto';
let audioChain = [];
let audioPlaying = false;

function stopSpeech() {
  audioChain = [];
  audioPlaying = false;
  audioPlayer.pause();
  audioPlayer.currentTime = 0;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function playChain() {
  if (!audioChain.length) { audioPlaying = false; return; }
  audioPlaying = true;
  const key = audioChain.shift();
  audioPlayer.src = `assets/audio/${key}.mp3`;
  audioPlayer.onended = () => playChain();
  audioPlayer.onerror = () => {
    // файл табылмаса — резервті синтез
    const ph = PHRASES[key];
    if (ph && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(ph);
      u.lang = 'kk-KZ'; u.rate = settings.rate; u.pitch = 1.3;
      u.onend = () => playChain();
      speechSynthesis.speak(u);
    } else playChain();
  };
  audioPlayer.play().catch(() => playChain());
}
/* speak(key) — фраза PHRASES бойынша; speakSeq([keys]) — реттелген топтама */
function speak(key) {
  if (!settings.sound) return;
  if (AUDIO_KEYS.has(key)) { audioChain = [key]; playChain(); return; }
  const ph = PHRASES[key];
  if (ph && 'speechSynthesis' in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(ph);
    u.lang = 'kk-KZ'; u.rate = settings.rate; u.pitch = 1.3;
    speechSynthesis.speak(u);
  }
}
function speakSeq(keys) {
  if (!settings.sound) return;
  const avail = keys.filter(k => AUDIO_KEYS.has(k) || PHRASES[k]);
  if (!avail.length) return;
  if (avail.some(k => AUDIO_KEYS.has(k))) {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    audioChain = avail.slice();
    playChain();
  } else speak(avail[0]);
}

/* ---------- Көмекші ---------- */
const $ = sel => document.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtTime = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const fmtDate = t => new Date(t).toLocaleString('kk-KZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function isToday(t) { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString(); }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

/* Плавающие украшения фона */
function buildDeco() {
  const layer = $('#deco-layer');
  const items = [
    { cp: '2b50', x: '6%', y: '16%', s: 34, d: '0s' },
    { cp: '1f31f', x: '88%', y: '12%', s: 30, d: '-4s' },
    { cp: '1f305', x: '92%', y: '68%', s: 44, d: '-7s' },
    { cp: '1f332', x: '3%', y: '74%', s: 42, d: '-2s' },
    { cp: '2b50', x: '70%', y: '88%', s: 24, d: '-9s' }
  ];
  layer.innerHTML = items.map(i =>
    `<div class="deco" style="left:${i.x};top:${i.y};width:${i.s}px;height:${i.s}px;animation-delay:${i.d}">${pic(i.cp, '⭐')}</div>`).join('');
}

/* ---------- Баптауларды қолдану ---------- */
function applySettings() {
  document.documentElement.style.setProperty('--anim', settings.anim === 'soft' ? 0.5 : 1);
  document.documentElement.style.setProperty('--imgscale', settings.imgScale);
  $('#set-sound').classList.toggle('on', settings.sound);
  $('#set-auto').classList.toggle('on', settings.autoSpeak);
  document.querySelectorAll('#set-rate button').forEach(b => b.classList.toggle('on', Math.abs(parseFloat(b.dataset.v) - settings.rate) < 0.01));
  document.querySelectorAll('#set-anim button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.anim));
  document.querySelectorAll('#set-imgsize button').forEach(b => b.classList.toggle('on', Math.abs(parseFloat(b.dataset.v) - settings.imgScale) < 0.01));
  renderSoundIcon();
}
function renderSoundIcon() {
  $('#btn-sound').innerHTML = settings.sound
    ? '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4-2.7-2.7z"/></svg>';
  $('#btn-sound').classList.toggle('off', !settings.sound);
}

/* ---------- Жұлдыз жарылысы (жұмсақ) ---------- */
function starBurst(x, y, n = 7) {
  if (settings.anim === 'soft') n = 3;
  for (let i = 0; i < n; i++) {
    const s = el('span', 'burst-star', '★');
    const ang = (Math.PI * 2 * i) / n + Math.random() * 0.6;
    const dist = 46 + Math.random() * 44;
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
    s.style.setProperty('--dy', Math.sin(ang) * dist - 26 + 'px');
    s.style.animationDelay = (Math.random() * 0.12) + 's';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1300);
  }
}

/* ---------- Кері байланыс ---------- */
function showFeedback(kind, text, sub, onClose) {
  const fb = $('#feedback');
  const icon = kind === 'ok' ? '✔️' : '🌱';
  fb.innerHTML = `<div class="fb-card ${kind === 'try' ? 'try' : 'ok'}">
      <div class="fb-ico">${icon}</div>
      <div class="fb-text">${esc(text)}</div>
      <div class="fb-sub">${esc(sub || '')}</div>
      <button class="ctl-btn primary" id="fb-ok">Жалғастыру</button>
    </div>`;
  fb.classList.add('show');
  $('#fb-ok').onclick = () => { fb.classList.remove('show'); if (onClose) onClose(); };
  if (kind === 'try') speak('fb_try');
}

/* ---------- Жұлдыздар ---------- */
function starTotal() { return state.child ? (stars[state.child] || 0) : 0; }
function addStars(n) {
  if (!state.child || n <= 0) return;
  stars[state.child] = (stars[state.child] || 0) + n;
  saveAll(); renderStars();
}
function renderStars() { $('#star-count').textContent = starTotal(); }
function pulseStars() {
  const c = $('#star-chip');
  const r = c.getBoundingClientRect();
  starBurst(r.left + r.width / 2, r.top + r.height / 2);
  c.style.transition = 'none'; c.style.transform = 'scale(1.18)';
  requestAnimationFrame(() => { c.style.transition = 'transform .3s ease'; c.style.transform = 'scale(1)'; });
}

/* ---------- Навигация ---------- */
function go(screen, data) {
  state.screen = screen; state.data = data || null;
  render();
  window.scrollTo({ top: 0 });
}

/* ---------- Белгішелер ---------- */
const ICO = {
  home: '<svg viewBox="0 0 24 24"><path d="M12 3 2 12h3v8h6v-6h2v6h6v-8h3z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="m19.4 13 .1-1-.1-1 2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.4a.5.5 0 0 0-.6-.2l-2.5 1a7 7 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6a7 7 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.4a.5.5 0 0 0 .1.6L4.1 11l-.1 1 .1 1-2.1 1.6a.5.5 0 0 0-.1.6l2 3.4c.1.2.4.3.6.2l2.5-1a7 7 0 0 0 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.2 0 .4-.2.5-.4l.4-2.6a7 7 0 0 0 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.4a.5.5 0 0 0-.1-.6L19.4 13zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>'
};

/* =========================================================
   ЭКРАНДАР
   ========================================================= */
const main = $('#main');

function screenShell(title, sub, bodyHtml) {
  return `<section class="screen active">
    <h2 class="screen-title">${title}</h2>
    ${sub ? `<p class="screen-sub">${sub}</p>` : ''}
    ${bodyHtml}
  </section>`;
}

function render() {
  const s = state.screen;
  renderStars();
  $('#child-chip').textContent = state.child ? childName(state.child) : '—';
  $('#btn-home').style.display = (s === 'profile' || s === 'teacher') ? 'none' : '';

  if (s === 'profile') return renderProfile();
  if (s === 'home') return renderHome();
  if (s === 'tasks') return renderTasksMenu();
  if (s === 'task') return renderTask();
  if (s === 'route') return renderMapRoute();
  if (s === 'success') return renderSuccess();
  if (s === 'help') return renderHelp();
  if (s === 'rest') return renderRest();
  if (s === 'analysis') return renderSessionAnalysis();
  if (s === 'teacher') return renderTeacher();
}

/* ---------- Профиль таңдау ---------- */
function renderProfile() {
  const chips = children.map(c =>
    `<button class="profile-chip" data-code="${esc(c.code)}">${esc(c.name)}</button>`).join('');
  main.innerHTML = screenShell('Бүгін кім сабақ өтеді?',
    'Бастау үшін өз атыңды таңда',
    `<div class="profile-list">${chips}
       <button class="profile-chip" id="add-child" style="border-style:dashed;color:var(--ink-soft)">+ Жаңа бала</button>
     </div>
     <div style="margin-top:26px">
       <button class="ctl-btn" id="to-teacher">${ICO.back} Мен педагогпын</button>
     </div>`);
  document.querySelectorAll('.profile-chip[data-code]').forEach(b =>
    b.onclick = () => { state.child = b.dataset.code; routeOf(state.child); saveAll(); speak('hello_back'); go('home'); });
  $('#add-child').onclick = () => {
    const n = children.length + 1;
    children.push({ code: 'BALA-' + n, name: n + '-ші бала' });
    saveAll(); toast('Жаңа бала: ' + n + '-ші бала'); renderProfile();
  };
  $('#to-teacher').onclick = () => askPin(() => go('teacher'));
}

function askPin(ok) {
  const pin = prompt('Педагог кіріс кодын енгізіңіз:', '');
  if (pin === null) return;
  if (pin === settings.teacherPin) ok();
  else toast('Код қате');
}

/* ---------- Басты бет ---------- */
function renderHome() {
  const r = routeOf(state.child);
  const cur = MODULES[r.steps[r.current]];
  const stop = MAP_STOPS.find(x => x.id === r.steps[r.current]);
  main.innerHTML = screenShell('Сәлем! Бұл — Mymaps',
    'Таңда, не істегің келеді',
    `<div class="menu-grid">
      <button class="big-btn" id="m-route"><span class="big-ico">${pic('1f5fa', '🗺️')}</span><span class="big-label">Жол картам</span><span class="big-desc">Елді мекен: ${esc(stop.place)}</span></button>
      <button class="big-btn" id="m-success"><span class="big-ico">${pic('1f3c6', '🏆')}</span><span class="big-label">Жетістіктерім</span><span class="big-desc">Жұлдыздар мен белгілер</span></button>
      <button class="big-btn" id="m-analysis"><span class="big-ico">${pic('1f4ca', '📊')}</span><span class="big-label">Менің нәтижем</span><span class="big-desc">Сабақ қорытындысы</span></button>
      <button class="big-btn" id="m-help"><span class="big-ico">${pic('1f91d', '🤝')}</span><span class="big-label">Көмек</span><span class="big-desc">Қиын болса не істеу керек</span></button>
      <button class="big-btn" id="m-rest"><span class="big-ico">${pic('1f319', '🌙')}</span><span class="big-label">Демалыс</span><span class="big-desc">Тыныш пауза</span></button>
     </div>
     <div style="margin-top:24px;text-align:center">
       <button class="ctl-btn primary" id="m-start">${pic('1f5fa', '🗺️')} Жол картасын ашу ${ICO.next}</button>
       <div style="margin-top:14px"><button class="ctl-btn" id="m-teacher" style="min-height:52px;font-size:16px;color:var(--ink-soft)">Мен педагогпын</button></div>
     </div>`);
  $('#m-teacher').onclick = () => askPin(() => go('teacher'));
  $('#m-route').onclick = () => go('route');
  $('#m-success').onclick = () => go('success');
  $('#m-analysis').onclick = () => go('analysis');
  $('#m-help').onclick = () => go('help');
  $('#m-rest').onclick = () => go('rest');
  $('#m-start').onclick = () => go('route');
  speak('hello_home');
}

/* ---------- Тапсырма таңдау ---------- */
function renderTasksMenu() {
  const r = routeOf(state.child);
  const doneToday = new Set(records.filter(x => x.child === state.child && isToday(x.date)).map(x => x.task));
  const cards = r.steps.map((id, i) => {
    const m = MODULES[id];
    const isNow = i === r.current;
    return `<button class="task-card ${isNow ? 'current' : ''}" data-id="${id}">
        ${doneToday.has(id) ? `<span class="t-done">${pic('2705', '✅')} бүгін</span>` : ''}
        <span class="t-ico">${pic(m.cp, m.emoji)}</span>
        <span class="t-name">${m.name}</span>
        ${isNow ? '<span class="tag warm">келесі қадам</span>' : ''}
      </button>`;
  }).join('');
  main.innerHTML = screenShell('Тапсырманы таңда', 'Бір ретте бір тапсырма — бұл дұрыс', `<div class="task-grid">${cards}</div>`);
  document.querySelectorAll('.task-card').forEach(b => b.onclick = () => startTask(b.dataset.id));
}

/* ---------- ФЭНТЕЗИ КАРТА: Менің жолым ---------- */
function renderMapRoute() {
  const r = routeOf(state.child);
  const done = new Set(records.filter(x => x.child === state.child).map(x => x.task));
  const stops = r.steps.map((id, i) => ({
    id, i,
    state: (i < r.current || done.has(id)) ? 'done' : (i === r.current ? 'now' : 'future')
  }));
  const curStop = MAP_STOPS.find(x => x.id === r.steps[r.current]);

  /* Координаты станций на карте */
  const POS = [
    { x: 165, y: 465 }, { x: 355, y: 385 }, { x: 545, y: 300 }, { x: 725, y: 385 }, { x: 885, y: 225 }
  ];
  const pts = stops.map((s, i) => POS[i]);
  const pathD = 'M ' + pts.map(p => `${p.x} ${p.y}`).join(' L ');
  const progressIdx = Math.max(0, stops.filter(s => s.state === 'done').length);

  const stationSvg = (s, i) => {
    const p = pts[i];
    const m = MODULES[s.id];
    const stop = MAP_STOPS.find(x => x.id === s.id);
    const cls = s.state === 'now' ? 'st-now' : '';
    const flagColor = s.state === 'done' ? '#4c9a6a' : s.state === 'now' ? '#f2b134' : '#9db4ba';
    const labelBg = s.state === 'future' ? 'rgba(255,255,255,.65)' : 'rgba(255,255,255,.92)';
    return `
    <g class="map-station ${cls}" data-id="${s.id}" data-state="${s.state}" role="button" tabindex="0" aria-label="${esc(stop.place)}: ${esc(m.name)}">
      ${s.state === 'now' ? `<circle class="halo" cx="${p.x}" cy="${p.y}" r="34" fill="rgba(242,177,52,.45)"/>` : ''}
      <line x1="${p.x}" y1="${p.y}" x2="${p.x}" y2="${p.y - 46}" stroke="#7a5c3e" stroke-width="5" stroke-linecap="round"/>
      <path class="flag-wave" d="M ${p.x} ${p.y - 46} h 40 v 24 h -40 z" fill="${flagColor}"/>
      ${s.state === 'done'
        ? `<text x="${p.x + 20}" y="${p.y - 28}" font-size="17" text-anchor="middle" fill="#fff" font-weight="900">✓</text>`
        : s.state === 'now'
          ? `<image class="bob" href="${A(m.cp)}" x="${p.x + 6}" y="${p.y - 44}" width="28" height="28"/>`
          : `<text x="${p.x + 20}" y="${p.y - 28}" font-size="15" text-anchor="middle" fill="#fff" font-weight="900">${i + 1}</text>`}
      <circle cx="${p.x}" cy="${p.y}" r="13" fill="#7a5c3e"/>
      <circle cx="${p.x}" cy="${p.y}" r="7" fill="#a9825a"/>
      <g class="st-body">
        <rect x="${p.x - 80}" y="${p.y + 16}" width="160" height="46" rx="12" fill="${labelBg}" stroke="rgba(34,51,59,.12)"/>
        <image href="${A(stop.cp)}" x="${p.x - 74}" y="${p.y + 24}" width="30" height="30"/>
        <text x="${p.x + 14}" y="${p.y + 36}" font-size="12.5" font-weight="900" fill="#22333b" text-anchor="middle">${esc(stop.place)}</text>
        <text x="${p.x + 14}" y="${p.y + 53}" font-size="10" font-weight="700" fill="#4a616b" text-anchor="middle">${esc(m.name)}</text>
      </g>
    </g>`;
  };

  main.innerHTML = screenShell('Жол картам', 'Елді мекендер бойымен жүреміз — қадам қадам', `
    <div class="map-wrap">
      <div class="map-title">🗺️ Менің ертегі жолым</div>
      <svg viewBox="0 0 1000 620" id="fantasy-map">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#b7dfee"/><stop offset=".55" stop-color="#d6ecf4"/><stop offset="1" stop-color="#cfe8d8"/>
          </linearGradient>
          <linearGradient id="mtn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#8fb4c4"/><stop offset="1" stop-color="#6d94a6"/>
          </linearGradient>
          <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#a8d3a0"/><stop offset="1" stop-color="#8bbf85"/>
          </linearGradient>
        </defs>
        <rect width="1000" height="620" fill="url(#sky)"/>
        <!-- Күн -->
        <g class="sun-pulse">
          <circle cx="900" cy="80" r="42" fill="#ffe08a"/>
          <circle cx="900" cy="80" r="56" fill="rgba(255,224,138,.35)"/>
        </g>
        <!-- Бұлттар -->
        <g class="cloud" fill="#ffffff" opacity=".92">
          <ellipse cx="120" cy="90" rx="46" ry="20"/><ellipse cx="158" cy="80" rx="34" ry="17"/><ellipse cx="86" cy="82" rx="28" ry="14"/>
        </g>
        <g class="cloud c2" fill="#ffffff" opacity=".8">
          <ellipse cx="420" cy="60" rx="40" ry="17"/><ellipse cx="452" cy="52" rx="28" ry="14"/>
        </g>
        <g class="cloud c3" fill="#ffffff" opacity=".85">
          <ellipse cx="700" cy="110" rx="50" ry="20"/><ellipse cx="740" cy="100" rx="32" ry="15"/>
        </g>
        <!-- Құстар -->
        <g class="bird" stroke="#4a616b" stroke-width="2.4" fill="none" stroke-linecap="round">
          <path d="M0 150 q8 -9 16 0 q8 -9 16 0"/>
        </g>
        <g class="bird b2" stroke="#4a616b" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path d="M0 210 q7 -8 14 0 q7 -8 14 0"/>
        </g>
        <!-- Таулар -->
        <polygon points="60,340 220,120 380,340" fill="url(#mtn)"/>
        <polygon points="180,340 330,160 480,340" fill="#7fa3b4"/>
        <polygon points="196,190 220,120 246,192 230,182 216,196" fill="#ffffff" opacity=".95"/>
        <polygon points="330,160 306,200 330,190 354,202" fill="#ffffff" opacity=".9"/>
        <!-- Орман (шыршалар) -->
        <g>
          ${[40, 90, 140, 250, 300].map((tx, k) =>
            `<g transform="translate(${tx},${430 + (k % 2) * 22})">
               <polygon points="0,-58 22,0 -22,0" fill="#3f7d54"/>
               <polygon points="0,-58 22,0 0,0" fill="#356b46"/>
               <rect x="-4" y="0" width="8" height="14" fill="#7a5c3e"/>
             </g>`).join('')}
        </g>
        <!-- Өзен -->
        <path d="M 250 330 C 320 380 300 430 355 455 C 420 485 470 470 545 505" stroke="#7cc4de" stroke-width="26" fill="none" stroke-linecap="round" opacity=".85"/>
        <path class="water-shine" d="M 250 330 C 320 380 300 430 355 455 C 420 485 470 470 545 505" stroke="#e8f7ff" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="26 34"/>
        <!-- Көл -->
        <ellipse cx="355" cy="440" rx="72" ry="34" fill="#7cc4de"/>
        <ellipse class="water-shine" cx="355" cy="436" rx="52" ry="20" fill="#bfe8f7"/>
        <!-- Белдеуілер -->
        <ellipse cx="500" cy="560" rx="560" ry="150" fill="url(#hill)"/>
        <ellipse cx="150" cy="585" rx="220" ry="90" fill="#9ccb90"/>
        <!-- Жол: қалған бөлігі -->
        <path d="${pathD}" fill="none" stroke="rgba(122,92,62,.35)" stroke-width="10" stroke-dasharray="2 16" stroke-linecap="round"/>
        <!-- Жол: өтілген бөлігі -->
        <path id="route-progress" d="${pathD}" fill="none" stroke="#e8a13c" stroke-width="10" stroke-linecap="round" stroke-dasharray="0 10000"/>
        <!-- Сарай (соңғы станция) -->
        <g transform="translate(845,120)">
          <rect x="0" y="40" width="80" height="66" rx="6" fill="#b9a7d6"/>
          <rect x="-12" y="66" width="22" height="40" rx="4" fill="#a793c6"/>
          <rect x="70" y="66" width="22" height="40" rx="4" fill="#a793c6"/>
          <polygon points="-16,66 40,28 96,66" fill="#8f79b8"/>
          <polygon points="-16,68 -16,60 40,22 96,60 96,68" fill="#7c68a5"/>
          <rect x="30" y="70" width="20" height="36" rx="9" fill="#5d4a85"/>
          <rect x="10" y="52" width="8" height="10" rx="4" fill="#ffe9a8"/>
          <rect x="62" y="52" width="8" height="10" rx="4" fill="#ffe9a8"/>
          <line x1="40" y1="22" x2="40" y2="4" stroke="#5d4a85" stroke-width="3"/>
          <path class="flag-wave" d="M 40 4 h 20 v 11 h -20 z" fill="#f2b134"/>
          <circle class="sparkle" cx="14" cy="52" r="4" fill="#ffe08a"/>
          <circle class="sparkle" cx="66" cy="48" r="3.4" fill="#ffe08a" style="animation-delay:-.7s"/>
          <circle class="sparkle" cx="40" cy="14" r="3" fill="#fff" style="animation-delay:-1.1s"/>
        </g>
        <!-- Қосымша детальдар -->
        <g id="map-details">
          <!-- Кемпірқосақ -->
          <path d="M 60 210 A 150 150 0 0 1 360 210" fill="none" stroke="rgba(255,150,150,.5)" stroke-width="10"/>
          <path d="M 60 210 A 150 150 0 0 1 360 210" fill="none" stroke="rgba(255,220,130,.5)" stroke-width="8" transform="translate(0,-9)"/>
          <path d="M 60 210 A 150 150 0 0 1 360 210" fill="none" stroke="rgba(150,210,255,.5)" stroke-width="6" transform="translate(0,-17)"/>
          <!-- Көпір -->
          <g transform="translate(298,428)">
            <path d="M -34 6 Q 0 -22 34 6" fill="none" stroke="#a9825a" stroke-width="9" stroke-linecap="round"/>
            <line x1="-26" y1="0" x2="-26" y2="12" stroke="#7a5c3e" stroke-width="5" stroke-linecap="round"/>
            <line x1="0" y1="-8" x2="0" y2="12" stroke="#7a5c3e" stroke-width="5" stroke-linecap="round"/>
            <line x1="26" y1="0" x2="26" y2="12" stroke="#7a5c3e" stroke-width="5" stroke-linecap="round"/>
          </g>
          <!-- Ауыл үйлері (4-станция маңы) -->
          <g transform="translate(648,318)">
            <rect x="0" y="14" width="44" height="30" rx="4" fill="#e8c98f"/>
            <polygon points="-5,16 22,-6 49,16" fill="#c96f4a"/>
            <rect x="30" y="26" width="9" height="18" rx="2" fill="#8a5a3a"/>
            <rect x="6" y="24" width="10" height="9" rx="2" fill="#bfe3ee"/>
            <rect x="34" y="2" width="7" height="14" fill="#a9825a"/>
            <circle class="smoke" cx="37" cy="-2" r="4" fill="#fff"/>
            <circle class="smoke" cx="39" cy="-6" r="5.5" fill="#fff" style="animation-delay:-2s"/>
          </g>
          <g transform="translate(742,300)">
            <rect x="0" y="12" width="38" height="26" rx="4" fill="#d9b06f"/>
            <polygon points="-4,14 19,-5 42,14" fill="#b25b3e"/>
            <rect x="8" y="22" width="9" height="8" rx="2" fill="#bfe3ee"/>
            <rect x="24" y="24" width="8" height="14" rx="2" fill="#8a5a3a"/>
          </g>
          <!-- Су тасқыны түбіндегі тастар -->
          <ellipse cx="300" cy="470" rx="14" ry="7" fill="#9db4ba"/>
          <ellipse cx="470" cy="498" rx="11" ry="6" fill="#aebfc4"/>
          <ellipse cx="620" cy="470" rx="13" ry="7" fill="#9db4ba"/>
          <!-- Бұталар -->
          <g fill="#5e9e6e">
            <ellipse cx="90" cy="530" rx="26" ry="15"/><ellipse cx="112" cy="524" rx="18" ry="12" fill="#6fae7e"/>
            <ellipse cx="520" cy="560" rx="24" ry="14"/><ellipse cx="540" cy="554" rx="16" ry="11" fill="#6fae7e"/>
            <ellipse cx="930" cy="470" rx="22" ry="13"/><ellipse cx="948" cy="464" rx="15" ry="10" fill="#6fae7e"/>
          </g>
          <!-- Гүлдер (желпіумен) -->
          ${[[210,560,'#ff8fa3'],[255,585,'#ffd166'],[430,580,'#c39bd3'],[590,545,'#ff8fa3'],[660,585,'#ffd166'],[820,540,'#c39bd3'],[150,600,'#ffd166'],[360,600,'#ff8fa3']].map(f => `
            <g class="flower-sway" transform="translate(${f[0]},${f[1]})">
              <line x1="0" y1="0" x2="0" y2="-16" stroke="#4e8b5c" stroke-width="2.6"/>
              <circle cx="0" cy="-21" r="4.4" fill="${f[2]}"/>
              <circle cx="-5.4" cy="-17" r="3.4" fill="${f[2]}"/><circle cx="5.4" cy="-17" r="3.4" fill="${f[2]}"/>
              <circle cx="-3.4" cy="-11" r="3.4" fill="${f[2]}"/><circle cx="3.4" cy="-11" r="3.4" fill="${f[2]}"/>
              <circle cx="0" cy="-16" r="3" fill="#fff3b0"/>
            </g>`).join('')}
          <!-- Қызғалдақтар мен шокейліктар -->
          <g transform="translate(128,488)">
            <rect x="-3" y="0" width="6" height="12" rx="3" fill="#e8e3d8"/>
            <path d="M -10 2 Q 0 -8 10 2 z" fill="#d95f4a"/>
            <circle cx="-2.6" cy="0" r="1.4" fill="#fff"/><circle cx="2.6" cy="0" r="1.4" fill="#fff"/>
          </g>
          <g transform="translate(64,548)">
            <rect x="-3" y="0" width="6" height="11" rx="3" fill="#e8e3d8"/>
            <path d="M -9 2 Q 0 -7 9 2 z" fill="#c94f8c"/>
          </g>
          <!-- Шөп бөктерлері -->
          ${[[180,540],[400,555],[700,560],[880,470],[300,555],[760,520]].map(g => `
            <g transform="translate(${g[0]},${g[1]})" stroke="#4e8b5c" stroke-width="2.4" stroke-linecap="round">
              <path d="M0 0 Q -4 -10 -8 -12" fill="none"/><path d="M0 0 Q 0 -12 0 -15" fill="none"/><path d="M0 0 Q 4 -10 8 -12" fill="none"/>
            </g>`).join('')}
          <!-- Көбелектер -->
          <g class="butterfly" transform="translate(455,320)">
            <ellipse cx="-5" cy="0" rx="5.4" ry="8" fill="#ffb3c6" transform="rotate(-24)"/>
            <ellipse cx="5" cy="0" rx="5.4" ry="8" fill="#ffb3c6" transform="rotate(24)"/>
            <line x1="0" y1="-7" x2="0" y2="7" stroke="#7a4a5a" stroke-width="2.2" stroke-linecap="round"/>
          </g>
          <g class="butterfly bf2" transform="translate(235,380)">
            <ellipse cx="-5" cy="0" rx="5" ry="7.4" fill="#a8d8f0" transform="rotate(-24)"/>
            <ellipse cx="5" cy="0" rx="5" ry="7.4" fill="#a8d8f0" transform="rotate(24)"/>
            <line x1="0" y1="-6" x2="0" y2="6" stroke="#4a6a7a" stroke-width="2.2" stroke-linecap="round"/>
          </g>
        </g>
        <!-- Klocal stations -->
        ${stops.map((s, i) => stationSvg(s, i)).join('')}
        <!-- Батыр (аюша) ағымдық станцияда -->
        ${(function () {
          const nowIdx = stops.findIndex(s => s.state === 'now');
          if (nowIdx < 0) return '';
          const p = pts[nowIdx];
          return `<g class="bob"><image href="${A('1f43b')}" x="${p.x - 60}" y="${p.y - 30}" width="34" height="34"/></g>`;
        })()}
      </svg>
    </div>
    <div class="map-legend">
      <span class="lg">${pic('1f43b', '🐻')} Сен мұндасың: <b>${esc(curStop.place)}</b></span>
      <span class="lg"><span style="width:26px;height:4px;background:#e8a13c;border-radius:2px;display:inline-block"></span> Өтілген жол</span>
      <span class="lg"><span style="width:26px;height:4px;background:rgba(122,92,62,.4);border-radius:2px;display:inline-block"></span> Алдағы жол</span>
    </div>
    <div style="text-align:center;margin-top:18px">
      <button class="ctl-btn primary" id="map-start">${pic(MODULES[r.steps[r.current]].cp, MODULES[r.steps[r.current]].emoji)} Бастау: ${MODULES[r.steps[r.current]].name}</button>
    </div>`);

  /* Жолдың өтілген бөлігін анимациямен салу */
  const prog = $('#route-progress');
  const full = $('#fantasy-map').querySelector('path[stroke-dasharray="0 10000"]');
  const totalLen = full.getTotalLength();
  const segLen = totalLen / (pts.length - 1);
  const shownLen = Math.min(progressIdx, pts.length - 1) * segLen;
  full.style.strokeDasharray = `${totalLen} ${totalLen}`;
  full.style.strokeDashoffset = totalLen - shownLen;
  full.style.transition = 'stroke-dashoffset 1.2s ease';

  $('#map-start').onclick = () => startTask(r.steps[r.current]);
  document.querySelectorAll('.map-station').forEach(g => {
    const launch = () => {
      const id = g.dataset.id;
      const st = g.dataset.state;
      if (st === 'future') { speak('map_future'); toast('Алдымен ағымдағы станцияны аяқта'); return; }
      startTask(id);
    };
    g.addEventListener('click', launch);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); launch(); } });
  });
  speak('map_s' + (r.current + 1));
}

/* ---------- Жетістіктер ---------- */
const BADGES = [
  { id: 'first',   cp: '1f31f', emoji: '🌟', name: 'Алғашқы қадам',  test: n => n >= 1 },
  { id: 'five',    cp: '2b50',  emoji: '⭐', name: '5 жұлдыз',       test: n => n >= 5 },
  { id: 'fifteen', cp: '1f31f', emoji: '🌠', name: '15 жұлдыз',      test: n => n >= 15 },
  { id: 'thirty',  cp: '1f4a5', emoji: '🎇', name: '30 жұлдыз',      test: n => n >= 30 },
  { id: 'pairs',   cp: '1f9e9', emoji: '🧩', name: 'Жұптар табылды', test: (n, c) => records.some(x => x.child === c && x.task === 'pairs') },
  { id: 'all',     cp: '1f3c6', emoji: '🏆', name: 'Барлық модуль',  test: (n, c) => DEFAULT_ROUTE.every(t => records.some(x => x.child === c && x.task === t)) }
];
function renderSuccess() {
  const n = starTotal();
  const doneCount = new Set(records.filter(x => x.child === state.child).map(x => x.task)).size;
  const badges = BADGES.map(b => {
    const earned = b.test(n, state.child);
    return `<div class="badge ${earned ? 'earned' : 'locked'}"><div class="b-ico">${pic(b.cp, b.emoji)}</div><div class="b-name">${b.name}</div></div>`;
  }).join('');
  main.innerHTML = screenShell('Жетістіктерім', 'Жеке прогресім — басқалармен салыстырмаймын', `
    <div class="success-hero">
      <div style="font-size:20px;font-weight:800;color:var(--ink-soft)">Менің жұлдыздарым</div>
      <div class="big-stars">★ ${n}</div>
      <div style="color:var(--ink-soft);font-weight:700">Орындалған тапсырмалар: ${records.filter(x => x.child === state.child).length} · Ашылған модульдер: ${doneCount} / 5</div>
    </div>
    <div class="badge-row">${badges}</div>`);
}

/* ---------- Көмек ---------- */
function renderHelp() {
  main.innerHTML = screenShell('Көмек', 'Тақырыпты басса — дауыспен оқылады', `
    <div class="help-card">
      <h3 style="cursor:pointer" data-say="help_1">🔊 Тапсырма қиын болса</h3>
      <p>«Кеңес» батырмасын бас — дұрыс элемент жыпылықтайды. Кеңес қате деп есептелмейді.</p>
      <h3 style="cursor:pointer" data-say="help_2">🔊 Үзіліс керек болса</h3>
      <p>«Демалыс» батырмасын бас. Бұны әрқашан істеуге болады — пауза қате емес.</p>
      <h3 style="cursor:pointer" data-say="help_3">🔊 Үлкен көмек керек болса</h3>
      <p>Тәрбиешіні шақыр — ол жақында. «Не керек, таңда» тапсырмасында «Көмек керек» карточкасы бар.</p>
      <h3 style="cursor:pointer" data-say="help_4">🔊 Тапсырманы тыңдау</h3>
      <p>Нұсқаудан кейінгі көк динамик батырмасын бас — ол нұсқауды дауыспен оқып береді.</p>
      <div style="margin-top:22px"><button class="ctl-btn" id="help-rest">${ICO.back} Демалысқа өту</button></div>
    </div>`);
  document.querySelectorAll('[data-say]').forEach(h => h.onclick = () => speak(h.dataset.say));
  $('#help-rest').onclick = () => go('rest');
}

/* ---------- Демалыс ---------- */
function renderRest() {
  main.innerHTML = screenShell('Демалыс', 'Үзіліс — бұл дұрыс. Ешқандай қате жоқ.', `
    <div class="breath-wrap">
      <div class="breath-circle">Тыныс ал…<br>және шығар</div>
      <p style="max-width:420px;color:var(--ink-soft);font-weight:700;font-size:19px">
        Шеңберге қара. Үлкейгенде — тыныс ал. Кішірейгенде — баяу тынысты шығар.</p>
      <button class="ctl-btn primary" id="rest-back">Қайту ${ICO.next}</button>
    </div>`);
  speak('rest_intro');
  $('#rest-back').onclick = () => go('home');
}

/* ---------- Менің нәтижем (сабақ қорытындысы) ---------- */
function renderSessionAnalysis() {
  const mine = records.filter(x => x.child === state.child);
  const earned = starTotal() - (state.starsAtSessionStart || 0);
  const evals = mine.filter(x => x.hasRight);
  const acc = evals.length ? Math.round(evals.reduce((a, x) => a + x.accuracy, 0) / evals.length) : null;
  const ind = evals.length ? Math.round(evals.reduce((a, x) => a + x.independence, 0) / evals.length) : null;
  const comms = mine.filter(x => !x.hasRight);
  main.innerHTML = screenShell('Менің нәтижем', 'Сабақтарымның қорытындысы', `
    <div class="stat-grid">
      <div class="stat-card"><div class="s-val">★ ${starTotal()}</div><div class="s-lbl">барлық жұлдыз</div></div>
      <div class="stat-card"><div class="s-val">+${Math.max(0, earned)}</div><div class="s-lbl">бүгін жиналды</div></div>
      <div class="stat-card"><div class="s-val">${mine.length}</div><div class="s-lbl">орындалған тапсырма</div></div>
      <div class="stat-card"><div class="s-val">${acc === null ? '—' : acc + '%'}</div><div class="s-lbl">орташа дәлдік</div></div>
      <div class="stat-card"><div class="s-val">${ind === null ? '—' : ind + '%'}</div><div class="s-lbl">өз бетіншелік</div></div>
    </div>
    ${comms.length ? `<div class="reco-box"><b>Сенің хабарламаларың 💬</b>Сен сұрауды үйрендің: ${comms.map(c => esc(c.comment || 'хабарлама')).join('; ')}. Бұл — маңызды дағды!</div>` : ''}
    <div class="reco-box"><b>Жарайсың! 🌱</b>Сен өз қарқыныңмен сабақ өттің. Әр дұрыс жауапқа — жұлдыз.</div>
    <div style="margin-top:22px;display:flex;gap:12px;flex-wrap:wrap">
      <button class="ctl-btn primary" id="an-start">Сабақты жалғастыру ${ICO.next}</button>
      <button class="ctl-btn" id="an-rest">${ICO.back} Демалыс</button>
    </div>`);
  $('#an-start').onclick = () => { const r = routeOf(state.child); startTask(r.steps[r.current]); };
  $('#an-rest').onclick = () => go('rest');
}

/* =========================================================
   ТАПСЫРМАЛАР — ортақ қозғалтқыш
   ========================================================= */
function newSession(taskId) {
  return {
    taskId, started: Date.now(), attempts: 1, errors: 0, hints: 0,
    correct: 0, total: 0, hintActive: false, answeredWithHint: 0,
    independent: 0, done: false, starsEarned: 0,
    streak: 0, maxStreak: 0, flags: []
  };
}
function startTask(taskId, keepAttempts) {
  const prev = state.session && state.session.taskId === taskId ? state.session : null;
  state.session = newSession(taskId);
  if (keepAttempts && prev) state.session.attempts = prev.attempts + 1;
  go('task');
  if (settings.autoSpeak) speak('instr_' + taskId);
  else if (keepAttempts) speakSeq(['mod_' + taskId, 'fb_try']);
}
const INSTR_KEY = { pairs: 'instr_pairs', groups: 'instr_groups', instruct: 'instr_instruct', order: 'instr_order', need: 'instr_need' };
function taskInstructionText(taskId) { return PHRASES[INSTR_KEY[taskId]] || ''; }

function sessionHit() {
  const s = state.session;
  s.correct++;
  s.streak = 0;
  if (s.hintActive) s.answeredWithHint++; else s.independent++;
  s.hintActive = false;
  s.starsEarned++;
  addStars(1);
  pulseStars();
}
/* Қатені бала КӨРМЕЙДІ — тек тіркеліп, педагогқа шығады.
   2,3,4… рет қатар қателескенде педагогқа сигнал жасалады. */
function sessionMiss() {
  const s = state.session;
  s.errors++;
  s.streak++;
  s.maxStreak = Math.max(s.maxStreak, s.streak);
  if (s.streak >= 2 && !s.flags.includes(s.streak)) s.flags.push(s.streak);
}
function useHint() {
  const s = state.session;
  s.hints++; s.hintActive = true;
  toast('Кеңес көрсетілді — бұл қате емес');
}

function completeTask(extra) {
  const s = state.session;
  if (s.done) return;
  s.done = true;
  const timeSec = Math.round((Date.now() - s.started) / 1000);
  const independence = s.total ? Math.round(((s.independent || 0) / s.total) * 100) : 100;
  const accuracy = s.total ? Math.round((s.correct / s.total) * 100) : 100;
  const m = MODULES[s.taskId];
  const rec = {
    id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    child: state.child, date: Date.now(), task: s.taskId, taskName: m.name,
    total: s.total, correct: s.correct, errors: s.errors, timeSec,
    attempts: s.attempts, hints: s.hints, independence, accuracy,
    hasRight: m.hasRight,
    maxStreak: s.maxStreak, flags: s.flags.slice(),
    comment: extra && extra.comment ? extra.comment : ''
  };
  records.push(rec);
  const r = routeOf(state.child);
  const idx = r.steps.indexOf(s.taskId);
  if (idx === r.current && r.current < r.steps.length - 1) r.current++;
  saveAll();

  /* Тырыс таңдау: оверлейсіз, тікелей өту */
  if (extra && extra.quiet) {
    if (extra.then) setTimeout(() => { if (state.session && state.session.done) go(extra.then); }, 600);
    return;
  }

  const fb = $('#feedback');
  fb.innerHTML = `<div class="fb-card ok">
      <div class="fb-ico">${pic('1f3c6', '🏆')}</div>
      <div class="fb-text">Тапсырма бітті!</div>
      <div class="fb-sub">${esc(m.name)} · Дұрыс: ${s.correct} / ${s.total} · Уақыт: ${fmtTime(timeSec)} · Кеңес: ${s.hints}</div>
      <div class="fb-stars">${s.starsEarned > 0 ? Array.from({ length: Math.min(s.starsEarned, 6) }, (_, i) => `<span class="st" style="animation-delay:${i * 0.12}s">★</span>`).join('') : `<span class="st">${pic('1f4ac', '💬')}</span>`}</div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <button class="ctl-btn primary" id="fb-next">Келесі ${ICO.next}</button>
        <button class="ctl-btn" id="fb-repeat">${ICO.repeat} Қайталау</button>
        <button class="ctl-btn" id="fb-home">${ICO.home} Басты бет</button>
      </div>
    </div>`;
  fb.classList.add('show');
  // жұлдыз жарылысы
  const r2 = fb.getBoundingClientRect();
  starBurst(r2.left + r2.width / 2, r2.top + 90, 10);
  speak('fb_complete_' + Math.min(s.starsEarned, 6));
  $('#fb-next').onclick = () => { fb.classList.remove('show'); const rr = routeOf(state.child); startTask(rr.steps[rr.current]); };
  $('#fb-repeat').onclick = () => { fb.classList.remove('show'); startTask(s.taskId, true); };
  $('#fb-home').onclick = () => { fb.classList.remove('show'); go('home'); };
}

/* ---------- Тапсырма экраны ---------- */
const HINTS = {};
const RENDERERS = {};

function renderTask() {
  const s = state.session;
  const m = MODULES[s.taskId];
  main.innerHTML = screenShell(`${pic(m.cp, m.emoji)} ${m.name}`, '', `
    <div class="task-shell">
      <div class="instruction-row">
        <div id="instruction">${taskInstructionText(s.taskId)}</div>
        <button class="speak-btn" id="speak-inst" title="Нұсқауды тыңдау" aria-label="Тыңдау">${ICO.speaker}</button>
      </div>
      <div class="task-area" id="area"></div>
      <div class="task-controls">
        <button class="ctl-btn" id="t-hint">${pic('1f4a1', '💡')} Кеңес</button>
        <button class="ctl-btn" id="t-repeat">${ICO.repeat} Қайталау</button>
        <button class="ctl-btn" id="t-rest">${pic('1f319', '🌙')} Демалыс</button>
        <button class="ctl-btn primary" id="t-done">${ICO.check} Дайын</button>
      </div>
    </div>`);
  $('#speak-inst').onclick = () => speak('instr_' + s.taskId);
  $('#t-hint').onclick = () => { useHint(); HINTS[s.taskId] && HINTS[s.taskId](); };
  $('#t-repeat').onclick = () => startTask(s.taskId, true);
  $('#t-rest').onclick = () => go('rest');
  $('#t-done').onclick = () => {
    if (s.done) return;
    if (MODULES[s.taskId].hasRight && s.correct < s.total) {
      showFeedback('try', 'Тапсырма әлі бітпеді', 'Жалғастыра беруге немесе «Қайталау» батырмасын басуға болады');
      return;
    }
    completeTask();
  };
  RENDERERS[s.taskId]($('#area'));
}

function cardHtml(item, name) {
  return `<span class="p-emoji">${pic(item.cp, item.e)}</span>${name ? `<span class="p-name">${esc(name)}</span>` : ''}`;
}
function speakCp(cp) { speak('name_' + cp); }

/* =========================================================
   МОДУЛЬ 1. ЖҰПТЫ ТАП
   ========================================================= */
const PAIR_SETS = [
  [{ cp: '1f436', e: '🐶' }, { cp: '1f431', e: '🐱' }, { cp: '1f430', e: '🐰' }, { cp: '1f43b', e: '🐻' }],
  [{ cp: '1f34e', e: '🍎' }, { cp: '1f34c', e: '🍌' }, { cp: '1f347', e: '🍇' }, { cp: '1f34a', e: '🍊' }],
  [{ cp: '1f697', e: '🚗' }, { cp: '2708', e: '✈️' }, { cp: '1f686', e: '🚂' }, { cp: '1f680', e: '🚀' }]
];
RENDERERS.pairs = function (area) {
  const s = state.session;
  const set = PAIR_SETS[Math.floor(Math.random() * PAIR_SETS.length)];
  const deck = set.concat(set).map((it, i) => ({ ...it, i })).sort(() => Math.random() - 0.5);
  s.total = set.length;
  let open = [], lock = false, found = 0;

  deck.forEach(card => {
    const c = el('button', 'p-card face-down flip-scene',
      `<span class="card-face card-front">${cardHtml(card)}</span>
       <span class="card-face card-back"><span>${pic('1f31f', '✨')}</span></span>`);
    c.dataset.cp = card.cp;
    c.setAttribute('aria-label', NAMES[card.cp] || 'карточка');
    c.onclick = () => {
      if (lock || c.classList.contains('found') || c.classList.contains('selected')) return;
      speakCp(card.cp);
      c.classList.remove('face-down'); c.classList.add('selected');
      open.push(c);
      if (open.length === 2) {
        lock = true;
        const [a, b] = open;
        if (a.dataset.cp === b.dataset.cp) {
          setTimeout(() => {
            a.classList.replace('selected', 'found'); b.classList.replace('selected', 'found');
            a.classList.add('pop'); b.classList.add('pop');
            sessionHit(); found++;
            speak('fb_correct');
            open = []; lock = false;
            if (found === s.total) setTimeout(() => completeTask(), 600);
          }, 450);
        } else {
          /* Қате жасырын: карточка тыныш жабылады, баланың өзі көрмейді */
          setTimeout(() => {
            sessionMiss();
            [a, b].forEach(x => { x.classList.remove('selected'); x.classList.add('face-down'); });
            open = []; lock = false;
          }, 850);
        }
      }
    };
    area.appendChild(c);
  });

  HINTS.pairs = () => {
    const down = [...area.querySelectorAll('.p-card.face-down')];
    if (down.length < 2) return;
    const cp = down[0].dataset.cp;
    const two = down.filter(c => c.dataset.cp === cp).slice(0, 2);
    two.forEach(c => c.classList.add('hintflash'));
    speak('hint_pairs');
    setTimeout(() => two.forEach(c => c.classList.remove('hintflash')), 2200);
  };
};

/* =========================================================
   МОДУЛЬ 2. ТОПТАРҒА БӨЛ
   ========================================================= */
const GROUP_SETS = [
  { a: { name: 'Жемістер', cp: '1f34e', items: [{ cp: '1f34e', e: '🍎' }, { cp: '1f34c', e: '🍌' }, { cp: '1f347', e: '🍇' }] },
    b: { name: 'Көкөністер', cp: '1f955', items: [{ cp: '1f955', e: '🥕' }, { cp: '1f954', e: '🥔' }, { cp: '1f345', e: '🍅' }] } },
  { a: { name: 'Үй жануарлары', cp: '1f431', items: [{ cp: '1f431', e: '🐱' }, { cp: '1f436', e: '🐶' }, { cp: '1f430', e: '🐰' }] },
    b: { name: 'Жабайы жануарлар', cp: '1f43b', items: [{ cp: '1f43b', e: '🐻' }, { cp: '1f98a', e: '🦊' }, { cp: '1f43a', e: '🐺' }] } }
];
RENDERERS.groups = function (area) {
  const s = state.session;
  const set = GROUP_SETS[Math.floor(Math.random() * GROUP_SETS.length)];
  const all = [
    ...set.a.items.map(it => ({ ...it, g: 'a' })),
    ...set.b.items.map(it => ({ ...it, g: 'b' }))
  ].sort(() => Math.random() - 0.5);
  s.total = all.length;
  let selected = null, placed = 0;
  const zones = {};

  [['a', set.a], ['b', set.b]].forEach(([key, g]) => {
    const z = el('div', 'drop-zone',
      `<div class="zone-emoji">${pic(g.cp, g.e || '🧺')}</div><div class="zone-title">${g.name}</div><div class="zone-items"></div>`);
    z.dataset.g = key;
    z.onclick = () => {
      if (!selected) { speak('hint_pick_first'); return; }
      const item = selected;
      if (item.dataset.g === key) {
        z.classList.add('good');
        setTimeout(() => z.classList.remove('good'), 800);
        z.querySelector('.zone-items').appendChild(item);
        item.classList.remove('selected'); item.style.pointerEvents = 'none';
        speak('fb_correct');
        sessionHit(); placed++; selected = null;
        if (placed === s.total) setTimeout(() => completeTask(), 700);
      } else {
        /* Қате жасырын: зат тыныш қайта оралады */
        item.classList.remove('selected');
        sessionMiss(); selected = null;
      }
    };
    z.ondragover = ev => { ev.preventDefault(); z.classList.add('over'); };
    z.ondragleave = () => z.classList.remove('over');
    z.ondrop = ev => { ev.preventDefault(); z.classList.remove('over'); if (selected) z.click(); };
    area.appendChild(z);
    zones[key] = z;
  });

  const tray = el('div', '', '');
  tray.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;justify-content:center;width:100%;margin-bottom:16px';
  all.forEach(it => {
    const c = el('button', 'p-card', cardHtml(it));
    c.dataset.cp = it.cp; c.dataset.g = it.g;
    c.draggable = true;
    c.setAttribute('aria-label', NAMES[it.cp] || 'зат');
    c.onclick = () => {
      if (c.style.pointerEvents === 'none') return;
      tray.querySelectorAll('.p-card.selected').forEach(x => x.classList.remove('selected'));
      c.classList.add('selected'); selected = c;
      speakCp(it.cp);
    };
    c.ondragstart = () => { selected = c; c.classList.add('selected'); };
    tray.appendChild(c);
  });
  area.appendChild(tray);

  HINTS.groups = () => {
    const left = [...tray.querySelectorAll('.p-card')].filter(c => c.style.pointerEvents !== 'none');
    if (!left.length) return;
    const c = left[Math.floor(Math.random() * left.length)];
    c.classList.add('hintflash');
    zones[c.dataset.g].classList.add('over');
    speakSeq(['name_' + c.dataset.cp, 'hint_groups_tail']);
    setTimeout(() => { c.classList.remove('hintflash'); zones[c.dataset.g].classList.remove('over'); }, 2200);
  };
};

/* =========================================================
   МОДУЛЬ 3. НҰСҚАУДЫ ОРЫНДА
   ========================================================= */
const INSTRUCT_STEPS = [
  { text: 'Қызыл допты себетке сал.', speakKey: 'step_i1',
    objects: [{ cp: '1f534', e: '🔴', ok: true }, { cp: '1f535', e: '🔵', ok: false }, { cp: '1fa86', e: '🪆', ok: false }],
    target: { cp: '1f9fa', e: '🧺', name: 'себет' } },
  { text: 'Кітапты стол үстіне қой.', speakKey: 'step_i2',
    objects: [{ cp: '1f4d5', e: '📕', ok: true }, { cp: '1f9f8', e: '🧸', ok: false }, { cp: '270f', e: '✏️', ok: false }],
    target: { cp: '1fa91', e: '🪑', name: 'стол' } },
  { text: 'Алманы ыдысқа сал.', speakKey: 'step_i3',
    objects: [{ cp: '1f34e', e: '🍎', ok: true }, { cp: '1f34c', e: '🍌', ok: false }, { cp: '1f95b', e: '🥛', ok: false }],
    target: { cp: '1f37d', e: '🍽️', name: 'ыдыс' } }
];
RENDERERS.instruct = function (area) {
  const s = state.session;
  s.total = INSTRUCT_STEPS.length;
  let step = 0;

  function renderStep() {
    const st = INSTRUCT_STEPS[step];
    $('#instruction').textContent = st.text;
    area.innerHTML = '';
    const target = el('div', 'drop-zone',
      `<div class="zone-emoji">${pic(st.target.cp, st.target.e)}</div><div class="zone-title">${st.target.name}</div><div class="zone-items" id="targ-items"></div>`);
    target.style.minHeight = '180px';
    area.appendChild(target);
    const row = el('div', '', '');
    row.style.cssText = 'display:flex;gap:16px;flex-wrap:wrap;justify-content:center;align-items:center';
    st.objects.forEach(o => {
      const c = el('button', 'p-card', cardHtml(o, NAMES[o.cp]));
      c.dataset.cp = o.cp;
      c.setAttribute('aria-label', NAMES[o.cp] || 'зат');
      c.onclick = () => {
        if (o.ok) {
          c.style.pointerEvents = 'none';
          c.classList.add('pop');
          target.querySelector('#targ-items').appendChild(c);
          c.classList.remove('selected'); c.style.width = '80px'; c.style.height = '80px';
          speakSeq(['fb_correct', st.speakKey]);
          sessionHit();
          step++;
          if (step >= INSTRUCT_STEPS.length) setTimeout(() => completeTask(), 700);
          else setTimeout(renderStep, 1400);
        } else {
          /* Қате жасырын: ешқандай белгі жоқ, тек тіркеледі */
          sessionMiss();
        }
      };
      row.appendChild(c);
    });
    area.appendChild(row);
    if (settings.autoSpeak) speak(st.speakKey);
  }
  renderStep();

  HINTS.instruct = () => {
    const st = INSTRUCT_STEPS[step];
    if (!st) return;
    const right = [...area.querySelectorAll('.p-card')].find(c => {
      const o = st.objects.find(x => x.cp === c.dataset.cp);
      return o && o.ok;
    });
    if (right) {
      right.classList.add('hintflash');
      speak('hint_instruct');
      setTimeout(() => right.classList.remove('hintflash'), 2200);
    }
  };
};

/* =========================================================
   МОДУЛЬ 4. АЛДЫМЕН НЕ, КЕЙІН НЕ?
   ========================================================= */
const ORDER_SETS = [
  [{ cp: '1f6cf', e: '🛏️', n: 'оянып кетті' }, { cp: '1faa5', e: '🪥', n: 'тісін тазалады' }, { cp: '1f455', e: '👕', n: 'киінді' }, { cp: '1f373', e: '🍳', n: 'таңғы ас ішті' }],
  [{ cp: '1f4d5', e: '📕', n: 'кітап алды' }, { cp: '1fa91', e: '🪑', n: 'столға отырды' }, { cp: '1f4d6', e: '📖', n: 'оқыды' }, { cp: '1f4da', e: '📚', n: 'кітаптарын жинастырды' }]
];
RENDERERS.order = function (area) {
  const s = state.session;
  const seq = ORDER_SETS[Math.floor(Math.random() * ORDER_SETS.length)];
  s.total = seq.length;
  let next = 0;
  const shuffled = seq.map((x, i) => ({ ...x, i })).sort(() => Math.random() - 0.5);

  const row = el('div', '', '');
  row.style.cssText = 'display:flex;gap:16px;flex-wrap:wrap;justify-content:center';
  shuffled.forEach(item => {
    const num = el('span', '', '');
    num.style.cssText = 'position:absolute;top:6px;left:10px;font-weight:900;font-size:20px;color:var(--ok);display:none';
    const c = el('button', 'p-card', cardHtml(item, item.n));
    c.style.position = 'relative';
    c.appendChild(num);
    c.setAttribute('aria-label', item.n);
    c.onclick = () => {
      if (c.classList.contains('locked')) return;
      if (item.i === next) {
        c.classList.add('locked', 'pop');
        num.textContent = next + 1; num.style.display = 'block';
        speakSeq(['fb_correct', 'name_' + item.cp]);
        sessionHit(); next++;
        if (next === seq.length) setTimeout(() => completeTask(), 700);
      } else {
        /* Қате жасырын */
        sessionMiss();
      }
    };
    row.appendChild(c);
  });
  area.appendChild(row);

  HINTS.order = () => {
    const need = shuffled.find(x => x.i === next);
    if (!need) return;
    const card = [...row.children].find(c => c.getAttribute('aria-label') === need.n);
    if (card) {
      card.classList.add('hintflash');
      speakSeq(['hint_alymen', 'name_' + need.cp]);
      setTimeout(() => card.classList.remove('hintflash'), 2200);
    }
  };
};

/* =========================================================
   МОДУЛЬ 5. НЕ КЕРЕК, ТАҢДА (функционалды коммуникация)
   ========================================================= */
const NEED_CARDS = [
  { id: 'help', cp: '1f64b', e: '🙋', name: 'Көмек керек',    comment: 'Көмек сұрау' },
  { id: 'more', cp: '2795',  e: '➕', name: 'Тағы бір рет',   comment: 'Жалғастыру сұрауы' },
  { id: 'rest', cp: '1f319', e: '🌙', name: 'Демалғым келеді', comment: 'Үзіліс сұрауы' },
  { id: 'done', cp: '2705',  e: '✅', name: 'Бітті',          comment: 'Аяқтау туралы хабарлама' }
];
RENDERERS.need = function (area) {
  const s = state.session;
  s.total = 1;
  const row = el('div', '', '');
  row.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px;width:100%;max-width:760px';
  NEED_CARDS.forEach(card => {
    const c = el('button', 'p-card',
      `<span class="p-emoji">${pic(card.cp, card.e)}</span><span class="p-name" style="font-size:19px">${card.name}</span>`);
    c.style.height = '170px'; c.style.width = '100%';
    c.setAttribute('aria-label', card.name);
    c.onclick = () => {
      row.querySelectorAll('.p-card').forEach(x => x.classList.remove('selected'));
      c.classList.add('selected');
      speak('name_' + card.cp);
      setTimeout(() => {
        s.correct = 1; s.starsEarned = 1; addStars(1);
        if (card.id === 'rest') completeTask({ comment: card.comment, quiet: true, then: 'rest' });
        else completeTask({ comment: card.comment });
      }, 700);
    };
    row.appendChild(c);
  });
  area.appendChild(row);
  HINTS.need = () => { speak('hint_need'); };
};

/* =========================================================
   ПЕДАГОГ ТАҚТАСЫ
   ========================================================= */
let teacherTab = 'analytics';
let tFilter = { child: 'all', task: 'all', from: '', to: '' };

function renderTeacher() {
  const tabs = [
    ['analytics', '📊 Баланың талдауы'],
    ['table', '📋 Журнал'],
    ['obs', '👀 Бақылаулар'],
    ['route', '🗺️ Жолдар'],
    ['data', '💾 Мәліметтер']
  ];
  main.innerHTML = `
    <section class="screen active">
      <h2 class="screen-title">Педагог тақтасы</h2>
      <p class="screen-sub">Оқу деректерінің талдауы. Жол туралы шешімді сіз қабылдайсыз — қосымша тек ұсынады.</p>
      <div class="teacher-tabs">
        ${tabs.map(([id, name]) => `<button class="t-tab ${teacherTab === id ? 'active' : ''}" data-tab="${id}">${name}</button>`).join('')}
        <span style="flex:1"></span>
        <button class="small-btn ghost no-print" id="t-pin">Кіру кодын өзгерту</button>
        <button class="small-btn ghost" id="t-exit">Шығу</button>
      </div>
      <div id="t-body"></div>
    </section>`;
  document.querySelectorAll('.t-tab').forEach(b => b.onclick = () => { teacherTab = b.dataset.tab; renderTeacher(); });
  $('#t-exit').onclick = () => go('profile');
  $('#t-pin').onclick = () => {
    const p = prompt('Жаңа кіру коды (тек сандар, кемінде 4 таңба):', settings.teacherPin);
    if (p && /^\d{4,}$/.test(p)) { settings.teacherPin = p; saveAll(); toast('Кіру коды жаңартылды'); }
    else if (p !== null) toast('Код кемінде 4 саннан тұруы керек');
  };
  const body = $('#t-body');
  if (teacherTab === 'analytics') renderTAnalytics(body);
  if (teacherTab === 'table') renderTTable(body);
  if (teacherTab === 'obs') renderTObs(body);
  if (teacherTab === 'route') renderTRoute(body);
  if (teacherTab === 'data') renderTData(body);
}

function childOptions(sel) {
  return `<option value="all">Барлық балалар</option>` +
    children.map(c => `<option value="${esc(c.code)}" ${sel === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
function taskOptions(sel) {
  return `<option value="all">Барлығы</option>` +
    Object.entries(MODULES).map(([id, m]) => `<option value="${id}" ${sel === id ? 'selected' : ''}>${m.name}</option>`).join('');
}

function filteredRecords() {
  return records.filter(r => {
    if (tFilter.child !== 'all' && r.child !== tFilter.child) return false;
    if (tFilter.task !== 'all' && r.task !== tFilter.task) return false;
    const d = new Date(r.date);
    if (tFilter.from && d < new Date(tFilter.from + 'T00:00:00')) return false;
    if (tFilter.to && d > new Date(tFilter.to + 'T23:59:59')) return false;
    return true;
  }).sort((a, b) => a.date - b.date);
}

function filterBar(withDates) {
  return `
    <div class="filters">
      <label>Бала<select id="f-child">${childOptions(tFilter.child)}</select></label>
      <label>Тапсырма түрі<select id="f-task">${taskOptions(tFilter.task)}</select></label>
      ${withDates ? `
      <label>Бастап<input type="date" id="f-from" value="${tFilter.from}"></label>
      <label>Дейін<input type="date" id="f-to" value="${tFilter.to}"></label>
      <button class="small-btn" id="f-apply">Қолдану</button>` : ''}
    </div>`;
}
function bindFilters(body, rerender, withDates) {
  $('#f-child').onchange = e => { tFilter.child = e.target.value; rerender(); };
  $('#f-task').onchange = e => { tFilter.task = e.target.value; rerender(); };
  if (withDates) $('#f-apply').onclick = () => {
    tFilter.from = $('#f-from').value; tFilter.to = $('#f-to').value; rerender();
  };
}

/* ---------- Талдау + ұсыныстар ---------- */
function renderTAnalytics(body) {
  body.innerHTML = filterBar(true) + '<div id="an-body"></div>';
  bindFilters(body, () => renderTAnalytics(body), true);

  const recs = filteredRecords();
  const an = $('#an-body');
  if (!recs.length) {
    an.innerHTML = `<div class="empty-note">Таңдалған кезеңде деректер жоқ. Бала тапсырмаларды орындаған сайын мұнда талдау пайда болады.</div>`;
    return;
  }
  const evals = recs.filter(r => r.hasRight);
  const accs = evals.map(r => r.accuracy);
  const avgAcc = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null;
  const avgTime = evals.length ? Math.round(evals.reduce((a, r) => a + r.timeSec, 0) / evals.length) : 0;
  const totalHints = recs.reduce((a, r) => a + r.hints, 0);
  const avgInd = evals.length ? Math.round(evals.reduce((a, r) => a + r.independence, 0) / evals.length) : null;
  const totalErrors = recs.reduce((a, r) => a + r.errors, 0);
  const totalAttempts = recs.reduce((a, r) => a + r.attempts, 0);

  an.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="s-val">${recs.length}</div><div class="s-lbl">орындалған тапсырма</div></div>
      <div class="stat-card"><div class="s-val">${avgAcc === null ? '—' : avgAcc + '%'}</div><div class="s-lbl">орташа дәлдік</div></div>
      <div class="stat-card"><div class="s-val">${totalErrors}</div><div class="s-lbl">барлық қателер</div></div>
      <div class="stat-card"><div class="s-val">${totalAttempts}</div><div class="s-lbl">әрекеттер (қайталаулар)</div></div>
      <div class="stat-card"><div class="s-val">${fmtTime(avgTime)}</div><div class="s-lbl">орташа уақыт</div></div>
      <div class="stat-card"><div class="s-val">${totalHints}</div><div class="s-lbl">пайдаланылған кеңес</div></div>
      <div class="stat-card"><div class="s-val">${avgInd === null ? '—' : avgInd + '%'}</div><div class="s-lbl">өз бетіншелік</div></div>
      <div class="stat-card"><div class="s-val">${recs.filter(r => (r.maxStreak || 0) >= 3).length}</div><div class="s-lbl">қиындық сигналы (3+ рет қатар қате)</div></div>
    </div>
    <h3 style="margin:22px 0 10px;font-size:20px">Орындаулар бойынша дәліктің динамикасы</h3>
    <canvas class="chart" id="chart" width="1000" height="280"></canvas>
    <div id="reco"></div>
    <div class="no-print" style="margin-top:16px">
      <button class="small-btn ghost" id="an-print">🖨️ Талдауды баспаға шығару</button>
    </div>`;
  drawChart($('#chart'), evals);
  $('#an-print').onclick = () => window.print();

  /* --- Ұсыныстар (ТЗ §10 логикасы) --- */
  const reco = [];
  const byTask = {};
  evals.forEach(r => { (byTask[r.task] = byTask[r.task] || []).push(r); });
  Object.values(byTask).forEach(list => {
    if (list.length >= 3 && list.slice(-3).every(r => r.accuracy >= 80 && r.independence >= 70)) {
      const t = list[list.length - 1].taskName;
      reco.push(['ok', `«${t}» дағдысы соңғы сабақтарда сенімді және өз бетінше орындалады.`, 'Ұсыныс: дағдыны жаңа материалмен тексеру немесе келесі деңгейді тағайындау.']);
    }
  });
  Object.entries(byTask).forEach(([tid, list]) => {
    if (list.length >= 2) {
      const last = list[list.length - 1];
      if (last.errors >= 2 && list.slice(-2).every(r => r.errors >= 1)) {
        reco.push(['warn', `«${last.taskName}» ішінде қайталанатын қателер бар (соңғы орындаулар: ${list.slice(-2).map(r => r.errors + ' қате').join(', ')}).`, 'Ұсыныс: дағдыны анық мысалмен қайталау, қатені баламен бірге талдау.']);
      }
    }
  });
  const hintRate = evals.length ? totalHints / evals.length : 0;
  if (hintRate >= 1) {
    reco.push(['warn', `Бала кеңесті жиі пайдаланады (орташа ${hintRate.toFixed(1)} / тапсырма).`, 'Ұсыныс: төмендегі кеңес статистикасын қарап, оның түрін немесе көлемін өзгерту.']);
  }
  if (accs.length >= 4) {
    const mean = accs.reduce((a, b) => a + b, 0) / accs.length;
    const spread = Math.sqrt(accs.map(a => (a - mean) ** 2).reduce((a, b) => a + b, 0) / accs.length);
    if (spread > 25) {
      reco.push(['warn', `Нәтижелер сабақтан сабаққа қатты өзгереді (шашырау ±${Math.round(spread)}%).`, 'Ұсыныс: шаршағандықты, жағдайды, мотивацияны және сенсорлық жүктемені тексеру.']);
    }
  }
  const comms = recs.filter(r => !r.hasRight);
  if (comms.length) {
    const types = {};
    comms.forEach(c => { types[c.comment] = (types[c.comment] || 0) + 1; });
    reco.push(['ok', `Функционалды коммуникация: ${Object.entries(types).map(([k, v]) => `${k} — ${v} рет`).join('; ')}.`, 'Бұлар қате емес: «демалыс»/«көмек» таңдауы коммуникация ретінде сақталады.']);
  }
  /* Баланың көрмейтіні: қатар қателер педагогқа сигнал */
  const stuck = recs.filter(r => (r.maxStreak || 0) >= 3);
  if (stuck.length) {
    const last = stuck[stuck.length - 1];
    reco.push(['warn', `${stuck.length} орындау кезінде бала 3+ рет қатар қиналған (соңғысы: «${last.taskName}», ${last.maxStreak} рет). Бала бұны көрмейді — тек сіз көресіз.`, 'Ұсыныс: сол тапсырманы жеке көрсетіп, қадамдарды бөлу; қажет болса сенсорлық үзіліс беру.']);
  }
  if (!reco.length) reco.push(['ok', 'Ұсыныс жасауға әлі дерек жеткіліксіз.', 'Баламен бірнеше сабақ өткізіңіз — жүйе келесі қадамдарды ұсынады.']);

  $('#reco').innerHTML = reco.map(([kind, title, text]) =>
    `<div class="reco-box ${kind === 'warn' ? 'warn' : ''}"><b>${title}</b>${text}</div>`).join('');
}

function drawChart(canvas, evals) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, padL = 46, padR = 16, padT = 18, padB = 34;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#f3f9fa'; ctx.fillRect(0, 0, W, H);
  const pts = evals.map((r, i) => ({ x: i, y: r.accuracy, d: r.date }));
  ctx.strokeStyle = 'rgba(34,51,59,.1)'; ctx.lineWidth = 1;
  ctx.fillStyle = '#4a616b'; ctx.font = '16px Nunito, sans-serif'; ctx.textAlign = 'right';
  for (let v = 0; v <= 100; v += 25) {
    const y = padT + (1 - v / 100) * (H - padT - padB);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(v + '%', padL - 8, y + 5);
  }
  if (!pts.length) {
    ctx.textAlign = 'center'; ctx.font = '700 18px Nunito, sans-serif';
    ctx.fillText('Бағаланатын орындаулар жоқ («Не керек, таңда» модульі бағаланбайды)', W / 2, H / 2);
    return;
  }
  const X = i => pts.length === 1 ? (padL + W - padR) / 2 : padL + i * (W - padL - padR) / (pts.length - 1);
  const Y = v => padT + (1 - v / 100) * (H - padT - padB);
  ctx.strokeStyle = '#2f6f7e'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(X(i), Y(p.y)) : ctx.moveTo(X(i), Y(p.y)));
  ctx.stroke();
  pts.forEach((p, i) => {
    ctx.fillStyle = p.y >= 70 ? '#4c9a6a' : '#d9a441';
    ctx.beginPath(); ctx.arc(X(i), Y(p.y), 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(i), Y(p.y), 4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#4a616b'; ctx.font = '13px Nunito, sans-serif'; ctx.textAlign = 'center';
  pts.forEach((p, i) => {
    if (pts.length <= 8 || i % Math.ceil(pts.length / 8) === 0)
      ctx.fillText(new Date(p.d).toLocaleDateString('kk-KZ', { day: '2-digit', month: '2-digit' }), X(i), H - 10);
  });
}

/* ---------- Журнал ---------- */
function renderTTable(body) {
  const recs = filteredRecords().slice().reverse();
  body.innerHTML = filterBar(false) +
    (recs.length ? `<div style="overflow-x:auto"><table class="t-table">
      <thead><tr>
        <th>Күні мен уақыты</th><th>Бала</th><th>Тапсырма</th><th>Дұрыс</th><th>Қателер</th>
        <th>Уақыт</th><th>Әрекеттер</th><th>Кеңес</th><th>Өз бетінше</th><th>Ескертпе</th><th></th>
      </tr></thead>
      <tbody>${recs.map(r => `<tr>
        <td>${fmtDate(r.date)}</td><td><b>${esc(childName(r.child))}</b></td><td>${esc(r.taskName)}</td>
        <td>${r.hasRight ? r.correct + ' / ' + r.total + ' (' + r.accuracy + '%)' : '<span class="tag">коммуникация</span>'}</td>
        <td>${r.errors}</td><td>${fmtTime(r.timeSec)}</td><td>${r.attempts}</td><td>${r.hints}</td>
        <td>${r.hasRight ? r.independence + '%' : '—'}</td>
        <td>${(r.maxStreak >= 2)
            ? `<span class="tag warm" title="${esc((r.flags || []).map(f => f + ' рет қатар қателесті').join(', '))}">⚠ ${r.maxStreak} рет қатар</span>`
            : ''} ${esc(r.comment || '')}</td>
        <td><button class="small-btn ghost" data-del="${r.id}" title="Жазбаны жою">✕</button></td>
      </tr>`).join('')}</tbody></table></div>`
    : `<div class="empty-note">Жазбалар әлі жоқ.</div>`);
  bindFilters(body, () => renderTTable(body), false);
  body.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (!confirm('Бұл жазбаны жою керек пе?')) return;
    records = records.filter(r => r.id !== b.dataset.del);
    saveAll(); renderTTable(body); toast('Жазба жойылды');
  });
}

/* ---------- Бақылаулар ---------- */
const OBS_FIELDS = [
  { id: 'attention',   label: 'Назар аудару',       opts: ['Назарын ұзақ ұстай алмады', 'Қысқа уақыт ұстады', 'Негізінен ұстады', 'Сенімді ұстады'] },
  { id: 'engage',      label: 'Қатысу',             opts: ['Тапсырмадан жалтарды', 'Жігерлендірумен жұмыс істеді', 'Қызығушылықпен жұмыс істеді', 'Өзі, қызығушылықпен жұмыс істеді'] },
  { id: 'emotion',     label: 'Эмоциялық күй',      opts: ['Үрейлі', 'Тұрақсыз', 'Тыныш', 'Қуанышты'] },
  { id: 'frustration', label: 'Қиындыққа реакция',  opts: ['Күшті абыржыды', 'Үлкен көмек керек болды', 'Кеңестен кейін жауап берді', 'Өзі жауап берді'] }
];
function renderTObs(body) {
  const obsState = {};
  const childSel = state.child && children.some(c => c.code === state.child) ? state.child : children[0].code;
  body.innerHTML = `
    <div class="form-grid">
      <div class="form-card">
        <h3>Жаңа бақылау</h3>
        <label style="font-weight:800;font-size:14px;color:var(--ink-soft)">Бала</label>
        <select id="obs-child" style="width:100%;margin:6px 0 14px">${children.map(c => `<option value="${esc(c.code)}" ${c.code === childSel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        ${OBS_FIELDS.map(f => `
          <div style="font-weight:800;margin-top:10px">${f.label}</div>
          <div class="rate-row" data-f="${f.id}">
            ${f.opts.map((o, i) => `<button class="rate-btn" data-i="${i}" title="${esc(o)}">${i + 1}</button>`).join('')}
          </div>
          <div style="font-size:13px;color:var(--ink-soft);font-weight:700" id="obs-lbl-${f.id}">—</div>`).join('')}
        <div style="font-weight:800;margin-top:12px">Үзіліс керек болды ма</div>
        <div class="rate-row" data-f="break">
          <button class="rate-btn" data-i="0" style="width:auto;padding:0 18px">Жоқ</button>
          <button class="rate-btn" data-i="1" style="width:auto;padding:0 18px">Иә</button>
        </div>
        <label style="font-weight:800;font-size:14px;color:var(--ink-soft)">Тәрбиешінің ескертпелері</label>
        <textarea id="obs-notes" rows="3" style="width:100%;margin-top:6px" placeholder="Мысалы: тапсырма соңына қарай шаршады, дыбыстық кеңестерге жақсы жауап берді…"></textarea>
        <div style="margin-top:14px"><button class="small-btn" id="obs-save">Бақылауды сақтау</button></div>
      </div>
      <div class="form-card">
        <h3>Бақылау тарихы</h3>
        <div id="obs-list"></div>
      </div>
    </div>`;

  OBS_FIELDS.forEach(f => {
    body.querySelector(`[data-f="${f.id}"]`).addEventListener('click', e => {
      const b = e.target.closest('.rate-btn'); if (!b) return;
      obsState[f.id] = +b.dataset.i;
      body.querySelectorAll(`[data-f="${f.id}"] .rate-btn`).forEach(x => x.classList.toggle('on', +x.dataset.i <= +b.dataset.i));
      body.querySelector(`#obs-lbl-${f.id}`).textContent = f.opts[+b.dataset.i];
    });
  });
  body.querySelector('[data-f="break"]').addEventListener('click', e => {
    const b = e.target.closest('.rate-btn'); if (!b) return;
    obsState.break = +b.dataset.i;
    body.querySelectorAll('[data-f="break"] .rate-btn').forEach(x => x.classList.toggle('on', x === b));
  });

  function refreshList() {
    const list = obsList.filter(o => o.child === $('#obs-child').value).slice().reverse();
    $('#obs-list').innerHTML = list.length ? list.map(o => `
      <div class="obs-item">
        <div class="obs-head">${fmtDate(o.date)} · <span class="tag">${esc(childName(o.child))}</span>
          ${o.break ? '<span class="tag warm">үзіліс керек болды</span>' : '<span class="tag ok">үзіліс керек болмады</span>'}</div>
        ${OBS_FIELDS.map(f => `<div><b>${f.label}:</b> ${esc(f.opts[o[f.id]] || '—')}</div>`).join('')}
        ${o.notes ? `<div style="margin-top:6px;color:var(--ink-soft)"><b>Ескертпе:</b> ${esc(o.notes)}</div>` : ''}
        <button class="small-btn ghost" data-odel="${o.id}" style="margin-top:8px">Жою</button>
      </div>`).join('') : '<div class="empty-note">Бақылаулар әлі жоқ.</div>';
    body.querySelectorAll('[data-odel]').forEach(b => b.onclick = () => {
      if (!confirm('Бақылауды жою керек пе?')) return;
      obsList = obsList.filter(o => o.id !== b.dataset.odel); saveAll(); refreshList();
    });
  }
  $('#obs-child').onchange = refreshList;
  refreshList();

  $('#obs-save').onclick = () => {
    const missing = OBS_FIELDS.filter(f => obsState[f.id] === undefined);
    if (missing.length) { toast('Баға беріңіз: ' + missing.map(f => f.label).join(', ')); return; }
    if (obsState.break === undefined) { toast('Үзіліс қажеттігін белгілеңіз'); return; }
    obsList.push({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      child: $('#obs-child').value, date: Date.now(),
      attention: obsState.attention, engage: obsState.engage, emotion: obsState.emotion,
      frustration: obsState.frustration, break: obsState.break,
      notes: $('#obs-notes').value.trim()
    });
    saveAll(); toast('Бақылау сақталды'); renderTObs(body);
  };
}

/* ---------- Жолдарды басқару ---------- */
function renderTRoute(body) {
  const childSel = state.child && children.some(c => c.code === state.child) ? state.child : children[0].code;
  body.innerHTML = `
    <label style="font-weight:800;font-size:14px;color:var(--ink-soft)">Бала</label>
    <select id="r-child" style="margin:6px 0 18px">${children.map(c => `<option value="${esc(c.code)}" ${c.code === childSel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div id="r-body"></div>`;
  const sel = $('#r-child');
  function draw() {
    const code = sel.value;
    const r = routeOf(code);
    $('#r-body').innerHTML = `
      <p style="color:var(--ink-soft);font-weight:700;margin-bottom:14px">${esc(code)} үшін тапсырмалар реті және ағымдағы қадам. Өту шешімін сіз қабылдайсыз.</p>
      <div class="route-track" style="max-width:560px">
        ${r.steps.map((id, i) => `
          <div class="route-step ${i === r.current ? 'now' : ''} ${i < r.current ? 'done' : ''}">
            <div class="route-dot">${i < r.current ? '✓' : i + 1}</div>
            <div class="route-body" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <div style="flex:1"><div class="r-name">${pic(MODULES[id].cp, MODULES[id].emoji)} ${MODULES[id].name}</div></div>
              ${i === r.current ? '<span class="tag warm">ағымдағы қадам</span>' : ''}
              ${i > 0 ? `<button class="small-btn ghost" data-up="${i}" title="Жоғары көтеру">↑</button>` : ''}
              ${i < r.steps.length - 1 ? `<button class="small-btn ghost" data-down="${i}" title="Төмен түсіру">↓</button>` : ''}
              <button class="small-btn ghost" data-set="${i}" title="Ағымды қадам ету">Ағымды ету</button>
            </div>
          </div>`).join('')}
      </div>
      <div style="margin-top:18px"><button class="small-btn" id="r-reset">Жол прогресін қалпына келтіру</button></div>`;
    $('#r-body').querySelectorAll('[data-up]').forEach(b => b.onclick = () => {
      const i = +b.dataset.up;
      [r.steps[i - 1], r.steps[i]] = [r.steps[i], r.steps[i - 1]];
      if (r.current === i) r.current = i - 1; else if (r.current === i - 1) r.current = i;
      saveAll(); draw();
    });
    $('#r-body').querySelectorAll('[data-down]').forEach(b => b.onclick = () => {
      const i = +b.dataset.down;
      [r.steps[i + 1], r.steps[i]] = [r.steps[i], r.steps[i + 1]];
      if (r.current === i) r.current = i + 1; else if (r.current === i + 1) r.current = i;
      saveAll(); draw();
    });
    $('#r-body').querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
      r.current = +b.dataset.set; saveAll(); toast('Ағымды қадам жаңартылды'); draw();
    });
    $('#r-reset').onclick = () => {
      if (!confirm(code + ' үшін жол прогресін тазалау керек пе?')) return;
      r.current = 0; saveAll(); toast('Жол қалпына келтірілді'); draw();
    };
  }
  sel.onchange = draw;
  draw();
}

/* ---------- Мәліметтер: экспорт, демо, тазалау ---------- */
function csvEsc(v) { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function renderTData(body) {
  body.innerHTML = `
    <div class="form-grid">
      <div class="form-card">
        <h3>Нәтижелерді экспорттау (CSV)</h3>
        <p style="color:var(--ink-soft);font-weight:600;margin-bottom:14px">Файл Excel мен Google Таблицада ашылады.</p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button class="small-btn" id="exp-rec">Орындаулар журналын жүктеу</button>
          <button class="small-btn" id="exp-obs">Бақылауларды жүктеу</button>
        </div>
      </div>
      <div class="form-card">
        <h3>Демонстрациялық деректер</h3>
        <p style="color:var(--ink-soft);font-weight:600;margin-bottom:14px">ASD-001 балаға талдау қалай жұмыс істейтінін көру үшін бірнеше орындау қосады.</p>
        <button class="small-btn ghost" id="demo-data">Демо-деректерді жүктеу</button>
      </div>
      <div class="form-card">
        <h3>Тазалау</h3>
        <p style="color:var(--ink-soft);font-weight:600;margin-bottom:14px">Барлық жазбалар, бақылаулар мен жұлдыздарды жою. Бала профильдері сақталады.</p>
        <button class="small-btn ghost" id="wipe-data" style="color:#9a3b3b">Барлық деректерді тазалау</button>
      </div>
    </div>`;
  $('#exp-rec').onclick = () => {
    const head = ['Бала коды', 'Күні мен уақыты', 'Тапсырма', 'Барлығы элемент', 'Дұрыстары', 'Дәлдік %', 'Қателер', 'Уақыт (сек)', 'Әрекеттер', 'Кеңестер', 'Өз бетіншелік %', 'Ескертпе'];
    const rows = records.map(r => [childName(r.child), fmtDate(r.date), r.taskName, r.total, r.correct, r.hasRight ? r.accuracy : '', r.errors, r.timeSec, r.attempts, r.hints, r.hasRight ? r.independence : '', r.comment].map(csvEsc).join(';'));
    download('mymaps_nátijeler.csv', [head.map(csvEsc).join(';')].concat(rows).join('\n'));
    toast('Журнал жүктелді');
  };
  $('#exp-obs').onclick = () => {
    const head = ['Бала коды', 'Күні мен уақыты', ...OBS_FIELDS.map(f => f.label), 'Үзіліс керек болды', 'Ескертпелер'];
    const rows = obsList.map(o => [childName(o.child), fmtDate(o.date), ...OBS_FIELDS.map(f => f.opts[o[f.id]]), o.break ? 'Иә' : 'Жоқ', o.notes].map(csvEsc).join(';'));
    download('mymaps_baqlaular.csv', [head.map(csvEsc).join(';')].concat(rows).join('\n'));
    toast('Бақылаулар жүктелді');
  };
  $('#demo-data').onclick = () => {
    if (!children.some(c => c.code === 'ASD-001')) children.push({ code: 'ASD-001' });
    const days = 8, tasks = ['pairs', 'groups', 'instruct', 'order'];
    for (let d = 0; d < days; d++) {
      const t = tasks[d % tasks.length];
      const total = t === 'pairs' ? 4 : t === 'order' ? 4 : 6;
      const ok = Math.max(0, Math.min(total, Math.round(total * (0.5 + d * 0.06) + (Math.random() * 2 - 1))));
      records.push({
        id: 'demo_' + d + '_' + t, child: 'ASD-001',
        date: Date.now() - (days - d) * 86400000,
        task: t, taskName: MODULES[t].name, total, correct: ok,
        errors: total - ok, timeSec: 90 + Math.round(Math.random() * 120),
        attempts: 1, hints: d < 4 ? 1 + (d % 2) : (d % 3 === 0 ? 1 : 0),
        independence: Math.round(ok / total * (d < 4 ? 50 : 85)),
        accuracy: Math.round(ok / total * 100), hasRight: true, comment: ''
      });
    }
    saveAll(); toast('Демо-деректер жүктелді — «Баланың талдауы» бөлімін ашыңыз');
  };
  $('#wipe-data').onclick = () => {
    if (!confirm('БАРЛЫҚ жазбалар, бақылаулар мен жұлдыздар жойылады. Сенімдісіз бе?')) return;
    records = []; obsList = []; stars = {}; routes = {};
    children.forEach(c => routeOf(c.code));
    saveAll(); toast('Деректер тазаланды');
  };
}

/* =========================================================
   Жоғарғы панель + баптаулар + іске қосу
   ========================================================= */
$('#btn-brand').onclick = () => go(state.child ? 'home' : 'profile');
$('#btn-home').onclick = () => {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  go(state.child ? 'home' : 'profile');
};
$('#btn-sound').onclick = () => {
  settings.sound = !settings.sound;
  if (!settings.sound && 'speechSynthesis' in window) speechSynthesis.cancel();
  saveAll(); applySettings();
  if (settings.sound) speak('sound_on');
};
$('#btn-settings').onclick = () => $('#settings-modal').classList.add('show');
$('#set-close').onclick = () => $('#settings-modal').classList.remove('show');
$('#settings-modal').addEventListener('click', e => { if (e.target.id === 'settings-modal') e.target.classList.remove('show'); });
$('#set-sound').onclick = () => { settings.sound = !settings.sound; saveAll(); applySettings(); };
$('#set-auto').onclick = () => { settings.autoSpeak = !settings.autoSpeak; saveAll(); applySettings(); };
$('#set-rate').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; settings.rate = parseFloat(b.dataset.v); saveAll(); applySettings(); speak('rate_demo'); });
$('#set-anim').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; settings.anim = b.dataset.v; saveAll(); applySettings(); });
$('#set-imgsize').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; settings.imgScale = parseFloat(b.dataset.v); saveAll(); applySettings(); });

if (state.child) state.starsAtSessionStart = starTotal();

$('#btn-home').innerHTML = ICO.home;
$('#btn-settings').innerHTML = ICO.gear;

buildDeco();
applySettings();
render();
