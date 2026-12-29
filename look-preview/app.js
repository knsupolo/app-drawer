/**
 * 앱서랍 — 내 바이브코딩 앱 관리 웹앱 (app.js)
 * 3단계: 구글 시트 연결. CONFIG.GAS_URL에 내 GAS 웹앱 주소를 넣으면 시트와 연결된다.
 * 5단계: 불러오는 중 화면, 다른 기기 변경 자동 반영, 연결 끊김 안내.
 * v1.1(2026-12-02): 세부 분류 추가. 대분류 탭을 누르면 그 아래에 세부 분류 칩이 나온다.
 * v1.3(2026-12-29): 폴더·즐겨찾기를 아이폰처럼 아이콘+이름만, 폴더 오른쪽 위 별로 즐겨찾기, 상하 여백 줄임.
 * v1.6(2026-12-30): 설정 → 화면 디자인에서 4가지(파스텔 동글이 기본·맑은 유리·나무 서랍·별밤 서랍) 고르기, 기기에 저장.
 * v1.5(2026-12-29): 디자인 시안 D '파스텔 동글이' (동그란 아이콘, 폴더마다 다른 파스텔 색, 보라 포인트). 기능·저장 배치는 그대로.
 * v1.4(2026-12-29): 빠르게 열기(기억해 둔 목록으로 먼저 그리고 뒤에서 새로 받기), 꾹 누르기 메뉴(앱 정보·설정·홈 화면 고정 / 폴더 이름 바꾸기),
 *                   '즐겨찾기' 이름을 '홈 화면 고정'으로.
 * v1.2(2026-12-28): 폴더. 새 폴더를 만들고 앱을 끌어다 넣기 / 꾹 눌러 '폴더로 옮기기'. 폴더는 시트에 저장(서버 Folders.gs).
 * CONFIG.DEMO = true 로 바꾸면 서버 없이 예시 데이터로 체험할 수 있다.
 * 로그인 방식: 비밀번호를 서버에 보내 확인받으면 "입장권(세션 토큰)"을 받고, 이후 요청에는 입장권만 보낸다.
 * 섹션 구조: CONFIG / STATE / UTIL / API / RENDER / EVENTS
 */

/** ===== CONFIG ===== */
const CONFIG = {
  DEMO: true,                          // true: 가짜 데이터 체험 / false: 실제 서버 연결
  GAS_URL: 'https://script.google.com/macros/s/AKfycbyV17nBKUXnqyUhorsWwFn_dE09Eb8GJr8kae9FZ6qHfhWRQPJDsdZYLyibMhVCjvLB/exec', // ★ 배포한 GAS 웹앱 주소(https://script.google.com/macros/s/.../exec)를 여기에 넣기
  TOKEN_KEY: 'appdrawer_session',      // "이 기기 기억"을 켰을 때 입장권을 보관하는 칸 이름 (비밀번호 자체는 저장 안 함)
  TIMEOUT: 30000,                      // 일반 요청 30초
  CATEGORIES: ['개인', '업무', '공유'],
  // 대분류별 세부 분류 기본 목록 (여기에 글자를 추가하면 바로 선택지가 늘어남)
  // 앱을 저장할 때 "직접 입력"한 세부 분류도 자동으로 선택지에 함께 나온다.
  SUBCATEGORIES: {
    '개인': ['생활', '포토', '엔터테인먼트'],
    '업무': ['학교행정', '체육', '담임'],
    '공유': ['공유 예정', '공유 중'],
  },
  STAGES: ['기획', '1단계 UI', '2단계 로직', '3단계 연동', '4단계 AI', '5단계 마무리', '운영 중'],
  SECURITY: ['잠금 적용', '잠금 대기', '위험', '해당 없음'],
  MADE_WITH: ['Claude', '제미나이', '기타'],
  COLORS: ['#0b6e5f', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#475569'],
  RECENT_COUNT: 5,
  REFRESH_AFTER: 60000,                // 다른 탭·앱에 갔다 오면, 1분 넘게 지났을 때 목록 새로 받기
  SLOW_HINT_AFTER: 5000,               // 5초 넘게 걸리면 "서버 깨우는 중" 안내
  MIN_PASSWORD: 6,
  FOLDER_NAME_MAX: 20,                 // 폴더 이름 최대 글자 수
};

/** ===== STATE: 화면이 기억하는 값 ===== */
const STATE = {
  token: '',            // 서버가 준 입장권(세션 토큰). 비밀번호 원문은 보관하지 않음
  apps: [],             // 서버에서 받은 앱 목록 (원본은 시트)
  folders: [],          // 폴더 목록 (원본은 시트 'Folders')
  foldersOk: true,      // 서버가 폴더를 지원하는지 (옛 서버면 false → 폴더 기능 숨김)
  openFolderId: '',     // 지금 열어 둔 폴더 창
  query: '',            // 검색어
  category: '전체',     // 대분류 탭
  sub: '',              // 세부 분류 ('' = 전체)
  tag: '',              // 선택한 태그
  onlyIssues: false,    // 점검 필요한 앱만 보기
  tagsOpen: false,      // 태그 칩 펼침 여부 (기본 접힘)
  openMenuId: '',       // 열려 있는 점 메뉴
  loadedAt: 0,          // 마지막으로 목록을 받아 온 시각
};

/** ===== UTIL: 공통 도구 ===== */
function getSetting(key) {
  try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
}
function setSetting(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
}
function removeSetting(key) {
  try { localStorage.removeItem(key); } catch (e) { /* 저장소 막힘: 무시 */ }
  if (key === CONFIG.TOKEN_KEY) tabSession.del(); // 입장권을 지울 땐 이 탭 보관분도 같이 지움
}

// 이 탭에서만 쓰는 입장권 보관 (sessionStorage: 탭을 닫으면 사라짐)
// 앱을 같은 탭에서 열고 돌아올 때, '기억하기'를 안 켰어도 비밀번호를 또 묻지 않게 함
const tabSession = {
  KEY: 'appdrawer_tab_session',
  get() { try { return sessionStorage.getItem(this.KEY) || ''; } catch (e) { return ''; } },
  set(v) { try { sessionStorage.setItem(this.KEY, v); } catch (e) { /* 무시 */ } },
  del() { try { sessionStorage.removeItem(this.KEY); } catch (e) { /* 무시 */ } },
};

// 사용자 입력을 화면에 넣을 때 항상 사용 (XSS 방지)
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// http·https 주소만 링크로 허용 (javascript: 같은 위험한 주소 차단)
function safeUrl(url) {
  return /^https?:\/\/[^\s]+$/i.test(String(url || '').trim()) ? String(url).trim() : '';
}

// 쉼표로 구분된 태그 문자열 → 배열
function splitTags(str) {
  return String(str || '').split(',').map(t => t.trim()).filter(Boolean);
}

// "3일 전" 같은 상대 시간
function timeAgo(iso) {
  const t = Date.parse(iso);
  if (!t) return '';
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return min + '분 전';
  const h = Math.floor(min / 60);
  if (h < 24) return h + '시간 전';
  const d = Math.floor(h / 24);
  if (d < 30) return d + '일 전';
  return Math.floor(d / 30) + '달 전';
}

function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function showToast(message, type = 'info') {
  document.querySelectorAll('.toast').forEach(el => el.remove());
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'error' ? ' error' : '');
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// 버튼 중복 클릭 방지 + 로딩 표시
async function withLoading(btn, task) {
  if (!btn || btn.disabled) return;
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = '처리 중...';
  try { return await task(); }
  catch (err) { handleError(err); }
  finally { btn.disabled = false; btn.innerHTML = original; refreshIcons(); }
}

// 오류 처리 한곳: 입장권이 만료됐으면 잠금 화면으로, 아니면 안내 토스트
function handleError(err) {
  if (err && err.code === 'AUTH') {
    STATE.token = ''; STATE.apps = [];
    removeSetting(CONFIG.TOKEN_KEY); tabSession.del(); clearListCache();
    closeModal();
    renderLock('login');
    showToast(err.message, 'error');
    return;
  }
  showToast((err && err.message) || '문제가 생겼습니다. 다시 시도해 주세요.', 'error');
}

function refreshIcons() {
  try { if (window.lucide) lucide.createIcons(); } catch (e) { /* 아이콘 CDN 실패: 글자만 보임 */ }
}

// 보안 상태 → 배지 색
function securityClass(status) {
  return { '잠금 적용': 'ok', '잠금 대기': 'warn', '위험': 'danger' }[status] || '';
}
function needsCheck(app) {
  return app.securityStatus === '잠금 대기' || app.securityStatus === '위험';
}

// 대분류 하나의 세부 분류 목록 = 기본 목록 + 실제 앱에 쓰인 세부 분류 (중복 없이)
function subOptions(category) {
  const base = (CONFIG.SUBCATEGORIES[category] || []).slice();
  STATE.apps.forEach(a => {
    const s = String(a.subCategory || '').trim();
    if (a.category === category && s && !base.includes(s)) base.push(s);
  });
  return base;
}

// 카드에 보일 분류 이름: "개인 · 포토"
function categoryLabel(app) {
  return app.subCategory ? app.category + ' · ' + app.subCategory : app.category;
}

/** ===== DEMO: 체험용 가짜 서버 (3단계에서 실제 GAS로 바뀜) ===== */
const DEMO_DB = {
  passwordSet: false,
  password: '',
  apps: [
    { name: '스키 시즌 정복', repoName: 'ski-season-2627', url: 'https://knsupolo.github.io/ski-season-2627', repoUrl: 'https://github.com/knsupolo/ski-season-2627', category: '개인', subCategory: '생활', description: '가족 스키 일정·지출·일기·시즌권 관리', icon: '⛷️', color: '#2563eb', tags: '스키, 가족', stage: '운영 중', securityStatus: '잠금 적용', madeWith: '제미나이', note: '가족 비밀번호 잠금 적용', favorite: true, sortOrder: 1, lastOpenedAt: -2 },
    { name: '마인드로그', repoName: 'mindlog', url: 'https://knsupolo.github.io/mindlog', repoUrl: 'https://github.com/knsupolo/mindlog', category: '개인', subCategory: '생활', description: '사진과 키워드로 AI 일기 쓰기', icon: '📔', color: '#7c3aed', tags: '일기, AI', stage: '운영 중', securityStatus: '잠금 적용', madeWith: '제미나이', note: '', favorite: true, sortOrder: 2, lastOpenedAt: -26 },
    { name: '포토이스트 Pro', repoName: 'photobooth', url: 'https://knsupolo.github.io/photobooth', repoUrl: 'https://github.com/knsupolo/photobooth', category: '개인', subCategory: '포토', description: '아이패드 포토부스, 사진 QR 다운로드', icon: '📸', color: '#db2777', tags: '사진, 행사', stage: '운영 중', securityStatus: '잠금 적용', madeWith: '제미나이', note: '', favorite: false, sortOrder: 3, lastOpenedAt: -200 },
    { name: '포토이스트 스튜디오', repoName: 'photoist-studio', url: 'https://knsupolo.github.io/photoist-studio', repoUrl: 'https://github.com/knsupolo/photoist-studio', category: '개인', subCategory: '포토', description: '포토 스튜디오·갤러리', icon: '🖼️', color: '#ea580c', tags: '사진', stage: '운영 중', securityStatus: '잠금 적용', madeWith: '제미나이', note: '', favorite: false, sortOrder: 4, lastOpenedAt: null },
    { name: '스키앨범', repoName: '', url: 'https://knsupolo.github.io/ski-album', repoUrl: '', category: '개인', subCategory: '포토', description: '가족 스키 날 사진·영상·기록 앨범', icon: '🏔️', color: '#0b6e5f', tags: '스키, 가족, 사진', stage: '기획', securityStatus: '해당 없음', madeWith: 'Claude', note: '', favorite: false, sortOrder: 5, lastOpenedAt: null },
    { name: '수행평가입력기', repoName: '', url: 'https://script.google.com/macros/s/예시/exec', repoUrl: '', category: '업무', subCategory: '체육', description: '체육 수행평가 입력', icon: '🏃', color: '#dc2626', tags: '학교, 체육, 수행평가', stage: '운영 중', securityStatus: '잠금 대기', madeWith: '제미나이', note: '', favorite: false, sortOrder: 6, lastOpenedAt: -5 },
  ].map(a => {
    // lastOpenedAt 숫자 = "지금부터 몇 시간 전"을 날짜로 바꿈 (예시용)
    const now = new Date().toISOString();
    return Object.assign({ id: uuid(), archived: false, folderId: '', createdAt: now, updatedAt: now }, a, {
      lastOpenedAt: a.lastOpenedAt == null ? '' : new Date(Date.now() + a.lastOpenedAt * 3600000).toISOString(),
    });
  }),
};
DEMO_DB.folders = [{ id: 'demo-photo', name: '사진', sortOrder: 1, favorite: false, createdAt: '', updatedAt: '' }];
DEMO_DB.apps.filter(a => a.subCategory === '포토').forEach(a => { a.folderId = 'demo-photo'; });
DEMO_DB.apps.push({ id: uuid(), folderId: '', name: '앱서랍', repoName: 'app-drawer', url: 'https://knsupolo.github.io/app-drawer', repoUrl: '', category: '개인', subCategory: '', description: '서랍 자신은 보관함에 둠', icon: '🗄️', color: '#475569', tags: '관리', stage: '운영 중', securityStatus: '잠금 적용', madeWith: 'Claude', note: '', favorite: false, sortOrder: 7, archived: true, lastOpenedAt: '', createdAt: '', updatedAt: '' });

function demoApi(action, token, payload) {
  const db = DEMO_DB;
  const needAuth = !['authStatus', 'setupPassword', 'login'].includes(action);
  if (needAuth && (!db.session || token !== db.session)) { const e = new Error('로그인이 필요합니다.'); e.code = 'AUTH'; throw e; }
  const newSession = () => { db.session = uuid() + uuid(); return { token: db.session }; };
  const find = id => { const a = db.apps.find(x => x.id === id); if (!a) throw new Error('앱을 찾을 수 없습니다.'); return a; };
  const now = new Date().toISOString();
  switch (action) {
    case 'authStatus': return { hasPassword: db.passwordSet };
    case 'setupPassword':
      if (db.passwordSet) throw new Error('비밀번호가 이미 만들어져 있습니다.');
      db.password = payload.newPassword; db.passwordSet = true; return newSession();
    case 'login':
      if (!db.passwordSet || payload.password !== db.password) throw new Error('비밀번호가 맞지 않습니다.');
      return newSession();
    case 'logout': db.session = ''; return { ok: true };
    case 'changePassword': db.password = payload.newPassword; return newSession();
    case 'listApps': return JSON.parse(JSON.stringify(db.apps));
    case 'upsertApp': {
      const row = payload.app;
      if (row.id) { Object.assign(find(row.id), row, { updatedAt: now }); return { id: row.id }; }
      const id = uuid();
      db.apps.push(Object.assign({ favorite: false, archived: false, lastOpenedAt: '', sortOrder: db.apps.length + 1 }, row, { id, createdAt: now, updatedAt: now }));
      return { id };
    }
    case 'setFavorite': Object.assign(find(payload.id), { favorite: !!payload.favorite, updatedAt: now }); return { ok: true };
    case 'setArchived': Object.assign(find(payload.id), { archived: !!payload.archived, updatedAt: now }); return { ok: true };
    case 'markOpened': find(payload.id).lastOpenedAt = now; return { ok: true };
    // 폴더 (실제 서버 Folders.gs와 같은 규칙)
    case 'listAll': return JSON.parse(JSON.stringify({ apps: db.apps, folders: db.folders }));
    case 'saveFolder': {
      const f = payload.folder || {};
      const name = String(f.name || '').trim().slice(0, CONFIG.FOLDER_NAME_MAX);
      if (!name) throw new Error('폴더 이름을 입력해 주세요.');
      if (db.folders.some(x => x.id !== f.id && x.name === name)) throw new Error('"' + name + '" 폴더가 이미 있어요.');
      if (f.id) { const cur = db.folders.find(x => x.id === f.id); if (!cur) throw new Error('폴더를 찾을 수 없습니다.'); cur.name = name; cur.updatedAt = now; return { id: f.id }; }
      const id = uuid();
      db.folders.push({ id, name, sortOrder: db.folders.reduce((m, x) => Math.max(m, x.sortOrder), 0) + 1, createdAt: now, updatedAt: now });
      if (Array.isArray(f.appIds)) opMove(db.apps, f.appIds, id);
      return { id };
    }
    case 'deleteFolder': db.apps.forEach(a => { if (a.folderId === payload.id) a.folderId = ''; }); db.folders = db.folders.filter(x => x.id !== payload.id); return { ok: true };
    case 'moveApps': if (payload.folderId && !db.folders.some(x => x.id === payload.folderId)) throw new Error('폴더를 찾을 수 없습니다.'); opMove(db.apps, payload.ids, payload.folderId || ''); return { ok: true };
    case 'reorderApps': opReorder(db.apps, payload.ids); return { ok: true };
    case 'reorderFolders': opReorderFolders(db.folders, payload.ids); return { ok: true };
    case 'setFolderFavorite': { const f = db.folders.find(x => x.id === payload.id); if (!f) throw new Error('폴더를 찾을 수 없습니다.'); f.favorite = !!payload.favorite; return { ok: true }; }
    default: throw new Error('알 수 없는 요청: ' + action);
  }
}

/** ===== 빠르게 열기 (v1.4): 마지막으로 받은 앱·폴더 목록을 이 기기에 적어 둠 =====
 * - 다음에 열 때 서버(구글)를 기다리지 않고 바로 그리고, 뒤에서 새 목록을 받아 조용히 바꿈.
 * - 입장권 원문 대신 짧은 지문만 같이 적고, 입장권이 바뀌거나(로그아웃·잠금) 지우면 버림.
 * - '이 기기 기억'을 켰으면 기기에(localStorage), 아니면 이 탭에만(sessionStorage).
 */
const LIST_CACHE = 'appdrawer_list_v1';
function tokenMark(t) { let h = 2166136261; const x = String(t || ''); for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function cacheStore() { return getSetting(CONFIG.TOKEN_KEY) ? localStorage : sessionStorage; }
function readListCache() {
  if (!STATE.token) return null;
  try {
    const raw = localStorage.getItem(LIST_CACHE) || sessionStorage.getItem(LIST_CACHE);
    const c = raw && JSON.parse(raw);
    if (!c || c.m !== tokenMark(STATE.token) || !Array.isArray(c.apps)) return null;
    return c;
  } catch (e) { return null; }
}
let cacheTimer = 0;
function writeListCache() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    if (!STATE.token || CONFIG.DEMO) return;
    try {
      const txt = JSON.stringify({ m: tokenMark(STATE.token), at: Date.now(), apps: STATE.apps, folders: STATE.folders, foldersOk: STATE.foldersOk });
      localStorage.removeItem(LIST_CACHE); sessionStorage.removeItem(LIST_CACHE);
      cacheStore().setItem(LIST_CACHE, txt);
    } catch (e) { /* 저장 공간이 꽉 차도 계속 */ }
  }, 150);
}
function clearListCache() { try { localStorage.removeItem(LIST_CACHE); sessionStorage.removeItem(LIST_CACHE); } catch (e) { /* 무시 */ } }

