"use client";

// =============================================================
// 대문의 책장 (시안 · 선생님 요청 2026년 12월)
// -------------------------------------------------------------
// 책등이 보이게 꽂힌 책들 위로 마우스를 움직이면 그 책이 하나씩 빠져나오며 표지를 보이고(이웃은 옆으로 비킴),
// 누르면 책이 꺼내져 가운데에서 펼쳐집니다(LandingBookDialog). 책 한 권 = 책이을의 기능 하나.
//   · 셈(책 목록 · 자리 · 어느 책 위인가 · 스프링)은 lib/landingShelf.js, 모양은 ./landing-shelf.css
//   · 움직임은 React 상태가 아니라 requestAnimationFrame + 스프링으로 DOM에 곧바로 적습니다(책마다 자리 x · 도는 각).
//     움직이는 것은 transform뿐이고, 다 멈추면 루프도 멈춥니다.
//   · 마우스는 책 하나하나가 아니라 책들이 선 칸(.ls-stage)이 받아 좌표로 책을 고릅니다 — 책이 빠져나오며 자리가
//     바뀌어도 마우스 밑의 책이 떨리지 않게(shelfHit). 그래서 책의 단추는 마우스를 받지 않고(pointer-events: none)
//     키보드 · 읽어 주는 기기만 받습니다.
//   · 마우스: 올리면 빠져나옴 → 누르면 펼침 / 손가락: 한 번 누르면 빠져나옴 → 한 번 더 누르면 펼침 /
//     키보드: Tab · ← → 로 고르고 Enter로 펼침, Esc로 덮기
//   · 움직임 줄이기 기기에서는 스프링 · 날아오기 없이 곧바로 바뀝니다.
// =============================================================
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconLogo } from "@/components/StatusIcons";
import {
  SHELF_BOOKS, SHELF_TURN,
  shelfExtra, shelfHit, shelfLayout, shelfScale, springSettled, springStep,
} from "@/lib/landingShelf";
import LandingBookDialog, { BookCover } from "./LandingBookDialog";
import "./landing-shelf.css";

// 서버에서 그릴 때는 useLayoutEffect가 경고를 내므로
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function unionRect(a, b) {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.right, b.right);
  const bottom = Math.max(a.bottom, b.bottom);
  return { left, top, width: right - left, height: bottom - top };
}

