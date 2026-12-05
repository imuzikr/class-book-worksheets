// =============================================================
// 책 광장 — 공유 사본과 댓글
//   classes/{cId}/plazaShelves/{학생 uid} · plazaBooks/{학생uid_책id} · plazaComments/{id} · plazaCommentLog/{id}(댓글 이력)
// -------------------------------------------------------------
// 셋 다 서버(Next API · Admin SDK)만 씁니다(lib/server/readingService.js). 규칙은 읽기만 엽니다.
//
// 여기서 지키려는 것:
//  · 같은 반 학생은 **그 반이 광장을 켰을 때만** 읽는다(목록 · 책 한 권 · 댓글 질의)
//  · 다른 반 학생 · 사용 중지된 학생 · 광장을 끈 반의 학생은 못 읽는다
//  · 담당 교사는 꺼 둔 동안에도 읽는다(이름 맞추기 · 탈퇴 정리) — 남의 반 교사는 못 읽는다
//  · **아무도 앱에서 직접 쓰지 못한다** — 학생 본인도, 담당 교사도(글 · 댓글 · 댓글 수를 꾸며 넣지 못하게)
//  · 다만 이미 있는 길은 그대로: 이름 맞추기(이름표만 · 지금 프로필 값으로), 탈퇴 중인 학생의 기록 지우기,
//    보관된 반의 완전 삭제
//  · 반 설정 plazaEnabled는 담당 교사가 참 · 거짓으로만, 운영 중인 반에서만 바꾼다
//  · 댓글 이력(고치기 전 글 · 지운 글)은 **담당 교사 · 관리자만** 읽는다 — 쓴 학생 · 책 주인 · 반 친구도 못 읽는다
// =============================================================
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { makeEnv, asStudent, asTeacher, asAdmin, seed } from "./helpers.mjs";

const shelf = (db, cId, uid) => doc(db, "classes", cId, "plazaShelves", uid);
const book = (db, cId, key) => doc(db, "classes", cId, "plazaBooks", key);
const comment = (db, cId, id) => doc(db, "classes", cId, "plazaComments", id);
const commentLog = (db, cId, id) => doc(db, "classes", cId, "plazaCommentLog", id);

