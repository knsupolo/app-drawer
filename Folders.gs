/**
 * 앱서랍 — 폴더 기능 (Folders.gs)  v1.3 (2026-12-29)
 * v1.3: 폴더 즐겨찾기(Folders 시트 favorite 칸, 없으면 자동으로 만듦)
 *
 * Code.gs는 그대로 두고 이 파일이 폴더 기능만 덧붙인다.
 * ▶ 되돌리기: 이 파일을 지우고 [배포 → 배포 관리]에서 이전 버전으로 되돌리면 원래대로.
 *
 * ▶ 저장 위치 (구글 시트 → 패드·폰·PC 어디서 열어도 같은 폴더)
 *   - Apps 시트 맨 오른쪽 'folderId' 칸 : 그 앱이 들어 있는 폴더 id (비어 있으면 폴더 밖)
 *   - Folders 시트 : 폴더 목록 (id, name, sortOrder, createdAt, updatedAt, favorite)
 *   둘 다 없으면 처음 읽을 때 자동으로 만든다. 기존 앱 데이터는 건드리지 않음.
 *
 * ▶ 새 요청
 *   listAll        : 앱 목록 + 폴더 목록 한 번에
 *   saveFolder     : 폴더 만들기(이름, 넣을 앱들) / 이름 바꾸기
 *   deleteFolder   : 폴더 지우기 (안의 앱은 폴더 밖으로 나옴, 앱은 지우지 않음)
 *   moveApps       : 앱을 폴더에 넣기 / 폴더에서 빼기 (folderId = '' 이면 빼기)
 *   reorderApps    : 앱 순서 바꾸기 (보낸 앱들끼리만 자리를 바꿈)
 *   reorderFolders : 폴더 순서 바꾸기
 *   setFolderFavorite : 폴더 즐겨찾기 켜기/끄기
 */

/** ===== CONFIG ===== */
const FOLDER_SHEET_NAME = 'Folders';
const FOLDER_HEADERS = ['id', 'name', 'sortOrder', 'createdAt', 'updatedAt', 'favorite'];
const FOLDER_NAME_MAX = 20;
const MAX_FOLDERS = 50;

// Code.gs의 칸 목록에 folderId를 더함 → 앱 목록에 같이 실려 나가고, 시트에 없으면 자동으로 생김
if (HEADERS.indexOf('folderId') === -1) HEADERS.push('folderId');
if (AUTO_ADD_HEADERS.indexOf('folderId') === -1) AUTO_ADD_HEADERS.push('folderId');

// Code.gs의 요청 목록에 폴더 요청을 더함 (모두 입장권 확인 뒤에만 실행됨)
ROUTES.listAll = () => ({ apps: listApps_(), folders: listFolders_() });
ROUTES.saveFolder = (p) => withLock_(() => saveFolder_(p.folder));
ROUTES.deleteFolder = (p) => withLock_(() => deleteFolder_(p.id));
ROUTES.moveApps = (p) => withLock_(() => moveApps_(p.ids, p.folderId));
ROUTES.reorderApps = (p) => withLock_(() => reorderApps_(p.ids));
ROUTES.reorderFolders = (p) => withLock_(() => reorderFolders_(p.ids));
ROUTES.setFolderFavorite = (p) => withLock_(() => setFolderFavorite_(p.id, p.favorite));

