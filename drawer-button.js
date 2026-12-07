/* =====================================================================
 * 앱서랍 돌아가기 버튼 (drawer-button.js) v1.0
 * ---------------------------------------------------------------------
 * 쓰는 법: 각 앱 index.html 의 </body> 바로 위에 아래 한 줄만 넣는다.
 *   <script src="https://knsupolo.github.io/app-drawer/drawer-button.js" defer></script>
 *
 * 이 파일 하나만 고치면 이 줄을 넣은 모든 앱의 버튼이 한 번에 바뀐다.
 * (GitHub Pages 캐시 때문에 반영까지 최대 10분쯤 걸릴 수 있음)
 *
 * 겹침 순서(z-index 40): 하단 메뉴보다 위, 사진 크게 보기·팝업 창(보통 50 이상)보다 아래.
 * 모양: 왼쪽 아래 구석, 지름 44px 동그란 버튼(반투명 흰 배경 + 그림자),
 *       앱서랍 아이콘만. 마우스를 올리거나 길게 누르면 "앱서랍으로" 글자.
 *
 * 앱이 따로 알려 줄 수 있는 것 (모두 선택):
 *   window.appDrawerShouldConfirm = () => true/false
 *       → true 면 누를 때 "나갈까요?" 확인 (예: 글 쓰는 중)
 *   window.AppDrawerButton.hide() / .show()
 *       → 사진 크게 보기 같은 화면에서 잠깐 숨기기
 *   <script ... data-skip-param="view">
 *       → 주소에 ?view=... 가 있으면 버튼을 아예 안 띄움 (방문객용 화면 등)
 *   <script ... data-offset="80">
 *       → 아래에서 띄울 높이(px)를 직접 지정 (자동 감지가 안 맞을 때)
 *
 * 서버(Code.gs)는 전혀 건드리지 않는다. 데이터·비밀번호도 다루지 않는다.
 * ===================================================================== */
