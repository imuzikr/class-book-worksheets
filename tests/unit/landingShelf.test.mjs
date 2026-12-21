// 대문의 책장 — 자리 셈과 책 목록(lib/landingShelf.js)
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  SHELF_BOOKS, SHELF_GAP, SHELF_TURN,
  bookFootprint, flyStart, frontPose, frontZoom, shelfExtra, shelfHit, shelfLayout, shelfScale, springSettled, springStep,
} from "@/lib/landingShelf.js";

test("책 목록 — 열쇠가 겹치지 않고, 이름은 화면의 낱말 그대로, 그림 파일이 있다", () => {
  const keys = SHELF_BOOKS.map((b) => b.key);
  assert.equal(new Set(keys).size, keys.length);
  const names = SHELF_BOOKS.map((b) => b.name);
  for (const name of ["책방", "책 나눔", "책 광장", "교실", "개인 아지트", "독서 펫"]) assert.ok(names.includes(name), name);
  for (const b of SHELF_BOOKS) {
    assert.ok(b.line && b.desc && b.points.length === 3 && b.caption, b.key);
    assert.ok(b.art.alt, `${b.key} alt`);
    const files = [b.art.thumb, b.art.src, ...(b.art.list || [])].filter(Boolean);
    for (const f of files) assert.ok(existsSync(`public${f}`), f);
    // 옛 이름을 쓰지 않는다
    const text = [b.name, b.sub, b.line, b.desc, b.caption, ...b.points].join(" ");
    assert.ok(!/책나눔|책 봄|독서 광장|내 서재/.test(text), b.key);
  }
});

test("대문 — 책장을 쓰고, 걷어 낸 것(콜라주 · 시안 화면 · 사진판)이 남아 있지 않다", () => {
  const page = readFileSync("app/page.js", "utf8");
  assert.ok(page.includes("LandingBookshelf"));
  for (const gone of ["lp-stage", "LandingShot", "landingScenes"]) assert.ok(!page.includes(gone), gone);
  for (const f of ["app/shelf-preview", "app/shelf-photo-preview", "lib/landingPhotoShelf.js", "lib/landingScenes.js"]) assert.ok(!existsSync(f), f);
  // 책 모양은 처음의 단순한 책 — 실물 흉내(천 결 · 금박)는 걷었습니다(선생님 결정)
  const css = readFileSync("components/landing/landing-shelf.css", "utf8");
  for (const gone of ["--ls-noise", "--ls-gilt", "feTurbulence", ".lps-"]) assert.ok(!css.includes(gone), gone);
});

test("책이 차지하는 폭 — 꽂혀 있으면 두께, 돌면 표지가 드러난다", () => {
  const b = SHELF_BOOKS[0];
  assert.equal(bookFootprint(b, 0), b.thick);
  assert.ok(Math.abs(bookFootprint(b, 90) - b.depth) < 1e-9);
  assert.ok(bookFootprint(b, SHELF_TURN) > b.thick);
});

test("자리 — 꽂혀 있을 때는 가운데 맞춤, 틈은 일정", () => {
  const { xs, widths, rest } = shelfLayout(SHELF_BOOKS, -1);
  assert.ok(Math.abs(xs[0] + rest / 2) < 1e-9);
  const last = xs.length - 1;
  assert.ok(Math.abs(xs[last] + widths[last] - rest / 2) < 1e-9);
  for (let i = 1; i < xs.length; i += 1) {
    assert.ok(Math.abs(xs[i] - (xs[i - 1] + widths[i - 1] + SHELF_GAP)) < 1e-9);
  }
});

test("자리 — 빠져나온 책은 꽂혀 있던 자리를 품고, 이웃은 겹치지 않게 반씩 비킨다", () => {
  const rest = shelfLayout(SHELF_BOOKS, -1);
  const extra = shelfExtra(SHELF_BOOKS);
  for (let a = 0; a < SHELF_BOOKS.length; a += 1) {
    const on = shelfLayout(SHELF_BOOKS, a);
    assert.equal(on.extra, extra);
    assert.ok(on.lefts[a] <= rest.lefts[a]);
    assert.ok(on.lefts[a] + on.widths[a] >= rest.lefts[a] + rest.widths[a]);
    // 그린 책(돌아간 책등 + 표지)은 제 자리 안에 선다
    const drawn = bookFootprint(SHELF_BOOKS[a], SHELF_TURN);
    assert.ok(on.xs[a] >= on.lefts[a] - 1e-9);
    assert.ok(on.xs[a] + drawn <= on.lefts[a] + on.widths[a] + 1e-9);
    for (let i = 1; i < on.lefts.length; i += 1) {
      assert.ok(on.lefts[i] - (on.lefts[i - 1] + on.widths[i - 1]) >= SHELF_GAP - 1e-9, `겹침 ${a}:${i}`);
    }
    // 왼쪽 · 오른쪽으로 같은 만큼
    if (a > 0) assert.ok(Math.abs(rest.xs[0] - on.xs[0] - extra / 2) < 1e-9);
    if (a < on.xs.length - 1) {
      const last = on.xs.length - 1;
      assert.ok(Math.abs(on.xs[last] - rest.xs[last] - extra / 2) < 1e-9);
    }
  }
});

test("어느 책 위인가 — 책등 위의 마우스는 책이 빠져나온 뒤에도 그 책 위(떨리지 않음)", () => {
  const rest = shelfLayout(SHELF_BOOKS, -1);
  for (let a = 0; a < SHELF_BOOKS.length; a += 1) {
    const on = shelfLayout(SHELF_BOOKS, a);
    for (const f of [0.02, 0.5, 0.98]) {
      const x = rest.lefts[a] + rest.widths[a] * f;
      assert.equal(shelfHit(rest, x), a);
      assert.equal(shelfHit(on, x), a);
    }
  }
});

