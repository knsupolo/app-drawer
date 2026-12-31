/**
 * 2028 내 입시 나침반 — 1단계 코어 (라우팅 · 상태 · 공용 로더 · 설정 화면)
 */
import { CONFIG } from './config.js';
import {
  getSettings,
  updateSettings,
  getStudentData,
  setStudentData,
  exportBackupDownload,
  importBackupObject,
  clearAllStudentData,
  getAudioStats
} from './storage.js';
import {
  applyTheme,
  applyFontSize,
  getActiveThemeId,
  getThemeInfo,
  listThemes
} from './theme.js';
import { checkAccess, verifyPassword, isAuthConfigured } from './auth.js';
import { fiveToNine, judge, formatRange } from './convert.js';

const state = {
  route: 'home',
  conversion: null,
  judgeSettings: CONFIG.DEFAULT_JUDGE,
  meta: null,
  deleteStep: 0
};

/* ---------------- 공통 유틸 ---------------- */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function calcDday(targetDateStr = CONFIG.CSAT_DATE) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = targetDateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const diff = Math.round((target - today) / (24 * 60 * 60 * 1000));
  if (diff === 0) return 'D-DAY';
  return diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
}

let toastTimer = null;
export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

export async function loadJsonData(relPath) {
  const res = await fetch(`./data/${relPath}`, { cache: 'default' });
  if (!res.ok) throw new Error(`${relPath} 불러오기 실패`);
  return res.json();
}

export function detectInAppBrowser() {
  const ua = navigator.userAgent || '';
  return /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line|DaumApps/i.test(ua);
}

/* ---------------- 라우팅 ---------------- */

export function navigate(route) {
  const valid = ['home', 'grades', 'explore', 'practice', 'dict', 'settings'];
  state.route = valid.includes(route) ? route : 'home';
  if (location.hash !== `#${state.route}`) {
    history.replaceState(null, '', `#${state.route}`);
  }
  updateTabHighlight();
  renderCurrentRoute();
}

function updateTabHighlight() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.route === state.route;
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

/* ---------------- 화면 렌더링 ---------------- */

async function renderCurrentRoute() {
  const root = document.getElementById('view-root');
  if (!root) return;

  switch (state.route) {
    case 'home':
      await renderHome(root);
      break;
    case 'grades':
      renderGrades(root);
      break;
    case 'explore':
      renderExplore(root);
      break;
    case 'practice':
      renderPractice(root);
      break;
    case 'dict':
      renderDict(root);
      break;
    case 'settings':
      await renderSettings(root);
      break;
    default:
      await renderHome(root);
  }
}

async function renderHome(root) {
  const theme = await getThemeInfo(getActiveThemeId());
  const profile = getStudentData('profile');
  const dday = calcDday(CONFIG.CSAT_DATE);

  root.innerHTML = `
    <section class="hero-card" aria-label="수능 D-day">
      <div class="hero-eyebrow">${escapeHtml(CONFIG.CSAT_LABEL)} · 2027.11.18.(목)</div>
      <h2 class="hero-dday">${escapeHtml(dday)}</h2>
      <div class="hero-meta">내 성적은 이 폰에만 저장돼요 · 입시 정보는 참고용이에요</div>
    </section>

    <section class="mascot-row" aria-label="캐릭터 안내">
      <img src="${escapeHtml(theme.characterPath)}" alt="${escapeHtml(theme.name)} 캐릭터" />
      <div>
        <span class="mascot-name">${escapeHtml(theme.name)}</span>
        <p class="mascot-speech">${escapeHtml(theme.greeting)}</p>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <h3 class="card-title">다음 내 일정</h3>
        <span class="badge">예상</span>
      </div>
      <p class="muted">아직 등록한 내 일정이 없어요. 다음 단계에서 공식 일정과 내 일정을 함께 보여 줄게요.</p>
      <div class="card-foot">공식 일정 기준: 대교협 2028학년도 기본사항</div>
    </section>

    <section class="card">
      <div class="card-head">
        <h3 class="card-title">5등급 → 9등급 빠른 환산 체험</h3>
        <span class="badge">확정</span>
      </div>
      <p class="muted">평균등급 하나만 넣어도 환산 범위와 판정 규칙을 바로 확인할 수 있어요.</p>
      <div class="btn-row">
        <button class="btn btn-primary" type="button" data-go="grades">내 성적에서 해 보기</button>
        <button class="btn" type="button" data-go="settings">테마 바꾸기</button>
      </div>
      <div class="card-foot">
        체대 준비 모드: ${profile.isPe ? '켜짐 (실기 탭 표시)' : '꺼짐 (설정에서 켤 수 있어요)'}
      </div>
    </section>
  `;

  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.go));
  });
}