describe("책 광장 규칙", () => {
  let env;
  before(async () => { env = await makeEnv("demo-rules-plaza"); });
  after(async () => { await env.cleanup(); });

  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "classes", "cOn"), { name: "광장 켠 반", createdBy: "teacherA", archived: false, readingEnabled: true, plazaEnabled: true });
      await setDoc(doc(db, "classes", "cOff"), { name: "광장 끈 반", createdBy: "teacherA", archived: false, readingEnabled: true });
      await setDoc(doc(db, "classes", "cOld"), { name: "보관된 반", createdBy: "teacherA", archived: true, readingEnabled: true, plazaEnabled: true });
      await setDoc(doc(db, "users", "teacherA"), { role: "teacher", ownedClassIds: ["cOn", "cOff", "cOld"] });
      await setDoc(doc(db, "users", "teacherB"), { role: "teacher", ownedClassIds: [] });
      await setDoc(doc(db, "users", "s1"), { role: "student", realName: "김하나", studentId: "30101", classIds: ["cOn", "cOff", "cOld"] });
      await setDoc(doc(db, "users", "s2"), { role: "student", realName: "이두리", studentId: "30102", classIds: ["cOn"] });
      await setDoc(doc(db, "users", "s3"), { role: "student", realName: "멈춘 학생", studentId: "30103", classIds: ["cOn"], suspended: true });
      await setDoc(doc(db, "users", "sX"), { role: "student", realName: "다른 반", studentId: "30199", classIds: [] });
      for (const [uid, cId] of [["s1", "cOn"], ["s2", "cOn"], ["s3", "cOn"], ["s1", "cOff"], ["s1", "cOld"]]) {
        await setDoc(doc(db, "memberships", `${uid}_${cId}`), { uid, classId: cId });
      }
      for (const cId of ["cOn", "cOff", "cOld"]) {
        await setDoc(shelf(db, cId, "s1"), { uid: "s1", name: "김하나", studentId: "30101", rule: 1, books: [{ id: "b1", title: "책", place: "stall" }], blocked: [], counts: { b1: 1 } });
        await setDoc(book(db, cId, "s1_b1"), { uid: "s1", name: "김하나", studentId: "30101", bookId: "b1", title: "책", place: "stall", logs: [{ id: "l1", notes: "발자국" }], review: null, comments: 1 });
        await setDoc(comment(db, cId, "c1"), { book: "s1_b1", ownerUid: "s1", bookId: "b1", uid: "s2", name: "이두리", studentId: "30102", byTeacher: false, text: "잘 읽었어요" });
        // 서버가 남긴 댓글 이력 — s2가 s1의 책에 단 댓글을 고친 기록
        await setDoc(commentLog(db, cId, "g1"), {
          commentId: "c1", kind: "edit", uid: "s2", name: "이두리", studentId: "30102", byTeacher: false,
          book: "s1_b1", ownerUid: "s1", bookId: "b1", title: "책", text: "잘 읽었어여", after: "잘 읽었어요",
          at: new Date(), doneAt: new Date(), doneBy: "s2", doneByTeacher: false,
        });
      }
    });
  });

  it("같은 반 학생은 광장을 켠 반에서 목록 · 책 · 댓글을 읽는다", async () => {
    const db = asStudent(env, "s2").firestore();
    await assertSucceeds(getDocs(collection(db, "classes", "cOn", "plazaShelves")));
    await assertSucceeds(getDoc(shelf(db, "cOn", "s1")));
    await assertSucceeds(getDoc(book(db, "cOn", "s1_b1")));
    await assertSucceeds(getDocs(query(collection(db, "classes", "cOn", "plazaComments"), where("book", "==", "s1_b1"))));
    // 아직 없는 책도 읽기 자체는 된다(없다는 답)
    await assertSucceeds(getDoc(book(db, "cOn", "s2_none")));
  });

  it("광장을 끈 반 · 보관된 반의 학생, 다른 반 학생, 사용 중지된 학생, 로그인 안 한 사람은 못 읽는다", async () => {
    const mine = asStudent(env, "s1").firestore();
    await assertFails(getDocs(collection(mine, "classes", "cOff", "plazaShelves")));
    await assertFails(getDoc(book(mine, "cOff", "s1_b1")));
    await assertFails(getDocs(collection(mine, "classes", "cOff", "plazaComments")));
    await assertFails(getDoc(book(mine, "cOld", "s1_b1")));
    const outsider = asStudent(env, "sX").firestore();
    await assertFails(getDocs(collection(outsider, "classes", "cOn", "plazaShelves")));
    await assertFails(getDoc(book(outsider, "cOn", "s1_b1")));
    await assertFails(getDocs(collection(outsider, "classes", "cOn", "plazaComments")));
    const stopped = asStudent(env, "s3").firestore();
    await assertFails(getDoc(shelf(stopped, "cOn", "s1")));
    await assertFails(getDoc(book(stopped, "cOn", "s1_b1")));
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(book(anon, "cOn", "s1_b1")));
  });

  it("담당 교사 · 관리자는 꺼 둔 반에서도 읽고, 남의 반 교사는 못 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDocs(collection(teacher, "classes", "cOn", "plazaShelves")));
    await assertSucceeds(getDocs(query(collection(teacher, "classes", "cOff", "plazaBooks"), where("uid", "==", "s1"))));
    await assertSucceeds(getDocs(query(collection(teacher, "classes", "cOff", "plazaComments"), where("ownerUid", "==", "s1"))));
    const admin = asAdmin(env, "admin1").firestore();
    await assertSucceeds(getDoc(book(admin, "cOff", "s1_b1")));
    const other = asTeacher(env, "teacherB").firestore();
    await assertFails(getDocs(collection(other, "classes", "cOn", "plazaShelves")));
    await assertFails(getDoc(book(other, "cOn", "s1_b1")));
  });

  it("아무도 앱에서 직접 쓰지 못한다 — 본인의 글도, 댓글도, 댓글 수도, 담당 교사도", async () => {
    const owner = asStudent(env, "s1").firestore();
    await assertFails(setDoc(shelf(owner, "cOn", "s1"), { uid: "s1", name: "김하나", books: [] }));
    await assertFails(updateDoc(shelf(owner, "cOn", "s1"), { counts: { b1: 99 } }));
    await assertFails(updateDoc(book(owner, "cOn", "s1_b1"), { review: { text: "꾸민 글", rating: 5 } }));
    await assertFails(setDoc(book(owner, "cOn", "s1_b2"), { uid: "s1", bookId: "b2", place: "shelf" }));
    await assertFails(deleteDoc(book(owner, "cOn", "s1_b1")));
    const friend = asStudent(env, "s2").firestore();
    await assertFails(setDoc(comment(friend, "cOn", "c2"), { book: "s1_b1", ownerUid: "s1", bookId: "b1", uid: "s2", name: "이두리", text: "직접 쓴 댓글" }));
    await assertFails(updateDoc(comment(friend, "cOn", "c1"), { text: "고친 댓글" }));
    await assertFails(deleteDoc(comment(friend, "cOn", "c1")));
    await assertFails(updateDoc(book(friend, "cOn", "s1_b1"), { comments: 100 }));
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(setDoc(comment(teacher, "cOn", "c3"), { book: "s1_b1", ownerUid: "s1", bookId: "b1", uid: "teacherA", name: "선생님", byTeacher: true, text: "직접" }));
    await assertFails(updateDoc(book(teacher, "cOn", "s1_b1"), { place: null }));
    await assertFails(deleteDoc(book(teacher, "cOn", "s1_b1")));
    await assertFails(deleteDoc(comment(teacher, "cOn", "c1")));
  });

  it("이름 맞추기 — 담당 교사가 이름표만, 그 학생의 지금 프로필 값으로", async () => {
    await seed(env, (db) => updateDoc(doc(db, "users", "s1"), { realName: "김하늘", studentId: "30111" }));
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(shelf(teacher, "cOn", "s1"), { name: "김하늘", studentId: "30111" }));
    await assertSucceeds(updateDoc(book(teacher, "cOn", "s1_b1"), { name: "김하늘", studentId: "30111" }));
    // 아무 이름이나 못 적고, 이름표 밖의 칸은 못 건드린다
    await assertFails(updateDoc(book(teacher, "cOn", "s1_b1"), { name: "엉뚱한 이름" }));
    await assertFails(updateDoc(book(teacher, "cOn", "s1_b1"), { name: "김하늘", title: "바꾼 제목" }));
    await seed(env, (db) => updateDoc(doc(db, "users", "s2"), { realName: "이두루" }));
    await assertSucceeds(updateDoc(comment(teacher, "cOn", "c1"), { name: "이두루" }));
    await assertFails(updateDoc(comment(teacher, "cOn", "c1"), { name: "이두루", text: "고친 댓글" }));
    // 남의 반 교사 · 학생은 이름표도 못 고친다
    await assertFails(updateDoc(book(asTeacher(env, "teacherB").firestore(), "cOn", "s1_b1"), { name: "김하늘" }));
    await assertFails(updateDoc(book(asStudent(env, "s1").firestore(), "cOn", "s1_b1"), { name: "김하늘" }));
  });

  it("학생 탈퇴 — 탈퇴 중으로 표시한 학생의 목록 · 책 · 댓글(쓴 것 · 그 책에 달린 것)만 지운다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    // 표시 전에는 못 지운다
    await assertFails(deleteDoc(shelf(teacher, "cOn", "s1")));
    await seed(env, async (db) => {
      await updateDoc(doc(db, "users", "s1"), { withdrawingBy: "teacherA" });
      await setDoc(comment(db, "cOn", "c9"), { book: "s2_b7", ownerUid: "s2", bookId: "b7", uid: "s1", name: "김하나", studentId: "30101", byTeacher: false, text: "s1이 쓴 댓글" });
      await setDoc(book(db, "cOn", "s2_b7"), { uid: "s2", name: "이두리", bookId: "b7", place: "stall", logs: [], review: null });
    });
    await assertSucceeds(deleteDoc(shelf(teacher, "cOn", "s1")));
    await assertSucceeds(deleteDoc(book(teacher, "cOn", "s1_b1")));
    await assertSucceeds(deleteDoc(comment(teacher, "cOn", "c1")));   // s1의 책에 달린 s2의 댓글(ownerUid)
    await assertSucceeds(deleteDoc(comment(teacher, "cOn", "c9")));   // s1이 쓴 댓글(uid)
    // 다른 학생의 책은 그대로
    await assertFails(deleteDoc(book(teacher, "cOn", "s2_b7")));
  });

  it("반 완전 삭제 — 보관된 반의 담당 교사가 읽고 지운다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDocs(collection(teacher, "classes", "cOld", "plazaShelves")));
    await assertSucceeds(deleteDoc(shelf(teacher, "cOld", "s1")));
    await assertSucceeds(deleteDoc(book(teacher, "cOld", "s1_b1")));
    await assertSucceeds(deleteDoc(comment(teacher, "cOld", "c1")));
    await assertFails(deleteDoc(book(asTeacher(env, "teacherB").firestore(), "cOld", "s1_b1")));
  });

  it("댓글 이력 — 담당 교사 · 관리자만 읽는다(꺼 둔 반에서도) · 쓴 학생 · 책 주인 · 반 친구 · 남의 반 교사는 못 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(commentLog(teacher, "cOn", "g1")));
    await assertSucceeds(getDoc(commentLog(teacher, "cOff", "g1")));
    // 선생님의 '댓글 이력' 창이 쓰는 질의 — 그 학생이 쓴 것 · 그 학생의 책에 달린 것
    await assertSucceeds(getDocs(query(collection(teacher, "classes", "cOn", "plazaCommentLog"), where("uid", "==", "s2"))));
    await assertSucceeds(getDocs(query(collection(teacher, "classes", "cOn", "plazaCommentLog"), where("ownerUid", "==", "s1"))));
    await assertSucceeds(getDocs(query(collection(teacher, "classes", "cOn", "plazaComments"), where("uid", "==", "s2"))));
    await assertSucceeds(getDoc(commentLog(asAdmin(env, "admin1").firestore(), "cOn", "g1")));
    for (const uid of ["s2", "s1"]) {
      const db = asStudent(env, uid).firestore();
      await assertFails(getDoc(commentLog(db, "cOn", "g1")));
      await assertFails(getDocs(query(collection(db, "classes", "cOn", "plazaCommentLog"), where("uid", "==", "s2"))));
      await assertFails(getDocs(collection(db, "classes", "cOn", "plazaCommentLog")));
    }
    await assertFails(getDoc(commentLog(asTeacher(env, "teacherB").firestore(), "cOn", "g1")));
    await assertFails(getDoc(commentLog(env.unauthenticatedContext().firestore(), "cOn", "g1")));
  });

  it("댓글 이력 — 아무도 앱에서 직접 쓰거나 고치거나 지우지 못한다(담당 교사도 — 서버만 씀)", async () => {
    const author = asStudent(env, "s2").firestore();
    await assertFails(setDoc(commentLog(author, "cOn", "g2"), { commentId: "c1", kind: "edit", uid: "s2", text: "꾸민 기록" }));
    await assertFails(updateDoc(commentLog(author, "cOn", "g1"), { text: "지우고 싶은 옛 글" }));
    await assertFails(deleteDoc(commentLog(author, "cOn", "g1")));
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(setDoc(commentLog(teacher, "cOn", "g3"), { commentId: "c1", kind: "delete", uid: "s2", text: "꾸민 기록" }));
    await assertFails(updateDoc(commentLog(teacher, "cOn", "g1"), { text: "고친 기록" }));
    await assertFails(deleteDoc(commentLog(teacher, "cOn", "g1")));
  });

  it("댓글 이력 — 이름 맞추기 · 학생 탈퇴(쓴 학생 · 책 주인) · 반 완전 삭제는 지금까지의 길 그대로", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    // 이름 맞추기 — 이름표만, 그 학생의 지금 프로필 값으로
    await seed(env, (db) => updateDoc(doc(db, "users", "s2"), { realName: "이두루" }));
    await assertSucceeds(updateDoc(commentLog(teacher, "cOn", "g1"), { name: "이두루" }));
    await assertFails(updateDoc(commentLog(teacher, "cOn", "g1"), { name: "이두루", text: "고친 기록" }));
    // 학생 탈퇴 — 책 주인(s1)을 탈퇴 중으로 표시하면 그 책에 달린 기록(ownerUid)을 지운다
    await assertFails(deleteDoc(commentLog(teacher, "cOff", "g1")));
    await seed(env, (db) => updateDoc(doc(db, "users", "s1"), { withdrawingBy: "teacherA" }));
    await assertSucceeds(deleteDoc(commentLog(teacher, "cOff", "g1")));
    // 다른 학생이 쓰고 다른 학생이 받은 기록은 그대로
    await seed(env, (db) => setDoc(commentLog(db, "cOn", "g4"), { commentId: "c4", kind: "delete", uid: "s2", ownerUid: "s3", bookId: "b4", text: "다른 기록" }));
    await assertFails(deleteDoc(commentLog(teacher, "cOn", "g4")));
    // 반 완전 삭제 — 보관된 반의 담당 교사가 읽고 지운다
    await assertSucceeds(getDocs(collection(teacher, "classes", "cOld", "plazaCommentLog")));
    await assertSucceeds(deleteDoc(commentLog(teacher, "cOld", "g1")));
    await assertFails(deleteDoc(commentLog(asTeacher(env, "teacherB").firestore(), "cOld", "g1")));
  });

  it("반 설정 plazaEnabled — 담당 교사가 참 · 거짓으로만, 운영 중인 반에서만", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaEnabled: true }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaEnabled: false }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaEnabled: "yes" }));
    // 광장 대화 스위치도 참 · 거짓만(관리자 설정 — lib/reading.js의 plazaTalkOn)
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaTalkEnabled: true }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaTalkEnabled: "yes" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOld"), { plazaEnabled: false }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOff"), { plazaEnabled: true }));
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOff"), { plazaEnabled: true }));
    // 켜면 그 반 학생이 읽게 된다
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaEnabled: true }));
    await assertSucceeds(getDoc(book(asStudent(env, "s1").firestore(), "cOff", "s1_b1")));
  });

  // 교실(책 광장의 둘째 방) — 스위치와 칠판의 '출석시작'(lib/data/classes.js의 callClassroomRoll)
  it("반 설정 classroomEnabled — 담당 교사가 참 · 거짓으로만, 운영 중인 반에서만", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomEnabled: true }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomEnabled: false }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { classroomEnabled: "yes" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOld"), { classroomEnabled: true }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOn"), { classroomEnabled: true }));
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn"), { classroomEnabled: true }));
  });
  it("칠판의 출석시작 — 담당 교사가 출석을 열면서 '확인한 때'(수)를 함께 적는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    // 앱과 같은 한 번의 쓰기(세 칸) — 다시 부르면 '확인한 때'만 바뀐다
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { attendanceOpen: true, attendanceOpenDate: "2026-11-13", classroomCallAt: 1794500000000 }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { attendanceOpen: true, attendanceOpenDate: "2026-11-13", classroomCallAt: 1794500001234 }));
    // 수가 아니거나 음수면 안 받는다
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { classroomCallAt: "now" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { classroomCallAt: -1 }));
    // 학생 · 다른 반 교사는 못 적는다(학생이 스스로 '출석 확인'을 꾸며 낼 수 없음), 보관된 반에도 못 적는다
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn"), { classroomCallAt: 1794500002000 }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOn"), { classroomCallAt: 1794500002000 }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOld"), { classroomCallAt: 1794500002000 }));
    // 반 학생은 그 값을 읽는다(반 문서 한 건 — 앉아 있는 학생의 화면이 바뀌는 것을 본다)
    await assertSucceeds(getDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn")));
  });
  // 모두 이동 — 선생님의 '모두 교실로 · 모두 광장으로'(lib/data/classes.js의 moveClassroomAll).
  // 규칙을 새로 열지 않았습니다 — 반 문서는 담당 교사(와 관리자)만 고치므로 지금 규칙이 그대로 받습니다.
  // (값의 모양은 규칙이 보지 않고 화면이 걸러 읽습니다 — lib/readingClassroom.js의 classroomMoveCall.)
  it("모두 이동 — 담당 교사만 '어느 방으로 · 보낸 때'를 적고, 반 학생은 그 값을 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    // 앱과 같은 한 번의 쓰기(두 칸) — 다시 누르면 방과 '보낸 때'가 함께 바뀐다
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500000000 }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: "plaza", classroomMoveAt: 1794500004321 }));
    // 학생 · 다른 반 교사는 못 적는다(학생이 스스로 반 전체를 옮길 수 없음)
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500009000 }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500009000 }));
    // 반 학생은 그 값을 읽는다(반 문서 한 건 — 광장 탭을 연 화면이 바뀌는 것을 보고 스스로 옮긴다)
    const seen = await assertSucceeds(getDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn")));
    assert.equal(seen.data().classroomMoveTo, "plaza");
    assert.equal(seen.data().classroomMoveAt, 1794500004321);
  });
  // 모두 이동의 10초 알림(선생님 요청) — 신호에 '셀 시간(classroomMoveWait)'이 붙고, 취소는 방이 아닌 값(null)을 새 신호로
  // 적습니다(lib/data/classes.js의 moveClassroomAll · cancelClassroomMove — 한 번의 쓰기, 세 칸). 규칙은 그대로입니다.
  it("모두 이동의 10초 알림 — 담당 교사만 세 칸(어느 방으로 · 보낸 때 · 셀 시간)을 적고 취소하며, 반 학생은 읽는다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    // 앱과 같은 한 번의 쓰기
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500010000, classroomMoveWait: 10 }));
    // 취소 — 방 자리에 null · 셀 시간 0
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: null, classroomMoveAt: 1794500013000, classroomMoveWait: 0 }));
    // 다시 누름
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { classroomMoveTo: "plaza", classroomMoveAt: 1794500015000, classroomMoveWait: 10 }));
    // 학생 · 다른 반 교사는 못 적는다(학생이 스스로 반 전체에 알림을 띄우거나, 선생님이 누른 것을 거둘 수 없음)
    const student = asStudent(env, "s1").firestore();
    await assertFails(updateDoc(doc(student, "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500019000, classroomMoveWait: 10 }));
    await assertFails(updateDoc(doc(student, "classes", "cOn"), { classroomMoveTo: null, classroomMoveAt: 1794500019000, classroomMoveWait: 0 }));
    await assertFails(updateDoc(doc(student, "classes", "cOn"), { classroomMoveWait: 0 }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOn"), { classroomMoveTo: "classroom", classroomMoveAt: 1794500019000, classroomMoveWait: 10 }));
    // 반 학생은 세 칸을 읽는다(어느 화면에 있든 상단바가 반 문서 한 건을 보고 알림을 띄운다)
    const seen = await assertSucceeds(getDoc(doc(student, "classes", "cOn")));
    assert.equal(seen.data().classroomMoveTo, "plaza");
    assert.equal(seen.data().classroomMoveAt, 1794500015000);
    assert.equal(seen.data().classroomMoveWait, 10);
  });

  // ── 익명 광장(이름 표시 plazaNameMode · 함께 읽기 범위 plazaScope — lib/reading.js) ──
  it("익명 광장 — 학생은 사본(목록 · 책 · 댓글)을 곧바로 읽지 못하고, 제 목록 한 장만 읽는다", async () => {
    await seed(env, async (db) => { await updateDoc(doc(db, "classes", "cOn"), { plazaNameMode: "anon" }); });
    const s2 = asStudent(env, "s2").firestore();
    await assertFails(getDocs(collection(s2, "classes", "cOn", "plazaShelves")));
    await assertFails(getDoc(shelf(s2, "cOn", "s1")));
    await assertFails(getDoc(book(s2, "cOn", "s1_b1")));
    await assertFails(getDocs(query(collection(s2, "classes", "cOn", "plazaComments"), where("book", "==", "s1_b1"))));
    // 제가 쓴 댓글 · 제 책에 달린 댓글도 사본에서는 못 읽는다(책 주인의 계정 번호가 들어 있음)
    await assertFails(getDocs(query(collection(s2, "classes", "cOn", "plazaComments"), where("uid", "==", "s2"))));
    await assertFails(getDoc(comment(s2, "cOn", "c1")));
    // 제 목록 한 장(내 책의 댓글 수)은 읽는다 — 남의 것은 못 읽는다
    const s1 = asStudent(env, "s1").firestore();
    await assertSucceeds(getDoc(shelf(s1, "cOn", "s1")));
    await assertFails(getDoc(shelf(s1, "cOn", "s2")));
    await assertFails(getDoc(book(s1, "cOn", "s1_b1")));
    // 담당 교사 · 관리자는 지금처럼 읽는다(실명 · 학번)
    await assertSucceeds(getDocs(collection(asTeacher(env, "teacherA").firestore(), "classes", "cOn", "plazaShelves")));
    await assertSucceeds(getDoc(book(asAdmin(env, "adminA").firestore(), "cOn", "s1_b1")));
    // 광장을 끈 반에서는 제 목록도 못 읽는다(지금까지와 같음)
    await assertFails(getDoc(shelf(s1, "cOff", "s1")));
  });

  it("이름 표시 — 값이 없던 반에 처음 적기만 받고, 적힌 값을 바꾸거나 지우지 못한다(다시 고르기는 서버만)", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "hidden" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "anon" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(asAdmin(env, "adminA").firestore(), "classes", "cOn"), { plazaNameMode: "real" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "anon" }));
    // 다른 칸을 고치는 쓰기는 그대로 된다(이름 표시를 건드리지 않음)
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaTalkEnabled: true }));
    // 보관된 반 · 남의 반 교사 · 학생은 못 적는다
    await assertFails(updateDoc(doc(teacher, "classes", "cOld"), { plazaNameMode: "anon" }));
    await assertFails(updateDoc(doc(asTeacher(env, "teacherB").firestore(), "classes", "cOff"), { plazaScope: "class" }));
    await assertFails(updateDoc(doc(asStudent(env, "s1").firestore(), "classes", "cOn"), { plazaScope: "all" }));
  });

  it("함께 읽기 범위 — '모든 반 함께'는 익명인 반에서만, 언제든 되돌린다", async () => {
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "all" }));              // 아직 고르지 않음(실명으로 돎)
    await assertFails(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "everyone" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaNameMode: "anon", plazaScope: "all" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "class" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOn"), { plazaScope: "all" }));
    await assertSucceeds(updateDoc(doc(teacher, "classes", "cOff"), { plazaNameMode: "real" }));
    await assertFails(updateDoc(doc(teacher, "classes", "cOff"), { plazaScope: "all" }));             // 실명인 반
    // 반을 만들 때도 같은 모양만
    await assertFails(setDoc(doc(teacher, "classes", "cNew1"), { name: "새 반", createdBy: "teacherA", archived: false, readingEnabled: false, plazaScope: "all" }));
    await assertSucceeds(setDoc(doc(teacher, "classes", "cNew2"), { name: "새 반", createdBy: "teacherA", archived: false, readingEnabled: false, plazaNameMode: "anon", plazaScope: "all" }));
  });

  it("익명 광장의 규칙이 게시되었는지 알아보는 자리 — 로그인한 사람만 읽고, 비밀 열쇠 문서는 아무도 못 읽는다", async () => {
    await seed(env, async (db) => { await setDoc(doc(db, "config", "plazaAlias"), { secret: "0".repeat(64) }); });
    const teacher = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(getDoc(doc(teacher, "config", "plazaAnonRules")));
    await assertSucceeds(getDoc(doc(asStudent(env, "s1").firestore(), "config", "plazaAnonRules")));
    await assertFails(setDoc(doc(teacher, "config", "plazaAnonRules"), { ok: true }));
    for (const db of [teacher, asAdmin(env, "adminA").firestore(), asStudent(env, "s1").firestore()]) {
      await assertFails(getDoc(doc(db, "config", "plazaAlias")));
      await assertFails(setDoc(doc(db, "config", "plazaAlias"), { secret: "x" }));
    }
  });
});