export default function LandingBookshelf({ books = SHELF_BOOKS, onStart = null }) {
  const caseRef = useRef(null);
  const stageRef = useRef(null);
  const slotRefs = useRef([]);
  const bookRefs = useRef([]);
  const spineRefs = useRef([]);
  const coverRefs = useRef([]);
  const keyRefs = useRef([]);

  const rest = useMemo(() => shelfLayout(books, -1), [books]);
  const half = rest.rest / 2 + shelfExtra(books) / 2;
  const band = useMemo(() => Math.max(...books.map((b) => b.height)) + 46, [books]);

  const sim = useRef(null);
  if (!sim.current) sim.current = books.map((_, i) => ({ x: rest.xs[i], vx: 0, t: 0, vt: 0 }));
  const activeRef = useRef(-1);
  const openedRef = useRef(null);
  const scaleRef = useRef(1);
  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const reduceRef = useRef(false);
  const pointerRef = useRef("mouse");
  const touchedRef = useRef(false);
  const refocusRef = useRef(-1);
  const quietFocusRef = useRef(false);

  const [active, setActiveState] = useState(-1);
  const [scale, setScale] = useState(1);
  const [opened, setOpened] = useState(null);

  // 책마다의 자리 · 도는 각을 DOM에 적기
  const paint = useCallback(() => {
    sim.current.forEach((s, i) => {
      const slot = slotRefs.current[i];
      const el = bookRefs.current[i];
      if (!slot || !el) return;
      const t = Math.max(0, s.t);
      slot.style.transform = `translate3d(${s.x.toFixed(2)}px, 0, 0)`;
      el.style.setProperty("--turn", `${(-t).toFixed(2)}deg`);
      el.style.setProperty("--k", (t / SHELF_TURN).toFixed(4));
    });
  }, []);

  const tick = useCallback((now) => {
    const dt = lastRef.current ? (now - lastRef.current) / 1000 : 1 / 60;
    lastRef.current = now;
    const layout = shelfLayout(books, activeRef.current);
    let moving = false;
    sim.current.forEach((s, i) => {
      const tx = layout.xs[i];
      const tt = i === activeRef.current ? SHELF_TURN : 0;
      [s.x, s.vx] = springStep(s.x, s.vx, tx, dt, 230, 26);
      [s.t, s.vt] = springStep(s.t, s.vt, tt, dt, 190, 21);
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
  }, [books, paint]);

  const kick = useCallback(() => {
    if (reduceRef.current) {
      const layout = shelfLayout(books, activeRef.current);
      sim.current.forEach((s, i) => {
        s.x = layout.xs[i]; s.vx = 0;
        s.t = i === activeRef.current ? SHELF_TURN : 0; s.vt = 0;
      });
      paint();
      return;
    }
    if (!rafRef.current) {
      lastRef.current = 0;
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [books, paint, tick]);

  const setActive = useCallback((index) => {
    if (activeRef.current === index) return;
    activeRef.current = index;
    setActiveState(index);
    kick();
  }, [kick]);

  // 움직임 줄이기 · 정리
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { reduceRef.current = mq.matches; };
    sync();
    mq.addEventListener?.("change", sync);
    return () => {
      mq.removeEventListener?.("change", sync);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, []);

  // 책장이 화면에 다 들어오게 줄이기
  useIsoLayoutEffect(() => {
    const el = caseRef.current;
    if (!el) return undefined;
    const fit = () => {
      const next = shelfScale(el.clientWidth, books, { margin: el.clientWidth < 560 ? 22 : undefined });
      scaleRef.current = next;
      setScale(next);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [books]);

  // 처음 한 번 — 아무것도 안 건드렸으면 책 한 권이 살짝 나왔다 들어가며 '움직인다'를 알립니다
  useEffect(() => {
    if (reduceRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const hint = Math.min(3, books.length - 1);
    const t1 = setTimeout(() => { if (!touchedRef.current) setActive(hint); }, 1200);
    const t2 = setTimeout(() => { if (!touchedRef.current && activeRef.current === hint) setActive(-1); }, 3000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [books, setActive]);

  // 화면 좌표 → 어느 책 위인가
  const hitAt = useCallback((clientX) => {
    const el = stageRef.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const x = (clientX - (r.left + r.width / 2)) / (scaleRef.current || 1);
    return shelfHit(shelfLayout(books, activeRef.current), x);
  }, [books]);

  // 책장 속 그 책이 지금 화면에서 차지하는 상자(책등 + 드러난 표지) — 꺼낸 책이 날아가고 돌아올 자리
  const rectOf = useCallback((index) => {
    const spine = spineRefs.current[index]?.getBoundingClientRect();
    const cover = coverRefs.current[index]?.getBoundingClientRect();
    if (!spine) return null;
    return cover && cover.width > 1 ? unionRect(spine, cover) : { left: spine.left, top: spine.top, width: spine.width, height: spine.height };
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
    // 키보드로 덮었으면 책이 나온 채(초점이 돌아와 있음), 마우스면 책장으로 들어갑니다(돌려받은 초점이 책을 다시 빼내지 않게).
    quietFocusRef.current = !byKeyboard;
    if (!byKeyboard) setActive(-1);
  }, [setActive]);

  // 덮은 뒤 초점을 그 책으로 — 책이 다시 보인 뒤에야 초점을 받을 수 있어(꺼낸 동안은 visibility: hidden) 그린 뒤에 돌려줍니다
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
    setActive(hitAt(e.clientX));
  };
  const onPointerLeave = (e) => {
    if (e.pointerType === "touch" || openedRef.current) return;
    setActive(-1);
  };
  const onPointerDown = (e) => { pointerRef.current = e.pointerType || "mouse"; };
  const onClick = (e) => {
    if (openedRef.current) return;
    touchedRef.current = true;
    const hit = hitAt(e.clientX);
    if (hit < 0) { setActive(-1); return; }
    // 손가락은 올려놓기가 없으니 — 첫 번째는 빠져나오기, 한 번 더가 펼치기
    if (pointerRef.current === "touch" && hit !== activeRef.current) { setActive(hit); return; }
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
    // 키보드로 온 초점만 책을 빼냅니다(마우스로 창을 닫으며 돌려준 초점은 아님)
    if (quietFocusRef.current) return;
    let visible = true;
    try { visible = e.target.matches(":focus-visible"); } catch { visible = true; }
    if (!visible) return;
    touchedRef.current = true;
    setActive(i);
  };
  const onBlur = (_e, i) => {
    // 옆 책으로 옮겨 가는 초점이면 곧바로 그 책의 onFocus가 다시 고릅니다
    if (openedRef.current) return;
    if (activeRef.current === i) setActive(-1);
  };

  const shown = active >= 0 ? books[active] : null;

  return (
    <div className="ls" style={{ "--ls-band": `${band}px`, "--ls-scale": scale, "--ls-half": `${half}px` }}>
      <div className="ls-case" ref={caseRef}>
        <div className="ls-back">
          <div
            className="ls-stage"
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onPointerDown={onPointerDown}
            onClick={onClick}
          >
            {/* 책장의 소품 — 왼쪽에 펫, 오른쪽에 눕혀 쌓은 책과 알 */}
            <div className="ls-decor ls-decor--left" aria-hidden="true">
              <img src="/reading-pets/puppy-06-160.webp" alt="" width="160" height="160" decoding="async" />
            </div>
            <div className="ls-decor ls-decor--right" aria-hidden="true">
              <img src="/reading-pets/egg.webp" alt="" width="640" height="640" decoding="async" />
              <span className="ls-stack"><i /><i /><i /></span>
            </div>

            <div className="ls-books" role="group" aria-label="책이을의 책장 — 책을 고르면 기능을 소개합니다">
              {books.map((b, i) => (
                <div
                  key={b.key}
                  className={`ls-slot${active === i ? " is-active" : ""}${opened?.index === i ? " is-out" : ""}`}
                  ref={(el) => { slotRefs.current[i] = el; }}
                  style={{ transform: `translate3d(${rest.xs[i].toFixed(2)}px, 0, 0)` }}
                >
                  <div
                    className="ls-book"
                    ref={(el) => { bookRefs.current[i] = el; }}
                    style={{ width: b.thick, height: b.height, "--c": b.color, "--ink": b.ink }}
                  >
                    <span className="ls-spine" ref={(el) => { spineRefs.current[i] = el; }} aria-hidden="true">
                      <span className="ls-spine-mark"><IconLogo size={18} /></span>
                      <span className="ls-spine-title">{b.name}</span>
                      <span className="ls-spine-foot">책이을</span>
                    </span>
                    <span
                      className="ls-cover"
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
              ))}
            </div>
          </div>
        </div>
        <div className="ls-board" aria-hidden="true" />
      </div>

      {/* 책장 아래 한 줄 — 고른 책의 소개, 없으면 쓰는 법 */}
      <p className={`ls-caption${shown ? " is-on" : ""}`} aria-live="polite">
        {shown ? (
          <>
            <strong style={{ "--c": shown.color }}>{shown.name}</strong>
            <span>{shown.line}</span>
          </>
        ) : (
          <>
            <span className="ls-hint ls-hint--mouse">책 위로 마우스를 움직여 보세요. 누르면 책이 펼쳐집니다.</span>
            <span className="ls-hint ls-hint--touch">책을 누르면 살짝 나오고, 한 번 더 누르면 펼쳐집니다.</span>
          </>
        )}
      </p>

      {opened && (
        <LandingBookDialog
          book={books[opened.index]}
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