/** ===== API: 모든 서버 요청은 이 함수 하나로만 ===== */
async function api(action, payload = {}) {
  const token = STATE.token;
  if (CONFIG.DEMO) {
    await new Promise(r => setTimeout(r, 250)); // 실제 통신처럼 잠깐 기다림
    return demoApi(action, token, payload);
  }
  if (!CONFIG.GAS_URL) throw new Error('서버 주소가 아직 없습니다. app.js의 CONFIG.GAS_URL에 웹앱 주소를 넣어 주세요.');
  if (!navigator.onLine) throw new Error('인터넷 연결이 끊겨 있습니다.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT);
  try {
    const res = await fetch(CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // CORS 오류 방지 핵심
      body: JSON.stringify({ action, token, payload }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); }
    catch (e) { throw new Error('서버 응답을 해석할 수 없습니다. 웹앱 배포 설정을 확인해 주세요.'); }
    if (!json.ok) {
      const e = new Error(json.error || '알 수 없는 오류가 발생했습니다.');
      if (json.code) e.code = json.code;   // 'AUTH' = 입장권 만료 → 잠금 화면으로
      throw e;
    }
    return json.data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('응답 시간이 초과되었습니다. 다시 시도해 주세요.');
    if (err instanceof TypeError) throw new Error('서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function loadApps() {
  try {
    const res = await api('listAll', { includeArchived: true }); // 앱 + 폴더 한 번에
    STATE.apps = res.apps || [];
    STATE.folders = res.folders || [];
    STATE.foldersOk = true;
  } catch (err) {
    // 옛 서버(폴더 모름)이거나 폴더 읽기에 문제가 생기면: 앱 목록만 받고 폴더 기능은 숨김 (서랍은 늘 열리게)
    if (err.code === 'AUTH') throw err;
    if (!/알 수 없는 요청/.test(err.message || '')) console.warn('폴더 목록을 못 읽어 폴더 없이 엽니다:', err.message);
    STATE.apps = await api('listApps', { includeArchived: true });
    STATE.folders = []; STATE.foldersOk = false;
  }
  STATE.loadedAt = Date.now();
  writeListCache();
}

/** ===== RENDER: 화면 그리기 ===== */
const $ = id => document.getElementById(id);

function showView(name) {
  $('loadingView').hidden = name !== 'loading';
  $('lockView').hidden = name !== 'lock';
  $('homeView').hidden = name !== 'home';
}

// 잠금 화면: mode = 'setup'(처음 만들기) | 'login'(입력) | 'error'(서버 연결 실패)
function renderLock(mode, message) {
  const isSetup = mode === 'setup';
  let body;
  if (mode === 'error') {
    body = `
      <p class="err" style="margin-bottom:1rem">${escapeHtml(message || '서버에 연결할 수 없습니다.')}</p>
      <button id="btnRetry" class="btn btn-primary w-full" type="button"><i data-lucide="refresh-cw"></i>다시 시도</button>`;
  } else {
    body = `
      <form id="lockForm" class="flex flex-col gap-3" novalidate>
        <div class="field">
          <label for="pw1">${isSetup ? '새 비밀번호' : '비밀번호'}</label>
          <input id="pw1" class="input" type="password" autocomplete="${isSetup ? 'new-password' : 'current-password'}" required>
          ${isSetup ? `<p class="hint">${CONFIG.MIN_PASSWORD}자 이상. 다른 곳에서 쓰지 않는 비밀번호로 정해 주세요.</p>` : ''}
        </div>
        ${isSetup ? `
        <div class="field">
          <label for="pw2">비밀번호 한 번 더</label>
          <input id="pw2" class="input" type="password" autocomplete="new-password" required>
        </div>` : ''}
        <label class="check"><input id="rememberMe" type="checkbox"> 이 기기에서 기억하기</label>
        <p id="lockErr" class="err" role="alert"></p>
        <button id="btnUnlock" class="btn btn-primary w-full" type="submit">${isSetup ? '비밀번호 만들고 시작' : '열기'}</button>
      </form>`;
  }
  $('lockView').innerHTML = `
    <div class="lock">
      <div class="lock-mark"><i data-lucide="${isSetup ? 'key-round' : 'lock'}"></i></div>
      <h1 class="logo" style="font-size:2rem">앱서랍</h1>
      <p class="muted" style="margin:.4rem 0 1.25rem">${isSetup
        ? '처음 오셨네요. 앱서랍을 잠글 비밀번호를 직접 만들어 주세요.'
        : '내가 만든 앱을 모아 둔 서랍입니다. 비밀번호를 입력해 주세요.'}</p>
      ${body}
      ${CONFIG.DEMO ? '<p class="demo-note" style="margin-top:1rem">체험 화면: 비밀번호는 이 화면에서만 쓰이고 저장되지 않습니다.</p>' : ''}
    </div>`;
  showView('lock');
  refreshIcons();
  const first = $('pw1');
  if (first) first.focus();
}

// 앱 카드 아이콘 칸
function iconTile(app, cls = 'card-icon') {
  const color = /^#[0-9a-f]{6}$/i.test(app.color) ? app.color : CONFIG.COLORS[0];
  // v1.5: --c = 앱 색 (파스텔 동글이 디자인이 이 색을 연하게 섞어 씀, 안 되는 기기는 진한 색 그대로)
  return `<div class="${cls}" style="background:${color};--c:${color}" aria-hidden="true">${escapeHtml(app.icon || '📦')}</div>`;
}

function badges(app) {
  const sec = app.securityStatus || '해당 없음';
  return `<div class="badges">
    ${folderOf(app) ? `<span class="badge folder">📁 ${escapeHtml(folderOf(app).name)}</span>` : ''}
    <span class="badge">${escapeHtml(categoryLabel(app))}</span>
    <span class="badge">${escapeHtml(app.stage)}</span>
    ${sec !== '해당 없음' ? `<span class="badge ${securityClass(sec)}">${escapeHtml(sec)}</span>` : ''}
  </div>`;
}

// 앱을 여는 링크: 주소가 올바르지 않으면 링크 대신 안내
function openLink(app, cls, inner) {
  const href = safeUrl(app.url);
  if (!href) return `<button class="${cls}" type="button" data-action="bad-url" aria-label="${escapeHtml(app.name)} 주소 확인 필요">${inner}</button>`;
  return `<a class="${cls}" href="${escapeHtml(href)}" draggable="false" data-open="${escapeHtml(app.id)}" aria-label="${escapeHtml(app.name)} 열기">${inner}</a>`;
}

function menuHtml(app) {
  if (STATE.openMenuId !== app.id) return '';
  const repo = safeUrl(app.repoUrl);
  return `<div class="menu" role="menu">
    <button type="button" data-action="edit" data-id="${escapeHtml(app.id)}"><i data-lucide="pencil"></i>수정</button>
    ${STATE.foldersOk ? `<button type="button" data-action="move-folder" data-id="${escapeHtml(app.id)}"><i data-lucide="folder-input"></i>폴더로 옮기기</button>` : ''}
    ${repo ? `<button type="button" data-action="repo" data-id="${escapeHtml(app.id)}"><i data-lucide="github"></i>코드 보기</button>` : ''}
    <button type="button" data-action="archive" data-id="${escapeHtml(app.id)}"><i data-lucide="archive"></i>보관함으로</button>
  </div>`;
}

function cardHtml(app) {
  return `<article class="card" data-press-app="${escapeHtml(app.id)}"${STATE.foldersOk ? ` data-drag-app="${escapeHtml(app.id)}"` : ''}>
    ${openLink(app, 'card-link', '')}
    ${iconTile(app)}
    <div class="card-body">
      <div class="card-name">${escapeHtml(app.name)}</div>
      ${app.description ? `<div class="card-desc">${escapeHtml(app.description)}</div>` : ''}
      ${badges(app)}
    </div>
    <div class="card-actions">
      <button class="icon-btn ${app.favorite ? 'star-on' : ''}" type="button" data-action="fav" data-id="${escapeHtml(app.id)}"
        aria-label="${app.favorite ? '홈 화면 고정 풀기' : '홈 화면 고정'}" aria-pressed="${app.favorite ? 'true' : 'false'}"><i data-lucide="star"></i></button>
      <button class="icon-btn" type="button" data-action="menu" data-id="${escapeHtml(app.id)}" aria-label="더 보기" aria-haspopup="menu"><i data-lucide="more-horizontal"></i></button>
    </div>
    ${menuHtml(app)}
  </article>`;
}

// 즐겨찾기 앱: 아이폰 홈 화면처럼 아이콘 + 이름만 (점검 필요한 앱은 아이콘에 작은 점)
function favHtml(app) {
  return `<article class="tile fav" data-press-app="${escapeHtml(app.id)}">
    ${openLink(app, 'card-link', '')}
    <div class="tile-icon-wrap">${iconTile(app, 'tile-icon')}
      ${needsCheck(app) ? `<span class="tile-dot ${securityClass(app.securityStatus)}" title="${escapeHtml(app.securityStatus)}" aria-label="${escapeHtml(app.securityStatus)}"></span>` : ''}</div>
    <div class="tile-name">${escapeHtml(app.name)}</div>
  </article>`;
}

// 검색·분류·태그 조건에 맞는 앱만 고르기
function filteredApps() {
  const q = STATE.query.trim().toLowerCase();
  return STATE.apps
    .filter(a => !a.archived)
    .filter(a => STATE.category === '전체' || a.category === STATE.category)
    .filter(a => !STATE.sub || String(a.subCategory || '') === STATE.sub)
    .filter(a => !STATE.tag || splitTags(a.tags).includes(STATE.tag))
    .filter(a => !STATE.onlyIssues || needsCheck(a))
    .filter(a => !q || [a.name, a.repoName, a.description, a.tags, a.note, a.category, a.subCategory].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (Number(a.sortOrder) || 999) - (Number(b.sortOrder) || 999) || String(a.name).localeCompare(b.name, 'ko'));
}

function renderHome() {
  const active = STATE.apps.filter(a => !a.archived);
  const issues = active.filter(needsCheck);
  $('appCount').textContent = active.length + '개';
  $('demoNote').hidden = !CONFIG.DEMO;

  // 분류 탭
  $('categoryTabs').innerHTML = ['전체'].concat(CONFIG.CATEGORIES).map(c => {
    const n = c === '전체' ? active.length : active.filter(a => a.category === c).length;
    return `<button class="tab" type="button" data-cat="${c}" aria-pressed="${STATE.category === c}">${c} <span class="num muted">${n}</span></button>`;
  }).join('');

  // 세부 분류 칩: 대분류를 고르면 그 아래에 나옴 (앱이 0개인 세부 분류도 보여 줌)
  const subBox = $('subTabs');
  if (STATE.category === '전체') {
    subBox.hidden = true; subBox.innerHTML = '';
  } else {
    const inCat = active.filter(a => a.category === STATE.category);
    const noSub = inCat.filter(a => !a.subCategory).length;
    const chips = [`<button class="chip" type="button" data-sub="" aria-pressed="${STATE.sub === ''}">전체 <span class="num">${inCat.length}</span></button>`]
      .concat(subOptions(STATE.category).map(s => {
        const n = inCat.filter(a => a.subCategory === s).length;
        return `<button class="chip" type="button" data-sub="${escapeHtml(s)}" aria-pressed="${STATE.sub === s}">${escapeHtml(s)} <span class="num">${n}</span></button>`;
      }));
    if (noSub) chips.push(`<span class="muted text-sm" style="align-self:center">세부 분류 없음 ${noSub}개</span>`);
    subBox.innerHTML = chips.join('');
    subBox.hidden = false;
  }

  // 점검 필요 알림
  $('alertBox').innerHTML = issues.length
    ? `<button class="alert" type="button" data-action="issues" aria-pressed="${STATE.onlyIssues}">
         <i data-lucide="shield-alert"></i>
         <span>보안 점검이 필요한 앱 <span class="num">${issues.length}</span>개</span>
         <span style="margin-left:auto;font-weight:500">${STATE.onlyIssues ? '전체 보기' : '모아 보기'}</span>
       </button>`
    : '';

  // 태그 칩 (많이 쓴 순)
  const tagCount = {};
  active.forEach(a => splitTags(a.tags).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const tags = Object.keys(tagCount).sort((x, y) => tagCount[y] - tagCount[x] || x.localeCompare(y, 'ko'));
  const TAG_PREVIEW = 8;
  const visibleTags = STATE.tagsOpen ? tags : tags.slice(0, TAG_PREVIEW);
  if (!STATE.tagsOpen && STATE.tag && !visibleTags.includes(STATE.tag)) visibleTags.push(STATE.tag);
  $('tagChips').innerHTML = visibleTags.map(t =>
    `<button class="chip" type="button" data-tag="${escapeHtml(t)}" aria-pressed="${STATE.tag === t}"># ${escapeHtml(t)} <span class="num muted">${tagCount[t]}</span></button>`
  ).join('') + (tags.length > TAG_PREVIEW
    ? `<button class="chip chip-toggle" type="button" data-action="toggle-tags" aria-expanded="${STATE.tagsOpen}">${STATE.tagsOpen ? '태그 접기' : '태그 ' + (tags.length - TAG_PREVIEW) + '개 더 보기'} <span aria-hidden="true">${STATE.tagsOpen ? '▴' : '▾'}</span></button>`
    : '');

  // 본문 섹션
  const list = filteredApps();
  const filtering = STATE.query || STATE.category !== '전체' || STATE.sub || STATE.tag || STATE.onlyIssues;
  // 폴더로 묶어 보여 줄지: 검색어·태그·점검 모아 보기 중에는 폴더 없이 한 줄로 (찾기 쉽게, 카드에 📁 표시)
  const folderView = STATE.foldersOk && !STATE.query && !STATE.tag && !STATE.onlyIssues;
  let html = '';

  if (!active.length) {
    html = `<div class="empty"><p style="font-weight:700;color:var(--fg)">서랍이 비어 있어요</p>
      <p style="margin:.3rem 0 1rem">첫 앱을 넣어 보세요. 이름과 주소만 있으면 됩니다.</p>
      <button class="btn btn-primary" type="button" data-action="add"><i data-lucide="plus"></i>앱 추가</button></div>`;
  } else if (filtering && folderView) {
    html = appsSectionHtml(list, '찾은 앱', true);
  } else if (filtering) {
    html = `<section class="flex flex-col gap-3">
      <h2 class="sec-title">찾은 앱 <span class="count num">${list.length}개</span>
        <button class="chip" type="button" data-action="clear" style="margin-left:auto">조건 지우기</button></h2>
      ${list.length ? `<div class="app-grid">${list.map(cardHtml).join('')}</div>`
        : `<div class="empty">조건에 맞는 앱이 없어요. 검색어나 태그를 바꿔 보세요.</div>`}
    </section>`;
  } else {
    const favs = list.filter(a => a.favorite);
    const favFolders = STATE.foldersOk ? sortedFolders().filter(f => f.favorite) : [];
    const recent = active.filter(a => a.lastOpenedAt).sort((a, b) => Date.parse(b.lastOpenedAt) - Date.parse(a.lastOpenedAt)).slice(0, CONFIG.RECENT_COUNT);
    if (favs.length || favFolders.length) {
      html += `<section class="flex flex-col gap-3"><h2 class="sec-title">홈 화면 고정</h2>
        <div class="tile-grid" data-grid="fav">${favFolders.map(f => folderTileHtml(f, null, true)).join('')}${favs.map(favHtml).join('')}</div></section>`;
    }
    if (recent.length) {
      html += `<section class="flex flex-col gap-3"><h2 class="sec-title">최근에 연 앱</h2>
        <div class="recent">${recent.map(a => {
          const href = safeUrl(a.url);
          const color = /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : CONFIG.COLORS[0];
          return href ? `<a href="${escapeHtml(href)}" data-open="${escapeHtml(a.id)}">
            <span class="mini" style="background:${color}">${escapeHtml(a.icon || '📦')}</span>${escapeHtml(a.name)} <small>${timeAgo(a.lastOpenedAt)}</small></a>` : '';
        }).join('')}</div></section>`;
    }
    html += folderView ? appsSectionHtml(list, '모든 앱', false)
      : `<section class="flex flex-col gap-3"><h2 class="sec-title">모든 앱 <span class="count num">${list.length}개</span></h2>
      <div class="app-grid">${list.map(cardHtml).join('')}</div></section>`;
  }
  $('homeSections').innerHTML = html;
  showView('home');
  refreshIcons();
  writeListCache();
}

/** ===== 창(모달) ===== */
function openModal(html) {
  $('modalRoot').innerHTML = `<div class="overlay" data-action="close-modal"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  refreshIcons();
  const first = $('modalRoot').querySelector('input, select, textarea, button:not([data-action="close-modal"])');
  if (first) first.focus();
}
function closeModal() { $('modalRoot').innerHTML = ''; STATE.openFolderId = ''; }

function sheetHead(title) {
  return `<div class="sheet-head"><h2>${title}</h2>
    <button class="icon-btn" type="button" data-action="close-modal" aria-label="닫기"><i data-lucide="x"></i></button></div>`;
}

// 선택 버튼 묶음 (분류·단계·보안 상태)
function segHtml(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(o =>
    `<button type="button" data-value="${escapeHtml(o)}" aria-pressed="${o === value}">${escapeHtml(o)}</button>`).join('')}</div>`;
}

// 세부 분류 선택 버튼 (대분류가 바뀌면 다시 그림)
function subSegHtml(category, value) {
  return segHtml('subCategory', subOptions(category), value);
}

function openEditor(id) {
  const app = id ? STATE.apps.find(a => a.id === id) : null;
  // 새 앱은 지금 보고 있는 분류로 미리 골라 둠
  const startCat = CONFIG.CATEGORIES.includes(STATE.category) ? STATE.category : '개인';
  const v = app || { name: '', url: '', repoName: '', repoUrl: '', category: startCat, subCategory: STATE.sub, description: '', icon: '📦', color: CONFIG.COLORS[0], tags: '', stage: '기획', securityStatus: '잠금 적용', madeWith: 'Claude', note: '' };
  openModal(`${sheetHead(app ? '앱 수정' : '앱 추가')}
    <form id="appForm" class="flex flex-col gap-4" novalidate data-id="${escapeHtml(app ? app.id : '')}">
      <div class="grid gap-3" style="grid-template-columns:72px 1fr">
        <div class="field"><label for="fIcon">아이콘</label><input id="fIcon" class="input" maxlength="4" value="${escapeHtml(v.icon)}" style="text-align:center;font-size:1.4rem"></div>
        <div class="field"><label for="fName">앱 이름 *</label><input id="fName" class="input" maxlength="40" value="${escapeHtml(v.name)}" placeholder="예: 상담기록" required></div>
      </div>
      <div class="field"><label for="fUrl">앱 주소 *</label><input id="fUrl" class="input" type="url" inputmode="url" value="${escapeHtml(v.url)}" placeholder="https://knsupolo.github.io/앱이름" required></div>
      <div class="field"><label for="fDesc">한 줄 설명</label><input id="fDesc" class="input" maxlength="60" value="${escapeHtml(v.description)}"></div>
      <div class="field"><label>분류</label>${segHtml('category', CONFIG.CATEGORIES, v.category)}</div>
      <div class="field"><label>세부 분류</label>
        <div id="subSegBox">${subSegHtml(v.category, v.subCategory || '')}</div>
        <input id="fSubCustom" class="input" maxlength="12" placeholder="목록에 없으면 직접 입력 (예: 학급행사)" style="margin-top:.4rem">
        <p class="hint">한 번 더 누르면 선택이 풀려요. 직접 입력하면 그 이름이 저장되고 다음부터 목록에 나와요.</p></div>
      <div class="field"><label>지금 단계</label>${segHtml('stage', CONFIG.STAGES, v.stage)}</div>
      <div class="field"><label>보안 상태</label>${segHtml('securityStatus', CONFIG.SECURITY, v.securityStatus)}
        <p class="hint">"잠금 대기"나 "위험"으로 두면 홈 위쪽에 점검 알림이 뜹니다.</p></div>
      <div class="field"><label for="fTags">태그</label><input id="fTags" class="input" value="${escapeHtml(v.tags)}" placeholder="쉼표로 구분: 스키, 가족"></div>
      <div class="field"><label>카드 색</label><div class="swatches" data-seg="color">${CONFIG.COLORS.map(c =>
        `<button type="button" class="swatch" data-value="${c}" style="background:${c}" aria-label="색 ${c}" aria-pressed="${c === v.color}"></button>`).join('')}</div></div>
      <div class="field"><label>만든 도구</label>${segHtml('madeWith', CONFIG.MADE_WITH, v.madeWith)}</div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="field"><label for="fRepoName">저장소 이름</label><input id="fRepoName" class="input" value="${escapeHtml(v.repoName)}" placeholder="ski-season-2627"></div>
        <div class="field"><label for="fRepoUrl">코드 주소</label><input id="fRepoUrl" class="input" type="url" inputmode="url" value="${escapeHtml(v.repoUrl)}" placeholder="https://github.com/..."></div>
      </div>
      <div class="field"><label for="fNote">메모</label><textarea id="fNote" class="input" rows="2" maxlength="200">${escapeHtml(v.note)}</textarea>
        <p class="hint">비밀번호·키·시트 주소는 적지 마세요.</p></div>
      <p id="formErr" class="err" role="alert"></p>
      <div class="flex gap-2 justify-end">
        <button class="btn" type="button" data-action="close-modal">취소</button>
        <button id="btnSave" class="btn btn-primary" type="submit">저장</button>
      </div>
    </form>`);
}

function openArchive() {
  const archived = STATE.apps.filter(a => a.archived);
  openModal(`${sheetHead('보관함')}
    <p class="muted" style="margin-bottom:1rem">숨겨 둔 앱입니다. 되살리면 홈에 다시 나타납니다.</p>
    ${archived.length ? `<div class="flex flex-col gap-2">${archived.map(a => `
      <div class="flex items-center gap-3" style="padding:.6rem;border:1px solid var(--line);border-radius:14px">
        ${iconTile(a, 'card-icon')}
        <div style="flex:1;min-width:0"><div class="card-name">${escapeHtml(a.name)}</div>
          ${a.note ? `<div class="card-desc">${escapeHtml(a.note)}</div>` : ''}</div>
        <button class="btn" type="button" data-action="restore" data-id="${escapeHtml(a.id)}">되살리기</button>
      </div>`).join('')}</div>` : '<div class="empty">보관함이 비어 있어요.</div>'}`);
}

function openSettings() {
  const remembered = !!getSetting(CONFIG.TOKEN_KEY);
  openModal(`${sheetHead('설정')}
    <form id="pwForm" class="flex flex-col gap-3" novalidate>
      <h3 style="font-weight:700">비밀번호 바꾸기</h3>
      <div class="field"><label for="newPw1">새 비밀번호</label><input id="newPw1" class="input" type="password" autocomplete="new-password">
        <p class="hint">${CONFIG.MIN_PASSWORD}자 이상</p></div>
      <div class="field"><label for="newPw2">새 비밀번호 한 번 더</label><input id="newPw2" class="input" type="password" autocomplete="new-password"></div>
      <p id="pwErr" class="err" role="alert"></p>
      <button id="btnChangePw" class="btn btn-primary" type="submit">비밀번호 바꾸기</button>
    </form>
    <hr style="border:0;border-top:1px solid var(--line);margin:1.25rem 0">
    <div class="flex flex-col gap-2">
      <h3 style="font-weight:700">이 기기</h3>
      <p class="muted">${remembered ? '이 기기는 비밀번호를 기억하고 있어요. 다른 사람과 같이 쓰는 기기라면 지워 주세요.' : '이 기기는 비밀번호를 기억하지 않아요. 열 때마다 입력합니다.'}</p>
      ${remembered ? '<button class="btn btn-danger" type="button" data-action="forget">이 기기에서 기억 지우기</button>' : ''}
    </div>`);
}

/** ===== EVENTS: 버튼·입력 동작 ===== */

// 첫 실행: 비밀번호가 만들어져 있는지 확인 → 잠금 화면 또는 홈
async function boot() {
  STATE.token = getSetting(CONFIG.TOKEN_KEY) || tabSession.get();
  showView('loading');
  $('loadingMsg').textContent = '서랍 여는 중...';
  // 구글 서버는 한동안 안 쓰면 잠들어서 첫 응답이 느릴 수 있음 → 안내 문구
  const slowTimer = setTimeout(() => {
    $('loadingMsg').textContent = '서버를 깨우는 중이에요. 처음엔 10초쯤 걸릴 수 있어요.';
  }, CONFIG.SLOW_HINT_AFTER);
  try {
    await bootInner();
  } finally {
    clearTimeout(slowTimer);
  }
}

async function bootInner() {
  // v1.4: 입장권이 있으면 '비밀번호 있나요?' 질문(authStatus)을 건너뛰고,
  //       적어 둔 목록이 있으면 바로 서랍을 그린 뒤 뒤에서 새 목록을 받음 (서버 왕복 2번 → 0번 기다림)
  if (STATE.token && !CONFIG.DEMO) {
    const c = readListCache();
    if (c) {
      STATE.apps = c.apps; STATE.folders = c.folders || []; STATE.foldersOk = c.foldersOk !== false;
      renderHome();
      loadApps().then(() => { if (!$('modalRoot').innerHTML && !DRAG.s && !STATE.openMenuId) renderHome(); })
        .catch(e => { if (e.code === 'AUTH') handleError(e); /* 인터넷이 잠깐 안 되면 적어 둔 목록 그대로 */ });
      return;
    }
    try { await loadApps(); return renderHome(); }
    catch (e) {
      if (e.code !== 'AUTH') return renderLock('error', e.message);
      removeSetting(CONFIG.TOKEN_KEY); tabSession.del(); clearListCache(); STATE.token = '';
    }
  }
  try {
    const status = await api('authStatus');
    if (!status.hasPassword) return renderLock('setup');
    if (STATE.token) {
      // 기억된 입장권으로 바로 목록을 불러 봄. 만료됐으면 비밀번호 입력으로
      try { await loadApps(); return renderHome(); }
      catch (e) {
        if (e.code !== 'AUTH') return renderLock('error', e.message);
        removeSetting(CONFIG.TOKEN_KEY); STATE.token = '';
      }
    }
    renderLock('login');
  } catch (err) {
    renderLock('error', err.message);
  }
}

// 잠금 화면 제출
async function handleUnlock(e) {
  e.preventDefault();
  const isSetup = !!$('pw2');
  const pw = $('pw1').value;
  const errEl = $('lockErr');
  errEl.textContent = '';
  if (!pw) { errEl.textContent = '비밀번호를 입력해 주세요.'; return; }
  if (isSetup) {
    if (pw.length < CONFIG.MIN_PASSWORD) { errEl.textContent = CONFIG.MIN_PASSWORD + '자 이상으로 만들어 주세요.'; return; }
    if (pw !== $('pw2').value) { errEl.textContent = '두 비밀번호가 서로 다릅니다.'; return; }
  }
  const btn = $('btnUnlock');
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = '확인 중...';
  try {
    const res = isSetup
      ? await api('setupPassword', { newPassword: pw })
      : await api('login', { password: pw });
    STATE.token = res.token;
    if ($('rememberMe').checked) setSetting(CONFIG.TOKEN_KEY, res.token); else removeSetting(CONFIG.TOKEN_KEY);
    tabSession.set(res.token); // 같은 탭에서 앱을 다녀와도 다시 안 묻게
    await loadApps();
    renderHome();
    if (isSetup) showToast('비밀번호를 만들었어요. 잊지 않게 따로 적어 두세요.');
  } catch (err) {
    STATE.token = '';
    errEl.textContent = err.message;
    btn.disabled = false; btn.textContent = isSetup ? '비밀번호 만들고 시작' : '열기';
    $('pw1').select();
  }
}

// 앱 추가·수정 저장
async function handleSave(e) {
  e.preventDefault();
  const form = $('appForm');
  const errEl = $('formErr');
  const pick = name => { const b = form.querySelector(`[data-seg="${name}"] [aria-pressed="true"]`); return b ? b.dataset.value : ''; };
  const row = {
    name: $('fName').value.trim(),
    url: $('fUrl').value.trim(),
    description: $('fDesc').value.trim(),
    icon: $('fIcon').value.trim() || '📦',
    color: pick('color') || CONFIG.COLORS[0],
    category: pick('category'),
    subCategory: ($('fSubCustom').value.trim() || pick('subCategory')).slice(0, 12),
    stage: pick('stage'),
    securityStatus: pick('securityStatus'),
    madeWith: pick('madeWith'),
    tags: splitTags($('fTags').value).join(', '),
    repoName: $('fRepoName').value.trim(),
    repoUrl: $('fRepoUrl').value.trim(),
    note: $('fNote').value.trim(),
  };
  if (form.dataset.id) row.id = form.dataset.id;

  // 입력 확인
  errEl.textContent = '';
  if (!row.name) { errEl.textContent = '앱 이름을 입력해 주세요.'; $('fName').focus(); return; }
  if (!safeUrl(row.url)) { errEl.textContent = '앱 주소는 https:// 로 시작해야 합니다.'; $('fUrl').focus(); return; }
  if (row.repoUrl && !safeUrl(row.repoUrl)) { errEl.textContent = '코드 주소는 https:// 로 시작해야 합니다.'; $('fRepoUrl').focus(); return; }
  const dup = STATE.apps.find(a => a.id !== row.id && a.name.trim() === row.name);
  if (dup) { errEl.textContent = `"${row.name}" 이름의 앱이 이미 있어요${dup.archived ? ' (보관함)' : ''}.`; $('fName').focus(); return; }
  // Gemini 키(AIza…)나 GAS 배포 주소(AKfyc…)처럼 보이는 값은 저장하지 않음
  if (/AIza[0-9A-Za-z_\-]{20,}|AKfyc[0-9A-Za-z_\-]{20,}/.test(row.note)) { errEl.textContent = '메모에 키나 서버 주소처럼 보이는 값이 있어요. 지우고 저장해 주세요.'; $('fNote').focus(); return; }

  await withLoading($('btnSave'), async () => {
    await api('upsertApp', { app: row });
    await loadApps();
    closeModal();
    renderHome();
    showToast(row.id ? '저장했어요.' : '"' + row.name + '"을(를) 서랍에 넣었어요.');
  });
}

// 비밀번호 바꾸기
async function handleChangePw(e) {
  e.preventDefault();
  const p1 = $('newPw1').value, p2 = $('newPw2').value, errEl = $('pwErr');
  errEl.textContent = '';
  if (p1.length < CONFIG.MIN_PASSWORD) { errEl.textContent = CONFIG.MIN_PASSWORD + '자 이상으로 정해 주세요.'; return; }
  if (p1 !== p2) { errEl.textContent = '두 비밀번호가 서로 다릅니다.'; return; }
  await withLoading($('btnChangePw'), async () => {
    const res = await api('changePassword', { newPassword: p1 });
    STATE.token = res.token;
    if (getSetting(CONFIG.TOKEN_KEY)) setSetting(CONFIG.TOKEN_KEY, res.token);
    if (tabSession.get()) tabSession.set(res.token);
    closeModal();
    showToast('비밀번호를 바꿨어요. 다른 기기는 모두 잠겼으니 새 비밀번호로 열어 주세요.');
  });
}

// 즐겨찾기·보관 등 바로 바뀌는 작업: 화면 먼저 바꾸고, 실패하면 되돌림
async function quickUpdate(id, field, value, action, doneMsg) {
  const app = STATE.apps.find(a => a.id === id);
  if (!app) return;
  const before = app[field];
  app[field] = value;
  STATE.openMenuId = '';
  renderHome();
  try {
    await api(action, { id, [field]: value });
    if (doneMsg) showToast(doneMsg);
  } catch (err) {
    app[field] = before;
    if (err.code !== 'AUTH') renderHome();
    handleError(err);
  }
}

// '마지막으로 연 시각' 기록: 페이지를 떠나는 중에도 서버에 닿도록 sendBeacon(되돌려 받는 답은 필요 없음)
function markOpenedBeacon(id) {
  try {
    if (!CONFIG.DEMO && CONFIG.GAS_URL && navigator.sendBeacon) {
      const body = new Blob([JSON.stringify({ action: 'markOpened', token: STATE.token, payload: { id } })], { type: 'text/plain;charset=utf-8' });
      if (navigator.sendBeacon(CONFIG.GAS_URL, body)) return;
    }
  } catch (e) { /* 아래 방식으로 */ }
  api('markOpened', { id }).catch(() => {});
}

// 화면 전체 클릭을 한곳에서 처리
document.addEventListener('click', e => {
  const t = e.target;

  // 앱 열기 → 마지막으로 연 시각 기록 (실패해도 앱은 열림)
  const open = t.closest('[data-open]');
  if (open) {
    const app = STATE.apps.find(a => a.id === open.dataset.open);
    // 앱은 같은 탭에서 열림(뒤로가기·되돌아가기가 자연스럽게) → 화면이 바뀌어도 기록이 끊기지 않게 sendBeacon 사용
    if (app) { app.lastOpenedAt = new Date().toISOString(); markOpenedBeacon(app.id); }
    return;
  }

  // 선택 버튼 묶음
  const segBtn = t.closest('[data-seg] [data-value]');
  if (segBtn) {
    const group = segBtn.parentElement.dataset.seg;
    const wasOn = segBtn.getAttribute('aria-pressed') === 'true';
    segBtn.parentElement.querySelectorAll('[data-value]').forEach(b => b.setAttribute('aria-pressed', String(b === segBtn)));
    // 세부 분류는 다시 누르면 선택 해제
    if (group === 'subCategory' && wasOn) segBtn.setAttribute('aria-pressed', 'false');
    // 대분류를 바꾸면 세부 분류 선택지를 그 분류 것으로 바꿈
    if (group === 'category' && !wasOn) $('subSegBox').innerHTML = subSegHtml(segBtn.dataset.value, '');
    return;
  }

  const cat = t.closest('[data-cat]');
  if (cat) { STATE.category = cat.dataset.cat; STATE.sub = ''; renderHome(); return; }
  const sub = t.closest('[data-sub]');
  if (sub) { STATE.sub = sub.dataset.sub; renderHome(); return; }
  const tag = t.closest('[data-tag]');
  if (tag) { STATE.tag = STATE.tag === tag.dataset.tag ? '' : tag.dataset.tag; renderHome(); return; }

  const el = t.closest('[data-action]');
  const action = el ? el.dataset.action : '';
  // 메뉴 바깥을 누르면 메뉴 닫기
  if (STATE.openMenuId && action !== 'menu' && !t.closest('.menu')) { STATE.openMenuId = ''; renderHome(); }
  if (!el) return;
  const id = el.dataset.id;

  switch (action) {
    case 'close-modal': if (el === t || el.tagName === 'BUTTON') closeModal(); break;
    case 'add': openEditor(); break;
    case 'menu': STATE.openMenuId = STATE.openMenuId === id ? '' : id; renderHome(); break;
    case 'edit': STATE.openMenuId = ''; renderHome(); openEditor(id); break;
    case 'repo': { const a = STATE.apps.find(x => x.id === id); const u = a && safeUrl(a.repoUrl); STATE.openMenuId = ''; renderHome(); if (u) window.open(u, '_blank', 'noopener'); break; }
    case 'fav': { const a = STATE.apps.find(x => x.id === id); if (a) quickUpdate(id, 'favorite', !a.favorite, 'setFavorite', a.favorite ? '홈 화면 고정을 풀었어요.' : '📌 홈 화면에 고정했어요.'); break; }
    case 'pm-fav': { const a = STATE.apps.find(x => x.id === id); closeModal(); if (a) quickUpdate(id, 'favorite', !a.favorite, 'setFavorite', a.favorite ? '홈 화면 고정을 풀었어요.' : '📌 ' + a.name + ' 앱을 홈 화면에 고정했어요.'); break; }
    case 'pm-edit': closeModal(); openEditor(id); break;
    case 'pm-archive': closeModal(); quickUpdate(id, 'archived', true, 'setArchived', '보관함으로 옮겼어요. 보관함에서 되살릴 수 있어요.'); break;
    case 'archive': quickUpdate(id, 'archived', true, 'setArchived', '보관함으로 옮겼어요. 보관함에서 되살릴 수 있어요.'); break;
    case 'restore': quickUpdate(id, 'archived', false, 'setArchived', '되살렸어요.'); openArchive(); break;
    case 'toggle-tags': STATE.tagsOpen = !STATE.tagsOpen; renderHome(); break;
    case 'issues': STATE.onlyIssues = !STATE.onlyIssues; renderHome(); break;
    case 'clear': STATE.query = ''; STATE.category = '전체'; STATE.sub = ''; STATE.tag = ''; STATE.onlyIssues = false; $('searchInput').value = ''; renderHome(); break;
    case 'bad-url': showToast('이 앱의 주소가 올바르지 않아요. 수정에서 주소를 확인해 주세요.', 'error'); break;
    case 'forget': removeSetting(CONFIG.TOKEN_KEY); clearListCache(); writeListCache(); closeModal(); showToast('이 기기에서 기억을 지웠어요. 다음부터는 비밀번호를 입력합니다.'); break;
  }
});

// 폼 제출은 한곳에서
document.addEventListener('submit', e => {
  if (e.target.id === 'lockForm') handleUnlock(e);
  else if (e.target.id === 'appForm') handleSave(e);
  else if (e.target.id === 'pwForm') handleChangePw(e);
});

// 오류 화면의 다시 시도
document.addEventListener('click', e => { if (e.target.closest('#btnRetry')) boot(); });

// 상단 버튼
$('btnAdd').addEventListener('click', () => openEditor());
$('btnArchive').addEventListener('click', openArchive);
$('btnSettings').addEventListener('click', openSettings);
$('btnLock').addEventListener('click', () => {
  if (STATE.token) api('logout').catch(() => {}); // 서버에서도 이 입장권을 지움 (실패해도 화면은 잠금)
  STATE.token = ''; STATE.apps = []; closeModal();
  removeSetting(CONFIG.TOKEN_KEY); tabSession.del(); clearListCache();
  renderLock('login');
});

// 검색: 글자를 칠 때마다 (0.2초 쉬었다가) 다시 그림
let searchTimer;
$('searchInput').addEventListener('input', e => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    STATE.query = e.target.value;
    renderHome();
    $('searchInput').focus();
  }, 200);
});

// 다른 탭·앱에 다녀오면 목록 새로 받기 (다른 기기에서 고친 내용 반영)
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  if (!STATE.token || $('homeView').hidden || $('modalRoot').innerHTML) return;
  if (Date.now() - STATE.loadedAt < CONFIG.REFRESH_AFTER) return;
  try { await loadApps(); if (!$('modalRoot').innerHTML) renderHome(); }
  catch (err) { if (err.code === 'AUTH') handleError(err); /* 그 밖의 오류는 조용히 넘김: 기존 목록 유지 */ }
});