function renderGrades(root) {
  const profile = getStudentData('profile');
  const peChip = profile.isPe ? '<span class="badge">실기 기록 탭 활성</span>' : '';

  root.innerHTML = `
    <div class="notice-bar">참고용, 합격 예측 아님. 원서는 선생님과 상담해요.</div>
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">내 성적 (5등급 내신 · 9등급 모의고사)</h3>
        ${peChip}
      </div>
      <p class="muted">1단계 뼈대에서는 환산·판정 코어 모듈(<code>convert.js</code>) 연결만 먼저 시험할 수 있어요.</p>
      <div class="field">
        <label for="quick-g5">내신 5등급 평균 (1.00 ~ 5.00)</label>
        <input id="quick-g5" type="number" step="0.01" min="1" max="5" value="2.18" inputmode="decimal" />
      </div>
      <div class="field">
        <label for="quick-cut9">비교할 입결 9등급 컷 (예: 3.9, 3.7, 3.2)</label>
        <input id="quick-cut9" type="number" step="0.01" min="1" max="9" value="3.9" inputmode="decimal" />
      </div>
      <div class="btn-row">
        <button id="btn-calc-preview" class="btn btn-primary" type="button">환산·판정 확인</button>
      </div>
      <div id="preview-output" class="preview-result"></div>
      <div class="card-foot">출처: 경기도교육청 수시NAVI · 전수조사 자료가 아니므로 고교 특성에 따라 차이가 있을 수 있어요.</div>
    </section>
  `;

  const updatePreview = () => {
    const g5 = Number(root.querySelector('#quick-g5').value);
    const cut9 = Number(root.querySelector('#quick-cut9').value);
    const out = root.querySelector('#preview-output');
    if (!state.conversion) {
      out.textContent = '환산표를 불러오는 중이에요.';
      return;
    }
    const range = fiveToNine(g5, state.conversion);
    if (!range) {
      out.textContent = '5등급 평균은 1.00~5.00 사이로 입력해 주세요.';
      return;
    }
    const res = judge(Number.isNaN(cut9) ? null : cut9, range, state.judgeSettings);
    const badgeClass =
      res.label === '안정'
        ? 'badge-verdict-safe'
        : res.label === '적정'
        ? 'badge-verdict-fit'
        : 'badge-verdict-reach';

    out.innerHTML = `
      <div>9등급 환산 범위: <strong>${escapeHtml(formatRange(range))}</strong></div>
      <div>판정 결과: <span class="badge ${badgeClass}">${escapeHtml(res.label)}</span>
        ${res.d != null ? `<span class="muted"> (차이 ${res.d > 0 ? '+' : ''}${res.d.toFixed(2)})</span>` : ''}
        ${res.note ? ` <span class="text-accent">${escapeHtml(res.note)}</span>` : ''}
      </div>
    `;
  };

  root.querySelector('#btn-calc-preview').addEventListener('click', updatePreview);
  updatePreview();
}

