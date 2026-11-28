/**
 * 앱서랍 — 서버 (Google Apps Script, Code.gs)  3단계: 구글 시트 연결
 *
 * ▶ 설치 순서 (자세한 건 안내 메시지 참고)
 *   1) 구글 시트를 새로 만들고 [확장 프로그램 → Apps Script]를 연다.
 *   2) 이 코드를 Code.gs에 통째로 붙여 넣고 저장한다.
 *   3) 위쪽 함수 선택에서 setup 을 고르고 [실행] → 권한 허용.
 *      (시트 'Apps'가 만들어지고, 지금 있는 앱 6개가 들어간다)
 *   4) [배포 → 새 배포 → 웹 앱], 실행: 나, 액세스: 모든 사용자 → 배포.
 *   5) 나온 웹앱 주소를 app.js의 CONFIG.GAS_URL에 넣는다.
 *   6) 바로 앱서랍을 열어 비밀번호를 만든다. (처음 한 번만 열려 있으므로 배포 직후에!)
 *
 * ▶ 스크립트 속성(자동으로 채워짐, 직접 넣을 필요 없음)
 *   SHEET_ID        : 이 시트의 ID (setup이 저장)
 *   PASSWORD_HASH   : 비밀번호를 알아볼 수 없게 바꾼 값 (원래 비밀번호는 어디에도 저장 안 함)
 *   PASSWORD_SALT   : 위 값에 섞는 무작위 글자
 *   SESSIONS        : 로그인한 기기 목록(입장권의 암호화 값 + 만료 시각)
 *   FAIL_COUNT, LOCK_UNTIL : 연속으로 틀린 횟수, 잠김 해제 시각
 *
 * ▶ 비밀번호를 잊었을 때: 함수 선택에서 resetPassword 실행 → 앱서랍에서 새로 만들기
 */

/** ===== CONFIG ===== */
const SHEET_NAME = 'Apps';

// 시트 헤더(컬럼) 정의 — 앱서랍_SCHEMA.md v1과 같아야 함
const HEADERS = ['id', 'name', 'repoName', 'url', 'repoUrl', 'category', 'description', 'icon', 'color', 'tags',
  'stage', 'securityStatus', 'madeWith', 'note', 'favorite', 'sortOrder', 'archived', 'lastOpenedAt', 'createdAt', 'updatedAt'];

const CATEGORIES = ['업무', '개인', '공유'];
const STAGES = ['기획', '1단계 UI', '2단계 로직', '3단계 연동', '4단계 AI', '5단계 마무리', '운영 중'];
const SECURITY = ['잠금 적용', '잠금 대기', '위험', '해당 없음'];
const MADE_WITH = ['Claude', '제미나이', '기타'];

const MIN_PASSWORD = 6;
const MAX_FAILS = 5;                         // 연속 5번 틀리면
const LOCK_MINUTES = 10;                     // 10분 동안 막음
const SESSION_DAYS = 30;                     // 로그인 유지 기간
const MAX_SESSIONS = 20;                     // 기억하는 기기 최대 개수
const HASH_ROUNDS = 1000;                    // 비밀번호 암호화 반복 횟수

// 비밀번호 없이 부를 수 있는 요청 (나머지는 전부 입장권 확인)
const PUBLIC_ROUTES = ['authStatus', 'setupPassword', 'login'];

// 프론트에서 부를 수 있는 요청 목록
const ROUTES = {
  authStatus:     ()     => ({ hasPassword: !!getProp_('PASSWORD_HASH') }),
  setupPassword:  (p)    => withLock_(() => setupPassword_(p.newPassword)),
  login:          (p)    => login_(p.password),
  logout:         (p, s) => withLock_(() => { removeSession_(s); return { ok: true }; }),
  changePassword: (p)    => withLock_(() => changePassword_(p.newPassword)),
  listApps:       ()     => listApps_(),
  upsertApp:      (p)    => withLock_(() => upsertApp_(p.app)),
  setFavorite:    (p)    => withLock_(() => patchApp_(p.id, { favorite: !!p.favorite })),
  setArchived:    (p)    => withLock_(() => patchApp_(p.id, { archived: !!p.archived })),
  markOpened:     (p)    => withLock_(() => patchApp_(p.id, { lastOpenedAt: nowIso_() }, true)),
};

