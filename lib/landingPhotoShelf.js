// =============================================================
// 대문의 책장 — 사진판(시안 · 선생님 요청 2026년 12월 "진짜 사진에 책이을 내용으로 일부 수정")
// -------------------------------------------------------------
// 진짜 책장 사진에서 두꺼운 책 여섯 권을 떼어 '책이을' 책으로 바꿉니다. 그림은 scripts/prepare-shelf-photo.py가
// 굽고(바탕 · 반듯하게 편 책등 · 책등의 결로 만든 표지), 여기는 그 책들이 사진의 어디에 서 있는지와
// 화면 없이 셀 수 있는 것(자리 · 기울기 · 어느 책 위인가 · 정면의 자리)을 둡니다.
//   · 좌표는 원본 사진의 px. PHOTO_QUADS · PHOTO_CROP은 굽는 스크립트와 같아야 합니다(시험이 견줌).
//   · 책의 글(이름 · 소개)은 그린 책장과 같은 목록(SHELF_BOOKS)입니다 — 왼쪽 책부터 차례로.
//   · 사진 속 책은 무거운 진짜 책이라 이웃을 밀지 않습니다. 고른 책만 앞으로 빠져나와 이웃 위에 겹칩니다.
//   · 시험 tests/unit/landingPhotoShelf.test.mjs
// =============================================================
import { SHELF_BOOKS, SHELF_PERSPECTIVE, SHELF_PULL, SHELF_PULL_FRONT } from "./landingShelf.js";

export const PHOTO_DIR = "/landing/shelf-photo";
// 사진에서 쓰는 부분 — { left, top, width, height }
export const PHOTO_CROP = Object.freeze({ left: 0, top: 0, width: 1240, height: 447 });
// 좁은 화면에서 보여 주는 부분(책 여섯 권 둘레만) — 가로 범위
export const PHOTO_NARROW = Object.freeze({ left: 46, width: 440, below: 720 });
// 책등의 네 귀 — [왼위, 오른위, 오른아래, 왼아래]
export const PHOTO_QUADS = Object.freeze([
  [[86, 150], [132, 150], [146, 448], [100, 448]],
  [[134, 150], [174, 150], [185, 448], [148, 448]],
  [[176, 150], [231, 150], [238, 448], [187, 448]],
  [[235, 151], [290, 151], [293, 448], [241, 448]],
  [[295, 148], [368, 148], [363, 448], [298, 448]],
  [[372, 147], [442, 147], [434, 448], [368, 448]],
]);
// 스치는 동안 도는 각 — 이웃이 비켜 주지 않으므로 그린 책장(40도)보다 작게
export const PHOTO_TURN = 26;
// 앞표지의 가로:세로(굽는 스크립트의 COVER_RATIO)
export const PHOTO_COVER_RATIO = 0.7;
const NUMERALS = ["I", "II", "III", "IV", "V", "VI"];

// 네 귀 → 반듯한 책(잘라 쓰는 부분 기준의 px) — 아래 가운데를 축으로 lean도만큼 기울어 서 있습니다
export function photoGeometry(quad, crop = PHOTO_CROP) {
  const [tl, tr, br, bl] = quad;
  const thick = Math.round((tr[0] - tl[0] + (br[0] - bl[0])) / 2);
  const height = Math.round((bl[1] - tl[1] + (br[1] - tr[1])) / 2);
  const foot = (bl[0] + br[0]) / 2 - crop.left; // 아래 가운데의 x
  const head = (tl[0] + tr[0]) / 2 - crop.left; // 위 가운데의 x
  return {
    thick,
    height,
    depth: Math.round(height * PHOTO_COVER_RATIO),
    x: foot - thick / 2,
    foot,
    head,
    top: (tl[1] + tr[1]) / 2 - crop.top,
    bottom: (bl[1] + br[1]) / 2 - crop.top,
    lean: (Math.atan2(head - foot, height) * 180) / Math.PI,
  };
}

export const PHOTO_BOOKS = Object.freeze(
  PHOTO_QUADS.map((quad, i) => {
    const item = SHELF_BOOKS[i];
    return Object.freeze({
      ...item,
      ...photoGeometry(quad),
      numeral: NUMERALS[i],
      // accent = 펼친 책의 꾸밈색(그린 책장의 책 색) · color = 책등 · 표지의 바탕(사진의 가죽빛)
      accent: item.color,
      color: "#3a2819",
      ink: "#efe6cf",
      spine: `${PHOTO_DIR}/spine-${i + 1}.webp`,
      cover: `${PHOTO_DIR}/cover-${i + 1}.webp`,
    });
  }),
);

// (x, y)가 어느 책등 위인가 — 기울어 선 책의 그 높이에서의 가운데를 따라갑니다. 틈은 가까운 책, 바깥은 -1.
export function photoHit(books, x, y, { pad = 4 } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  let best = -1;
  let bestGap = Infinity;
  books.forEach((b, i) => {
    if (y < b.top - pad * 2 || y > b.bottom + pad * 2) return;
    const u = Math.max(0, Math.min(1, (b.bottom - y) / b.height));
    const center = b.foot + (b.head - b.foot) * u;
    const gap = Math.abs(x - center) - b.thick / 2;
    if (gap <= pad && gap < bestGap) { best = i; bestGap = gap; }
  });
  return best;
}

// 정면을 보는 책의 자리 — 표지가 제 책등 한가운데에 오되 사진 밖으로 나가지 않게.
//   x = 책을 그릴 왼쪽 끝(돌기 전 책등의 왼쪽) · left · right = 보이는 표지의 좌우 · zoom = 커 보이는 배율
export function photoFront(item, { width = PHOTO_CROP.width, min = 0, perspective = SHELF_PERSPECTIVE, pull = SHELF_PULL + SHELF_PULL_FRONT, margin = 8 } = {}) {
  const zoom = perspective / (perspective - item.thick - pull);
  const shown = item.depth * zoom;
  const center = (item.foot + item.head) / 2;
  const left = Math.max(min + margin, Math.min(min + width - margin - shown, center - shown / 2));
  // 눈이 책등 한가운데 앞이므로 표지의 왼쪽 끝 = x + T/2 - (T/2)·zoom
  const x = left - item.thick / 2 + (item.thick / 2) * zoom;
  return { x, left, right: left + shown, zoom };
}

// 화면 폭에 맞춰 사진의 어느 부분을 얼마나 줄여 보여 줄까 — { left, width, scale }
export function photoView(available, crop = PHOTO_CROP, narrow = PHOTO_NARROW) {
  if (!(available > 0)) return { left: 0, width: crop.width, scale: 1 };
  const part = available < narrow.below ? { left: narrow.left, width: narrow.width } : { left: 0, width: crop.width };
  return { ...part, scale: Math.min(1.25, available / part.width) };
}
