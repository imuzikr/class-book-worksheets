// =============================================================
// 떠 있는 동그라미의 자리 — 끌어 옮긴 자리를 화면 안으로 셈합니다
// -------------------------------------------------------------
// 그리기는 components/FloatingHub.jsx. 여기는 Firebase를 안 가져와 tests/unit이
// 그대로 읽습니다.
//
// [저장은 화면 비율]
// 동그라미 **가운데**를 화면 폭 · 높이에 대한 비율(0~1)로 적습니다
// ({ fx, fy }). px로 적으면 큰 화면에서 오른쪽 아래에 둔 것이 작은 화면에서
// 밖으로 나갑니다. 비율이면 '오른쪽 아래 언저리'가 어느 화면에서든 그 언저리입니다.
//
// [펼치는 쪽은 화면 가운데로]
// 큰 원(300px) · 메신저 창(380×580)은 동그라미 모서리에 붙어 **화면 가운데 쪽으로**
// 펼쳐집니다. 동그라미가 왼쪽 절반이면 오른쪽으로(isLeft), 위쪽 절반이면
// 아래로(isTop). 기본 자리(오른쪽 아래)에서는 지금까지처럼 왼쪽 위로 펼쳐집니다.
// =============================================================

export const HUB_FAB = 56; // 동그라미 지름 — CSS `.hub-fab`과 같아야 합니다
export const HUB_EDGE = 8; // 화면 가장자리에서 띄울 최소 간격
export const HUB_DRAG_MIN = 6; // 이만큼 움직여야 '끌기'(그 아래는 누르기)

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

// 저장해 둔 값이 쓸 만한가 — 아니면 null(기본 자리)
export function cleanHubPos(raw) {
  if (!raw || typeof raw !== "object") return null;
  const { fx, fy } = raw;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  return { fx: clamp(fx, 0, 1), fy: clamp(fy, 0, 1) };
}

// 손가락 · 마우스가 있는 가운데 자리(px) → 저장할 비율
export function hubPosFromPoint(cx, cy, w, h) {
  if (!w || !h) return null;
  return cleanHubPos({ fx: cx / w, fy: cy / h });
}

// 비율 → 화면 위 자리. null이면 기본 자리(CSS가 정함).
//  left · top · right · bottom: 동그라미 상자의 네 변이 화면 가장자리에서 떨어진 거리(px)
//  isLeft · isTop: 큰 원 · 메신저를 어느 쪽으로 펼칠지
export function hubPlacement(pos, w, h) {
  const p = cleanHubPos(pos);
  if (!p || !w || !h) return null;
  const half = HUB_FAB / 2;
  const cx = clamp(p.fx * w, HUB_EDGE + half, w - HUB_EDGE - half);
  const cy = clamp(p.fy * h, HUB_EDGE + half, h - HUB_EDGE - half);
  const left = Math.round(cx - half);
  const top = Math.round(cy - half);
  return {
    left,
    top,
    right: Math.round(w - left - HUB_FAB),
    bottom: Math.round(h - top - HUB_FAB),
    isLeft: cx < w / 2,
    isTop: cy < h / 2,
  };
}

// ── 책 나눔에서는 '독서로 검색 · 성장·뱃지'(선생님은 '공지 보내기'도)만(선생님 요청 · 2026년 11월) ──────────────
// 책 나눔(?area=reading)이 열려 있으면 동그라미의 행성 가운데 '독서로 검색'과 '성장·뱃지'(책 나눔 왼쪽의 뱃지 칸을 옮겨 온 창),
// 선생님의 '공지 보내기'(한때 책 광장 · 교실 맵 위의 '공지사항' 단추 — 선생님 요청으로 동그라미로 옮기며 책 나눔에서도 켬)만
// 켜고, 나머지는 흐린 회색으로 세워 둡니다(FloatingHub의 libraryOnly — 눌러도 열리지 않음).
// **학생도 교사처럼, 예외 없이**입니다(선생님 결정 · 2026년 11월). 한때 학생은 책방이 열린 반에서만 막았고, 그다음에는
// 책방과 리더보드를 모두 끈 반의 학생만 '갈 화면이 없다'고 그대로 두었는데 둘 다 걷었습니다(되살리지 마세요) — 출석은
// 동그라미가 아니라 책 나눔 머리의 '출석하기' · 교실의 출석부로 하고('내 출석부' 행성은 지난 기록 보기), 그런 반의 학생은
// 메신저 · 과일 바구니 · 분석 리포트를 열 곳이 없는 채로 둡니다(메신저만 손들기의 '메신저에서 이어 가기'로 열림).
export const HUB_LIBRARY_KEY = "library";
export const HUB_BADGES_KEY = "badges";
export const HUB_NOTICE_KEY = "notice";   // 공지 보내기 — 선생님에게만 서는 행성(학생 목록에는 없음)
// 글냥 지갑 — 학생에게만 서는 행성(개인 아지트를 켠 반 · 선생님 요청 · 2026년 12월). 글냥은 책 나눔의 화폐라 책 나눔에서도 켭니다.
export const HUB_WALLET_KEY = "wallet";
export const HUB_READING_KEYS = Object.freeze([HUB_LIBRARY_KEY, HUB_BADGES_KEY, HUB_NOTICE_KEY, HUB_WALLET_KEY]);
export function hubLibraryOnly({ readingOpen = false } = {}) {
  return !!readingOpen;
}
// 이 행성이 꺼져 있나 — libraryOnly일 때 '독서로 검색' · '성장·뱃지' · '공지 보내기' 말고 전부
export function hubItemOff(key, libraryOnly) {
  return !!libraryOnly && !HUB_READING_KEYS.includes(key);
}

// ── 행성이 서는 궤도 ───────────────────────────────────────
// 일곱까지는 반지름 101px · 첫 행성(메신저)이 맨 위(12시)에서 시계 방향입니다. 여덟(선생님의 책 나눔 — '성장·뱃지'와
// '공지 보내기'가 함께 섬)이면 101px 궤도에서는 행성 사이가 7px로 붙고, 한 행성이 동그라미 쪽 대각선(45°)에 서서 닫기
// 동그라미(56px)와 8px로 붙었습니다. 그때는 궤도를 110px로 넓히고 반 칸(22.5°) 돌려 네 대각선을 비웁니다 — 행성 사이
// 14px · 동그라미와 19px이고, 행성 바깥 끝(145px)은 원판(300px — 반지름 150) 안입니다(시험 tests/unit/hubPlace.test.mjs).
export const HUB_DISC = 300;          // 원판 — CSS `.hub-disc`와 같아야 합니다
export const HUB_PLANET = 70;         // 행성 지름 — CSS `.hub-item`과 같아야 합니다
export const HUB_ORBIT = 101;
export const HUB_ORBIT_WIDE = 110;
/** 행성 n개의 궤도 — { radius, start(첫 행성의 각도 · 도), step(행성 사이 각도) }. 각도는 오른쪽 0° · 아래 90°(화면 좌표) */
export function hubOrbit(count) {
  const n = Math.max(1, Math.floor(Number(count)) || 1);
  const step = 360 / n;
  return n >= 8
    ? { radius: HUB_ORBIT_WIDE, start: -90 + step / 2, step }
    : { radius: HUB_ORBIT, start: -90, step };
}
