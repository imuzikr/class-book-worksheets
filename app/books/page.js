"use client";

// =============================================================
// 책방 — 책을 읽고 함께하는 활동 공간 (반별)
// -------------------------------------------------------------
// 화면 흐름 — 교사와 학생이 다릅니다.
//   교사  활동 목록 → 작업 화면(왼쪽 모둠 목록 · 가운데 모둠 판 · 오른쪽 진행)
//                  → '전체 보기'로 반 전체 집계(학생 화면에 중계 가능)
//   학생  활동 목록 → 내 판(내가 넣은 낱말만 · 입력)
//
// · 활동 목록: 교사가 '닿소리 채우기' 독서 활동을 만듭니다.
// · 교사 작업 화면: 왼쪽에서 모둠을 고르면 가운데가 그 모둠의 판이 되고,
//     모둠원이 넣은 낱말이 사람마다 다른 색으로 표시됩니다.
// · 학생 화면: 활동을 누르면 곧바로 자기 판으로 들어가 낱말을 넣습니다.
//     (아직 모둠이 없으면 모둠 목록을 보여 줘 고르거나 기다리게 합니다)
// · 관리자 설정에서 책방을 끈 반(bookActivitiesEnabled — lib/reading.js의 bookActivitiesOn)은 **학생 화면에서**
//     활동 목록 · 활동(주소 ?activity= 로 와도)을 그리지 않고, 책 나눔이 켜져 있으면 그 자리에 책 나눔을 세웁니다
//     (주소는 ?area=reading으로 바꿔 둠 — 다시 켜도 쓰던 창이 닫히지 않게). 선생님 화면은 그대로이고 목록 위에
//     '학생에게는 보이지 않아요' 띠가 섭니다.
// =============================================================
import { enterSampleClass, canUseSampleClass, sampleMode, SAMPLE_CLASS_ID } from "@/lib/sampleClass";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ReadingHub from "@/components/reading/ReadingHub";
import TeacherReadingView from "@/components/reading/TeacherReadingView";
import ReadingLeaderboard from "@/components/reading/ReadingLeaderboard";
import AdminSettingsPanel from "@/components/AdminSettingsPanel";
import { readingEnabled, rankingEnabled, bookSearchEnabled, bookActivitiesOn, fruitBasketOn, plazaOn, plazaNeedsSync, classroomOn, classroomRollToday, hideoutOn, plazaTalkOn, plazaAnon, plazaScope, plazaShareGroup } from "@/lib/reading";
import { abandonClassroomMove, feedClassroomMove, useClassroomMove, watchClassroomMove } from "@/lib/classroomMoveStore";
import { classroomMoveShown } from "@/lib/classroomMove";
import { characterChoiceEnabled } from "@/lib/readingCharacter";
import { petCareRules, petEnabled, petPreviewOn } from "@/lib/readingPet";
import { readingMapThemeOf } from "@/lib/readingMapCatalog";
import {
  subscribeBookActivities,
  subscribeBookGroups,
  fetchBookGroupCount,
  subscribeMyParatextEntry,
  BOOK_STUDENT_TOPIC_TYPES,
  addBookActivity,
  deleteBookActivity,
  restoreBookActivity,
  purgeBookActivity,
  updateBookActivity,
  subscribeClasses,
  subscribeMyMemberships,
  subscribeStudyGroupAssignment,
  subscribeStudySeatLayout,
  saveStudySeatLayout,
  saveStudyGroupAssignment,
  setStudentReward,
  addStudentReward,
  todayDateKey,
  subscribeClassStudyAttendance,
  subscribeClassAttendanceOn,
  subscribeMyAttendanceOn,
  subscribeClassRewards,
  subscribeJoinCodes,
  startClassAttendance,
  stopClassAttendance,
  callClassroomRoll,
  moveClassroomAll,
  setStudyAttendanceByTeacher,
  markStudyAttendance,
  subscribeMyStudyAttendance,
  subscribeMyClassRewardCount,
} from "@/lib/store";
import { isAdmin, isTeacher, getCurrentUser, setRoleOverride } from "@/lib/user";
import { isFirebaseConfigured } from "@/lib/firebase";
import { DEMO_CLASS_ID } from "@/lib/demoClassroom";
import "@/components/demo-classroom.css";
import { getSelectedClassId, setSelectedClassId } from "@/lib/classroom";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useClassRoster } from "@/lib/useClassRoster";
import AuthGate from "@/components/AuthGate";
import TopNav from "@/components/TopNav";
import ClassEntry from "@/components/ClassEntry";
import Toast from "@/components/Toast";
import ConfirmModal from "@/components/ConfirmModal";
import BookActivityForm from "@/components/BookActivityForm";
import BookActivityEditModal from "@/components/BookActivityEditModal";
import { isGroupedActivity } from "@/lib/bookGroups";
import StudyRewardPanel from "@/components/StudyRewardPanel";
import BookGroupBoard from "@/components/BookGroupBoard";
import ConsonantCanvas from "@/components/ConsonantCanvas";
import ConsonantDashboard from "@/components/ConsonantDashboard";
import CrosswordGroupBoard from "@/components/CrosswordGroupBoard";
import CrosswordGroupStudent from "@/components/CrosswordGroupStudent";
import BingoBoard from "@/components/BingoBoard";
import BingoStudent from "@/components/BingoStudent";
import ParatextBoard from "@/components/ParatextBoard";
import ParatextForm from "@/components/ParatextForm";
import RaftBoard from "@/components/RaftBoard";
import RaftForm from "@/components/RaftForm";
import KwlsBoard from "@/components/KwlsBoard";
import KwlsForm from "@/components/KwlsForm";
import MindmapBoard from "@/components/MindmapBoard";
import MindmapForm from "@/components/MindmapForm";
import OpinionBoard from "@/components/OpinionBoard";
import HashtagBoard from "@/components/HashtagBoard";
import HashtagForm from "@/components/HashtagForm";
import HashtagCardBadge from "@/components/HashtagCardBadge";
import QmarkBoard from "@/components/QmarkBoard";
import QmarkForm from "@/components/QmarkForm";
import BrainWriteBoard from "@/components/BrainWriteBoard";
import BrainWriteForm from "@/components/BrainWriteForm";
import { IconBook, IconTrophy, IconSettings, IconTrash, IconLockState } from "@/components/StatusIcons";
import ClassManagerModal from "@/components/ClassManagerModal";
import SeatGroupSetupModal from "@/components/SeatGroupSetupModal";
import StudyAttendanceModal from "@/components/StudyAttendanceModal";
import FruitBasketModal from "@/components/FruitBasketModal";

// 활동 종류의 이름 — 목록 카드에 '무엇을 하는 활동인가'를 적는 데 씁니다.
// 설명과 '추가하기' 문구는 종류 그리드를 없애면서 함께 뺐습니다. 종류를
// 고르는 자리가 만들기 창 하나로 모였고, 거기에 같은 설명이 이미 있습니다
// (components/BookActivityForm.jsx의 TYPES).
const ACTIVITY_KINDS = [
  { key: "consonant", label: "닿소리 채우기" },
  { key: "paratext", label: "곁텍스트 읽기" },
  { key: "raft", label: "RAFT 글쓰기" },
  { key: "kwls", label: "KWLS로 성찰하기" },
  { key: "mindmap", label: "마인드맵" },
  { key: "opinion", label: "내 생각은요..." },
  { key: "hashtag", label: "여섯 개의 해시태그" },
  { key: "qmark", label: "물음표로 책 읽기" },
  { key: "crossword", label: "가로세로 낱말 퀴즈" },
  { key: "brainwrite", label: "브레인 라이팅" },
  { key: "bingo", label: "낱말 빙고" },
];

const ACTIVITY_KIND_BY_KEY = new Map(ACTIVITY_KINDS.map((k) => [k.key, k]));

// 닿소리 '전체 보기'의 얼굴 — 주소의 ?face= 값(격자가 기본이라 주소에 안 적음).
// DashViewTabs의 key와 같아야 합니다.
const DASH_FACES = ["grass", "grid", "cloud"];

function activityTime(activity) {
  const raw = activity?.createdAt;
  if (!raw) return 0;
  if (typeof raw.toMillis === "function") return raw.toMillis();
  if (typeof raw.toDate === "function") return raw.toDate().getTime();
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "number") return raw;
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

// 목록을 세울 때 쓰는 값 — 시각이 없으면 '가장 나중'으로 봅니다.
// 방금 만든 활동은 서버가 createdAt을 채워 줄 때까지 잠깐 비어서 오는데
// (serverTimestamp), 0으로 두면 그 사이 목록 맨 앞으로 튀었다가 제자리인
// 끝으로 내려갑니다. 내려갈 자리에 미리 둡니다.
// (store.js의 toDate도 값이 없으면 '지금'으로 봐서 차례가 같습니다)
function activitySortKey(activity) {
  return activityTime(activity) || Infinity;
}

function activityDateLabel(activity) {
  const time = activityTime(activity);
  if (!time) return "날짜 없음";
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(time));
}

const SAMPLE_CLASS_PICK = `__sample__${SAMPLE_CLASS_ID}`;

// 책 광장의 사본을 반 전체에 한 번 맞춰 달라는 부탁(아래 plazaStale) — 한 반에 이 화면에서 세 번까지, 40초 간격.
// 40초는 서버의 '맞추는 중' 표시(30초)가 풀린 뒤입니다(lib/server/readingService.js의 plazaSyncClass).
const PLAZA_SYNC_TRIES = 3;
const PLAZA_SYNC_RETRY_MS = 40000;

export default function BooksPage() {
  // useSearchParams()는 정적 프리렌더 시 Suspense 경계가 필요합니다 —
  // 활동 종류/활동 상세 화면을 브라우저 히스토리(뒤로 가기)와 맞추려고 씁니다.
  return (
    <Suspense fallback={null}>
      <AuthGate>
        <BooksPageInner />
      </AuthGate>
    </Suspense>
  );
}

