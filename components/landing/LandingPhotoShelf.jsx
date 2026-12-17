"use client";

// =============================================================
// 대문의 책장 — 사진판 (시안 · 선생님 요청 2026년 12월 "진짜 사진에 책이을 내용으로 일부 수정")
// -------------------------------------------------------------
// 진짜 책장 사진(바탕) 위에, 사진에서 떼어 낸 책등 여섯을 제자리에 다시 세웁니다. 원래 글자는 지우고
// (scripts/prepare-shelf-photo.py) 책이을의 이름을 글자로 얹습니다. 가만히 있을 때는 사진 그대로 보이고,
//   · 마우스가 스치면 그 책이 앞으로 빠져나오며 비스듬히 돌고(PHOTO_TURN),
//   · 머물면(SHELF_DWELL_MS) 끝까지 돌아 앞표지가 정면을 보고,
//   · 누르면 날아와 가운데에서 펼쳐집니다(LandingBookDialog — 그린 책장과 같은 창).
// 사진 속 책은 이웃을 밀지 않습니다 — 고른 책만 움직여 이웃 위에 겹치고, 빠져나온 자리는 어두운 빈칸입니다.
//   · 셈은 lib/landingPhotoShelf.js(자리 · 기울기 · 어느 책 위인가 · 정면의 자리)와 lib/landingShelf.js(스프링)
//   · 모양은 ./landing-shelf.css(.lps-* — 책의 3D 뼈대 .ls-eye · .ls-book · .ls-cover · .ls-key는 그린 책장과 함께 씀)
//   · 좌표는 사진의 px이고, 화면 폭에 맞춰 통째로 줄입니다(좁은 화면은 책 여섯 권 둘레만 — photoView).
//   · 마우스: 올리면 빠져나옴 → 누르면 펼침 / 손가락: 한 번 누르면 정면 → 한 번 더 누르면 펼침 / 키보드: Tab · ← → · Enter
// =============================================================
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  SHELF_DWELL_MS, SHELF_FRONT, SHELF_LIFT_FRONT, SHELF_PERSPECTIVE, SHELF_PULL, SHELF_PULL_FRONT,
  springSettled, springStep,
} from "@/lib/landingShelf";
import { PHOTO_BOOKS, PHOTO_CROP, PHOTO_DIR, PHOTO_TURN, photoFront, photoHit, photoView } from "@/lib/landingPhotoShelf";
import LandingBookDialog, { BookCover } from "./LandingBookDialog";
import "./landing-shelf.css";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function unionRect(a, b) {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.right, b.right);
  const bottom = Math.max(a.bottom, b.bottom);
  return { left, top, width: right - left, height: bottom - top };
}

