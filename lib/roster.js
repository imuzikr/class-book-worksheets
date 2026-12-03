// =============================================================
// 반 명단 — 소속 uid × 사용자 디렉터리(실명·학번) × 과일 누적
// -------------------------------------------------------------
// 교사 화면의 자리표·과일 창·카드 격자가 받는 `roster`의 모양을 한 곳에서
// 정합니다. 같은 셈이 공부방·책방 페이지와 손든 학생 자리 확인 창에 따로
// 있었는데, 그중 자리 확인 창만 **학번순 정렬이 빠져** 있었습니다.
// 자리표에 아직 없는 학생을 빈자리에 채울 때(`normalizeSeats`) 명단 차례를
// 그대로 쓰므로, 같은 교실이 그 창에서만 다른 자리에 앉았습니다.
//
// 순수 함수라 tests/unit에서 곧바로 시험합니다. 구독까지 묶은 훅은
// lib/useClassRoster.js입니다.
// =============================================================

// 디렉터리(실명 · 학번)가 아직 없거나 비어 있는 학생의 자리표시 이름. 낱말 빙고의 부르는 차례가
// 이 줄을 '모름'으로 보고 판에 베껴 둔 이름으로 견줍니다(lib/bingo.js의 bingoTurnOrder).
export const ROSTER_UNNAMED = "이름 미설정";

// 학번순(없으면 이름순) — 자리표·출석부와 같은 기준입니다.
export function byStudentId(a, b) {
  return (a.studentId || a.name).localeCompare(b.studentId || b.name, "ko");
}

// memberUids: 그 반 소속 uid 목록
// directory:  그 반 학생의 디렉터리 줄 [{ uid, realName, studentId, emoji, email }] (subscribeClassDirectory)
// rewards:    subscribeClassRewards가 주는 [{ uid, count }] — 누적 총계
// joined:     학생마다 이 반에 들어온 때 { uid: ms } (subscribeClassDirectory — 없어도 됨)
//
// **`count`를 빠뜨리지 마세요** — '과일 주기' 창이 0으로 보고 '−1'을 잠급니다
// (책방에서 실제로 겪었습니다. CLAUDE.md '과일 주기' 절).
export function buildClassRoster(memberUids = [], directory = [], rewards = [], joined = null) {
  const dir = new Map(directory.map((d) => [d.uid, d]));
  const countByUid = {};
  rewards.forEach((r) => { countByUid[r.uid] = r.count ?? 0; });
  return memberUids
    .map((uid) => {
      const d = dir.get(uid) ?? {};
      return {
        uid,
        name: d.realName || d.studentId || ROSTER_UNNAMED,
        studentId: d.studentId || null,
        emoji: d.emoji || "🙂",
        email: d.email || null,
        count: countByUid[uid] ?? 0,
        // 독서 펫(프로필의 readingPet 그대로 — 교사 책 나눔의 명단이 배부름 · 떠남을 셈, lib/petCare.js). 알을 받은 학생에게만 붙습니다
        ...(d.readingPet ? { pet: d.readingPet } : {}),
        // 이 반에 들어온 때(ms) — 펫 먹이가 그날보다 앞의 날을 세지 않습니다(lib/petCare.js의 careRulesFor). 아는 학생에게만
        ...(joined?.[uid] ? { joinedAt: joined[uid] } : {}),
      };
    })
    .sort(byStudentId);
}
