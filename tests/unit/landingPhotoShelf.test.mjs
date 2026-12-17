// 대문의 책장(사진판) — 자리 셈(lib/landingPhotoShelf.js)과 굽는 스크립트의 좌표
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PHOTO_BOOKS, PHOTO_COVER_RATIO, PHOTO_CROP, PHOTO_NARROW, PHOTO_QUADS,
  photoFront, photoGeometry, photoHit, photoView,
} from "@/lib/landingPhotoShelf.js";
import { SHELF_BOOKS } from "@/lib/landingShelf.js";

test("좌표 — 굽는 스크립트(scripts/prepare-shelf-photo.py)와 같다", () => {
  const py = readFileSync("scripts/prepare-shelf-photo.py", "utf8");
  const nums = (text) => (text.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const quads = py.slice(py.indexOf("QUADS = ["), py.indexOf("SCALE ="));
  assert.deepEqual(nums(quads), PHOTO_QUADS.flat(2));
  const crop = nums(py.match(/CROP = \(([^)]*)\)/)[1]);
  assert.deepEqual(crop, [PHOTO_CROP.left, PHOTO_CROP.top, PHOTO_CROP.left + PHOTO_CROP.width, PHOTO_CROP.top + PHOTO_CROP.height]);
  assert.equal(Number(py.match(/COVER_RATIO = ([\d.]+)/)[1]), PHOTO_COVER_RATIO);
});

test("책 — 여섯 권이 왼쪽부터 차례로, 글은 그린 책장과 같은 목록", () => {
  assert.equal(PHOTO_BOOKS.length, 6);
  PHOTO_BOOKS.forEach((b, i) => {
    assert.equal(b.name, SHELF_BOOKS[i].name);
    assert.equal(b.accent, SHELF_BOOKS[i].color);
    assert.ok(b.spine.endsWith(`spine-${i + 1}.webp`) && b.cover.endsWith(`cover-${i + 1}.webp`));
    assert.ok(b.thick > 30 && b.height > 250 && Math.abs(b.lean) < 5);
    if (i) assert.ok(b.foot > PHOTO_BOOKS[i - 1].foot);
  });
});

test("기울기 — 위가 왼쪽으로 누운 책은 음수", () => {
  const g = photoGeometry(PHOTO_QUADS[0]);
  assert.ok(g.lean < -2 && g.lean > -4);
  assert.equal(g.thick, 46);
  assert.equal(g.height, 298);
  assert.ok(photoGeometry(PHOTO_QUADS[5]).lean > 0);
});

test("어느 책 위인가 — 책등의 네 귀 안쪽은 그 책, 바깥은 -1", () => {
  PHOTO_QUADS.forEach((quad, i) => {
    const [tl, tr, br, bl] = quad;
    const inside = [
      [(tl[0] + tr[0]) / 2, tl[1] + 12],
      [(bl[0] + br[0]) / 2, bl[1] - 12],
      [(tl[0] + tr[0] + bl[0] + br[0]) / 4, (tl[1] + bl[1]) / 2],
    ];
    for (const [x, y] of inside) assert.equal(photoHit(PHOTO_BOOKS, x - PHOTO_CROP.left, y - PHOTO_CROP.top), i, `책 ${i}`);
  });
  assert.equal(photoHit(PHOTO_BOOKS, 40, 300), -1);
  assert.equal(photoHit(PHOTO_BOOKS, 600, 300), -1);
  assert.equal(photoHit(PHOTO_BOOKS, 200, 60), -1);
  assert.equal(photoHit(PHOTO_BOOKS, NaN, 300), -1);
});

test("정면 — 표지가 책등 한가운데에 오되 사진 밖으로 나가지 않는다", () => {
  PHOTO_BOOKS.forEach((b) => {
    const pose = photoFront(b);
    assert.ok(pose.zoom > 1 && pose.zoom < 1.2);
    assert.ok(pose.left >= 8 - 1e-9 && pose.right <= PHOTO_CROP.width - 8 + 1e-9);
    assert.ok(Math.abs(pose.right - pose.left - b.depth * pose.zoom) < 1e-6);
    // 책등은 늘 보이는 표지 밑에 — 마우스가 책등 위에 있으면 표지 위
    assert.ok(pose.left <= b.foot && pose.right >= b.foot);
  });
  const mid = PHOTO_BOOKS[3];
  const pose = photoFront(mid);
  assert.ok(Math.abs((pose.left + pose.right) / 2 - (mid.foot + mid.head) / 2) < 1e-6);
  // 좁은 화면(보여 주는 부분 안에서)
  PHOTO_BOOKS.forEach((b) => {
    const p = photoFront(b, { min: PHOTO_NARROW.left, width: PHOTO_NARROW.width });
    assert.ok(p.left >= PHOTO_NARROW.left && p.right <= PHOTO_NARROW.left + PHOTO_NARROW.width);
  });
});

test("보여 주는 부분 — 넓으면 사진 전체, 좁으면 책 여섯 권 둘레만", () => {
  assert.deepEqual(photoView(1240), { left: 0, width: 1240, scale: 1 });
  assert.equal(photoView(2000).scale, 1.25);
  const phone = photoView(358);
  assert.equal(phone.left, PHOTO_NARROW.left);
  assert.ok(Math.abs(phone.scale - 358 / PHOTO_NARROW.width) < 1e-9);
  // 좁은 부분 안에 책 여섯 권이 다 들어온다
  PHOTO_BOOKS.forEach((b) => {
    assert.ok(Math.min(b.foot, b.head) - b.thick / 2 >= PHOTO_NARROW.left);
    assert.ok(Math.max(b.foot, b.head) + b.thick / 2 <= PHOTO_NARROW.left + PHOTO_NARROW.width);
  });
  assert.equal(photoView(0).scale, 1);
});