// 인터넷 연결이 끊기거나 다시 연결될 때 알려 주기
window.addEventListener('offline', () => showToast('인터넷 연결이 끊겼어요. 저장은 연결된 뒤에 해 주세요.', 'error'));
window.addEventListener('online', () => showToast('다시 연결됐어요.'));

// Esc 키로 창·메뉴 닫기
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('modalRoot').innerHTML) closeModal();
  else if (STATE.openMenuId) { STATE.openMenuId = ''; renderHome(); }
});

/** ===== FOLDERS: 폴더 (v1.2, 2026-12-28) =====
 * 컴퓨터처럼 '새 폴더'를 만들고 앱을 넣는다. 폴더 정보는 구글 시트(Folders 시트 + Apps 시트 folderId 칸)에
 * 저장돼서 패드·폰·PC 어디서 열어도 같게 보인다.
 * 넣는 방법 3가지
 *  1) 끌어서 놓기: PC는 마우스로 바로 끌기, 패드·폰은 앱을 0.4초 꾹 누른 채 끌기
 *     - 폴더 위에 놓기 → 그 폴더에 넣기 / 아래 '새 폴더' 칸에 놓기 → 새 폴더 만들어 넣기
 *     - 다른 앱 위에 놓기 → 순서 바꾸기 / 폴더 안에서 위쪽 '폴더 밖으로' 칸에 놓기 → 빼기
 *  2) 꾹 눌렀다 그냥 떼기(PC는 오른쪽 클릭) → '폴더로 옮기기' 창
 *  3) 앱 카드 ⋯ 메뉴 → '폴더로 옮기기', 폴더 안 '+ 앱 넣기'(여러 개 한 번에)
 */
