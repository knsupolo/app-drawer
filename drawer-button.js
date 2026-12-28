/* =====================================================================
 * 앱서랍 빠른 메뉴 버튼 (drawer-button.js) v2.1 (확대 막기 zoom-guard.js 같이 붙임)
 * ---------------------------------------------------------------------
 * 쓰는 법: 각 앱 index.html 의 </body> 바로 위에 아래 한 줄만 넣는다.
 *   <script src="https://knsupolo.github.io/app-drawer/drawer-button.js" defer></script>
 * 이 파일 하나만 고치면 이 줄을 넣은 모든 앱이 한 번에 바뀐다.
 * (GitHub Pages 캐시 때문에 반영까지 최대 10분쯤 걸릴 수 있음)
 *
 * [앱 안에서]
 *  - 왼쪽 아래 44px 동그란 버튼. 누르면 바로 나가지 않고 작은 메뉴가 열림.
 *      학습앱 바로 가기(논술홈런·챙김이·영단어 저금통끼리만) / ↻ 이 앱 다시 실행 / 🗄️ 앱서랍으로
 *  - 하단 메뉴(탭바)가 있으면 그 위로 자동으로 띄움.
 *  - 글 쓰는 중이면 나가기 전에 "나갈까요?" 확인.
 *  - 서버(구글 스크립트)를 0.4초 넘게 기다리면 화면 맨 위에 3px 파란 줄이 흐름.
 *  - 지금 앱을 '방금 쓰던 앱'으로 이 기기에 기억(앱 이름·주소·시각만. 비밀번호·내용 저장 안 함).
 *
 * [앱서랍 안에서] (같은 파일을 앱서랍 index.html 에도 넣음)
 *  - 동그란 버튼 대신 "← 논술홈런으로 · 방금 전" 알약 버튼 (10분 안에 쓰던 앱이 있을 때만, ✕로 닫기)
 *  - 앱 카드를 누른 순간 카드에 "여는 중…" + 맨 위 파란 줄.
 *
 * 앱이 따로 알려 줄 수 있는 것 (모두 선택):
 *   window.appDrawerShouldConfirm = () => true/false   → true 면 나가기 전 확인
 *   window.appDrawerBeforeLeave = () => Promise        → (v2.1) 메뉴로 나가기 전에 기다릴 일(서버 저장 등), 최대 6초
 *   window.AppDrawerButton.hide() / .show()            → 잠깐 숨기기
 *   window.AppDrawerButton.busy(true/false)            → 맨 위 파란 줄 직접 켜고 끄기
 *   <script ... data-skip-param="view">  → 주소에 ?view= 가 있으면 버튼을 안 띄움(방문객 화면)
 *   <script ... data-offset="80">        → 아래에서 띄울 높이(px) 직접 지정
 *
 * 겹침 순서: 버튼·메뉴 z-index 40~42 (하단 메뉴 위, 사진 크게 보기·팝업(50 이상) 아래),
 *            파란 줄은 맨 위(누를 수 없는 얇은 줄이라 가리는 게 없음).
 * 서버(Code.gs)는 전혀 건드리지 않는다.
 * ※ 화면 글자는 \uXXXX 로 적어 둠: 어떤 앱(구글 스크립트 포함)에서 불러도 한글이 안 깨지게.
 * ===================================================================== */
