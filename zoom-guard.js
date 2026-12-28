/* =====================================================================
 * 확대 막기 (zoom-guard.js) v1.0 — 2026-12-29
 * ---------------------------------------------------------------------
 * 운용샘 요청: "앱이 확대가 안 되었으면 좋겠어. 그게 안 되더라도 확대가 되었으면
 *              다시 전체 화면으로 돌아와야지. 처음 화면이 줌 화면인 것도 있어."
 *
 * 하는 일 (모든 가족·학습 앱에서 같이 씀)
 *  1. 화면 설정(viewport)을 "기기 폭에 맞춤, 확대 1배 고정"으로 맞춤
 *     → 입력칸을 눌렀을 때 아이폰이 저절로 확대하는 것도 막힘
 *  2. 두 손가락 벌리기(핀치) 확대를 막음 (아이폰·아이패드 사파리의 gesture 이벤트)
 *  3. 두 번 톡톡 확대는 touch-action:manipulation 으로 막음 (빠른 연타는 그대로 눌림)
 *  4. 화면이 옆으로 넓어서 처음부터 작게(줌 아웃) 열리던 앱: 가로 넘침을 잘라 냄
 *  5. 그래도 확대가 되면(손가락을 다 뗀 뒤) 0.3초 뒤 1배 전체 화면으로 되돌림
 *  6. 앱 안의 틀(iframe, 같은 주소)에도 똑같이 적용
 *
 * 쓰는 법: <head> 안에  <script src="https://knsupolo.github.io/app-drawer/zoom-guard.js"></script>
 *          (drawer-button.js 를 넣은 앱은 그 파일이 이 파일을 알아서 불러옴)
 * 확대가 꼭 필요한 화면(사진 크게 보기 등): <html data-allow-zoom> 또는 window.AppAllowZoom = true
 * 서버·기록은 전혀 건드리지 않음.
 * ===================================================================== */
(function () {
  'use strict';
  if (window.__zoomGuard) return;
  window.__zoomGuard = '1.0';

  var allowed = function () {
    try { return !!window.AppAllowZoom || document.documentElement.hasAttribute('data-allow-zoom'); } catch (e) { return false; }
  };

  /* ---------- 1. 화면 설정(viewport) ---------- */
  var BASE = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
  var meta = null, fit = '';
  function fixMeta() {
    var head = document.head || document.getElementsByTagName('head')[0];
    if (!head) return;
    meta = document.querySelector('meta[name="viewport"]');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'viewport'; head.insertBefore(meta, head.firstChild); }
    var c = meta.getAttribute('content') || '';
    if (/viewport-fit\s*=\s*cover/i.test(c)) fit = ', viewport-fit=cover';
    if (allowed()) return;
    var want = BASE + fit;
    if (c.replace(/\s+/g, '') !== want.replace(/\s+/g, '')) meta.setAttribute('content', want);
  }

  /* ---------- 2·3·4. 모양(CSS) ---------- */
  var CSS = 'html{-webkit-text-size-adjust:100%;text-size-adjust:100%;touch-action:manipulation}' +
    'body,a,button,input,select,textarea,label,summary,[role="button"]{touch-action:manipulation}' +
    '@supports (overflow-x:clip){html,body{overflow-x:clip}}' +
    '@supports not (overflow-x:clip){body{overflow-x:hidden}}';
  function addCss(doc) {
    try {
      if (doc.getElementById('zg-style')) return;
      var st = doc.createElement('style');
      st.id = 'zg-style';
      st.textContent = CSS;
      (doc.head || doc.documentElement).appendChild(st);
    } catch (e) { /* 못 넣어도 계속 */ }
  }

  /* ---------- 2. 핀치 확대 막기 ---------- */
  var fingers = 0;
  function guardDoc(doc) {
    if (!doc || doc.__zg) return;
    doc.__zg = 1;
    var stop = function (e) { if (!allowed()) e.preventDefault(); };
    doc.addEventListener('gesturestart', stop, { passive: false });
    doc.addEventListener('gesturechange', stop, { passive: false });
    doc.addEventListener('gestureend', stop, { passive: false });
    // 두 손가락으로 움직이면 화면 확대 대신 앱 동작만 (앱이 직접 만든 손가락 기능은 그대로 받음)
    doc.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1 && !allowed() && e.cancelable) e.preventDefault();
    }, { passive: false });
    doc.addEventListener('touchstart', function (e) { fingers = (e.touches && e.touches.length) || 1; }, { passive: true, capture: true });
    var up = function (e) { fingers = (e.touches && e.touches.length) || 0; if (!fingers) later(); };
    doc.addEventListener('touchend', up, { passive: true, capture: true });
    doc.addEventListener('touchcancel', up, { passive: true, capture: true });
    // 입력칸에서 나오면(키보드 내려감) 확대 되돌리기
    doc.addEventListener('focusout', function () { later(); }, true);
    addCss(doc);
  }

  /* ---------- 5. 확대됐으면 1배로 되돌리기 ---------- */
  var timer = null, flip = false;
  function scaleNow() {
    var vv = window.visualViewport;
    return vv && vv.scale ? vv.scale : 1;
  }
  function resetZoom() {
    timer = null;
    if (allowed() || fingers > 0) return;
    if (Math.abs(scaleNow() - 1) < 0.02) return;
    if (!meta) fixMeta();
    if (!meta) return;
    // 같은 뜻의 설정을 살짝 바꿔 넣으면 사파리가 화면 배율을 처음(1배)으로 다시 맞춤
    flip = !flip;
    meta.setAttribute('content', BASE + (flip ? ', minimum-scale=1' : '') + fit);
    try { window.scrollTo(window.scrollX || 0, window.scrollY || 0); } catch (e) { /* 무시 */ }
  }
  function later() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(resetZoom, 300);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { if (!fingers) later(); });
  }
  window.addEventListener('orientationchange', later);
  window.addEventListener('pageshow', later);

  /* ---------- 6. 앱 안의 틀(iframe) ---------- */
  function guardFrames() {
    var list = document.getElementsByTagName('iframe');
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!f.__zgLoad) {
        f.__zgLoad = 1;
        f.addEventListener('load', function () { tryFrame(this); });
      }
      tryFrame(f);
    }
  }
  function tryFrame(f) {
    try {
      var d = f.contentDocument;   // 다른 주소의 틀이면 여기서 막힘 → 그냥 넘어감
      if (d && d.documentElement) guardDoc(d);
    } catch (e) { /* 다른 주소: 건드리지 않음 */ }
  }

  /* ---------- 시작 ---------- */
  fixMeta();
  guardDoc(document);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { fixMeta(); addCss(document); guardFrames(); later(); });
  } else { guardFrames(); later(); }
  setInterval(guardFrames, 1500);
})();
