/**
 * 2028 내 입시 나침반 — 기기 내 저장소 관리 (localStorage + IndexedDB)
 *
 * 저장 키 분리 원칙:
 * - 학생 기록: dpa.student.* 7종
 * - 앱 설정:   dpa.settings (theme, fontSize, onboardingDone)
 * - 인증 상태: dpa.auth (ok, pwVersion, expires, failCount, lockUntil — 비밀번호 값 없음)
 * - 면접 녹음: IndexedDB 'dpa-audio' (백업 JSON에 포함하지 않음)
 */
import { CONFIG } from './config.js';

export const STUDENT_KEYS = Object.freeze({
  profile: 'dpa.student.profile',
  grades: 'dpa.student.grades',
  mocks: 'dpa.student.mocks',
  pe: 'dpa.student.pe',
  boards: 'dpa.student.boards',
  schedule: 'dpa.student.schedule',
  interview: 'dpa.student.interview'
});

export const SETTINGS_KEY = 'dpa.settings';
export const AUTH_KEY = 'dpa.auth';
export const PRE_IMPORT_KEY = 'dpa.backup.preImport';
export const AUDIO_DB_NAME = 'dpa-audio';
export const AUDIO_STORE_NAME = 'recordings';

const DEFAULT_STUDENT_DATA = {
  profile: { track: '', major: '', isPe: false },
  grades: { mode: 'simple', simple: {}, detail: {} },
  mocks: [],
  pe: [],
  boards: [],
  schedule: [],
  interview: { keywords: [], logs: [] }
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredCloneFallback(fallback);
    return JSON.parse(raw);
  } catch {
    return structuredCloneFallback(fallback);
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function structuredCloneFallback(val) {
  return JSON.parse(JSON.stringify(val));
}

/* ---------------- 학생 기록 (dpa.student.* 7종) ---------------- */

export function getStudentData(name) {
  if (!STUDENT_KEYS[name]) throw new Error(`알 수 없는 학생 저장 키: ${name}`);
  return readJson(STUDENT_KEYS[name], DEFAULT_STUDENT_DATA[name]);
}

export function setStudentData(name, value) {
  if (!STUDENT_KEYS[name]) throw new Error(`알 수 없는 학생 저장 키: ${name}`);
  writeJson(STUDENT_KEYS[name], value);
}

/* ---------------- 앱 설정 (dpa.settings) ---------------- */

export function getSettings() {
  const defaults = {
    theme: CONFIG.DEFAULT_THEME,
    fontSize: CONFIG.DEFAULT_FONT_SIZE,
    onboardingDone: false
  };
  return { ...defaults, ...readJson(SETTINGS_KEY, defaults) };
}

export function updateSettings(patch) {
  const next = { ...getSettings(), ...patch };
  writeJson(SETTINGS_KEY, next);
  return next;
}

/* ---------------- 인증 상태 (dpa.auth) ---------------- */

export function getAuthState() {
  const defaults = {
    ok: false,
    pwVersion: 0,
    expires: 0,
    failCount: 0,
    lockUntil: 0
  };
  return { ...defaults, ...readJson(AUTH_KEY, defaults) };
}

export function setAuthState(patch) {
  const next = { ...getAuthState(), ...patch };
  // 보안 안전장치: 혹시라도 pw/password/hash 키가 들어오면 제거
  delete next.pw;
  delete next.password;
  delete next.hash;
  writeJson(AUTH_KEY, next);
  return next;
}

export function clearAuthPass() {
  const cur = getAuthState();
  writeJson(AUTH_KEY, {
    ok: false,
    pwVersion: 0,
    expires: 0,
    failCount: cur.failCount || 0,
    lockUntil: cur.lockUntil || 0
  });
}

/* ---------------- 백업 내보내기 / 가져오기 ---------------- */

export function buildBackupObject() {
  const settings = getSettings();
  return {
    app: CONFIG.APP_ID,
    schemaVersion: CONFIG.SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: {
      theme: settings.theme,
      fontSize: settings.fontSize
    },
    profile: getStudentData('profile'),
    grades: getStudentData('grades'),
    mocks: getStudentData('mocks'),
    pe: getStudentData('pe'),
    boards: getStudentData('boards'),
    schedule: getStudentData('schedule'),
    interview: getStudentData('interview')
  };
}

export function getBackupFilename(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  // 개인정보 보호: 파일 이름에 학생 이름을 절대 넣지 않고 날짜만 사용
  return `nachimban-backup-${y}-${m}-${d}.json`;
}

export function exportBackupDownload() {
  const data = buildBackupObject();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = getBackupFilename();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return data;
}

/**
 * 구버전 schemaVersion 백업 데이터를 현재 스키마로 변환하는 훅
 */
export function migrateBackup(raw) {
  const data = structuredCloneFallback(raw);
  const v = Number(data.schemaVersion || 0);
  if (v < 1) {
    // v0 -> v1 기본 구조 보정
    data.schemaVersion = 1;
    data.settings = data.settings || { theme: CONFIG.DEFAULT_THEME, fontSize: CONFIG.DEFAULT_FONT_SIZE };
    data.profile = data.profile || DEFAULT_STUDENT_DATA.profile;
    data.grades = data.grades || DEFAULT_STUDENT_DATA.grades;
    data.mocks = Array.isArray(data.mocks) ? data.mocks : [];
    data.pe = Array.isArray(data.pe) ? data.pe : [];
    data.boards = Array.isArray(data.boards) ? data.boards : [];
    data.schedule = Array.isArray(data.schedule) ? data.schedule : [];
    data.interview = data.interview || DEFAULT_STUDENT_DATA.interview;
  }
  return data;
}

export function importBackupObject(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== CONFIG.APP_ID) {
    throw new Error('2028 내 입시 나침반 백업 파일이 아니에요.');
  }

  // 복원 직전 현재 기록을 안전하게 1회 보관
  try {
    writeJson(PRE_IMPORT_KEY, buildBackupObject());
  } catch {
    // 저장 용량이 부족해도 복원은 계속 시도
  }

  const migrated = migrateBackup(raw);
  if (migrated.settings && typeof migrated.settings === 'object') {
    updateSettings({
      theme: migrated.settings.theme || CONFIG.DEFAULT_THEME,
      fontSize: migrated.settings.fontSize || CONFIG.DEFAULT_FONT_SIZE
    });
  }

  Object.keys(STUDENT_KEYS).forEach((name) => {
    setStudentData(name, migrated[name] ?? DEFAULT_STUDENT_DATA[name]);
  });

  return migrated;
}

/* ---------------- IndexedDB (dpa-audio) 스텁 ---------------- */

export function openAudioDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('이 브라우저에서는 IndexedDB를 쓸 수 없어요.'));
      return;
    }
    const req = indexedDB.open(AUDIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        const store = db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('녹음 저장소 열기에 실패했어요.'));
  });
}

export async function getAudioStats() {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        const bytes = items.reduce((sum, it) => sum + (it.size || 0), 0);
        resolve({ count: items.length, bytes });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { count: 0, bytes: 0 };
  }
}

export async function clearAudioDb() {
  try {
    const db = await openAudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const req = tx.objectStore(AUDIO_STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch {
    return false;
  }
}

/* ---------------- 2단계 전체 삭제 ---------------- */

export async function clearAllStudentData() {
  Object.values(STUDENT_KEYS).forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem(PRE_IMPORT_KEY);
  await clearAudioDb();
}
