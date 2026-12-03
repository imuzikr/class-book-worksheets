"use client";

// =============================================================
// 공통 상단 내비게이션
// -------------------------------------------------------------
// 왼쪽: 책이을 로고 ｜ 책방(관리자 설정에서 끈 반의 학생에게는 안 섬 — booksOn) · 책 나눔(관리자 설정에서 켰을 때)
// 오른쪽: 역할 전환(개발용) ｜ 손들기 ｜ 공지 ｜ 알림 ｜ 사용자 프로필(로그아웃은 그 메뉴 안)
// =============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { isAdmin, isTeacher } from "@/lib/user";
import { isFirebaseConfigured, sampleMode } from "@/lib/firebase";
import { backdropClose } from "@/lib/modal";
import StudentRewardTrend from "./StudentRewardTrend";
import { signOutUser } from "@/lib/auth";
import {
  subscribeUserDirectory,
  subscribeMyMemberships,
  subscribeMyClassRewardCount,
  subscribeBroadcast,
  subscribeClass,
  fetchClass,
  stopBroadcast,
} from "@/lib/store";
import { getSelectedClassId } from "@/lib/classroom";
import { useCurrentUser } from "@/lib/useCurrentUser";
import UserProfile from "./UserProfile";
import NotificationBell from "./NotificationBell";
import QuestionSignalButton from "./QuestionSignalButton";
import RoleSwitcher from "./RoleSwitcher";
import SampleClassBar from "./SampleClassBar";
import { canUseSampleClass, enterSampleClass } from "@/lib/sampleClass";
import RoleManagerModal from "./RoleManagerModal";
import PresentationOverlay from "./PresentationOverlay";
import RewardCelebration from "./RewardCelebration";
import FloatingHub from "./FloatingHub";
import { hubLibraryOnly } from "@/lib/hubPlace";
import ClassTopReaders from "./ClassTopReaders";
import ClassMoveBanner from "./reading/ClassMoveBanner";
import ClassNoticeSpotlight from "./reading/ClassNoticeSpotlight";
import PageTagline from "./PageTagline";
import { feedClassroomMove, watchClassroomMove } from "@/lib/classroomMoveStore";
import { useRewardCelebration } from "@/lib/useRewardCelebration";
import { useClassMembers } from "@/lib/useClassRoster";
import { IconLogo, IconBook, IconTrophy, IconSettings } from "./StatusIcons";
import { ensureReadingPet, READING_PET_EVENT, saveReadingCharacter, subscribeMyReadingCharacter, subscribeMyReadingLevel, subscribeMyReadingPet } from "@/lib/data/reading";
import { kstToday, readingEnabled, readingTopOn, fruitBasketOn, hideoutOn } from "@/lib/reading";
import { characterChoiceEnabled, TEACHER_OUTFIT_LEVEL } from "@/lib/readingCharacter";
import { petCareRules, petEnabled, petPreviewOn } from "@/lib/readingPet";
import { readWelcome, welcomePending, WELCOME_EVENT } from "@/lib/readingWelcome";
import { careRulesFor, careStatus } from "@/lib/petCare";
import { petCareNotice } from "./reading/PetCard";
import { characterOf } from "./reading/CharacterChooser";
import Toast from "./Toast";

// 첫 만남(참여 코드로 반에 막 들어온 학생 — 캐릭터 → 책 친구 알 → 큰 알 화면)은 그때만 받습니다(첫 화면 무게 그대로)
const StudentWelcome = dynamic(() => import("./reading/StudentWelcome"), { ssr: false, loading: () => null });

// 펫 먹이 알림을 이미 띄운 날(이 탭이 떠 있는 동안) — 상단바는 화면을 옮길 때마다 새로 서므로 모듈에 둡니다
const petCareTold = new Map();

