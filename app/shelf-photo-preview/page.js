// =============================================================
// 대문 책장 시안(사진판) — 미리 보기(/shelf-photo-preview)
// -------------------------------------------------------------
// 선생님 요청(2026년 12월 "진짜 사진에 책이을 내용으로 일부 수정") — 진짜 책장 사진의 책 여섯 권을 책이을의
// 책으로 바꾼 시안입니다. 그린 책장 시안은 /shelf-preview, 지금의 대문(/)은 그대로입니다.
// 사진(public/landing/shelf-photo/)은 출처 · 사용 허락을 확인한 뒤에 저장소에 올립니다 — 그 전에는 이 화면의
// 그림이 비어 보입니다(굽는 법 scripts/prepare-shelf-photo.py).
// =============================================================
import LandingPhotoShelf from "@/components/landing/LandingPhotoShelf";
import { IconLogo } from "@/components/StatusIcons";

export const metadata = {
  title: "책이을 — 대문 책장 시안(사진)",
  robots: { index: false, follow: false },
};

export default function ShelfPhotoPreviewPage() {
  return (
    <main className="landing">
      <header className="landing-top">
        <span className="landing-logo">
          <IconLogo size={24} /> 책이을
        </span>
        <span className="ls-preview-tag">대문 시안(사진) · 미리 보기</span>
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
        <LandingPhotoShelf />
      </section>
    </main>
  );
}