const PRESS_MS = 420;       // 이만큼 누르고 있으면 '잡힘'
const MOVE_TOL_TOUCH = 10;  // 잡히기 전에 이만큼 움직이면 스크롤로 봄
const MOVE_TOL_MOUSE = 6;   // 마우스는 이만큼 움직이면 끌기 시작

const bySort = (a, b) => (Number(a.sortOrder) || 999) - (Number(b.sortOrder) || 999) || String(a.name).localeCompare(b.name, 'ko');
function folderById(id) { return STATE.folders.find(f => f.id === id); }
function folderOf(app) { return app && app.folderId ? folderById(app.folderId) : null; }
function appsInFolder(fid) { return STATE.apps.filter(a => !a.archived && a.folderId === fid).sort(bySort); }
function sortedFolders() { return STATE.folders.slice().sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)); }

// 화면과 체험 서버가 같이 쓰는 계산 (서버 Folders.gs와 같은 규칙)
function opMove(apps, ids, fid) {
  let max = apps.reduce((m, a) => Math.max(m, Number(a.sortOrder) || 0), 0);
  ids.forEach(id => {
    const a = apps.find(x => x.id === id);
    if (!a || (a.folderId || '') === fid) return;
    a.folderId = fid; a.sortOrder = ++max; // 옮긴 곳의 맨 끝
  });
}
function opReorder(apps, ids) {
  const items = ids.map(id => apps.find(a => a.id === id)).filter(Boolean);
  const slots = items.map(a => Number(a.sortOrder) || 0).sort((x, y) => x - y);
  for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
  items.forEach((a, i) => { a.sortOrder = slots[i]; });
}
function opReorderFolders(folders, ids) {
  const pos = {}; ids.forEach((id, i) => { pos[id] = i + 1; });
  let next = ids.length;
  folders.slice().sort((a, b) => a.sortOrder - b.sortOrder).forEach(f => { f.sortOrder = pos[f.id] || ++next; });
}
// 일부만 보이는 상태에서 순서를 바꿨을 때: 전체 순서 안에서 그 자리들만 새 순서로 채움
function mergeOrder(fullIds, newSubset) {
  const set = new Set(newSubset); let k = 0;
  return fullIds.map(id => (set.has(id) ? newSubset[k++] : id));
}

