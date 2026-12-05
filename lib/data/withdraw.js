// =============================================================
// 학생 탈퇴 — 선생님이 학생을 탈퇴시킵니다(관리자 대시보드의 학생 프로필 창)
// -------------------------------------------------------------
// 반 안의 기록은 브라우저가 규칙 아래에서 지우고(반 완전 삭제와 같은 방식), 마지막에 서버
// (/api/account/withdraw · lib/server/accountService.js)가 **로그인 계정과 프로필 아래 전부**를 지웁니다
// (선생님 요청 · 2026년 11월 — 탈퇴하면 완전히 탈퇴 · 그 학생의 모든 자료 삭제). 지우는 것:
//   · 내 반들에서 그 학생의 기록 — 소속 · 출석 · 과일 · 손들기 · 메신저 1:1 ·
//     (걷은 돌발 퀴즈의 옛 답) · 독서 활동의 글 · 낱말 · 메모 · 동료 평가 …
//   · 모둠 · 자리표에서 그 학생을 뺍니다(남은 친구들은 그대로)
//   · 개인 서재(users/{uid}/reading/main) · 펫의 비밀 문서(reading/pet) · 아지트(reading/hideout)와 프로필(users/{uid}) — 맨 마지막
//   · 로그인 계정(Authentication) · 서버만 읽고 쓰는 문서(users/{uid}/readingRequests …) — 서버가
// 서버 열쇠(FIREBASE_ADMIN_*)가 없는 배포 · 서버가 답하지 못한 때는 예전처럼 브라우저가 프로필까지 지우고,
// 그때만 구글 로그인 기록이 남습니다(콘솔 Authentication 탭에서 지움 — 돌려주는 값의 complete가 false).
// 같은 구글 계정으로 다시 로그인하면 아무 반에도 없는 새 학생으로 시작합니다.
// 그 학생이 **다른 선생님 반**에도 있으면 탈퇴를 막습니다(그 반 기록은 그 선생님 것 —
// 규칙 teacherMayWithdraw도 같은 것을 봅니다). 그때는 '이 반에서 빼기'(lib/data/removeFromClass.js)를 씁니다.
// 독서 활동 아래에 학생 기록을 담는 컬렉션을 새로 만들면 여기에도 더하세요.
// =============================================================
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "../firebase";
import { demoSuspendedSet, getCurrentUser, isAdmin } from "../user";
import { mock } from "./shared";
import { ensureOwnedClassId, healClassIdsForTeacher } from "./classes";
import { deleteStoragePaths, deleteUploadedFile } from "../storageUpload";
import { collectStoragePaths, pathsOfStudent } from "../storagePaths";
import { activityGroupWithout, baseGroupsWithout, seatsWithout } from "../removeFromClass";
import { readingRequest, resetReadingRankings } from "./reading";
import { clearDemoReadingHideout } from "./readingHideout";
import { clearDemoWallet } from "./geulnyangDemo";

// 탈퇴를 막는 까닭 — 화면이 그대로 알려 줍니다.
export class WithdrawBlocked extends Error {
  constructor(reason, classNames = []) {
    super(reason);
    this.code = reason;
    this.classNames = classNames;
  }
}

const UID_FIELDS = ["uid", "authorId", "fromUid", "toUid", "studentUid", "userId", "writerUid", "ownerUid", "postUid"];

// 한 장씩 지웁니다(20장씩 동시에). 묶음(writeBatch)으로 지우지 않는 까닭: 규칙이
// 기록마다 '탈퇴 중인 학생의 것인가'를 그 기록에 적힌 사람의 프로필로 확인하는데,
// 묶음 하나는 읽을 수 있는 문서 수(20)를 함께 써서 쉽게 넘습니다.
async function deleteRefs(refs) {
  const unique = [...new Map(refs.map((r) => [r.path, r])).values()];
  for (let i = 0; i < unique.length; i += 20) {
    await Promise.all(unique.slice(i, i + 20).map((r) => deleteDoc(r)));
  }
}
// 지우는 기록에서 그림 경로를 모읍니다 — 탈퇴 끝에 그 학생 폴더의 파일만 지웁니다
// (Storage 목록은 규칙이 막아 폴더를 훑을 수 없음 · lib/storagePaths.js).
let sweep = null;
const refsOf = async (q) => (await getDocs(q)).docs.map((d) => { if (sweep) collectStoragePaths(d.data(), sweep); return d.ref; });
const readFiles = async (ref) => {
  const snap = await getDoc(ref).catch(() => null);
  if (sweep && snap?.exists()) collectStoragePaths(snap.data(), sweep);
};

