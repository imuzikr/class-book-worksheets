"use client";

// =============================================================
// 관리자 대시보드 — 학생 프로필 창 (개인별 보고서의 학생 이름 옆 '편집'을 누르면)
// -------------------------------------------------------------
// users/{uid} 한 건을 읽어 이름 · 학번 · 이메일 · 닉네임 · 소속 반을 보여 주고,
// '편집'으로 이름 · 학번 · 이메일을 고칩니다(updateStudentProfile — 프로필 한 장만).
// 아래 한 줄의 단추 넷 — 편집 · 이 반에서 빼기 · 사용 중지 · 탈퇴(가벼운 일에서 무거운 일 차례).
//   · 이 반에서 빼기 — 전학 · 반 옮김처럼 이 반을 떠날 때. 지금 보는 반 하나에서만(lib/data/removeFromClass.js) —
//     명단 · 자리표 · 모둠에서 빠지고 기록은 남으며, 참여 코드로 다시 들어오면 이어집니다. 다른 선생님 반에도 있는 학생도 뺄 수 있습니다.
//   · 사용 중지 — 반에는 그대로 두고 잠시 쓰지 못하게 할 때(명단 · 기록은 그대로, 계정만 휴면 · 다시 사용 가능).
//     한때 이 창의 안내가 '사용 중지 — 전학 등으로 더 쓰지 않을 때'라 두 단추의 뜻이 거꾸로 읽혔습니다(선생님 지적 · 2026년 11월 —
//     사용 중지는 명단 · 자리표에 학생을 그대로 두므로 전학에는 '이 반에서 빼기'가 맞음).
//   · 사용 중지 · 탈퇴는 계정 전체(lib/data/suspend.js · withdraw.js). 그 학생의 반이 모두
//     내 반일 때만 되고, 다른 선생님 반에도 있으면 막고 '이 반에서 빼기'를 안내합니다.
// 탈퇴는 학생 이름을 그대로 적어야 실행되고, 되돌릴 수 없습니다.
// =============================================================
import { useEffect, useState } from "react";
import { checkWithdraw, fetchStudentProfile, removeStudentFromClass, setStudentSuspended, syncStudentName, updateStudentProfile, withdrawStudent } from "@/lib/store";
import { purgeNameMatches } from "@/lib/classPurge";
import { Dialog, fullDate } from "./DashboardParts";

const BLOCK_TEXT = {
  "other-class": (names) => `다른 선생님 반(${names.join(" · ")})에도 있는 학생이라 사용 중지 · 탈퇴는 할 수 없어요. 이 반에서만 빼려면 아래 '이 반에서 빼기'를 눌러 주세요.`,
  "too-many": () => "반이 다섯 개 이상인 학생은 관리자만 탈퇴시킬 수 있어요.",
  "no-class": () => "어느 반 학생인지 확인할 수 없어 탈퇴시킬 수 없어요. 학생이 반에 한 번 더 들어오면 탈퇴시킬 수 있어요.",
  "not-student": () => "학생 계정만 탈퇴시킬 수 있어요.",
  "no-profile": () => "프로필을 찾지 못했어요. 이미 탈퇴한 학생일 수 있어요.",
  self: () => "자기 계정은 탈퇴시킬 수 없어요.",
  "not-mine": () => "내가 맡은 반에서만 뺄 수 있어요.",
  archived: () => "보관된 반에서는 뺄 수 없어요. 반을 다시 꺼낸 뒤에 빼 주세요.",
};
const blockText = (reason, names = []) => (BLOCK_TEXT[reason] || (() => "탈퇴시킬 수 없어요."))(names);

