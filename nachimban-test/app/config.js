/**
 * 2028 내 입시 나침반 — 전역 설정 (한 곳에서만 관리)
 *
 * 참고:
 * - AUTH_ENDPOINT에는 Apps Script 웹앱 배포 URL(/exec)만 넣습니다.
 * - 비밀번호·해시·솔트·토큰은 이 파일이나 저장소에 절대 넣지 않습니다.
 */
export const CONFIG = Object.freeze({
  APP_ID: '2028-nachimban',
  APP_NAME: '2028 내 입시 나침반',
  APP_VERSION: '0.1.0',
  SCHEMA_VERSION: 1,
  DATA_CACHE_NAME: 'dpa-data-v1',
  AUTH_ENDPOINT: '', // 배포 시 Apps Script 웹앱 URL(/exec)을 입력
  AUTH_TTL_DAYS: 30,
  AUTH_MAX_FAILS: 5,
  AUTH_LOCK_MS: 60 * 1000,
  CSAT_DATE: '2027-11-18',
  CSAT_LABEL: '2028학년도 수능',
  DEFAULT_THEME: 'track',
  DEFAULT_FONT_SIZE: 'normal',
  DEFAULT_JUDGE: Object.freeze({ safe: 0.3, big: 1.0 })
});