/** 폴더: 아이폰 폴더처럼 작은 아이콘(안의 앱 4개 미리보기) + 이름, 오른쪽 위 별 = 즐겨찾기 켜기/끄기
 *  inFav = 즐겨찾기 칸에 나온 것(거기서는 끌어서 순서 바꾸기 대신 열기·별·놓기만) */
function folderTileHtml(folder, shownApps, inFav) {
  const inside = appsInFolder(folder.id);
  const peek = inside.slice(0, 4);
  // v1.5: 폴더마다 다른 파스텔 색 (폴더 순서대로 6가지 색을 돌려 씀)
  const tone = Math.max(0, sortedFolders().findIndex(f => f.id === folder.id)) % 6;
  const icon = peek.length
    ? `<div class="tile-icon folder-icon" data-tone="${tone}" aria-hidden="true">${peek.map(a => {
        const c = /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : CONFIG.COLORS[0];
        return `<span style="background:${c}">${escapeHtml(a.icon || '📦')}</span>`;
      }).join('')}</div>`
    : `<div class="tile-icon folder-icon empty" data-tone="${tone}" aria-hidden="true">📁</div>`;
  const n = shownApps ? shownApps.length : inside.length;
  const fav = !!folder.favorite;
  return `<article class="tile ftile" data-press-folder="${escapeHtml(folder.id)}"${inFav ? '' : ` data-drag-folder="${escapeHtml(folder.id)}"`} data-drop-folder="${escapeHtml(folder.id)}">
    <button class="card-link" type="button" data-action="open-folder" data-id="${escapeHtml(folder.id)}" aria-label="${escapeHtml(folder.name)} 폴더 열기, 앱 ${n}개"></button>
    <div class="tile-icon-wrap">${icon}
      <button class="tile-star ${fav ? 'on' : ''}" type="button" data-action="folder-fav" data-id="${escapeHtml(folder.id)}"
        aria-pressed="${fav}" aria-label="${escapeHtml(folder.name)} 폴더 ${fav ? '홈 화면 고정 풀기' : '홈 화면 고정'}">${fav ? '★' : '☆'}</button></div>
    <div class="tile-name">${escapeHtml(folder.name)}</div>
  </article>`;
}

