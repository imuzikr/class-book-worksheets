// =============================================================
// 대문의 책장 — 책 목록과 자리 셈 (시안 · 선생님 요청 2026년 12월)
// -------------------------------------------------------------
// 책장에 책등이 보이게 꽂힌 책들 위로 마우스를 움직이면 그 책이 하나씩 빠져나오며 표지를 보이고,
// 누르면 책이 꺼내져 가운데에서 펼쳐집니다(components/landing/LandingBookshelf.jsx).
// 여기에는 화면 없이 셀 수 있는 것만 둡니다 — 책 목록 · 책이 차지하는 폭 · 자리 · 어느 책 위인가 · 스프링.
//   · 책 한 권 = 책이을의 기능 하나. 이름은 화면 · 문서의 낱말 그대로입니다('책 나눔' · '책 광장' · '개인 아지트').
//   · 길이는 모두 px(책장을 줄이는 배율은 화면이 곱함 — shelfScale).
//   · 시험 tests/unit/landingShelf.test.mjs
// =============================================================

// 스치는 동안 빠져나온 책이 도는 각(도) — 책등이 이만큼 돌아가며 오른쪽 면(앞표지)이 비스듬히 보입니다.
export const SHELF_TURN = 40;
// 머물면(SHELF_DWELL_MS) 끝까지 돌아 앞표지가 정면을 봅니다(선생님 요청 · 2026년 12월).
export const SHELF_FRONT = 90;
export const SHELF_DWELL_MS = 280;
// 책을 보는 눈 — 책등 한가운데 앞, 선반에서 SHELF_EYE_HEIGHT만큼 위(책 윗면의 종이가 살짝 보이는 높이).
//   CSS(.ls-eye)가 같은 값을 씁니다(화면 조각이 변수로 넘김).
export const SHELF_PERSPECTIVE = 1300;
export const SHELF_EYE_HEIGHT = 430;
// 앞으로 나오는 거리(px) — 비스듬히 빠져나왔을 때 · 정면을 볼 때 더
export const SHELF_PULL = 26;
export const SHELF_PULL_FRONT = 14;
// 정면을 볼 때 살짝 들어 올리는 높이(px)
export const SHELF_LIFT_FRONT = 22;
// 책 사이 틈
export const SHELF_GAP = 6;
// 책장 좌우에 남겨 두는 자리(소품 · 여유)
export const SHELF_MARGIN = 132;

// look = 책등의 생김새 — label(종이 이름표) · bands(돋은 띠와 금박) · block(위아래 다른 천을 댄 두 색 장정)
function book(key, name, sub, thick, height, color, ink, rest) {
  // 표지의 폭(= 책의 깊이)은 높이의 0.68 — 펼친 책(가로:세로 0.7)과 거의 같은 비율입니다.
  return Object.freeze({ key, name, sub, thick, height, depth: Math.round(height * 0.68), color, ink, ...rest });
}