function renderExplore(root) {
  root.innerHTML = `
    <div class="notice-bar">2028 전형 한눈에 · 계열/전공 · 대학별 입결 · 체대 바이블 자리</div>
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">탐색 기능 준비 중 (1단계 뼈대)</h3>
        <span class="badge">예상</span>
      </div>
      <p class="muted">다음 단계에서 대학 목록(<code>admissions/index.json</code>)을 먼저 불러오고, 권역별 입결 JSON은 필요할 때 불러오게 연결해요.</p>
    </section>
  `;
}

function renderPractice(root) {
  root.innerHTML = `
    <div class="notice-bar">전형 자가 진단 · 수시 6장 카드 · 면접 연습 자리</div>
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">연습 기능 준비 중 (1단계 뼈대)</h3>
        <span class="badge">예상</span>
      </div>
      <p class="muted">면접 녹음은 기기 안 <code>IndexedDB (dpa-audio)</code>에만 저장되며 백업 JSON에는 포함되지 않아요.</p>
    </section>
  `;
}

function renderDict(root) {
  root.innerHTML = `
    <div class="notice-bar">대입 용어 사전 (검색 · 분류 · 즐겨찾기) 자리</div>
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">대입 사전 준비 중 (1단계 뼈대)</h3>
        <span class="badge">예상</span>
      </div>
      <p class="muted">다음 단계에서 초성 검색과 즐겨찾기가 붙은 <code>terms.json</code>을 연결해요.</p>
    </section>
  `;
}

