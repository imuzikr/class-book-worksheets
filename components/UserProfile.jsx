"use client";

// =============================================================
// 상단바 오른쪽의 접속 사용자 프로필 — 클릭하면 메뉴가 열립니다
// -------------------------------------------------------------
// - 동그라미 아바타(이모지) + 표시 이름 + ▾
// - 메뉴: [내 프로필](전원) / [관리자 설정 → 역할 관리](최고 관리자만) /
//   [체험용 샘플 반 열기](실서비스의 교사 · 관리자) / [로그아웃]
//
// [로그아웃이 왜 여기인가]
// 예전에는 상단바 오른쪽 끝에 아이콘+글자 단추로 나와 있었습니다. 상단바에
// 전광판이 생기면서 그 폭(90px 남짓)이 아까워졌고, 로그아웃은 **하루에 한 번
// 누를까 말까 한 것**이라 늘 자리를 차지할 일이 아닙니다. 프로필 메뉴는
// '나에 관한 것'을 모아 둔 자리라 뜻으로도 여기가 맞습니다.
// 메뉴의 마지막에 선으로 갈라 둡니다 — 위 둘은 여는 것이고 이것은 나가는
// 것이라, 잘못 눌러 로그아웃되는 일을 줄입니다.
// - 학생: 실명을 표시합니다. 책이을은 모든 활동 · 게시물 · 채팅이 실명입니다.
// - 교사/관리자: 항상 '선생님'으로 표시 (getCurrentUser가 결정)
// =============================================================
import { useEffect, useRef, useState } from "react";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { isTeacher } from "@/lib/user";
import { IconTeacher, IconLogout } from "@/components/StatusIcons";
import ProfileModal from "./ProfileModal";
import CharacterChooser, { characterImage } from "./reading/CharacterChooser";