/** '모든 앱'(또는 분류로 찾은 앱) 칸: 폴더 먼저, 그다음 폴더 밖 앱 */
function appsSectionHtml(list, title, withClear) {
  const showAllFolders = STATE.category === '전체' && !STATE.sub;
  const folders = sortedFolders()
    .map(f => ({ f, shown: list.filter(a => a.folderId === f.id) }))
    .filter(x => showAllFolders || x.shown.length);
  const loose = list.filter(a => !folderOf(a));
  const head = `<h2 class="sec-title">${title} <span class="count num">${list.length}개</span>
      <span style="margin-left:auto;display:flex;gap:.4rem">
        <button class="chip" type="button" data-action="new-folder"><i data-lucide="folder-plus"></i>새 폴더</button>
        ${withClear ? '<button class="chip" type="button" data-action="clear">조건 지우기</button>' : ''}
      </span></h2>`;
  const hint = !STATE.folders.length && list.length > 1
    ? `<p class="hint" style="margin-top:-.2rem">새 폴더를 만든 뒤 앱을 끌어다 놓거나, 앱을 꾹 눌러(PC는 오른쪽 클릭) '폴더로 옮기기'를 골라 보세요.</p>` : '';
  const body = folders.length || loose.length
    ? (folders.length ? `<div class="tile-grid" data-grid="folders">${folders.map(x => folderTileHtml(x.f, showAllFolders ? null : x.shown)).join('')}</div>` : '')
      + (loose.length ? `<div class="app-grid" data-grid="main">${loose.map(cardHtml).join('')}</div>` : '')
    : `<div class="empty">조건에 맞는 앱이 없어요.</div>`;
  return `<section class="flex flex-col gap-3">${head}${hint}${body}</section>`;
}

/** 폴더 안을 보여 주는 창 */
function openFolder(id, keepScroll) {
  const f = folderById(id);
  if (!f) { STATE.openFolderId = ''; closeModal(); return; }
  STATE.openFolderId = id;
  const prevSheet = $('modalRoot').querySelector('.sheet');
  const scrollTop = keepScroll && prevSheet ? prevSheet.scrollTop : 0;
  const apps = appsInFolder(id);
  openModal(`<div data-folder-sheet="${escapeHtml(id)}">${sheetHead('📁 ' + escapeHtml(f.name))}
    <div class="flex flex-wrap gap-2" style="margin-bottom:.8rem">
      <button class="btn btn-primary" type="button" data-action="folder-pick" data-id="${escapeHtml(id)}"><i data-lucide="plus"></i>앱 넣기</button>
      <button class="btn" type="button" data-action="folder-rename" data-id="${escapeHtml(id)}"><i data-lucide="pencil"></i>이름 바꾸기</button>
      <button class="btn btn-danger" type="button" data-action="folder-delete" data-id="${escapeHtml(id)}"><i data-lucide="folder-x"></i>폴더 지우기</button>
    </div>
    <div class="drop-out" data-drop-out="1"><i data-lucide="log-out"></i>여기에 놓으면 폴더 밖으로</div>
    ${apps.length ? `<p class="hint" style="margin:0 0 .6rem">끌어서 순서를 바꿔요. 꾹 눌렀다 떼면(PC는 오른쪽 클릭) 다른 폴더로 옮기거나 뺄 수 있어요.</p>
      <div class="folder-list" data-folder-list="${escapeHtml(id)}">${apps.map(folderRowHtml).join('')}</div>`
      : `<div class="empty">아직 비어 있어요.<br>'앱 넣기'를 누르거나, 홈에서 앱을 이 폴더 위로 끌어다 놓아 주세요.</div>`}
  </div>`);
  const sheet = $('modalRoot').querySelector('.sheet');
  if (sheet && scrollTop) sheet.scrollTop = scrollTop;
}

function folderRowHtml(app) {
  return `<div class="frow" data-press-app="${escapeHtml(app.id)}" data-drag-app="${escapeHtml(app.id)}">
    ${openLink(app, 'card-link', '')}
    ${iconTile(app)}
    <div class="card-body"><div class="card-name">${escapeHtml(app.name)}</div>
      ${app.description ? `<div class="card-desc">${escapeHtml(app.description)}</div>` : ''}</div>
    <div class="card-actions" style="margin:0">
      <button class="icon-btn" type="button" data-action="move-app" data-id="${escapeHtml(app.id)}" aria-label="${escapeHtml(app.name)} 옮기기"><i data-lucide="folder-input"></i></button>
    </div>
  </div>`;
}

/** '폴더로 옮기기' 창 (꾹 누르기·오른쪽 클릭·⋯ 메뉴에서) */
function openMoveSheet(appId) {
  const app = STATE.apps.find(a => a.id === appId);
  if (!app) return;
  const cur = app.folderId && folderById(app.folderId) ? app.folderId : '';
  const folders = sortedFolders();
  openModal(`${sheetHead('"' + escapeHtml(app.name) + '" 옮기기')}
    <div class="flex flex-col gap-2">
      ${folders.map(f => `<button class="move-opt" type="button" data-action="move-to" data-id="${escapeHtml(app.id)}" data-folder="${escapeHtml(f.id)}" aria-pressed="${f.id === cur}">
        <span aria-hidden="true">📁</span><span style="flex:1;min-width:0;overflow-wrap:anywhere">${escapeHtml(f.name)}</span>
        <span class="muted num text-sm">${f.id === cur ? '지금 여기' : appsInFolder(f.id).length + '개'}</span></button>`).join('')}
      ${cur ? `<button class="move-opt" type="button" data-action="move-to" data-id="${escapeHtml(app.id)}" data-folder=""><span aria-hidden="true">↩️</span>폴더 밖으로 빼기</button>` : ''}
      ${!folders.length ? '<p class="muted">아직 폴더가 없어요. 아래에서 새로 만들어 넣어 주세요.</p>' : ''}
    </div>
    <form id="newFolderForm" class="flex flex-col gap-2" style="margin-top:1rem" data-apps="${escapeHtml(app.id)}" novalidate>
      <label for="nfName" style="font-weight:600;font-size:.85rem">새 폴더 만들어 넣기</label>
      <div class="flex gap-2"><input id="nfName" class="input" maxlength="${CONFIG.FOLDER_NAME_MAX}" placeholder="예: 아이 학습">
        <button class="btn btn-primary" type="submit">만들기</button></div>
      <p id="nfErr" class="err" role="alert"></p>
    </form>`);
}

/** 새 폴더 / 이름 바꾸기 창 */
function openFolderName(opts) {
  const f = opts.id ? folderById(opts.id) : null;
  openModal(`${sheetHead(f ? '폴더 이름 바꾸기' : '새 폴더')}
    <form id="newFolderForm" class="flex flex-col gap-3" data-id="${escapeHtml(f ? f.id : '')}" data-apps="${escapeHtml((opts.appIds || []).join(','))}" novalidate>
      <div class="field"><label for="nfName">폴더 이름</label>
        <input id="nfName" class="input" maxlength="${CONFIG.FOLDER_NAME_MAX}" value="${escapeHtml(f ? f.name : '')}" placeholder="예: 아이 학습">
        <p class="hint">${CONFIG.FOLDER_NAME_MAX}자까지.${opts.appIds && opts.appIds.length ? ' 만들면 끌어 온 앱이 바로 들어가요.' : ''}</p></div>
      <p id="nfErr" class="err" role="alert"></p>
      <div class="flex gap-2 justify-end">
        <button class="btn" type="button" data-action="close-modal">취소</button>
        <button class="btn btn-primary" type="submit">${f ? '바꾸기' : '만들기'}</button>
      </div>
    </form>`);
}

/** 폴더 지우기 확인 */
function openFolderDelete(id) {
  const f = folderById(id);
  if (!f) return;
  const n = appsInFolder(id).length;
  openModal(`${sheetHead('폴더 지우기')}
    <p style="margin-bottom:1rem">"${escapeHtml(f.name)}" 폴더를 지울까요? ${n ? '안에 있는 앱 ' + n + '개는 지워지지 않고 폴더 밖으로 나와요.' : '빈 폴더예요.'}</p>
    <div class="flex gap-2 justify-end">
      <button class="btn" type="button" data-action="open-folder" data-id="${escapeHtml(id)}">취소</button>
      <button class="btn btn-danger" type="button" data-action="folder-delete-yes" data-id="${escapeHtml(id)}">폴더 지우기</button>
    </div>`);
}

/** 폴더에 여러 앱 한 번에 넣기 */
function openFolderPicker(fid) {
  const f = folderById(fid);
  if (!f) return;
  const cands = STATE.apps.filter(a => !a.archived && a.folderId !== fid).sort((a, b) => (folderOf(a) ? 1 : 0) - (folderOf(b) ? 1 : 0) || bySort(a, b));
  openModal(`${sheetHead('"' + escapeHtml(f.name) + '"에 넣을 앱')}
    <form id="pickForm" class="flex flex-col gap-2" data-folder="${escapeHtml(fid)}" novalidate>
      ${cands.length ? cands.map(a => {
        const other = folderOf(a);
        return `<label class="pick-row">
          <input type="checkbox" name="pick" value="${escapeHtml(a.id)}">
          ${iconTile(a, 'card-icon mini-icon')}
          <span style="flex:1;min-width:0"><span class="card-name">${escapeHtml(a.name)}</span>
            ${other ? `<span class="card-desc">지금 📁 ${escapeHtml(other.name)}에 있음</span>` : ''}</span>
        </label>`;
      }).join('') : '<div class="empty">넣을 수 있는 앱이 없어요.</div>'}
      <div class="flex gap-2 justify-end" style="margin-top:.6rem">
        <button class="btn" type="button" data-action="open-folder" data-id="${escapeHtml(fid)}">취소</button>
        ${cands.length ? '<button class="btn btn-primary" type="submit">넣기</button>' : ''}
      </div>
    </form>`);
}

/** 폴더 작업 공통: 화면 먼저 바꾸고 서버에 저장, 실패하면 서버 내용으로 되돌림 */
function rerenderAll() {
  if (!$('homeView').hidden) renderHome();
  if (STATE.openFolderId && $('modalRoot').querySelector('[data-folder-sheet]')) openFolder(STATE.openFolderId, true);
}
async function folderSync(localChange, call, doneMsg) {
  if (localChange) localChange();
  rerenderAll();
  try {
    await call();
    if (doneMsg) showToast(doneMsg);
  } catch (err) {
    handleError(err);
    if (err && err.code === 'AUTH') return;
    try { await loadApps(); rerenderAll(); } catch (e) { /* 다음 새로고침 때 맞춰짐 */ }
  }
}

