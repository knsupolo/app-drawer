/**
 * 2028 내 입시 나침반 — 앱 비밀번호 확인 모듈
 *
 * 규칙:
 * - 비밀번호 값·해시는 코드나 localStorage에 절대 저장하지 않습니다.
 * - 서버 요청 시 Content-Type: text/plain 으로 보내 CORS 사전 요청을 피합니다.
 * - 통과 시 dpa.auth 에 { ok: true, pwVersion, expires: 30일 } 만 저장합니다.
 * - 오프라인이면 30일 이내 통과 상태일 때 그대로 진입 가능합니다.
 * - 온라인이면 doGet 의 pwVersion 을 확인하고, 불일치/만료 시 즉시 재입력을 요구합니다.
 */
import { CONFIG } from './config.js';
import { getAuthState, setAuthState, clearAuthPass } from './storage.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function isAuthConfigured() {
  return Boolean(CONFIG.AUTH_ENDPOINT && CONFIG.AUTH_ENDPOINT.trim());
}

export function isLocked() {
  const state = getAuthState();
  const now = Date.now();
  return state.lockUntil > now ? state.lockUntil - now : 0;
}

export function hasValidLocalPass() {
  const state = getAuthState();
  return Boolean(state.ok && state.expires && state.expires > Date.now());
}

/**
 * 앱 실행 시 접근 가능 여부 점검
 * 반환값: { allowed: boolean, reason: string, pwVersion?: number }
 */
export async function checkAccess() {
  if (!isAuthConfigured()) {
    // 1단계 뼈대 / Apps Script 미연결 상태: 테스트용 미리보기 허용
    return { allowed: true, reason: 'unconfigured_preview' };
  }

  const localValid = hasValidLocalPass();
  const state = getAuthState();

  if (!navigator.onLine) {
    return localValid
      ? { allowed: true, reason: 'offline_valid', pwVersion: state.pwVersion }
      : { allowed: false, reason: 'offline_expired' };
  }

  // 온라인일 때 서버 pwVersion 확인
  try {
    const res = await fetch(CONFIG.AUTH_ENDPOINT, {
      method: 'GET',
      cache: 'no-store'
    });
    if (!res.ok) throw new Error('version_check_failed');
    const data = await res.json();
    const serverVer = Number(data.pwVersion || 1);

    if (localValid && Number(state.pwVersion) === serverVer) {
      return { allowed: true, reason: 'online_valid', pwVersion: serverVer };
    }

    clearAuthPass();
    return {
      allowed: false,
      reason: localValid ? 'version_changed' : 'expired_or_missing',
      pwVersion: serverVer
    };
  } catch {
    // 네트워크 일시 오류나 학교 와이파이 차단 시: 30일 이내면 통과 유지
    return localValid
      ? { allowed: true, reason: 'fallback_offline_valid', pwVersion: state.pwVersion }
      : { allowed: false, reason: 'network_error' };
  }
}

/**
 * 비밀번호 검증 요청 (doPost)
 * 반환값: { ok: boolean, message: string, lockRemainingMs?: number, pwVersion?: number }
 */
export async function verifyPassword(pw) {
  const remaining = isLocked();
  if (remaining > 0) {
    const sec = Math.ceil(remaining / 1000);
    return {
      ok: false,
      lockRemainingMs: remaining,
      message: `잠시 후 다시 시도해 주세요 (${sec}초 남음).`
    };
  }

  const trimmed = String(pw || '');
  if (!trimmed) {
    return { ok: false, message: '비밀번호를 입력해 주세요.' };
  }

  if (!isAuthConfigured()) {
    return { ok: false, message: 'Apps Script 주소가 아직 설정되지 않았어요.' };
  }

  try {
    const res = await fetch(CONFIG.AUTH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      body: JSON.stringify({ pw: trimmed })
    });
    const data = await res.json();

    if (data && data.ok === true) {
      const pwVersion = Number(data.pwVersion || 1);
      const expires = Date.now() + CONFIG.AUTH_TTL_DAYS * DAY_MS;
      setAuthState({
        ok: true,
        pwVersion,
        expires,
        failCount: 0,
        lockUntil: 0
      });
      return { ok: true, pwVersion, message: '확인됐어요.' };
    }

    const cur = getAuthState();
    const failCount = (cur.failCount || 0) + 1;
    const locked = failCount >= CONFIG.AUTH_MAX_FAILS;
    const lockUntil = locked ? Date.now() + CONFIG.AUTH_LOCK_MS : 0;
    setAuthState({
      ok: false,
      failCount: locked ? 0 : failCount,
      lockUntil
    });

    return {
      ok: false,
      lockRemainingMs: locked ? CONFIG.AUTH_LOCK_MS : 0,
      message: locked
        ? '5번 틀려서 1분 동안 잠시 쉬어요.'
        : `비밀번호가 맞지 않아요. (${failCount}/${CONFIG.AUTH_MAX_FAILS})`
    };
  } catch {
    return {
      ok: false,
      message: '연결하지 못했어요. 학교 와이파이에서 안 되면 LTE로 한 번 열어 주세요.'
    };
  }
}