// 프로필 창에 띄울 학생 정보 — users/{uid} 한 건 + 그 학생이 든 반 이름.
// healClassId — 지금 보는 반. 규칙에 막히면(소속은 있는데 그 학생의 classIds에 이 반이 빠짐)
// 교사 쪽에서 한 번 메우고 다시 읽습니다(lib/data/classes.js의 healClassIdsForTeacher).
export async function fetchStudentProfile(uid, classes = [], { healClassId = null } = {}) {
  if (!uid) return null;
  const nameOf = (id) => classes.find((c) => c.id === id)?.name || null;
  if (isFirebaseConfigured) {
    if (healClassId) await ensureOwnedClassId(healClassId);
    const read = () => getDoc(doc(db, "users", uid));
    const snap = await read().catch(async (e) => {
      if (healClassId && e?.code === "permission-denied" && (await healClassIdsForTeacher(uid, healClassId))) return read();
      throw e;
    });
    if (!snap.exists()) return null;
    const d = snap.data();
    return { uid, ...d, classIds: d.classIds ?? [], classNames: (d.classIds ?? []).map(nameOf).filter(Boolean) };
  }
  const u = (mock.demoUsers ?? []).find((x) => x.uid === uid);
  if (!u) return null;
  const classIds = (mock.memberships ?? []).filter((m) => m.uid === uid).map((m) => m.classId);
  // 데모의 사용 중지 표시는 이 브라우저에 남겨 둔 목록이 정본 — 새로고침하면 체험 학생 자료(mock)는 새로 만들어집니다.
  const suspended = u.suspended === true || demoSuspendedSet().has(uid);
  return { role: "student", ...u, uid, suspended, classIds, classNames: classIds.map(nameOf).filter(Boolean) };
}

// 탈퇴할 수 있는지 미리 봅니다 — { ok, reason, classNames }. myClasses는 내가 맡은 반.
export async function checkWithdraw(profile, myClasses = []) {
  if (!profile) return { ok: false, reason: "no-profile" };
  if ((profile.role ?? "student") !== "student") return { ok: false, reason: "not-student" };
  const mine = new Set(myClasses.map((c) => c.id));
  const ids = profile.classIds ?? [];
  if (!ids.length) return { ok: false, reason: "no-class" };
  if (ids.length > 4) return { ok: false, reason: "too-many" };
  const others = [];
  for (const id of ids) {
    if (mine.has(id)) continue;
    if (!isFirebaseConfigured) { others.push(id); continue; }
    const c = await getDoc(doc(db, "classes", id)).catch(() => null);
    if (c?.exists()) others.push(c.data().name || id);
  }
  if (others.length) return { ok: false, reason: "other-class", classNames: others };
  return { ok: true };
}

