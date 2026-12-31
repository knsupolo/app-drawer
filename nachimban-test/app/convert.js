/**
 * 2028 내 입시 나침반 — 5등급↔9등급 환산, 판정, 내신 평균 계산
 * 인수인계 문서 규칙 그대로 구현 (외부 의존성 없음)
 */

// 숫자는 화면에 보여 줄 때 소수 둘째 자리까지 반올림
export const r2 = (x) => Math.round(x * 100) / 100;

/**
 * conversion.json이 { rows: [...] } 형태거나 배열 그대로 들어와도 안전하게 배열 반환
 */
function normalizeTable(T) {
  if (Array.isArray(T)) return T;
  if (T && Array.isArray(T.rows)) return T.rows;
  throw new Error('환산표 데이터 형식이 올바르지 않아요.');
}

/**
 * 내 5등급 평균 → 9등급 범위
 * @param {number} v 5등급 평균 (1.00 ~ 5.00)
 * @param {Array<{g5:number,lo:number,hi:number}>|{rows:Array}} T conversion.json
 */
export function fiveToNine(v, T) {
  const rows = normalizeTable(T);
  if (typeof v !== 'number' || Number.isNaN(v) || v < 1 || v > 5) return null;

  const hit = rows.find((r) => Math.abs(r.g5 - v) < 1e-9);
  if (hit) return { lo: hit.lo, hi: hit.hi, interp: false };

  const i = rows.findIndex((r) => r.g5 > v);
  if (i <= 0) return { lo: rows[0].lo, hi: rows[0].hi, interp: false };

  const a = rows[i - 1];
  const b = rows[i];
  const t = (v - a.g5) / (b.g5 - a.g5);
  return {
    lo: r2(a.lo + t * (b.lo - a.lo)),
    hi: r2(a.hi + t * (b.hi - a.hi)),
    interp: true
  };
}

/**
 * 입결 9등급 값 → 5등급 값
 * @param {number} x 9등급 입결 원값 (1.00 ~ 9.00)
 * @param {Array<{g5:number,lo:number,hi:number}>|{rows:Array}} T conversion.json
 */
export function nineToFive(x, T) {
  const rows = normalizeTable(T);
  if (typeof x !== 'number' || Number.isNaN(x) || x < 1 || x > 9) return null;

  // 9등급 1.00 ~ 1.63 구간 → 5등급 1.0 (표 첫 행 상한 이하)
  if (x <= rows[0].hi) return { g5: 1.0, interp: false };

  const hit = rows.find((r) => x >= r.lo && x <= r.hi);
  if (hit) return { g5: hit.g5, interp: false };

  const i = rows.findIndex((r) => r.lo > x);
  if (i <= 0) return { g5: rows[rows.length - 1].g5, interp: false };

  const a = rows[i - 1];
  const b = rows[i];
  const t = (x - a.hi) / (b.lo - a.hi);
  return {
    g5: r2(a.g5 + t * (b.g5 - a.g5)),
    interp: true
  };
}

/**
 * 입결 판정
 * @param {number|null|undefined} cut9 70% 컷(없으면 50% 컷)
 * @param {{lo:number,hi:number}} myRange fiveToNine() 결과
 * @param {{safe:number,big:number}} S settings.json ({ safe: 0.3, big: 1.0 })
 */
export function judge(cut9, myRange, S = { safe: 0.3, big: 1.0 }) {
  if (cut9 == null) return { label: '입결 준비 중' };
  const mid = (myRange.lo + myRange.hi) / 2;
  const d = r2(cut9 - mid); // 양수면 내가 더 좋음
  if (d >= S.safe) return { label: '안정', d, big: false };
  if (d <= -S.safe) {
    const big = d <= -S.big;
    return { label: '소신', d, big, note: big ? '차이가 커요' : '' };
  }
  return { label: '적정', d, big: false };
}

/**
 * 내신 평균: 등급 없는 과목(성취도만)은 제외
 * @param {Array<{grade:number|null,credit:number}>} subjects
 */
export function gradeAvg(subjects) {
  const s = (subjects || []).filter(
    (x) => typeof x.grade === 'number' && x.grade >= 1 && x.grade <= 5 && x.credit > 0
  );
  const credit = s.reduce((a, x) => a + x.credit, 0);
  return credit ? r2(s.reduce((a, x) => a + x.grade * x.credit, 0) / credit) : null;
}

/**
 * 환산 범위 문자열 포맷 (보간이면 '(보간)' 자동 부착)
 */
export function formatRange(res) {
  if (!res) return '-';
  const suffix = res.interp ? ' (보간)' : '';
  return `${res.lo.toFixed(2)}~${res.hi.toFixed(2)}${suffix}`;
}

export function formatG5(res) {
  if (!res) return '-';
  const suffix = res.interp ? ' (보간)' : '';
  return `${res.g5.toFixed(2)}${suffix}`;
}