(function () {
  'use strict';

  // 앱서랍 주소 (바뀌면 여기 한 곳만 고치면 됨)
  // ※ 화면 글자는 \uXXXX 로 적어 둠: 어떤 앱(구글 스크립트 포함)에서 불러도 한글이 안 깨지게.
  //    \uc571\uc11c\ub78d\uc73c\ub85c = '앱서랍으로'
  var DRAWER_URL = 'https://knsupolo.github.io/app-drawer/';

  // 이미 붙어 있으면(스크립트가 두 번 들어간 경우) 또 만들지 않음
  if (window.AppDrawerButton) return;

  // 앱서랍 자기 자신 안에서는 띄우지 않음
  if (/\/app-drawer(\/|$)/.test(location.pathname)) return;

  // 이 스크립트 태그의 설정값 읽기
  var me = document.currentScript ||
    document.querySelector('script[src*="drawer-button.js"]');
  var skipParam = me && me.getAttribute('data-skip-param');
  var fixedOffset = me && me.getAttribute('data-offset');

  // 방문객용 화면처럼 버튼을 띄우면 안 되는 주소면 그만
  if (skipParam) {
    try {
      if (new URLSearchParams(location.search).has(skipParam)) return;
    } catch (e) { /* 아주 옛날 브라우저는 그냥 띄움 */ }
  }

  var GAP = 12;          // 화면 가장자리·하단 메뉴와의 간격(px)
  var LONG_PRESS = 500;  // 길게 누르기 판정 시간(ms)

  /* ---------- 1. 모양(CSS) ---------- */
  var css = '' +
    '#adb-btn{position:fixed;left:calc(' + GAP + 'px + env(safe-area-inset-left,0px));' +
    'bottom:calc(' + GAP + 'px + env(safe-area-inset-bottom,0px));' +
    'width:44px;height:44px;border-radius:50%;z-index:40;' +
    'display:flex;align-items:center;justify-content:center;' +
    'background:rgba(255,255,255,.82);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
    'box-shadow:0 2px 10px rgba(0,0,0,.22),0 0 0 1px rgba(0,0,0,.06);' +
    'text-decoration:none;-webkit-tap-highlight-color:transparent;' +
    '-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;' +
    'transition:transform .15s ease,opacity .2s ease,bottom .2s ease;opacity:.92;box-sizing:border-box;}' +
    '#adb-btn:hover{opacity:1;transform:scale(1.06);}' +
    '#adb-btn:active{transform:scale(.94);}' +
    '#adb-btn:focus-visible{outline:3px solid #2563eb;outline-offset:2px;}' +
    '#adb-btn svg{width:26px;height:26px;display:block;pointer-events:none;}' +
    '#adb-btn.adb-hidden{opacity:0;pointer-events:none;transform:scale(.8);}' +
    '#adb-tip{position:absolute;left:52px;top:50%;transform:translateY(-50%);' +
    'white-space:nowrap;background:rgba(17,24,39,.9);color:#fff;' +
    'font:600 13px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;' +
    'padding:8px 10px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .15s ease;}' +
    '#adb-btn:hover #adb-tip,#adb-btn.adb-show-tip #adb-tip{opacity:1;}' +
    '@media (hover:none){#adb-btn:hover #adb-tip{opacity:0;}#adb-btn.adb-show-tip #adb-tip{opacity:1;}}' +
    'body.scroll-lock #adb-btn{opacity:0;pointer-events:none;}' + /* 사진 크게 보기 등 화면 잠금 중엔 숨김 */
    '@media print{#adb-btn{display:none!important;}}';

  /* ---------- 2. 앱서랍 아이콘(서랍 3칸, 앱서랍 홈 아이콘과 같은 색) ---------- */
  var ICON = '' +
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="3" y="2.5" width="18" height="19" rx="3" fill="#fff" stroke="#0f6b55" stroke-width="1.4"/>' +
    '<rect x="5" y="4.5" width="14" height="4.3" rx="1.2" fill="#2f6fe4"/>' +
    '<rect x="5" y="9.85" width="14" height="4.3" rx="1.2" fill="#e0307a"/>' +
    '<rect x="5" y="15.2" width="14" height="4.3" rx="1.2" fill="#d99a00"/>' +
    '<rect x="10" y="6.2" width="4" height=".9" rx=".45" fill="#fff"/>' +
    '<rect x="10" y="11.55" width="4" height=".9" rx=".45" fill="#fff"/>' +
    '<rect x="10" y="16.9" width="4" height=".9" rx=".45" fill="#fff"/>' +
    '</svg>';

  var btn, tip;
  var hiddenByApp = false;

  /* ---------- 3. 버튼 만들기 ---------- */
  function build() {
    if (document.getElementById('adb-btn')) return;

    var style = document.createElement('style');
    style.id = 'adb-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    // <a target="_top"> 로 만들어서 구글 스크립트 화면(틀 안)에서도 앱서랍으로 나갈 수 있게 함
    btn = document.createElement('a');
    btn.id = 'adb-btn';
    btn.href = DRAWER_URL;
    btn.target = '_top';
    btn.rel = 'noopener';
    btn.setAttribute('aria-label', '\uc571\uc11c\ub78d\uc73c\ub85c \ub3cc\uc544\uac00\uae30');
    btn.innerHTML = ICON;

    tip = document.createElement('span');
    tip.id = 'adb-tip';
    tip.textContent = '\uc571\uc11c\ub78d\uc73c\ub85c';
    btn.appendChild(tip);

    document.body.appendChild(btn);

    bindEvents();
    placeAboveBottomBar();
    watchLayout();
  }

  /* ---------- 4. 누르기·길게 누르기 ---------- */
  function bindEvents() {
    var timer = null;
    var longPressed = false;

    function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }

    // 터치: 길게 누르면 글자만 보여 주고 이동하지 않음
    btn.addEventListener('touchstart', function () {
      longPressed = false;
      clearTimer();
      timer = setTimeout(function () {
        longPressed = true;
        btn.classList.add('adb-show-tip');
      }, LONG_PRESS);
    }, { passive: true });

    btn.addEventListener('touchend', function () {
      clearTimer();
      if (longPressed) setTimeout(function () { btn.classList.remove('adb-show-tip'); }, 1200);
    }, { passive: true });

    btn.addEventListener('touchmove', clearTimer, { passive: true });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    btn.addEventListener('click', function (e) {
      // 길게 누른 뒤 손을 뗀 것이면 이동하지 않음
      if (longPressed) { e.preventDefault(); longPressed = false; return; }
      if (needConfirm() && !window.confirm('\uc571\uc11c\ub78d\uc73c\ub85c \ub098\uac08\uae4c\uc694?\n\uc9c0\uae08 \uc4f0\uace0 \uc788\ub358 \ub0b4\uc6a9\uc740 \uc800\uc7a5\ub418\uc9c0 \uc54a\uc744 \uc218 \uc788\uc5b4\uc694.')) {
        e.preventDefault();
      }
    });
  }

  /* ---------- 5. "나갈까요?" 확인이 필요한지 ---------- */
  function needConfirm() {
    // (1) 앱이 직접 알려 주면 그 말을 따름
    if (typeof window.appDrawerShouldConfirm === 'function') {
      try { return !!window.appDrawerShouldConfirm(); } catch (e) { /* 아래 자동 판단으로 */ }
    }
    // (2) 자동 판단: 화면에 보이는 글쓰기 칸(textarea)에 글이 어느 정도 있으면 확인
    var boxes = document.querySelectorAll('textarea');
    for (var i = 0; i < boxes.length; i++) {
      var t = boxes[i];
      if (t.readOnly || t.disabled) continue;
      if (!t.offsetParent && t !== document.activeElement) continue; // 안 보이는 칸은 무시
      if ((t.value || '').trim().length >= 10) return true;
    }
    return false;
  }

  /* ---------- 6. 하단 메뉴(탭바)가 있으면 그 위로 띄우기 ---------- */
  function findBottomBarHeight() {
    if (fixedOffset) return parseInt(fixedOffset, 10) || 0;
    var vh = window.innerHeight;
    var vw = window.innerWidth;
    var lift = 0;
    // 하단 메뉴일 만한 요소만 훑음 (전체를 다 보면 느려짐)
    var list = document.querySelectorAll(
      'nav, footer, [class*="tab"], [class*="Tab"], [class*="bottom"], [class*="Bottom"],' +
      '[class*="nav"], [class*="Nav"], [class*="dock"], [class*="toolbar"], [id*="tab"], [id*="nav"], [id*="bottom"]'
    );
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === btn || btn.contains(el)) continue;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      var r = el.getBoundingClientRect();
      if (r.height <= 0 || r.height > vh * 0.4) continue;   // 너무 큰 건 하단 메뉴가 아님(전체 화면 창 등)
      if (r.bottom < vh - 4) continue;                       // 화면 맨 아래에 붙어 있어야 함
      if (r.left > 60) continue;                             // 왼쪽 구석을 덮는 것만
      if (r.width < Math.min(200, vw * 0.3)) continue;
      lift = Math.max(lift, vh - r.top);
    }
    return lift;
  }

  function placeAboveBottomBar() {
    if (!btn) return;
    var lift = findBottomBarHeight();
    if (lift > 0) {
      // 하단 메뉴 높이에 safe-area 가 이미 들어 있으므로 여기선 간격만 더함
      btn.style.bottom = (lift + GAP) + 'px';
    } else {
      btn.style.bottom = '';
    }
  }

  // 화면 크기·내용이 바뀌면 다시 계산 (너무 자주 안 하도록 묶어서)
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
        // 버튼 자신의 변화(글자 보이기 등)는 무시
        for (var i = 0; i < muts.length; i++) {
          if (!btn.contains(muts[i].target)) { schedule(); return; }
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    }
    // 첫 화면이 늦게 그려지는 앱을 위해 몇 번 더 확인
    setTimeout(placeAboveBottomBar, 600);
    setTimeout(placeAboveBottomBar, 2000);
  }

  /* ---------- 7. 앱에서 쓸 수 있는 도구 ---------- */
  window.AppDrawerButton = {
    hide: function () { hiddenByApp = true; if (btn) btn.classList.add('adb-hidden'); },
    show: function () { hiddenByApp = false; if (btn) btn.classList.remove('adb-hidden'); },
    refresh: placeAboveBottomBar,
    url: DRAWER_URL
  };

  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build);
})();