// 한 반에서 그 학생의 기록을 지웁니다.
async function purgeStudentInClass(uid, cls) {
  const cId = cls.id;
  const sub = (name) => collection(db, "classes", cId, name);
  const byUid = (name, field = "uid") => refsOf(query(sub(name), where(field, "==", uid)));
  const refs = [
    doc(db, "classes", cId, "fruitBasket", uid),
    doc(db, "classes", cId, "questionSignals", uid),
    doc(db, "classes", cId, "chatReads", uid),
    doc(db, "classes", cId, "readingMembers", uid),
    ...(await byUid("attendanceRecords")),
    ...(await byUid("rewardEvents")),
    ...(await byUid("signalMessages")),
    ...(await byUid("signalEvents")),
    ...(await refsOf(query(sub("chatMessages"), where("room", "==", `dm_${uid}`)))),
    ...(await byUid("chatMessages", "fromUid")),
    // 책 광장 — 그 학생의 목록 · 책 사본 · 쓴 댓글과, 그 학생의 책에 달린 남의 댓글,
    // 그리고 그 둘의 댓글 이력(고치기 전 글 · 지운 글 — 그 학생이 쓴 것 · 그 학생의 책에 달렸던 것)
    ...(await byUid("plazaShelves")),
    ...(await byUid("plazaBooks")),
    ...(await byUid("plazaComments")),
    ...(await byUid("plazaComments", "ownerUid")),
    ...(await byUid("plazaCommentLog")),
    ...(await byUid("plazaCommentLog", "ownerUid")),
  ];
  // 돌발 퀴즈는 앱에서 걷었지만(2026년 11월) 옛 답은 남아 있을 수 있어 그 학생 것을 지웁니다 —
  // 규칙은 담당 교사의 읽기 · 지우기만 남겨 두었습니다(firestore.rules의 popQuizzes).
  for (const q of (await getDocs(sub("popQuizzes"))).docs) {
    refs.push(doc(q.ref, "submissions", uid));
  }
  // 소속(memberships)은 이 반의 맨 뒤에 지웁니다 — 중간에 멈췄을 때 명단에 남아
  // 있어야 다시 탈퇴를 눌러 이어 갈 수 있습니다.
  // 반 바깥 문서는 규칙이 문서의 classId를 보므로 **있는 것만** 지웁니다(없는 문서를
  // 지우려 하면 규칙이 거부해 같은 묶음이 통째로 실패합니다)
  for (const ref of [doc(db, "rewards", `${cId}_${uid}`), doc(db, "presence", `${uid}_${cId}`)]) {
    if ((await getDoc(ref).catch(() => null))?.exists()) refs.push(ref);
  }
  refs.push(...(await refsOf(query(collection(db, "studentNotes"), where("classId", "==", cId), where("studentUid", "==", uid)))));
  refs.push(...(await refsOf(query(collection(db, "kwl"), where("classId", "==", cId), where("userId", "==", uid)))));
  await deleteRefs(refs);

  // 독서 활동
  const acts = await getDocs(query(collection(db, "bookActivities"), where("classId", "==", cId)));
  for (const a of acts.docs) await purgeStudentInActivity(uid, a.ref, !cls.archived);

  // 모둠 · 자리표에서 빼기 — 보관된 반은 고칠 수 없어 건너뜁니다(반을 지우면 함께 사라짐)
  if (!cls.archived) {
    // 셈은 '반에서 빼기'와 같은 곳(lib/removeFromClass.js)
    const ga = await getDoc(doc(db, "classes", cId, "groupAssignments", "default"));
    const bp = ga.exists() ? baseGroupsWithout(ga.data(), uid) : null;
    if (bp) await updateDoc(ga.ref, bp);
    for (const s of (await getDocs(sub("seatLayouts"))).docs) {
      const seats = seatsWithout(s.data().seats, uid);
      if (seats) await updateDoc(s.ref, { seats });
    }
  }
  await deleteDoc(doc(db, "memberships", `${uid}_${cId}`));
}