async function renderSettings(root) {
  const settings = getSettings();
  const profile = getStudentData('profile');
  const themes = await listThemes();
  const audio = await getAudioStats();
  const metaText = state.meta
    ? `앱 v${state.meta.appVersion} · 데이터 v${state.meta.dataVersion} · 기준일 ${state.meta.updated}`
    : `앱 v${CONFIG.APP_VERSION}`;

  root.innerHTML = `
    <section class="card">
      <div class="card-head">
        <h3 class="card-title">테마 (바꿔도 내 기록은 그대로예요)</h3>
        <span class="badge">4종</span>
      </div>
      <div class="theme-grid" role="group" aria-label="테마 선택">
        ${themes
          .map(
            (t) => `
          <button
            class="theme-card"
            type="button"
            data-theme-id="${escapeHtml(t.id)}"
            aria-pressed="${settings.theme === t.id ? 'true' : 'false'}"
          >
            <img src="${escapeHtml(t.characterPath)}" alt="${escapeHtml(t.name)} 캐릭터" />
            <div>
              <strong>${escapeHtml(t.name)}</strong><br />
              <span class="theme-swatch" style="background:${escapeHtml(t['--primary'])}"></span>
              <span class="muted" style="font-size:0.78rem;">${escapeHtml(t['--radius'])}</span>
            </div>
          </button>`
          )
          .join('')}
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">화면 · 프로필</h3>
      <div class="field">
        <label for="font-size-select">글자 크기</label>
        <select id="font-size-select">
          <option value="small" ${settings.fontSize === 'small' ? 'selected' : ''}>조금 작게</option>
          <option value="normal" ${settings.fontSize === 'normal' ? 'selected' : ''}>보통 (기본)</option>
          <option value="large" ${settings.fontSize === 'large' ? 'selected' : ''}>크게</option>
        </select>
      </div>
      <label style="display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;">
        <input id="toggle-pe" type="checkbox" ${profile.isPe ? 'checked' : ''} style="width:20px;height:20px;" />
        <span><strong>체대 준비 모드</strong> (끄면 실기 탭을 숨겨요)</span>
      </label>
    </section>

    <section class="card">
      <h3 class="card-title">내 기록 백업 / 복원</h3>
      <p class="muted">이 파일에는 내 성적이 들어 있어요. 다른 사람에게 보내지 마세요.</p>
      <div class="btn-row">
        <button id="btn-export" class="btn btn-primary" type="button">백업 내보내기 (.json)</button>
        <button id="btn-import-trigger" class="btn" type="button">백업 가져오기</button>
      </div>
      <input id="import-file-input" class="hidden" type="file" accept="application/json,.json" />
      <div class="divider-note">
        면접 녹음 저장소(<code>dpa-audio</code>): ${audio.count}개 · ${(audio.bytes / 1024).toFixed(1)}KB (백업 제외)
      </div>
    </section>

    <section class="card">
      <h3 class="card-title">내 기록 모두 지우기</h3>
      <p class="muted">지우기 전에 백업을 먼저 저장해 두는 걸 권해요. 녹음(<code>dpa-audio</code>)까지 함께 지워져요.</p>
      <button id="btn-delete-all" class="btn" type="button">내 기록 모두 지우기 (2단계 확인)</button>
    </section>

    <section class="card">
      <h3 class="card-title">버전 · 안내</h3>
      <p class="muted">${escapeHtml(metaText)}</p>
      <p class="muted">앱 비밀번호는 열기 장치일 뿐이에요. 내 기록을 지키는 건 휴대폰 잠금이에요.</p>
      <p class="muted">학교 와이파이에서 열리지 않으면 LTE나 집 와이파이로 한 번 열어 주세요.</p>
    </section>
  `;

  // 테마 즉시 전환
  root.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextTheme = btn.dataset.themeId;
      await applyTheme(nextTheme, true);
      showToast('테마를 바꿨어요. 내 기록은 그대로예요.');
      await renderSettings(root);
    });
  });

  // 글자 크기
  root.querySelector('#font-size-select').addEventListener('change', (e) => {
    applyFontSize(e.target.value, true);
    showToast('글자 크기를 바꿨어요.');
  });

  // 체대 준비 토글
  root.querySelector('#toggle-pe').addEventListener('change', (e) => {
    const cur = getStudentData('profile');
    setStudentData('profile', { ...cur, isPe: e.target.checked });
    showToast(e.target.checked ? '체대 준비 모드를 켰어요.' : '체대 준비 모드를 껐어요.');
  });

  // 백업 내보내기
  root.querySelector('#btn-export').addEventListener('click', () => {
    exportBackupDownload();
    showToast('백업 파일을 저장했어요. 다른 사람에게 보내지 마세요.');
  });

  // 백업 가져오기
  const fileInput = root.querySelector('#import-file-input');
  root.querySelector('#btn-import-trigger').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const restored = importBackupObject(json);
      if (restored.settings?.theme) await applyTheme(restored.settings.theme, false);
      if (restored.settings?.fontSize) applyFontSize(restored.settings.fontSize, false);
      showToast('백업과 테마를 복원했어요.');
      await renderSettings(root);
    } catch (err) {
      showToast(err.message || '백업 파일을 읽지 못했어요.');
    } finally {
      fileInput.value = '';
    }
  });

  // 2단계 삭제 확인 모달 열기
  root.querySelector('#btn-delete-all').addEventListener('click', () => openDeleteModal());
}

/* ---------------- 오버레이 제어 ---------------- */

function openDeleteModal() {
  state.deleteStep = 1;
  const overlay = document.getElementById('delete-overlay');
  const title = document.getElementById('delete-title');
  const body = document.getElementById('delete-body');
  const nextBtn = document.getElementById('delete-confirm-btn');
  title.textContent = '1단계 확인: 정말 모두 지울까요?';
  body.textContent = '내신·모의고사·실기·6장 판·일정·면접 기록과 녹음이 모두 사라져요. 먼저 백업을 저장해 두는 걸 권해요.';
  nextBtn.textContent = '다음 확인으로';
  overlay.classList.remove('hidden');
}