export default function UserProfile({
  pendingCount = 0,
  onOpenRoleMgr = null,
  // [선생님 대시보드가 왜 여기인가]
  // 로그아웃과 같은 까닭입니다 — 이동 메뉴에서 **가장 긴 단추**(아이콘+여덟
  // 글자)인데 교사가 수업 중에 자주 누르는 것은 아닙니다. 그 폭을 상단바에
  // 돌려주면 전광판의 글자 자리가 그만큼 늘어납니다.
  // 자리는 메뉴 맨 위 — 여기서 유일하게 **화면을 옮기는** 항목이라, 아래
  // 둘(창을 여는 것)과 섞이지 않게 앞에 세웁니다.
  onOpenAdmin = null,
  onStudyExport = null,
  // 내 캐릭터(책 나눔 · 학생 캐릭터가 켜진 반) — { number, style } · 저장 함수. 선생님도 받습니다('내 프로필'의 '바꾸기' —
  // 동그라미 얼굴은 선생님 그림 그대로).
  character = null,
  // 내 독서 레벨 — 레벨 옷(Lv.7 탐험가 옷 · Lv.10 마스터 옷 · lib/readingCharacter.js)을 고릅니다. 모르면 null(기본 옷).
  // 선생님은 늘 10(TopNav가 넘김 — 선생님 결정).
  characterLevel = null,
  onSaveCharacter = null,
  // 독서 펫 — 학생 펫이 켜진 반의 학생이고 알을 받았으면 { classId, mirror }(lib/readingPet.js)
  pet = null,
  // 체험용 샘플 반 들어가기(lib/sampleClass.js의 enterSampleClass) — 실서비스의 교사 · 관리자만 받습니다(TopNav).
  // 한때 책방 화면 위의 한 줄 띠(.sample-class-entry)였는데, 실제로 쓰는 화면과 같게 보이도록 여기로 옮겼습니다
  // (선생님 요청 · 2026년 11월 — 띠를 되살리지 마세요). 이 탭을 연습용 반으로 새로 여는 일이라 선으로 갈라 둡니다.
  onOpenSample = null,
  onLogout = null,
}) {
  const user = useCurrentUser();
  const teacherRole = isTeacher(user);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const wrapRef = useRef(null);

  // 메뉴 바깥 클릭/터치 시 닫기 (pointerdown — 마우스·터치 모두 처리)
  useEffect(() => {
    if (!menuOpen) return;
    function onDown(e) {
      if (!wrapRef.current?.contains(e.target)) setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  // 표시 이름은 실명(닉네임 기능 없음). 선생님은 실명이 없으면 '선생님'.
  const shownName = user ? user.displayName || user.realName || "..." : "...";
  const initial = String(shownName).trim().charAt(0) || "?";

  return (
    <div className="profile-wrap" ref={wrapRef}>
      <button
        type="button"
        className="profile profile-btn"
        onClick={() => setMenuOpen((v) => !v)}
        title="프로필 메뉴"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <span className="avatar" aria-hidden="true">
          {teacherRole ? <IconTeacher size={20} />
            : character ? <img className="avatar-character" src={characterImage(character, characterLevel)} alt="" width={34} height={34} />
            : initial}
          {pendingCount > 0 && (
            <span className="profile-badge" aria-label={`승인 대기 ${pendingCount}건`}>
              {pendingCount}
            </span>
          )}
        </span>
        <span className="profile-text">
          <strong>{shownName}</strong>
        </span>
        <span className="profile-caret" aria-hidden="true">▾</span>
      </button>

      {menuOpen && user && (
        <div className="profile-menu" role="menu">
          {onOpenAdmin && (
            <button
              type="button"
              className="profile-menu-item profile-menu-item--go"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenAdmin();
              }}
            >
              <IconTeacher size={17} /> 선생님 대시보드
            </button>
          )}
          <button
            type="button"
            className="profile-menu-item"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setProfileOpen(true);
            }}
          >
            👤 내 프로필
          </button>
          {teacherRole && onStudyExport && (
            <button
              type="button"
              className="profile-menu-item"
              role="menuitem"
              title="활동 자료 다운로드 (CSV·Excel·PDF)"
              onClick={() => {
                setMenuOpen(false);
                onStudyExport();
              }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
              </svg>
              다운로드
            </button>
          )}
          {onOpenRoleMgr && (
            <button
              type="button"
              className="profile-menu-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenRoleMgr();
              }}
            >
              🛡️ 관리자 설정
              {pendingCount > 0 && <span className="role-badge">{pendingCount}</span>}
            </button>
          )}
          {onOpenSample && (
            <button
              type="button"
              className="profile-menu-item profile-menu-item--sample"
              role="menuitem"
              title="가상의 학생 15명과 활동이 준비된 체험용 샘플 반에서 기능을 마음껏 시험해 보세요. 여기서 한 일은 저장되지 않아요."
              onClick={() => {
                setMenuOpen(false);
                onOpenSample();
              }}
            >
              <span aria-hidden="true">🧪</span>
              <span className="profile-menu-text">체험용 샘플 반 열기<small>가상의 학생 15명 · 저장되지 않아요</small></span>
            </button>
          )}
          {onLogout && (
            <button
              type="button"
              className="profile-menu-item profile-menu-item--out"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <IconLogout size={17} /> 로그아웃
            </button>
          )}
        </div>
      )}

      {profileOpen && user && (
        <ProfileModal user={user} onClose={() => setProfileOpen(false)} character={character} characterLevel={characterLevel} pet={pet}
          onChangeCharacter={onSaveCharacter ? () => {
            // 학생은 이 창을 닫고 고르기 창을 엽니다. 선생님은 이 창에서 실명을 고칠 수 있어 닫지 않고 그 위에 엽니다 —
            // 고치던 이름이 날아가지 않고, 고른 뒤에는 새 캐릭터가 이 창에 곧바로 보입니다(선생님 요청 · 2026년 11월).
            if (!teacherRole) setProfileOpen(false);
            setChoosing(true);
          } : null} />
      )}
      {choosing && character && onSaveCharacter && (
        <CharacterChooser row={{ uid: user?.uid, character, level: characterLevel }} onClose={() => setChoosing(false)}
          onSave={async (next) => { await onSaveCharacter(next); setChoosing(false); }} />
      )}
    </div>
  );
}
