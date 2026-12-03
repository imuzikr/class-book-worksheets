// 책 나눔: 기본 비활성, 교사 설정 권한, 서버 전용 보상·랭킹 자료.
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { makeEnv, asStudent, asTeacher, asAdmin, seed } from "./helpers.mjs";

describe("책 나눔 활성화와 서버 전용 보상 자료", () => {
  let env;
  before(async () => { env = await makeEnv("demo-rules-reading"); });
  after(async () => { await env?.cleanup(); });
  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, async (db) => {
      await setDoc(doc(db, "classes", "legacy"), { name: "기존 반", createdBy: "teacherA", archived: false });
      await setDoc(doc(db, "classes", "active"), { name: "활성 반", createdBy: "teacherA", archived: false, readingEnabled: true });
      await setDoc(doc(db, "classes", "archived"), { name: "보관 반", createdBy: "teacherA", archived: true, readingEnabled: false });
      await setDoc(doc(db, "users", "studentA"), { role: "student", realName: "김학생", studentId: "10101" });
      await setDoc(doc(db, "memberships", "studentA_active"), { uid: "studentA", classId: "active" });
      await setDoc(doc(db, "users", "studentA", "reading", "main"), { version: 1, books: [], logs: [], reviews: [] });
      await setDoc(doc(db, "users", "studentA", "readingRequests", "request1"), { action: "addLog" });
      await setDoc(doc(db, "classes", "active", "readingMembers", "studentA"), { xp: 200, level: 2 });
    });
  });

  it("기존 반에 설정이 없으면 켜짐으로 간주하지 않으며 새 반은 꺼짐으로 생성", async () => {
    const db = asTeacher(env, "teacherA").firestore();
    const legacy = await assertSucceeds(getDoc(doc(db, "classes", "legacy")));
    assert.equal(legacy.data().readingEnabled === true, false);
    await assertSucceeds(setDoc(doc(db, "classes", "new1"), { name: "새 반", createdBy: "teacherA", readingEnabled: false }));
    await assertSucceeds(setDoc(doc(db, "classes", "new2"), { name: "옛 생성 경로", createdBy: "teacherA" }));
    await assertFails(setDoc(doc(db, "classes", "enabledAtCreate"), { name: "켜진 새 반", createdBy: "teacherA", readingEnabled: true }));
    await assertFails(setDoc(doc(db, "classes", "badType"), { name: "타입 오류", createdBy: "teacherA", readingEnabled: "false" }));
  });

  it("담당 교사는 기존 반에서 켜고 끌 수 있다", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "legacy");
    await assertSucceeds(updateDoc(ref, { readingEnabled: true }));
    await assertSucceeds(updateDoc(ref, { readingEnabled: false }));
  });

  it("학생과 다른 반 교사는 설정을 바꿀 수 없다", async () => {
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB"), env.unauthenticatedContext()]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "legacy"), { readingEnabled: true }));
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { readingEnabled: false }));
    }
  });

  it("관리자는 운영 중인 반의 설정을 바꿀 수 있다", async () => {
    const ref = doc(asAdmin(env, "admin").firestore(), "classes", "legacy");
    await assertSucceeds(updateDoc(ref, { readingEnabled: true }));
    await assertSucceeds(updateDoc(ref, { readingEnabled: false }));
  });

  it("문자열·null·삭제로 설정을 위조할 수 없다", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    for (const value of ["true", 1, null, deleteField()]) {
      await assertFails(updateDoc(ref, { readingEnabled: value }));
    }
  });

  it("보관된 반에서는 교사·관리자 모두 사용 설정을 바꿀 수 없다", async () => {
    for (const ctx of [asTeacher(env, "teacherA"), asAdmin(env, "admin")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "archived"), { readingEnabled: true }));
    }
    // 기존 반 보관·복원 길은 유지합니다.
    const db = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(doc(db, "classes", "archived"), { archived: false }));
    await assertSucceeds(updateDoc(doc(db, "classes", "archived"), { readingEnabled: true }));
    await assertSucceeds(updateDoc(doc(db, "classes", "archived"), { archived: true }));
  });

  it("리더보드 스위치(rankingEnabled · 관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { rankingEnabled: false }));
    await assertSucceeds(updateDoc(ref, { rankingEnabled: true }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { rankingEnabled: false }));
    for (const value of ["false", 0, null, deleteField()]) await assertFails(updateDoc(ref, { rankingEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { rankingEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { rankingEnabled: false }));
  });

  it("독서 TOP 3 스위치(readingTopEnabled · 관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { readingTopEnabled: false }));
    await assertSucceeds(updateDoc(ref, { readingTopEnabled: true }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { readingTopEnabled: false }));
    for (const value of ["false", 0, null, deleteField()]) await assertFails(updateDoc(ref, { readingTopEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { readingTopEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { readingTopEnabled: false }));
  });

  it("학생 캐릭터 스위치(관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { characterEnabled: false }));
    await assertSucceeds(updateDoc(ref, { characterEnabled: true }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { characterEnabled: false }));
    for (const value of ["false", 0, null, deleteField()]) await assertFails(updateDoc(ref, { characterEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { characterEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { characterEnabled: false }));
  });

  it("책방 스위치(bookActivitiesEnabled · 관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { bookActivitiesEnabled: false }));
    await assertSucceeds(updateDoc(ref, { bookActivitiesEnabled: true }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { bookActivitiesEnabled: false }));
    for (const value of ["false", 0, null, deleteField()]) await assertFails(updateDoc(ref, { bookActivitiesEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { bookActivitiesEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { bookActivitiesEnabled: false }));
  });

  it("과일 바구니 스위치(관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { fruitBasketEnabled: false }));
    await assertSucceeds(updateDoc(ref, { fruitBasketEnabled: true }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { fruitBasketEnabled: false }));
    for (const value of ["false", 0, null, deleteField()]) await assertFails(updateDoc(ref, { fruitBasketEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { fruitBasketEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { fruitBasketEnabled: false }));
  });

  it("도서 검색 스위치(관리자 설정) — 담당 교사 · 관리자만, 참·거짓만, 운영 중인 반에서만", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { bookSearchEnabled: true }));
    await assertSucceeds(updateDoc(ref, { bookSearchEnabled: false }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { bookSearchEnabled: true }));
    for (const value of ["true", 1, null, deleteField()]) await assertFails(updateDoc(ref, { bookSearchEnabled: value }));
    for (const ctx of [asStudent(env, "studentA"), asTeacher(env, "teacherB")]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { bookSearchEnabled: true }));
    }
    await assertFails(updateDoc(doc(asTeacher(env, "teacherA").firestore(), "classes", "archived"), { bookSearchEnabled: true }));
  });

  it("새 설정과 무관한 기존 반 이름·출석 수정은 유지", async () => {
    const db = asTeacher(env, "teacherA").firestore();
    await assertSucceeds(updateDoc(doc(db, "classes", "legacy"), { name: "새 이름", attendanceOpen: true }));
    await assertSucceeds(updateDoc(doc(db, "classes", "active"), { attendanceOpen: false }));
  });

  it("독서 맵 — 담당 교사·관리자만 두 지도 사이를 변경하고 학생·다른 교사·비로그인은 거부", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { readingMapTheme: "continent" }));
    await assertSucceeds(updateDoc(ref, { readingMapTheme: "cloud-islands" }));
    await assertSucceeds(updateDoc(doc(asAdmin(env, "admin").firestore(), "classes", "active"), { readingMapTheme: "continent" }));
    for (const ctx of [asStudent(env, "studentA"), asStudent(env, "studentB"), asTeacher(env, "teacherB"), env.unauthenticatedContext()]) {
      await assertFails(updateDoc(doc(ctx.firestore(), "classes", "active"), { readingMapTheme: "cloud-islands" }));
    }
  });

  it("독서 맵 — 임의 경로·이름·타입·필드 삭제는 거부하고 기존 선택 유지", async () => {
    const ref = doc(asTeacher(env, "teacherA").firestore(), "classes", "active");
    await assertSucceeds(updateDoc(ref, { readingMapTheme: "continent" }));
    for (const readingMapTheme of ["unknown", "/uploads/map.png", "", null, false, 0, {}, [], deleteField()]) {
      await assertFails(updateDoc(ref, { readingMapTheme }));
    }
    assert.equal((await getDoc(ref)).data().readingMapTheme, "continent");
  });

  it("독서 맵 — 보관 반은 관리자도 수정할 수 없고 복원과 동시에 선택하는 우회도 거부", async () => {
    for (const ctx of [asTeacher(env, "teacherA"), asAdmin(env, "admin")]) {
      const ref = doc(ctx.firestore(), "classes", "archived");
      await assertFails(updateDoc(ref, { readingMapTheme: "continent" }));
      await assertFails(updateDoc(ref, { archived: false, readingMapTheme: "cloud-islands" }));
    }
  });

  it("새 반의 독서 맵은 누락 또는 두 지도만 허용", async () => {
    const db = asTeacher(env, "teacherA").firestore();
    for (const readingMapTheme of ["continent", "cloud-islands"]) {
      await assertSucceeds(setDoc(doc(db, "classes", `new-${readingMapTheme}`), { name: "새 반", createdBy: "teacherA", readingEnabled: false, readingMapTheme }));
    }
    for (const readingMapTheme of ["unknown", null, false, {}, []]) {
      await assertFails(setDoc(doc(db, "classes", "new-invalid"), { name: "새 반", createdBy: "teacherA", readingEnabled: false, readingMapTheme }));
    }
  });

  it("여러 반의 독서 맵을 한 묶음으로 바꿀 때 권한 없는 반을 끼우면 전체 거부", async () => {
    const db = asTeacher(env, "teacherA").firestore();
    const ok = writeBatch(db);
    ok.update(doc(db, "classes", "legacy"), { readingMapTheme: "continent" });
    ok.update(doc(db, "classes", "active"), { readingMapTheme: "continent" });
    await assertSucceeds(ok.commit());
    await seed(env, async (adminDb) => {
      await setDoc(doc(adminDb, "classes", "foreign"), { name: "다른 반", createdBy: "teacherB", archived: false });
    });
    const bad = writeBatch(db);
    bad.update(doc(db, "classes", "active"), { readingMapTheme: "cloud-islands" });
    bad.update(doc(db, "classes", "foreign"), { readingMapTheme: "cloud-islands" });
    await assertFails(bad.commit());
    assert.equal((await getDoc(doc(db, "classes", "active"))).data().readingMapTheme, "continent");
  });

  it("학생은 자기 프로필에 임의의 경험치·레벨·뱃지를 덧쓸 수 없다", async () => {
    const ref = doc(asStudent(env, "studentA").firestore(), "users", "studentA");
    for (const patch of [{ xp: 999999 }, { exp: 999999 }, { level: 99 }, { badges: ["all"] }]) {
      await assertFails(updateDoc(ref, patch));
    }
  });

  it("활성 반이라도 브라우저는 개인 독서 자료·요청 영수증·랭킹을 직접 읽거나 쓸 수 없다", async () => {
    const paths = [
      ["users", "studentA", "reading", "main"],
      ["users", "studentA", "readingRequests", "request1"],
      ["classes", "active", "readingMembers", "studentA"],
    ];
    for (const ctx of [asStudent(env, "studentA"), asStudent(env, "studentB"), asTeacher(env, "teacherA"), asAdmin(env, "admin"), env.unauthenticatedContext()]) {
      const db = ctx.firestore();
      for (const path of paths) {
        const ref = doc(db, ...path);
        await assertFails(getDoc(ref));
        await assertFails(getDocs(collection(db, ...path.slice(0, -1))));
        await assertFails(updateDoc(ref, { xp: 999999 }));
        await assertFails(setDoc(ref, { xp: 999999 }));
        await assertFails(deleteDoc(ref));
        await assertFails(setDoc(doc(db, ...path.slice(0, -1), "forged"), { xp: 999999 }));
      }
    }
  });
});