/** ===== 라우터 ===== */
function doGet() {
  return json_({ ok: true, data: { status: 'alive' } });
}

function doPost(e) {
  try {
    let req;
    try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
    catch (err) { return json_({ ok: false, error: '요청 형식이 올바르지 않습니다.' }); }

    const action = String(req.action || '');
    const handler = ROUTES[action];
    if (!handler) return json_({ ok: false, error: '알 수 없는 요청입니다: ' + action });

    // 공개 요청이 아니면 입장권(세션 토큰) 확인
    let session = '';
    if (PUBLIC_ROUTES.indexOf(action) === -1) {
      session = String(req.token || '');
      if (!isValidSession_(session)) {
        return json_({ ok: false, code: 'AUTH', error: '로그인이 필요합니다. 비밀번호를 다시 입력해 주세요.' });
      }
    }
    return json_({ ok: true, data: handler(req.payload || {}, session) });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err); // [실행 로그]에서 확인
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** ===== 최초 1회 실행: 시트·헤더 만들고 첫 앱 목록 넣기 ===== */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('구글 시트의 [확장 프로그램 → Apps Script]에서 연 스크립트에서 실행해 주세요.');
  setProp_('SHEET_ID', ss.getId());

  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  // 날짜·주소가 자동으로 바뀌지 않도록 모든 칸을 '일반 텍스트'로
  sh.getRange(2, 1, sh.getMaxRows() - 1, HEADERS.length).setNumberFormat('@');

  // 비어 있을 때만 첫 목록 넣기 (두 번 실행해도 중복 안 됨)
  if (sh.getLastRow() < 2) {
    const now = nowIso_();
    const seed = [
      ['스키 시즌 정복', 'ski-season-2627', 'https://knsupolo.github.io/ski-season-2627', 'https://github.com/knsupolo/ski-season-2627', '공유', '가족 스키 일정·지출·일기·시즌권 관리', '⛷️', '#2563eb', '스키, 가족', '운영 중', '잠금 적용', '제미나이', '가족 비밀번호 잠금 적용'],
      ['마인드로그', 'mindlog', 'https://knsupolo.github.io/mindlog', 'https://github.com/knsupolo/mindlog', '개인', '사진과 키워드로 AI 일기 쓰기', '📔', '#7c3aed', '일기, AI', '운영 중', '잠금 대기', '제미나이', '서버 잠금 적용 순서 다음'],
      ['포토이스트 Pro', 'photobooth', 'https://knsupolo.github.io/photobooth', 'https://github.com/knsupolo/photobooth', '공유', '아이패드 포토부스, 사진 QR 다운로드', '📸', '#db2777', '사진, 행사', '운영 중', '잠금 대기', '제미나이', '운영자 잠금 예정'],
      ['포토이스트 스튜디오', 'photoist-studio', 'https://knsupolo.github.io/photoist-studio', 'https://github.com/knsupolo/photoist-studio', '공유', '회원제 포토 스튜디오·갤러리', '🖼️', '#ea580c', '사진, 회원', '운영 중', '위험', '제미나이', '관리자 계정이 코드에 보임, 재설계 필요'],
      ['스키앨범', '', 'https://knsupolo.github.io/ski-album', '', '공유', '가족 스키 날 사진·영상·기록 앨범', '🏔️', '#0b6e5f', '스키, 가족, 사진', '기획', '해당 없음', 'Claude', '주소는 만든 뒤 고치기'],
      ['앱서랍', 'app-drawer', 'https://knsupolo.github.io/app-drawer', '', '개인', '내 바이브코딩 앱 목록·검색·바로가기', '🗄️', '#475569', '관리', '3단계 연동', '잠금 적용', 'Claude', ''],
    ];
    const rows = seed.map(function (s, i) {
      const obj = {
        id: Utilities.getUuid(), name: s[0], repoName: s[1], url: s[2], repoUrl: s[3], category: s[4], description: s[5],
        icon: s[6], color: s[7], tags: s[8], stage: s[9], securityStatus: s[10], madeWith: s[11], note: s[12],
        favorite: i < 2, sortOrder: i + 1, archived: false, lastOpenedAt: '', createdAt: now, updatedAt: now,
      };
      return HEADERS.map(function (h) { return toCell_(obj[h]); });
    });
    sh.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
  }
  console.log('setup 완료: 시트 "' + SHEET_NAME + '" 준비됨. 이제 웹 앱으로 배포하세요.');
}

