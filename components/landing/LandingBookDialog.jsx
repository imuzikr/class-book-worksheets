"use client";

// =============================================================
// 대문의 책장 — 꺼낸 책이 가운데에서 펼쳐지는 창 (시안 · 선생님 요청 2026년 12월)
// -------------------------------------------------------------
// 책장 속 책의 자리에서 닫힌 책이 날아와(책등이 보이던 각에서 표지가 정면이 되도록 돌며) 가운데에 서고,
// 표지가 왼쪽으로 넘어가며 펼쳐집니다. 표지의 안쪽이 곧 왼쪽 쪽(글), 그 밑에 깔려 있던 것이 오른쪽 쪽(그림).
//   · 덮을 때는 거꾸로 — 표지를 덮고, 책장 속 제자리로 날아 돌아갑니다. 닫기: '책 덮기' · 바깥 누르기 · Esc
//   · 좁은 화면(펼친 두 쪽이 안 들어감)은 표지가 넘어가며 사라지고 한 쪽에 글과 그림을 함께 둡니다.
//   · 움직임 줄이기 기기에서는 날아오기 · 넘기기 없이 곧바로 펼친 모습입니다.
//   · 모양은 ./landing-shelf.css(.lso-*), 날아오는 출발 자세의 셈은 lib/landingShelf.js의 flyStart
// =============================================================
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SHELF_FRONT, flyStart } from "@/lib/landingShelf";

// 표지 — 책장 속 책의 오른쪽 면과 펼치기 전의 닫힌 책이 같은 것을 씁니다(크기는 부모의 font-size를 따름)
export function BookCover({ book }) {
  return (
    // 사진판의 책은 표지의 바탕이 사진에서 만든 결(cover)이고, 책등 · 표지의 색을 꾸밈색(color)과 따로 가집니다
    <span
      className={`lsc${book.cover ? " lsc--photo" : ""}`}
      style={{
        "--c": book.spineColor || book.color,
        "--ink": book.coverInk || book.ink,
        "--cover": book.cover ? `url("${book.cover}")` : undefined,
      }}
    >
      <span className="lsc-frame" />
      <span className="lsc-title">{book.name}</span>
      <span className="lsc-rule" />
      <span className="lsc-sub">{book.sub}</span>
      <span className={`lsc-art${book.art.kind === "pets" ? " lsc-art--pets" : ""}`}>
        <img src={book.art.thumb} alt="" decoding="async" />
      </span>
      <span className="lsc-mark">책이을</span>
    </span>
  );
}

function BookArt({ art }) {
  if (art.kind === "pets") {
    return (
      <div className="lso-pets" role="img" aria-label={art.alt}>
        {art.list.map((src, i) => (
          <span key={src} className="lso-pet" style={{ "--i": i }}>
            <img src={src} alt="" decoding="async" />
          </span>
        ))}
      </div>
    );
  }
  return (
    <img
      className={`lso-scene${art.fit === "contain" ? " lso-scene--contain" : ""}`}
      src={art.src}
      srcSet={art.srcSet}
      sizes="(max-width: 820px) 80vw, 380px"
      alt={art.alt}
      decoding="async"
    />
  );
}

const FLY_MS = 620;
const FLIP_MS = 620; // 표지를 덮는 시간 — CSS .lso-cover의 transition과 같아야 합니다
// 책장에서 책등이 turn도만큼 돌아 있었으니 표지는 그 나머지만큼 비스듬히 — 정면을 보고 있었으면 0(그대로 커지며 옴)
const startTurn = (rect) => Math.max(0, Math.min(SHELF_FRONT, SHELF_FRONT - (rect?.turn ?? 0)));