test("어느 책 위인가 — 옆 책으로 넘어가면 그 책이 빠져나온 자리에서도 그 책 위", () => {
  for (let a = 0; a < SHELF_BOOKS.length - 1; a += 1) {
    const on = shelfLayout(SHELF_BOOKS, a);
    const next = shelfLayout(SHELF_BOOKS, a + 1);
    // 오른쪽 이웃의 책등 위(빠져나온 a 기준의 자리)
    for (const f of [0.05, 0.5, 0.95]) {
      const x = on.lefts[a + 1] + on.widths[a + 1] * f;
      assert.equal(shelfHit(on, x), a + 1);
      assert.equal(shelfHit(next, x), a + 1);
    }
    // 반대로 왼쪽 이웃으로
    for (const f of [0.05, 0.5, 0.95]) {
      const x = next.lefts[a] + next.widths[a] * f;
      assert.equal(shelfHit(next, x), a);
      assert.equal(shelfHit(on, x), a);
    }
  }
});

test("어느 책 위인가 — 책장 바깥은 -1, 틈은 가까운 책", () => {
  const rest = shelfLayout(SHELF_BOOKS, -1);
  assert.equal(shelfHit(rest, rest.xs[0] - 40), -1);
  assert.equal(shelfHit(rest, rest.rest / 2 + 40), -1);
  assert.equal(shelfHit(rest, NaN), -1);
  const mid = rest.xs[1] - SHELF_GAP / 2;
  assert.equal(shelfHit(rest, mid - 0.5), 0);
  assert.equal(shelfHit(rest, mid + 0.5), 1);
});

test("배율 — 넓으면 1, 좁으면 가장 벌어진 책장이 다 들어오게", () => {
  assert.equal(shelfScale(4000, SHELF_BOOKS), 1);
  assert.equal(shelfScale(0, SHELF_BOOKS), 1);
  const s = shelfScale(360, SHELF_BOOKS, { margin: 12 });
  assert.ok(s < 1 && s >= 0.3);
  const widest = Math.max(...SHELF_BOOKS.map((_, i) => {
    const l = shelfLayout(SHELF_BOOKS, i);
    return l.lefts[l.lefts.length - 1] + l.widths[l.widths.length - 1] - l.lefts[0];
  }));
  assert.ok(widest * s <= 360 + 1e-6);
});

test("스프링 — 목표로 모이고 멈춘다", () => {
  let pos = 0;
  let vel = 0;
  for (let i = 0; i < 240; i += 1) [pos, vel] = springStep(pos, vel, 100, 1 / 60);
  assert.ok(Math.abs(pos - 100) < 0.05);
  assert.ok(springSettled(pos, vel, 100, 0.1));
  // 오래 멈췄다 돌아온 탭(dt가 큼)에도 튀지 않는다
  const [p2] = springStep(0, 0, 100, 5);
  assert.ok(p2 >= 0 && p2 < 100);
});

test("날아오는 출발 자세 — 가운데와 높이를 맞춘다", () => {
  const from = { left: 100, top: 400, width: 120, height: 160 };
  const to = { left: 500, top: 100, width: 350, height: 500 };
  const s = flyStart(from, to);
  assert.equal(s.scale, 160 / 500);
  assert.equal(s.dx, 160 - 675);
  assert.equal(s.dy, 480 - 350);
  assert.deepEqual(flyStart(null, to), { dx: 0, dy: 0, scale: 1 });
});

test("정면 — 표지가 제 자리 한가운데에 오고, 표지 위에 있는 동안은 그 책", () => {
  for (let a = 0; a < SHELF_BOOKS.length; a += 1) {
    const b = SHELF_BOOKS[a];
    const on = shelfLayout(SHELF_BOOKS, a);
    const pose = frontPose(on, SHELF_BOOKS, a);
    assert.ok(frontZoom(b) > 1 && frontZoom(b) < 1.2);
    const center = on.lefts[a] + on.widths[a] / 2;
    assert.ok(Math.abs((pose.left + pose.right) / 2 - center) < 1e-6, `가운데 ${a}`);
    assert.ok(Math.abs(pose.right - pose.left - b.depth * pose.zoom) < 1e-6);
    // 표지의 양 끝 바로 안쪽은 이웃의 자리지만, 표지를 붙들면 이 책
    const hold = { index: a, left: pose.left, right: pose.right };
    for (const x of [pose.left + 1, center, pose.right - 1]) assert.equal(shelfHit(on, x, { hold }), a);
    // 표지 바깥은 지금까지대로
    if (a < SHELF_BOOKS.length - 1) assert.equal(shelfHit(on, pose.right + 2, { hold }), shelfHit(on, pose.right + 2));
    // 표지를 벗어나 옆 책으로 넘어간 자리는, 그 책이 빠져나온 자리에서도 그 책(되돌아오며 떨리지 않음)
    if (a < SHELF_BOOKS.length - 1) {
      const x = pose.right + 2;
      const next = shelfHit(on, x, { hold });
      assert.ok(next > a);
      assert.equal(shelfHit(shelfLayout(SHELF_BOOKS, next), x), next);
    }
    if (a > 0) {
      const x = pose.left - 2;
      const prev = shelfHit(on, x, { hold });
      assert.ok(prev < a);
      assert.equal(shelfHit(shelfLayout(SHELF_BOOKS, prev), x), prev);
    }
  }
  assert.equal(frontPose(shelfLayout(SHELF_BOOKS, 0), SHELF_BOOKS, 99), null);
});
