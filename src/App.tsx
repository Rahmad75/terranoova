import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import type * as maplibregl from 'maplibre-gl';
import { AuthScreen } from './components/AuthScreen';
import { BelajarSheet } from './components/BelajarSheet';
import { BottomNav, type NavTabId } from './components/BottomNav';
import {
  BuildingClaimPopup,
  type TappedBuildingInfo,
} from './components/BuildingClaimPopup';
import { ChatDrawer } from './components/ChatDrawer';
import { CountryInfoPanel } from './components/CountryInfoPanel';
import { DailyRewardModal } from './components/DailyRewardModal';
import { ExpeditionHud } from './components/ExpeditionHud';
import {
  ExpeditionSheet,
  getTakenOrderIds,
  markOrderIdTaken,
} from './components/ExpeditionSheet';
import { GajikuSheet } from './components/GajikuSheet';
import { GelarSheet } from './components/GelarSheet';
import { HouseMarkerPopup } from './components/HouseMapLinks';
import { HouseSheet } from './components/HouseSheet';
import { HouseSuggestionPanel } from './components/HouseSuggestionPanel';
import { JobsSheet } from './components/JobsSheet';
import { KtpOnboardingModal } from './components/KtpOnboardingModal';
import { OtherHousePanel } from './components/OtherHousePanel';
import { ProfileSheet } from './components/ProfileSheet';
import { TopBar } from './components/TopBar';
import { TutorialOverlay } from './components/TutorialOverlay';
import {
  WorldMap,
  type HighlightedSuggestionMap,
} from './components/WorldMap';
import { WorldSheet } from './components/WorldSheet';
import {
  ALL_COUNTRIES,
  getContinentById,
  type ContinentId,
  type Country,
} from './data/countries';
import {
  computeStudyProgress,
  DEFAULT_EDUCATION_STATE,
  getEducationBonusPct,
  type EducationMajorId,
  type EducationState,
  type StudyingLevel,
} from './data/education';
import {
  formatActivityLockReason,
  getActiveActivity,
  getStudyPhase,
  type ActiveActivityInfo,
} from './data/activeActivity';
import {
  getInstantFinishDiamondCost,
  HOUSE_LEVELS,
} from './data/houseLevels';
import {
  formatWalletAmount,
  getTotalCompletedShifts,
  JOB_BY_ID,
  type ActiveShift,
  type CalculatedJobOffer,
  type JobSkillsMap,
} from './data/jobs';
import {
  buildVisibleTitlesMap,
  buildVisibleTitlesSummary,
  DEFAULT_TITLE_VISIBILITY,
  getEducationTitleInfo,
  getHighestJobTitleInfo,
  getOfficeTitleInfo,
  getWealthTitleInfo,
  getWealthTotalInCurrency,
  type TitleVisibility,
  type TitleVisibilityKey,
} from './data/titles';
import {
  applyStatusDecay,
  DEFAULT_PLAYER_STATUS,
  formatStatusCooldown,
  getMoodInfo,
  STATUS_ACTIONS,
  type PlayerStatus,
  type StatusActionId,
} from './data/status';
import {
  EXPEDITION_ORDER_BOARD_COUNT,
  EXPEDITION_VEHICLES,
  formatSignedWalletAmount,
  getBoardWindowIndex,
  getExpeditionLevelFromOrders,
  resolveExpeditionRoute,
  type ActiveExpedition,
  type ExpeditionOrder,
  type ExpeditionVehicleId,
} from './data/expedition';
import {
  computeAutoCompletedStepIds,
  createInitialTutorialState,
  createLegacyCompletedTutorialState,
  getNextIncompleteStepIndex,
  getTutorialRewardLocal,
  loadLocalTutorialState,
  mergeCompletedStep,
  saveLocalTutorialState,
  TUTORIAL_STEPS,
  type TutorialState,
  type TutorialStepId,
} from './data/tutorial';
import {
  SHOP_ITEM_BY_ID,
  type PlayerInventory,
  type ShopItemId,
} from './data/shop';
import {
  canClaimDailyReward,
  DEFAULT_DAILY_REWARD_STATE,
  formatTimeUntilNextDay,
  getNextLocalMidnightMs,
  type DailyRewardState,
} from './data/dailyReward';
import {
  createDefaultDailyEarningsState,
  getLocalDateKey,
  type DailyEarningsState,
} from './data/dailyEarnings';
import { getCountryPriceIndex } from './data/countryEconomy';
import { auth } from './firebase';
import {
  buyExpeditionVehicleInCloud,
  buyShopItemInCloud,
  cancelExpeditionInCloud,
  cancelJobShiftInCloud,
  cancelStudyInCloud,
  claimDailyRewardInCloud,
  claimDiplomaInCloud,
  claimJobShiftInCloud,
  claimTutorialRewardInCloud,
  completeExpeditionInCloud,
  createCloudProfileWithUsername,
  enrollStudyInCloud,
  findMatchingPublicHouse,
  getCountryCapitalName,
  getCountryCurrencyCode,
  getPlayerHouse,
  initializeWalletIfMissing,
  isLegacyDataMigrated,
  isUsernameAvailable,
  loadCloudProfile,
  loadOwnHouseFallback,
  loadPublicHouses,
  logAllLocalStorageKeys,
  markLegacyDataMigrated,
  mergeCloudAndLocalState,
  performStatusActionInCloud,
  readLegacyLocalBundle,
  readMigrationFlag,
  safeMergeUserToCloud,
  savePlayerStatusInCloud,
  saveTitleVisibilityInCloud,
  saveTutorialStateInCloud,
  startExpeditionInCloud,
  startHouseUpgradeInCloud,
  startJobShiftInCloud,
  submitLessonPointsInCloud,
  syncHouseToCloud,
  syncPublicHouseToCloud,
  syncStampToCloud,
  tradeGoldInCloud,
  useInventoryItemInCloud,
  type PublicHouse,
} from './utils/cloudPlayerService';
import {
  scanCapitalHouseSuggestions,
  type HouseSuggestion,
} from './utils/houseSuggestions';
import {
  savePassportProgress,
  spendDiamondInProgress,
  spendGoldInProgress,
  stampCountryInProgress,
  type PassportProgress,
} from './utils/passportStorage';
import {
  evaluateBuildingClaim,
  getDiscountedUpgradeCost,
  loadSuggestionQuota,
  MAX_DAILY_SUGGESTION_REROLLS,
  reconcileHouseTimer,
  saveHouse,
  saveKtp,
  saveSuggestionQuota,
  type PlayerHouse,
  type PlayerKtp,
  type SuggestionQuotaState,
} from './utils/playerStorage';

const TAB_LABELS: Record<Exclude<NavTabId, 'dunia' | 'diri' | 'rumah'>, string> = {
  negara: 'Negara',
  properti: 'Properti',
  aliansi: 'Aliansi',
  berita: 'Berita',
};