export const SHELF_BOOKS = Object.freeze([
  book("bookroom", "책방", "열한 가지 독서 활동", 62, 322, "#c96a4c", "#fff6ea", {
    look: "label",
    line: "닿소리 채우기부터 낱말 빙고까지, 열한 가지 활동으로 생각을 나눠요",
    desc: "책을 읽고 생각을 나누는 독서 활동이 열한 가지 있어요. 혼자서도, 모둠으로도 함께합니다.",
    points: ["닿소리 채우기 · 곁텍스트 읽기로 책과 가까워져요", "RAFT 글쓰기 · 마인드맵 · KWLS로 생각을 정리해요", "가로세로 낱말 퀴즈와 낱말 빙고로 놀며 배워요"],
    art: { kind: "scene", src: "/landing-reading.webp", srcSet: "/landing-reading-800.webp 800w, /landing-reading.webp 1654w", thumb: "/landing-reading-800.webp", alt: "나무 아래에서 친구들이 함께 책을 읽는 그림", fit: "contain" },
    caption: "함께 읽고 생각을 나누는 책방",
  }),
  book("reading", "책 나눔", "독서 기록과 성장", 68, 338, "#35603f", "#f6f1dc", {
    look: "bands",
    line: "읽은 만큼 책꽂이에 쌓이고, 독서 발자국이 경험치가 되어 레벨이 올라요",
    desc: "읽은 책을 책꽂이에 꽂고 독서 발자국을 남겨요. 읽은 만큼 경험치가 쌓여 레벨이 오릅니다.",
    points: ["독서 발자국과 한 권의 책으로 기록해요", "열여덟 가지 뱃지를 모아요", "독서 맵을 따라 Lv.10까지 여행해요"],
    art: { kind: "scene", src: "/reading-journey/map-cloud-islands.webp", thumb: "/reading-journey/map-cloud-islands-preview.webp", alt: "구름 위 섬들을 잇는 길이 그려진 독서 맵" },
    caption: "레벨을 따라 걷는 독서 맵",
  }),
  book("pet", "독서 펫", "읽을수록 자라는 친구", 56, 300, "#bf8a2c", "#fff8e6", {
    look: "block",
    line: "알에서 깨어난 펫이 내가 읽은 만큼 열 단계로 자라요",
    desc: "모두에게 알이 하나씩 주어져요. 책을 읽으면 알이 깨어나고, 읽을수록 열 단계로 자랍니다.",
    points: ["열 가지 펫 가운데 누가 깨어날까요?", "책 광장에서 나와 함께 걸어요", "레벨이 오르면 내 캐릭터의 옷도 달라져요"],
    art: {
      kind: "pets", thumb: "/reading-pets/cat-06-160.webp", alt: "알에서 깨어나 자라는 고양이 펫",
      list: ["/reading-pets/egg.webp", "/reading-pets/cat-04.webp", "/reading-pets/cat-10.webp"],
    },
    caption: "알 → 4단계 → 10단계",
  }),
  book("plaza", "책 광장", "친구들의 책 이야기", 70, 330, "#2f7461", "#f4f0dc", {
    look: "bands",
    line: "펫과 함께 광장을 거닐며 친구들의 책 이야기를 읽고 댓글을 남겨요",
    desc: "내 캐릭터가 펫과 함께 광장을 걸어요. 친구들이 읽는 책과 감상을 만나고 댓글을 남깁니다.",
    points: ["가판대에서 친구가 지금 읽는 책을 만나요", "광장 책꽂이에서 완독한 책의 감상을 읽어요", "댓글로 생각을 주고받아요"],
    art: { kind: "scene", src: "/landing/plaza.webp", srcSet: "/landing/plaza-800.webp 800w, /landing/plaza.webp 1440w", thumb: "/landing/plaza-800.webp", alt: "분수가 있는 책 광장에서 학생 캐릭터들이 펫과 함께 거니는 장면" },
    caption: "분수 옆 가판대와 광장 책꽂이",
  }),
  book("classroom", "교실", "제자리에 앉아 출석", 58, 312, "#41608a", "#f3f1e4", {
    look: "label",
    line: "내 책상에 앉으면 선생님이 칠판 앞에서 출석을 확인해요",
    desc: "책 광장의 포털을 지나면 교실이에요. 자리표대로 내 책상이 있고, 앉아 있으면 출석이 됩니다.",
    points: ["자리표의 내 자리에 앉아요", "선생님이 출석부 앞에서 출석을 확인해요", "책 광장과 포털로 이어져요"],
    art: { kind: "scene", src: "/landing/classroom.webp", srcSet: "/landing/classroom-800.webp 800w, /landing/classroom.webp 1440w", thumb: "/landing/classroom-800.webp", alt: "칠판 앞에 선생님이 서 있고 학생 캐릭터들이 책상에 앉아 있는 교실 장면" },
    caption: "칠판 앞의 선생님과 우리 반",
  }),
  book("hideout", "개인 아지트", "나만의 작은 방", 64, 324, "#6c4d79", "#f6efe2", {
    look: "block",
    line: "책을 읽어 모은 글냥으로 소품을 사서 나만의 방을 꾸며요",
    desc: "책을 읽으면 글냥이 모여요. 소품 상점에서 가구와 방 배경을 사서 나만의 방을 꾸밉니다.",
    points: ["소품 상점에서 가구와 방 배경을 골라요", "소품을 끌어 옮기고 돌려 놓아요", "펫이 창가 방석에서 쉬어요"],
    art: { kind: "scene", src: "/landing/hideout.webp", srcSet: "/landing/hideout-800.webp 800w, /landing/hideout.webp 1440w", thumb: "/landing/hideout-800.webp", alt: "숲속 소품으로 꾸민 방에 학생 캐릭터가 서 있고 펫이 방석에서 쉬는 장면" },
    caption: "이야기가 머무는 작은 방",
  }),
]);