/** 비밀번호를 잊었을 때 편집기에서 직접 실행: 비밀번호·로그인 기기 모두 지움 */
function resetPassword() {
  const props = PropertiesService.getScriptProperties();
  ['PASSWORD_HASH', 'PASSWORD_SALT', 'SESSIONS', 'FAIL_COUNT', 'LOCK_UNTIL'].forEach(function (k) { props.deleteProperty(k); });
  console.log('비밀번호를 지웠습니다. 앱서랍을 열어 바로 새 비밀번호를 만드세요.');
}

/** ===== 비밀번호·입장권 ===== */
function setupPassword_(pw) {
  if (getProp_('PASSWORD_HASH')) throw new Error('비밀번호가 이미 만들어져 있습니다. 비밀번호를 입력해 주세요.');
  checkPasswordRule_(pw);
  savePassword_(pw);
  return { token: createSession_() };
}

function login_(pw) {
  if (!getProp_('PASSWORD_HASH')) throw new Error('아직 비밀번호가 없습니다. 먼저 비밀번호를 만들어 주세요.');
  const lockUntil = Number(getProp_('LOCK_UNTIL') || 0);
  if (lockUntil > Date.now()) {
    const min = Math.ceil((lockUntil - Date.now()) / 60000);
    throw new Error('비밀번호를 여러 번 틀려 잠겼습니다. ' + min + '분 뒤에 다시 시도해 주세요.');
  }
  const ok = typeof pw === 'string' && pw.length > 0 &&
    safeEqual_(hashPassword_(pw, getProp_('PASSWORD_SALT')), getProp_('PASSWORD_HASH'));
  return withLock_(function () {
    if (!ok) {
      const fails = Number(getProp_('FAIL_COUNT') || 0) + 1;
      if (fails >= MAX_FAILS) {
        setProp_('LOCK_UNTIL', String(Date.now() + LOCK_MINUTES * 60000));
        setProp_('FAIL_COUNT', '0');
        throw new Error('비밀번호를 ' + MAX_FAILS + '번 틀려 ' + LOCK_MINUTES + '분 동안 잠겼습니다.');
      }
      setProp_('FAIL_COUNT', String(fails));
      throw new Error('비밀번호가 맞지 않습니다. (' + fails + '/' + MAX_FAILS + ')');
    }
    setProp_('FAIL_COUNT', '0');
    return { token: createSession_() };
  });
}

function changePassword_(pw) {
  checkPasswordRule_(pw);
  savePassword_(pw);
  setProp_('SESSIONS', '{}');            // 다른 기기는 모두 로그아웃
  return { token: createSession_() };    // 지금 기기는 새 입장권
}

function checkPasswordRule_(pw) {
  if (typeof pw !== 'string' || pw.length < MIN_PASSWORD) throw new Error('비밀번호는 ' + MIN_PASSWORD + '자 이상이어야 합니다.');
  if (pw.length > 100) throw new Error('비밀번호가 너무 깁니다.');
}

function savePassword_(pw) {
  const salt = Utilities.getUuid();
  setProp_('PASSWORD_SALT', salt);
  setProp_('PASSWORD_HASH', hashPassword_(pw, salt));
  setProp_('FAIL_COUNT', '0');
  PropertiesService.getScriptProperties().deleteProperty('LOCK_UNTIL');
}

// 비밀번호 + 무작위 글자를 SHA-256으로 여러 번 섞어 알아볼 수 없게 만듦
function hashPassword_(pw, salt) {
  let h = salt + ':' + pw;
  for (let i = 0; i < HASH_ROUNDS; i++) h = sha256Hex_(h + salt);
  return h;
}

