#!/usr/bin/env python3
# =============================================================
# 대문 책장(사진판 시안)의 그림 굽기 — 진짜 책장 사진에서 책 여섯 권을 떼어 '책이을' 책으로 바꿉니다
# -------------------------------------------------------------
#   python3 scripts/prepare-shelf-photo.py <원본 사진> [public/landing/shelf-photo]
# 하는 일(선생님 요청 · 2026년 12월 "진짜 사진에 책이을 내용으로 일부 수정"):
#   1. 사진을 화면에 쓸 만큼 자릅니다(CROP) → base.webp. 떼어 낸 책 여섯 권의 자리는 어두운 빈칸으로 둡니다
#      (책이 빠져나오면 그 뒤가 보여야 하므로).
#   2. 책등 여섯을 네 귀(QUADS)로 반듯하게 펴서 따로 굽습니다 → spine-N.webp(2배 크기).
#      원래 찍힌 글자 · 딱지는 지웁니다(밝고 색 없는 점을 가려 주변으로 메우고, 같은 책등의 글자 없는 띠에서
#      잔결을 가져와 얹음). 새 제목은 그림에 굽지 않고 화면이 글자로 얹습니다(lib/landingPhotoShelf.js).
#   3. 사진에 없는 앞표지는 그 책등의 결을 이어 붙여 만듭니다 → cover-N.webp.
# 좌표는 원본 사진의 px이고 lib/landingPhotoShelf.js의 PHOTO_QUADS와 같아야 합니다(시험이 견줌).
# 필요한 것: Pillow · numpy (OpenCV 없이)
# =============================================================
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CROP = (0, 0, 1240, 447)  # left, top, right, bottom — 아래 선반의 널과 그 밑은 뺍니다

# 책등의 네 귀 — (왼위, 오른위, 오른아래, 왼아래)
QUADS = [
    ((86, 150), (132, 150), (146, 448), (100, 448)),
    ((134, 150), (174, 150), (185, 448), (148, 448)),
    ((176, 150), (231, 150), (238, 448), (187, 448)),
    ((235, 151), (290, 151), (293, 448), (241, 448)),
    ((295, 148), (368, 148), (363, 448), (298, 448)),
    ((372, 147), (442, 147), (434, 448), (368, 448)),
]
SCALE = 2  # 편 책등을 굽는 배율
CLEAN_BAND = (0.63, 0.80)  # 책등에서 글자가 없는 띠(높이의 비율) — 잔결을 가져오는 곳
COVER_RATIO = 0.7  # 앞표지의 가로:세로


def rectify(src, quad):
    (tl, tr, br, bl) = quad
    w = round(((tr[0] - tl[0]) + (br[0] - bl[0])) / 2)
    h = round(((bl[1] - tl[1]) + (br[1] - tr[1])) / 2)
    data = (tl[0], tl[1], bl[0], bl[1], br[0], br[1], tr[0], tr[1])
    return src.transform((w * SCALE, h * SCALE), Image.QUAD, data, Image.BICUBIC)


def text_mask(rgb):
    """밝고 색이 옅은 점(흰 글자 · 종이 딱지) — 조금 넓혀서"""
    a = rgb.astype(np.float32)
    lum = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    sat = a.max(axis=2) - a.min(axis=2)
    # 책등마다 밝기가 달라 그 책등의 가운데값을 기준으로
    base = np.median(lum)
    m = (lum > max(118.0, base + 52.0)) & (sat < 74.0)
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
    return np.asarray(img) > 0


def diffuse_fill(rgb, mask, rounds=420):
    """가린 점을 주변 색으로 번지게 메웁니다(낮은 결만) — OpenCV의 inpaint 대신"""
    a = rgb.astype(np.float32).copy()
    known = ~mask
    # 처음 값 — 줄마다 아는 점의 평균
    for y in range(a.shape[0]):
        row = known[y]
        a[y, ~row] = a[y, row].mean(axis=0) if row.any() else a[known].mean(axis=0)
    for _ in range(rounds):
        p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge")
        avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
        a[mask] = avg[mask]
    return a


def grain_from(rgb, mask, shape, rng):
    """글자 없는 띠의 잔결(높은 결)을 위아래로 뒤집어 가며 이어 붙여 책등 크기로"""
    h, w = rgb.shape[:2]
    y0, y1 = int(h * CLEAN_BAND[0]), int(h * CLEAN_BAND[1])
    band = rgb[y0:y1].astype(np.float32)
    low = np.asarray(Image.fromarray(band.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6 * SCALE)), dtype=np.float32)
    hi = band - low
    rows = []
    flip = False
    total = 0
    while total < shape[0]:
        piece = hi[::-1] if flip else hi
        if rng.random() < 0.5:
            piece = piece[:, ::-1]
        rows.append(piece)
        total += piece.shape[0]
        flip = not flip
    return np.concatenate(rows, axis=0)[: shape[0], : shape[1]]