(function () {
  'use strict';

  // 이미 붙어 있으면(스크립트가 두 번 들어간 경우) 또 만들지 않음
  if (window.AppDrawerButton) return;

  // v2.1 (2026-12-29): 확대 막기(zoom-guard.js)를 모든 앱에 같이 붙임. 이미 있으면 건너뜀.
  try {
    if (!window.__zoomGuard && !document.querySelector('script[src*="zoom-guard.js"]')) {
      var zg = document.createElement('script');
      zg.src = 'https://knsupolo.github.io/app-drawer/zoom-guard.js?v=1.0';
      (document.head || document.documentElement).appendChild(zg);
    }
  } catch (e) { /* 못 붙여도 버튼은 계속 */ }

  /* ---------- 0. 기본 설정 ---------- */
  var ORIGIN = 'https://knsupolo.github.io';
  var DRAWER_URL = ORIGIN + '/app-drawer/';
  var LAST_KEY = 'appdrawer_last';        // 방금 쓰던 앱 기억 칸
  var RETURN_MIN = 10;                     // 앱서랍에서 '돌아가기'를 보여 줄 시간(분)
  var BUSY_DELAY = 400;                    // 서버를 이만큼(ms) 넘게 기다리면 파란 줄 표시
  var GAP = 12;                            // 화면 가장자리·하단 메뉴와의 간격(px)

  // 알려진 앱 이름표 (주소 앞부분 → 이름·아이콘). 긴 주소를 먼저 적어야 정확히 찾음.
  var KNOWN = [
    { path: '/nonsul-homerun/chaenggim/', name: '\ucc59\uae40\uc774', icon: '\ud83c\udf92', study: true },
    { path: '/nonsul-homerun/eng/', name: '\uc601\ub2e8\uc5b4 \uc800\uae08\ud1b5', icon: '\ud83d\udc37', study: true, checkExists: true },
    { path: '/nonsul-homerun/', name: '\ub17c\uc220\ud648\ub7f0', icon: '\ud83d\udcdd', study: true },
    { path: '/ski-album/', name: '\ucd94\uc5b5\uc11c\ub78d', icon: '\ud83d\udcf7' },
    { path: '/ski-season-2627/', name: '\uc2a4\ud0a4 \uc2dc\uc98c \uc815\ubcf5', icon: '\u26f7\ufe0f' },
    { path: '/mindlog/', name: '\ub9c8\uc778\ub4dc\ub85c\uadf8', icon: '\ud83d\udcd4' },
    { path: '/photobooth/', name: '\ud3ec\ud1a0\uc774\uc2a4\ud2b8 Pro', icon: '\ud83d\udcf8' },
    { path: '/photoist-studio/', name: '\ud3ec\ud1a0\uc774\uc2a4\ud2b8 \uc2a4\ud29c\ub514\uc624', icon: '\ud83d\uddbc\ufe0f' }
  ];

  var isDrawer = /\/app-drawer(\/|$)/.test(location.pathname);

  // 이 스크립트 태그의 설정값 읽기
  var me = document.currentScript || document.querySelector('script[src*="drawer-button.js"]');
  var skipParam = me && me.getAttribute('data-skip-param');
  var fixedOffset = me && me.getAttribute('data-offset');
  if (skipParam) {
    try { if (new URLSearchParams(location.search).has(skipParam)) return; } catch (e) { /* 옛 브라우저는 그냥 띄움 */ }
  }

  /* ---------- 작은 도우미 ---------- */
  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 계속 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // 지금 주소가 어떤 앱인지 (못 찾으면 페이지 제목 사용)
  function appOf(path) {
    for (var i = 0; i < KNOWN.length; i++) if (path.indexOf(KNOWN[i].path) === 0) return KNOWN[i];
    return null;
  }
  // 받침에 따라 '으로/로'
  function withRo(name) {
    var c = name.charCodeAt(name.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return name + '(\uc73c)\ub85c';
    var jong = (c - 0xAC00) % 28;
    return name + (jong === 0 || jong === 8 ? '\ub85c' : '\uc73c\ub85c');
  }
  function agoText(ms) {
    var m = Math.floor(ms / 60000);
    return m < 1 ? '\ubc29\uae08 \uc804' : m + '\ubd84 \uc804';
  }

  /* ---------- 1. 모양(CSS) ---------- */
  var FONT = '-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  var css = '' +
    /* 동그란 버튼 */
    '#adb-btn{position:fixed;left:calc(' + GAP + 'px + env(safe-area-inset-left,0px));bottom:calc(' + GAP + 'px + env(safe-area-inset-bottom,0px));' +
    'width:44px;height:44px;border-radius:50%;z-index:40;display:flex;align-items:center;justify-content:center;padding:0;border:0;cursor:pointer;' +
    'background:rgba(255,255,255,.82);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
    'box-shadow:0 2px 10px rgba(0,0,0,.22),0 0 0 1px rgba(0,0,0,.06);-webkit-tap-highlight-color:transparent;' +
    '-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;transition:transform .15s ease,opacity .2s ease,bottom .2s ease;opacity:.92;box-sizing:border-box;}' +
    '#adb-btn:hover{opacity:1;transform:scale(1.06);}#adb-btn:active{transform:scale(.94);}' +
    '#adb-btn:focus-visible{outline:3px solid #2563eb;outline-offset:2px;}' +
    '#adb-btn.adb-open{opacity:1;box-shadow:0 0 0 3px #2f6fe4,0 2px 10px rgba(0,0,0,.22);}' +
    '#adb-btn svg{width:26px;height:26px;display:block;pointer-events:none;}' +
    '#adb-btn.adb-hidden,body.scroll-lock #adb-btn{opacity:0;pointer-events:none;transform:scale(.8);}' +
    /* 메뉴 */
    '#adb-dim{position:fixed;inset:0;z-index:41;background:rgba(0,0,0,.12);}' +
    '#adb-menu{position:fixed;z-index:42;left:calc(' + GAP + 'px + env(safe-area-inset-left,0px));min-width:210px;max-width:calc(100vw - 24px);' +
    'background:#fff;color:#111827;border-radius:16px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.22),0 0 0 1px rgba(0,0,0,.05);' +
    'font:600 15px/1.2 ' + FONT + ';animation:adb-pop .14s ease-out;transform-origin:left bottom;}' +
    '@keyframes adb-pop{from{opacity:0;transform:scale(.92) translateY(6px);}to{opacity:1;transform:none;}}' +
    '#adb-menu .adb-lab{font-size:11.5px;font-weight:500;color:#9ca3af;padding:6px 12px 2px;}' +
    '#adb-menu .adb-it{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:10px;' +
    'background:transparent;color:inherit;font:inherit;text-decoration:none;cursor:pointer;box-sizing:border-box;text-align:left;-webkit-tap-highlight-color:transparent;}' +
    '#adb-menu .adb-it:hover,#adb-menu .adb-it:focus-visible{background:#f1f5ff;outline:0;}' +
    '#adb-menu .adb-it.adb-main{background:#f1f5ff;}' +
    '#adb-menu .adb-ico{width:22px;text-align:center;font-size:18px;}' +
    '#adb-menu .adb-sep{height:1px;background:#eee;margin:4px 8px;}' +
    /* 앱서랍의 '돌아가기' 알약 */
    '#adb-pill{position:fixed;z-index:40;left:calc(' + GAP + 'px + env(safe-area-inset-left,0px));bottom:calc(' + GAP + 'px + env(safe-area-inset-bottom,0px));' +
    'display:flex;align-items:center;height:44px;border-radius:22px;background:#1f2937;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);' +
    'font:700 14px/1 ' + FONT + ';animation:adb-pop .2s ease-out;max-width:calc(100vw - 24px);}' +
    '#adb-pill a{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 14px;color:#fff;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#adb-pill small{font-weight:400;opacity:.7;}' +
    '#adb-pill button{width:40px;height:44px;border:0;background:transparent;color:rgba(255,255,255,.65);font-size:16px;cursor:pointer;border-radius:0 22px 22px 0;}' +
    /* 맨 위 파란 줄 */
    '#adb-bar{position:fixed;top:0;left:0;right:0;height:3px;z-index:2147483000;pointer-events:none;overflow:hidden;opacity:0;transition:opacity .2s ease;}' +
    '#adb-bar.on{opacity:1;}' +
    '#adb-bar:before{content:"";position:absolute;top:0;bottom:0;left:-40%;width:40%;background:linear-gradient(90deg,transparent,#2f6fe4,#7cc4ff);' +
    'box-shadow:0 0 8px #7cc4ff;animation:adb-run 1.1s ease-in-out infinite;}' +
    '@keyframes adb-run{from{left:-40%;}to{left:100%;}}' +
    /* 앱서랍 카드 '여는 중…' */
    '.adb-opening{opacity:.8;transform:scale(.98);transition:transform .1s ease;}' +
    '.adb-opening-tag{position:absolute;z-index:3;right:8px;top:8px;display:flex;align-items:center;gap:6px;' +
    'font:600 12px/1 ' + FONT + ';color:#2f6fe4;background:rgba(255,255,255,.92);padding:5px 8px;border-radius:999px;pointer-events:none;}' +
    '.adb-spin{width:12px;height:12px;border-radius:50%;border:2px solid #cfe0ff;border-top-color:#2f6fe4;animation:adb-rot .8s linear infinite;}' +
    '@keyframes adb-rot{to{transform:rotate(360deg);}}' +
    '@media (prefers-reduced-motion:reduce){#adb-bar:before{animation-duration:3s;}.adb-spin{animation-duration:2.4s;}}' +
    '@media print{#adb-btn,#adb-menu,#adb-dim,#adb-pill,#adb-bar{display:none!important;}}';

  // 앱서랍 아이콘(서랍 3칸, 앱서랍 홈 아이콘과 같은 색)
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3" y="2.5" width="18" height="19" rx="3" fill="#fff" stroke="#0f6b55" stroke-width="1.4"/>' +
    '<rect x="5" y="4.5" width="14" height="4.3" rx="1.2" fill="#2f6fe4"/>' +
    '<rect x="5" y="9.85" width="14" height="4.3" rx="1.2" fill="#e0307a"/>' +
    '<rect x="5" y="15.2" width="14" height="4.3" rx="1.2" fill="#d99a00"/>' +
    '<rect x="10" y="6.2" width="4" height=".9" rx=".45" fill="#fff"/>' +
    '<rect x="10" y="11.55" width="4" height=".9" rx=".45" fill="#fff"/>' +
    '<rect x="10" y="16.9" width="4" height=".9" rx=".45" fill="#fff"/></svg>';

  function addStyle() {
    if (document.getElementById('adb-style')) return;
    var st = document.createElement('style');
    st.id = 'adb-style';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- 2. 맨 위 파란 줄 (로딩 표시) ---------- */
  var bar = null, busyCount = 0, busyTimer = null, forcedBusy = false;
  function ensureBar() {
    if (bar || !document.body) return;
    bar = document.createElement('div');
    bar.id = 'adb-bar';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
  }
  function setBar(on) { ensureBar(); if (bar) bar.classList.toggle('on', !!on); }
  function refreshBar() {
    if (forcedBusy) { setBar(true); return; }
    if (busyCount > 0) {
      if (!busyTimer) busyTimer = setTimeout(function () { busyTimer = null; if (busyCount > 0) setBar(true); }, BUSY_DELAY);
    } else {
      if (busyTimer) { clearTimeout(busyTimer); busyTimer = null; }
      setBar(false);
    }
  }

  // 서버(구글 스크립트)와 주고받는 동안만 줄을 켬. 앱 코드는 그대로 두고 fetch 를 살짝 감쌈.
  function watchServerCalls() {
    if (!window.fetch || window.fetch.__adb) return;
    var orig = window.fetch;
    var wrapped = function (input) {
      var url = '';
      try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch (e) { url = ''; }
      var track = /script\.google(usercontent)?\.com/.test(url);
      if (!track) return orig.apply(this, arguments);
      busyCount++; refreshBar();
      var done = function () { busyCount = Math.max(0, busyCount - 1); refreshBar(); };
      var p = orig.apply(this, arguments);
      p.then(done, done);
      return p;
    };
    wrapped.__adb = true;
    window.fetch = wrapped;
  }

  /* ---------- 3. "나갈까요?" 확인이 필요한지 ---------- */
  function needConfirm() {
    if (typeof window.appDrawerShouldConfirm === 'function') {
      try { return !!window.appDrawerShouldConfirm(); } catch (e) { /* 아래 자동 판단으로 */ }
    }
    var boxes = document.querySelectorAll('textarea');
    for (var i = 0; i < boxes.length; i++) {
      var t = boxes[i];
      if (t.readOnly || t.disabled) continue;
      if (!t.offsetParent && t !== document.activeElement) continue;
      if ((t.value || '').trim().length >= 10) return true;
    }
    return false;
  }
  function okToLeave() {
    return !needConfirm() || window.confirm('\uc9c0\uae08 \uc4f0\uace0 \uc788\ub358 \ub0b4\uc6a9\uc740 \uc800\uc7a5\ub418\uc9c0 \uc54a\uc744 \uc218 \uc788\uc5b4\uc694.\n\uadf8\ub798\ub3c4 \uc774\ub3d9\ud560\uae4c\uc694?');
  }

  /* =====================================================================
   * A. 앱 안에서: 동그란 버튼 + 작은 메뉴
   * ===================================================================== */
  var btn, menu, dim, hiddenByApp = false;
  var here = appOf(location.pathname);

  // 방금 쓰던 앱 기억 (앱 이름·주소·시각만)
  function rememberHere() {
    writeJSON(LAST_KEY, {
      url: location.href,
      name: here ? here.name : (document.title || '').slice(0, 30),
      icon: here ? here.icon : '\u21a9',
      at: Date.now(),
      dismissed: false
    });
  }

  // 영단어 저금통처럼 아직 안 올라왔을 수 있는 앱은 한 번만 확인 (이 탭 동안 기억)
  var existsCache = {};
  function checkExists(app, cb) {
    if (!app.checkExists) return cb(true);
    var key = 'adb_exists_' + app.path;
    try { var v = sessionStorage.getItem(key); if (v) return cb(v === '1'); } catch (e) { /* 무시 */ }
    if (existsCache[app.path] != null) return cb(existsCache[app.path]);
    if (!window.fetch) return cb(false);
    window.fetch(ORIGIN + app.path, { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { done(r.ok); }, function () { done(false); });
    function done(ok) {
      existsCache[app.path] = ok;
      try { sessionStorage.setItem(key, ok ? '1' : '0'); } catch (e) { /* 무시 */ }
      cb(ok);
    }
  }

  function buildButton() {
    if (document.getElementById('adb-btn')) return;
    btn = document.createElement('button');
    btn.id = 'adb-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', '\ube60\ub978 \uba54\ub274 (\uc571\uc11c\ub78d\u00b7\ub2e4\uc2dc \uc2e4\ud589)');
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.title = '\ube60\ub978 \uba54\ub274';
    btn.innerHTML = ICON;
    btn.addEventListener('click', function () { menu ? closeMenu() : openMenu(); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.body.appendChild(btn);
    if (hiddenByApp) btn.classList.add('adb-hidden');
    placeAboveBottomBar();
    watchLayout();
  }

  function itemLink(href, icon, label, cls) {
    // <a target="_top"> : 구글 스크립트 화면(틀 안)에서도 바깥 페이지째 이동하도록
    return '<a class="adb-it' + (cls ? ' ' + cls : '') + '" role="menuitem" target="_top" href="' + esc(href) + '">' +
      '<span class="adb-ico">' + icon + '</span>' + esc(label) + '</a>';
  }

  function openMenu() {
    if (menu) return;
    dim = document.createElement('div');
    dim.id = 'adb-dim';
    dim.addEventListener('click', closeMenu);
    dim.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

    menu = document.createElement('div');
    menu.id = 'adb-menu';
    menu.setAttribute('role', 'menu');

    var html = '';
    // 학습앱끼리 바로 가기 (학습앱 안에서만)
    var others = [];
    if (here && here.study) {
      for (var i = 0; i < KNOWN.length; i++) if (KNOWN[i].study && KNOWN[i] !== here) others.push(KNOWN[i]);
      if (others.length) {
        html += '<div class="adb-lab">\ud559\uc2b5\uc571 \ubc14\ub85c \uac00\uae30</div><div data-adb-study></div><div class="adb-sep"></div>';
      }
    }
    html += '<button class="adb-it" role="menuitem" type="button" data-adb-reload><span class="adb-ico">\u21bb</span>\uc774 \uc571 \ub2e4\uc2dc \uc2e4\ud589</button>';
    html += itemLink(DRAWER_URL, '\ud83d\uddc4\ufe0f', '\uc571\uc11c\ub78d\uc73c\ub85c', 'adb-main');
    menu.innerHTML = html;

    // 학습앱 칸 채우기 (아직 안 올라온 앱은 빼고)
    var slot = menu.querySelector('[data-adb-study]');
    others.forEach(function (a) {
      checkExists(a, function (ok) {
        if (!ok || !slot || !menu) return;
        var tmp = document.createElement('div');
        tmp.innerHTML = itemLink(ORIGIN + a.path, a.icon, a.name);
        // KNOWN 순서대로 넣기
        tmp.firstChild.setAttribute('data-order', KNOWN.indexOf(a));
        var placed = false;
        for (var j = 0; j < slot.children.length; j++) {
          if (+slot.children[j].getAttribute('data-order') > KNOWN.indexOf(a)) { slot.insertBefore(tmp.firstChild, slot.children[j]); placed = true; break; }
        }
        if (!placed) slot.appendChild(tmp.firstChild);
      });
    });

    // 메뉴 안 누르기 처리
    menu.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.adb-it') : null;
      if (!t) return;
      if (!okToLeave()) { e.preventDefault(); return; }
      // v2.1: 앱이 '나가기 전에 서버에 저장'을 알려 주면(window.appDrawerBeforeLeave) 저장을 끝내고(최대 6초) 이동
      var go = null;
      if (t.hasAttribute('data-adb-reload')) go = function () { location.reload(); };
      else if (t.href) { var href = t.href; go = function () { try { window.top.location.href = href; } catch (err) { location.href = href; } }; }
      if (typeof window.appDrawerBeforeLeave === 'function' && go) {
        e.preventDefault();
        if (!t.hasAttribute('data-adb-reload')) rememberHere();
        forcedBusy = true; refreshBar();
        t.style.opacity = '.6';
        var lab = t.lastChild; if (lab && lab.nodeType === 3) lab.nodeValue = ' \uc800\uc7a5\ud558\ub294 \uc911\u2026';
        var done = false, finish = function () { if (done) return; done = true; go(); };
        try { Promise.resolve(window.appDrawerBeforeLeave()).then(finish, finish); } catch (err) { finish(); }
        setTimeout(finish, 6000);
        return;
      }
      if (t.hasAttribute('data-adb-reload')) {
        closeMenu(); forcedBusy = true; refreshBar();
        location.reload();
        return;
      }
      // 다른 앱·앱서랍으로 이동: 지금 앱을 기억하고 파란 줄 켜기
      rememberHere();
      forcedBusy = true; refreshBar();
      setTimeout(closeMenu, 50);
    });

    document.body.appendChild(dim);
    document.body.appendChild(menu);
    // 버튼 바로 위에 메뉴 놓기
    var r = btn.getBoundingClientRect();
    menu.style.bottom = (window.innerHeight - r.top + 8) + 'px';
    btn.classList.add('adb-open');
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', onKey);
    var first = menu.querySelector('.adb-it');
    if (first && !('ontouchstart' in window)) first.focus();
  }

  function closeMenu() {
    if (menu) menu.remove();
    if (dim) dim.remove();
    menu = dim = null;
    if (btn) { btn.classList.remove('adb-open'); btn.setAttribute('aria-expanded', 'false'); }
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') { closeMenu(); if (btn) btn.focus(); } }

  /* ---------- 하단 메뉴(탭바)가 있으면 그 위로 띄우기 ---------- */
  function findBottomBarHeight() {
    if (fixedOffset) return parseInt(fixedOffset, 10) || 0;
    var vh = window.innerHeight, vw = window.innerWidth, lift = 0;
    var list = document.querySelectorAll(
      'nav, footer, [class*="tab"], [class*="Tab"], [class*="bottom"], [class*="Bottom"],' +
      '[class*="nav"], [class*="Nav"], [class*="dock"], [class*="toolbar"], [id*="tab"], [id*="nav"], [id*="bottom"]'
    );
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === btn || (btn && btn.contains(el)) || (menu && menu.contains(el))) continue;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      var r = el.getBoundingClientRect();
      if (r.height <= 0 || r.height > vh * 0.4) continue;
      if (r.bottom < vh - 4) continue;
      if (r.left > 60) continue;
      if (r.width < Math.min(200, vw * 0.3)) continue;
      lift = Math.max(lift, vh - r.top);
    }
    return lift;
  }
  function placeAboveBottomBar() {
    if (!btn) return;
    var lift = findBottomBarHeight();
    btn.style.bottom = lift > 0 ? (lift + GAP) + 'px' : '';
  }
  function watchLayout() {
    var pending = false;
    function schedule() {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; placeAboveBottomBar(); }, 250);
    }
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var t = muts[i].target;
          if (t === bar || (btn && btn.contains(t)) || (menu && menu.contains(t))) continue;
          schedule(); return;
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    setTimeout(placeAboveBottomBar, 600);
    setTimeout(placeAboveBottomBar, 2000);
  }

  /* =====================================================================
   * B. 앱서랍 안에서: '돌아가기' 알약 + 카드 '여는 중…'
   * ===================================================================== */
  function buildReturnPill() {
    var last = readJSON(LAST_KEY);
    if (!last || !last.url || last.dismissed) return;
    if (Date.now() - (last.at || 0) > RETURN_MIN * 60000) return;
    if (String(last.url).indexOf(ORIGIN + '/') !== 0 || /\/app-drawer(\/|$)/.test(last.url)) return;
    if (document.getElementById('adb-pill')) return;

    var pill = document.createElement('div');
    pill.id = 'adb-pill';
    pill.innerHTML = '<a href="' + esc(last.url) + '" aria-label="' + esc(withRo(last.name || '\uc571')) + ' \ub3cc\uc544\uac00\uae30">\u2190 ' +
      esc(withRo(last.name || '\ubc29\uae08 \uc4f0\ub358 \uc571')) + ' <small>' + agoText(Date.now() - last.at) + '</small></a>' +
      '<button type="button" aria-label="\ub2eb\uae30">\u2715</button>';
    pill.querySelector('a').addEventListener('click', function () { forcedBusy = true; refreshBar(); });
    pill.querySelector('button').addEventListener('click', function () {
      last.dismissed = true; writeJSON(LAST_KEY, last); pill.remove();
    });
    document.body.appendChild(pill);
    // 10분이 지나면 저절로 사라짐
    setTimeout(function () { if (pill.parentNode) pill.remove(); }, Math.max(0, RETURN_MIN * 60000 - (Date.now() - last.at)));
  }

  function watchCardTaps() {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
      var a = e.target.closest ? e.target.closest('a[data-open]') : null;
      if (!a) return;
      // 누른 카드에 '여는 중…' 표시 + 맨 위 파란 줄
      // (카드 위에 투명 링크를 덮는 구조라서, 링크가 아니라 카드 상자에 표시)
      var box = a.closest('article, .card, .fav') || a;
      if (!box.querySelector('.adb-opening-tag')) {
        box.classList.add('adb-opening');
        if (window.getComputedStyle(box).position === 'static') { box.style.position = 'relative'; box.setAttribute('data-adb-pos', '1'); }
        var tag = document.createElement('span');
        tag.className = 'adb-opening-tag';
        tag.innerHTML = '<span class="adb-spin"></span>\uc5ec\ub294 \uc911\u2026';
        box.appendChild(tag);
      }
      forcedBusy = true; refreshBar();
      // 새 탭으로 열린 경우(이 화면이 그대로 남음)를 위해 몇 초 뒤 표시 정리
      setTimeout(clearOpening, 8000);
    }, true);
  }
  function clearOpening() {
    var els = document.querySelectorAll('.adb-opening');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.remove('adb-opening');
      if (els[i].getAttribute('data-adb-pos')) { els[i].style.position = ''; els[i].removeAttribute('data-adb-pos'); }
      var tag = els[i].querySelector('.adb-opening-tag');
      if (tag) tag.remove();
    }
    forcedBusy = false; refreshBar();
  }

  /* =====================================================================
   * 시작
   * ===================================================================== */
  window.AppDrawerButton = {
    hide: function () { hiddenByApp = true; closeMenu(); if (btn) btn.classList.add('adb-hidden'); },
    show: function () { hiddenByApp = false; if (btn) btn.classList.remove('adb-hidden'); },
    busy: function (on) { forcedBusy = !!on; refreshBar(); },
    refresh: placeAboveBottomBar,
    url: DRAWER_URL,
    version: '2.0'
  };

  watchServerCalls();

  function start() {
    addStyle();
    ensureBar();
    if (isDrawer) {
      buildReturnPill();
      watchCardTaps();
    } else {
      rememberHere();
      buildButton();
      // 앱을 떠나거나 다른 탭으로 갈 때 '방금 쓰던 시각' 갱신
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') rememberHere(); });
      window.addEventListener('pagehide', rememberHere);
    }
    // 뒤로가기로 이 화면이 그대로 되살아났을 때(사파리 등) 로딩 표시 끄기
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) { clearOpening(); closeMenu(); if (isDrawer) { var p = document.getElementById('adb-pill'); if (p) p.remove(); buildReturnPill(); } }
    });
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