/** ===== 폴더 시트 읽기 ===== */
function getFolderSheet_() {
  const id = getProp_('SHEET_ID');
  if (!id) throw new Error('서버 준비가 안 됐습니다. Apps Script에서 setup을 먼저 실행해 주세요.');
  const ss = SpreadsheetApp.openById(id);
  let sh = ss.getSheetByName(FOLDER_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(FOLDER_SHEET_NAME);
    sh.getRange(1, 1, 1, FOLDER_HEADERS.length).setValues([FOLDER_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, FOLDER_HEADERS.length).setNumberFormat('@');
  } else {
    // 예전 Folders 시트에 없는 칸(favorite 등)은 맨 오른쪽에 제목만 추가 (기존 데이터 그대로)
    const lastCol = Math.max(1, sh.getLastColumn());
    const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    let col = head.length;
    FOLDER_HEADERS.forEach(function (h) {
      if (head.indexOf(h) !== -1) return;
      col += 1;
      sh.getRange(1, col).setValue(h).setFontWeight('bold');
    });
  }
  return sh;
}

function readFolders_(sh) {
  const values = sh.getDataRange().getValues();
  const headers = values.shift().map(String);
  const rows = values
    .map(function (r, i) {
      const o = { _row: i + 2 };
      headers.forEach(function (h, j) { o[h] = r[j] instanceof Date ? r[j].toISOString() : (r[j] == null ? '' : String(r[j])); });
      o.sortOrder = Number(o.sortOrder) || 0;
      o.favorite = String(o.favorite || '').toUpperCase() === 'TRUE';
      return o;
    })
    .filter(function (o) { return o.id; });
  return { headers: headers, rows: rows };
}

function listFolders_() {
  return readFolders_(getFolderSheet_()).rows
    .sort(function (a, b) { return a.sortOrder - b.sortOrder; })
    .map(function (o) { return { id: o.id, name: o.name, sortOrder: o.sortOrder, favorite: o.favorite, createdAt: o.createdAt, updatedAt: o.updatedAt }; });
}

function cleanFolderName_(name) {
  const n = String(name == null ? '' : name).replace(/[<>]/g, '').trim().slice(0, FOLDER_NAME_MAX);
  if (!n) throw new Error('폴더 이름을 입력해 주세요.');
  return n;
}

/** ===== 폴더 만들기 · 이름 바꾸기 ===== */
function saveFolder_(input) {
  if (!input || typeof input !== 'object') throw new Error('저장할 폴더가 없습니다.');
  const sh = getFolderSheet_();
  const all = readFolders_(sh);
  const name = cleanFolderName_(input.name);
  const now = nowIso_();
  const dup = all.rows.filter(function (r) { return r.id !== String(input.id || '') && r.name === name; })[0];
  if (dup) throw new Error('"' + name + '" 폴더가 이미 있어요.');

  if (input.id) {
    const cur = all.rows.filter(function (r) { return r.id === String(input.id); })[0];
    if (!cur) throw new Error('폴더를 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
    sh.getRange(cur._row, all.headers.indexOf('name') + 1).setValue(name);
    sh.getRange(cur._row, all.headers.indexOf('updatedAt') + 1).setValue(now);
    return { id: cur.id };
  }
  if (all.rows.length >= MAX_FOLDERS) throw new Error('폴더는 ' + MAX_FOLDERS + '개까지 만들 수 있어요.');
  const maxOrder = all.rows.reduce(function (m, r) { return Math.max(m, r.sortOrder); }, 0);
  const row = { id: Utilities.getUuid(), name: name, sortOrder: maxOrder + 1, createdAt: now, updatedAt: now, favorite: false };
  sh.appendRow(all.headers.map(function (h) { return toCell_(row[h]); }));
  if (Array.isArray(input.appIds) && input.appIds.length) moveApps_(input.appIds, row.id);
  return { id: row.id };
}

/** ===== 폴더 지우기: 안의 앱은 폴더 밖으로 (앱 자체는 그대로) ===== */
function deleteFolder_(id) {
  id = String(id || '');
  const sh = getFolderSheet_();
  const all = readFolders_(sh);
  const cur = all.rows.filter(function (r) { return r.id === id; })[0];
  if (!cur) throw new Error('폴더를 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
  // 앱들의 folderId 비우기
  const apps = readAll_(getSheet_());
  const ids = apps.rows.filter(function (r) { return String(r.folderId || '') === id; }).map(function (r) { return r.id; });
  if (ids.length) setAppColumn_('folderId', ids.reduce(function (m, k) { m[k] = ''; return m; }, {}));
  sh.deleteRow(cur._row);
  return { ok: true, released: ids.length };
}

/** ===== 앱을 폴더에 넣기 / 빼기 ===== */
function moveApps_(ids, folderId) {
  if (!Array.isArray(ids) || !ids.length) throw new Error('옮길 앱이 없습니다.');
  folderId = String(folderId || '');
  if (folderId) {
    const exists = readFolders_(getFolderSheet_()).rows.some(function (r) { return r.id === folderId; });
    if (!exists) throw new Error('폴더를 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
  }
  const all = readAll_(getSheet_());
  const known = all.rows.reduce(function (m, r) { m[r.id] = r; return m; }, {});
  let maxOrder = all.rows.reduce(function (m, r) { return Math.max(m, Number(r.sortOrder) || 0); }, 0);
  const folderMap = {};
  const orderMap = {};
  ids.map(String).forEach(function (id) {
    if (!known[id]) throw new Error('앱을 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
    if (String(known[id].folderId || '') === folderId) return; // 이미 그 자리
    folderMap[id] = folderId;
    orderMap[id] = ++maxOrder; // 옮긴 곳의 맨 끝으로
  });
  setAppColumn_('folderId', folderMap);
  setAppColumn_('sortOrder', orderMap);
  return { ok: true };
}

/** ===== 앱 순서: 보낸 앱들이 원래 쓰던 순서 번호를 새 순서대로 나눠 가짐 ===== */
function reorderApps_(ids) {
  if (!Array.isArray(ids) || ids.length < 2) return { ok: true };
  ids = ids.map(String);
  const all = readAll_(getSheet_());
  const known = all.rows.reduce(function (m, r) { m[r.id] = r; return m; }, {});
  ids.forEach(function (id) { if (!known[id]) throw new Error('앱을 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.'); });
  const slots = ids.map(function (id) { return Number(known[id].sortOrder) || 0; }).sort(function (a, b) { return a - b; });
  // 같은 번호가 겹쳐 있으면 순서가 안 바뀌므로 겹치지 않게 벌림
  for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
  const map = {};
  ids.forEach(function (id, i) { map[id] = slots[i]; });
  setAppColumn_('sortOrder', map);
  return { ok: true };
}

function reorderFolders_(ids) {
  if (!Array.isArray(ids)) throw new Error('폴더 순서가 없습니다.');
  const sh = getFolderSheet_();
  const all = readFolders_(sh);
  const col = all.headers.indexOf('sortOrder') + 1;
  const pos = {};
  ids.map(String).forEach(function (id, i) { pos[id] = i + 1; });
  let next = ids.length;
  all.rows
    .sort(function (a, b) { return a.sortOrder - b.sortOrder; })
    .forEach(function (r) {
      const v = pos[r.id] || ++next;
      if (v !== r.sortOrder) sh.getRange(r._row, col).setValue(String(v));
    });
  return { ok: true };
}

/** ===== 폴더 즐겨찾기 켜기/끄기 ===== */
function setFolderFavorite_(id, favorite) {
  id = String(id || '');
  const sh = getFolderSheet_();
  const all = readFolders_(sh);
  const cur = all.rows.filter(function (r) { return r.id === id; })[0];
  if (!cur) throw new Error('폴더를 찾을 수 없습니다. 새로고침 후 다시 시도해 주세요.');
  const col = all.headers.indexOf('favorite') + 1;
  if (!col) throw new Error('Folders 시트에 "favorite" 칸이 없습니다.');
  sh.getRange(cur._row, col).setValue(favorite ? 'TRUE' : 'FALSE');
  return { ok: true };
}

/** Apps 시트의 한 칸을 여러 앱에 한 번에 쓰기 (map: 앱 id → 새 값) */
function setAppColumn_(header, map) {
  if (!map || !Object.keys(map).length) return;
  const sh = getSheet_();
  const all = readAll_(sh);
  const idCol = all.headers.indexOf('id');
  const col = all.headers.indexOf(header);
  if (col === -1) throw new Error('시트에 "' + header + '" 칸이 없습니다.');
  const column = all.values.map(function (r) {
    const id = String(r[idCol]);
    return [Object.prototype.hasOwnProperty.call(map, id) ? toCell_(map[id]) : toCell_(r[col] instanceof Date ? r[col].toISOString() : r[col])];
  });
  if (column.length) sh.getRange(2, col + 1, column.length, 1).setValues(column);
}

/** 편집기에서 한 번 실행해 보는 점검용: 폴더 시트·칸이 준비되는지 확인 */
function folderCheck() {
  const apps = listApps_();
  const folders = listFolders_();
  console.log('앱 ' + apps.length + '개, 폴더 ' + folders.length + '개, folderId 칸 ' + (apps.length && 'folderId' in apps[0] ? '있음' : '확인 필요'));
}