const EMPTY_PROGRESS: PassportProgress = {
  gold: 0,
  diamond: 0,
  xp: 0,
  level: 1,
  visited: {},
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [ktp, setKtp] = useState<PlayerKtp | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [onboardingDefaults, setOnboardingDefaults] = useState<{
    username?: string;
    countryCode?: string;
    avatarId?: string;
    error?: string | null;
  }>({});
  const pendingLegacyRef = useRef<{
    progress: PassportProgress;
    house: PlayerHouse | null;
  } | null>(null);

  const [house, setHouse] = useState<PlayerHouse | null>(null);
  const [otherHouses, setOtherHouses] = useState<PublicHouse[]>([]);
  const [selectedOtherHouse, setSelectedOtherHouse] = useState<PublicHouse | null>(null);
  const [progress, setProgress] = useState<PassportProgress>(EMPTY_PROGRESS);
  const [walletCurrency, setWalletCurrency] = useState<string>('');
  const [walletAmount, setWalletAmount] = useState<number>(0);
  const [activeShift, setActiveShift] = useState<ActiveShift | null>(null);
  const [jobSkills, setJobSkills] = useState<JobSkillsMap>({});
  const [education, setEducation] = useState<EducationState>(DEFAULT_EDUCATION_STATE);
  const [titleVisibility, setTitleVisibility] = useState<TitleVisibility>(DEFAULT_TITLE_VISIBILITY);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>(DEFAULT_PLAYER_STATUS);
  const [inventory, setInventory] = useState<PlayerInventory>({});
  const [dailyReward, setDailyReward] = useState<DailyRewardState>(DEFAULT_DAILY_REWARD_STATE);
  const [dailyEarnings, setDailyEarnings] = useState<DailyEarningsState>(() =>
    createDefaultDailyEarningsState(),
  );
  const [dailyRewardLoaded, setDailyRewardLoaded] = useState(false);
  const [isDailyRewardOpen, setIsDailyRewardOpen] = useState(false);
  const [lastDailyClaimInfo, setLastDailyClaimInfo] = useState<{
    day: number;
    amount: number;
    currency: string;
  } | null>(null);
  const dailyAutoOpenedForUidRef = useRef<string | null>(null);
  const lastSyncedPublicProfileSigRef = useRef<string | null>(null);
  const isUpgradingHouseRef = useRef(false);
  const [focusStatusTrigger, setFocusStatusTrigger] = useState(0);
  const [expeditionVehicle, setExpeditionVehicle] = useState<ExpeditionVehicleId | null>(null);
  const [expeditionTotalOrders, setExpeditionTotalOrders] = useState<number>(0);
  const [activeExpedition, setActiveExpedition] = useState<ActiveExpedition | null>(null);
  const [isFollowingTruck, setIsFollowingTruck] = useState(false);
  const [tripSpeed, setTripSpeed] = useState<1 | 2 | 4>(1);
  const handleCycleTripSpeed = useCallback(() => {
    setTripSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1));
  }, []);
  const [expeditionBoardWindow, setExpeditionBoardWindow] = useState<number>(() =>
    getBoardWindowIndex(Date.now()),
  );
  const [tutorialState, setTutorialState] = useState<TutorialState | null>(null);
  const [isTutorialBusy, setIsTutorialBusy] = useState(false);
  const [fallbackPlayerHouse, setFallbackPlayerHouse] = useState<PlayerHouse | null>(null);

  // Non-destructive shared fallback lookup ONLY when primary `house` state is null
  useEffect(() => {
    if (house || !authUser || !ktp) {
      setFallbackPlayerHouse(null);
      return;
    }
    let cancelled = false;
    void loadOwnHouseFallback({
      uid: authUser.uid,
      username: ktp.username,
      countryCode: ktp.countryCode,
    }).then((found) => {
      if (!cancelled) setFallbackPlayerHouse(found);
    });
    return () => {
      cancelled = true;
    };
  }, [house, authUser, ktp]);

  // Single unified player house used by Status, Ekspedisi, Kerja, Gajiku, Gelar, Rumah, and Peta
  const playerHouse = useMemo<PlayerHouse | null>(() => {
    const resolved = getPlayerHouse(house ?? fallbackPlayerHouse, ktp?.countryCode);
    if (!resolved) return null;
    const rawCity = resolved.cityName?.trim() ?? '';
    if (rawCity && rawCity !== '-') return resolved;
    const capital =
      getCountryCapitalName(resolved.countryCode) ||
      getCountryCapitalName(ktp?.countryCode) ||
      '-';
    return { ...resolved, cityName: capital };
  }, [house, fallbackPlayerHouse, ktp?.countryCode]);

  const [isStudyQuizActive, setIsStudyQuizActive] = useState(false);
  const [studyClockTick, setStudyClockTick] = useState(0);

  const studyPhaseInfo = useMemo(
    () =>
      getStudyPhase(education, {
        isQuizActive: isStudyQuizActive,
        nowMs: Date.now(),
      }),
    [education, isStudyQuizActive, studyClockTick],
  );

  // Schedule a single wake-up when quiz cooldown or study completion finishes
  useEffect(() => {
    if (!education.studyingLevel) return;
    const waitMs =
      studyPhaseInfo.phase === 'cooldown' && studyPhaseInfo.cooldownRemainingMs > 0
        ? studyPhaseInfo.cooldownRemainingMs
        : studyPhaseInfo.estimatedRemainingMs > 0 &&
            studyPhaseInfo.phase !== 'ready_to_graduate'
          ? Math.min(studyPhaseInfo.estimatedRemainingMs, 24 * 60 * 60 * 1000)
          : 0;
    if (waitMs <= 0) return;
    const timer = window.setTimeout(() => {
      setStudyClockTick((n) => n + 1);
    }, Math.min(waitMs + 250, 2147483000));
    return () => window.clearTimeout(timer);
  }, [
    education.studyingLevel,
    education.lastLessonAt,
    education.studyStartedAt,
    studyPhaseInfo.phase,
    studyPhaseInfo.cooldownRemainingMs,
    studyPhaseInfo.estimatedRemainingMs,
  ]);

  const studyCooldown = useMemo(
    () =>
      studyPhaseInfo.phase === 'cooldown' &&
      studyPhaseInfo.level &&
      studyPhaseInfo.cooldownEndsAt
        ? { level: studyPhaseInfo.level, cooldownEndsAt: studyPhaseInfo.cooldownEndsAt }
        : null,
    [studyPhaseInfo.phase, studyPhaseInfo.level, studyPhaseInfo.cooldownEndsAt],
  );

  const activeActivity = useMemo<ActiveActivityInfo | null>(
    () =>
      getActiveActivity({
        activeShift,
        education,
        activeExpedition,
        isQuizActive: isStudyQuizActive,
      }),
    [activeShift, education, activeExpedition, isStudyQuizActive, studyClockTick],
  );
  const workBlockingActivity =
    activeActivity && activeActivity.kind !== 'work' ? activeActivity : null;
  const studyBlockingActivity =
    activeActivity && activeActivity.kind !== 'study' ? activeActivity : null;
  const expeditionBlockingActivity =
    activeActivity && activeActivity.kind !== 'expedition' ? activeActivity : null;

  const [suggestionQuota, setSuggestionQuota] = useState<SuggestionQuotaState>(() =>
    loadSuggestionQuota(),
  );

  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPanelOpen, setIsCountryPanelOpen] = useState(false);
  const [isWorldSheetOpen, setIsWorldSheetOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isJobsOpen, setIsJobsOpen] = useState(false);
  const [isExpeditionOpen, setIsExpeditionOpen] = useState(false);
  const [isGajikuOpen, setIsGajikuOpen] = useState(false);
  const [isBelajarOpen, setIsBelajarOpen] = useState(false);
  const [isGelarOpen, setIsGelarOpen] = useState(false);
  const [lastProfileSubMenu, setLastProfileSubMenu] = useState<
    'kerja' | 'gajiku' | 'belajar' | 'gelar' | null
  >(null);
  const [isHouseOpen, setIsHouseOpen] = useState(false);
  const [sheetContinent, setSheetContinent] = useState<ContinentId | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [flyToHouseTrigger, setFlyToHouseTrigger] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [tappedBuilding, setTappedBuilding] = useState<TappedBuildingInfo | null>(null);
  const [wrongCountryName, setWrongCountryName] = useState<string | null>(null);
  const [isHousePopupOpen, setIsHousePopupOpen] = useState(false);

  const [suggestions, setSuggestions] = useState<HouseSuggestion[]>([]);
  const [isScanningSuggestions, setIsScanningSuggestions] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState<HouseSuggestion | null>(null);
  const [suggestionFlyTrigger, setSuggestionFlyTrigger] = useState(0);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const hydratedHouseRef = useRef<PlayerHouse | null>(null);
  hydratedHouseRef.current = house;
  const playerStatusRef = useRef<PlayerStatus>(playerStatus);
  playerStatusRef.current = playerStatus;
  const tutorialStateRef = useRef<TutorialState | null>(tutorialState);
  tutorialStateRef.current = tutorialState;

  // Auth gate & Firestore hydration + one-time legacy localStorage migration
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setAuthUser(null);
        setAuthReady(true);
        setProfileLoading(false);
        setKtp(null);
        setHouse(null);
        setOtherHouses([]);
        setSelectedOtherHouse(null);
        setProgress(EMPTY_PROGRESS);
        setWalletCurrency('');
        setWalletAmount(0);
        setActiveShift(null);
        setJobSkills({});
        setEducation(DEFAULT_EDUCATION_STATE);
        setTitleVisibility(DEFAULT_TITLE_VISIBILITY);
        setPlayerStatus(DEFAULT_PLAYER_STATUS);
        setInventory({});
        setDailyReward(DEFAULT_DAILY_REWARD_STATE);
        setDailyRewardLoaded(false);
        setIsDailyRewardOpen(false);
        setLastDailyClaimInfo(null);
        dailyAutoOpenedForUidRef.current = null;
        lastSyncedPublicProfileSigRef.current = null;
        setFocusStatusTrigger(0);
        setExpeditionVehicle(null);
        setExpeditionTotalOrders(0);
        setActiveExpedition(null);
        setTutorialState(null);
        setIsFollowingTruck(false);
        setIsOnboardingOpen(false);
        setOnboardingDefaults({});
        pendingLegacyRef.current = null;
        setSelectedCountry(null);
        setIsCountryPanelOpen(false);
        setIsWorldSheetOpen(false);
        setIsProfileOpen(false);
        setIsJobsOpen(false);
        setIsExpeditionOpen(false);
        setIsGajikuOpen(false);
        setIsBelajarOpen(false);
        setIsGelarOpen(false);
        setLastProfileSubMenu(null);
        setIsHouseOpen(false);
        setIsChatOpen(false);
        setActiveSuggestion(null);
        setSuggestions([]);
        setTappedBuilding(null);
        setWrongCountryName(null);
        return;
      }

      setAuthUser(user);
      setAuthReady(true);
      setProfileLoading(true);
      setOnboardingDefaults({});
      pendingLegacyRef.current = null;

      try {
        logAllLocalStorageKeys('login');
        console.log('[Terranoova Migration Debug] Current migration flag:', readMigrationFlag());

        const cloudState = await loadCloudProfile(user.uid);
        if (!active) return;
        console.log('[Terranoova Migration Debug] Cloud profile exists?:', Boolean(cloudState), cloudState);

        if (cloudState) {
          // Merge cloud and local per field, keeping whichever side has non-empty data
          const flag = readMigrationFlag();
          const canMergeLocal =
            !flag || flag.uid === user.uid || flag.source === 'cloud_loaded';

          let finalState = cloudState;
          if (canMergeLocal) {
            const localBundle = readLegacyLocalBundle();
            const { merged, backfillPayload } = mergeCloudAndLocalState(
              cloudState,
              localBundle,
            );
            finalState = merged;

            if (backfillPayload) {
              console.log(
                '[Terranoova Save Guard] Backfill field dari lokal ke cloud:',
                Object.keys(backfillPayload),
              );
              void safeMergeUserToCloud(user.uid, backfillPayload).catch(() => {});
            }

            // Persist merged data safely to localStorage using guarded savers
            saveKtp(finalState.ktp);
            savePassportProgress(finalState.progress);
            if (finalState.house) {
              saveHouse(finalState.house);
            }
          }

          setKtp(finalState.ktp);
          setProgress(finalState.progress);
          setHouse(finalState.house);
          setWalletCurrency(finalState.work.walletCurrency);
          setWalletAmount(finalState.work.walletAmount);
          setActiveShift(finalState.work.activeShift);
          setJobSkills(finalState.work.jobSkills);
          setEducation(finalState.education);
          setTitleVisibility(finalState.titleVisibility);
          setPlayerStatus(finalState.status);
          setInventory(finalState.inventory);
          setDailyReward(finalState.dailyReward);
          setDailyEarnings(finalState.dailyEarnings);
          setDailyRewardLoaded(true);
          setExpeditionVehicle(finalState.expedition.vehicle);
          setExpeditionTotalOrders(finalState.expedition.totalOrders);
          setActiveExpedition(finalState.expedition.activeTrip);
          setIsOnboardingOpen(false);
          {
            const autoDone = computeAutoCompletedStepIds({
              hasKtp: true,
              hasHouse: Boolean(finalState.house),
              hasWorked:
                Boolean(finalState.work.activeShift) ||
                getTotalCompletedShifts(finalState.work.jobSkills) > 0,
              hasStudied:
                Boolean(finalState.education.studyingLevel) ||
                finalState.education.educationLevel !== 'SD' ||
                finalState.education.studyPointsFromLessons > 0,
              hasExpedition:
                Boolean(finalState.expedition.activeTrip) ||
                finalState.expedition.totalOrders > 0,
            });
            const existingTut = finalState.tutorial ?? loadLocalTutorialState(user.uid);
            let resolvedTut: TutorialState;
            if (!existingTut) {
              if (finalState.house) {
                // Old player with KTP + house: do NOT auto-open tutorial
                resolvedTut = createLegacyCompletedTutorialState(autoDone);
              } else {
                const nextStep = getNextIncompleteStepIndex(0, autoDone);
                resolvedTut = {
                  ...createInitialTutorialState(),
                  step: nextStep,
                  completedSteps: autoDone,
                };
              }
            } else {
              const mergedDone = Array.from(new Set([...existingTut.completedSteps, ...autoDone]));
              resolvedTut = {
                ...existingTut,
                completedSteps: mergedDone,
                step:
                  existingTut.completed || existingTut.skipped
                    ? existingTut.step
                    : getNextIncompleteStepIndex(existingTut.step, mergedDone),
              };
            }
            saveLocalTutorialState(user.uid, resolvedTut);
            setTutorialState(resolvedTut);
          }
          if (!flag) {
            markLegacyDataMigrated(user.uid, 'cloud_loaded', finalState.ktp.username);
          }
          // Auto-initialize or persist decayed status (energy/health/social/lastAt) via merge: true
          if (finalState.statusNeedsInit) {
            void savePlayerStatusInCloud(user.uid, finalState.status).catch(() => {});
          }
          // Auto-initialize wallet with balance 0 for older accounts without overwriting existing data
          if (finalState.work.walletNeedsInit) {
            void initializeWalletIfMissing(user.uid, finalState.ktp.countryCode).then((init) => {
              if (!active || !init) return;
              setWalletCurrency(init.walletCurrency);
              setWalletAmount(init.walletAmount);
              setActiveShift(init.activeShift);
              setJobSkills(init.jobSkills);
            });
          }
          // If house upgrade timer finished while offline, sync the completed level once
          if (finalState.house && finalState.houseTimerCompleted) {
            void syncHouseToCloud(user.uid, finalState.house).catch(() => {});
          }
          // Public house profile (avatar, level, visible titles, wealth total when enabled)
          // is synced immediately by the publicProfileSyncSignature effect once loading completes.
          // Auto-complete any activity whose finish time already passed while player was away
          const loginNowMs = Date.now();
          if (finalState.work.activeShift && loginNowMs >= finalState.work.activeShift.endsAt) {
            const finishedShift = finalState.work.activeShift;
            void claimJobShiftInCloud(
              user.uid,
              finishedShift.shiftId,
              finalState.ktp.countryCode,
              getLocalDateKey(),
            )
              .then((res) => {
                if (!active || !res.ok) return;
                setActiveShift(null);
                setWalletCurrency(res.walletCurrency);
                setWalletAmount(res.walletAmount);
                setJobSkills(res.jobSkills);
                setDailyEarnings(res.dailyEarnings);
                setProgress((prev) => {
                  const next: PassportProgress = {
                    ...prev,
                    xp: res.xp,
                    level: res.level,
                  };
                  savePassportProgress(next);
                  return next;
                });
                const jobName = JOB_BY_ID[res.jobId]?.name ?? 'Kerja';
                const formatted = formatWalletAmount(res.reward, res.walletCurrency);
                setNotice(
                  `Shift ${jobName} selesai saat kamu keluar! +${formatted} & +${res.xpGained} XP masuk Dompet.`,
                );
              })
              .catch(() => {});
          }
          if (
            finalState.education.studyingLevel &&
            computeStudyProgress(finalState.education, loginNowMs)?.canGraduate
          ) {
            const finishedLevel = finalState.education.studyingLevel;
            void claimDiplomaInCloud(user.uid, finishedLevel)
              .then((res) => {
                if (!active || !res.ok) return;
                setEducation(res.education);
                const bonus = getEducationBonusPct(res.graduatedLevel);
                setNotice(
                  `Belajar ${res.graduatedLevel} selesai saat kamu keluar! Ijazah diterima (+${bonus}% upah) & kegiatan kini bebas.`,
                );
              })
              .catch(() => {});
          }
          if (
            finalState.expedition.activeTrip &&
            loginNowMs >=
              finalState.expedition.activeTrip.startedAt +
                finalState.expedition.activeTrip.durationSec * 1000
          ) {
            void completeExpeditionInCloud(
              user.uid,
              finalState.ktp.countryCode,
              getLocalDateKey(),
            )
              .then((res) => {
                if (!active || !res.ok) return;
                setActiveExpedition(null);
                setIsFollowingTruck(false);
                setWalletCurrency(res.walletCurrency);
                setWalletAmount(res.walletAmount);
                setExpeditionTotalOrders(res.totalOrders);
                setDailyEarnings(res.dailyEarnings);
                if (res.status) setPlayerStatus(res.status);
                setNotice(
                  `Ekspedisi selesai saat kamu keluar! ${formatSignedWalletAmount(res.netPaid, res.walletCurrency)} masuk Dompet.`,
                );
              })
              .catch(() => {});
          }
          void loadPublicHouses(user.uid).then((list) => {
            if (active) setOtherHouses(list);
          });
          return;
        }

        // Cloud account is empty -> check localStorage BEFORE deciding to show Urus KTP
        const alreadyMigrated = isLegacyDataMigrated(user.uid);
        console.log('[Terranoova Migration Debug] isLegacyDataMigrated?:', alreadyMigrated);

        if (!alreadyMigrated) {
          const legacy = readLegacyLocalBundle();
          if (legacy.hasAnyData && legacy.ktp) {
            console.log('[Terranoova Migration Debug] Attempting auto-migration to Firestore for uid:', user.uid);
            const migrated = await createCloudProfileWithUsername({
              user,
              ktp: legacy.ktp,
              initialProgress: legacy.progress,
              initialHouse: legacy.house,
            });
            if (!active) return;
            console.log('[Terranoova Migration Debug] Auto-migration result:', migrated);

            if (migrated.ok) {
              markLegacyDataMigrated(user.uid, 'migrated', migrated.state.ktp.username);
              setKtp(migrated.state.ktp);
              setProgress(migrated.state.progress);
              setHouse(migrated.state.house);
              setWalletCurrency(migrated.state.work.walletCurrency);
              setWalletAmount(migrated.state.work.walletAmount);
              setActiveShift(migrated.state.work.activeShift);
              setJobSkills(migrated.state.work.jobSkills);
              setEducation(migrated.state.education);
              setTitleVisibility(migrated.state.titleVisibility);
              setPlayerStatus(migrated.state.status);
              setInventory(migrated.state.inventory);
              setDailyReward(migrated.state.dailyReward);
              setDailyEarnings(migrated.state.dailyEarnings);
              setDailyRewardLoaded(true);
              setExpeditionVehicle(migrated.state.expedition.vehicle);
              setExpeditionTotalOrders(migrated.state.expedition.totalOrders);
              setActiveExpedition(migrated.state.expedition.activeTrip);
              setIsOnboardingOpen(false);
              if (migrated.state.house) {
                void syncPublicHouseToCloud(
                  user.uid,
                  migrated.state.ktp,
                  migrated.state.house,
                ).catch(() => {});
              }
              void loadPublicHouses(user.uid).then((list) => {
                if (active) setOtherHouses(list);
              });
              setNotice('Data lamamu berhasil dipindahkan ke cloud.');
              return;
            }

            // Old username is already taken or invalid -> prefill old username/country/avatar and carry over gold/xp/stamps/house
            pendingLegacyRef.current = {
              progress: legacy.progress,
              house: legacy.house,
            };
            setOnboardingDefaults({
              username: legacy.ktp.username,
              countryCode: legacy.ktp.countryCode,
              avatarId: legacy.ktp.avatarId,
              error:
                migrated.reason === 'username_taken'
                  ? 'Username lama sudah dipakai, coba yang lain'
                  : 'Format username lama tidak valid. Gunakan 3–20 karakter huruf, angka, atau underscore.',
            });
            setKtp(null);
            setProgress(legacy.progress);
            setHouse(legacy.house);
            setIsOnboardingOpen(true);
            return;
          }

          if (legacy.hasAnyData) {
            console.log('[Terranoova Migration Debug] Legacy progress/house found without KTP; carrying over to onboarding.');
            pendingLegacyRef.current = {
              progress: legacy.progress,
              house: legacy.house,
            };
            setProgress(legacy.progress);
            setHouse(legacy.house);
          }
        }

        setKtp(null);
        {
          const savedLocalTut = loadLocalTutorialState(user.uid);
          const initTut = savedLocalTut ?? createInitialTutorialState();
          saveLocalTutorialState(user.uid, initTut);
          setTutorialState(initTut);
        }
        setIsOnboardingOpen(true);
      } catch (err) {
        if (!active) return;
        console.error('[Terranoova Migration Debug] Error saat memuat/migrasi akun:', err);
        setNotice('Gagal memuat atau memindahkan data akun. Cek koneksi lalu muat ulang.');
        setIsOnboardingOpen(true);
      } finally {
        if (active) setProfileLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const isErr = notice.startsWith('Gagal');
    const timer = window.setTimeout(() => setNotice(null), isErr ? 5500 : 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Keep real-time house construction timer reconciled even when Menu Rumah is closed
  useEffect(() => {
    if (!house || house.pendingLevel === null || house.buildEndsAt === null) return;
    const uid = authUser?.uid;
    const timer = window.setInterval(() => {
      const current = hydratedHouseRef.current;
      if (!current) return;
      const reconciled = reconcileHouseTimer(current, Date.now());
      if (reconciled !== current) {
        hydratedHouseRef.current = reconciled;
        saveHouse(reconciled);
        setHouse(reconciled);
        setNotice(`Pembangunan selesai! Rumahmu kini Level ${reconciled.level}.`);
        if (uid) {
          void syncHouseToCloud(uid, reconciled).catch(() => {
            setNotice('Gagal menyinkronkan level rumah ke cloud.');
          });
          if (ktp) {
            void syncPublicHouseToCloud(uid, ktp, reconciled).catch(() => {});
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [house?.pendingLevel, house?.buildEndsAt, authUser?.uid, ktp]);

  const citizenshipCountry = useMemo(() => {
    if (!ktp) return null;
    return ALL_COUNTRIES.find((c) => c.code === ktp.countryCode) ?? null;
  }, [ktp]);

  const selectedContinent = selectedCountry
    ? getContinentById(selectedCountry.continent)
    : null;

  const clearBuildingPopup = useCallback(() => {
    setTappedBuilding(null);
    setWrongCountryName(null);
    setIsHousePopupOpen(false);
    setSelectedOtherHouse(null);
  }, []);

  const handleMapReady = useCallback((map: maplibregl.Map | null) => {
    mapInstanceRef.current = map;
  }, []);

  const handleCreateKtp = useCallback(
    async (newKtp: PlayerKtp): Promise<{ ok: boolean; error?: string }> => {
      if (!authUser) {
        return { ok: false, error: 'Silakan login terlebih dahulu.' };
      }

      const available = await isUsernameAvailable(newKtp.username).catch(() => null);
      if (available === null) {
        return { ok: false, error: 'Gagal memeriksa username. Periksa koneksi internetmu.' };
      }
      if (!available) {
        return { ok: false, error: 'Username sudah dipakai, coba yang lain' };
      }

      const legacy = pendingLegacyRef.current;
      const baseTut = tutorialStateRef.current ?? loadLocalTutorialState(authUser.uid) ?? createInitialTutorialState();
      const ktpCompletedTut = mergeCompletedStep(mergeCompletedStep(baseTut, 'welcome'), 'ktp');
      try {
        const result = await createCloudProfileWithUsername({
          user: authUser,
          ktp: newKtp,
          initialProgress: legacy?.progress,
          initialHouse: legacy?.house,
          initialTutorial: ktpCompletedTut,
        });

        if (!result.ok) {
          if (result.reason === 'username_taken') {
            return { ok: false, error: 'Username sudah dipakai, coba yang lain' };
          }
          if (result.reason === 'invalid_username') {
            return {
              ok: false,
              error: 'Username harus 3–20 karakter (hanya huruf, angka, atau underscore).',
            };
          }
          const existing = await loadCloudProfile(authUser.uid);
          if (existing) {
            setKtp(existing.ktp);
            setProgress(existing.progress);
            setHouse(existing.house);
            setWalletCurrency(existing.work.walletCurrency);
            setWalletAmount(existing.work.walletAmount);
            setActiveShift(existing.work.activeShift);
            setJobSkills(existing.work.jobSkills);
            setEducation(existing.education);
            setTitleVisibility(existing.titleVisibility);
            setPlayerStatus(existing.status);
            setInventory(existing.inventory);
            setDailyReward(existing.dailyReward);
            setDailyEarnings(existing.dailyEarnings);
            setDailyRewardLoaded(true);
            setExpeditionVehicle(existing.expedition.vehicle);
            setExpeditionTotalOrders(existing.expedition.totalOrders);
            setActiveExpedition(existing.expedition.activeTrip);
            markLegacyDataMigrated(authUser.uid);
            pendingLegacyRef.current = null;
            return { ok: true };
          }
          return { ok: false, error: 'Akun sudah memiliki KTP.' };
        }

        markLegacyDataMigrated(
          authUser.uid,
          legacy ? 'migrated' : 'new_ktp',
          result.state.ktp.username,
        );
        pendingLegacyRef.current = null;

        saveKtp(result.state.ktp);
        savePassportProgress(result.state.progress);
        if (result.state.house) {
          saveHouse(result.state.house);
          void syncPublicHouseToCloud(authUser.uid, result.state.ktp, result.state.house).catch(
            () => {},
          );
        }
        void loadPublicHouses(authUser.uid).then(setOtherHouses);
        setKtp(result.state.ktp);
        setProgress(result.state.progress);
        setHouse(result.state.house);
        setWalletCurrency(result.state.work.walletCurrency);
        setWalletAmount(result.state.work.walletAmount);
        setActiveShift(result.state.work.activeShift);
        setJobSkills(result.state.work.jobSkills);
        setEducation(result.state.education);
        setTitleVisibility(result.state.titleVisibility);
        setPlayerStatus(result.state.status);
        setInventory(result.state.inventory);
        setDailyReward(result.state.dailyReward);
        setDailyEarnings(result.state.dailyEarnings);
        setDailyRewardLoaded(true);
        saveLocalTutorialState(authUser.uid, ktpCompletedTut);
        setTutorialState(ktpCompletedTut);
        return { ok: true };
      } catch (err) {
        console.error('[Terranoova Migration Debug] Gagal menyimpan KTP:', err);
        return { ok: false, error: 'Gagal menyimpan KTP ke server. Coba lagi.' };
      }
    },
    [authUser],
  );

  const handleStartHunting = useCallback((createdKtp: PlayerKtp) => {
    setIsOnboardingOpen(false);
    const homeCountry = ALL_COUNTRIES.find((c) => c.code === createdKtp.countryCode) ?? null;
    if (homeCountry) {
      setSelectedCountry(homeCountry);
      setIsCountryPanelOpen(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      setIsProfileOpen(false);
      setIsJobsOpen(false);
      setIsExpeditionOpen(false);
      setIsGajikuOpen(false);
      setIsBelajarOpen(false);
      setIsGelarOpen(false);
      setIsFollowingTruck(false);
      await signOut(auth);
    } catch {
      setNotice('Gagal keluar dari akun. Coba lagi.');
    }
  }, []);

  const handleOpenWorldSheet = useCallback(() => {
    setIsChatOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsExpeditionOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    clearBuildingPopup();
    setSheetContinent(null);
    setIsWorldSheetOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenContinentSheet = useCallback(
    (continentId: ContinentId) => {
      setIsChatOpen(false);
      setIsProfileOpen(false);
      setIsJobsOpen(false);
      setIsExpeditionOpen(false);
      setIsGajikuOpen(false);
      setIsBelajarOpen(false);
      setIsGelarOpen(false);
      setIsHouseOpen(false);
      clearBuildingPopup();
      setSheetContinent(continentId);
      setIsWorldSheetOpen(true);
    },
    [clearBuildingPopup],
  );

  const handleSelectCountry = useCallback(
    (country: Country) => {
      setSelectedCountry(country);
      setIsCountryPanelOpen(false);
      setIsWorldSheetOpen(false);
      setIsProfileOpen(false);
      setIsJobsOpen(false);
      setIsExpeditionOpen(false);
      setIsGajikuOpen(false);
      setIsBelajarOpen(false);
      setIsGelarOpen(false);
      setIsHouseOpen(false);
      setIsChatOpen(false);
      setActiveSuggestion(null);
      clearBuildingPopup();
      setSheetContinent(null);
      setNotice(null);
    },
    [clearBuildingPopup],
  );

  const handleFlyEnd = useCallback((country: Country) => {
    setSelectedCountry((current) => {
      if (current?.code === country.code) {
        setIsCountryPanelOpen(true);
      }
      return current;
    });
  }, []);

  const handleResetWorld = useCallback(() => {
    setSelectedCountry(null);
    setIsCountryPanelOpen(false);
    setActiveSuggestion(null);
    clearBuildingPopup();
    setResetTrigger((prev) => prev + 1);
  }, [clearBuildingPopup]);

  const handleStampCountry = useCallback(
    (country: Country): { rewarded: boolean; leveledUp: boolean } => {
      if (!isCountryPanelOpen || selectedCountry?.code !== country.code) {
        return { rewarded: false, leveledUp: false };
      }
      const stamped = stampCountryInProgress(progress, country.code);
      if (stamped.rewarded) {
        setProgress(stamped.next);
        if (authUser && ktp) {
          void syncStampToCloud(authUser.uid, stamped.next, country.code).catch(() => {
            setNotice('Gagal menyimpan cap paspor ke cloud.');
          });
        }
      }
      return { rewarded: stamped.rewarded, leveledUp: stamped.leveledUp };
    },
    [isCountryPanelOpen, selectedCountry?.code, progress, authUser, ktp],
  );

  const handleRequestSuggestions = useCallback(async () => {
    if (!citizenshipCountry || house || isScanningSuggestions) return;
    setIsScanningSuggestions(true);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setActiveSuggestion(null);
    try {
      const freshQuota = loadSuggestionQuota();
      setSuggestionQuota(freshQuota);
      const result = await scanCapitalHouseSuggestions(
        mapInstanceRef.current,
        citizenshipCountry,
        freshQuota.excludedKeys,
        freshQuota.rerollsUsed,
        otherHouses,
      );
      setSuggestions(result);
    } finally {
      setIsScanningSuggestions(false);
    }
  }, [citizenshipCountry, house, isScanningSuggestions, clearBuildingPopup, otherHouses]);

  const handleRerollSuggestions = useCallback(async () => {
    if (!citizenshipCountry || house || isScanningSuggestions) return;
    const currentQuota = loadSuggestionQuota();
    if (currentQuota.rerollsUsed >= MAX_DAILY_SUGGESTION_REROLLS) {
      setSuggestionQuota(currentQuota);
      setNotice('Jatah Saran Lain hari ini sudah habis (maks. 5 kali).');
      return;
    }

    setIsScanningSuggestions(true);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setActiveSuggestion(null);
    try {
      const nextExcluded = Array.from(
        new Set([...currentQuota.excludedKeys, ...suggestions.map((s) => s.key)]),
      );
      const nextQuota: SuggestionQuotaState = {
        dateKey: currentQuota.dateKey,
        rerollsUsed: currentQuota.rerollsUsed + 1,
        excludedKeys: nextExcluded,
      };
      saveSuggestionQuota(nextQuota);
      setSuggestionQuota(nextQuota);

      const result = await scanCapitalHouseSuggestions(
        mapInstanceRef.current,
        citizenshipCountry,
        nextExcluded,
        nextQuota.rerollsUsed,
        otherHouses,
      );
      setSuggestions(result);
    } finally {
      setIsScanningSuggestions(false);
    }
  }, [citizenshipCountry, house, isScanningSuggestions, suggestions, clearBuildingPopup, otherHouses]);

  const handleViewSuggestion = useCallback(
    (sug: HouseSuggestion) => {
      setIsHouseOpen(false);
      setIsCountryPanelOpen(false);
      clearBuildingPopup();
      if (citizenshipCountry) {
        setSelectedCountry(citizenshipCountry);
      }
      setActiveSuggestion(sug);
      setSuggestionFlyTrigger((prev) => prev + 1);
    },
    [citizenshipCountry, clearBuildingPopup],
  );

  const handleBackToSuggestions = useCallback(() => {
    setActiveSuggestion(null);
    setIsHouseOpen(true);
  }, []);

  const handleClaimSuggestedHouse = useCallback(
    (sug: HouseSuggestion) => {
      if (!ktp || house) return;
      const owned = findMatchingPublicHouse(otherHouses, sug.lng, sug.lat, [sug.lng, sug.lat]);
      if (owned) {
        setActiveSuggestion(null);
        setSelectedOtherHouse(owned);
        return;
      }
      const homeCountry = citizenshipCountry ?? selectedCountry;
      const newHouse: PlayerHouse = {
        countryCode: ktp.countryCode,
        countryName: homeCountry?.name ?? ktp.countryCode,
        cityName: sug.cityName || homeCountry?.capital || '-',
        lng: sug.lng,
        lat: sug.lat,
        footprintRing: sug.footprintRing,
        baseAreaM2: sug.areaM2,
        isRare: sug.tier.id === 'sangat_langka',
        tier: sug.tier.id,
        tierLabel: sug.tier.label,
        incomeBonusPct: sug.tier.incomeBonusPct,
        category: sug.category,
        categoryLabel: sug.categoryLabel,
        categoryBonusLabel: sug.categoryBonusLabel,
        categoryIncomeBonusPct: sug.categoryIncomeBonusPct,
        upgradeDiscountPct: sug.upgradeDiscountPct,
        distanceFromCenterM: sug.distanceFromCenterM,
        level: 1,
        pendingLevel: null,
        buildStartedAt: null,
        buildEndsAt: null,
        claimedAtIso: new Date().toISOString(),
        status: 'tidak_dijual',
        price: null,
      };
      saveHouse(newHouse);
      setHouse(newHouse);
      setActiveSuggestion(null);
      setSuggestions([]);
      clearBuildingPopup();
      setNotice(`Rumah pertamamu berdiri: Pondok Atap Daun (${sug.categoryLabel})!`);
      if (authUser) {
        void syncHouseToCloud(authUser.uid, newHouse).catch(() => {
          setNotice('Gagal menyimpan rumah ke cloud.');
        });
        void syncPublicHouseToCloud(authUser.uid, ktp, newHouse).catch(() => {});
      }
    },
    [ktp, house, otherHouses, citizenshipCountry, selectedCountry, clearBuildingPopup, authUser],
  );

  const handleOtherHouseTap = useCallback(
    (other: PublicHouse) => {
      if (isWorldSheetOpen || isProfileOpen || isJobsOpen || isGajikuOpen || isBelajarOpen || isGelarOpen || isHouseOpen || isChatOpen || isOnboardingOpen) {
        return;
      }
      setIsCountryPanelOpen(false);
      setActiveSuggestion(null);
      setTappedBuilding(null);
      setWrongCountryName(null);
      setIsHousePopupOpen(false);
      setSelectedOtherHouse(other);
    },
    [isWorldSheetOpen, isProfileOpen, isJobsOpen, isGajikuOpen, isBelajarOpen, isGelarOpen, isHouseOpen, isChatOpen, isOnboardingOpen],
  );

  const handleBuildingTap = useCallback(
    (info: TappedBuildingInfo) => {
      if (isWorldSheetOpen || isProfileOpen || isJobsOpen || isGajikuOpen || isBelajarOpen || isGelarOpen || isHouseOpen || isChatOpen || isOnboardingOpen) {
        return;
      }

      const owned = findMatchingPublicHouse(
        otherHouses,
        info.centroid[0],
        info.centroid[1],
        info.centroid,
      );
      if (owned) {
        handleOtherHouseTap(owned);
        return;
      }

      if (!ktp || house) return;

      setIsCountryPanelOpen(false);
      setActiveSuggestion(null);
      setSelectedOtherHouse(null);

      if (selectedCountry && selectedCountry.code !== ktp.countryCode) {
        setTappedBuilding(null);
        setWrongCountryName(citizenshipCountry?.name ?? ktp.countryCode);
        return;
      }

      setWrongCountryName(null);
      setTappedBuilding(info);
    },
    [
      ktp,
      house,
      otherHouses,
      handleOtherHouseTap,
      selectedCountry,
      citizenshipCountry,
      isWorldSheetOpen,
      isProfileOpen,
      isJobsOpen,
      isGajikuOpen,
      isBelajarOpen,
      isGelarOpen,
      isHouseOpen,
      isChatOpen,
      isOnboardingOpen,
    ],
  );

  const handleClaimHouse = useCallback(
    (info: TappedBuildingInfo) => {
      if (!ktp || house) return;
      const owned = findMatchingPublicHouse(
        otherHouses,
        info.centroid[0],
        info.centroid[1],
        info.centroid,
      );
      if (owned) {
        handleOtherHouseTap(owned);
        return;
      }
      const evaluation = evaluateBuildingClaim(info.areaM2);
      if (!evaluation.claimable || !evaluation.tier) return;
      const homeCountry = citizenshipCountry ?? selectedCountry;
      const newHouse: PlayerHouse = {
        countryCode: ktp.countryCode,
        countryName: homeCountry?.name ?? ktp.countryCode,
        cityName: info.cityName || homeCountry?.capital || '-',
        streetAddress: info.streetAddress,
        lng: info.centroid[0],
        lat: info.centroid[1],
        footprintRing: info.footprintRing,
        baseAreaM2: info.areaM2,
        isRare: evaluation.tier.id === 'sangat_langka',
        tier: evaluation.tier.id,
        tierLabel: evaluation.tier.label,
        incomeBonusPct: evaluation.tier.incomeBonusPct,
        level: 1,
        pendingLevel: null,
        buildStartedAt: null,
        buildEndsAt: null,
        claimedAtIso: new Date().toISOString(),
        status: 'tidak_dijual',
        price: null,
      };
      saveHouse(newHouse);
      setHouse(newHouse);
      setActiveSuggestion(null);
      setSuggestions([]);
      clearBuildingPopup();
      setNotice('Rumah pertamamu berdiri: Level 1 Pondok Atap Daun!');
      if (authUser) {
        void syncHouseToCloud(authUser.uid, newHouse).catch(() => {
          setNotice('Gagal menyimpan rumah ke cloud.');
        });
        void syncPublicHouseToCloud(authUser.uid, ktp, newHouse).catch(() => {});
      }
    },
    [
      ktp,
      house,
      otherHouses,
      handleOtherHouseTap,
      citizenshipCountry,
      selectedCountry,
      clearBuildingPopup,
      authUser,
    ],
  );

  const handleStartUpgrade = useCallback(() => {
    if (!house || house.pendingLevel !== null || house.level >= 10) return;
    if (isUpgradingHouseRef.current) return;

    const nextDef = HOUSE_LEVELS[house.level];
    const effectiveCost = getDiscountedUpgradeCost(
      nextDef.costGold,
      house.upgradeDiscountPct ?? 0,
      getCountryPriceIndex(house.countryCode),
    );
    const updatedProgress = spendGoldInProgress(progress, effectiveCost);
    if (!updatedProgress) return;

    // Guest / offline fallback (no cloud account)
    if (!authUser || !ktp) {
      const now = Date.now();
      const updatedHouse: PlayerHouse = {
        ...house,
        pendingLevel: nextDef.level,
        buildStartedAt: now,
        buildEndsAt: now + nextDef.durationSec * 1000,
      };
      setProgress(updatedProgress);
      saveHouse(updatedHouse);
      setHouse(updatedHouse);
      return;
    }

    const prevProgress = progress;
    const prevHouse = house;
    const now = Date.now();
    isUpgradingHouseRef.current = true;

    void startHouseUpgradeInCloud(authUser.uid, {
      targetLevel: nextDef.level,
      costGold: effectiveCost,
      durationSec: nextDef.durationSec,
      fallbackHouse: prevHouse,
      startedAtMs: now,
    })
      .then((res) => {
        if (!res.ok) {
          if (typeof res.gold === 'number') {
            setProgress((prev) => {
              const synced: PassportProgress = { ...prev, gold: res.gold! };
              savePassportProgress(synced);
              return synced;
            });
          } else {
            setProgress(prevProgress);
            savePassportProgress(prevProgress);
          }
          if (res.house) {
            hydratedHouseRef.current = res.house;
            saveHouse(res.house);
            setHouse(res.house);
          } else {
            hydratedHouseRef.current = prevHouse;
            saveHouse(prevHouse);
            setHouse(prevHouse);
          }
          if (res.reason === 'insufficient_gold') {
            setNotice(
              `Gold tidak cukup (butuh ${res.requiredGold ?? effectiveCost} Gold, kamu punya ${res.gold ?? prevProgress.gold} Gold).`,
            );
          } else if (res.reason === 'already_upgrading') {
            setNotice('Rumah sedang dalam proses pembangunan.');
          } else if (res.reason === 'max_level') {
            setNotice('Rumah sudah mencapai level maksimal.');
          } else {
            setNotice('Gagal memulai upgrade rumah. Gold dan timer tidak diubah.');
          }
          return;
        }

        setProgress((prev) => {
          const next: PassportProgress = {
            ...prev,
            gold: res.gold,
          };
          savePassportProgress(next);
          return next;
        });
        hydratedHouseRef.current = res.house;
        saveHouse(res.house);
        setHouse(res.house);
        setNotice(`Upgrade ke Level ${res.house.pendingLevel} dimulai (-${res.costGold} Gold)!`);
      })
      .catch(() => {
        setProgress(prevProgress);
        savePassportProgress(prevProgress);
        hydratedHouseRef.current = prevHouse;
        saveHouse(prevHouse);
        setHouse(prevHouse);
        setNotice('Gagal mengupgrade rumah. Gold dan timer dikembalikan seperti semula.');
      })
      .finally(() => {
        isUpgradingHouseRef.current = false;
      });
  }, [house, progress, authUser, ktp]);

  const handleInstantFinish = useCallback(() => {
    if (!house || house.pendingLevel === null || house.buildEndsAt === null) return;
    const remainingMs = Math.max(0, house.buildEndsAt - Date.now());
    const diamondCost = getInstantFinishDiamondCost(remainingMs);
    const updatedProgress = spendDiamondInProgress(progress, diamondCost);
    if (!updatedProgress) return;

    const finishedHouse: PlayerHouse = {
      ...house,
      level: Math.max(house.level, Math.min(10, house.pendingLevel)),
      pendingLevel: null,
      buildStartedAt: null,
      buildEndsAt: null,
    };
    setProgress(updatedProgress);
    saveHouse(finishedHouse);
    setHouse(finishedHouse);
    setNotice(`Selesai! Rumahmu sekarang Level ${finishedHouse.level}.`);
    if (authUser && ktp) {
      void syncHouseToCloud(authUser.uid, finishedHouse, {
        diamond: updatedProgress.diamond,
      }).catch(() => {
        setNotice('Gagal menyinkronkan rumah ke cloud.');
      });
      void syncPublicHouseToCloud(authUser.uid, ktp, finishedHouse).catch(() => {});
    }
  }, [house, progress, authUser, ktp]);

  const persistTutorial = useCallback(
    (next: TutorialState, syncCloud = true) => {
      setTutorialState(next);
      if (!authUser) return;
      saveLocalTutorialState(authUser.uid, next);
      if (syncCloud && ktp) {
        void saveTutorialStateInCloud(authUser.uid, next).catch(() => {});
      }
    },
    [authUser, ktp],
  );

  const completeTutorialStep = useCallback(
    (stepId: TutorialStepId) => {
      const current = tutorialStateRef.current;
      if (!current || current.completed || current.skipped) return;
      const next = mergeCompletedStep(current, stepId);
      if (next === current) return;
      persistTutorial(next, true);
    },
    [persistTutorial],
  );

  const handleTutorialAdvance = useCallback(async () => {
    const current = tutorialStateRef.current;
    if (!current || isTutorialBusy) return;
    const activeDef = TUTORIAL_STEPS[current.step];
    if (!activeDef) return;

    if (activeDef.id === 'closing') {
      const doneSet = new Set(current.completedSteps);
      doneSet.add('closing');
      const finalState: TutorialState = {
        ...current,
        completedSteps: Array.from(doneSet),
        completed: true,
        skipped: false,
        dismissed: true,
        updatedAt: Date.now(),
      };
      if (authUser && ktp && !current.rewardClaimed) {
        setIsTutorialBusy(true);
        try {
          const res = await claimTutorialRewardInCloud(authUser.uid, finalState, ktp.countryCode);
          if (res.ok) {
            setWalletCurrency(res.walletCurrency);
            setWalletAmount(res.walletAmount);
            saveLocalTutorialState(authUser.uid, res.tutorial);
            setTutorialState(res.tutorial);
            setNotice(
              `Tutorial selesai! +${formatWalletAmount(res.rewardAdded, res.walletCurrency)} masuk Dompet.`,
            );
          } else {
            const fallback = res.tutorial ?? { ...finalState, rewardClaimed: true };
            saveLocalTutorialState(authUser.uid, fallback);
            setTutorialState(fallback);
            setNotice('Tutorial selesai! Selamat menjelajahi Terranoova.');
          }
        } catch {
          persistTutorial(finalState, true);
          setNotice('Tutorial selesai! Gagal mengambil hadiah sekarang, coba cek koneksimu.');
        } finally {
          setIsTutorialBusy(false);
        }
      } else {
        persistTutorial(finalState, true);
        setNotice('Tutorial selesai! Selamat menjelajahi Terranoova.');
      }
      return;
    }

    completeTutorialStep(activeDef.id);
  }, [authUser, ktp, isTutorialBusy, completeTutorialStep, persistTutorial]);

  const handleTutorialSkip = useCallback(() => {
    const current = tutorialStateRef.current;
    if (!current || isTutorialBusy) return;
    const activeDef = TUTORIAL_STEPS[current.step];
    if (!activeDef) return;
    if (activeDef.id === 'closing') {
      persistTutorial(
        {
          ...current,
          skipped: true,
          dismissed: true,
          updatedAt: Date.now(),
        },
        true,
      );
      return;
    }
    const next = mergeCompletedStep(current, activeDef.id);
    persistTutorial(next, true);
  }, [isTutorialBusy, persistTutorial]);

  const handleTutorialClose = useCallback(() => {
    const current = tutorialStateRef.current;
    if (!current) return;
    persistTutorial(
      {
        ...current,
        dismissed: true,
        updatedAt: Date.now(),
      },
      true,
    );
  }, [persistTutorial]);

  const handleRestartTutorial = useCallback(() => {
    const current = tutorialStateRef.current;
    const restarted: TutorialState = {
      step: 0,
      completedSteps: [],
      skipped: false,
      completed: false,
      // Strictly keep rewardClaimed so drink-money reward is one-time only
      rewardClaimed: Boolean(current?.rewardClaimed),
      dismissed: false,
      updatedAt: Date.now(),
    };
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsExpeditionOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    persistTutorial(restarted, true);
  }, [ktp, persistTutorial]);

  const handleShareGame = useCallback(async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const shareText = 'Yuk main Terranoova! Jelajahi 195 negara, bangun rumah pertamamu, kerja, dan kirim ekspedisi.';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'Terranoova', text: shareText, url });
        setNotice('Terima kasih sudah membagikan Terranoova!');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${url}`.trim());
        setNotice('Tautan Terranoova disalin! Bagikan ke temanmu.');
        return;
      }
      setNotice('Salin tautan aplikasi ini dari browser untuk dibagikan.');
    } catch {
      // User cancelled share dialog — do nothing
    }
  }, []);

  // Auto-complete tutorial steps when player genuinely completes the real actions
  useEffect(() => {
    if (!tutorialState || tutorialState.completed || tutorialState.skipped || tutorialState.dismissed) {
      return;
    }
    const activeId = TUTORIAL_STEPS[tutorialState.step]?.id;
    if (!activeId) return;
    if (activeId === 'ktp' && ktp && !isOnboardingOpen) {
      completeTutorialStep('ktp');
    } else if (activeId === 'house' && playerHouse) {
      completeTutorialStep('house');
    } else if (activeId === 'work' && (activeShift || getTotalCompletedShifts(jobSkills) > 0)) {
      completeTutorialStep('work');
    } else if (activeId === 'study' && isBelajarOpen) {
      completeTutorialStep('study');
    } else if (activeId === 'expedition' && (activeExpedition || expeditionTotalOrders > 0)) {
      completeTutorialStep('expedition');
    }
  }, [
    tutorialState,
    ktp,
    isOnboardingOpen,
    playerHouse,
    activeShift,
    jobSkills,
    isBelajarOpen,
    activeExpedition,
    expeditionTotalOrders,
    completeTutorialStep,
  ]);

  const handleFlyToHouse = useCallback(() => {
    if (!playerHouse) return;
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setFlyToHouseTrigger((prev) => prev + 1);
    completeTutorialStep('house_panel');
  }, [playerHouse, clearBuildingPopup, completeTutorialStep]);

  const handleOpenChat = useCallback(() => {
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    clearBuildingPopup();
    setIsChatOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenJobs = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsExpeditionOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setLastProfileSubMenu('kerja');
    setIsJobsOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenExpedition = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setIsExpeditionOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenGajiku = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsExpeditionOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setLastProfileSubMenu('gajiku');
    setIsGajikuOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenBelajar = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsExpeditionOpen(false);
    setIsGajikuOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setLastProfileSubMenu('belajar');
    setIsBelajarOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenGelar = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsJobsOpen(false);
    setIsExpeditionOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setLastProfileSubMenu('gelar');
    setIsGelarOpen(true);
  }, [clearBuildingPopup]);

  const handleToggleTitleVisibility = useCallback(
    async (key: TitleVisibilityKey) => {
      if (!authUser || !ktp) {
        setIsGelarOpen(false);
        setIsOnboardingOpen(true);
        return;
      }
      const previous = titleVisibility;
      const next: TitleVisibility = {
        ...previous,
        [key]: !previous[key],
      };
      setTitleVisibility(next);
      try {
        const saved = await saveTitleVisibilityInCloud(authUser.uid, next);
        setTitleVisibility(saved);
      } catch {
        setTitleVisibility(previous);
        setNotice('Gagal menyimpan pengaturan gelar. Periksa koneksi internetmu.');
      }
    },
    [authUser, ktp, titleVisibility],
  );

  const handleEnrollStudy = useCallback(
    async (level: StudyingLevel, major?: EducationMajorId) => {
      if (!authUser || !ktp) {
        setIsBelajarOpen(false);
        setIsOnboardingOpen(true);
        return;
      }
      try {
        const res = await enrollStudyInCloud(authUser.uid, level, {
          major,
          ktpCountryCode: ktp.countryCode,
        });
        if (!res.ok) {
          if (res.reason === 'other_activity_active' && res.activity) {
            setNotice(formatActivityLockReason(res.activity));
          } else if (res.reason === 'already_studying') {
            setNotice('Kamu sedang menempuh pendidikan saat ini.');
          } else if (res.reason === 'already_completed') {
            setNotice(`Kamu sudah lulus ${level}.`);
          } else if (res.reason === 'prerequisite_not_met') {
            setNotice('Selesaikan tingkat sebelumnya dulu.');
          } else if (res.reason === 'major_required') {
            setNotice('Pilih satu rumpun jurusan dulu sebelum mendaftar S1.');
          } else if (res.reason === 'insufficient_funds') {
            const shortfall = Math.max(0, (res.requiredCost ?? 0) - (res.walletAmount ?? 0));
            const curr =
              res.walletCurrency ?? (walletCurrency || getCountryCurrencyCode(ktp.countryCode));
            setNotice(`Saldo dompet kurang ${formatWalletAmount(shortfall, curr)}.`);
          } else {
            setNotice('Buat KTP dulu sebelum mendaftar sekolah.');
          }
          return;
        }
        setEducation(res.education);
        setWalletAmount(res.walletAmount);
        setWalletCurrency(res.walletCurrency);
        if (res.costPaid > 0) {
          setNotice(
            `Berhasil mendaftar ${level}! Biaya ${formatWalletAmount(res.costPaid, res.walletCurrency)} dipotong.`,
          );
        } else {
          setNotice(`Berhasil mendaftar ${level}! Poin belajar mulai berjalan.`);
        }
      } catch {
        setNotice('Gagal mendaftar sekolah. Periksa koneksi internetmu.');
      }
    },
    [authUser, ktp, walletCurrency],
  );

  const handleSubmitLesson = useCallback(
    async (level: StudyingLevel, pointsEarned: number): Promise<boolean> => {
      if (!authUser || !ktp) {
        setIsBelajarOpen(false);
        setIsOnboardingOpen(true);
        return false;
      }
      try {
        const res = await submitLessonPointsInCloud(authUser.uid, level, pointsEarned);
        if (!res.ok) {
          if (res.education) setEducation(res.education);
          if (res.reason === 'cooldown') {
            setNotice('Jeda pelajaran belum selesai. Tunggu beberapa menit lagi.');
          } else if (res.reason === 'already_full') {
            setNotice('Poin belajar sudah penuh! Ambil ijazahmu sekarang.');
          } else {
            setNotice('Gagal menyimpan poin pelajaran.');
          }
          return false;
        }
        setEducation(res.education);
        if (res.pointsAdded > 0) {
          setNotice(`Pelajaran selesai! +${res.pointsAdded} poin belajar.`);
        } else {
          setNotice('Pelajaran selesai. Terus semangat belajar!');
        }
        return true;
      } catch {
        setNotice('Gagal menyimpan poin pelajaran. Periksa koneksimu.');
        return false;
      }
    },
    [authUser, ktp],
  );

  const handleClaimDiploma = useCallback(
    async (level: StudyingLevel) => {
      if (!authUser || !ktp) return;
      try {
        const res = await claimDiplomaInCloud(authUser.uid, level);
        if (!res.ok) {
          if (res.education) setEducation(res.education);
          if (res.reason === 'already_claimed') {
            setNotice(`Ijazah ${level} sudah diambil sebelumnya.`);
          } else if (res.reason === 'not_ready') {
            setNotice('Poin belajar belum cukup untuk lulus.');
          }
          return;
        }
        setEducation(res.education);
        const bonus = getEducationBonusPct(res.graduatedLevel);
        if (res.graduatedLevel === 'SMP') {
          setNotice(`Selamat! Kamu lulus SMP (+${bonus}% upah) & 12 pekerjaan baru terbuka!`);
        } else if (res.graduatedLevel === 'S3') {
          setNotice(`Selamat! Kamu lulus S3 (Doktor, +${bonus}% bonus upah)!`);
        } else {
          setNotice(`Selamat! Kamu lulus ${res.graduatedLevel} (+${bonus}% bonus upah)!`);
        }
      } catch {
        setNotice('Gagal mengambil ijazah. Coba lagi sebentar.');
      }
    },
    [authUser, ktp],
  );

  const handleCancelStudy = useCallback(async () => {
    if (!authUser || !ktp) return;
    try {
      const res = await cancelStudyInCloud(authUser.uid);
      if (!res.ok) {
        if (res.reason === 'not_studying' && res.education) {
          setEducation(res.education);
        }
        return;
      }
      setEducation(res.education);
      setNotice(
        'Belajar dibatalkan. Kemajuan sesi hilang & biaya yang sudah dibayar tidak kembali.',
      );
    } catch {
      setNotice('Gagal membatalkan belajar. Coba lagi sebentar.');
    }
  }, [authUser, ktp]);

  const handleStartShift = useCallback(
    async (offer: CalculatedJobOffer) => {
      if (!authUser || !ktp) {
        setIsJobsOpen(false);
        setIsOnboardingOpen(true);
        return;
      }
      if (offer.isLocked) {
        setNotice(`Butuh ijazah ${offer.job.requiredEducation} untuk pekerjaan ini.`);
        return;
      }
      if (activeShift) {
        setNotice('Selesaikan shift yang sedang berjalan dulu.');
        return;
      }
      const now = Date.now();
      const randomTag = Math.random().toString(36).slice(2, 8);
      const newShift: ActiveShift = {
        shiftId: `sh-${now}-${randomTag}`,
        jobId: offer.job.id,
        startedAt: now,
        endsAt: now + offer.durationMin * 60 * 1000,
        expectedPay: offer.finalPay,
      };
      try {
        const res = await startJobShiftInCloud(authUser.uid, newShift, {
          isQuizActive: isStudyQuizActive,
        });
        if (!res.ok) {
          if (res.reason === 'other_activity_active' && res.activity) {
            setNotice(formatActivityLockReason(res.activity, 'work'));
          } else if (res.reason === 'shift_active') {
            setActiveShift(res.existingShift);
            setNotice('Kamu masih memiliki shift aktif.');
          } else {
            setNotice('Buat KTP dulu sebelum mulai kerja.');
          }
          return;
        }
        setActiveShift(res.shift);
        setNotice(`Shift ${offer.job.name} dimulai (${offer.durationMin} menit).`);
      } catch (err) {
        let message = err instanceof Error ? err.message : String(err);
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (parsed && typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
            message = parsed.error;
          }
        } catch {
          // keep original error text
        }
        console.error('Gagal memulai shift Kerja:', err);
        setNotice(`Gagal memulai shift: ${message}`);
      }
    },
    [authUser, ktp, activeShift, isStudyQuizActive],
  );

  const handleClaimShift = useCallback(
    async (shiftId: string) => {
      if (!authUser || !ktp) return;
      try {
        const res = await claimJobShiftInCloud(
          authUser.uid,
          shiftId,
          ktp.countryCode,
          getLocalDateKey(),
        );
        if (!res.ok) {
          if (res.reason === 'already_claimed') {
            setActiveShift(null);
            setNotice('Gaji shift ini sudah diambil.');
          } else if (res.reason === 'not_finished') {
            setNotice('Shift belum selesai, tunggu hitungan mundur habis.');
          }
          return;
        }
        setActiveShift(null);
        setWalletCurrency(res.walletCurrency);
        setWalletAmount(res.walletAmount);
        setJobSkills(res.jobSkills);
        setDailyEarnings(res.dailyEarnings);
        setProgress((prev) => {
          const next: PassportProgress = {
            ...prev,
            xp: res.xp,
            level: res.level,
          };
          savePassportProgress(next);
          return next;
        });

        const jobName = JOB_BY_ID[res.jobId]?.name ?? 'Kerja';
        const formattedReward = formatWalletAmount(res.reward, res.walletCurrency);
        if (res.careerLevelUp) {
          setNotice(
            `+${formattedReward} & +${res.xpGained} XP! Karier ${jobName} naik ke Lv.${res.careerLevel}.`,
          );
        } else if (res.leveledUp) {
          setNotice(`+${formattedReward} & +${res.xpGained} XP! Level pemain naik ke ${res.level}.`);
        } else {
          setNotice(`Gaji diterima: +${formattedReward} & +${res.xpGained} XP!`);
        }
      } catch (err) {
        let message = err instanceof Error ? err.message : String(err);
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (parsed && typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
            message = parsed.error;
          }
        } catch {
          // keep original error text
        }
        console.error('Gagal mengambil gaji shift:', err);
        setNotice(`Gagal mengambil gaji: ${message}`);
      }
    },
    [authUser, ktp],
  );

  const handleCancelShift = useCallback(async () => {
    if (!authUser || !ktp) return;
    try {
      const res = await cancelJobShiftInCloud(authUser.uid);
      if (!res.ok) {
        if (res.reason === 'no_active_shift') {
          setActiveShift(null);
        }
        return;
      }
      setActiveShift(null);
      setNotice(
        'Shift dibatalkan. Tidak dapat gaji dan XP, energi yang terpakai tidak kembali.',
      );
    } catch {
      setNotice('Gagal membatalkan shift. Coba lagi sebentar.');
    }
  }, [authUser, ktp]);

  // Perbarui penurunan status secara real-time tiap menit selama pemain bermain
  useEffect(() => {
    if (!authUser || !ktp) return;
    const uid = authUser.uid;
    const timer = window.setInterval(() => {
      const current = playerStatusRef.current;
      if (current.lastAt <= 0) return;
      const decayed = applyStatusDecay(current, Date.now());
      if (decayed.changed) {
        setPlayerStatus(decayed.status);
        void savePlayerStatusInCloud(uid, decayed.status).catch(() => {});
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authUser, ktp]);

  const handleOpenStatusFromTopBar = useCallback(() => {
    setIsChatOpen(false);
    setIsWorldSheetOpen(false);
    setIsJobsOpen(false);
    setIsGajikuOpen(false);
    setIsBelajarOpen(false);
    setIsGelarOpen(false);
    setIsHouseOpen(false);
    clearBuildingPopup();
    setIsProfileOpen(true);
    setFocusStatusTrigger((n) => n + 1);
  }, [clearBuildingPopup]);

  const handlePerformStatusAction = useCallback(
    async (actionId: StatusActionId) => {
      if (!authUser || !ktp) {
        setIsProfileOpen(false);
        setIsOnboardingOpen(true);
        return;
      }
      try {
        const res = await performStatusActionInCloud(authUser.uid, actionId, {
          username: ktp.username,
          countryCode: ktp.countryCode,
          knownHouse: playerHouse,
          isQuizActive: isStudyQuizActive,
        });
        if (!res.ok) {
          if (res.status) setPlayerStatus(res.status);
          if (res.reason === 'other_activity_active' && res.activity) {
            setNotice(formatActivityLockReason(res.activity, 'rest'));
          } else if (res.reason === 'house_required') {
            setNotice('Butuh rumah dulu untuk istirahat di rumah.');
          } else if (res.reason === 'cooldown') {
            const label = STATUS_ACTIONS[actionId].label;
            const wait = formatStatusCooldown(res.remainingMs ?? 0);
            setNotice(`${label} masih cooldown (${wait}).`);
            if (actionId === 'rest') {
              completeTutorialStep('status');
            }
          }
          return;
        }
        setPlayerStatus(res.status);
        const def = STATUS_ACTIONS[actionId];
        setNotice(`${def.label} berhasil! ${def.rewardSummary}.`);
        if (actionId === 'rest' || actionId === 'walk' || actionId === 'chat') {
          completeTutorialStep('status');
        }
      } catch (err) {
        let detail = err instanceof Error ? err.message : '';
        try {
          const parsed = JSON.parse(detail) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          // keep original message
        }
        setNotice(
          detail
            ? `Gagal memperbarui status: ${detail}`
            : 'Gagal memperbarui status. Periksa koneksi internetmu.',
        );
      }
    },
    [authUser, ktp, playerHouse, completeTutorialStep, isStudyQuizActive],
  );

  const handleBuyShopItem = useCallback(
    async (itemId: ShopItemId): Promise<boolean> => {
      if (!authUser || !ktp) {
        setIsProfileOpen(false);
        setIsOnboardingOpen(true);
        return false;
      }
      try {
        const res = await buyShopItemInCloud(authUser.uid, itemId, ktp.countryCode);
        if (!res.ok) {
          if (res.reason === 'insufficient_funds') {
            const cur =
              res.walletCurrency || walletCurrency || getCountryCurrencyCode(ktp.countryCode);
            setNotice(`Saldo kurang ${formatWalletAmount(res.shortage ?? 0, cur)}.`);
          } else if (res.reason === 'stack_full') {
            setNotice('Tas penuh untuk barang ini.');
          } else {
            setNotice('Buat KTP dulu sebelum berbelanja di Warung.');
          }
          return false;
        }
        setInventory(res.inventory);
        setWalletCurrency(res.walletCurrency);
        setWalletAmount(res.walletAmount);
        setNotice(`${SHOP_ITEM_BY_ID[itemId].name} masuk Tas!`);
        return true;
      } catch (err) {
        let detail = err instanceof Error ? err.message : '';
        try {
          const parsed = JSON.parse(detail) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          // keep original message
        }
        setNotice(
          detail
            ? `Gagal membeli barang: ${detail}`
            : 'Gagal membeli barang. Periksa koneksi internetmu.',
        );
        return false;
      }
    },
    [authUser, ktp, walletCurrency],
  );

  const handleTradeGold = useCallback(
    async (
      mode: 'buy' | 'sell',
      quantity: number,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!authUser || !ktp) {
        return { ok: false, error: 'Buat KTP terlebih dahulu untuk menukar Gold.' };
      }
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return { ok: false, error: 'Jumlah Gold harus lebih dari 0.' };
      }
      try {
        const res = await tradeGoldInCloud(authUser.uid, mode, quantity, ktp.countryCode);
        if (!res.ok) {
          if (res.reason === 'insufficient_wallet') {
            return {
              ok: false,
              error: `Dompet tidak cukup (butuh ${formatWalletAmount(
                res.requiredAmount ?? 0,
                res.walletCurrency ?? (walletCurrency || getCountryCurrencyCode(ktp.countryCode)),
              )}).`,
            };
          }
          if (res.reason === 'insufficient_gold') {
            return {
              ok: false,
              error: `Gold tidak cukup (kamu punya ${res.gold ?? progress.gold} Gold).`,
            };
          }
          if (res.reason === 'invalid_quantity') {
            return { ok: false, error: 'Jumlah Gold harus lebih dari 0.' };
          }
          return { ok: false, error: 'Profil pemain belum ditemukan.' };
        }

        setWalletCurrency(res.walletCurrency);
        setWalletAmount(res.walletAmount);
        setProgress((prev) => {
          const next: PassportProgress = {
            ...prev,
            gold: res.gold,
          };
          savePassportProgress(next);
          return next;
        });
        setNotice(
          mode === 'buy'
            ? `Berhasil membeli ${res.quantity} Gold!`
            : `Berhasil menjual ${res.quantity} Gold (+${formatWalletAmount(res.totalAmount, res.walletCurrency)})!`,
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menyimpan transaksi Gold. Coba lagi.' };
      }
    },
    [authUser, ktp, walletCurrency, progress.gold],
  );

  const handleUseInventoryItem = useCallback(
    async (itemId: ShopItemId): Promise<boolean> => {
      if (!authUser || !ktp) {
        setIsProfileOpen(false);
        setIsOnboardingOpen(true);
        return false;
      }
      try {
        const res = await useInventoryItemInCloud(authUser.uid, itemId);
        if (!res.ok) {
          if (res.inventory) setInventory(res.inventory);
          if (res.status) setPlayerStatus(res.status);
          if (res.reason === 'energy_full') {
            setNotice('Energi penuh, barang tidak dipakai.');
          } else if (res.reason === 'out_of_stock') {
            setNotice('Barang di Tas sudah habis.');
          } else {
            setNotice('Buat KTP dulu sebelum memakai barang.');
          }
          return false;
        }
        setInventory(res.inventory);
        setPlayerStatus(res.status);
        const def = SHOP_ITEM_BY_ID[itemId];
        setNotice(`${def.name} dipakai! ${def.effectSummary}.`);
        return true;
      } catch (err) {
        let detail = err instanceof Error ? err.message : '';
        try {
          const parsed = JSON.parse(detail) as { error?: string };
          if (parsed?.error) detail = parsed.error;
        } catch {
          // keep original message
        }
        setNotice(
          detail
            ? `Gagal memakai barang: ${detail}`
            : 'Gagal memakai barang. Periksa koneksi internetmu.',
        );
        return false;
      }
    },
    [authUser, ktp],
  );

  const handleClaimDailyReward = useCallback(async (): Promise<boolean> => {
    if (!authUser || !ktp) {
      setIsDailyRewardOpen(false);
      setIsOnboardingOpen(true);
      return false;
    }
    try {
      const res = await claimDailyRewardInCloud(authUser.uid, ktp.countryCode);
      if (!res.ok) {
        if (res.dailyReward) setDailyReward(res.dailyReward);
        if (res.walletCurrency) setWalletCurrency(res.walletCurrency);
        if (typeof res.walletAmount === 'number') setWalletAmount(res.walletAmount);
        if (res.reason === 'already_claimed_today') {
          setNotice('Hadiah hari ini sudah diambil. Kembali besok pukul 00:00.');
        } else {
          setNotice('Buat KTP dulu sebelum mengambil hadiah harian.');
        }
        return false;
      }
      setDailyReward(res.dailyReward);
      setWalletCurrency(res.walletCurrency);
      setWalletAmount(res.walletAmount);
      setLastDailyClaimInfo({
        day: res.claimedDay,
        amount: res.rewardAdded,
        currency: res.walletCurrency,
      });
      const waitLabel = formatTimeUntilNextDay(Math.max(0, getNextLocalMidnightMs() - Date.now()));
      setNotice(
        `Hari ${res.claimedDay}: +${formatWalletAmount(res.rewardAdded, res.walletCurrency)} masuk Dompet! Berikutnya dalam ${waitLabel}.`,
      );
      return true;
    } catch (err) {
      let detail = err instanceof Error ? err.message : '';
      try {
        const parsed = JSON.parse(detail) as { error?: string };
        if (parsed?.error) detail = parsed.error;
      } catch {
        // keep original message
      }
      setNotice(
        detail
          ? `Gagal mengambil hadiah harian: ${detail}`
          : 'Gagal mengambil hadiah harian. Periksa koneksi internetmu.',
      );
      return false;
    }
  }, [authUser, ktp]);

  // Munculkan papan Hadiah Login Harian otomatis sekali per sesi setelah tutorial selesai/dilewati
  useEffect(() => {
    if (!authUser || !ktp || !dailyRewardLoaded || profileLoading || isOnboardingOpen) return;
    if (dailyAutoOpenedForUidRef.current === authUser.uid) return;
    if (!tutorialState || (!tutorialState.completed && !tutorialState.skipped)) return;
    if (!canClaimDailyReward(dailyReward)) {
      dailyAutoOpenedForUidRef.current = authUser.uid;
      return;
    }
    if (
      isProfileOpen ||
      isHouseOpen ||
      isJobsOpen ||
      isExpeditionOpen ||
      isGajikuOpen ||
      isBelajarOpen ||
      isGelarOpen ||
      isWorldSheetOpen ||
      isChatOpen
    ) {
      return;
    }
    dailyAutoOpenedForUidRef.current = authUser.uid;
    setIsDailyRewardOpen(true);
  }, [
    authUser,
    ktp,
    dailyRewardLoaded,
    profileLoading,
    isOnboardingOpen,
    tutorialState,
    dailyReward,
    isProfileOpen,
    isHouseOpen,
    isJobsOpen,
    isExpeditionOpen,
    isGajikuOpen,
    isBelajarOpen,
    isGelarOpen,
    isWorldSheetOpen,
    isChatOpen,
  ]);

  const handleBuyExpeditionVehicle = useCallback(
    async (vehicleId: ExpeditionVehicleId) => {
      if (!authUser || !ktp) return;
      try {
        const res = await buyExpeditionVehicleInCloud(authUser.uid, vehicleId, ktp.countryCode);
        if (!res.ok) {
          if (res.reason === 'already_owned') {
            setNotice('Kendaraan ini sudah kamu miliki.');
          } else if (res.reason === 'insufficient_funds') {
            const cur = res.walletCurrency || walletCurrency || getCountryCurrencyCode(ktp.countryCode);
            setNotice(`Saldo kurang ${formatWalletAmount(res.shortage ?? 0, cur)}.`);
          }
          return;
        }
        setExpeditionVehicle(res.vehicle);
        setWalletCurrency(res.walletCurrency);
        setWalletAmount(res.walletAmount);
        setNotice(`${EXPEDITION_VEHICLES[res.vehicle].name} berhasil dibeli!`);
      } catch {
        setNotice('Gagal membeli kendaraan. Coba lagi sebentar.');
      }
    },
    [authUser, ktp, walletCurrency],
  );

  const handleTakeExpeditionOrder = useCallback(
    async (order: ExpeditionOrder): Promise<{ ok: boolean; error?: string }> => {
      if (!authUser || !ktp) {
        return { ok: false, error: 'Buat KTP dulu sebelum mengambil order.' };
      }
      if (!playerHouse) {
        return { ok: false, error: 'Klaim rumah dulu sebagai garasi Ekspedisi.' };
      }
      if (activeExpedition) {
        return { ok: false, error: 'Selesaikan atau batalkan perjalanan yang sedang aktif dulu.' };
      }
      const cur = walletCurrency || getCountryCurrencyCode(ktp.countryCode);
      try {
        // 1. Ambil rute OSRM (overview=simplified, geometries=polyline, timeout 8s) dengan cadangan garis lurus.
        const resolved = await resolveExpeditionRoute({
          order,
          garageLng: playerHouse.lng,
          garageLat: playerHouse.lat,
          currencyCode: cur,
          countryCode: ktp.countryCode,
        });
        const newTrip: ActiveExpedition = {
          orderId: order.orderId,
          cargo: order.cargo,
          fromCity: order.fromCity,
          toCity: order.toCity,
          emptyKm: resolved.emptyKm,
          deliveryKm: resolved.deliveryKm,
          payment: resolved.payment,
          cost: resolved.cost,
          net: resolved.net,
          vehicle: order.vehicle,
          isRental: order.isRental,
          startedAt: Date.now(),
          durationSec: resolved.durationSec,
          routePolyline: resolved.routePolyline,
          route: resolved.route,
        };
        // 2. Simpan ke Firestore dengan merge (hanya routePolyline string, tanpa nested array).
        const res = await startExpeditionInCloud(authUser.uid, newTrip, {
          username: ktp.username,
          countryCode: ktp.countryCode,
          knownHouse: playerHouse,
          isQuizActive: isStudyQuizActive,
        });
        if (!res.ok) {
          if (res.reason === 'other_activity_active' && res.activity) {
            return { ok: false, error: formatActivityLockReason(res.activity, 'expedition') };
          }
          if (res.reason === 'trip_active' && res.existingTrip) {
            setActiveExpedition(res.existingTrip);
            return { ok: false, error: 'Kamu masih memiliki perjalanan Ekspedisi aktif.' };
          }
          if (res.reason === 'house_required') {
            return { ok: false, error: 'Klaim rumah dulu sebagai garasi Ekspedisi.' };
          }
          return { ok: false, error: 'Profil pemain tidak ditemukan di cloud.' };
        }
        // 3. Setelah berhasil tersimpan: tutup papan order, gambar rute & truk, terbang kamera ke truk, munculkan bilah perjalanan.
        markOrderIdTaken(authUser.uid, order.boardWindow, order.orderId);
        setExpeditionBoardWindow(getBoardWindowIndex(Date.now()));
        setActiveExpedition(res.trip);
        setIsExpeditionOpen(false);
        setIsFollowingTruck(true);
        setNotice(
          resolved.usedFallback
            ? `Order ${order.cargo} dimulai (rute lurus cadangan).`
            : `Order ${order.cargo} menuju ${order.toCity} dimulai!`,
        );
        return { ok: true };
      } catch (err) {
        let message = err instanceof Error ? err.message : String(err);
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (parsed && typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
            message = parsed.error;
          }
        } catch {
          // keep original error string
        }
        console.error('Gagal mengambil order Ekspedisi:', err);
        // Cukup tampilkan satu kali di banner merah dalam panel Ekspedisi (tanpa toast ganda).
        return { ok: false, error: message };
      }
    },
    [authUser, ktp, playerHouse, activeExpedition, walletCurrency, isStudyQuizActive],
  );

  const handleCompleteExpedition = useCallback(async () => {
    if (!authUser || !ktp) return;
    try {
      const res = await completeExpeditionInCloud(
        authUser.uid,
        ktp.countryCode,
        getLocalDateKey(),
      );
      if (!res.ok) {
        if (res.reason === 'no_active_trip') {
          setActiveExpedition(null);
          setIsFollowingTruck(false);
          setNotice('Order ini sudah selesai sebelumnya.');
        } else if (res.reason === 'not_finished') {
          setNotice('Truk belum tiba di kota tujuan.');
        }
        return;
      }
      setActiveExpedition(null);
      setIsFollowingTruck(false);
      setWalletCurrency(res.walletCurrency);
      setWalletAmount(res.walletAmount);
      setExpeditionTotalOrders(res.totalOrders);
      setDailyEarnings(res.dailyEarnings);
      if (res.status) setPlayerStatus(res.status);
      const newLevel = getExpeditionLevelFromOrders(res.totalOrders);
      setNotice(
        `Order selesai! ${formatSignedWalletAmount(res.netPaid, res.walletCurrency)} · Ekspedisi Lv.${newLevel}`,
      );
    } catch {
      setNotice('Gagal menyelesaikan order. Coba lagi sebentar.');
    }
  }, [authUser, ktp]);

  const handleCancelExpedition = useCallback(async () => {
    if (!authUser || !ktp) return;
    try {
      const res = await cancelExpeditionInCloud(authUser.uid, ktp.countryCode);
      if (!res.ok) {
        if (res.reason === 'no_active_trip') {
          setActiveExpedition(null);
          setIsFollowingTruck(false);
        }
        return;
      }
      setActiveExpedition(null);
      setIsFollowingTruck(false);
      setWalletCurrency(res.walletCurrency);
      setWalletAmount(res.walletAmount);
      setNotice(
        'Order Ekspedisi dibatalkan. Order hangus, tidak dapat bayaran, dan truk kembali ke garasi.',
      );
    } catch {
      setNotice('Gagal membatalkan order. Coba lagi.');
    }
  }, [authUser, ktp]);

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      if (tab === 'dunia') {
        handleOpenWorldSheet();
        return;
      }
      if (tab === 'diri') {
        setIsChatOpen(false);
        setIsWorldSheetOpen(false);
        setIsJobsOpen(false);
        setIsExpeditionOpen(false);
        setIsGajikuOpen(false);
        setIsBelajarOpen(false);
        setIsGelarOpen(false);
        setIsHouseOpen(false);
        clearBuildingPopup();
        setIsProfileOpen(true);
        return;
      }
      if (tab === 'rumah') {
        setIsChatOpen(false);
        setIsWorldSheetOpen(false);
        setIsProfileOpen(false);
        setIsJobsOpen(false);
        setIsExpeditionOpen(false);
        setIsGajikuOpen(false);
        setIsBelajarOpen(false);
        setIsGelarOpen(false);
        setIsCountryPanelOpen(false);
        clearBuildingPopup();
        setIsHouseOpen(true);
        return;
      }
      setNotice(`Menu ${TAB_LABELS[tab]} akan tersedia di tahap berikutnya.`);
    },
    [handleOpenWorldSheet, clearBuildingPopup],
  );

  const visitedDateIso = selectedCountry
    ? progress.visited[selectedCountry.code.toUpperCase()] ?? null
    : null;

  const activeTab: NavTabId = isHouseOpen
    ? 'rumah'
    : isProfileOpen || isJobsOpen || isExpeditionOpen || isGajikuOpen || isBelajarOpen || isGelarOpen
      ? 'diri'
      : 'dunia';

  const effectiveWalletCurrency = ktp
    ? (walletCurrency || getCountryCurrencyCode(ktp.countryCode))
    : 'USD';

  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getBoardWindowIndex(Date.now());
      setExpeditionBoardWindow((prev) => (prev === next ? prev : next));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const availableExpeditionOrderCount = useMemo(() => {
    if (!ktp || !playerHouse) return 0;
    const prefix = `exp-${ktp.countryCode.toUpperCase()}-${expeditionBoardWindow}-`;
    const takenCount = getTakenOrderIds(authUser?.uid ?? null, expeditionBoardWindow).filter(
      (id) => id.startsWith(prefix),
    ).length;
    return Math.max(0, EXPEDITION_ORDER_BOARD_COUNT - takenCount);
    // Recompute when active trip or sheet state changes so the badge stays in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ktp, playerHouse, authUser?.uid, expeditionBoardWindow, activeExpedition, isExpeditionOpen]);

  const moodInfo = useMemo(() => getMoodInfo(playerStatus), [playerStatus]);
  const jobPlayerStatus = useMemo(
    () => ({ energy: playerStatus.energy, mood: moodInfo.value }),
    [playerStatus.energy, moodInfo.value],
  );

  const {
    visibleTitlesSummary,
    publicOwnerTitles,
    publicWealthTotal,
    publicWealthCurrency,
  } = useMemo(() => {
    if (!ktp) {
      return {
        visibleTitlesSummary: null,
        publicOwnerTitles: {},
        publicWealthTotal: undefined as number | undefined,
        publicWealthCurrency: undefined as string | undefined,
      };
    }
    const ktpCurrency = getCountryCurrencyCode(ktp.countryCode);
    const officeInfo = getOfficeTitleInfo();
    const jobInfo = getHighestJobTitleInfo(jobSkills);
    const eduInfo = getEducationTitleInfo(education.educationLevel);
    const wealthInfo = getWealthTitleInfo({
      walletAmount,
      walletCurrency: effectiveWalletCurrency,
      house: playerHouse,
      gold: progress.gold,
    });
    const showWealth = Boolean(titleVisibility.kekayaan);
    return {
      visibleTitlesSummary: buildVisibleTitlesSummary({
        visibility: titleVisibility,
        officeLabel: officeInfo.name,
        jobTitleLabel: jobInfo.titleLabel,
        educationLabel: eduInfo.name,
        wealthLabel: wealthInfo.name,
      }),
      publicOwnerTitles: buildVisibleTitlesMap({
        visibility: titleVisibility,
        officeLabel: officeInfo.name,
        jobTitleLabel: jobInfo.titleLabel,
        educationLabel: eduInfo.name,
        wealthLabel: wealthInfo.name,
      }),
      publicWealthTotal: showWealth
        ? getWealthTotalInCurrency(wealthInfo, ktpCurrency)
        : undefined,
      publicWealthCurrency: showWealth ? ktpCurrency : undefined,
    };
  }, [
    ktp,
    jobSkills,
    education.educationLevel,
    walletAmount,
    effectiveWalletCurrency,
    playerHouse,
    progress.gold,
    titleVisibility,
  ]);

  const publicProfileSyncSignature = useMemo(() => {
    if (!authUser || !ktp || !playerHouse) return null;
    return JSON.stringify({
      uid: authUser.uid,
      u: ktp.username,
      c: ktp.countryCode,
      a: ktp.avatarId,
      lv: progress.level,
      hlv: playerHouse.level,
      hs: playerHouse.status ?? 'tidak_dijual',
      hp: playerHouse.price ?? null,
      hc: playerHouse.cityName,
      vt: publicOwnerTitles,
      wt: publicWealthTotal ?? null,
      wc: publicWealthCurrency ?? null,
    });
  }, [
    authUser,
    ktp,
    playerHouse,
    progress.level,
    publicOwnerTitles,
    publicWealthTotal,
    publicWealthCurrency,
  ]);

  // Sinkronkan data publik pemilik (avatar, level, negara KTP, gelar yang ditampilkan,
  // serta total kekayaan dalam mata uang KTP bila Kekayaan aktif — tanpa rincian Dompet/Rumah/Gold atau email)
  // segera saat masuk dan setiap kekayaan, level, rumah, atau gelarnya berubah.
  useEffect(() => {
    if (!authUser || !ktp || !playerHouse || profileLoading || !publicProfileSyncSignature) return;
    if (lastSyncedPublicProfileSigRef.current === publicProfileSyncSignature) return;

    const uid = authUser.uid;
    const currentKtp = ktp;
    const currentHouse = playerHouse;
    const currentLevel = progress.level;
    const currentTitles = publicOwnerTitles;
    const currentWealthTotal = publicWealthTotal;
    const currentWealthCurrency = publicWealthCurrency;
    const sig = publicProfileSyncSignature;
    const isInitialSync = lastSyncedPublicProfileSigRef.current === null;

    const runSync = () => {
      void syncPublicHouseToCloud(uid, currentKtp, currentHouse, {
        avatarId: currentKtp.avatarId,
        level: currentLevel,
        visibleTitles: currentTitles,
        wealthTotal: currentWealthTotal,
        wealthCurrency: currentWealthCurrency,
      })
        .then(() => {
          lastSyncedPublicProfileSigRef.current = sig;
        })
        .catch(() => {});
    };

    if (isInitialSync) {
      runSync();
      return;
    }

    const timer = window.setTimeout(runSync, 1000);
    return () => window.clearTimeout(timer);
  }, [
    authUser,
    ktp,
    playerHouse,
    profileLoading,
    publicProfileSyncSignature,
    progress.level,
    publicOwnerTitles,
    publicWealthTotal,
    publicWealthCurrency,
  ]);

  const hasBuildingPopup = Boolean(tappedBuilding || wrongCountryName);

  const highlightedSuggestionMap: HighlightedSuggestionMap | null = useMemo(() => {
    if (!activeSuggestion) return null;
    return {
      rings: activeSuggestion.highlightRings,
      lng: activeSuggestion.lng,
      lat: activeSuggestion.lat,
      label: activeSuggestion.categoryLabel,
      flyTrigger: suggestionFlyTrigger,
    };
  }, [activeSuggestion, suggestionFlyTrigger]);

  // Auth loading gate
  if (!authReady || profileLoading) {
    return (
      <main className="min-h-dvh w-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-sky-100 via-[#eef8fc] to-teal-100 p-6">
        <div className="w-16 h-16 rounded-2xl bg-white shadow-[0_8px_24px_rgba(14,165,233,0.18)] border border-sky-100 flex items-center justify-center">
          <img src="/favicon.png" alt="Terranoova" className="w-12 h-12 object-contain" />
        </div>
        <div className="inline-flex items-center gap-2 text-[13px] font-bold text-teal-800">
          <Loader2 className="w-4 h-4 animate-spin" />
          Memuat akun Terranoova…
        </div>
      </main>
    );
  }

  // Unauthenticated users must sign in first
  if (!authUser) {
    return <AuthScreen />;
  }

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#dceef8]">
      {/* Real full-screen interactive MapLibre GL JS world map */}
      <WorldMap
        selectedCountry={selectedCountry}
        resetTrigger={resetTrigger}
        house={playerHouse}
        otherHouses={otherHouses}
        ktpUsername={ktp?.username ?? null}
        tappedBuildingRings={tappedBuilding?.highlightRings ?? null}
        highlightedSuggestion={highlightedSuggestionMap}
        flyToHouseTrigger={flyToHouseTrigger}
        onFlyEnd={handleFlyEnd}
        onBuildingTap={handleBuildingTap}
        onOtherHouseTap={handleOtherHouseTap}
        onHouseLabelTap={() => {
          if (!playerHouse) return;
          setIsCountryPanelOpen(false);
          setTappedBuilding(null);
          setWrongCountryName(null);
          setActiveSuggestion(null);
          setSelectedOtherHouse(null);
          setIsHousePopupOpen(true);
        }}
        onMapReady={handleMapReady}
        expeditionTrip={activeExpedition}
        isFollowingTruck={isFollowingTruck}
        tripSpeed={tripSpeed}
        onAutoUnfollowTruck={() => setIsFollowingTruck(false)}
        onMapInteract={() => {
          if (notice) setNotice(null);
          if (isHousePopupOpen) setIsHousePopupOpen(false);
          if (selectedOtherHouse) setSelectedOtherHouse(null);
        }}
      />

      {/* Floating Top Bar & Breadcrumb */}
      <TopBar
        selectedCountry={selectedCountry}
        selectedContinent={selectedContinent}
        username={ktp?.username ?? 'Player'}
        avatarId={ktp?.avatarId ?? null}
        gold={progress.gold}
        diamond={progress.diamond}
        level={progress.level}
        walletAmount={walletAmount}
        walletCurrency={ktp ? (walletCurrency || getCountryCurrencyCode(ktp.countryCode)) : null}
        energy={ktp ? playerStatus.energy : undefined}
        onResetWorld={handleResetWorld}
        onOpenWorldSheet={handleOpenWorldSheet}
        onOpenContinentSheet={handleOpenContinentSheet}
        onOpenStatus={handleOpenStatusFromTopBar}
      />

      {/* Subtle transient notice (above z-50 sheets so errors are never hidden) */}
      {notice && (
        <div
          role={notice.startsWith('Gagal') ? 'alert' : 'status'}
          className={`fixed left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] px-4 py-2.5 rounded-2xl text-white text-[12px] font-semibold shadow-lg backdrop-blur-sm animate-fade-in pointer-events-none break-words text-center ${
            activeExpedition
              ? 'bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+204px)]'
              : 'bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+134px)]'
          } ${
            notice.startsWith('Gagal')
              ? 'bg-rose-600/95'
              : 'bg-slate-900/88 whitespace-nowrap truncate'
          }`}
        >
          {notice}
        </div>
      )}

      {/* Suggestion Preview Panel (shown after clicking "Lihat" on one of the 3 suggestion cards) */}
      <HouseSuggestionPanel
        suggestion={
          !playerHouse &&
          activeSuggestion &&
          !isHouseOpen &&
          !isWorldSheetOpen &&
          !isProfileOpen &&
          !isJobsOpen &&
          !isGajikuOpen &&
          !isBelajarOpen &&
          !isGelarOpen &&
          !isChatOpen
            ? activeSuggestion
            : null
        }
        onClaim={handleClaimSuggestedHouse}
        onBackToList={handleBackToSuggestions}
        onClose={() => setActiveSuggestion(null)}
      />

      {/* Manual building tap popup (fallback hunting option) */}
      <BuildingClaimPopup
        building={tappedBuilding}
        wrongCountryName={wrongCountryName}
        onClaim={handleClaimHouse}
        onClose={clearBuildingPopup}
      />

      {/* House marker tap popup (shows house name, level, city, country + Google Maps link) */}
      <HouseMarkerPopup
        house={
          isHousePopupOpen &&
          playerHouse &&
          !isWorldSheetOpen &&
          !isProfileOpen &&
          !isJobsOpen &&
          !isGajikuOpen &&
          !isBelajarOpen &&
          !isGelarOpen &&
          !isHouseOpen &&
          !isChatOpen
            ? playerHouse
            : null
        }
        onClose={() => setIsHousePopupOpen(false)}
      />

      {/* Other player's house owner panel (bright daylight theme, no buy/rent buttons yet) */}
      <OtherHousePanel
        house={
          !isWorldSheetOpen &&
          !isProfileOpen &&
          !isJobsOpen &&
          !isGajikuOpen &&
          !isBelajarOpen &&
          !isGelarOpen &&
          !isHouseOpen &&
          !isChatOpen &&
          !isOnboardingOpen
            ? selectedOtherHouse
            : null
        }
        onClose={() => setSelectedOtherHouse(null)}
      />

      {/* Country Info & Passport Stamp Panel (appears after flyTo lands at capital) */}
      <CountryInfoPanel
        country={selectedCountry}
        isOpen={
          isCountryPanelOpen &&
          !activeSuggestion &&
          !hasBuildingPopup &&
          !isHousePopupOpen &&
          !selectedOtherHouse &&
          !isWorldSheetOpen &&
          !isProfileOpen &&
          !isJobsOpen &&
          !isGajikuOpen &&
          !isBelajarOpen &&
          !isGelarOpen &&
          !isHouseOpen &&
          !isChatOpen
        }
        visitedDateIso={visitedDateIso}
        onStamp={handleStampCountry}
        onOpenChat={handleOpenChat}
        onClose={() => setIsCountryPanelOpen(false)}
      />

      {/* Floating Chat Button + 7-item Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        selectedCountry={selectedCountry}
        onSelectTab={handleSelectTab}
        onOpenChat={handleOpenChat}
      />

      {/* Bottom Sheet: All 195 Countries & Continents */}
      <WorldSheet
        isOpen={isWorldSheetOpen}
        initialContinent={sheetContinent}
        selectedCountry={selectedCountry}
        visited={progress.visited}
        onClose={() => setIsWorldSheetOpen(false)}
        onSelectCountry={handleSelectCountry}
      />

      {/* House Menu (Menu Rumah) */}
      <HouseSheet
        isOpen={isHouseOpen}
        house={playerHouse}
        citizenshipName={citizenshipCountry?.name ?? ktp?.countryCode ?? '-'}
        gold={progress.gold}
        diamond={progress.diamond}
        walletCurrency={effectiveWalletCurrency}
        walletAmount={walletAmount}
        hasKtp={Boolean(authUser && ktp)}
        suggestions={suggestions}
        isScanningSuggestions={isScanningSuggestions}
        rerollsUsedToday={suggestionQuota.rerollsUsed}
        onRequestSuggestions={handleRequestSuggestions}
        onRerollSuggestions={handleRerollSuggestions}
        onViewSuggestion={handleViewSuggestion}
        onClose={() => setIsHouseOpen(false)}
        onFlyToHouse={handleFlyToHouse}
        onStartUpgrade={handleStartUpgrade}
        onInstantFinish={handleInstantFinish}
        onTradeGold={handleTradeGold}
      />

      {/* Profile, KTP & Passport Collection Sheet (Menu Diri) */}
      <ProfileSheet
        isOpen={isProfileOpen}
        progress={progress}
        ktp={ktp}
        walletAmount={walletAmount}
        walletCurrency={ktp ? (walletCurrency || getCountryCurrencyCode(ktp.countryCode)) : null}
        activeShift={activeShift}
        activeSubMenu={lastProfileSubMenu}
        visibleTitlesSummary={visibleTitlesSummary}
        playerStatus={playerStatus}
        inventory={inventory}
        hasHouse={Boolean(playerHouse)}
        activeActivity={activeActivity}
        focusStatusTrigger={focusStatusTrigger}
        onPerformStatusAction={handlePerformStatusAction}
        onBuyShopItem={handleBuyShopItem}
        onUseInventoryItem={handleUseInventoryItem}
        onRequestKtp={() => {
          setIsProfileOpen(false);
          setIsOnboardingOpen(true);
        }}
        onClose={() => setIsProfileOpen(false)}
        onSelectCountry={handleSelectCountry}
        onOpenWorldSheet={handleOpenWorldSheet}
        onOpenJobs={handleOpenJobs}
        onOpenGajiku={handleOpenGajiku}
        onOpenBelajar={handleOpenBelajar}
        onOpenGelar={handleOpenGelar}
        canClaimDailyReward={canClaimDailyReward(dailyReward)}
        onOpenDailyReward={() => {
          setIsProfileOpen(false);
          setIsDailyRewardOpen(true);
        }}
        onRestartTutorial={handleRestartTutorial}
        onShare={handleShareGame}
        onLogout={handleLogout}
      />

      {/* Map-side Order button + round follow toggle + slim bottom trip bar */}
      {!isWorldSheetOpen &&
        !isProfileOpen &&
        !isJobsOpen &&
        !isExpeditionOpen &&
        !isGajikuOpen &&
        !isBelajarOpen &&
        !isGelarOpen &&
        !isHouseOpen &&
        !isChatOpen &&
        !isOnboardingOpen && (
          <ExpeditionHud
            trip={activeExpedition}
            walletCurrency={effectiveWalletCurrency}
            availableOrderCount={availableExpeditionOrderCount}
            isFollowing={isFollowingTruck}
            speedMultiplier={tripSpeed}
            onCycleSpeed={handleCycleTripSpeed}
            onOpenOrderBoard={handleOpenExpedition}
            onToggleFollow={() => setIsFollowingTruck((prev) => !prev)}
            onComplete={handleCompleteExpedition}
            onOpenFullDetails={handleOpenExpedition}
          />
        )}

      {/* Kerja & Dompet Sheet (opened from Menu Diri) */}
      <JobsSheet
        isOpen={isJobsOpen}
        ktp={ktp}
        house={playerHouse}
        educationLevel={education.educationLevel}
        walletCurrency={effectiveWalletCurrency}
        walletAmount={walletAmount}
        activeShift={activeShift}
        blockingActivity={workBlockingActivity}
        studyCooldown={studyCooldown}
        jobSkills={jobSkills}
        playerStatus={jobPlayerStatus}
        dailyEarnings={dailyEarnings}
        hasActiveExpedition={Boolean(activeExpedition)}
        onOpenExpedition={handleOpenExpedition}
        onClose={() => setIsJobsOpen(false)}
        onStartShift={handleStartShift}
        onClaimShift={handleClaimShift}
        onCancelShift={handleCancelShift}
        onRequestKtp={() => {
          setIsJobsOpen(false);
          setIsOnboardingOpen(true);
        }}
      />

      {/* Ekspedisi Logistics Profession Sheet */}
      <ExpeditionSheet
        isOpen={isExpeditionOpen}
        uid={authUser?.uid ?? null}
        ktp={ktp}
        house={playerHouse}
        walletCurrency={effectiveWalletCurrency}
        walletAmount={walletAmount}
        ownedVehicle={expeditionVehicle}
        totalOrders={expeditionTotalOrders}
        activeTrip={activeExpedition}
        dailyEarnings={dailyEarnings}
        blockingActivity={expeditionBlockingActivity}
        studyCooldown={studyCooldown}
        isFollowingTruck={isFollowingTruck}
        onClose={() => setIsExpeditionOpen(false)}
        onRequestKtp={() => {
          setIsExpeditionOpen(false);
          setIsOnboardingOpen(true);
        }}
        onRequestHouse={() => {
          setIsExpeditionOpen(false);
          setIsHouseOpen(true);
        }}
        onBuyVehicle={handleBuyExpeditionVehicle}
        onTakeOrder={handleTakeExpeditionOrder}
        onCompleteOrder={handleCompleteExpedition}
        onCancelOrder={handleCancelExpedition}
        onToggleFollowTruck={() => setIsFollowingTruck((prev) => !prev)}
      />

      {/* Gajiku Read-Only Salary Breakdown Sheet (opened from Menu Diri) */}
      <GajikuSheet
        isOpen={isGajikuOpen}
        ktp={ktp}
        house={playerHouse}
        educationLevel={education.educationLevel}
        walletCurrency={effectiveWalletCurrency}
        jobSkills={jobSkills}
        dailyEarnings={dailyEarnings}
        onClose={() => setIsGajikuOpen(false)}
        onRequestKtp={() => {
          setIsGajikuOpen(false);
          setIsOnboardingOpen(true);
        }}
      />

      {/* Belajar Education Ladder & Lesson Quiz Sheet (opened from Menu Diri) */}
      <BelajarSheet
        isOpen={isBelajarOpen}
        ktp={ktp}
        education={education}
        walletAmount={walletAmount}
        walletCurrency={effectiveWalletCurrency}
        blockingActivity={studyBlockingActivity}
        onClose={() => setIsBelajarOpen(false)}
        onEnroll={handleEnrollStudy}
        onSubmitLesson={handleSubmitLesson}
        onClaimDiploma={handleClaimDiploma}
        onCancelStudy={handleCancelStudy}
        onQuizActiveChange={setIsStudyQuizActive}
        onRequestKtp={() => {
          setIsBelajarOpen(false);
          setIsOnboardingOpen(true);
        }}
      />

      {/* Gelar Player Titles Sheet (opened from Menu Diri) */}
      <GelarSheet
        isOpen={isGelarOpen}
        ktp={ktp}
        house={playerHouse}
        gold={progress.gold}
        walletAmount={walletAmount}
        walletCurrency={effectiveWalletCurrency}
        jobSkills={jobSkills}
        education={education}
        titleVisibility={titleVisibility}
        onClose={() => setIsGelarOpen(false)}
        onToggleVisibility={handleToggleTitleVisibility}
        onOpenBelajar={handleOpenBelajar}
        onOpenJobs={handleOpenJobs}
        onRequestKtp={() => {
          setIsGelarOpen(false);
          setIsOnboardingOpen(true);
        }}
      />

      {/* Lightweight Chat Preview Drawer */}
      <ChatDrawer
        isOpen={isChatOpen}
        selectedCountry={selectedCountry}
        onClose={() => setIsChatOpen(false)}
      />

      {/* 7-Day Daily Login Reward Checklist Modal */}
      <DailyRewardModal
        isOpen={isDailyRewardOpen && !isOnboardingOpen}
        dailyReward={dailyReward}
        walletCurrency={effectiveWalletCurrency}
        walletAmount={walletAmount}
        lastClaimInfo={lastDailyClaimInfo}
        onClaim={handleClaimDailyReward}
        onClose={() => setIsDailyRewardOpen(false)}
      />

      {/* First-time KTP Onboarding Modal (shown after login if account has no KTP yet) */}
      <KtpOnboardingModal
        isOpen={isOnboardingOpen}
        initialUsername={onboardingDefaults.username}
        initialCountryCode={onboardingDefaults.countryCode}
        initialAvatarId={onboardingDefaults.avatarId}
        initialError={onboardingDefaults.error}
        onCreateKtp={handleCreateKtp}
        onStartHunting={handleStartHunting}
      />

      {/* Interactive spotlight onboarding tutorial for new players (resumable & replayable from Diri) */}
      {(() => {
        const candidateStep = tutorialState ? TUTORIAL_STEPS[tutorialState.step] : TUTORIAL_STEPS[0];
        const showTut = Boolean(
          tutorialState &&
            !tutorialState.completed &&
            !tutorialState.skipped &&
            !tutorialState.dismissed &&
            !(isOnboardingOpen && candidateStep.id !== 'welcome' && candidateStep.id !== 'ktp'),
        );
        const activeStep = showTut ? candidateStep : TUTORIAL_STEPS[0];
        let targetSelector: string | null = null;
        if (showTut) {
          switch (activeStep.id) {
            case 'ktp':
              targetSelector = isOnboardingOpen ? '[data-tutorial="ktp-form-fields"]' : null;
              break;
            case 'house':
              if (isHouseOpen && suggestions.length === 0) {
                targetSelector = '[data-tutorial="house-suggest-btn"]';
              } else if (!isHouseOpen && !activeSuggestion && !tappedBuilding) {
                targetSelector = '[data-tutorial="nav-rumah"]';
              }
              break;
            case 'house_panel':
              targetSelector = isHouseOpen
                ? '[data-tutorial="house-fly-btn"]'
                : '[data-tutorial="nav-rumah"]';
              break;
            case 'work':
              targetSelector = isJobsOpen
                ? '[data-tutorial="job-start-btn"]'
                : isProfileOpen
                  ? '[data-tutorial="menu-kerja"]'
                  : '[data-tutorial="nav-diri"]';
              break;
            case 'status':
              targetSelector = isProfileOpen
                ? '[data-tutorial="status-rest-btn"]'
                : '[data-tutorial="nav-diri"]';
              break;
            case 'study':
              targetSelector = isBelajarOpen
                ? '[data-tutorial="belajar-panel"]'
                : isProfileOpen
                  ? '[data-tutorial="menu-belajar"]'
                  : '[data-tutorial="nav-diri"]';
              break;
            case 'expedition':
              targetSelector = isExpeditionOpen
                ? '[data-tutorial="expedition-take-btn"]'
                : '[data-tutorial="expedition-order-btn"]';
              break;
            case 'closing':
              targetSelector = isProfileOpen ? '[data-tutorial="share-btn"]' : null;
              break;
            default:
              targetSelector = null;
          }
        }
        const rewardLabel = ktp
          ? formatWalletAmount(getTutorialRewardLocal(effectiveWalletCurrency), effectiveWalletCurrency)
          : null;
        return (
          <TutorialOverlay
            isOpen={showTut}
            step={activeStep}
            targetSelector={targetSelector}
            rewardLabel={rewardLabel}
            rewardClaimed={Boolean(tutorialState?.rewardClaimed)}
            isBusy={isTutorialBusy}
            onAdvance={handleTutorialAdvance}
            onSkip={handleTutorialSkip}
            onClose={handleTutorialClose}
            onShare={handleShareGame}
          />
        );
      })()}
    </main>
  );
}