function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// 글자 비교 시간을 일정하게 (비교 속도로 정답을 추측하는 공격 방지)
function safeEqual_(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 입장권: 무작위 문자열. 서버에는 암호화 값만 저장
function createSession_() {
  const token = Utilities.getUuid() + Utilities.getUuid();
  const sessions = getSessions_();
  sessions[sha256Hex_(token)] = Date.now() + SESSION_DAYS * 86400000;
  // 오래된 것부터 지워 최대 개수 유지
  const keys = Object.keys(sessions).sort(function (a, b) { return sessions[b] - sessions[a]; });
  const kept = {};
  keys.slice(0, MAX_SESSIONS).forEach(function (k) { kept[k] = sessions[k]; });
  setProp_('SESSIONS', JSON.stringify(kept));
  return token;
}

function isValidSession_(token) {
  if (!token || token.length < 40) return false;
  const exp = getSessions_()[sha256Hex_(token)];
  return !!exp && exp > Date.now();
}

function removeSession_(token) {
  const sessions = getSessions_();
  delete sessions[sha256Hex_(token)];
  setProp_('SESSIONS', JSON.stringify(sessions));
}

// 저장된 입장권 목록 (만료된 것은 빼고)
function getSessions_() {
  let s = {};
  try { s = JSON.parse(getProp_('SESSIONS') || '{}') || {}; } catch (e) { s = {}; }
  const now = Date.now();
  Object.keys(s).forEach(function (k) { if (!(s[k] > now)) delete s[k]; });
  return s;
}

/** ===== 앱 목록 읽기·쓰기 (헤더 이름 기준, 한 번에 읽고 쓰기) ===== */
function getSheet_() {
  const id = getProp_('SHEET_ID');
  if (!id) throw new Error('서버 준비가 안 됐습니다. Apps Script에서 setup을 먼저 실행해 주세요.');
  const sh = SpreadsheetApp.openById(id).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('"' + SHEET_NAME + '" 시트가 없습니다. setup을 다시 실행해 주세요.');
  return sh;
}

// 시트 전체를 읽어 {headers, rows(객체 배열)}로
function readAll_(sh) {
  const values = sh.getDataRange().getValues();
  const headers = values.shift().map(String);
  HEADERS.forEach(function (h) {
    if (headers.indexOf(h) === -1) throw new Error('시트에 "' + h + '" 칸이 없습니다. 헤더를 고치거나 setup을 다시 실행해 주세요.');
  });
  const rows = values
    .filter(function (r) { return String(r[headers.indexOf('id')] || '') !== ''; })
    .map(function (r) {
      const o = {};
      headers.forEach(function (h, i) { o[h] = fromCell_(h, r[i]); });
      return o;
    });
  return { headers: headers, rows: rows, values: values };
}

function listApps_() {
  return readAll_(getSheet_()).rows.map(pick_);
}

// 프론트로 보낼 칸만 골라서
function pick_(o) {
  const out = {};
  HEADERS.forEach(function (h) { out[h] = o[h]; });
  return out;
}

function upsertApp_(input) {
  if (!input || typeof input !== 'object') throw new Error('저장할 내용이 없습니다.');
  const app = cleanApp_(input);
  const sh = getSheet_();
  const all = readAll_(sh);
  const now = nowIso_();

  // 같은 이름 막기 (자기 자신 제외)
  const dup = all.rows.filter(function (r) { return r.id !== input.id && String(r.name).trim() === app.name; })[0];
  if (dup) throw new Error('"' + app.name + '" 이름의 앱이 이미 있습니다' + (dup.archived ? ' (보관함)' : '') + '.');

  if (input.id) {
    const idx = all.rows.map(function (r) { return r.id; }).indexOf(String(input.id));
    if (idx === -1) throw new Error('수정할 앱을 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
    const merged = Object.assign({}, all.rows[idx], app, { updatedAt: now });
    writeRow_(sh, all.headers, rowNumberOf_(all, input.id), merged);
    return { id: input.id };
  }
  const maxOrder = all.rows.reduce(function (m, r) { return Math.max(m, Number(r.sortOrder) || 0); }, 0);
  const row = Object.assign({ favorite: false, archived: false, lastOpenedAt: '', sortOrder: maxOrder + 1 }, app,
    { id: Utilities.getUuid(), createdAt: now, updatedAt: now });
  sh.appendRow(all.headers.map(function (h) { return toCell_(row[h]); }));
  return { id: row.id };
}

// 즐겨찾기·보관·마지막으로 연 시각처럼 한두 칸만 바꾸기
function patchApp_(id, fields, keepUpdatedAt) {
  const sh = getSheet_();
  const all = readAll_(sh);
  const rowNo = rowNumberOf_(all, id);
  const current = all.rows.filter(function (r) { return r.id === String(id); })[0];
  const merged = Object.assign({}, current, fields, keepUpdatedAt ? {} : { updatedAt: nowIso_() });
  writeRow_(sh, all.headers, rowNo, merged);
  return { ok: true };
}

// 시트에서 몇 번째 줄인지 (헤더가 1행이므로 +2)
function rowNumberOf_(all, id) {
  const idCol = all.headers.indexOf('id');
  for (let i = 0; i < all.values.length; i++) {
    if (String(all.values[i][idCol]) === String(id)) return i + 2;
  }
  throw new Error('앱을 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
}

function writeRow_(sh, headers, rowNo, obj) {
  sh.getRange(rowNo, 1, 1, headers.length).setValues([headers.map(function (h) { return toCell_(obj[h]); })]);
}

// 들어온 값 검사·정리 (화면에서 검사했어도 서버에서 한 번 더)
function cleanApp_(a) {
  const str = function (v, max) { return String(v == null ? '' : v).trim().slice(0, max); };
  const out = {
    name: str(a.name, 40),
    url: str(a.url, 300),
    repoName: str(a.repoName, 100),
    repoUrl: str(a.repoUrl, 300),
    category: str(a.category, 10),
    description: str(a.description, 60),
    icon: str(a.icon, 8) || '📦',
    color: /^#[0-9a-fA-F]{6}$/.test(String(a.color)) ? String(a.color) : '#0b6e5f',
    tags: String(a.tags || '').split(',').map(function (t) { return t.trim(); }).filter(String).slice(0, 10).join(', ').slice(0, 120),
    stage: str(a.stage, 20),
    securityStatus: str(a.securityStatus, 20),
    madeWith: str(a.madeWith, 20),
    note: str(a.note, 200),
  };
  if (!out.name) throw new Error('앱 이름을 입력해 주세요.');
  if (!/^https?:\/\/\S+$/i.test(out.url)) throw new Error('앱 주소는 https:// 로 시작해야 합니다.');
  if (out.repoUrl && !/^https?:\/\/\S+$/i.test(out.repoUrl)) throw new Error('코드 주소는 https:// 로 시작해야 합니다.');
  if (CATEGORIES.indexOf(out.category) === -1) throw new Error('분류를 골라 주세요.');
  if (STAGES.indexOf(out.stage) === -1) throw new Error('단계를 골라 주세요.');
  if (SECURITY.indexOf(out.securityStatus) === -1) throw new Error('보안 상태를 골라 주세요.');
  if (MADE_WITH.indexOf(out.madeWith) === -1) out.madeWith = '기타';
  if (/AIza[0-9A-Za-z_\-]{20,}|AKfyc[0-9A-Za-z_\-]{20,}/.test(out.note)) throw new Error('메모에 키나 서버 주소처럼 보이는 값이 있어요. 지우고 저장해 주세요.');
  return out;
}

// 시트 칸 → 프로그램 값
function fromCell_(header, v) {
  if (header === 'favorite' || header === 'archived') return v === true || String(v).toUpperCase() === 'TRUE';
  if (header === 'sortOrder') return Number(v) || 0;
  if (v instanceof Date) return v.toISOString();
  return v == null ? '' : String(v);
}

// 프로그램 값 → 시트 칸 (불리언은 TRUE/FALSE, 나머지는 글자)
function toCell_(v) {
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  return v == null ? '' : String(v);
}

/** ===== 공통 도구 ===== */
function getProp_(key) { return PropertiesService.getScriptProperties().getProperty(key); }
function setProp_(key, value) { PropertiesService.getScriptProperties().setProperty(key, value); }
function nowIso_() { return new Date().toISOString(); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 동시에 저장해도 덮어쓰지 않도록 잠금
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('다른 저장 작업이 진행 중입니다. 잠시 후 다시 시도해 주세요.');
  try { return fn(); } finally { lock.releaseLock(); }
}
