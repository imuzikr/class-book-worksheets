// =============================================================
// 대문 책장 시안 — 미리 보기(/shelf-preview)
// -------------------------------------------------------------
// 선생님 요청(2026년 12월)으로 대문을 '책장에 꽂힌 책 — 스치면 빠져나오고, 누르면 펼쳐짐'으로 바꾸기 전에
// 움직임을 먼저 확인받는 화면입니다. 지금의 대문(/)은 그대로이고, 로그인 · 회원가입은 여기에 달지 않았습니다.
// 확정되면 이 화면은 지우고 app/page.js가 같은 조각(components/landing/LandingBookshelf.jsx)을 씁니다.
// =============================================================
import LandingBookshelf from "@/components/landing/LandingBookshelf";
import { IconLogo } from "@/components/StatusIcons";

export const metadata = {
  title: "책이을 — 대문 책장 시안",
  robots: { index: false, follow: false },
};

export default function ShelfPreviewPage() {
  return (
    <main className="landing">
      <header className="landing-top">
        <span className="landing-logo">
          <IconLogo size={24} /> 책이을
        </span>
        <span className="ls-preview-tag">대문 시안 · 미리 보기</span>
      </header>

      <section className="ls-hero" aria-labelledby="ls-title">
        <div className="ls-copy">
          <p className="lp-eyebrow">우리 학교 독서 공간</p>
          <h1 id="ls-title" className="lp-title">
            책이을, <span className="lp-title-line">함께 읽고 <span className="lp-mark">생각을 나누다</span></span>
          </h1>
          <p className="lp-lead">
            책장에서 책을 한 권 꺼내 보세요. 책이을에서 할 수 있는 일이 한 권에 하나씩 담겨 있어요.
          </p>
        </div>
        <LandingBookshelf />
      </section>
    </main>
  );
}