async function purgeStudentInActivity(uid, aRef, editable) {
  const sub = (name) => collection(aRef, name);
  const by = (name, field) => refsOf(query(sub(name), where(field, "==", uid)));
  const entry = doc(aRef, "entries", uid);
  await readFiles(entry);
  const post = await getDoc(doc(aRef, "hashtagPosts", uid)).catch(() => null);
  if (sweep && post?.exists()) collectStoragePaths(post.data(), sweep);
  const imageUrl = post?.exists() ? post.data()?.image?.url : null;
  const refs = [
    ...(await refsOf(collection(entry, "raftFeedback"))),
    entry,
    doc(aRef, "hashtagPosts", uid),
    ...(await by("hashtagComments", "authorId")),
    ...(await by("hashtagComments", "postUid")),
    ...(await by("opinionNotes", "authorId")),
    ...(await by("peerReviews", "fromUid")),
    ...(await by("peerReviews", "toUid")),
    ...(await by("xwProgress", "uid")),
  ];
  for (const g of (await getDocs(sub("groups"))).docs) {
    const members = g.data().memberUids ?? [];
    if (members.length === 1 && members[0] === uid) {
      // 혼자 쓰던 판(개별 활동) — 판째로 지웁니다
      for (const name of ["words", "xwHints", "xwBoard", "xwSolves", "bwNotes"]) {
        refs.push(...(await refsOf(collection(g.ref, name))));
      }
      refs.push(doc(aRef, "bingoBoards", g.id), doc(aRef, "xwProgress", g.id), g.ref);
      continue;
    }
    const gsub = (name, field) => refsOf(query(collection(g.ref, name), where(field, "==", uid)));
    refs.push(...(await gsub("words", "authorId")), ...(await gsub("xwSolves", "uid")),
      ...(await gsub("bwNotes", "writerUid")), ...(await gsub("bwNotes", "ownerUid")));
    // 모둠에서 빼기(사용 중지로 옮겨 둔 자리까지) — 셈은 lib/removeFromClass.js
    const gp = editable ? activityGroupWithout(g.data(), uid) : null;
    if (gp) await updateDoc(g.ref, gp);
  }
  await deleteRefs(refs);
  if (imageUrl) await deleteUploadedFile(imageUrl).catch(() => {});
}