function toDateText(v) {
  if (!v) return "";
  const d = typeof v?.toDate === "function" ? v.toDate() : new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return fullDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PROFILE_NAME_MAX = 30;
export const PROFILE_ID_MAX = 20;

// 고친 값이 저장할 만한가 — 막히면 그 까닭(빈 문자열이면 저장 가능)
function draftProblem(d) {
  if (!d.realName.trim()) return "이름을 적어 주세요.";
  if (d.realName.trim().length > PROFILE_NAME_MAX) return `이름은 ${PROFILE_NAME_MAX}자까지 적을 수 있어요.`;
  if (d.studentId.trim().length > PROFILE_ID_MAX) return `학번은 ${PROFILE_ID_MAX}자까지 적을 수 있어요.`;
  if (d.email.trim() && !EMAIL_RE.test(d.email.trim())) return "이메일 주소 모양을 확인해 주세요.";
  return "";
}

export default function StudentProfileDialog({ student, myClasses, onClose, onWithdrawn, onRemoved, onUpdated }) {
  const [profile, setProfile] = useState(undefined); // undefined = 읽는 중, null = 없음
  const [check, setCheck] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null); // null = 보기, 객체 = 편집 중
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(""); // 저장한 뒤 한 줄 안내
  const [syncing, setSyncing] = useState(false);
  // 사용 중지(반에 두고 잠시 쉬게 — 전학처럼 반을 떠나면 이 반에서 빼기) — 두 번 눌러 확정(첫 번째 누름은 무엇이 일어나는지 펼침)
  const [suspendAsk, setSuspendAsk] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [suspendMsg, setSuspendMsg] = useState("");
  // 이 반에서 빼기 — 두 번 눌러 확정(첫 번째 누름은 무엇이 일어나는지 펼침)
  const [removeAsk, setRemoveAsk] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  // 지금 보는 반 — 그 학생 프로필의 classIds에 이 반이 빠져 규칙에 막히면 한 번 메웁니다.
  const healClassId = student.classes?.[0]?.id || null;
  // '이 반에서 빼기'를 할 반 — 내가 맡은 운영 중인 반일 때만(보관된 반은 모둠을 고칠 수 없음)
  const here = myClasses.find((c) => c.id === healClassId) || null;
  const removeBlocked = !here ? "not-mine" : here.archived ? "archived" : "";
  const busy = running || syncing || suspending || removing;

  useEffect(() => {
    let alive = true;
    fetchStudentProfile(student.uid, myClasses, { healClassId })
      .then(async (p) => {
        if (!alive) return;
        setProfile(p);
        const c = await checkWithdraw(p, myClasses);
        if (alive) setCheck(c);
      })
      .catch(() => { if (alive) { setProfile(null); setCheck({ ok: false, reason: "no-profile" }); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 학생이 바뀔 때만 다시 읽습니다(반 목록 구독이 바뀌어도 그대로)
  }, [student.uid]);

  const name = profile?.realName || student.name || "";
  const ok = purgeNameMatches(typed, name);

  async function run() {
    if (!ok || running) return;
    setRunning(true);
    setError("");
    try {
      const result = await withdrawStudent(student.uid, myClasses, setStep);
      onWithdrawn?.(name, result);
    } catch (e) {
      console.warn("[탈퇴] 멈췄어요:", e?.code, e?.message);
      setError(e?.classNames || BLOCK_TEXT[e?.code]
        ? blockText(e.code, e.classNames)
        : "탈퇴 처리 도중에 멈췄어요. 남은 기록은 그대로이니 다시 누르면 이어서 지웁니다.");
      setRunning(false);
      setStep(null);
    }
  }

  async function toggleSuspend() {
    if (suspending || !profile) return;
    const next = profile.suspended !== true;
    setSuspending(true);
    setSuspendMsg("");
    try {
      await setStudentSuspended(student.uid, myClasses, next);
      setProfile((p) => ({ ...p, suspended: next }));
      setSuspendAsk(false);
      setSuspendMsg(next
        ? "사용을 중지했어요. 이 학생은 로그인해도 안내만 보이고, 반 친구들은 남긴 글을 읽기만 합니다."
        : "다시 사용하게 했어요. 빠졌던 모둠 자리로 돌려놓았어요.");
      onUpdated?.();
    } catch (e) {
      console.warn("[사용 중지] 실패:", e?.code, e?.message);
      setSuspendMsg(e?.classNames || BLOCK_TEXT[e?.code] ? blockText(e.code, e.classNames) : "바꾸지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSuspending(false);
    }
  }

  async function runRemove() {
    if (removing || removeBlocked) return;
    setRemoving(true);
    setRemoveError("");
    try {
      await removeStudentFromClass(student.uid, here);
      onRemoved?.(name, here.name);
    } catch (e) {
      console.warn("[반에서 빼기] 멈췄어요:", e?.code, e?.message);
      setRemoveError(BLOCK_TEXT[e?.code]
        ? blockText(e.code, e.classNames)
        : "빼는 도중에 멈췄어요. 학생은 아직 이 반 명단에 있어요 — 다시 누르면 이어서 뺍니다.");
      setRemoving(false);
    }
  }

  function startEdit() {
    setDraft({ realName: profile.realName || student.name || "", studentId: profile.studentId || student.studentId || "", email: profile.email || "" });
    setSaveError("");
    setSaved("");
  }
  const problem = draft ? draftProblem(draft) : "";
  async function save() {
    if (!draft || problem || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const before = { name: profile.realName || "", sid: profile.studentId ?? null };
      const patch = await updateStudentProfile(student.uid, draft);
      setProfile((p) => ({ ...p, ...patch }));
      setDraft(null);
      onUpdated?.();
      // 이름 · 학번이 바뀌었으면 내 반 기록에 적혀 있던 옛 이름표도 맞춥니다
      if (patch.realName !== before.name || (patch.studentId ?? null) !== before.sid) {
        setSaved("저장했어요. 내 반 기록의 이름도 맞추는 중…");
        setSyncing(true);
        const r = await syncStudentName(student.uid, patch, myClasses).catch(() => ({ updated: 0, failed: 1 }));
        setSyncing(false);
        setSaved(r.failed
          ? `저장했어요. 기록 ${r.updated}곳의 이름을 바꿨고, ${r.failed}곳은 바꾸지 못했어요.`
          : `저장했어요. 내 반 기록 ${r.updated}곳의 이름도 바꿨어요.`);
        onUpdated?.();
      } else {
        setSaved("저장했어요.");
      }
    } catch (e) {
      console.warn("[학생 프로필] 저장 실패:", e?.code, e?.message);
      setSaveError("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  const rows = profile ? [
    ["이름", profile.realName || student.name],
    ["학번", profile.studentId || student.studentId],
    ["이메일", profile.email],
    ["닉네임", profile.displayName],
    ["소속 반", profile.classNames?.join(" · ")],
    ["가입일", toDateText(profile.createdAt)],
  ].filter(([, v]) => v) : [];

  return <Dialog title="학생 프로필" onClose={running || syncing || removing ? () => {} : onClose}>
    <div className="bb-profile-head">
      <span className="bb-profile-avatar" aria-hidden="true">{profile?.emoji || student.emoji || "📖"}</span>
      <div>
        <strong>{name || "이름 미등록"}</strong>
        <span>{profile?.studentId || student.studentId || "학번 미등록"}</span>
      </div>
      {profile?.withdrawRequested && <span className="bb-profile-flag">탈퇴 신청함</span>}
      {profile?.suspended && <span className="bb-profile-flag is-suspended">사용 중지</span>}
    </div>

    {profile === undefined ? <p className="bb-profile-note" role="status">프로필을 불러오는 중입니다.</p>
      : profile === null ? <p className="bb-profile-note">프로필을 찾지 못했어요. 이미 탈퇴한 학생일 수 있어요.</p>
        : draft ? <form className="bb-profile-edit" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <dl className="bb-profile-rows">
            {[["realName", "이름", "text", PROFILE_NAME_MAX], ["studentId", "학번", "text", PROFILE_ID_MAX], ["email", "이메일", "email", 120]].map(([key, label, type, max]) => <div key={key}>
              <dt><label htmlFor={`bb-profile-${key}`}>{label}</label></dt>
              <dd><input
                id={`bb-profile-${key}`}
                type={type}
                value={draft[key]}
                maxLength={max}
                autoFocus={key === "realName"}
                autoComplete="off"
                disabled={saving}
                onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
              /></dd>
            </div>)}
          </dl>
          <p className="bb-profile-note">저장하면 내 반 기록(모둠 · 글 · 메모 · 댓글 · 메신저 …)에 적혀 있던 이름도 새 이름으로 맞춥니다. 다른 선생님 반 · 보관된 반의 기록은 그대로예요.</p>
          {(problem || saveError) && <p className="bb-profile-block" role="alert">{saveError || problem}</p>}
          <div className="bb-profile-actions">
            <button type="button" className="bb-dash-secondary" disabled={saving} onClick={() => { setDraft(null); setSaveError(""); }}>취소</button>
            <button type="submit" className="bb-dash-primary" disabled={!!problem || saving}>{saving ? "저장 중…" : "저장"}</button>
          </div>
        </form>
          : <>
            <dl className="bb-profile-rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {saved && <p className="bb-profile-saved" role="status">{saved}</p>}
          </>}

    {/* 편집 · 이 반에서 빼기 · 사용 중지 · 탈퇴 — 아래 한 줄에 같은 크기로(선생님 요청). 빼기 · 사용 중지 ·
        탈퇴를 누르면 그 자리가 확인 칸으로 바뀝니다. */}
    {profile && !draft && !suspendAsk && !confirming && !removeAsk && <section className="bb-profile-tools" aria-label="학생 관리">
      <ul className="bb-profile-tool-notes">
        <li>이 반에서 빼기 — 전학 · 반 옮김처럼 이 반을 떠날 때. {here?.name || "이 반"} 명단 · 자리표 · 모둠에서 빠지고, 글 · 과일 · 출석 기록은 남습니다. 참여 코드로 다시 들어오면 이어집니다.</li>
        <li>{profile.suspended
          ? "사용 중지 상태예요. 다시 사용하게 하면 빠졌던 모둠 자리로 돌아갑니다."
          : "사용 중지 — 반에는 그대로 두고 잠시 쓰지 못하게 할 때. 명단 · 글 · 그림 · 기록은 그대로 두고 계정만 쉬게 하며, '다시 사용하게 하기'로 되돌립니다."}</li>
        <li>탈퇴 — 완전히 탈퇴합니다. 이 학생의 글 · 그림 파일 · 기록 · 과일 · 출석 · 책 나눔 기록과 프로필 · 로그인 계정이 모두 지워지고 되돌릴 수 없습니다.</li>
      </ul>
      {check && !check.ok && <p className="bb-profile-block">{blockText(check.reason, check.classNames)}</p>}
      {suspendMsg && <p className="bb-profile-note" role="status">{suspendMsg}</p>}
      <div className="bb-profile-buttons">
        <button type="button" className="bb-dash-secondary" onClick={startEdit} disabled={busy}>편집</button>
        <button type="button" className="bb-dash-secondary" disabled={!!removeBlocked || busy}
          title={removeBlocked ? blockText(removeBlocked) : undefined}
          onClick={() => { setRemoveError(""); setRemoveAsk(true); }}>이 반에서 빼기</button>
        <button type="button" className={profile.suspended ? "bb-dash-primary" : "bb-profile-suspend-btn"}
          disabled={!check?.ok || busy}
          onClick={() => (profile.suspended ? toggleSuspend() : setSuspendAsk(true))}>
          {suspending ? "바꾸는 중…" : profile.suspended ? "다시 사용하게 하기" : "사용 중지"}
        </button>
        <button type="button" className="bb-profile-withdraw" disabled={!check?.ok || busy} onClick={() => setConfirming(true)}>탈퇴</button>
      </div>
    </section>}

    {profile && !draft && removeAsk && here && <section className="bb-profile-suspend" aria-label="반에서 빼기">
      <p><b>{here.name}</b>에서 <b>{name || "이 학생"}</b>을(를) 뺍니다. 다른 반 소속은 그대로예요.</p>
      <ul className="bb-profile-suspend-list">
        <li>이 반 명단 · 자리표 · 기본 모둠 · 독서 활동 모둠에서 빠지고, 이 반의 화면을 더 볼 수 없어요.</li>
        <li>이 학생이 이 반에 남긴 글 · 그림 · 과일 · 출석 기록은 그대로 남아요.</li>
        <li>참여 코드로 다시 들어오면 기록이 그대로 이어집니다(모둠 · 자리는 다시 정해 주세요).</li>
      </ul>
      {removeError && <p className="bb-profile-block" role="alert">{removeError}</p>}
      <div className="bb-profile-actions">
        <button type="button" className="bb-dash-secondary" disabled={removing} onClick={() => { setRemoveAsk(false); setRemoveError(""); }}>취소</button>
        <button type="button" className="bb-profile-suspend-btn" disabled={removing || !!removeBlocked} onClick={runRemove}>
          {removing ? "빼는 중…" : "이 반에서 빼기"}
        </button>
      </div>
    </section>}

    {profile && !draft && suspendAsk && !profile.suspended && <section className="bb-profile-suspend" aria-label="사용 중지">
      <p>반에는 그대로 두고 잠시 쓰지 못하게 할 때 — 명단 · 글 · 그림 · 기록은 그대로 두고 계정만 쉬게 합니다. 전학처럼 이 반을 떠나는 학생이면 '이 반에서 빼기'를 쓰세요.</p>
      <ul className="bb-profile-suspend-list">
        <li>이 학생은 로그인해도 안내 화면만 보고, 아무것도 읽거나 입력할 수 없어요.</li>
        <li>반 친구들은 이 학생이 남긴 글과 그림을 그대로 읽어요. 이 학생의 글에 댓글은 달 수 없어요.</li>
        <li>이 반 명단 · 자리표 · 과일 · 출석 기록은 그대로 남아요.</li>
        <li>기본 모둠과 독서 활동 모둠에서 빠집니다(다시 사용하면 돌아와요).</li>
      </ul>
      {suspendMsg && <p className="bb-profile-note" role="status">{suspendMsg}</p>}
      <div className="bb-profile-actions">
        <button type="button" className="bb-dash-secondary" disabled={suspending} onClick={() => setSuspendAsk(false)}>취소</button>
        <button type="button" className="bb-profile-suspend-btn" disabled={!check?.ok || suspending || running || syncing} onClick={toggleSuspend}>
          {suspending ? "바꾸는 중…" : "사용 중지하기"}
        </button>
      </div>
    </section>}

    {profile && !draft && confirming && <section className="bb-profile-danger" aria-label="탈퇴">
        <p>탈퇴하면 이 학생의 글 · 그림 파일 · 기록 · 과일 · 출석 · 책 나눔 기록과 프로필 · 로그인 계정이 모두 지워지고 되돌릴 수 없습니다. 남긴 글을 남겨 두려면 '이 반에서 빼기'나 '사용 중지'를 쓰세요.</p>
        <label htmlFor="bb-withdraw-name">확인하려면 학생 이름 <b>{name}</b>을(를) 그대로 적어 주세요.</label>
        <input
          id="bb-withdraw-name"
          type="text"
          value={typed}
          autoFocus
          autoComplete="off"
          placeholder={name}
          disabled={running}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) run(); }}
        />
        <p className="bb-profile-note">구글 로그인 기록만 Firebase 콘솔(Authentication)에 남습니다. 다시 로그인하면 아무 반에도 없는 새 학생으로 시작해요.</p>
        {running && <p className="bb-profile-step" role="status">지우는 중 ({Math.min((step?.done ?? 0) + 1, step?.total ?? 1)}/{step?.total ?? 1}) — 창을 닫지 말고 기다려 주세요.</p>}
        {error && <p className="bb-profile-block" role="alert">{error}</p>}
        <div className="bb-profile-actions">
          <button type="button" className="bb-dash-secondary" disabled={running} onClick={() => { setConfirming(false); setTyped(""); setError(""); }}>취소</button>
          <button type="button" className="bb-profile-withdraw" disabled={!ok || running} onClick={run}>{running ? "탈퇴 처리 중…" : "탈퇴시키기"}</button>
        </div>
    </section>}
  </Dialog>;
}