const RAD = Math.PI / 180;

// 책이 책장에서 차지하는 가로 폭 — 책등이 turn도만큼 돌면 책등은 좁아지고(cos) 표지가 드러납니다(sin).
export function bookFootprint(item, turn = 0) {
  const r = Math.max(0, Math.min(90, Number(turn) || 0)) * RAD;
  return item.thick * Math.cos(r) + item.depth * Math.sin(r);
}

// 책들의 자리 — 가운데가 0인 좌표. active(빠져나온 책)가 있으면 좌우로 반씩 밀어 자리를 냅니다.
//   · xs[i] = 책 i를 그릴 왼쪽 끝 · lefts[i] · widths[i] = 그 책의 것으로 치는 자리(어느 책 위인가 — shelfHit)
//   · rest = 다 꽂혀 있을 때의 전체 폭 · extra = 벌어지는 폭
//   · 벌어지는 폭은 어느 책이든 같습니다(가장 많이 드러나는 책 기준 — 책마다 다르면 옆 책으로 넘어가는 순간
//     마우스 밑의 책이 한 권 건너뛸 수 있음). 덜 드러나는 책은 그 자리 가운데에 섭니다.
//   · 빠져나온 책의 자리는 꽂혀 있던 자리를 품습니다(왼쪽으로 반 · 오른쪽으로 반) — 책등 위에 있던 마우스가
//     책이 빠져나온 뒤에도 그 책 위에 남아, 책이 빠졌다 들어갔다 떨리지 않습니다.
export function shelfExtra(books, turn = SHELF_TURN) {
  return books.length ? Math.max(...books.map((b) => bookFootprint(b, turn) - b.thick)) : 0;
}

export function shelfLayout(books, active = -1, { gap = SHELF_GAP, turn = SHELF_TURN } = {}) {
  const n = books.length;
  const rest = books.reduce((sum, b) => sum + b.thick, 0) + gap * Math.max(0, n - 1);
  const on = Number.isInteger(active) && active >= 0 && active < n ? active : -1;
  const extra = on < 0 ? 0 : shelfExtra(books, turn);
  const xs = [];
  const lefts = [];
  const widths = [];
  let x = -rest / 2;
  for (let i = 0; i < n; i += 1) {
    const shift = on < 0 ? 0 : i <= on ? -extra / 2 : extra / 2;
    lefts.push(x + shift);
    widths.push(i === on ? books[i].thick + extra : books[i].thick);
    // 빠져나온 책은 제 자리의 가운데에
    xs.push(i === on ? x + shift + (books[i].thick + extra - bookFootprint(books[i], turn)) / 2 : x + shift);
    x += books[i].thick + gap;
  }
  return { xs, lefts, widths, rest, extra, active: on };
}

// 정면을 보는 책이 화면에서 커 보이는 배율 — 표지가 책 두께 + 나온 거리만큼 눈에 가까워집니다.
export function frontZoom(item, { perspective = SHELF_PERSPECTIVE, pull = SHELF_PULL + SHELF_PULL_FRONT } = {}) {
  return perspective / (perspective - item.thick - pull);
}