export default function LandingBookDialog({ book, page, pages, from, getFrom, onClosed, onStart }) {
  const bookRef = useRef(null);
  const animRef = useRef(null);
  const phaseRef = useRef("fly");
  const keyboardRef = useRef(false);
  const timerRef = useRef(0);
  const [phase, setPhaseState] = useState("fly"); // fly(날아옴) → open(펼침) → closing(덮고 돌아감)
  const [narrow, setNarrow] = useState(false);
  const fromRef = useRef(from); // 열 때의 자리(처음 한 번만 씀)

  const setPhase = useCallback((next) => { phaseRef.current = next; setPhaseState(next); }, []);

  // 펼친 두 쪽이 들어가는 화면인가
  useLayoutEffect(() => {
    const mq = window.matchMedia("(max-width: 820px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  const flyKeyframes = useCallback((rect) => {
    const el = bookRef.current;
    if (!el) return null;
    const s = flyStart(rect, el.getBoundingClientRect());
    return [
      { transform: `translate(${s.dx.toFixed(1)}px, ${s.dy.toFixed(1)}px) scale(${s.scale.toFixed(4)}) rotateY(${startTurn(rect).toFixed(1)}deg)` },
      { transform: "translate(0px, 0px) scale(1) rotateY(0deg)" },
    ];
  }, []);

  // 날아오기 — 이 창은 누른 뒤에만 뜨므로(서버에서 그리지 않음) 첫 그림 전에 출발 자세를 잡습니다
  useLayoutEffect(() => {
    const el = bookRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.focus({ preventScroll: true });
    const frames = !reduce && el?.animate ? flyKeyframes(fromRef.current) : null;
    if (!frames) { setPhase("open"); return undefined; }
    const anim = el.animate(frames, { duration: FLY_MS, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)" });
    animRef.current = anim;
    anim.finished.then(() => { if (phaseRef.current === "fly") setPhase("open"); }, () => {});
    return () => anim.cancel();
  }, [flyKeyframes, setPhase]);

  const close = useCallback((byKeyboard = false) => {
    if (phaseRef.current === "closing") return;
    const wasOpen = phaseRef.current === "open";
    keyboardRef.current = byKeyboard;
    animRef.current?.cancel();
    setPhase("closing");
    const el = bookRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !el?.animate) { onClosed(byKeyboard); return; }
    // 표지를 덮은 뒤 책장으로 — 펼치기 전에 덮었으면 곧바로
    timerRef.current = window.setTimeout(() => {
      const frames = flyKeyframes(getFrom());
      if (!frames) { onClosed(byKeyboard); return; }
      const anim = el.animate([frames[1], frames[0]], { duration: FLY_MS - 80, easing: "cubic-bezier(0.5, 0, 0.75, 0.3)", fill: "forwards" });
      animRef.current = anim;
      anim.finished.then(() => onClosed(keyboardRef.current), () => {});
    }, wasOpen ? FLIP_MS : 0);
  }, [flyKeyframes, getFrom, onClosed, setPhase]);

  useEffect(() => () => { window.clearTimeout(timerRef.current); animRef.current?.cancel(); }, []);

  // Esc · 초점 가두기 · 뒤 화면 구르지 않게
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault(); // 공통 모달 처리(lib/modal.js)가 비켜 가게
        close(true);
        return;
      }
      if (e.key !== "Tab") return;
      const root = bookRef.current?.closest(".lso-backdrop");
      const items = root ? [...root.querySelectorAll("button, a[href]")].filter((n) => !n.disabled && n.offsetParent !== null) : [];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [close]);

  const text = (
    <>
      <p className="lso-eyebrow">{book.sub}</p>
      <h2 className="lso-title" id="lso-title">{book.name}</h2>
      <p className="lso-desc">{book.desc}</p>
    </>
  );
  const points = (
    <ul className="lso-points">
      {book.points.map((p) => <li key={p}>{p}</li>)}
    </ul>
  );

  return createPortal(
    <div
      className={`lso-backdrop is-${phase}`}
      style={{ "--c": book.color, "--ink": book.ink, "--spine": book.spineColor || undefined }}
      onMouseDown={(e) => { if (e.target === e.currentTarget || e.target.classList.contains("lso-stage")) close(false); }}
    >
      <div className="lso-stage">
        <div
          ref={bookRef}
          className={`lso-book${phase === "open" ? " is-open" : ""}${narrow ? " is-narrow" : ""}`}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-labelledby="lso-title"
        >
          {/* 오른쪽 쪽 — 닫힌 동안에는 표지 밑에 깔려 있습니다 */}
          <div className="lso-page lso-right">
            {narrow && text}
            <figure className="lso-fig">
              <BookArt art={book.art} />
              <figcaption>{book.caption}</figcaption>
            </figure>
            {points}
            {narrow && onStart && (
              <button type="button" className="lso-start" onClick={onStart}>회원가입하고 시작하기</button>
            )}
            <span className="lso-folio lso-folio--right" aria-hidden="true">{page} / {pages}</span>
          </div>

          {/* 책등 — 날아오는 동안에만 보입니다 */}
          <div
            className="lso-spine"
            style={book.spine ? { backgroundImage: `url("${book.spine}")`, backgroundSize: "100% 100%", color: book.coverInk || undefined } : undefined}
            aria-hidden="true"
          >
            <span>{book.name}</span>
          </div>

          {/* 표지 — 앞면은 표지 그림, 뒷면(안쪽)이 왼쪽 쪽 */}
          <div className="lso-cover">
            <div className="lso-face lso-front" aria-hidden="true">
              <BookCover book={book} />
            </div>
            <div className="lso-face lso-back" aria-hidden={narrow ? "true" : undefined}>
              {!narrow && (
                <>
                  {text}
                  {onStart && (
                    <button type="button" className="lso-start" onClick={onStart}>회원가입하고 시작하기</button>
                  )}
                  <span className="lso-folio" aria-hidden="true">책이을</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button type="button" className="lso-close" onClick={(e) => close(e.detail === 0)}>
          책 덮기 <span aria-hidden="true">✕</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
