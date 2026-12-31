/**
 * 2028 내 입시 나침반 — 테마 적용·전환 모듈
 * - themes.json 원본 토큰을 그대로 사용
 * - html[data-theme] 속성 전환 + dpa.settings.theme 저장 (학생 기록 유지)
 */
import { CONFIG } from './config.js';
import { getSettings, updateSettings } from './storage.js';

export const THEME_MESSAGES = Object.freeze({
  track: '트랙 위에 섰어! 오늘 할 일 하나만 먼저 찍어 보자.',
  blue: '오늘도 방향 잘 잡았네. 차근차근 나아가면 돼.',
  night: '밤에도 조용히 준비 중이구나. 무리하지 말고 하나씩.',
  soft: '오늘도 수고 많았어! 천천히 네 속도로 가 보자.'
});

let cachedThemes = null;

export async function loadThemes() {
  if (cachedThemes) return cachedThemes;
  const res = await fetch('./data/themes.json', { cache: 'default' });
  if (!res.ok) throw new Error('themes.json 불러오기 실패');
  cachedThemes = await res.json();
  return cachedThemes;
}

export function getActiveThemeId() {
  return document.documentElement.getAttribute('data-theme') || getSettings().theme || CONFIG.DEFAULT_THEME;
}

export async function applyTheme(themeId, persist = true) {
  const safeId = themeId || CONFIG.DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', safeId);

  try {
    const data = await loadThemes();
    const spec = data.themes[safeId] || data.themes[CONFIG.DEFAULT_THEME];
    if (spec) {
      const root = document.documentElement.style;
      Object.entries(spec).forEach(([k, v]) => {
        if (k.startsWith('--')) root.setProperty(k, v);
      });
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme && spec['--hero-bg']) {
        metaTheme.setAttribute('content', spec['--hero-bg']);
      }
    }
  } catch {
    // 오프라인 초기 로드 등에서 실패해도 theme.css의 data-theme 토큰이 즉시 적용됨
  }

  if (persist) {
    updateSettings({ theme: safeId });
  }
  return safeId;
}

export function applyFontSize(size, persist = true) {
  const safeSize = ['small', 'normal', 'large'].includes(size) ? size : 'normal';
  document.documentElement.setAttribute('data-font-size', safeSize);
  if (persist) updateSettings({ fontSize: safeSize });
  return safeSize;
}

export async function getThemeInfo(themeId) {
  const data = await loadThemes();
  const id = data.themes[themeId] ? themeId : CONFIG.DEFAULT_THEME;
  return {
    id,
    ...data.themes[id],
    characterPath: `./assets/characters/${data.themes[id].character}`,
    greeting: THEME_MESSAGES[id] || THEME_MESSAGES.track
  };
}

export async function listThemes() {
  const data = await loadThemes();
  return Object.entries(data.themes).map(([id, spec]) => ({
    id,
    ...spec,
    characterPath: `./assets/characters/${spec.character}`,
    greeting: THEME_MESSAGES[id] || THEME_MESSAGES.track
  }));
}
