// 독서로 검색(학교 도서관 소장 검색)의 로그인 확인 — 책 나눔 API와 같은 길(Firebase ID 토큰 검증 → users/{uid} 프로필).
// 로그인한 사용자 모두(학생 · 교사 · 관리자 — 선생님 요청 · 2026년 11월, 한때 교사 · 관리자만)가 통과하고,
// 익명 · 토큰 없음 · 프로필 없음 · 사용 중지는 독서로(와 카카오)에 묻기 전에 거절합니다.
import { readingPrincipal } from "./readingService.js";
import { assertLibraryUser, createLibraryCoverHandler, createLibrarySearchHandler } from "./schoolLibrary.js";

export async function authorizeLibraryUser(request) {
  const principal = await readingPrincipal(request);
  const snap = await principal.db.doc(`users/${principal.uid}`).get();
  assertLibraryUser({ uid: principal.uid, profile: snap.exists ? snap.data() : null });
  return principal.uid;
}

// route(app/api/library/search)가 그대로 쓰는 처리기 — 서버 시험(tests/server/library.test.mjs)도 같은 것을 부릅니다.
// 사람마다 1분에 20번 · 서버 전체 1분에 120번 · 같은 검색은 5분 기억(lib/server/schoolLibrary.js).
export const handleLibrarySearch = createLibrarySearchHandler({ authorize: authorizeLibraryUser });

// 표지 보완(app/api/library/cover) — 같은 사용자 확인 뒤 카카오에 ISBN으로만 묻습니다(lib/server/schoolLibrary.js).
// 검색 창을 연 사람(모든 사용자)의 화면이 독서로에 표지가 없는 책만 묻습니다 — 사람마다 1분 60번 · 서버 전체 1분 300번.
export const handleLibraryCover = createLibraryCoverHandler({ authorize: authorizeLibraryUser });