function setupStaticBindings() {
  // 하단 탭 & 헤더 설정 버튼
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  // 인앱 브라우저 배너
  if (detectInAppBrowser()) {
    const banner = document.getElementById('inapp-banner');
    banner.classList.remove('hidden');
    document.getElementById('btn-open-external').addEventListener('click', () => {
      const url = location.href;
      if (/android/i.test(navigator.userAgent)) {
        location.href = `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;end`;
      } else {
        showToast('오른쪽 아래 메뉴에서 Safari로 열기를 눌러 주세요.');
      }
    });
  }

  // 온보딩 1장
  document.getElementById('onboarding-input-btn').addEventListener('click', () => {
    updateSettings({ onboardingDone: true });
    document.getElementById('onboarding-overlay').classList.add('hidden');
    navigate('grades');
  });
  document.getElementById('onboarding-browse-btn').addEventListener('click', () => {
    updateSettings({ onboardingDone: true });
    document.getElementById('onboarding-overlay').classList.add('hidden');
    navigate('home');
  });

  // 2단계 전체 삭제 모달
  document.getElementById('delete-cancel-btn').addEventListener('click', () => {
    state.deleteStep = 0;
    document.getElementById('delete-overlay').classList.add('hidden');
  });
  document.getElementById('delete-confirm-btn').addEventListener('click', async () => {
    if (state.deleteStep === 1) {
      state.deleteStep = 2;
      document.getElementById('delete-title').textContent = '2단계 최종 확인';
      document.getElementById('delete-body').textContent = '되돌릴 수 없어요. 이 기기의 모든 학생 기록과 녹음을 지금 바로 지울까요?';
      document.getElementById('delete-confirm-btn').textContent = '지금 모두 지우기';
      return;
    }
    await clearAllStudentData();
    state.deleteStep = 0;
    document.getElementById('delete-overlay').classList.add('hidden');
    showToast('모든 기록과 녹음을 지웠어요.');
    if (state.route === 'settings') renderCurrentRoute();
  });

  // 비밀번호 확인 폼
  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('auth-input');
    const msg = document.getElementById('auth-msg');
    const submitBtn = document.getElementById('auth-submit');
    submitBtn.disabled = true;
    msg.textContent = '확인 중이에요...';
    const res = await verifyPassword(input.value);
    submitBtn.disabled = false;
    if (res.ok) {
      input.value = '';
      document.getElementById('auth-overlay').classList.add('hidden');
      maybeShowOnboarding();
    } else {
      msg.textContent = res.message;
    }
  });
}

function maybeShowOnboarding() {
  const settings = getSettings();
  if (!settings.onboardingDone) {
    document.getElementById('onboarding-overlay').classList.remove('hidden');
  }
}

/* ---------------- 부트스트랩 ---------------- */

async function init() {
  const settings = getSettings();
  applyFontSize(settings.fontSize, false);
  await applyTheme(settings.theme, false);

  try {
    const [conv, jset, meta] = await Promise.all([
      loadJsonData('conversion.json'),
      loadJsonData('settings.json'),
      loadJsonData('meta.json')
    ]);
    state.conversion = conv;
    state.judgeSettings = jset;
    state.meta = meta;
  } catch {
    // 오프라인/초기 로드 실패 시 기본값 유지
  }

  setupStaticBindings();

  const initialHash = (location.hash || '#home').replace('#', '');
  navigate(initialHash);

  // 비밀번호 확인 흐름
  const access = await checkAccess();
  if (!access.allowed && isAuthConfigured()) {
    const overlay = document.getElementById('auth-overlay');
    const msg = document.getElementById('auth-msg');
    if (access.reason === 'version_changed') {
      msg.textContent = '비밀번호가 바뀌었어요. 새 비밀번호를 입력해 주세요.';
    } else if (access.reason === 'offline_expired') {
      msg.textContent = '인터넷 연결 후 비밀번호를 다시 확인해 주세요.';
    } else {
      msg.textContent = '선생님께 받은 비밀번호를 입력해 주세요.';
    }
    overlay.classList.remove('hidden');
  } else {
    maybeShowOnboarding();
  }

  // 서비스 워커 등록
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