export default function LandingPhotoShelf({ books = PHOTO_BOOKS, onStart = null }) {
  const frameRef = useRef(null);
  const slotRefs = useRef([]);
  const bookRefs = useRef([]);
  const spineRefs = useRef([]);
  const coverRefs = useRef([]);
  const keyRefs = useRef([]);

  const sim = useRef(null);
  if (!sim.current) sim.current = books.map((b) => ({ x: b.x, vx: 0, t: 0, vt: 0 }));
  const activeRef = useRef(-1);
  const frontRef = useRef(false);
  const dwellRef = useRef(0);
  const openedRef = useRef(null);
  const viewRef = useRef({ left: 0, width: PHOTO_CROP.width, scale: 1 });
  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const reduceRef = useRef(false);
  const pointerRef = useRef("mouse");
  const touchedRef = useRef(false);
  const refocusRef = useRef(-1);
  const quietFocusRef = useRef(false);

  const [active, setActiveState] = useState(-1);
  const [view, setView] = useState(viewRef.current);
  const [opened, setOpened] = useState(null);

  // k(0~1) = 비스듬히 빠져나온 만큼 · f(0~1) = 거기서 정면까지 돈 만큼. 기울어 서 있던 책은 정면이 되며 바로 섭니다.
  const paint = useCallback(() => {
    sim.current.forEach((s, i) => {
      const slot = slotRefs.current[i];
      const el = bookRefs.current[i];
      if (!slot || !el) return;
      const b = books[i];
      const t = Math.max(0, Math.min(SHELF_FRONT, s.t));
      const k = Math.min(1, t / PHOTO_TURN);
      const f = Math.max(0, (t - PHOTO_TURN) / (SHELF_FRONT - PHOTO_TURN));
      slot.style.transform = `translate3d(${(s.x - b.x).toFixed(2)}px, 0, 0) rotate(${(b.lean * (1 - f)).toFixed(3)}deg)`;
      el.style.transform = `translate3d(0, ${(-f * SHELF_LIFT_FRONT * 0.5).toFixed(2)}px, ${(k * SHELF_PULL + f * SHELF_PULL_FRONT).toFixed(2)}px) rotateY(${(-t).toFixed(2)}deg)`;
      el.style.setProperty("--k", k.toFixed(4));
      el.style.setProperty("--f", f.toFixed(4));
    });
  }, [books]);

  const targets = useCallback(() => {
    const on = activeRef.current;
    const v = viewRef.current;
    const front = on >= 0 && frontRef.current ? photoFront(books[on], { min: v.left, width: v.width }) : null;
    return books.map((b, i) => ({
      x: i === on && front ? front.x : b.x,
      t: i === on ? (front ? SHELF_FRONT : PHOTO_TURN) : 0,
    }));
  }, [books]);

  const tick = useCallback((now) => {
    const dt = lastRef.current ? (now - lastRef.current) / 1000 : 1 / 60;
    lastRef.current = now;
    const goal = targets();
    let moving = false;
    sim.current.forEach((s, i) => {
      const { x: tx, t: tt } = goal[i];
      [s.x, s.vx] = springStep(s.x, s.vx, tx, dt, 210, 26);
      [s.t, s.vt] = springStep(s.t, s.vt, tt, dt, 170, tt === SHELF_FRONT ? 25 : 22);
      if (springSettled(s.x, s.vx, tx, 0.05) && springSettled(s.t, s.vt, tt, 0.05)) {
        s.x = tx; s.vx = 0; s.t = tt; s.vt = 0;
      } else {
        moving = true;
      }
    });
    paint();
    if (moving) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = 0;
      lastRef.current = 0;
    }
  }, [paint, targets]);

  const kick = useCallback(() => {
    if (reduceRef.current) {
      const goal = targets();
      sim.current.forEach((s, i) => { s.x = goal[i].x; s.vx = 0; s.t = goal[i].t; s.vt = 0; });
      paint();
      return;
    }
    if (!rafRef.current) {
      lastRef.current = 0;
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [paint, targets, tick]);

  const faceFront = useCallback((now = false) => {
    window.clearTimeout(dwellRef.current);
    const turn = () => {
      if (activeRef.current < 0 || frontRef.current) return;
      frontRef.current = true;
      kick();
    };
    if (now) turn();
    else dwellRef.current = window.setTimeout(turn, SHELF_DWELL_MS);
  }, [kick]);

  const setActive = useCallback((index, front = false) => {
    if (activeRef.current === index) {
      if (front && index >= 0) faceFront(true);
      return;
    }
    window.clearTimeout(dwellRef.current);
    activeRef.current = index;
    frontRef.current = false;
    setActiveState(index);
    kick();
    if (index >= 0) faceFront(front);
  }, [faceFront, kick]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { reduceRef.current = mq.matches; };
    sync();
    mq.addEventListener?.("change", sync);
    return () => {
      mq.removeEventListener?.("change", sync);
      window.clearTimeout(dwellRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, []);

  // 화면 폭에 맞춰 사진을 줄이기(좁으면 책 둘레만)
  useIsoLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const fit = () => {
      const next = photoView(el.clientWidth);
      const prev = viewRef.current;
      if (prev.left === next.left && prev.width === next.width && Math.abs(prev.scale - next.scale) < 1e-4) return;
      viewRef.current = next;
      setView(next);
      kick();
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [kick]);

  // 처음 한 번 — 아무것도 안 건드렸으면 책 한 권이 나왔다 들어가며 '움직인다'를 알립니다
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const hint = Math.min(3, books.length - 1);
    const t1 = setTimeout(() => { if (!touchedRef.current) setActive(hint); }, 1200);
    const t2 = setTimeout(() => { if (!touchedRef.current && activeRef.current === hint) setActive(-1); }, 3200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [books, setActive]);

  // 화면 좌표 → 사진의 좌표 → 어느 책 위인가
  const hitAt = useCallback((clientX, clientY) => {
    const el = frameRef.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const v = viewRef.current;
    return photoHit(books, (clientX - r.left) / v.scale + v.left, (clientY - r.top) / v.scale);
  }, [books]);

  const rectOf = useCallback((index) => {
    const spine = spineRefs.current[index]?.getBoundingClientRect();
    const cover = coverRefs.current[index]?.getBoundingClientRect();
    if (!spine) return null;
    const box = cover && cover.width > 1 ? unionRect(spine, cover) : { left: spine.left, top: spine.top, width: spine.width, height: spine.height };
    return { ...box, turn: Math.max(0, Math.min(SHELF_FRONT, sim.current[index]?.t ?? 0)) };
  }, []);

  const openBook = useCallback((index) => {
    if (index < 0 || openedRef.current) return;
    touchedRef.current = true;
    setActive(index);
    const next = { index, from: rectOf(index) };
    openedRef.current = next;
    setOpened(next);
  }, [rectOf, setActive]);

  const closed = useCallback((byKeyboard) => {
    refocusRef.current = openedRef.current?.index ?? -1;
    openedRef.current = null;
    setOpened(null);
    quietFocusRef.current = !byKeyboard;
    if (!byKeyboard) setActive(-1);
  }, [setActive]);

  useEffect(() => {
    if (opened || refocusRef.current < 0) return;
    keyRefs.current[refocusRef.current]?.focus({ preventScroll: true });
    refocusRef.current = -1;
    quietFocusRef.current = false;
  }, [opened]);

  const onPointerMove = (e) => {
    pointerRef.current = e.pointerType || "mouse";
    if (e.pointerType === "touch" || openedRef.current) return;
    touchedRef.current = true;
    setActive(hitAt(e.clientX, e.clientY));
  };
  const onPointerLeave = (e) => {
    if (e.pointerType === "touch" || openedRef.current) return;
    setActive(-1);
  };
  const onPointerDown = (e) => { pointerRef.current = e.pointerType || "mouse"; };
  const onClick = (e) => {
    if (openedRef.current) return;
    touchedRef.current = true;
    // 정면으로 나온 표지는 제 책등보다 넓어 이웃 책등까지 덮습니다 — 표지 위를 눌렀으면 그 책
    //   (마우스는 움직이는 동안 밑의 책등을 따라 책이 바뀌지만, 손가락은 보이는 표지를 누릅니다)
    let hit = -1;
    if (activeRef.current >= 0 && frontRef.current && pointerRef.current === "touch") {
      const c = coverRefs.current[activeRef.current]?.getBoundingClientRect();
      if (c && e.clientX >= c.left && e.clientX <= c.right && e.clientY >= c.top && e.clientY <= c.bottom) hit = activeRef.current;
    }
    if (hit < 0) hit = hitAt(e.clientX, e.clientY);
    if (hit < 0) { setActive(-1); return; }
    if (pointerRef.current === "touch" && hit !== activeRef.current) { setActive(hit, true); return; }
    openBook(hit);
  };

  const onKeyDown = (e, i) => {
    const last = books.length - 1;
    let to = -1;
    if (e.key === "ArrowRight") to = Math.min(last, i + 1);
    else if (e.key === "ArrowLeft") to = Math.max(0, i - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = last;
    if (to < 0) return;
    e.preventDefault();
    keyRefs.current[to]?.focus();
  };
  const onFocus = (e, i) => {
    if (quietFocusRef.current) return;
    let visible = true;
    try { visible = e.target.matches(":focus-visible"); } catch { visible = true; }
    if (!visible) return;
    touchedRef.current = true;
    setActive(i);
  };
  const onBlur = (_e, i) => {
    if (openedRef.current) return;
    if (activeRef.current === i) setActive(-1);
  };

  const shown = active >= 0 ? books[active] : null;
  // 펼친 책의 꾸밈색은 그린 책장의 책 색(accent), 책등 · 표지는 사진의 가죽빛
  const dialogBook = opened ? { ...books[opened.index], spineColor: books[opened.index].color, color: books[opened.index].accent, ink: "#fff8ee", coverInk: books[opened.index].ink } : null;

  return (
    <div
      className="lps"
      style={{
        "--lps-scale": view.scale, "--lps-left": `${view.left}px`, "--lps-w": `${view.width}px`, "--lps-h": `${PHOTO_CROP.height}px`,
        "--ls-persp": `${SHELF_PERSPECTIVE}px`,
      }}
    >
      <div className="lps-frame" ref={frameRef}>
        <div
          className="lps-canvas"
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onPointerDown={onPointerDown}
          onClick={onClick}
        >
          <img className="lps-base" src={`${PHOTO_DIR}/base.webp`} alt="책이 가득 꽂힌 나무 책장" width={PHOTO_CROP.width} height={PHOTO_CROP.height} decoding="async" />
          <div className="lps-shade" aria-hidden="true" />

          <div className="lps-books" role="group" aria-label="책이을의 책장 — 책을 고르면 기능을 소개합니다">
            {books.map((b, i) => (
              <div
                key={b.key}
                className={`lps-slot${active === i ? " is-active" : ""}${opened?.index === i ? " is-out" : ""}`}
                ref={(el) => { slotRefs.current[i] = el; }}
                style={{ left: b.x, top: b.bottom - b.height, width: b.thick, height: b.height, transform: `rotate(${b.lean.toFixed(3)}deg)` }}
              >
                <div className="ls-eye lps-eye" style={{ width: b.thick, height: b.height }}>
                  <div className="ls-book" ref={(el) => { bookRefs.current[i] = el; }} style={{ "--c": b.color, "--ink": b.ink }}>
                    <span className="lps-spine" ref={(el) => { spineRefs.current[i] = el; }} aria-hidden="true">
                      <img src={b.spine} alt="" decoding="async" />
                      <span className="lps-title" style={{ fontSize: `${Math.min(30, Math.max(19, b.thick * 0.48)).toFixed(1)}px` }}>{b.name}</span>
                      <span className="lps-foot" style={{ fontSize: `${Math.min(11, Math.max(8, b.thick * 0.19)).toFixed(1)}px` }}>
                        <b>{b.numeral}.</b>
                        <span>책이을</span>
                      </span>
                    </span>
                    <span
                      className="ls-cover lps-cover"
                      ref={(el) => { coverRefs.current[i] = el; }}
                      style={{ width: b.depth, fontSize: `${(b.height / 20).toFixed(2)}px` }}
                      aria-hidden="true"
                    >
                      <BookCover book={b} />
                    </span>
                    <button
                      type="button"
                      className="ls-key"
                      ref={(el) => { keyRefs.current[i] = el; }}
                      aria-label={`${b.name} — ${b.sub}. 책 펼치기`}
                      aria-haspopup="dialog"
                      onClick={(e) => { e.stopPropagation(); openBook(i); }}
                      onFocus={(e) => onFocus(e, i)}
                      onBlur={(e) => onBlur(e, i)}
                      onKeyDown={(e) => onKeyDown(e, i)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lps-board" aria-hidden="true" />

      <p className={`ls-caption${shown ? " is-on" : ""}`} aria-live="polite">
        {shown ? (
          <>
            <strong style={{ "--c": shown.accent }}>{shown.name}</strong>
            <span>{shown.line}</span>
          </>
        ) : (
          <>
            <span className="ls-hint ls-hint--mouse">왼쪽의 두꺼운 책 위에 마우스를 올려 보세요. 머물면 표지가 보이고, 누르면 책이 펼쳐집니다.</span>
            <span className="ls-hint ls-hint--touch">두꺼운 책을 누르면 표지가 보이고, 한 번 더 누르면 펼쳐집니다.</span>
          </>
        )}
      </p>

      {opened && (
        <LandingBookDialog
          book={dialogBook}
          page={opened.index + 1}
          pages={books.length}
          from={opened.from}
          getFrom={() => rectOf(opened.index)}
          onClosed={closed}
          onStart={onStart}
        />
      )}
    </div>
  );
}