def clean_spine(spine, rng):
    rgb = np.asarray(spine.convert("RGB"))
    mask = text_mask(rgb)
    low = diffuse_fill(rgb, mask)
    grain = grain_from(low.clip(0, 255).astype(np.uint8), mask, rgb.shape, rng)
    out = rgb.astype(np.float32)
    # 가린 자리 = 번진 색 + 잔결. 경계는 부드럽게
    soft = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6 * SCALE)), dtype=np.float32)[..., None] / 255
    soft = np.maximum(soft, mask[..., None].astype(np.float32))
    filled = low + grain * 0.95
    out = out * (1 - soft) + filled * soft
    return Image.fromarray(out.clip(0, 255).astype(np.uint8)), mask


def make_cover(spine_clean, rng):
    """사진에 없는 앞표지 — 책등의 조각을 흩어 붙여 같은 결의 넓은 면을 만듭니다"""
    src = np.asarray(spine_clean.convert("RGB"), dtype=np.float32)
    sh, sw = src.shape[:2]
    h = sh
    w = round(h * COVER_RATIO)
    base = np.asarray(spine_clean.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(14 * SCALE)), dtype=np.float32)
    acc = base.copy()
    ph, pw = min(sh // 3, 70 * SCALE), max(12, int(sw * 0.8))
    yy, xx = np.mgrid[0:ph, 0:pw]
    feather = np.minimum.reduce([yy, ph - 1 - yy, xx * (ph / pw), (pw - 1 - xx) * (ph / pw)]).astype(np.float32)
    feather = (feather / max(1.0, feather.max() * 0.55)).clip(0, 1)[..., None]
    low_src = np.asarray(spine_clean.filter(ImageFilter.GaussianBlur(10 * SCALE)).convert("RGB"), dtype=np.float32)
    hi_src = src - low_src
    margin = int(sh * 0.08)
    for _ in range(int(w * h / (pw * ph) * 9)):
        sy = int(rng.integers(margin, sh - ph - margin))
        sx = int(rng.integers(0, max(1, sw - pw)))
        dy = int(rng.integers(-ph // 2, h - ph // 2))
        dx = int(rng.integers(-pw // 2, w - pw // 2))
        patch = hi_src[sy:sy + ph, sx:sx + pw]
        fe = feather
        if rng.random() < 0.5:
            patch = patch[:, ::-1]
        y0, x0 = max(0, dy), max(0, dx)
        y1, x1 = min(h, dy + ph), min(w, dx + pw)
        if y1 <= y0 or x1 <= x0:
            continue
        py, px = y0 - dy, x0 - dx
        region = acc[y0:y1, x0:x1]
        pp = patch[py:py + (y1 - y0), px:px + (x1 - x0)]
        ff = fe[py:py + (y1 - y0), px:px + (x1 - x0)]
        # 잔결을 섞어 얹음(여러 번 겹쳐도 밝기가 쌓이지 않게 가운데값 쪽으로)
        acc[y0:y1, x0:x1] = region * (1 - ff * 0.5) + (base[y0:y1, x0:x1] + pp * 1.15) * (ff * 0.5)
    return Image.fromarray(acc.clip(0, 255).astype(np.uint8))


def main():
    if len(sys.argv) < 2:
        print(__doc__ or "usage: prepare-shelf-photo.py <photo> [out dir]")
        sys.exit(1)
    src = Image.open(sys.argv[1]).convert("RGB")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "public/landing/shelf-photo")
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(7)

    # 2 · 3. 책등과 표지
    for i, quad in enumerate(QUADS, start=1):
        spine = rectify(src, quad)
        clean, mask = clean_spine(spine, rng)
        clean.save(out / f"spine-{i}.webp", quality=90, method=6)
        make_cover(clean, rng).save(out / f"cover-{i}.webp", quality=86, method=6)
        print(f"spine-{i}: {clean.size}, masked {mask.mean() * 100:.1f}%")

    # 1. 바탕 — 책 여섯 권의 자리를 어두운 빈칸으로
    base = src.crop(CROP).convert("RGB")
    hole = Image.new("L", base.size, 0)
    d = ImageDraw.Draw(hole)
    for quad in QUADS:
        pts = [(x - CROP[0], y - CROP[1]) for (x, y) in quad]
        cx = sum(p[0] for p in pts) / 4
        # 이웃 책 사이로 원래 책의 가장자리가 비치지 않게 1px 넓게
        d.polygon([(x + (1.5 if x > cx else -1.5), y - (2 if j < 2 else -2)) for j, (x, y) in enumerate(pts)], fill=255)
    hole = hole.filter(ImageFilter.GaussianBlur(0.8))
    w, h = base.size
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    dark = np.zeros((h, w, 3), dtype=np.float32)
    dark[..., 0] = 26 - yy * 8
    dark[..., 1] = 15 - yy * 5
    dark[..., 2] = 9 - yy * 3
    dark += rng.normal(0, 2.2, size=dark.shape).astype(np.float32)
    dark_img = Image.fromarray(dark.clip(0, 255).astype(np.uint8))
    base = Image.composite(dark_img, base, hole)
    base.save(out / "base.webp", quality=90, method=6)
    print("base:", base.size)


if __name__ == "__main__":
    main()