// 정면을 보는 책의 자리 — { x: 책을 그릴 왼쪽 끝(돌기 전 책등의 왼쪽), left · right: 화면에 보이는 표지의 좌우 }
//   표지가 제 자리(lefts · widths)의 한가운데에 오게 합니다. 표지가 제 자리보다 넓어 이웃 책을 조금 덮습니다
//   (책을 꺼내 들고 있는 모습 — 이웃을 더 밀어내지 않아 책장이 한 번 더 출렁이지 않음).
//   눈이 책등 한가운데 앞에 있으므로, 표지의 왼쪽 끝은 x + T/2 - (T/2)·zoom, 폭은 D·zoom입니다.
export function frontPose(layout, books, index, opts) {
  const item = books[index];
  if (!item) return null;
  const zoom = frontZoom(item, opts);
  const center = layout.lefts[index] + layout.widths[index] / 2;
  const x = center - item.thick / 2 - ((item.depth - item.thick) * zoom) / 2;
  const left = x + item.thick / 2 - (item.thick / 2) * zoom;
  return { x, left, right: left + item.depth * zoom, zoom };
}

// 가로 좌표 x(가운데 0)가 어느 책 위인가 — 지금 자리(layout) 기준. 책 사이 틈은 가까운 책의 것, 바깥은 -1.
//   hold = 정면을 보는 책의 보이는 표지({ index, left, right }) — 그 위에 있는 동안은 그 책입니다(표지가 이웃의
//   자리까지 덮으므로, 표지 위에서 마우스를 움직이다 옆 책으로 넘어가지 않게).
export function shelfHit(layout, x, { gap = SHELF_GAP, pad = 10, hold = null } = {}) {
  const { lefts: xs, widths } = layout;
  const n = xs.length;
  if (!n || !Number.isFinite(x)) return -1;
  if (hold && hold.index >= 0 && hold.index < n && x >= hold.left && x <= hold.right) return hold.index;
  if (x < xs[0] - pad || x > xs[n - 1] + widths[n - 1] + pad) return -1;
  let hit = 0;
  for (let i = 1; i < n; i += 1) {
    if (x >= xs[i] - gap / 2) hit = i;
  }
  return hit;
}

// 책장이 화면에 다 들어오게 줄이는 배율(1이 천장) — 가장 넓게 벌어졌을 때(가장 두꺼운 표지가 빠져나옴)를 기준으로.
export function shelfScale(available, books, { gap = SHELF_GAP, turn = SHELF_TURN, margin = SHELF_MARGIN } = {}) {
  if (!(available > 0) || !books.length) return 1;
  const rest = shelfLayout(books, -1, { gap, turn }).rest;
  const need = rest + shelfExtra(books, turn) + margin * 2;
  return Math.max(0.3, Math.min(1, available / need));
}

// 스프링 한 걸음(반암시적 오일러) — [자리, 빠르기]를 돌려줍니다. dt는 초(멈췄다 돌아온 탭은 1/30초로 자름).
export function springStep(pos, vel, target, dt, stiffness = 210, damping = 24) {
  const h = Math.max(0, Math.min(1 / 30, dt));
  const v = vel + (stiffness * (target - pos) - damping * vel) * h;
  return [pos + v * h, v];
}

// 다 왔나 — 자리와 빠르기가 모두 작으면
export function springSettled(pos, vel, target, eps = 0.02) {
  return Math.abs(target - pos) < eps && Math.abs(vel) < eps * 10;
}

// 꺼낸 책이 날아오는 출발 자세 — 책장 속 책의 상자(from)에서 가운데 닫힌 책의 상자(to)로.
//   to를 기준으로 얼마나 옮기고(dx · dy) 줄여야(scale) from과 가운데 · 높이가 맞는가.
export function flyStart(from, to) {
  if (!from || !to || !(to.height > 0)) return { dx: 0, dy: 0, scale: 1 };
  return {
    dx: from.left + from.width / 2 - (to.left + to.width / 2),
    dy: from.top + from.height / 2 - (to.top + to.height / 2),
    scale: Math.max(0.05, from.height / to.height),
  };
}