function moveAppsTo(ids, fid, msg) {
  const f = fid ? folderById(fid) : null;
  return folderSync(() => opMove(STATE.apps, ids, fid), () => api('moveApps', { ids, folderId: fid }),
    msg || (fid ? '📁 ' + (f ? f.name : '폴더') + '에 넣었어요.' : '폴더 밖으로 뺐어요.'));
}

async function handleFolderForm(e) {
  e.preventDefault();
  const form = e.target;
  const name = $('nfName').value.replace(/[<>]/g, '').trim().slice(0, CONFIG.FOLDER_NAME_MAX);
  const errEl = $('nfErr');
  const id = form.dataset.id || '';
  const appIds = (form.dataset.apps || '').split(',').filter(Boolean);
  errEl.textContent = '';
  if (!name) { errEl.textContent = '폴더 이름을 입력해 주세요.'; $('nfName').focus(); return; }
  if (STATE.folders.some(f => f.id !== id && f.name === name)) { errEl.textContent = '"' + name + '" 폴더가 이미 있어요.'; return; }
  const btn = form.querySelector('[type="submit"]');
  if (id) { // 이름 바꾸기
    const f = folderById(id);
    closeModal();
    openFolder(id);
    return folderSync(() => { f.name = name; }, () => api('saveFolder', { folder: { id, name } }), '이름을 바꿨어요.');
  }
  await withLoading(btn, async () => {
    const res = await api('saveFolder', { folder: { name, appIds } });
    await loadApps();
    closeModal();
    if (appIds.length) { STATE.openFolderId = ''; renderHome(); showToast('📁 ' + name + ' 폴더를 만들고 넣었어요.'); }
    else { renderHome(); openFolder(res.id); showToast('📁 ' + name + ' 폴더를 만들었어요. 앱을 넣어 보세요.'); }
  });
}

async function handlePickForm(e) {
  e.preventDefault();
  const fid = e.target.dataset.folder;
  const ids = Array.from(e.target.querySelectorAll('input[name="pick"]:checked')).map(i => i.value);
  if (!ids.length) { showToast('넣을 앱을 골라 주세요.', 'error'); return; }
  openFolder(fid);
  moveAppsTo(ids, fid, '앱 ' + ids.length + '개를 넣었어요.');
}

/** ===== 끌어서 놓기 (마우스 + 터치) ===== */
const DRAG = { s: null, suppressUntil: 0, lastTouch: 0 };

function dragSourceOf(target) {
  if (!target || !target.closest) return null;
  if (target.closest('.card-actions, .tile-star, .menu, input, textarea, .pm-sheet')) return null;
  // v1.4: 끌기 칸(data-drag-*)뿐 아니라 꾹 누르기 메뉴만 있는 칸(data-press-*: 홈 화면 고정 타일)도
  const el = target.closest('[data-drag-app], [data-drag-folder], [data-press-app], [data-press-folder]');
  if (!el || el.closest('.drag-ghost')) return null;
  return el;
}

function newDrag(el, x, y, touch) {
  const inSheet = !!el.closest('.sheet');
  return {
    el, touch, x0: x, y0: y, x, y, armed: !touch, active: false, timer: 0,
    kind: (el.dataset.dragApp || el.dataset.pressApp) ? 'app' : 'folder',
    id: el.dataset.dragApp || el.dataset.dragFolder || el.dataset.pressApp || el.dataset.pressFolder,
    pressOnly: !(STATE.foldersOk && (el.dataset.dragApp || el.dataset.dragFolder)),   // 꾹 누르기 메뉴만, 끌기는 안 됨
    ctx: inSheet ? 'folder' : 'main',
    scroller: inSheet ? el.closest('.sheet') : null,
    ghost: null, bar: null, target: null, place: '', raf: 0,
  };
}

function startDrag(s) {
  s.active = true;
  STATE.openMenuId = '';
  document.querySelectorAll('.menu').forEach(m => m.remove());
  const r = s.el.getBoundingClientRect();
  s.dx = s.x - r.left; s.dy = s.y - r.top;
  const g = s.el.cloneNode(true);
  g.removeAttribute('data-drag-app'); g.removeAttribute('data-drag-folder'); g.removeAttribute('data-drop-folder');
  g.classList.remove('press-armed');
  g.classList.add('drag-ghost');
  g.style.width = r.width + 'px';
  g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
  document.body.appendChild(g);
  s.ghost = g;
  s.el.classList.remove('press-armed');
  s.el.classList.add('drag-src');
  document.body.classList.add('is-dragging');
  if (s.kind === 'app' && s.ctx === 'main') {
    const bar = document.createElement('div');
    bar.className = 'drop-bar'; bar.dataset.dropNew = '1';
    bar.innerHTML = '<span aria-hidden="true">📁＋</span>여기에 놓으면 새 폴더';
    document.body.appendChild(bar);
    s.bar = bar;
  }
  const loop = () => { if (!s.active) return; autoScroll(s); s.raf = requestAnimationFrame(loop); };
  s.raf = requestAnimationFrame(loop);
}

function autoScroll(s) {
  const EDGE = 80, STEP = 14;
  if (s.scroller) {
    const r = s.scroller.getBoundingClientRect();
    if (s.y < r.top + EDGE) s.scroller.scrollTop -= STEP;
    else if (s.y > r.bottom - EDGE) s.scroller.scrollTop += STEP;
  } else {
    if (s.y < EDGE + 40) window.scrollBy(0, -STEP);
    else if (s.y > window.innerHeight - EDGE) window.scrollBy(0, STEP);
  }
  findTarget(s);
}

function clearTarget(s) {
  if (s.target) s.target.classList.remove('drop-into', 'drop-before', 'drop-after');
  s.target = null; s.place = '';
}

function findTarget(s) {
  const under = document.elementFromPoint(s.x, s.y);
  let t = null, place = '';
  if (under && under.closest) {
    if (s.ctx === 'main' && s.kind === 'app') {
      t = under.closest('[data-drop-new]') || under.closest('#homeSections [data-drop-folder]');
      if (t) place = 'into';
      else { t = under.closest('#homeSections [data-grid="main"] [data-drag-app]'); if (t) place = 'reorder'; }
    } else if (s.ctx === 'main' && s.kind === 'folder') {
      t = under.closest('#homeSections [data-drop-folder]'); if (t) place = 'reorder';
    } else if (s.ctx === 'folder' && s.kind === 'app') {
      t = under.closest('[data-drop-out]');
      if (t) place = 'into';
      else { t = under.closest('[data-folder-list] [data-drag-app]'); if (t) place = 'reorder'; }
    }
  }
  if (t === s.el) { t = null; place = ''; }
  let side = '';
  if (t && place === 'reorder') {
    const r = t.getBoundingClientRect();
    const singleCol = s.ctx === 'folder' || r.width > (t.parentElement.getBoundingClientRect().width * 0.6);
    side = singleCol ? (s.y < r.top + r.height / 2 ? 'before' : 'after') : (s.x < r.left + r.width / 2 ? 'before' : 'after');
  }
  if (t !== s.target || side !== s.side) {
    clearTarget(s);
    if (t) { t.classList.add(place === 'into' ? 'drop-into' : 'drop-' + side); s.target = t; s.place = place; }
    s.side = side;
  }
}

function moveDrag(s, x, y) {
  s.x = x; s.y = y;
  if (!s.active) return;
  s.ghost.style.left = (x - s.dx) + 'px';
  s.ghost.style.top = (y - s.dy) + 'px';
  findTarget(s);
}

function endDrag(s, drop) {
  clearTimeout(s.timer);
  if (s.el) s.el.classList.remove('press-armed', 'drag-src');
  if (!s.active) return;
  s.active = false;
  cancelAnimationFrame(s.raf);
  if (s.ghost) s.ghost.remove();
  if (s.bar) s.bar.remove();
  document.body.classList.remove('is-dragging');
  const target = s.target, place = s.place, side = s.side;
  clearTarget(s);
  DRAG.suppressUntil = Date.now() + 450;
  if (!drop || !target) return;
  doDrop(s, target, place, side);
}

function doDrop(s, target, place, side) {
  if (s.kind === 'app' && place === 'into') {
    if (target.dataset.dropNew) return openFolderName({ appIds: [s.id] });
    if (target.dataset.dropOut) return moveAppsTo([s.id], '');
    if (target.dataset.dropFolder) return moveAppsTo([s.id], target.dataset.dropFolder);
  }
  if (place !== 'reorder') return;
  const grid = target.parentElement;
  const attr = s.kind === 'app' ? 'dragApp' : 'dragFolder';
  const sel = s.kind === 'app' ? '[data-drag-app]' : '[data-drag-folder]';
  const ids = Array.from(grid.querySelectorAll(':scope > ' + sel)).map(el => el.dataset[attr]).filter(id => id !== s.id);
  const tid = target.dataset[attr];
  let at = ids.indexOf(tid);
  if (at === -1) return;
  if (side === 'after') at += 1;
  ids.splice(at, 0, s.id);
  if (s.kind === 'app') {
    folderSync(() => opReorder(STATE.apps, ids), () => api('reorderApps', { ids }));
  } else {
    const full = mergeOrder(sortedFolders().map(f => f.id), ids);
    folderSync(() => opReorderFolders(STATE.folders, full), () => api('reorderFolders', { ids: full }));
  }
}

// 꾹 눌렀다 그냥 뗐을 때(또는 오른쪽 클릭): 메뉴 창
function pressMenu(s) {
  openPressMenu(s.kind, s.id);
}

/** ===== 꾹 누르기 메뉴 (v1.4, 2026-12-29 운용샘 요청) =====
 * 앱: 정보(분류·단계·잠금·태그·만든 도구·마지막으로 연 날·주소) + 열기 / 홈 화면 고정 / 설정 바꾸기 / 폴더로 옮기기 / 코드 보기 / 보관함으로
 * 폴더: 열기 / 이름 바꾸기 / 홈 화면 고정 / 앱 넣기 / 폴더 지우기
 * (꾹 누른 채 끌면 지금처럼 순서 바꾸기·폴더에 넣기. 그냥 떼면 이 메뉴. PC는 오른쪽 클릭)
 */
function pmBtn(action, id, icon, label, cls) {
  return `<button class="pm-it ${cls || ''}" type="button" data-action="${action}" data-id="${escapeHtml(id)}"><span class="pm-ico" aria-hidden="true">${icon}</span>${label}</button>`;
}
function openPressMenu(kind, id) {
  try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* 진동 없는 기기 */ }
  STATE.openMenuId = '';
  if (kind === 'folder') {
    const f = folderById(id);
    if (!f) return;
    const n = appsInFolder(id).length;
    openModal(`<div class="pm-sheet">${sheetHead('📁 ' + escapeHtml(f.name))}
      <p class="muted" style="margin:-.3rem 0 .8rem">앱 ${n}개${f.favorite ? ' · 홈 화면에 고정됨' : ''}</p>
      <div class="pm-list">
        ${pmBtn('open-folder', id, '📂', '폴더 열기', 'pm-main')}
        ${pmBtn('folder-rename', id, '✏️', '이름 바꾸기')}
        ${pmBtn('folder-fav', id, '📌', f.favorite ? '홈 화면 고정 풀기' : '홈 화면 고정')}
        ${pmBtn('folder-pick', id, '➕', '앱 넣기')}
        ${pmBtn('folder-delete', id, '🗑️', '폴더 지우기', 'pm-danger')}
      </div></div>`);
    return;
  }
  const a = STATE.apps.find(x => x.id === id);
  if (!a) return;
  const href = safeUrl(a.url);
  let host = '';
  try { host = href ? new URL(href).host + new URL(href).pathname.replace(/\/$/, '') : ''; } catch (e) { host = ''; }
  const f = folderOf(a);
  const row = (k, v) => v ? `<div class="pm-row"><span>${k}</span><b>${escapeHtml(v)}</b></div>` : '';
  const info = row('분류', categoryLabel(a)) + row('단계', a.stage) + row('잠금', a.securityStatus) + row('폴더', f ? f.name : '')
    + row('태그', splitTags(a.tags).join(', ')) + row('만든 도구', a.madeWith)
    + row('마지막으로 연 때', a.lastOpenedAt ? timeAgo(a.lastOpenedAt) : '') + row('주소', host);
  const repo = safeUrl(a.repoUrl);
  openModal(`<div class="pm-sheet">${sheetHead(escapeHtml(a.name))}
    <div class="pm-head">${iconTile(a)}<div>${a.description ? `<p style="margin:0">${escapeHtml(a.description)}</p>` : '<p class="muted" style="margin:0">설명이 없어요.</p>'}
      ${a.note ? `<p class="muted" style="margin:.3rem 0 0;font-size:.85rem">${escapeHtml(a.note)}</p>` : ''}</div></div>
    <div class="pm-info">${info}</div>
    <div class="pm-list">
      ${href ? `<a class="pm-it pm-main" href="${escapeHtml(href)}" data-open="${escapeHtml(a.id)}"><span class="pm-ico" aria-hidden="true">🚀</span>열기</a>` : ''}
      ${pmBtn('pm-fav', id, '📌', a.favorite ? '홈 화면 고정 풀기' : '홈 화면 고정')}
      ${pmBtn('pm-edit', id, '⚙️', '설정 바꾸기 (이름·아이콘·주소·분류)')}
      ${STATE.foldersOk ? pmBtn('move-app', id, '📁', f ? '다른 폴더로 옮기기·빼기' : '폴더로 옮기기') : ''}
      ${repo ? pmBtn('repo', id, '💻', '코드 보기') : ''}
      ${pmBtn('pm-archive', id, '🗄️', '보관함으로', 'pm-danger')}
    </div></div>`);
}