// booksOn — 이 반의 책방(lib/reading.js의 bookActivitiesOn)을 학생에게 보이는가. 화면이 반 문서를 받은 뒤의 값을 넘깁니다
// (책방 · 분석 리포트 — 반을 아직 모르는 동안은 거짓을 넘겨, 꺼 둔 반에서 단추가 섰다 사라지지 않게). 선생님에게는 늘 섭니다.
export default function TopNav({ active, growthEnabled = false, rankingOn = true, readingOpen = false, leaderboardOpen = false, settingsOpen = false, booksOn = true, onStudyExport = null }) {
  const router = useRouter();
  const user = useCurrentUser();
  const admin = user ? isTeacher(user) : false;      // 교사+관리자 (대시보드 접근)
  const isStrictAdmin = user ? isAdmin(user) : false; // 최고 관리자만 (역할 관리)
  const [roleMgrOpen, setRoleMgrOpen] = useState(false);
  const [directory, setDirectory] = useState([]);
  const [fruitTotal, setFruitTotal] = useState(0);
  const [memberships, setMemberships] = useState([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [sessionClassId, setSessionClassId] = useState(null);
  const [fruitOpen, setFruitOpen] = useState(false); // 과일 뱃지 → 받은 흐름 모달

  // 관리자만 사용자 디렉터리를 구독(역할 관리·승인 대기 표시용)
  useEffect(() => {
    if (!isFirebaseConfigured || !isStrictAdmin) return;
    return subscribeUserDirectory(setDirectory);
  }, [isStrictAdmin]);

  // 학생 소속 반 구독 — 공부방 화면과 동일한 기준으로 "지금 보는 반"을 정하기 위함
  //
  // `membershipsLoaded`는 **이번 구독의 첫 답이 왔는가**입니다. 구독을 다시
  // 걸 때마다 거짓으로 되돌립니다 — 아래에서 '아직 안 왔다'와 '정말 반이
  // 없다'를 가르는 데 씁니다. 물어볼 것이 없는 쪽(교사·비로그인)은
  // 곧바로 참입니다.
  useEffect(() => {
    if (admin || !user?.uid) {
      setMemberships([]);
      setMembershipsLoaded(true);
      return;
    }
    setMembershipsLoaded(false);
    return subscribeMyMemberships(user.uid, (list) => {
      setMemberships(list);
      setMembershipsLoaded(true);
    });
  }, [admin, user?.uid]);

  // 공부방에서 세션에 기억해 둔 반 id — 공부방 화면과 같은 값을 봐야
  // 뱃지 숫자와 교사가 관리하는 화면의 숫자가 항상 일치합니다.
  useEffect(() => {
    function sync() { setSessionClassId(getSelectedClassId()); }
    sync();
    window.addEventListener("class-change", sync);
    return () => window.removeEventListener("class-change", sync);
  }, []);

  // 학생만 "지금 보고 있는 반"에서 받은 과일 개수를 구독 — 프로필 옆 뱃지 표시용
  //
  // [답을 기다리는 동안은 알던 반을 붙듭니다]
  // `memberships`는 `[]`로 시작하고, 구독을 다시 걸 때도 잠깐 빕니다. 그 빈
  // 값을 그대로 쓰면 `activeClassId`가 `null`로 떨어지고, 이 값에 걸려 있는
  // 과일 표시·메신저 등 반에 연결된 기능도 잠깐 사라집니다.
  // 빈 배열은 '반이 없다'가 아니라 '아직 안 왔다'일 수 있습니다
  // (프로젝트 문서 '첫 화면' 절의 그 함정).
  //
  // **놓는 조건은 '첫 답이 왔는데도 비어 있을 때'**입니다. 붙들기만 하면
  // 교사가 반 편성에서 그 학생을 뺐을 때 없는 반을 계속 가리킵니다(규칙이
  // 막아 읽기가 조용히 실패합니다). 그래서 둘을 함께 봅니다 —
  // 답을 기다리는 중이면 붙들고, 답이 왔는데 비었으면 놓습니다.
  const membershipIds = memberships.map((m) => m.classId);
  const resolvedClassId =
    sessionClassId && membershipIds.includes(sessionClassId)
      ? sessionClassId
      : membershipIds[0] ?? null;
  const lastClassIdRef = useRef(null);
  if (resolvedClassId) lastClassIdRef.current = resolvedClassId;
  else if (membershipsLoaded) lastClassIdRef.current = null;
  const activeClassId = resolvedClassId ?? lastClassIdRef.current;
  useEffect(() => {
    if (admin || !activeClassId || !user?.uid) {
      setFruitTotal(0);
      return;
    }
    return subscribeMyClassRewardCount(activeClassId, user.uid, setFruitTotal);
  }, [admin, activeClassId, user?.uid]);

  // 과일을 받은 순간 터지는 축포 — 상단바에서 한 번만 답니다.
  // -------------------------------------------------------------
  // 예전에는 공부방·책방 페이지가 저마다 달고 있었습니다. 그런데 과일을
  // 주는 자리는 그 두 화면뿐이 아닙니다 — 상단바의 손바닥('🍊 확인')은
  // 어느 화면에서든 눌리고, 학생도 질문방·리포트·파이썬 실행기 어디에나 있을
  // 수 있어 페이지에 달아 두면 축포가 안 터지는 일이 잦았습니다.
  // 상단바는 다섯 화면에 모두 떠 있으므로 여기 한 번 달면 어디서 받아도
  // 터집니다. **페이지에는 다시 달지 마세요** — 구독이 둘이 되어 축포가
  // 두 번 겹칩니다.
  const [cheerAmount, clearCheer] = useRewardCelebration(activeClassId, user?.uid, !admin);

  // 발표 강제 전환(방송) 구독 — 학생은 "지금 보고 있는 반", 교사는 자신이
  // 마지막으로 고른 반 기준. 어느 화면에 있든(질문방·책방·리포트 등) 이
  // 상단바가 항상 떠 있으므로 여기서 구독하면 앱 전체에 적용됩니다.
  const [broadcast, setBroadcast] = useState(null);
  const broadcastClassId = admin ? sessionClassId : activeClassId;
  // 떠 있는 동그라미 · 독서 TOP 3 · 이동 알림 · 첫 만남이 함께 쓰는 반 — 실서비스에서는 broadcastClassId와 같고,
  // 데모 학생만(소속을 안 읽음) 고른 반으로 메웁니다. 한때 이름이 quizClassId(돌발 퀴즈 조각과 같은 값 — 퀴즈는 걷음).
  const hubClassId = admin ? sessionClassId : activeClassId ?? (!isFirebaseConfigured ? sessionClassId : null);
  useEffect(() => {
    if (!isFirebaseConfigured || !broadcastClassId) { setBroadcast(null); return; }
    return subscribeBroadcast(broadcastClassId, setBroadcast);
  }, [broadcastClassId]);

  // 내 캐릭터 — 학생은 프로필 동그라미의 얼굴과 '내 프로필'의 '바꾸기', 선생님 · 관리자는 '내 프로필'의 '바꾸기'만
  // (선생님 요청 · 2026년 11월 — 동그라미는 지금처럼 선생님 그림). 책 나눔 · 학생 캐릭터가 켜진 반에서
  // (리더보드는 안 봄 — 선생님 요청: 리더보드는 보이는 화면만 켜고 끄고, 캐릭터는 꺼 둔 동안에도 그대로).
  // 반 문서 1건 · 내 프로필 1건을 구독합니다.
  const myUid = user?.uid;
  const [characterOn, setCharacterOn] = useState(false);
  // 과일 바구니 — 관리자 설정에서 끄면 떠 있는 동그라미의 '과일 바구니'를 가립니다(교사 · 학생 모두).
  const [fruitOn, setFruitOn] = useState(true);
  // 글냥 지갑 — 개인 아지트를 켠 반의 학생에게만 동그라미의 '글냥 지갑' 행성을 세웁니다(lib/geulnyang.js · 선생님은 지갑이 없음)
  const [walletOn, setWalletOn] = useState(false);
  // 상단바 가운데 '독서 TOP 3' — 책 나눔 성장 기능이 켜지고 관리자 설정의 '독서 TOP 3'를 끄지 않은 반에서만
  // (리더보드 스위치와는 따로 — 선생님 요청, lib/reading.js의 readingTopOn)
  const [topOn, setTopOn] = useState(false);
  // TOP 3에 고른 캐릭터를 그릴지(교사 · 학생 모두) — 반이 캐릭터를 끄면 기본 캐릭터로
  const [topCharacters, setTopCharacters] = useState(false);
  const [myCharacter, setMyCharacter] = useState(null);
  // 독서 펫 — 관리자 설정의 '학생 펫'이 켜진 반의 학생만(선생님 · 관리자는 펫이 없음 · lib/readingPet.js)
  const [petOn, setPetOn] = useState(false);
  // 펫 먹이(관리자 설정 — lib/petCare.js)의 규칙 — 글자로 들어, 반 문서의 다른 칸이 바뀔 때는 그대로입니다
  const [petFeedKey, setPetFeedKey] = useState("");
  // 첫 만남이 기다리는 반 문서의 첫 답 — { id, previewOn }(그 반의 답이 왔으면 id가 지금 반과 같음 · 학생만)
  const [classInfo, setClassInfo] = useState(null);
  useEffect(() => {
    setCharacterOn(false);
    setFruitOn(true);
    setWalletOn(false);
    setTopOn(false);
    setTopCharacters(false);
    setPetOn(false);
    setPetFeedKey("");
    setClassInfo(null);
    if (!hubClassId) return;
    // 선생님의 '모두 이동' 신호 — 어느 화면에서든 알림 띠가 뜨게 여기서 먹입니다(lib/classroomMoveStore.js).
    // 보는 동안임을 알려 둡니다(한참 안 보다 다시 본 첫 값은 '이미 있던 신호'로 다룸). 아직 못 받은 문서(null)는 먹이지 않습니다.
    const unwatch = watchClassroomMove(hubClassId);
    const off = subscribeClass(hubClassId, (c) => {
      feedClassroomMove(hubClassId, c);
      setFruitOn(fruitBasketOn(c));
      setWalletOn(!admin && !!c && !c.archived && readingEnabled(c) && hideoutOn(c));
      setTopOn(!!c && !c.archived && readingTopOn(c));
      setTopCharacters(!!c && characterChoiceEnabled(c));
      setCharacterOn(!!c && readingEnabled(c) && characterChoiceEnabled(c));
      if (!admin) setPetOn(!!c && petEnabled(c));
      if (!admin) setPetFeedKey(c ? JSON.stringify(petCareRules(c)) : "");
      if (!admin) setClassInfo({ id: hubClassId, previewOn: !!c && petPreviewOn(c) });
    });
    return () => { off(); unwatch(); };
  }, [admin, hubClassId]);

  // 알 받기 — 가입한 학생(또는 이 기능이 생긴 뒤 처음 온 학생)에게 알을 한 번 줍니다. 종은 서버가
  // 무작위로 고르고 알 단계 동안 비밀입니다(/api/reading/pet). 내 프로필의 펫(readingPet)을 구독해
  // **서버에서 확인된 답이 '없음'일 때만** 부릅니다(기기에 남은 옛 값 · 아직 안 온 첫 답으로 부르지 않게).
  // 책 나눔의 펫 카드도 같은 약속(ensureReadingPet)을 나눠 가져 요청은 한 번입니다.
  const [myPet, setMyPet] = useState({ loaded: false, mirror: null, fromCache: false, failed: false });
  useEffect(() => {
    setMyPet({ loaded: false, mirror: null, fromCache: false, failed: false });
    if (admin || !myUid || !petOn) return;
    return subscribeMyReadingPet(myUid, setMyPet);
  }, [admin, myUid, petOn]);
  const [petToast, setPetToast] = useState("");
  const clearPetToast = useCallback(() => setPetToast(""), []);
  // 첫 만남 — 참여 코드로 반에 막 들어온 학생(이 기기의 표시 · lib/readingWelcome.js). 그 반의 첫 만남이 진행 중이면
  // 알은 첫 만남이 줍니다(펫 미리보기를 켠 반은 고른 친구의 알) — 그동안 아래 자동 알 받기와 '알을 받았어요' 한 줄은 쉽니다.
  const [welcome, setWelcome] = useState(null);
  useEffect(() => {
    if (admin || !myUid) { setWelcome(null); return undefined; }
    const sync = () => setWelcome(readWelcome(myUid));
    sync();
    window.addEventListener(WELCOME_EVENT, sync);
    window.addEventListener("storage", sync); // 다른 탭에서 마쳤을 때
    return () => {
      window.removeEventListener(WELCOME_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [admin, myUid]);
  const welcomeActive = !admin && !!myUid && !!hubClassId && welcome?.classId === hubClassId;
  const welcomeActiveRef = useRef(false);
  welcomeActiveRef.current = welcomeActive;
  const needsEgg = petOn && myPet.loaded && !myPet.failed && !myPet.fromCache && !myPet.mirror && !welcomeActive;
  useEffect(() => {
    if (!needsEgg || !hubClassId || !myUid) return;
    // 방금 반에 들어와 표시가 막 생긴 순간까지 한 번 더 봅니다(상태가 따라오기 전에 알을 무작위로 받지 않게)
    if (welcomePending(myUid, hubClassId)) return;
    ensureReadingPet(hubClassId, myUid).catch((e) => console.warn("[독서 펫] 알을 받지 못했어요:", e?.code || e?.message));
  }, [needsEgg, hubClassId, myUid]);
  // 새로 받은 순간 — 누가 불렀든(이 상단바 · 책 나눔의 펫 카드) 한 번 알립니다(lib/data/reading.js의 ensureReadingPet).
  // 첫 만남 중이면 큰 알 화면이 알리므로 한 줄 알림은 띄우지 않습니다.
  useEffect(() => {
    if (admin || !myUid) return undefined;
    const onAdopted = (e) => {
      if (e.detail?.uid !== myUid || welcomeActiveRef.current) return;
      setPetToast("🥚 책 친구 알을 받았어요! 책 나눔에서 만나 보세요.");
    };
    window.addEventListener(READING_PET_EVENT, onAdopted);
    return () => window.removeEventListener(READING_PET_EVENT, onAdopted);
  }, [admin, myUid]);
  // 펫 먹이 — 펫이 배고프거나(배부름 30 이하) 먹이를 찾아 떠났으면 **어느 화면에서든 하루에 한 번** 알립니다
  // (선생님 요청 — 펫이 말을 걸어 알려 줌). 화면을 가리지 않는 알림 한 줄입니다(알을 받았을 때와 같은 자리).
  // 배부름은 이미 구독한 내 프로필의 펫과 반 문서로 셉니다(읽기 0). 알린 날은 이 기기에 적어 둡니다 —
  // 화면을 옮길 때마다 다시 뜨지 않게(저장이 막힌 기기는 이 탭이 떠 있는 동안만 기억).
  const [careDay, setCareDay] = useState(() => kstToday());
  useEffect(() => {
    const timer = setInterval(() => setCareDay(kstToday()), 60000);
    return () => clearInterval(timer);
  }, []);
  const myPetMirror = myPet.loaded && !myPet.failed ? myPet.mirror : null;
  // 내가 이 반에 들어온 때 — 그날보다 앞의 날은 세지 않습니다(lib/petCare.js의 careRulesFor). 소속을 아직 못 받았으면
  // 알리지 않습니다(들어온 날을 모르는 채로 세면, 반을 미리 만들어 둔 선생님 반에 옮겨 온 학생에게 잘못 알림).
  const myMembership = admin ? null : memberships.find((m) => m.classId === hubClassId) ?? null;
  const myJoinedAt = myMembership?.joinedAt ?? null;
  const myFeedKey = useMemo(
    () => (petFeedKey && myMembership ? JSON.stringify(careRulesFor(JSON.parse(petFeedKey), myJoinedAt)) : ""),
    [petFeedKey, myMembership, myJoinedAt]
  );
  useEffect(() => {
    if (admin || !myUid || !myFeedKey || !myPetMirror) return;
    const rules = JSON.parse(myFeedKey);
    const status = rules.on ? careStatus(myPetMirror, rules, careDay) : null;
    const notice = petCareNotice(status, myPetMirror);
    if (!notice) return;
    const key = `bookbom.pet.care.v1:${encodeURIComponent(myUid)}`;
    const mark = `${careDay}:${status.away ? "away" : "hungry"}`;
    if (petCareTold.get(key) === mark) return;
    try {
      if (window.localStorage.getItem(key) === mark) { petCareTold.set(key, mark); return; }
      window.localStorage.setItem(key, mark);
    } catch { /* 저장이 막힌 기기 — 아래 기억으로만 */ }
    petCareTold.set(key, mark);
    setPetToast(notice);
  }, [admin, myUid, myFeedKey, myPetMirror, careDay]);
  // 첫 답이 왔나 — 첫 만남이 '아직 고른 캐릭터가 없음'을 '아직 안 옴'과 가립니다
  const [characterLoaded, setCharacterLoaded] = useState(false);
  useEffect(() => {
    setMyCharacter(null);
    setCharacterLoaded(false);
    if (!myUid || !characterOn) return;
    return subscribeMyReadingCharacter(myUid, (value) => {
      setMyCharacter(value);
      setCharacterLoaded(true);
    });
  }, [myUid, characterOn]);
  // 내 독서 레벨 — 레벨 옷(Lv.7 탐험가 옷 · Lv.10 마스터 옷 · lib/readingCharacter.js). 내 users 문서의 readingLevel(서버가 적어 둔 값 —
  // 캐릭터와 같은 문서라 구독이 하나로 묶임 · 데모는 메모리 서재). 캐릭터와 레벨의 첫 답이 둘 다 온 뒤에 얼굴을 그립니다 —
  // 기본 캐릭터 · 기본 옷이 한 박자 보였다가 바뀌지 않게.
  const [myLevel, setMyLevel] = useState({ loaded: false, level: null });
  useEffect(() => {
    setMyLevel({ loaded: false, level: null });
    if (admin || !myUid || !characterOn) return;
    return subscribeMyReadingLevel(myUid, (level) => setMyLevel({ loaded: true, level }));
  }, [admin, myUid, characterOn]);
  // 선생님 · 관리자는 레벨이 없고 늘 Lv.10 마스터 옷입니다(선생님 결정 — lib/readingCharacter.js) — 레벨을 구독하지 않습니다.
  const myOutfitLevel = admin ? TEACHER_OUTFIT_LEVEL : myLevel.level;
  const myOutfitReady = admin || myLevel.loaded;
  async function saveMyCharacter(next) {
    const result = await saveReadingCharacter(hubClassId, next);
    // 새 캐릭터를 알립니다 — 떠 있는 리더보드가 다시 읽고(ReadingLeaderboard), 광장이 입장권을 새로 받아 친구 화면에도
    // 새 모습이 갑니다(ReadingPlaza — 선생님도).
    window.dispatchEvent(new Event("reading-character-change"));
    return result;
  }

  // 반 공지 대상 — 지금 보고 있는 반의 이름과 학생 수. 교사가 '몇 명에게
  // 가는지'를 보고 보내도록 떠 있는 동그라미의 '공지 보내기' 창 머리에 띄웁니다(잘못된 반에
  // 보내는 실수를 줄이는 가장 값싼 방법입니다). 반 이름은 손들기 단추도 씁니다.
  // 체험반(데모)에서도 셉니다 — 데모 반의 소속(lib/demoClassroom.js)이 있어 '학생 15명'으로 보입니다.
  const noticeMemberUids = useClassMembers(broadcastClassId, admin);
  const [noticeClassName, setNoticeClassName] = useState("");
  useEffect(() => {
    if (!admin || !broadcastClassId) { setNoticeClassName(""); return; }
    let alive = true;
    fetchClass(broadcastClassId).then((c) => {
      if (alive) setNoticeClassName(c?.name ?? "");
    });
    return () => { alive = false; };
  }, [admin, broadcastClassId]);
  const noticeMemberCount = noticeMemberUids.length;

  const pendingTeacherCount = directory.filter(
    (u) => u.requestedRole === "teacher" && u.role !== "teacher" && u.role !== "admin"
  ).length;

  // 이동 가능성이 높은 라우트를 미리 프리페치 → 클릭 시 즉시 전환
  useEffect(() => {
    router.prefetch("/books");
  }, [router]);

  function go(path) {
    router.push(path);
  }

  async function handleLogout() {
    // 체험용 샘플 반 안 — 화면은 데모지만 실제 로그인은 살아 있으므로
    // 진짜로 로그아웃하고, 체험 값도 지운 뒤 새로 엽니다(공용 크롬북 대비).
    if (sampleMode) {
      try {
        await signOutUser();
      } catch {
        /* 무시하고 랜딩으로 */
      }
      window.location.assign("/");
      return;
    }
    if (isFirebaseConfigured) {
      try {
        await signOutUser();
      } catch {
        /* 무시하고 랜딩으로 */
      }
    }
    router.push("/");
  }

  return (
    <>
    {/* 넓은 화면은 로고 · 이동 메뉴 · 문구 …… 독서 TOP 3 …… 사용자 메뉴 순입니다.
        문구는 학생의 리더보드 뒤, 교사의 관리자 설정 뒤에 섭니다.
        좁은 화면에서는 문구만 다음 줄로 내려 메뉴와 프로필을 밀지 않습니다.
        최종 배치는 app/styles/42b-brainwrite-comments-sample.css에서 맞춥니다. */}
    <header className="topbar topbar-book-navigation">
      {/* ① 로고 — 좁은 화면에서도 항상 첫 줄에 남습니다 */}
      <div className="topbar-left">
        {/* 로고 = '처음으로'. 첫 화면이 공부방이 되었으므로 여기도 공부방으로
            갑니다 — 로고만 질문방으로 가면 '처음'이 두 곳이 됩니다. */}
        <button className="logo logo-button" onClick={() => go("/books")} aria-label="책이을 홈">
          <IconLogo size={30} /> 책이을
        </button>
        <span className="topbar-divider" aria-hidden="true" />
        <nav className="topnav-menu" aria-label="주요 메뉴">
          {/* 책방 — 관리자 설정에서 끈 반의 학생에게는 서지 않습니다(선생님에게는 늘 — 끈 동안에도 활동을 준비) */}
          {(admin || booksOn) && <button type="button"
            className={`btn-ghost ${active === "books" && !readingOpen && !leaderboardOpen && !settingsOpen ? "nav-active" : ""}`}
            aria-current={active === "books" && !readingOpen && !leaderboardOpen && !settingsOpen ? "page" : undefined}
            onClick={() => go("/books")} title="책방">
            <IconBook size={20} /> <span className="nav-label">책방</span>
          </button>}
          {growthEnabled && <button type="button"
            className={`btn-ghost ${readingOpen ? "nav-active" : ""}`}
            aria-current={readingOpen ? "page" : undefined}
            onClick={() => go("/books?area=reading")} title="책 나눔">
            <IconBook size={20} /> <span className="nav-label">책 나눔</span>
          </button>}
          {/* 리더보드 — 책 나눔이 켜지고 관리자 설정에서 리더보드를 끄지 않은 반에만 섭니다 */}
          {growthEnabled && rankingOn && <button type="button"
            className={`btn-ghost ${leaderboardOpen ? "nav-active" : ""}`}
            aria-current={leaderboardOpen ? "page" : undefined}
            onClick={() => go("/books?area=leaderboard")} title="리더보드">
            <IconTrophy size={20} /> <span className="nav-label">리더보드</span>
          </button>}
          {/* 관리자 설정 — 교사(관리자 포함)에게만. 선생님의 모든 반에 함께 걸리는 기능 스위치 */}
          {admin && <button type="button"
            className={`btn-ghost ${settingsOpen ? "nav-active" : ""}`}
            aria-current={settingsOpen ? "page" : undefined}
            onClick={() => go("/books?area=settings")} title="관리자 설정">
            <IconSettings size={20} /> <span className="nav-label">관리자 설정</span>
          </button>}
        </nav>
      </div>
      <PageTagline className="topbar-tagline" />

      {roleMgrOpen && (
        <RoleManagerModal
          directory={directory}
          onClose={() => setRoleMgrOpen(false)}
        />
      )}

      {/* 과일 뱃지를 누르면 — 자기 기록이라 펼친 채로 엽니다. 여러 반에
          속해 있으면 한 흐름으로 합칩니다(리포트와 같은 컴포넌트). */}
      {fruitOpen && (
        <div className="modal-backdrop" {...backdropClose(() => setFruitOpen(false))}>
          <div
            className="modal fruit-trend-modal"
            role="dialog"
            aria-modal="true"
            aria-label="내가 받은 과일"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3>🍊 내가 받은 과일</h3>
              <button className="btn-close" onClick={() => setFruitOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>
            <StudentRewardTrend
              studentUid={user.uid}
              classIds={membershipIds}
              defaultOpen
              bare
              showToggle={false}
            />
          </div>
        </div>
      )}

      {/* ③ 전광판 — 왼쪽 묶음(로고·이동 메뉴)과 오른쪽 묶음(아이콘) **사이
          한가운데**입니다. 그 사이 남는 가로를 감싼 칸이 통째로 받고 알약은
          그 안에서 가운데 서므로, 좌우 여백이 늘 같습니다(실측 1920px에서
          408·408 · 1366px에서 131·131).

          **감싼 칸(`.topbar-mq-slot`)을 없애지 마세요.** 알약은 글자만큼만
          차지해야 하는데(`flex-basis: auto`), 그 값이 그대로 flex 항목의
          기준 폭이 되어 **줄바꿈을 부릅니다** — 769px에서 알약이 로고
          아래로 떨어져 상단바가 네 줄이 되었습니다(실측). 줄을 나누는 셈은
          줄인 뒤가 아니라 **기준 폭으로** 하기 때문입니다. 기준 0짜리 칸을
          한 겹 씌우면 줄바꿈은 안 부르면서 남는 가로를 받고, 알약은 그 안에서
          제 글자만큼만 자랍니다.

          지금은 **반별 독서 TOP 3**(ClassTopReaders — 선생님 요청)입니다. 한때
          학교 전체에 하나인 전광판(meta/marquee, AppMarquee)이 섰는데 걷었습니다.
          책 나눔이 꺼졌거나 독서 TOP 3를 끈 반에서는 빈 칸만 남습니다. */}
      <div className="topbar-mq-slot">
        <ClassTopReaders classId={hubClassId} enabled={topOn} charactersOn={topCharacters} myUid={myUid} myCharacter={myCharacter} />
      </div>

      {/* ④ 오른쪽 끝: 손들기 + 과일 뱃지 + 알림 + 프로필(교사의 확성기 📢는 걷음 — 반 공지는 떠 있는 동그라미의 '공지 보내기').
          **늘 눈에 띄어야 하는 것들이라 로고와 같은 줄입니다.** 한때 이동
          메뉴와 함께 둘째 줄로 내렸는데, 그러면 첫 줄 오른쪽이 통째로 비어
          전광판의 '가운데'가 오른쪽으로 치우쳤고 아이콘도 메뉴 줄에 얹혀
          눈에 덜 들어왔습니다(실제 신고). */}
      <div className="user-area">
        <SampleClassBar />
        {!isFirebaseConfigured && <RoleSwitcher />}
        {/* 손들기 → 알림 순 — **교사·학생 같은 차례**입니다(선생님 요청). 손들기는 반 안의 일이라
            개인 알림(종) 왼쪽에 둡니다 — 왼쪽으로 갈수록 범위가 좁습니다.
            **손바닥이 맨 왼쪽**인 까닭: 교사 화면의 손바닥은 학생이 손을 들었을
            때만 나타나는데(없을 때는 같은 크기의 빈 상자가 자리만 지킴), 줄
            끝에 있어야 나타나고 사라져도 옆 단추가 제자리에 머뭅니다.
            한때 손바닥 오른쪽에 돌발 퀴즈 메모지가, 그 오른쪽에 교사의 반 공지 확성기(📢 — ClassNoticeButton)가
            섰는데 둘 다 걷었습니다(선생님 요청 · 2026년 11월 — 되살리지 마세요). 반 공지는 떠 있는 동그라미의
            '공지 보내기'(components/NoticeSendPanel.jsx) 한 곳에서 보냅니다. */}
        {user && broadcastClassId && (
          <QuestionSignalButton
            classId={broadcastClassId}
            user={user}
            isTeacher={admin}
            className={noticeClassName}
          />
        )}
        {/* 눌러서 '언제 얼마나 받았는지'까지 — 숫자만으로는 요즘 어떤지가
            안 보입니다. 학생 리포트에 있는 것과 같은 흐름을 여기서도 바로
            열어 볼 수 있게 합니다. */}
        {!admin && user && (
          <button
            type="button"
            className="fruit-total-chip fruit-total-chip--btn"
            onClick={() => setFruitOpen(true)}
            title="지금까지 받은 과일 — 눌러서 받은 흐름 보기"
          >
            🍊 {fruitTotal}
          </button>
        )}
        {user && isFirebaseConfigured && (
          <NotificationBell uid={user.uid} classId={activeClassId} isStudent={!admin} />
        )}
        {/* 로그아웃은 이 메뉴 안으로 들어갔습니다 — 상단바에 전광판을 두려고
            자리를 비웠고, 하루에 한 번 누를까 말까 한 것이 늘 폭을 차지할
            이유도 없습니다(UserProfile 주석 참고). */}
        <UserProfile
          pendingCount={isStrictAdmin ? pendingTeacherCount : 0}
          onOpenRoleMgr={isStrictAdmin ? () => setRoleMgrOpen(true) : null}
          onOpenAdmin={null}
          onStudyExport={admin ? onStudyExport : null}
          character={characterOn && myUid && characterLoaded && myOutfitReady ? characterOf({ uid: myUid, character: myCharacter }) : null}
          characterLevel={myOutfitLevel}
          onSaveCharacter={characterOn ? saveMyCharacter : null}
          pet={petOn && !admin && myPet.mirror ? { classId: hubClassId, mirror: myPet.mirror } : null}
          // 체험용 샘플 반 들어가기 — 실서비스의 교사 · 관리자만(샘플 반 안 · 체험반 데모에서는 없음). 한때 책방 화면 위의 한 줄
          // 띠였는데, 실제로 쓰는 화면과 같게 보이도록 프로필 메뉴로 옮겼습니다(선생님 요청 · 2026년 11월 — 띠를 되살리지 마세요).
          onOpenSample={isFirebaseConfigured && canUseSampleClass(user) ? enterSampleClass : null}
          onLogout={handleLogout}
        />
      </div>

      {/* 줄바꿈 — 폭 100%·높이 0짜리 빈 칸(app/styles/02-board-layout-notes.css의 `.topbar-gap`).
          **1180px 아래에서만** 섭니다 — 그때 이동 메뉴가 order로 이 뒤(2행)에
          옮겨 앉습니다. 넓은 화면에서는 메뉴가 로고 옆이라 접어 둡니다. */}
      <span className="topbar-gap" aria-hidden="true" />

    </header>

    {/* 학생 화면 — 교사가 방송 중이면 화면 전체를 강제로 덮습니다(학생은 닫을 수 없음) */}
    {!admin && broadcast && (
      <PresentationOverlay broadcast={broadcast} />
    )}

    {/* 떠 있는 동그라미 — 메신저 + 자주 여는 기능(components/FloatingHub.jsx).
        상단바처럼 다섯 화면에 다 떠 있어야 해서 여기 답니다. 반은 교사는
        고른 반, 학생은 소속 반(데모 모드는 소속을 안 읽어 고른 반으로).
        교사 화면에 '방송 종료' 알약이 떠 있으면 그 위로 비켜 섭니다.
        책 나눔에서는 '독서로 검색' · '성장·뱃지'(선생님은 '공지 보내기'도)만 켜고 나머지는 흐린 회색 — 학생도 교사처럼, 예외 없이
        (선생님 결정 · lib/hubPlace.js의 hubLibraryOnly — 책방과 리더보드를 모두 끈 반의 학생도).
        '성장·뱃지' 행성은 책 나눔에서만 섭니다(badgesOn — 자료는 책 나눔이 lib/readingBadgeBridge.js에 건 것).
        '공지 보내기'(선생님만)는 선생님이 고른 반으로, 그 반 이름 · 학생 수를 창 머리에 띄웁니다(noticeClassName · noticeMemberCount).
        반 공지를 보내는 길은 이 행성 하나입니다(상단바 📢는 걷음 — 선생님 요청). */}
    {user && (
      <FloatingHub
        classId={hubClassId}
        user={user}
        isTeacher={admin}
        fruitOn={fruitOn}
        lifted={admin && !!broadcast}
        libraryOnly={hubLibraryOnly({ readingOpen })}
        badgesOn={!!readingOpen}
        walletOn={walletOn}
        noticeClassName={admin ? noticeClassName : ""}
        noticeMemberCount={admin ? noticeMemberCount : 0}
      />
    )}

    {/* 과일을 받은 순간 — 학생 화면 어디서든(위 훅 참고) */}
    <RewardCelebration amount={cheerAmount} onDone={clearCheer} />

    {/* 선생님의 '모두 교실로 · 모두 광장으로' — 화면 위쪽에 알림과 10초 카운트다운(선생님 요청). 다 세면 다른 화면에
        있던 사람도 책 광장 탭으로 데려갑니다. 상단바가 모든 화면에 떠 있어 여기 하나면 어디서나 뜹니다. */}
    {user && hubClassId && <ClassMoveBanner classId={hubClassId} isTeacher={admin} />}

    {/* 공지를 학생 화면에 크게 — 선생님이 떠 있는 동그라미의 '공지 보내기'로 보낸 반 공지를, 학생이 어느 공간에
        있든(광장 · 교실 · 아지트 · 책꽂이 · 책방 …) 화면 가운데에 글자만 잠시(선생님 요청). 상단바가 모든 화면에 떠 있어 여기 하나면 됩니다. */}
    {user && !admin && hubClassId && <ClassNoticeSpotlight classId={hubClassId} uid={myUid} />}

    {/* 첫 만남 — 참여 코드로 반에 막 들어온 학생: 캐릭터 고르기 → 책 친구 알(펫 미리보기를 켠 반은 고르기) → 큰 알 화면.
        이 기기에 표시가 있을 때만 섭니다(lib/readingWelcome.js · 선생님 요청). */}
    {welcomeActive && (
      <StudentWelcome
        uid={myUid}
        classId={hubClassId}
        welcome={welcome}
        state={{
          classId: hubClassId,
          classLoaded: classInfo?.id === hubClassId,
          characterOn,
          characterLoaded,
          hasCharacter: !!myCharacter,
          petOn,
          petLoaded: myPet.loaded && !myPet.fromCache,
          hasPet: !!myPet.mirror || myPet.failed,
        }}
        previewOn={classInfo?.id === hubClassId && classInfo.previewOn}
        characterRow={{ uid: myUid, character: myCharacter, level: myLevel.level }}
        onSaveCharacter={saveMyCharacter}
      />
    )}

    {/* 독서 펫의 알을 처음 받은 순간 — 막지 않는 한 줄 알림(수업 중이어도 화면을 가리지 않게) */}
    {petToast && <Toast message={petToast} duration={6000} onDone={clearPetToast} />}

    {/* 교사 화면 — 자기 반에 방송이 켜져 있으면 어디서든 바로 끌 수 있는 안전장치.
        책방 활동의 수업 화면 창이 떠 있어도 **비키지 않습니다**(선생님 요청 —
        창 바깥 오른쪽 아래에 늘 같은 자리). 한때 그 창의 '수업 종료'와 겹친다고
        감췄는데, 늘 그 자리에서 끄던 손이 창이 뜨면 길을 잃었습니다. */}
    {admin && broadcast && (
      <button
        type="button"
        className="broadcast-stop-pill"
        onClick={() => stopBroadcast(broadcastClassId)}
        title="학생 화면 강제 전환을 종료합니다"
      >
        <span className="broadcast-live-dot" aria-hidden="true" />
        학생 화면 강제 전환 중 · 방송 종료
      </button>
    )}
    </>
  );
}