// [교사] 학생 탈퇴 — 되돌릴 수 없습니다. myClasses = 내가 맡은 반(보관된 반 포함).
// onStep({ done, total })으로 진행을 알립니다. 막히면 WithdrawBlocked를 던집니다.
// 돌려주는 값 { complete } — 로그인 계정까지 지웠으면 true, 서버가 마무리하지 못해 로그인 기록이 남았으면 false.
export async function withdrawStudent(uid, myClasses, onStep = () => {}) {
  const me = getCurrentUser();
  if (!uid || uid === me?.uid) throw new WithdrawBlocked("self");
  const profile = await fetchStudentProfile(uid, myClasses);
  const check = await checkWithdraw(profile, myClasses);
  if (!check.ok && !(isAdmin(me) && check.reason !== "not-student" && check.reason !== "no-profile")) {
    throw new WithdrawBlocked(check.reason, check.classNames);
  }
  const ids = new Set(profile.classIds);
  if (isFirebaseConfigured) {
    // 탈퇴 중 표시 — 규칙이 이것을 보고 내 반에 있는 그 학생의 기록 지우기를 엽니다
    // (isWithdrawnRecord). 프로필을 맨 마지막에 지우므로 표시도 함께 사라집니다.
    await updateDoc(doc(db, "users", uid), { withdrawingBy: me.uid });
    // classIds에 없어도 소속이 있는 내 반(교사가 직접 넣은 학생 등)까지 찾습니다
    const targets = [];
    for (const c of myClasses) {
      if (ids.has(c.id)) { targets.push(c); continue; }
      const m = await getDoc(doc(db, "memberships", `${uid}_${c.id}`)).catch(() => null);
      if (m?.exists()) targets.push(c);
    }
    sweep = new Set();
    try {
      for (let i = 0; i < targets.length; i++) {
        onStep({ done: i, total: targets.length + 1 });
        await purgeStudentInClass(uid, targets[i]);
      }
      // 익명 광장의 '모든 반 함께' — 그 학생이 **다른 반의 책**에 단 댓글과 그 이력은 그 책의 반에 적혀 있습니다.
      // 이름 표시가 익명인 내 다른 반에서 그 학생이 쓴 것을 찾아 지웁니다(규칙은 그대로 — 내 반의 그 학생 기록).
      const done = new Set(targets.map((c) => c.id));
      for (const c of myClasses) {
        if (done.has(c.id) || c.plazaNameMode !== "anon") continue;
        for (const name of ["plazaComments", "plazaCommentLog"]) {
          const refs = await refsOf(query(collection(db, "classes", c.id, name), where("uid", "==", uid))).catch(() => []);
          for (const ref of refs) await deleteDoc(ref).catch(() => {});
        }
      }
      // 그 학생이 올린 그림 — 내 반 폴더 안의 그 학생 폴더 것만
      await deleteStoragePaths(pathsOfStudent(sweep, uid, targets.map((c) => c.id))).catch(() => {});
    } finally {
      sweep = null;
    }
    // 저장해 둔 반 순위(10분 — lib/server/readingService.js)에서도 그 학생을 걷습니다: 한 장을 지워 다음 조회가
    // 그 학생 없이 다시 셉니다. 안 지우면 아무도 순위를 안 보는 동안 저장한 장에 이름이 남습니다.
    resetReadingRankings(targets, "탈퇴", uid, { withdraw: true });
    onStep({ done: targets.length, total: targets.length + 1 });
    // 마무리는 서버에 부탁합니다 — 로그인 계정 · 프로필 · 그 아래 전부(서버만 읽는 문서까지).
    // 프로필의 탈퇴 표시(withdrawingBy)가 남아 있을 때 불러야 서버가 '이 교사의 탈퇴'임을 압니다.
    try {
      const finished = await readingRequest("/api/account/withdraw", { method: "POST", body: JSON.stringify({ uid }) });
      if (finished?.ok) return { complete: true };
    } catch (e) {
      console.warn("[탈퇴] 서버가 로그인 계정을 지우지 못했어요 — 프로필까지만 지웁니다:", e?.code || e?.message);
    }
    // 서버가 못 했을 때(열쇠 없는 배포 등) — 예전처럼 브라우저가 프로필까지 지웁니다(로그인 기록만 남음).
    await deleteDoc(doc(db, "users", uid, "reading", "main")).catch(() => {});
    // 독서 펫의 비밀 문서(알 단계의 종 — lib/readingPet.js). 같은 규칙(reading/{document})이 지우기를 엽니다.
    await deleteDoc(doc(db, "users", uid, "reading", "pet")).catch(() => {});
    // 개인 방도 프로필보다 먼저 지웁니다. 실패하면 중단해 다시 탈퇴할 수 있게 하며,
    // 단순한 반 소속 제거에서는 개인 방을 보존합니다.
    await deleteDoc(doc(db, "users", uid, "reading", "hideout"));
    // 글냥 지갑(가진 소품 · 쓴 글냥 — lib/geulnyang.js)도 함께. 같은 규칙(reading/{document})이 지우기를 엽니다.
    await deleteDoc(doc(db, "users", uid, "reading", "wallet")).catch(() => {});
    await deleteDoc(doc(db, "users", uid));
    return { complete: false };
  }
  // 데모 — 그 학생을 가리키는 줄을 모두 걷고, 모둠에서 뺍니다
  onStep({ done: 0, total: 1 });
  clearDemoReadingHideout(uid);
  clearDemoWallet(uid);
  const hits = (r) =>
    r && (UID_FIELDS.some((f) => r[f] === uid) || r.id === uid || (typeof r.id === "string" && r.id.startsWith(`${uid}_`)));
  for (const [key, rows] of Object.entries(mock)) {
    if (!Array.isArray(rows) || key === "classes") continue;
    let next = rows.filter((r) => !hits(r));
    next = next.map((r) =>
      Array.isArray(r?.memberUids) && r.memberUids.includes(uid)
        ? { ...r, memberUids: r.memberUids.filter((x) => x !== uid), members: (r.members ?? []).filter((m) => m?.uid !== uid) }
        : r
    );
    if (next.length !== rows.length || next.some((r, i) => r !== rows[i])) mock[key] = next;
  }
  return { complete: true };
}