// --- 마우스 ---
document.addEventListener('mousedown', e => {
  if (e.button !== 0 || Date.now() - DRAG.lastTouch < 900) return;
  const el = dragSourceOf(e.target);
  if (el) DRAG.s = newDrag(el, e.clientX, e.clientY, false);
});
document.addEventListener('mousemove', e => {
  const s = DRAG.s;
  if (!s || s.touch) return;
  if (!s.active) {
    if (Math.hypot(e.clientX - s.x0, e.clientY - s.y0) < MOVE_TOL_MOUSE) return;
    if (s.pressOnly) { DRAG.s = null; return; }
    s.x = e.clientX; s.y = e.clientY;
    startDrag(s);
  }
  e.preventDefault();
  moveDrag(s, e.clientX, e.clientY);
});
document.addEventListener('mouseup', () => {
  const s = DRAG.s;
  if (!s || s.touch) return;
  DRAG.s = null;
  if (s.active) endDrag(s, true);
});
// 링크·그림을 브라우저가 따로 끌어가지 않게
document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('[data-drag-app], [data-drag-folder]')) e.preventDefault(); });
// PC 오른쪽 클릭 = 꾹 누르기 메뉴 (터치 기기의 길게 누르기 메뉴는 막기만 함)
document.addEventListener('contextmenu', e => {
  const el = dragSourceOf(e.target);
  if (!el) return;
  e.preventDefault();
  if (Date.now() - DRAG.lastTouch < 1500) return;
  pressMenu(newDrag(el, e.clientX, e.clientY, false));
});

// --- 터치 (패드·폰): 0.4초 꾹 → 잡힘 → 끌기 / 그냥 떼면 메뉴 ---
document.addEventListener('touchstart', e => {
  DRAG.lastTouch = Date.now();
  if (DRAG.s && DRAG.s.touch) { endDrag(DRAG.s, false); DRAG.s = null; }
  if (e.touches.length !== 1) return;
  const el = dragSourceOf(e.target);
  if (!el) return;
  const t = e.touches[0];
  const s = DRAG.s = newDrag(el, t.clientX, t.clientY, true);
  s.timer = setTimeout(() => {
    if (DRAG.s !== s) return;
    s.armed = true;
    el.classList.add('press-armed');
    try { if (navigator.vibrate) navigator.vibrate(15); } catch (err) { /* 진동 없는 기기 */ }
  }, PRESS_MS);
}, { passive: true });
document.addEventListener('touchmove', e => {
  const s = DRAG.s;
  if (!s || !s.touch) return;
  const t = e.touches[0];
  if (!s.armed) {
    if (Math.hypot(t.clientX - s.x0, t.clientY - s.y0) > MOVE_TOL_TOUCH) { clearTimeout(s.timer); DRAG.s = null; } // 스크롤
    return;
  }
  if (s.pressOnly) {   // 끌 수 없는 칸: 꾹 누른 뒤 손가락을 움직이면 메뉴를 취소
    if (Math.hypot(t.clientX - s.x0, t.clientY - s.y0) > MOVE_TOL_TOUCH * 2) { s.el.classList.remove('press-armed'); DRAG.s = null; }
    else if (e.cancelable) e.preventDefault();
    return;
  }
  if (e.cancelable) e.preventDefault(); // 잡힌 뒤에는 화면이 밀리지 않게
  if (!s.active) { s.x = t.clientX; s.y = t.clientY; startDrag(s); }
  moveDrag(s, t.clientX, t.clientY);
}, { passive: false });
document.addEventListener('touchend', e => {
  DRAG.lastTouch = Date.now();
  const s = DRAG.s;
  if (!s || !s.touch) return;
  DRAG.s = null;
  clearTimeout(s.timer);
  if (s.active) { if (e.cancelable) e.preventDefault(); endDrag(s, true); }
  else if (s.armed) { if (e.cancelable) e.preventDefault(); s.el.classList.remove('press-armed'); DRAG.suppressUntil = Date.now() + 300; pressMenu(s); }
}, { passive: false });
document.addEventListener('touchcancel', () => {
  const s = DRAG.s;
  DRAG.s = null;
  if (s) endDrag(s, false);
});
// 끌고 난 직후의 클릭(앱이 열리는 것)은 막음
window.addEventListener('click', e => {
  if (Date.now() < DRAG.suppressUntil) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && DRAG.s) { const s = DRAG.s; DRAG.s = null; endDrag(s, false); }
});
window.addEventListener('blur', () => { const s = DRAG.s; DRAG.s = null; if (s) endDrag(s, false); });

// 폴더 관련 버튼 (화면 전체 클릭 처리와 따로)
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const id = el.dataset.id;
  switch (el.dataset.action) {
    case 'new-folder': openFolderName({}); break;
    case 'folder-fav': {
      const f = folderById(id);
      if (!f) break;
      if (el.closest('.pm-sheet')) closeModal();
      const val = !f.favorite;
      folderSync(() => { f.favorite = val; }, () => api('setFolderFavorite', { id, favorite: val }),
        val ? '📌 ' + f.name + ' 폴더를 홈 화면에 고정했어요.' : '홈 화면 고정을 풀었어요.');
      break;
    }
    case 'open-folder': openFolder(id); break;
    case 'folder-pick': openFolderPicker(id); break;
    case 'folder-rename': openFolderName({ id }); break;
    case 'folder-delete': openFolderDelete(id); break;
    case 'folder-delete-yes': {
      const f = folderById(id);
      STATE.openFolderId = '';
      closeModal();
      folderSync(() => {
        STATE.apps.forEach(a => { if (a.folderId === id) a.folderId = ''; });
        STATE.folders = STATE.folders.filter(x => x.id !== id);
      }, () => api('deleteFolder', { id }), '"' + (f ? f.name : '') + '" 폴더를 지웠어요. 안의 앱은 밖으로 나왔어요.');
      break;
    }
    case 'move-folder': STATE.openMenuId = ''; renderHome(); openMoveSheet(id); break;
    case 'move-app': openMoveSheet(id); break;
    case 'move-to': {
      const fid = el.dataset.folder || '';
      const back = STATE.openFolderId;
      closeModal();
      moveAppsTo([id], fid);
      if (back && folderById(back)) openFolder(back);
      else STATE.openFolderId = '';
      break;
    }
  }
});
document.addEventListener('submit', e => {
  if (e.target.id === 'newFolderForm') handleFolderForm(e);
  else if (e.target.id === 'pickForm') handlePickForm(e);
});


/** ===== v1.6 화면 디자인 고르기 (설정 → 화면 디자인) =====
 *  4가지 중 하나를 고르면 html 태그에 data-look(a·b·c·d)을 붙이고, 그 값은 이 기기에만 저장(localStorage).
 *  index.html의 '화면 디자인' CSS 묶음이 그 값에 맞춰 색·아이콘·폴더 모양·글꼴을 통째로 바꿈.
 *  앱 목록·폴더·홈 화면 고정·잠금은 전혀 건드리지 않음. */
const LOOK_KEY = 'appdrawer_look';
const LOOKS = [
  { k: 'd', name: '파스텔 동글이', ro: '로', note: '동그란 아이콘, 폴더마다 다른 색 (기본)', meta: '#fff8f1', bg: '#fff8f1', ink: '#2b2440',
    ico: c => `border-radius:50%;background:${c}33;border:2px solid ${c}66` },
  { k: 'a', name: '맑은 유리', ro: '로', note: '흰 바탕에 초록, 아이폰처럼 깔끔하게', meta: '#f6f7f9', bg: '#f6f7f9', ink: '#111827',
    ico: c => `border-radius:9px;background:${c}` },
  { k: 'b', name: '나무 서랍', ro: '으로', note: '크림·나무색, 손잡이 달린 서랍 폴더', meta: '#f3e7d3', bg: '#f3e7d3', ink: '#3b2612',
    ico: c => `border-radius:8px;background:${c};border:2px solid #fffaf0;box-shadow:0 2px 0 #c9ad86` },
  { k: 'c', name: '별밤 서랍', ro: '으로', note: '어두운 남색에 별빛, 밤에 눈이 편해요', meta: '#0e1430', bg: '#0e1430', ink: '#eef1ff',
    ico: c => `border-radius:11px;background:${c};box-shadow:0 0 10px ${c}aa` }
];
function currentLook() {
  const v = getSetting(LOOK_KEY);
  return LOOKS.some(l => l.k === v) ? v : 'd';
}
function applyLook(k) {
  const look = LOOKS.find(l => l.k === k) || LOOKS[0];
  document.documentElement.setAttribute('data-look', look.k);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', look.meta);
}
function lookPickerHtml() {
  const cur = currentLook();
  const sample = ['#0b6e5f', '#ec4899', '#2563eb'];
  return `<section id="lookPicker" class="flex flex-col gap-2" style="margin-bottom:1.25rem">
    <h3 style="font-weight:700">화면 디자인</h3>
    <p class="muted" style="font-size:.85rem">고르면 바로 바뀌어요. 이 기기에만 저장돼요.</p>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem">
      ${LOOKS.map(l => `<button type="button" data-look-pick="${l.k}" aria-pressed="${l.k === cur}"
          style="display:flex;flex-direction:column;align-items:flex-start;gap:.45rem;padding:.65rem;border-radius:14px;border:2px solid ${l.k === cur ? 'var(--accent)' : 'var(--line)'};background:${l.bg};color:${l.ink};text-align:left;cursor:pointer;min-height:44px">
          <span aria-hidden="true" style="display:flex;gap:6px">${sample.map(c => `<span style="width:26px;height:26px;display:block;${l.ico(c)}"></span>`).join('')}</span>
          <span style="font-weight:700;font-size:.95rem">${l.name}${l.k === cur ? ' ✓' : ''}</span>
          <span style="font-size:.75rem;line-height:1.35;opacity:.85">${l.note}</span>
        </button>`).join('')}
    </div>
  </section>`;
}
function addLookPicker() {
  const head = document.querySelector('#modalRoot .sheet-head');
  if (!head || document.getElementById('lookPicker')) return;
  head.insertAdjacentHTML('afterend', lookPickerHtml());
}
$('btnSettings').addEventListener('click', addLookPicker);   // 설정 창이 열린 뒤 맨 위에 '화면 디자인' 칸을 붙임
document.addEventListener('click', e => {
  const b = e.target.closest('[data-look-pick]');
  if (!b) return;
  const k = b.dataset.lookPick;
  setSetting(LOOK_KEY, k);
  applyLook(k);
  const box = document.getElementById('lookPicker');
  if (box) box.outerHTML = lookPickerHtml();
  const look = LOOKS.find(l => l.k === k);
  showToast(`화면 디자인을 '${look.name}'${look.ro} 바꿨어요.`);
});
applyLook(currentLook());

// 미리보기 전용: 비밀번호 없이 바로 체험 화면으로
if (CONFIG.DEMO) { DEMO_DB.passwordSet = true; DEMO_DB.session = 'demo-preview-session'; tabSession.set('demo-preview-session'); }
boot();