function BooksPageInner() {
  const user = useCurrentUser();
  // 구독은 uid가 바뀔 때만 다시 겁니다(user 객체를 통째로 의존하지 않음).
  const myUid = user?.uid;
  const admin = user ? isTeacher(user) : false;
  const superAdmin = user ? isAdmin(user) : false;

  // 활동 목록 → 활동 상세, 두 단계를 URL(?activity=)로 관리합니다. 그래야
  // 브라우저의 '뒤로 가기'가 이 앱의 상태를 한 단계 되돌립니다(최상위
  // 페이지로 곧장 나가버리지 않습니다).
  //
  // 예전에는 '활동 종류 그리드 → 그 종류의 목록 → 활동' 세 단계였습니다.
  // 가운데 단계가 하는 일이 종류를 고르는 것뿐인데, 종류는 활동을 만들 때
  // 어차피 한 번 더 고르므로 같은 선택을 두 번 하는 셈이었습니다. 지금은
  // 반의 활동을 종류 섞어 한 목록에 최신순으로 늘어놓고(카드마다 종류가
  // 적혀 있습니다), 만들기 창에서 종류를 고릅니다.
  //
  // 예전 주소(?kind=…)로 들어와도 그 값은 그냥 무시됩니다 — 목록이 하나뿐이라
  // 갈 곳이 달라지지 않습니다.
  const router = useRouter();
  const searchParams = useSearchParams();
  const openActivityId = searchParams.get("activity");

  function goToList() {
    router.push("/books");
  }
  function goToActivity(activity) {
    router.push(`/books?activity=${activity.id}`);
  }

  const [classes, setClasses] = useState([]);
  // 반 목록 구독의 첫 답이 왔는가 — 학생은 반 문서를 받기 전에는 그 반이 책방을 껐는지 모릅니다(아래 booksHidden).
  // 그 전에 그리면 꺼 둔 반에서 활동 목록이 번쩍 스쳤다 사라집니다(소속의 '아직 모름'과 같은 함정 — 문서 '첫 화면').
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [memberships, setMemberships] = useState([]);
  // 소속 구독의 첫 답이 왔는가 — []가 '소속 없음'인지 '아직 모름'인지 가릅니다
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [localSelectedId, setLocalSelectedId] = useState(null);
  const [teacherClassId, setTeacherClassId] = useState(null);
  const [baseGroupAssignment, setBaseGroupAssignment] = useState(null);
  // '멋진 순간' 패널의 자리표 — 공부방과 같은 문서(seatLayouts/default)를 봅니다.
  // 두 화면 중 어디서 자리를 옮기든 서로 어긋나지 않습니다.
  const [seatLayout, setSeatLayout] = useState(null);

  const [activities, setActivities] = useState([]);
  const [openGroups, setOpenGroups] = useState([]);       // 연 활동의 모둠 목록
  // 닿소리 채우기의 '전체 보기'(교사)도 URL(?view=all)로 듭니다. 한때 화면
  // 상태(useState)라 새로고침하면 닿소리 판으로 돌아갔습니다(실제 신고).
  // 다른 활동을 열면(goToActivity) view가 빠져 저절로 접힙니다.
  // (가로세로 낱말 퀴즈는 이제 제 활동이라 ?view=cross가 없습니다 — 옛 주소의
  //  cross는 전체 보기로 읽습니다.)
  const viewParam = searchParams.get("view");
  const allView = viewParam === "all" || viewParam === "cross"; // 교사: 반 전체 집계 화면
  // 주소의 몇 칸만 바꿉니다(값이 null이면 그 칸을 뺌). ?activity=는 그대로.
  function patchBooksQuery(patch, { replace = false } = {}) {
    const p = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const qs = p.toString();
    const url = qs ? `/books?${qs}` : "/books";
    if (replace) router.replace(url, { scroll: false });
    else router.push(url);
  }
  // 책 나눔이 보던 탭을 주소에 적습니다(책 광장 · 교실에서 새로고침해도 그 자리 — 선생님 요청 · 2026년 12월). 같은 값이면 건드리지 않고,
  // ?tab=growth(다른 화면이 성장·뱃지 창을 열어 달라고 붙인 값)는 책꽂이에 있는 동안 그대로 둡니다.
  function syncReadingTab(tab) {
    const now = searchParams.get("tab") || null;
    const next = tab || null;
    if (now === next || (now === "growth" && !next)) return;
    patchBooksQuery({ tab: next }, { replace: true });
  }
  function setBooksView(v) {
    patchBooksQuery({ view: v });
  }
  // 전체 보기에서 보던 얼굴(잔디 · 격자 · 낱말 구름)도 URL(?face=)로 듭니다 —
  // 새로고침해도 그 얼굴입니다. 전체 보기를 닫아도 face는 남겨, 다시 열면
  // 보던 얼굴입니다.
  // 다른 활동을 열면(goToActivity) 빠져 격자로 시작합니다.
  // 알약을 오가는 것은 replace — 누를 때마다 '뒤로 가기' 기록이 쌓이지 않게.
  const faceParam = searchParams.get("face");
  const dashView = DASH_FACES.includes(faceParam) ? faceParam : "grid";
  const setDashView = (v) => patchBooksQuery({ face: v === "grid" ? null : v }, { replace: true });
  const [creatingType, setCreatingType] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmPurge, setConfirmPurge] = useState(null);  // 휴지통에서 완전 삭제
  const [emptying, setEmptying] = useState(false);         // 휴지통 비우기 진행 중
  const [confirmEmpty, setConfirmEmpty] = useState(false); // 휴지통 통째로 비우기
  const [trashOpen, setTrashOpen] = useState(false);
  // 편집 중인 활동 (교사)
  const [editingActivity, setEditingActivity] = useState(null);
  const [toast, setToast] = useState("");
  // 출석 기록 — 오늘 것(늘 — 출석 관리 · 학생 '출석하기' · '멋진 순간' 자리표)과
  // 학기 전체(출석 창을 열었을 때만). 아래 효과 둘.
  const [todayRecords, setTodayRecords] = useState([]);
  const [allAttendanceRecords, setAllAttendanceRecords] = useState(null);
  // 책이을에는 공부방이 없어, 공부방 머리말에 있던 창들을 여기서 엽니다 —
  // 반 관리하기 · 자리/모둠 · 출석 · 과일 바구니.
  // 떠 있는 동그라미(FloatingHub)는 `/books?open=…`으로 엽니다(아래).
  const [classManagerOpen, setClassManagerOpen] = useState(false);
  const [seatSetupOpen, setSeatSetupOpen] = useState(false);
  const seatSetupAlone = useRef(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [fruitBasketOpen, setFruitBasketOpen] = useState(false);
  const [joinCodesMap, setJoinCodesMap] = useState({}); // 교사: classId→{code,expiresAt}
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [attending, setAttending] = useState(false);
  const [myFruit, setMyFruit] = useState(0);

  // 세션에 기억된 반 (공부방과 같은 키를 공유 — 같은 수업 맥락)
  useEffect(() => {
    function sync() { setLocalSelectedId(getSelectedClassId()); }
    sync();
    window.addEventListener("class-change", sync);
    return () => window.removeEventListener("class-change", sync);
  }, []);

  // 보이는 반만 — 관리자 전체 · 교사 내가 만든 반 · 학생 내가 든 반(lib/data/classes.js).
  const myRole = user?.role ?? null;
  useEffect(() => {
    setClassesLoaded(false);
    if (!myUid) { setClasses([]); setClassesLoaded(true); return undefined; }
    // 학생의 반 목록은 소속을 따라 반 문서를 모두 받은 뒤(읽지 못한 반은 빼고) 한 번에 알립니다 — 첫 답이 늘 옵니다.
    return subscribeClasses({ uid: myUid, role: myRole }, (list) => {
      setClasses(list);
      setClassesLoaded(true);
    });
  }, [myUid, myRole]);

  // 학생: 서버 소속 구독
  //
  // **첫 답이 오기 전까지는 '소속 없음'이 아니라 '아직 모름'입니다.**
  // memberships가 []로 시작해, 그 값만 보고 판단하면 로그인 직후 서버 답을
  // 기다리는 사이 반에 이미 든 학생에게도 참여 코드 화면이 번쩍 스칩니다
  // (공부방도 같은 이유로 같은 방식을 씁니다).
  useEffect(() => {
    if (!myUid || admin) {
      setMemberships([]);
      setMembershipsLoaded(true); // 교사·비로그인은 물어볼 것이 없습니다
      return;
    }
    setMembershipsLoaded(false);
    return subscribeMyMemberships(myUid, (list) => {
      setMemberships(list);
      setMembershipsLoaded(true);
    });
  }, [myUid, admin]);

  // 교사: 참여 코드 — '반 관리하기' 창이 씁니다(일반 교사는 본인 코드만).
  useEffect(() => {
    if (!admin) { setJoinCodesMap({}); return; }
    return subscribeJoinCodes(setJoinCodesMap, superAdmin ? null : myUid);
  }, [admin, superAdmin, myUid]);

  // myClassesAll: 보관된 반 포함('반 관리하기' 창 · 보관된 반 보기용)
  // myClasses   : 운영 중인 반만(반 고르개 · 기본 진입 대상)
  const myClassesAll = useMemo(
    () => (superAdmin ? classes : classes.filter((c) => c.createdBy === user?.uid)),
    [classes, superAdmin, user?.uid]
  );
  const myClasses = useMemo(() => myClassesAll.filter((c) => !c.archived), [myClassesAll]);
  const membershipIds = useMemo(() => memberships.map((m) => m.classId), [memberships]);
  const studentClassId =
    localSelectedId && membershipIds.includes(localSelectedId)
      ? localSelectedId
      : membershipIds[0] ?? null;

  // 교사가 고른 반 기억 (없으면 첫 반)
  useEffect(() => {
    if (!admin || myClassesAll.length === 0) return;
    // '반 관리하기'에서 보관된 반을 눌러 보는 중이면 그대로 둡니다.
    if (teacherClassId && myClassesAll.some((c) => c.id === teacherClassId)) return;
    const remembered =
      localSelectedId && myClasses.some((c) => c.id === localSelectedId)
        ? localSelectedId
        : myClasses[0]?.id ?? myClassesAll[0].id;
    setTeacherClassId(remembered);
    if (localSelectedId !== remembered) setSelectedClassId(remembered);
  }, [admin, myClasses, myClassesAll, teacherClassId, localSelectedId]);

  const classId = admin ? teacherClassId : studentClassId;
  const currentClass = (admin ? myClassesAll : classes).find((c) => c.id === classId) ?? null;
  // 선생님의 '모두 이동' — 반 문서의 신호를 한 곳(lib/classroomMoveStore.js)에 먹이고, 거기서 '세는 중 → 내놓음'을 봅니다.
  // 상단바도 같은 문서를 먹입니다(같은 신호는 한 번만 셈). 무대 · 책 나눔 틀에는 **다 센 뒤의 신호**만 넘깁니다.
  useEffect(() => watchClassroomMove(classId), [classId]);
  useEffect(() => { feedClassroomMove(classId, currentClass); }, [classId, currentClass]);
  const classMove = useClassroomMove(classId);
  // 무대가 따를 신호 — 다 센 뒤에 내놓인 것(반 문서를 막 받아 아직 먹이기 전이면 그 문서의 값을 '이미 있던 신호'로 —
  // lib/classroomMove.js의 classroomMoveShown)
  const moveShown = classroomMoveShown(classMove, currentClass);
  // 다 세고 모두를 데려오는 신호의 '보낸 때' — 책 나눔의 다른 탭(책꽂이 · 성장 · 선생님의 학생 명단)에 있던 화면이
  // 이 값이 바뀌는 것을 보고 책 광장 탭으로 넘어갑니다(ReadingHub · TeacherReadingView).
  const plazaCall = moveShown?.pull ? moveShown.at : 0;
  const growthEnabled = readingEnabled(currentClass);
  // 책방(관리자 설정 — 값이 없으면 켜짐) — 끈 반에서는 **학생 화면에서만** 활동 목록 · 활동을 가립니다(선생님은 그대로 —
  // 끈 동안에도 활동을 미리 만들고 지난 글을 봄 · 목록 위 띠가 알림). 글 · 기록은 그대로입니다(lib/reading.js의 bookActivitiesOn).
  const booksOn = bookActivitiesOn(currentClass);
  const booksHidden = !admin && !booksOn;
  const areaParam = searchParams.get("area");
  // 리더보드 — 책 나눔의 경험치 · 뱃지를 '독서 여정'으로(상단바 '리더보드')
  const rankingOn = rankingEnabled(currentClass);
  const leaderboardOpen = rankingOn && !openActivityId && areaParam === "leaderboard";
  // 관리자 설정 — 교사에게만(학생이 주소로 와도 책방 목록이 섭니다)
  const settingsOpen = admin && !openActivityId && areaParam === "settings";
  // 책 나눔 — 주소가 ?area=reading일 때. 책방을 끈 반의 학생은 활동 목록이 설 자리(주소 /books · 다른 영역이 아닐 때)에도
  // 책 나눔이 섭니다(책 나눔이 켜진 반 — 꺼져 있으면 '책방이 쉬는 중' 안내). 활동 주소(?activity=)로 온 것은 책 나눔으로 바꾸지 않고
  // 그 활동을 지금 열 수 없다고 알립니다(알림 벨 · 분석 리포트의 링크로 온 학생이 까닭을 알게).
  const readingOpen = growthEnabled && !openActivityId
    && (areaParam === "reading" || (booksHidden && !leaderboardOpen && !settingsOpen));
  // 그렇게 활동 목록 자리에 책 나눔이 섰으면 주소도 ?area=reading으로 바꿔 둡니다(뒤로 가기 기록 없이). 선생님이 책방을 다시 켜는
  // 순간 그 자리가 활동 목록으로 바뀌면, 쓰던 독서 발자국 창이 닫히며 글이 날아갑니다 — 주소가 책 나눔이면 그대로 남고
  // 상단바에 '책방'이 다시 섭니다.
  const readingFallback = readingOpen && areaParam !== "reading";
  useEffect(() => {
    if (!readingFallback) return;
    const p = new URLSearchParams(searchParams.toString());
    p.set("area", "reading");
    router.replace(`/books?${p.toString()}`, { scroll: false });
  }, [readingFallback, searchParams, router]);
  // 학생 캐릭터 고르기(관리자 설정) — 값이 없으면 켜짐
  const characterOn = characterChoiceEnabled(currentClass);
  // 학생 펫(관리자 설정 — 값이 없으면 켜짐, lib/readingPet.js) — 책 나눔의 '나의 펫' · 리더보드의 펫
  const petOn = petEnabled(currentClass);
  // 펫 미리보기(관리자 설정 — 기본 꺼짐) — 켠 반의 학생은 책 나눔의 '나의 펫'에서 키울 펫을 고릅니다
  const petPreview = petPreviewOn(currentClass);
  // 펫 먹이(관리자 설정 — 기본 꺼짐, lib/petCare.js) — 그 반의 규칙(켠 날 · 쉬는 기간 · 꺼 둔 기간). 내용이 같으면 같은 객체로
  // 넘겨, 반 문서의 다른 칸이 바뀔 때마다 펫 카드가 배부름을 다시 세지 않게 합니다. 끈 반이면 on이 거짓.
  // **학생은 이 반에 들어온 날부터 셉니다**(내 소속 문서의 joinedAt — 반을 미리 만들어 둔 반에 나중에 들어와도
  // 그 사이의 날을 세지 않게, lib/petCare.js의 careRulesFor). 선생님 화면은 학생마다의 때를 명단(roster)이 넘깁니다.
  const myJoinedAt = admin ? null : memberships.find((m) => m.classId === classId)?.joinedAt ?? null;
  const petFeedKey = JSON.stringify(petCareRules(currentClass, myJoinedAt));
  const petFeed = useMemo(() => JSON.parse(petFeedKey), [petFeedKey]);

  // 활동 목록 — 책방을 끈 반의 학생은 받지 않습니다(그릴 자리가 없음 · 반 문서를 받기 전에는 켜진 것으로 보고 받기 시작함).
  useEffect(() => {
    if (booksHidden) { setActivities([]); return undefined; }
    return subscribeBookActivities(classId, setActivities);
  }, [classId, booksHidden]);

  // 책 광장의 '모두 공개'(선생님 결정 — 광장을 켠 반에서는 그 반에서 쓴 독서 발자국 · 한 권의 책이 모두 반 친구에게 보임).
  // 공유 사본은 학생이 저장할 때마다 맞춰지므로, **광장을 켜기 전에 쓴 글**은 그대로 두면 그 학생이 다시 저장할 때까지
  // 광장에 없습니다. 그래서 광장을 켠 반인데 그 반의 사본이 아직 통째로 맞춰지지 않았으면(반 문서의 plazaSynced —
  // lib/reading.js의 plazaNeedsSync) 서버에 한 번 맞춰 달라고 부탁합니다. 그 반의 학생 · 선생님 누구의 화면이든
  // 책방을 열면 부탁하고, 여럿이 함께 부탁해도 서버는 한 번만 맞춥니다(끝나면 반 문서의 표시가 바뀌어 더 부탁하지 않음).
  // 다른 화면이 맞추는 중이라는 답(synced: false)이나 오류를 받으면 40초 뒤에 한 번 더 부탁합니다 — 맞추던 서버가
  // 도중에 끊겼을 때 이어 가게(반마다 이 화면에서 세 번까지 · 그 뒤로는 다음에 책방을 열 때).
  // 광장의 자료 함수는 광장을 켠 반에서만 내려받습니다(무대와 같은 까닭). 체험반은 사본을 그 자리에서 셈해 맞출 것이 없습니다.
  const plazaSyncTries = useRef(new Map());
  const plazaStale = isFirebaseConfigured && plazaNeedsSync(currentClass);
  useEffect(() => {
    if (!plazaStale || !classId || !myUid) return undefined;
    const tries = plazaSyncTries.current;
    let alive = true;
    let timer = null;
    const ask = () => {
      const count = tries.get(classId) || 0;
      if (!alive || count >= PLAZA_SYNC_TRIES) return;
      tries.set(classId, count + 1);
      const again = () => { if (alive) timer = setTimeout(ask, PLAZA_SYNC_RETRY_MS); };
      import("@/lib/data/plaza")
        .then((plaza) => plaza.syncPlazaClass(classId))
        .then((result) => { if (result?.synced !== true) again(); })
        .catch(again);
    };
    ask();
    return () => { alive = false; clearTimeout(timer); };
  }, [plazaStale, classId, myUid]);

  useEffect(() => {
    if (!admin || !classId) {
      setBaseGroupAssignment(null);
      return;
    }
    return subscribeStudyGroupAssignment(classId, setBaseGroupAssignment);
  }, [admin, classId]);

  useEffect(() => {
    if (!admin || !classId) { setSeatLayout(null); return; }
    return subscribeStudySeatLayout(classId, "default", setSeatLayout);
  }, [admin, classId]);

  // 왼쪽 '오늘' 패널 — 오늘 이 반이 어떻게 움직였는지(출석·성찰·과일)를
  // 활동을 하는 동안에도 볼 수 있게 놓습니다. 출석은 아래에서 구독합니다.

  // 학생: 내 과일 수 — 과일 바구니 창을 열었을 때, 그리고 펫 먹이를 켠 반의 책 나눔을 연 동안(펫에게 줄 과일 —
  // 문서 1건. 상단바의 과일 뱃지가 같은 질의를 이미 듣고 있어 읽기가 늘지 않습니다).
  const needMyFruit = fruitBasketOpen || (readingOpen && petFeed.on);
  useEffect(() => {
    if (admin || !needMyFruit || !classId || !myUid) return;
    return subscribeMyClassRewardCount(classId, myUid, (n) => setMyFruit(n ?? 0));
  }, [admin, needMyFruit, classId, myUid]);

  // 이 반의 과일 **누적 총계** — 자리표를 눌러 뜨는 '과일 주기' 창이 씁니다.
  // 여기를 안 받고 있어서, 책방에서는 그 창의 '누적'이 늘 0으로 보이고
  // '−1' 단추가 영영 꺼져 있었습니다(0개면 뺄 것이 없다고 판단하므로).
  // 자리 칸의 🍊 뱃지는 rewardEvents에서 따로 세는 **오늘치**라 멀쩡했고,
  // 그래서 '뱃지는 4인데 누적은 0'이 되었습니다. 공부방과 같게 맞춥니다.
  // 이 값을 쓰는 '멋진 순간' 패널이 교사 전용이라 교사만 받습니다 —
  // 학생 쉰 명이 저마다 리스너를 하나씩 더 여는 것을 피합니다(출석 기록과
  // 같은 기준). 규칙상 학생도 제 반은 읽을 수 있지만 쓸 데가 없습니다.
  const [rewards, setRewards] = useState([]);
  useEffect(() => {
    if (!admin || !classId) { setRewards([]); return; }
    return subscribeClassRewards(classId, setRewards);
  }, [admin, classId]);


  // 교사: 모둠 구성·자리표용 반 학생 명단 — 소속 × 디렉터리(실명) × 과일 누적,
  // 학번순(lib/roster.js). 과일 누적(`count`)이 없으면 '과일 주기' 창이 '−1'을
  // 잠급니다(위 rewards 주석).
  // 학생 프로필은 이 반 학생 것만 받습니다(useClassRoster — users를 통째로 받지 않음).
  const { roster, profiles: rosterProfiles } = useClassRoster(classId, { enabled: admin, rewards });

  // 오늘 출석한 학생 — 공부방과 같은 기준입니다(app/study/page.js).
  // 출석을 아직 시작하지도, 기록이 하나도 남지도 않았으면 null을 주어 자리를
  // 모두 '확인 전(회색)'으로 둡니다. 출석을 열자마자 반 전체가 결석으로
  // 물드는 일이 없도록, 출석 중이면 기록이 없어도 색을 나눠 줍니다.
  const todayKey = todayDateKey();
  const attendanceOpenToday =
    !!currentClass?.attendanceOpen && currentClass?.attendanceOpenDate === todayKey;
  // 오늘 선생님이 교실의 칠판에서 출석을 확인한 반 — 그런 날에는 제자리에 앉아 있어야만 출석이라(선생님 결정),
  // 머리말의 '출석하기' 단추를 그리지 않습니다(교실을 나간 학생에게는 출석이 보이지 않게 · 이미 출석한 학생의
  // '✓ 출석 완료'도 함께 — 교실의 내 책상과 '내 출석부'에서 봅니다). '출석 관리' 창으로만 출석을 받은 날과
  // 교실을 끈 반은 지금까지처럼 단추로 출석합니다. 규칙은 그대로입니다 — 가리는 것은 화면입니다.
  const classroomRollDay = classroomRollToday(currentClass, todayKey);

  // 출석 기록 — **늘 받는 것은 오늘 것뿐**입니다(교사: 그날 반 전체 · 학생: 그날 제 것 한 건).
  // 오늘 출석 · 자리표 · '출석하기' 단추가 쓰는 것이 그것뿐이라서요.
  // 한때 화면이 뜰 때마다 학기 전체(학생 수 × 수업일 — 학기 말이면 수천 건)를 받았습니다.
  useEffect(() => {
    if (!classId || !myUid) { setTodayRecords([]); return; }
    if (admin) return subscribeClassAttendanceOn(classId, todayKey, setTodayRecords);
    return subscribeMyAttendanceOn(classId, myUid, todayKey, setTodayRecords);
  }, [admin, classId, myUid, todayKey]);
  // 학기 전체 — '출석 관리'(교사) · '내 출석부'(학생) 창을 연 동안만(달력 · 지난 날 · 내려받기).
  // 첫 답이 오기 전에는 오늘 것으로 그립니다(창의 첫 화면이 오늘이라 비어 보이지 않게).
  useEffect(() => {
    setAllAttendanceRecords(null);
    if (!attendanceOpen || !classId || !myUid) return;
    if (admin) return subscribeClassStudyAttendance(classId, setAllAttendanceRecords);
    return subscribeMyStudyAttendance(classId, myUid, setAllAttendanceRecords);
  }, [attendanceOpen, admin, classId, myUid]);

  const todayPresentUids = useMemo(() => {
    if (!admin) return null;
    const todays = todayRecords.filter((r) => r.date === todayKey);
    if (!attendanceOpenToday && todays.length === 0) return null;
    return new Set(todays.map((r) => r.uid).filter(Boolean));
  }, [admin, todayRecords, todayKey, attendanceOpenToday]);

  const attendedToday = !admin && todayRecords.some((r) => r.date === todayKey);

  // ── 떠 있는 동그라미에서 온 바로가기 (?open=attendance|fruit|classes) ──
  // 처리 뒤 `open`만 지웁니다(이전 바로가기 주소도 남겨 두지 않습니다).
  const openParam = searchParams.get("open");
  useEffect(() => {
    if (!openParam) return;
    if (openParam === "attendance") setAttendanceOpen(true);
    else if (openParam === "fruit") setFruitBasketOpen(true);
    else if (openParam === "classes" && admin) setClassManagerOpen(true);
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete("open");
    const qs = rest.toString();
    router.replace(qs ? `/books?${qs}` : "/books");
  }, [openParam, admin, searchParams, router]);

  // '반 관리하기'에서 새 반을 만들거나 보관된 반을 보면 그 반으로 옮깁니다.
  function handleClassCreated(newClassId) {
    setTeacherClassId(newClassId);
    setSelectedClassId(newClassId);
    setClassManagerOpen(false);
  }
  function handleViewArchivedClass(id) {
    setTeacherClassId(id);
    setClassManagerOpen(false);
    goToList();
  }
  // 자리 배정·모둠 설정 — '반 관리하기' 창에서 엽니다. 닫으면 그 창으로 돌아갑니다.
  // 교실(책 광장)의 '자리표에 없는 학생' 알림에서 열었을 때는 닫으면 교실로 그대로 돌아갑니다(seatSetupAlone).
  function openSeatSetup() {
    seatSetupAlone.current = false;
    setClassManagerOpen(false);
    setSeatSetupOpen(true);
  }
  function openSeatSetupAlone() {
    seatSetupAlone.current = true;
    setClassManagerOpen(false);
    setSeatSetupOpen(true);
  }
  function closeSeatSetup() {
    setSeatSetupOpen(false);
    if (seatSetupAlone.current) { seatSetupAlone.current = false; return; }
    setClassManagerOpen(true);
  }

  // [교사] 출석 시작/종료 — 학생의 '출석하기' 단추를 켜고 끕니다.
  async function handleStartAttendance() {
    if (!classId || attendanceBusy) return;
    setAttendanceBusy(true);
    try {
      await startClassAttendance(classId);
      setToast("출석을 시작했어요. 학생들이 출석할 수 있어요.");
    } finally {
      setAttendanceBusy(false);
    }
  }
  async function handleStopAttendance() {
    if (!classId || attendanceBusy) return;
    setAttendanceBusy(true);
    try {
      await stopClassAttendance(classId);
      setToast("출석을 종료했어요.");
    } finally {
      setAttendanceBusy(false);
    }
  }
  // [교사] 출결 수정 — 실패는 출석 관리 창이 그 자리에서 알립니다.
  async function handleSetAttendance(student, date, present) {
    if (!classId || !user) return;
    await setStudyAttendanceByTeacher(classId, student, date, present, user);
  }
  // [학생] 출석하기 — 선생님이 오늘 출석을 열었을 때만 섭니다(칠판에서 출석을 확인한 날에는 서지 않음 — 위).
  async function handleAttendance() {
    if (!classId || !user || attending || admin || attendedToday || !attendanceOpenToday || classroomRollDay) return;
    setAttending(true);
    try {
      await markStudyAttendance(classId, user, todayKey);
      setToast("오늘 출석을 기록했어요.");
    } finally {
      setAttending(false);
    }
  }

  // ── 교실(책 광장의 둘째 방 — 관리자 설정의 '교실') ──
  // 출석 · 자리표의 화면과 규칙은 그대로이고, 교실은 그 자료를 읽고 같은 기록을 남기기만 합니다
  // (무대 components/reading/ReadingPlaza.jsx · 셈 lib/readingClassroom.js).
  // [교사] 칠판의 '출석시작' — 오늘 출석을 열면서 '확인한 때'를 새로 적습니다. 그 순간 제자리에 앉아 있던 학생의
  // 화면이 스스로 출석을 남깁니다(이미 열려 있을 때 다시 누르면 한 번 더 확인).
  async function handleClassroomRollCall() {
    if (!classId || !admin || attendanceBusy) return;
    setAttendanceBusy(true);
    try {
      await callClassroomRoll(classId, todayKey);
      setToast(attendanceOpenToday ? "출석을 한 번 더 확인했어요. 지금 자리에 앉아 있는 학생이 출석으로 확인돼요."
        : "출석을 시작했어요. 지금 자리에 앉아 있는 학생이 출석으로 확인돼요.");
    } catch {
      setToast("출석을 시작하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setAttendanceBusy(false);
    }
  }
  // [학생] 선생님이 출석을 확인한 순간 제자리에 앉아 있었습니다 — '출석하기' 단추와 같은 기록을 남깁니다.
  async function handleClassroomAttend() {
    if (!classId || !user || admin || attending || attendedToday || !attendanceOpenToday) return;
    setAttending(true);
    try {
      await markStudyAttendance(classId, user, todayKey);
      setToast("자리에 앉아 있어서 오늘 출석이 확인됐어요.");
    } catch {
      setToast("출석을 남기지 못했어요. 선생님께 다시 확인을 부탁해 주세요.");
    } finally {
      setAttending(false);
    }
  }
  // [교사] 맵 위의 '모두 교실로 · 모두 광장으로'(선생님 요청) — 반 문서에 '어느 방으로 · 보낸 때 · 셀 시간(10초)'을
  // 적습니다. 반의 모든 화면(학생 · 선생님 자신)이 그 값이 바뀌는 것을 보고 **알림과 10초 카운트다운을 띄운 뒤** 그 방으로
  // 옮겨 갑니다 — 다른 화면에 있던 학생도 책 광장 탭으로 데려옵니다(셈 lib/classroomMove.js · 상태
  // lib/classroomMoveStore.js · 띠 ClassMoveBanner · 무대 ReadingPlaza). 출석 확인과 같은 길이라 규칙을 새로 열지
  // 않습니다(반 문서는 담당 교사가 고침). 지금까지 본 '보낸 때'를 함께 넘겨, 이 기기의 시계가 늦어도 새 신호가 늘 더
  // 큰 값이 되게 합니다. 세는 중에는 다시 보내지 않습니다(거두는 길은 알림 띠의 '취소').
  async function handleClassroomMoveAll(to) {
    if (!classId || !admin || classMove.pending) return;
    try {
      await moveClassroomAll(classId, to, Math.max(Number(currentClass?.classroomMoveAt) || 0, classMove.seen ?? 0));
    } catch {
      // 적지 못했습니다 — 이 화면이 먼저 세기 시작한 것을 걷습니다(아무에게도 닿지 않은 신호로 선생님만 옮겨 가지 않게)
      abandonClassroomMove(classId);
      setToast("모두 옮기지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  }
  // 책 광장의 이름 표시 · 함께 읽기 범위(lib/reading.js — 관리자 설정의 '책 광장'). 익명이면 학생은 서버가 건넨 별명만 보고,
  // 선생님은 '모든 반 함께'일 때 함께 읽는 반들(group — 둘 이상일 때만)을 모아 봅니다. 학생은 선생님의 다른 반을 모릅니다(null).
  const plazaAnonHere = plazaAnon(currentClass);
  const plazaScopeHere = plazaScope(currentClass);
  const plazaShare = useMemo(() => {
    const group = admin && plazaAnonHere && plazaScopeHere === "all"
      ? plazaShareGroup(currentClass, myClassesAll).map((c) => ({ id: c.id, name: c.name || "" })) : [];
    return { anon: plazaAnonHere, scope: plazaScopeHere, group: group.length > 1 ? group : null };
  }, [admin, plazaAnonHere, plazaScopeHere, currentClass, myClassesAll]);
  // 무대에 넘기는 묶음 — 교실을 끈 반은 on: false(광장만).
  const classroomProps = {
    on: classroomOn(currentClass),
    openToday: attendanceOpenToday,
    attended: attendedToday,
    presentUids: todayPresentUids,
    rollCall: currentClass?.classroomCallAt ?? null,
    // 모두 이동 — 무대에는 **다 센 뒤에 내놓인 신호**만 넘깁니다(세는 동안은 아무도 안 옮김).
    //   moveTick  이 화면이 지켜보는 동안 온 신호면 그것을 내놓은 때(무대가 막 섰어도 시계를 보지 않고 따름), 아니면 0
    //   moveWaiting  세는 중인가([선생님] 맵 위의 단추를 잠시 쉬게 함)
    moveTo: moveShown?.to ?? null,
    moveAt: moveShown?.at ?? null,
    moveTick: moveShown?.live ? moveShown.tick : 0,
    moveWaiting: !!classMove.pending,
    roster: admin ? roster : null,
    seatLayout: admin ? seatLayout : null,
    onAttend: handleClassroomAttend,
    onRollCall: handleClassroomRollCall,
    onStop: handleStopAttendance,
    onSeatSetup: admin ? openSeatSetupAlone : null,
    onMoveAll: admin ? handleClassroomMoveAll : null,
  };

  // 과일 주기 — 이름표를 함께 넘겨 자리표·이력에 누구인지 남게 합니다.
  function awardReward(uid, count, delta = null) {
    const d = rosterProfiles.find((x) => x.uid === uid);
    const identity = d
      ? { name: d.realName || d.studentId || d.displayName || "", emoji: d.emoji || "🙂" }
      : null;
  // delta가 함께 오면(＋1·−1 단추) **서버에서 더합니다.** 화면에 보이는
  // 개수는 방금 누른 값이 아직 안 돌아왔을 수 있어, 그걸로 만든 절대값을
  // 보내면 빨리 두 번 누를 때 두 번째가 같은 값이 되어 묻힙니다
  // (addStudentReward는 트랜잭션 안에서 읽은 값에 더합니다).
  // delta가 없는 자리(개수를 직접 맞추는 곳)는 지금까지대로 절대값입니다.
    if (delta) return addStudentReward(classId, uid, delta, identity);
    return setStudentReward(classId, uid, count, identity);
  }

  // 활동을 열어둔 채 목록이 갱신되면 최신 문서로 맞춰줍니다(주제 수정·잠금 반영).
  // 지운 활동은 열려 있어도 더 보여 주지 않습니다 — 다른 기기에서 지웠거나
  // 휴지통에 있는 것을 주소로 바로 열었을 때도 마찬가지입니다.
  // 책방을 끈 반의 학생에게는 활동을 열지 않습니다(주소로 와도 — 아래 목록 자리의 안내가 까닭을 말함).
  const activeActivity = openActivityId && !booksHidden
    ? activities.find((a) => a.id === openActivityId && !a.deleted) ?? null
    : null;
  const activeClassId = activeActivity?.classId ?? classId;
  const activeClassName = classes.find((c) => c.id === activeClassId)?.name ?? "";
  // 목록에 늘어놓을 활동 — 종류를 섞어 만든 차례로 놓습니다(오래된 것이 앞).
  // 최신 것을 앞에 두면 활동을 하나 만들 때마다 목록이 통째로 한 칸씩 밀려,
  // 어제 열던 활동이 매번 다른 자리에 있게 됩니다. 수업이 흘러온 차례가
  // 그대로 보이는 편이 찾기 쉽습니다.
  // (구독이 이미 이 차례로 넘겨주지만, 데모 모드와 옛 문서까지 확실히 하려고
  //  여기서 한 번 더 세웁니다 — 목록의 순서가 이 값에 달려 있습니다.)
  const sortedActivities = useMemo(
    () => activities.slice().sort((a, b) => activitySortKey(a) - activitySortKey(b)),
    [activities]
  );
  // 지운 활동은 목록에서 빠지고 휴지통으로 갑니다. 같은 구독을 나누기만
  // 하므로 읽기가 늘지 않습니다(조건을 붙여 따로 질의하면 복합 색인 필요).
  const liveActivities = useMemo(
    () => sortedActivities.filter((a) => !a.deleted),
    [sortedActivities]
  );
  const trashedActivities = useMemo(
    () => sortedActivities.filter((a) => a.deleted),
    [sortedActivities]
  );

  // 개인 활동(곁텍스트 읽기·RAFT·KWLS·마인드맵)은 모둠이 없어 화면 흐름이 따로입니다.
  const isParatext = activeActivity?.type === "paratext";
  const isRaft = activeActivity?.type === "raft";
  const isKwls = activeActivity?.type === "kwls";
  const isMindmap = activeActivity?.type === "mindmap";
  // '내 생각은요...' — 반 전체가 한 판을 함께 씁니다(모둠 없음). 교사·학생이
  // 같은 화면이라 분기가 하나입니다.
  const isOpinion = activeActivity?.type === "opinion";
  // 여섯 개의 해시태그 — 학생마다 한 장(모둠 없음). 교사는 두 칸 화면.
  const isHashtag = activeActivity?.type === "hashtag";
  // 물음표로 책 읽기 — 학생마다 한 장(entries/{uid}), KWLS와 같은 개인 활동
  const isQmark = activeActivity?.type === "qmark";
  // 가로세로 낱말 퀴즈 — 닿소리의 판(모둠)을 베껴 온 활동이라 모둠 구독은 그대로 겁니다
  const isCrossword = activeActivity?.type === "crossword";
  // 낱말 빙고 — 가로세로처럼 판(모둠) 문서를 갖는 활동이라 모둠 구독을 그대로 겁니다
  const isBingo = activeActivity?.type === "bingo";
  // 브레인 라이팅 — 늘 모둠 활동이지만 모둠은 화면이 스스로 구독합니다
  const isBrainwrite = activeActivity?.type === "brainwrite";
  const isSolo = isParatext || isRaft || isKwls || isMindmap || isOpinion || isHashtag || isQmark || isBrainwrite;

  // 연 활동의 모둠 — 학생이 '내 판'으로 바로 들어가려면 내 모둠을 알아야 합니다.
  // 활동 문서는 고칠 때마다 새 객체로 오므로 id로만 다시 구독합니다.
  const activeActivityId = activeActivity?.id ?? null;
  useEffect(() => {
    if (!activeActivityId || isSolo) { setOpenGroups([]); return; }
    return subscribeBookGroups(activeActivityId, setOpenGroups);
  }, [activeActivityId, isSolo]);

  const myGroupId = useMemo(
    () => openGroups.find((g) => (g.memberUids ?? []).includes(user?.uid))?.id ?? null,
    [openGroups, user?.uid]
  );

  // 학생은 활동을 열면 자기 판으로 바로 갑니다. 아직 모둠이 없으면(자유 구성
  // 이거나 교사가 아직 배정 전이면) 모둠 목록을 보여 줘 고르거나 기다리게 합니다.
  const studentCanvasGroupId = !admin && activeActivity ? myGroupId : null;

  // 가로세로 낱말 퀴즈의 재료로 고를 닿소리 채우기(만들기 창) — 받아 둔 목록에서
  // 거릅니다(읽기 0). 만든 차례라 끝이 가장 최근 것입니다.
  const consonantActivities = useMemo(
    () => liveActivities.filter((a) => a.type === "consonant"),
    [liveActivities]
  );

  async function handleCreate(form) {
    // soloMembers — '개별 활동'으로 만들 때 학생마다 판을 하나씩 깔기 위한
    // 반 명단입니다(다른 방식에서는 쓰이지 않습니다).
    await addBookActivity(user, {
      classId,
      ...form,
      baseGroups: baseGroupAssignment?.groups ?? [],
      soloMembers: roster,
    });
    setCreatingType(null);
    setToast("활동을 만들었어요.");
  }

  async function handleDelete() {
    const target = confirmDelete;
    setConfirmDelete(null);
    await deleteBookActivity(target.id);
    if (openActivityId === target.id) goToList();
    setToast("휴지통으로 옮겼어요. 휴지통에서 되돌릴 수 있어요.");
  }

  async function handleRestore(activity) {
    await restoreBookActivity(activity.id);
    setToast("활동을 되돌렸어요.");
  }

  // 완전 삭제 — 여기부터는 되돌릴 수 없습니다.
  async function handlePurge() {
    const target = confirmPurge;
    setConfirmPurge(null);
    await purgeBookActivity(target.id);
    setToast("완전히 삭제했어요.");
  }

  // 휴지통 비우기 — 한 번에 다 지웁니다. 한 건씩 지우는 것과 같은 일이지만
  // 학기말에 스무 개를 하나씩 확인하며 지우는 일을 없앱니다.
  //
  // **한 건씩 차례로** 지웁니다(Promise.all이 아니라 for). 활동 하나를 지우는
  // 것이 하위 컬렉션(모둠·낱말·기록)까지 훑는 일이라, 스무 개를 한꺼번에
  // 던지면 쓰기가 한 순간에 몰립니다. 중간에 하나가 실패해도 앞의 것은
  // 지워진 채로 남으므로, 무엇까지 지웠는지 알림에 적습니다.
  async function handleEmptyTrash() {
    if (emptying) return;
    const list = trashedActivities;
    setConfirmEmpty(false);
    setEmptying(true);
    let done = 0;
    try {
      for (const a of list) {
        await purgeBookActivity(a.id);
        done += 1;
      }
      setToast(`휴지통을 비웠어요. ${done}개를 완전히 삭제했습니다.`);
    } catch (e) {
      console.warn("[책방] 휴지통 비우기 중 멈췄어요:", e?.code, e?.message);
      setToast(`${done}개를 지운 뒤 멈췄어요. 남은 것은 다시 시도해 주세요.`);
    } finally {
      setEmptying(false);
    }
  }

  // 활동 화면의 반 표시 — 목록 머리말의 반 고르개를 그대로 씁니다.
  // 예전에는 반 이름 배지 하나뿐이라, 다른 반의 활동을 보려면 '← 활동 목록'
  // 으로 나갔다가 거기서 반을 고쳐야 했습니다. 활동을 보다가 옆 반으로
  // 넘어가는 일이 수업 중에 잦습니다.
  // **반을 바꾸면 그 반의 활동 목록으로 갑니다** — 지금 연 활동은 이 반의
  // 것이라, 반만 바꾸고 화면을 그대로 두면 남의 반 활동을 보게 됩니다.
  // 고를 것이 하나뿐이면(학생 대부분·반이 하나인 교사) 지금까지처럼 이름
  // 배지입니다 — 한 줄짜리 고르개는 누를 것이 없는데 눌러 보게 만듭니다.
  const pickableClasses = admin
    ? myClasses
    : classes.filter((c) => membershipIds.includes(c.id));
  // 체험용 샘플 반 — 실제 반을 쓰는 교사·관리자에게만 보입니다(학생 X).
  // 고르면 이 탭을 데모 자료로 새로 엽니다(lib/sampleClass.js). 들어가는 길은 프로필 메뉴의 '체험용 샘플 반 열기'와
  // 활동 화면의 반 고르개 — 한때 책방 화면 위에 섰던 안내 띠는 걷었습니다(선생님 요청 · 2026년 11월 — 실제로 쓰는
  // 화면과 같게 보이도록. 되살리지 마세요).
  const showSampleEntry = isFirebaseConfigured && canUseSampleClass(user);
  const classPicker =
    pickableClasses.length > 1 ? (
      <select
        className="study-class-select book-class-pick"
        value={activeClassId ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          if (id === SAMPLE_CLASS_PICK) { enterSampleClass(); return; }
          if (admin) setTeacherClassId(id);
          setSelectedClassId(id);
          goToList();
        }}
        title="반을 바꾸면 그 반의 활동 목록으로 갑니다"
        aria-label="반 고르기"
      >
        {pickableClasses.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
        {showSampleEntry && <option value={SAMPLE_CLASS_PICK}>🧪 체험용 샘플 반 (저장 안 됨)</option>}
      </select>
    ) : activeClassName ? (
      <span className="book-group-class">{activeClassName}</span>
    ) : null;

  // 학생 책 나눔에서는 반 이름(여러 반이면 반 고르개)과 '출석하기'가 머리말이 아니라 소개 카드 안에 섭니다(ReadingHub의 classControls).
  // 반을 바꾸면 책 나눔이 그 반 것으로 새로 그려져(key) 고르개도 새로 생기며 초점을 잃으므로, 바꾼 직후 새 고르개로 초점을 돌려줍니다
  // (키보드 화살표로 반을 넘기는 학생 — 윈도의 닫힌 고르개는 화살표 한 번마다 바뀜).
  const studentClassSelectRef = useRef(null);
  const refocusClassSelectRef = useRef(false);
  useEffect(() => {
    if (!refocusClassSelectRef.current) return;
    refocusClassSelectRef.current = false;
    studentClassSelectRef.current?.focus({ preventScroll: true });
  }, [classId]);

  const pageClassControls = (
    <>
      {admin && myClasses.length > 0 && (
        <select
          className="study-class-select"
          aria-label="반 고르기"
          value={classId ?? ""}
          onChange={(e) => {
            setTeacherClassId(e.target.value);
            setSelectedClassId(e.target.value);
          }}
        >
          {myClasses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      )}
      {/* 학생이 여러 반에 속해 있으면 직접 고를 수 있게 (한 반이면 이름만) */}
      {!admin && membershipIds.length > 1 ? (
        <select
          ref={studentClassSelectRef}
          className="study-class-select"
          aria-label="반 고르기"
          value={classId ?? ""}
          onChange={(e) => {
            if (e.target.value !== classId) refocusClassSelectRef.current = true;
            setSelectedClassId(e.target.value);
          }}
        >
          {membershipIds.map((cid) => (
            <option key={cid} value={cid}>
              {classes.find((c) => c.id === cid)?.name ?? "우리 반"}
            </option>
          ))}
        </select>
      ) : (
        !admin && currentClass && (
          <span className="books-class-name">{currentClass.name}</span>
        )
      )}
      {admin && (
        <button className="btn-ghost" onClick={() => setClassManagerOpen(true)}>
          반 관리하기
        </button>
      )}
      {admin && currentClass && !currentClass.archived && (
        <button className="btn-ghost" onClick={() => setAttendanceOpen(true)}>
          출석 관리
        </button>
      )}
      {/* 학생 — 선생님이 오늘 출석을 열었을 때만 섭니다. 칠판에서 출석을 확인한 날에는 서지 않습니다
          (제자리에 앉아 있어야만 출석 — 선생님 결정) */}
      {!admin && classId && attendanceOpenToday && !classroomRollDay && (
        <button
          className="btn-primary books-attend-btn"
          onClick={handleAttendance}
          disabled={attending || attendedToday}
        >
          {attendedToday ? "✓ 출석 완료" : attending ? "출석하는 중…" : "출석하기"}
        </button>
      )}
    </>
  );
  // 책방 · 리더보드 · 관리자 설정의 머리말. 책 나눔은 이 머리말을 쓰지 않습니다 — 선생님은 반 고르개 줄(아래), 학생은 머리말 없이
  // 소개 카드 안에 반 이름 · '출석하기'(선생님 요청 · 2026년 11월 — '책 나눔' 제목은 상단바의 '책 나눔'이 말함).
  const pageHeading = (
    <div className="books-head-main">
      <h1>
        {settingsOpen ? <IconSettings size={26} /> : leaderboardOpen ? <IconTrophy size={26} /> : <IconBook size={26} />} {settingsOpen ? "관리자 설정" : leaderboardOpen ? "리더보드" : "책방"}
      </h1>
      {pageClassControls}
    </div>
  );
  const teacherReadingHeading = (
    <div className="books-head-main">
      <h1><IconBook size={26} /> 책 나눔</h1>
      {currentClass && <span className="books-class-name">{currentClass.name}</span>}
    </div>
  );

  // ── 학생 소속을 아직 확인하는 중 — 입장 화면도 본문도 아직 그리지 않습니다.
  //    (AuthGate의 로그인 대기 화면과 같은 모습이라, 학생 눈에는 스피너
  //     하나가 이어지다 제 화면이 뜨는 것으로 보입니다) ──
  // 학생은 반 문서의 첫 답도 기다립니다 — 책방을 끈 반인지 알아야 활동 목록 · 책 나눔 가운데 무엇을 세울지 정합니다.
  if (!admin && user && (!membershipsLoaded || !classesLoaded)) {
    return (
      <div className="board-shell">
        {/* 반을 아직 모르는 동안은 '책방' 단추를 세우지 않습니다 — 꺼 둔 반에서 섰다 사라지지 않게(책 나눔 단추와 같이 반을 받은 뒤 섬) */}
        <TopNav key={myUid} active="books" booksOn={false} />
        <div className="auth-gate auth-gate--inline" role="status" aria-live="polite">
          <span className="auth-gate-spinner" aria-hidden="true" />
          <span className="sr-only">반 정보를 불러오는 중</span>
        </div>
      </div>
    );
  }

  // ── 학생인데 아직 반에 안 들어왔으면 참여 코드부터 ──
  //    소속 답이 온 뒤에만 판단합니다 — 그 전에는 '소속 없음'이 아닙니다.
  if (!admin && user && membershipIds.length === 0) {
    return (
      <div className="board-shell">
        <TopNav key={myUid} active="books" />
        <ClassEntry />
      </div>
    );
  }

  return (
    <div className="board-shell">
      <TopNav key={myUid} active="books" growthEnabled={growthEnabled} rankingOn={rankingOn} readingOpen={readingOpen} leaderboardOpen={leaderboardOpen} settingsOpen={settingsOpen} booksOn={booksOn} />
      {!isFirebaseConfigured && <aside className="demo-classroom-notice" aria-label="체험 데이터 안내">
        <div><strong>책이을 체험반 · 학생 15명</strong><span>11가지 독서 활동과 학생별 책꽂이의 책 1~2권이 준비되어 있어요. 상단에서 체험 학생을 골라 볼 수 있어요.</span>
          <small>{sampleMode
            ? "모두 가상의 기록입니다. 이 체험용 샘플 반에서 한 일은 어디에도 저장되지 않고, 새로고침하면 처음으로 돌아가요. 상단의 '샘플 반 나가기'로 실제 반에 돌아갑니다."
            : "모두 가상의 기록입니다. 활동·독서 기록을 수정한 내용은 새로고침하면 샘플로 돌아가고, 반 설정은 유지됩니다."}</small></div>
        <button type="button" className="btn-ghost" onClick={() => {
          setRoleOverride("admin");
          setTeacherClassId(DEMO_CLASS_ID);
          setSelectedClassId(DEMO_CLASS_ID);
          goToList();
        }}>교사로 체험반 열기</button>
      </aside>}

      {/* 본문 + 오른쪽 '멋진 순간' 패널 */}
      <div className="books-body" key={`${classId}:${myUid}`}>
      {/* 여섯 개의 해시태그 — 교사는 두 칸(학생 목록·슬라이드, '수업 시작'으로
          방송), 학생은 제 해시태그 */}
      {isHashtag && admin ? (
        <HashtagBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isHashtag ? (
        <HashtagForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* 내 생각은요... — 교사·학생이 같은 메모판(만질 수 있는 것만 다름) */
      isOpinion ? (
        <OpinionBoard
          activity={activeActivity}
          user={user}
          isTeacher={admin}
          roster={roster}
          className={activeClassName}
          classPicker={admin ? classPicker : null}
          onBack={goToList}
        />
      ) : /* 마인드맵(개인 활동) — 교사는 왼쪽 학생 목록+오른쪽 마인드맵, 학생은 자기 판 */
      isMindmap && admin ? (
        <MindmapBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          onBack={goToList}
        />
      ) : isMindmap ? (
        <MindmapForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* 브레인 라이팅(모둠) — 교사는 모둠 카드 · 컬럼 · 조각 바, 학생은 컬럼 이어 쓰기 */
      isBrainwrite && admin ? (
        <BrainWriteBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          baseGroupAssignment={baseGroupAssignment}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isBrainwrite ? (
        <BrainWriteForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* 물음표로 책 읽기(개인 활동) — 교사는 세 칸 + 칸별 방송, 학생은 두 열 폼 */
      isQmark && admin ? (
        <QmarkBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          onBack={goToList}
        />
      ) : isQmark ? (
        <QmarkForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* KWLS로 성찰하기(개인 활동) — 교사는 학생별 카드+칸별 방송, 학생은 4칸 화면 */
      isKwls && admin ? (
        <KwlsBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          onBack={goToList}
        />
      ) : isKwls ? (
        <KwlsForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* RAFT 글쓰기(개인 활동) — 교사는 학생별 카드+방송, 학생은 4열 화면 */
      isRaft && admin ? (
        <RaftBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          baseGroupAssignment={baseGroupAssignment}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isRaft ? (
        <RaftForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* 곁텍스트 읽기(개인 활동) — 교사는 학생별 카드, 학생은 자기 입력 화면 */
      isParatext && admin ? (
        <ParatextBoard
          activity={activeActivity}
          className={activeClassName}
          classPicker={classPicker}
          classId={activeClassId}
          user={user}
          roster={roster}
          baseGroupAssignment={baseGroupAssignment}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isParatext ? (
        <ParatextForm
          activity={activeActivity}
          user={user}
          onBack={goToList}
        />
      ) : /* 가로세로 낱말 퀴즈 — 교사는 힌트 제출 현황 · 퀴즈 만들기 · 모둠별 풀이,
           학생은 우리 모둠(개별 활동이면 내) 낱말의 힌트 쓰기 · 퀴즈 풀기.
           모둠 활동은 모둠마다 판 하나를 함께, 개별 활동은 1인 판마다 낱말 하나 —
           같은 화면이 activity.groupMode로 말만 바꿉니다 */
      isCrossword && admin ? (
        <CrosswordGroupBoard
          activity={activeActivity}
          classPicker={classPicker}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isCrossword && studentCanvasGroupId ? (
        <CrosswordGroupStudent
          activity={activeActivity}
          groupId={studentCanvasGroupId}
          user={user}
          onBack={goToList}
        />
      ) : /* 낱말 빙고 — 교사는 판별 진행 · 낱말 부르기, 학생은 제 판(모둠 판) 채우기 · 빙고 */
      isBingo && admin ? (
        <BingoBoard
          activity={activeActivity}
          classPicker={classPicker}
          user={user}
          roster={roster}
          presentUids={todayPresentUids}
          attendanceOpen={attendanceOpenToday}
          onBack={goToList}
          onToast={setToast}
        />
      ) : isBingo && studentCanvasGroupId ? (
        <BingoStudent
          activity={activeActivity}
          groupId={studentCanvasGroupId}
          user={user}
          onBack={goToList}
        />
      ) : isBingo ? (
        <main className="canvas-main xw-main">
          <div className="canvas-head">
            <div className="canvas-head-title">
              <strong>낱말 빙고</strong>
              <span>{activeActivity.title}</span>
            </div>
            <div className="canvas-head-pair">
              <button type="button" className="btn-ghost" onClick={goToList}>← 활동 목록</button>
            </div>
          </div>
          <section className="xw-card">
            <p className="xw-empty">
              이 빙고에서 {activeActivity.groupMode === "solo" ? "내 판이" : "들어간 모둠이"} 아직 없어요. 선생님께 말씀해 주세요.
            </p>
          </section>
        </main>
      ) : isCrossword ? (
        <main className="canvas-main xw-main">
          <div className="canvas-head">
            <div className="canvas-head-title">
              <strong>가로세로 낱말퀴즈</strong>
              <span>{activeActivity.title}</span>
            </div>
            <div className="canvas-head-pair">
              <button type="button" className="btn-ghost" onClick={goToList}>← 활동 목록</button>
            </div>
          </div>
          <section className="xw-card">
            <p className="xw-empty">
              이 퀴즈에서 맡은 모둠(판)이 없어요. 퀴즈를 만든 닿소리 채우기에 함께하지 않았다면
              선생님께 말씀해 주세요.
            </p>
          </section>
        </main>
      ) : /* 교사: '전체 보기' — 반 전체 집계. 여기서 학생 화면에 중계할 수 있습니다 */
      admin && allView && activeActivity ? (
        <ConsonantDashboard
          activity={activeActivity}
          classId={activeClassId}
          user={user}
          onClose={() => setBooksView(null)}
          initialView={dashView}
          onViewChange={setDashView}
        />
      ) : /* 학생: 활동을 열면 자기 판으로 바로 */
      studentCanvasGroupId && activeActivity ? (
        <ConsonantCanvas
          activity={activeActivity}
          groupId={studentCanvasGroupId}
          user={user}
          isTeacher={false}
          viewMode="mine"
          onBack={goToList}
        />
      ) : activeActivity ? (
        <BookGroupBoard
          activity={activeActivity}
          className={
            classes.find((c) => c.id === activeActivity.classId)?.name ?? ""
          }
          classPicker={classPicker}
          user={user}
          isTeacher={admin}
          roster={roster}
          baseGroupAssignment={baseGroupAssignment}
          onOpenAll={() => setBooksView("all")}
          onBack={goToList}
          onToast={setToast}
        />
      ) : (
        <main className="books-main">
          {/* 학생 책 나눔에는 이 머리말 줄이 없습니다(선생님 요청 · 2026년 11월) — '책 나눔' 제목은 걷었고(상단바의 '책 나눔'이 말함), 반 이름
              (여러 반이면 반 고르개)과 '출석하기'는 소개 카드 안 통계(독서 레벨) 위에 섭니다(ReadingHub의 classControls). 소개 카드는 교사가
              학생을 볼 때와 같은 모양(통계 · 대표 뱃지 · 캐릭터 · 펫)이고, 한때 카드 안 왼쪽에 서서 카드 높이를 정하던 제목 덩이('책 나눔 · 반
              이름 · 출석하기' 머리줄 + '한 페이지씩…' 문구)는 되살리지 않습니다 — 반 이름 한 줄은 통계 칸의 남는 높이 안에 섭니다. */}
          {readingOpen
            ? admin && <div className="books-head"><div className="books-head-main">{pageClassControls}</div></div>
            : <div className="books-head">{pageHeading}</div>}

          {settingsOpen ? (
            <AdminSettingsPanel classes={myClasses} onToast={setToast} />
          ) : leaderboardOpen ? (
            <ReadingLeaderboard key={`${classId}:${myUid}`} classId={classId} user={user} isTeacher={admin} mapTheme={readingMapThemeOf(currentClass)} characterOn={characterOn} petOn={petOn}
              onOpenLibrary={admin ? (uid) => patchBooksQuery({ area: "reading", student: uid }) : undefined}
              onDisabled={() => patchBooksQuery({ area: null }, { replace: true })} />
          ) : readingOpen && admin ? (
            <TeacherReadingView classId={classId} user={user} roster={roster} ownClasses={myClassesAll}
              introHeading={teacherReadingHeading}
              studentUid={searchParams.get("student")} onPickStudent={(uid) => patchBooksQuery({ student: uid }, { replace: true })} bookSearchOn={bookSearchEnabled(currentClass)}
              plazaOn={plazaOn(currentClass)} hideoutOn={hideoutOn(currentClass)} talkOn={plazaTalkOn(currentClass)} characterOn={characterOn} initialTab={searchParams.get("tab") || "library"} classroom={classroomProps} plazaShare={plazaShare}
              plazaCall={plazaCall} petOn={petOn} petFeed={petFeed} onToast={setToast} onTabChange={syncReadingTab}
              activities={liveActivities} onOpenActivity={goToActivity}
              onDisabled={() => patchBooksQuery({ area: null }, { replace: true })} />
          ) : readingOpen ? (
            <ReadingHub key={`${classId}:${myUid}`} classId={classId} user={user} isTeacher={admin} bookSearchOn={bookSearchEnabled(currentClass)} petOn={petOn}
              petFeed={petFeed} myFruit={myFruit} petPreview={petPreview}
              plazaOn={plazaOn(currentClass)} hideoutOn={hideoutOn(currentClass)} talkOn={plazaTalkOn(currentClass)} characterOn={characterOn} classroom={classroomProps} plazaShare={plazaShare}
              plazaCall={plazaCall} classControls={pageClassControls}
              activities={booksHidden ? [] : liveActivities} onOpenActivity={booksHidden ? undefined : goToActivity} activitiesOn={!booksHidden}
              initialBookId={searchParams.get("book")} initialTab={searchParams.get("tab") || "library"} onTabChange={syncReadingTab}
              onDisabled={() => patchBooksQuery({ area: null }, { replace: true })} />
          ) : admin && myClassesAll.length === 0 ? (
            <div className="empty-note books-first-class">
              <p>아직 만든 반이 없어요. 반을 만들고 참여 코드를 학생들에게 알려 주세요.</p>
              <button className="btn-primary" onClick={() => setClassManagerOpen(true)}>
                ＋ 반 만들기
              </button>
            </div>
          ) : booksHidden ? (
            /* 책방을 끈 반의 학생 — 활동 목록 · 활동 대신 한 장. 책 나눔이 켜진 반은 활동 목록 자리에 책 나눔이 서므로(위 readingOpen)
               여기에 오는 것은 활동 주소로 왔을 때 · 책 나눔도 꺼진 반입니다. 출석하기는 위 머리말에 그대로 섭니다. */
            <section className="books-closed" aria-labelledby="books-closed-title">
              <IconBook size={34} />
              <h2 id="books-closed-title">{openActivityId ? "이 활동은 지금 열 수 없어요" : "지금은 책방이 쉬고 있어요"}</h2>
              <p>
                {openActivityId
                  ? "선생님이 책방을 닫아 두셨어요. 다시 열리면 이어서 할 수 있어요 — 쓴 글은 그대로 남아 있어요."
                  : "선생님이 책방을 다시 열면 이곳에 독서 활동이 보여요."}
              </p>
              {growthEnabled && (
                <button type="button" className="btn-primary" onClick={() => router.push("/books?area=reading")}>
                  책 나눔으로 가기
                </button>
              )}
            </section>
          ) : (
            <>
            {/* 선생님 — 책방을 끈 반(관리자 설정 — 반마다 따로)이면 그 반의 목록 위에 띠 한 줄. 선생님 화면은 그대로라(끈 동안에도
                활동을 미리 준비) 학생에게 안 보인다는 것을 여기서 알립니다. */}
            {admin && !booksOn && (
              <div className="books-closed-banner" role="status">
                <span><strong>이 반은 책방이 꺼져 있어요.</strong> 이 반 학생 화면에는 활동 목록과 활동이 보이지 않아요. 미리 준비해 두고, 관리자 설정에서 이 반을 켜면 학생에게 다시 보여요.</span>
                <button type="button" className="btn-ghost" onClick={() => router.push("/books?area=settings")}>관리자 설정 열기</button>
              </div>
            )}
            <ActivityList
              /* 만들기 단추는 제목 줄이 아니라 목록 오른쪽, 첫 카드와 같은
                 높이에 섭니다 — 공부방의 '＋ 프로젝트 가져오기'와 같은
                 자리입니다. 제목 줄에 함께 두었을 때는 반 고르개·KWLS
                 차트·기록 관리 사이에 섞여 '보는 단추'와 '새로 만드는
                 단추'가 구분되지 않았고, 제목 줄 아래 제 줄에 두었을 때는
                 그 줄만큼 카드가 내려앉았습니다. 종류는 이 창을 열어
                 고릅니다. */
              makeButton={
                admin && classId ? (
                  <button
                    className="btn-primary book-activity-make"
                    onClick={() => setCreatingType("consonant")}
                  >
                    ＋ 독서 활동 만들기
                  </button>
                ) : null
              }
              activities={liveActivities}
              trashed={admin ? trashedActivities : []}
              trashOpen={trashOpen}
              onToggleTrash={() => setTrashOpen((v) => !v)}
              onRestore={handleRestore}
              onPurge={setConfirmPurge}
              onEmptyTrash={() => setConfirmEmpty(true)}
              emptying={emptying}
              isTeacher={admin}
              uid={user?.uid ?? null}
              onOpen={goToActivity}
              onEdit={setEditingActivity}
              onDelete={setConfirmDelete}
              onToggleLock={(activity) =>
                updateBookActivity(activity.id, { locked: !activity.locked })
              }
            />
            </>
          )}
        </main>
      )}

        {/* 오른쪽 '멋진 순간' 패널 — 교사 전용. 공부방의 그것을 그대로 씁니다.
            책방에서 활동을 보다가도 과일을 주고 누가기록을 남기려면 화면을
            옮겨야 했는데, 그 사이에 '지금 이 순간'이 지나갑니다. 자리표·모둠은
            공부방과 같은 문서(seatLayouts/default)라 어디서 옮기든 같습니다.
            보관된 반은 보기 전용이라 내놓지 않습니다(과일 부여는 쓰기). */}
        {admin && classId && currentClass && !currentClass.archived && (
          <StudyRewardPanel
            roster={roster}
            classId={classId}
            seatLayout={seatLayout}
            groupAssignment={baseGroupAssignment}
            presentUids={todayPresentUids}
            attendanceOpen={attendanceOpenToday}
            onAward={awardReward}
            onSaveSeats={(seats) =>
              saveStudySeatLayout(classId, "default", seats, getCurrentUser())
            }
            onSaveGroups={(groups) =>
              saveStudyGroupAssignment(classId, groups, getCurrentUser())
            }
          />
        )}
      </div>


      {creatingType && (
        <BookActivityForm
          initialType={creatingType}
          onSave={handleCreate}
          onClose={() => setCreatingType(null)}
          /* '기본 모둠'을 고르면 몇 개를 가져오는지 그 자리에서 보이게 */
          baseGroupCount={baseGroupAssignment?.groups?.length ?? 0}
          consonantActivities={consonantActivities}
        />
      )}

      {/* 활동 편집 (이름·주제어·도서 정보) — 진행 중인 활동도 됩니다 */}
      {editingActivity && (
        <BookActivityEditModal
          /* 목록이 갱신되면 최신 문서로 다시 찾습니다 — 열어 둔 채 다른
             곳에서 값이 바뀌어도 옛 값을 붙들고 있지 않게 */
          activity={
            activities.find((a) => a.id === editingActivity.id) ?? editingActivity
          }
          onClose={() => setEditingActivity(null)}
          onDone={() => setToast("활동을 저장했어요.")}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          title="활동 삭제"
          preview={confirmDelete.title}
          description={
            "목록에서 감추고 휴지통으로 옮깁니다.\n" +
            "학생 화면에서도 사라지지만 내용은 그대로 남아 있어,\n" +
            "목록 아래 휴지통에서 되돌릴 수 있어요."
          }
          confirmLabel="휴지통으로"
          onConfirm={handleDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}

      {/* 완전 삭제 — 휴지통 안에서만. 여기부터는 되돌릴 수 없습니다. */}
      {confirmPurge && (
        <ConfirmModal
          title="완전 삭제"
          preview={confirmPurge.title}
          description={
            confirmPurge.type === "consonant"
              ? "이 활동의 모둠과 모아둔 단어가 모두 지워집니다.\n되돌릴 수 없습니다."
              : confirmPurge.type === "crossword"
              ? "이 퀴즈의 힌트와 풀이가 모두 지워집니다(닿소리 채우기의 낱말은 그대로).\n되돌릴 수 없습니다."
              : confirmPurge.type === "bingo"
              ? "이 빙고의 판이 모두 지워집니다(닿소리 채우기의 낱말은 그대로).\n되돌릴 수 없습니다."
              : "학생들이 쓴 내용이 모두 지워집니다.\n되돌릴 수 없습니다."
          }
          confirmLabel="완전 삭제"
          danger
          onConfirm={handlePurge}
          onClose={() => setConfirmPurge(null)}
        />
      )}

      {/* 휴지통 비우기 — 한 번에 다 지웁니다. 되묻는 창에 **몇 개인지와
          무엇이 함께 지워지는지**를 밝힙니다. 한 건씩 지울 때는 활동 이름이
          preview에 뜨는데 여기는 여러 개라, 그 자리에 개수를 적습니다. */}
      {confirmEmpty && (
        <ConfirmModal
          title="휴지통 비우기"
          preview={`활동 ${trashedActivities.length}개`}
          description={
            "휴지통에 있는 활동을 모두 완전히 삭제합니다.\n" +
            "학생들이 쓴 내용(모둠 · 낱말 · 기록)도 함께 지워집니다.\n" +
            "되돌릴 수 없습니다."
          }
          confirmLabel={`${trashedActivities.length}개 완전 삭제`}
          danger
          onConfirm={handleEmptyTrash}
          onClose={() => setConfirmEmpty(false)}
        />
      )}

      {classManagerOpen && (
        <ClassManagerModal
          classes={myClassesAll}
          joinCodesMap={joinCodesMap}
          user={getCurrentUser()}
          onClose={() => setClassManagerOpen(false)}
          onCreated={handleClassCreated}
          onViewClass={handleViewArchivedClass}
          onToast={setToast}
          onOpenSeatSetup={openSeatSetup}
          seatSetupDisabled={roster.length === 0}
        />
      )}

      {seatSetupOpen && currentClass && (
        <SeatGroupSetupModal
          roster={roster}
          seatLayout={seatLayout}
          groupAssignment={baseGroupAssignment}
          onSaveSeats={(seats) => saveStudySeatLayout(classId, "default", seats, getCurrentUser())}
          onSaveGroups={(groups) => saveStudyGroupAssignment(classId, groups, getCurrentUser())}
          onClose={closeSeatSetup}
        />
      )}

      {attendanceOpen && currentClass && (
        <StudyAttendanceModal
          key={classId}
          seatLayout={seatLayout}
          isTeacher={admin}
          records={allAttendanceRecords ?? todayRecords}
          roster={admin ? roster : []}
          className={currentClass.name ?? ""}
          attendanceOpenToday={attendanceOpenToday}
          attendanceBusy={attendanceBusy}
          onStartAttendance={admin ? handleStartAttendance : null}
          onStopAttendance={admin ? handleStopAttendance : null}
          onSetAttendance={admin ? handleSetAttendance : null}
          onClose={() => setAttendanceOpen(false)}
        />
      )}

      {/* 과일 바구니 — 학생은 과일을 담아 응모하고, 교사는 합계와 응모 현황을 봅니다 */}
      {fruitBasketOpen && classId && user && fruitBasketOn(currentClass) && (
        <FruitBasketModal
          onClose={() => setFruitBasketOpen(false)}
          classId={classId}
          uid={user.uid}
          isTeacher={admin}
          myFruit={admin ? rewards.find((r) => r.uid === user.uid)?.count ?? 0 : myFruit}
          roster={admin ? roster : []}
        />
      )}

      {toast && <Toast message={toast} onDone={() => setToast("")} />}
    </div>
  );
}

// 활동 목록 — 반의 활동을 종류 섞어 최신순으로 늘어놓습니다.
// 예전에는 '종류 그리드 → 그 종류의 목록' 두 화면이었는데, 가운데 화면이
// 하는 일이 종류를 고르는 것뿐이라 만들기 창의 종류 고르기와 겹쳤습니다.
// 종류는 카드마다 적혀 있으니 목록을 나눌 이유가 없습니다.
// 책이을에는 공부방 프로젝트가 없습니다 — '오늘' 패널에 빈 목록을 넘깁니다(렌더마다 새 [] 대신)

function ActivityList({
  activities,
  isTeacher,
  uid,
  onOpen,
  onEdit,
  onDelete,
  onToggleLock,
  trashed = [],
  trashOpen = false,
  onToggleTrash,
  onRestore,
  onPurge,
  onEmptyTrash,
  emptying = false,
  makeButton = null,
}) {
  return (
    <>
      <div className={`book-activity-top${makeButton ? " has-make" : ""}`}>
      {activities.length === 0 ? (
        <p className="empty-note">
          {isTeacher
            ? "아직 만든 활동이 없어요. ‘＋ 독서 활동 만들기’로 첫 활동을 열어 보세요."
            : "아직 열린 활동이 없어요. 선생님이 활동을 열면 여기에 나타납니다."}
        </p>
      ) : (
        <div className="book-activity-grid">
          {activities.map((a) => (
            <ActivityCard
              key={a.id}
              activity={a}
              isTeacher={isTeacher}
              uid={uid}
              onOpen={() => onOpen(a)}
              onEdit={() => onEdit(a)}
              onDelete={() => onDelete(a)}
              onToggleLock={() => onToggleLock(a)}
            />
          ))}
        </div>
      )}
      {makeButton}
      </div>

      {/* 휴지통 — 지운 활동이 있을 때만 나타납니다. 접어 두는 이유는
          평소에 볼 것이 아니어서이고, 건수를 겉에 적어 두는 이유는
          '지운 게 어디 갔지' 하고 찾아 헤매지 않게 하기 위함입니다. */}
      {isTeacher && trashed.length > 0 && (
        <section className="book-trash">
          {/* 머리줄 — 왼쪽에 펴고 접는 단추, 오른쪽 끝에 '휴지통 비우기'.
              한 건씩 지우는 길(각 줄의 '완전 삭제')은 그대로 두고, 학기말에
              스무 개를 하나씩 확인하며 지우지 않아도 되게 한 줄을 더합니다.
              접혀 있어도 보입니다 — 누르면 되묻는 창이 무엇을 몇 개 지우는지
              먼저 밝히므로, 안 펴 봤다고 잘못 지워지지 않습니다. */}
          <div className="book-trash-head">
            <button
              type="button"
              className="book-trash-toggle"
              onClick={onToggleTrash}
              aria-expanded={trashOpen}
            >
              <span className={`memo-caret${trashOpen ? " open" : ""}`} aria-hidden="true">›</span>
              <IconTrash size={14} /> 휴지통 <em>{trashed.length}</em>
            </button>
            <button
              type="button"
              className="btn-ghost qa-delete book-trash-empty"
              onClick={onEmptyTrash}
              disabled={emptying}
              title="휴지통에 있는 활동을 모두 완전히 삭제합니다"
            >
              {emptying ? "비우는 중…" : "휴지통 비우기"}
            </button>
          </div>

          {trashOpen && (
            <ul className="book-trash-list">
              {trashed.map((a) => (
                <li key={a.id} className="book-trash-item">
                  <span className="book-trash-name">
                    <strong>{a.topic?.trim() || a.title}</strong>
                    <span className="book-trash-meta">
                      {ACTIVITY_KIND_BY_KEY.get(a.type)?.label ?? "독서 활동"}
                      {" · 만든 날 "}
                      {activityDateLabel(a)}
                    </span>
                  </span>
                  <button type="button" className="btn-ghost" onClick={() => onRestore(a)}>
                    되돌리기
                  </button>
                  <button type="button" className="btn-ghost qa-delete" onClick={() => onPurge(a)}>
                    완전 삭제
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

// 활동 카드 — 목록에 한 줄씩
function ActivityCard({ activity, isTeacher, uid, onOpen, onEdit, onDelete, onToggleLock }) {
  // 종류 이름 — 목록에 종류가 섞여 있으므로 카드마다 밝혀야 합니다.
  // (예전에는 종류별 목록이라 화면 머리말에 한 번 적혀 있었습니다)
  const kindLabel = ACTIVITY_KIND_BY_KEY.get(activity.type)?.label ?? "독서 활동";
  // 이 활동에 판(모둠)이 있는가.
  //  · 닿소리 — 늘 있습니다('개별 활동'이면 1인 판을 학생마다 하나씩)
  //  · 곁텍스트·RAFT — 모둠으로 연 것(grouped)만
  //  · KWLS·마인드맵 — 없음
  // 종류만 보고 판정하면 **모둠으로 연 RAFT가 카드에 '개인 활동'으로**
  // 적힙니다(실제로 그랬습니다). 모둠 구독도 안 걸려 '모둠 n개'도 못 셉니다.
  const hasGroups = activity.type === "consonant" || isGroupedActivity(activity) || activity.type === "crossword" || activity.type === "bingo";
  const solo = !hasGroups;
  // 모둠(판) 수 — 문서를 받지 않고 개수만 묻습니다(fetchBookGroupCount — 카드 한 장에 2건 남짓,
  // 이 탭에서 5분 기억). 한때 카드마다 모둠 문서를 통째로 구독해, 개별 활동은 카드 한 장이 학생
  // 수만큼 읽었고 목록은 활동 수만큼 곱해졌습니다. 개인 활동은 모둠이 없어 묻지 않습니다.
  const [groupCount, setGroupCount] = useState(null);
  useEffect(() => {
    setGroupCount(null);
    if (solo) return undefined;
    let live = true;
    fetchBookGroupCount(activity.id)
      .then((n) => { if (live) setGroupCount(n); })
      .catch(() => { if (live) setGroupCount(null); });
    return () => { live = false; };
  }, [activity.id, solo]);
  const countLabel = groupCount == null ? "…" : String(groupCount);

  // 학생이 제 주제어를 적는 활동(곁텍스트 읽기·RAFT)에서 교사가 주제어를
  // 비워 둔 경우에만 — 학생이 제 카드에 적은 책이름을 카드 제목으로 씁니다
  // (읽고 쓰는 책이 저마다 달라서).
  //
  // 조건을 이렇게 좁게 건 이유: 이건 내 기록 한 건(문서 1개)을 더 읽는 일인데,
  // 목록은 카드가 쌓이는 곳이라 조건 없이 걸면 활동 수만큼 늘어납니다.
  // 주제어가 있는 활동·교사 화면에서는 필요 없는 값이라 아예 걸지 않습니다.
  const needMyTopic =
    !isTeacher &&
    BOOK_STUDENT_TOPIC_TYPES.includes(activity.type) &&
    !(activity.topic ?? "").trim();
  const [myTopic, setMyTopic] = useState("");
  useEffect(() => {
    if (!needMyTopic || !uid) { setMyTopic(""); return; }
    return subscribeMyParatextEntry(activity.id, uid, (e) => setMyTopic(e?.topic ?? ""));
  }, [needMyTopic, activity.id, uid]);

  // 진행률(14칸을 다 채운 학생 수)은 여기가 아니라 활동을 연 화면에 있습니다.
  // 그 값을 내려면 활동의 낱말을 전부 읽어야 하는데, 목록은 카드가 계속
  // 쌓이는 곳이라 카드마다 그 계산을 돌리면 활동 수에 정비례해 무거워집니다
  // (활동 20개면 목록 한 번 여는 데 7천여 건). 반면 작업 화면과 전체 보기는
  // 이미 그 활동의 낱말을 전부 읽고 있어, 거기서는 읽기가 1건도 안 늡니다.

  // 카드에 적히는 방식 이름 — 만들기 창의 말과 맞춥니다.
  // (옛 활동의 'teacher'도 '임시 모둠'으로 읽습니다 — 그때도 이 활동만의
  //  모둠을 교사가 짜는 방식이었습니다)
  const modeLabel =
    {
      solo: "개별 활동",
      base: "기본 모둠",
      teacher: "임시 모둠",
      random: "무작위 모둠",
      free: "학생이 고른 모둠",
    }[activity.groupMode] ?? "임시 모둠";
  // 닿소리 '개별 활동'은 '모둠 n개'가 아니라 '학생 n명'으로 읽는 게 맞습니다
  const perStudent = !solo && activity.groupMode === "solo";

  const subTitle = (() => {
    const t = activity.topic?.trim() || myTopic.trim();
    return t && t !== (activity.title ?? "").trim() ? t : "";
  })();

  return (
    <div className="book-activity-card">
      <button type="button" className="book-activity-open" onClick={onOpen}>
        {/* 큰 글자는 활동 이름, 그 아래 한 줄이 주제어(도서명)입니다(선생님
            요청). 한때 주제어를 제목 자리에 썼는데, 같은 책으로 여러 활동을
            하면 카드 제목이 모두 같아 무슨 활동인지 종류 줄까지 읽어야
            갈렸습니다. 주제어가 비었거나(개별 활동은 학생이 제 판에 적은
            주제를 씀) 이름과 같으면 둘째 줄을 안 그립니다. */}
        <strong className="book-activity-title">{activity.title}</strong>
        {subTitle && <span className="book-activity-sub">{subTitle}</span>}
        <span className="book-activity-date">{activityDateLabel(activity)}</span>
        <span className="book-activity-meta">
          {kindLabel}
          {" · "}
          {activity.type === "opinion"
            ? `영역 ${(activity.zones ?? []).length || 2}개 · 함께 쓰는 판`
            : activity.type === "hashtag"
            ? activity.published
              ? "개인 활동 · 친구 해시태그 공개 중"
              : "개인 활동 · 공개 전"
            : solo
            ? "개인 활동"
            : perStudent
              ? `학생 ${countLabel}명 · ${modeLabel}`
              : `모둠 ${countLabel}개 · ${modeLabel}`}
        </span>
        {/* 지금 상태 — 자물쇠 그림 + 글자. 종류·모둠 수를 적는 줄에
            ' · 잠김'으로 끼워 두었을 때는 딸림 정보처럼 읽혀 지나쳤습니다.
            **잠겼을 때만이 아니라 늘 답니다** — 배지가 없는 카드는 '열려
            있다'가 아니라 '아직 안 봤다'로도 읽힙니다. 말은 진행 대시보드의
            같은 알약과 맞춥니다(잠김 / 열림). */}
        {/* 여섯 개의 해시태그 — 학생 카드에 '새 댓글 n'(내 해시태그에 달린 것) */}
        {!isTeacher && activity.type === "hashtag" && uid && (
          <HashtagCardBadge activityId={activity.id} uid={uid} />
        )}
        <span className={`book-activity-state${activity.locked ? " locked" : ""}`}>
          <IconLockState locked={!!activity.locked} size={15} />
          {activity.locked ? "잠김" : "열림"}
        </span>
      </button>
      {isTeacher && (
        <div className="book-activity-actions">
          {/* 편집 — 학생이 이미 낱말을 넣은 뒤에도 됩니다.
              낱말은 활동 id로 이어져 있어 이름과 무관합니다. */}
          <button type="button" className="btn-ghost" onClick={onEdit} title="이름·주제어 편집">
            편집
          </button>
          {/* 여닫기 단추에는 **자물쇠를 달지 않습니다.** 바로 위 배지가
              지금 상태를 자물쇠로 말하는데, 단추의 글자는 '누르면 할 일'이라
              한 카드에 방향이 다른 자물쇠 둘이 생깁니다(잠긴 활동에 열린
              자물쇠 + 열어 주는 단추). 상태는 배지가, 할 일은 단추 글자가
              맡습니다.
              말머리에 **'활동'을 붙입니다** — 옆에 '편집'(이름·주제어 고치기)
              단추가 있어서 '잠그기 / 잠금 해제'만 적으면 무엇을 잠그는
              것인지가 흐려집니다. 여는 쪽은 '잠금 해제'가 아니라 **'활동
              시작하기'** 입니다: 선생님이 이 단추를 누르는 순간은 '자물쇠를
              푸는 때'가 아니라 '이 활동을 시키는 때'이고, 다시 여는 것도
              그 반에게는 새로 시작하는 일입니다. */}
          <button
            type="button"
            className="btn-ghost"
            onClick={onToggleLock}
            title={
              activity.locked
                ? "지금 잠겨 있어요 — 눌러서 학생이 쓸 수 있게 엽니다"
                : "지금 열려 있어요 — 눌러서 잠그면 학생이 더 고칠 수 없어요"
            }
          >
            {activity.locked ? "활동 시작하기" : "활동 잠그기"}
          </button>
          <button type="button" className="btn-ghost qa-delete" onClick={onDelete}>
            <IconTrash size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
