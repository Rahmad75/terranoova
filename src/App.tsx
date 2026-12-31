import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomNav, type NavTabId } from './components/BottomNav';
import {
  BuildingClaimPopup,
  type TappedBuildingInfo,
} from './components/BuildingClaimPopup';
import { ChatDrawer } from './components/ChatDrawer';
import { CountryInfoPanel } from './components/CountryInfoPanel';
import { HouseSheet } from './components/HouseSheet';
import { KtpOnboardingModal } from './components/KtpOnboardingModal';
import { ProfileSheet } from './components/ProfileSheet';
import { TopBar } from './components/TopBar';
import { WorldMap } from './components/WorldMap';
import { WorldSheet } from './components/WorldSheet';
import {
  ALL_COUNTRIES,
  getContinentById,
  type ContinentId,
  type Country,
} from './data/countries';
import {
  getInstantFinishDiamondCost,
  HOUSE_LEVELS,
} from './data/houseLevels';
import {
  loadPassportProgress,
  spendDiamondInProgress,
  spendGoldInProgress,
  stampCountryInProgress,
  type PassportProgress,
} from './utils/passportStorage';
import {
  evaluateBuildingClaim,
  loadHouse,
  loadKtp,
  reconcileHouseTimer,
  saveHouse,
  saveKtp,
  type PlayerHouse,
  type PlayerKtp,
} from './utils/playerStorage';

const TAB_LABELS: Record<Exclude<NavTabId, 'dunia' | 'diri' | 'rumah'>, string> = {
  negara: 'Negara',
  properti: 'Properti',
  aliansi: 'Aliansi',
  berita: 'Berita',
};

export default function App() {
  const [ktp, setKtp] = useState<PlayerKtp | null>(() => loadKtp());
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => loadKtp() === null);
  const [house, setHouse] = useState<PlayerHouse | null>(() => loadHouse());
  const [progress, setProgress] = useState<PassportProgress>(() => loadPassportProgress());

  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPanelOpen, setIsCountryPanelOpen] = useState(false);
  const [isWorldSheetOpen, setIsWorldSheetOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isHouseOpen, setIsHouseOpen] = useState(false);
  const [sheetContinent, setSheetContinent] = useState<ContinentId | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [flyToHouseTrigger, setFlyToHouseTrigger] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [tappedBuilding, setTappedBuilding] = useState<TappedBuildingInfo | null>(null);
  const [wrongCountryName, setWrongCountryName] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Keep real-time house construction timer reconciled even when Menu Rumah is closed
  useEffect(() => {
    if (!house || house.pendingLevel === null || house.buildEndsAt === null) return;
    const timer = window.setInterval(() => {
      setHouse((current) => {
        if (!current) return current;
        const reconciled = reconcileHouseTimer(current, Date.now());
        if (reconciled !== current) {
          saveHouse(reconciled);
          setNotice(`Pembangunan selesai! Rumahmu kini Level ${reconciled.level}.`);
        }
        return reconciled;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [house?.pendingLevel, house?.buildEndsAt]);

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
  }, []);

  const handleCreateKtp = useCallback((newKtp: PlayerKtp) => {
    saveKtp(newKtp);
    setKtp(newKtp);
  }, []);

  const handleStartHunting = useCallback((createdKtp: PlayerKtp) => {
    setIsOnboardingOpen(false);
    const homeCountry = ALL_COUNTRIES.find((c) => c.code === createdKtp.countryCode) ?? null;
    if (homeCountry) {
      setSelectedCountry(homeCountry);
      setIsCountryPanelOpen(false);
    }
  }, []);

  const handleOpenWorldSheet = useCallback(() => {
    setIsChatOpen(false);
    setIsProfileOpen(false);
    setIsHouseOpen(false);
    clearBuildingPopup();
    setSheetContinent(null);
    setIsWorldSheetOpen(true);
  }, [clearBuildingPopup]);

  const handleOpenContinentSheet = useCallback(
    (continentId: ContinentId) => {
      setIsChatOpen(false);
      setIsProfileOpen(false);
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
      setIsHouseOpen(false);
      setIsChatOpen(false);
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
      }
      return { rewarded: stamped.rewarded, leveledUp: stamped.leveledUp };
    },
    [isCountryPanelOpen, selectedCountry?.code, progress],
  );

  const handleBuildingTap = useCallback(
    (info: TappedBuildingInfo) => {
      if (!ktp || house) return;
      if (isWorldSheetOpen || isProfileOpen || isHouseOpen || isChatOpen || isOnboardingOpen) {
        return;
      }

      setIsCountryPanelOpen(false);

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
      selectedCountry,
      citizenshipCountry,
      isWorldSheetOpen,
      isProfileOpen,
      isHouseOpen,
      isChatOpen,
      isOnboardingOpen,
    ],
  );

  const handleClaimHouse = useCallback(
    (info: TappedBuildingInfo) => {
      if (!ktp || house) return;
      const evaluation = evaluateBuildingClaim(info.areaM2, info.rank, info.totalCount);
      if (!evaluation.claimable || !evaluation.tier) return;
      const homeCountry = citizenshipCountry ?? selectedCountry;
      const newHouse: PlayerHouse = {
        countryCode: ktp.countryCode,
        countryName: homeCountry?.name ?? ktp.countryCode,
        cityName: info.cityName || homeCountry?.capital || '-',
        lng: info.centroid[0],
        lat: info.centroid[1],
        footprintRing: info.footprintRing,
        baseAreaM2: info.areaM2,
        isRare: evaluation.tier.id === 'sangat_langka',
        tier: evaluation.tier.id,
        tierLabel: evaluation.tier.label,
        incomeBonusPct: evaluation.tier.incomeBonusPct,
        percentile: evaluation.percentile,
        rank: info.rank,
        comparedCount: info.totalCount,
        level: 1,
        pendingLevel: null,
        buildStartedAt: null,
        buildEndsAt: null,
        claimedAtIso: new Date().toISOString(),
      };
      saveHouse(newHouse);
      setHouse(newHouse);
      clearBuildingPopup();
      setNotice('Rumah pertamamu berdiri: Level 1 Pondok Atap Daun!');
    },
    [ktp, house, citizenshipCountry, selectedCountry, clearBuildingPopup],
  );

  const handleStartUpgrade = useCallback(() => {
    if (!house || house.pendingLevel !== null || house.level >= 10) return;
    const nextDef = HOUSE_LEVELS[house.level];
    const updatedProgress = spendGoldInProgress(progress, nextDef.costGold);
    if (!updatedProgress) return;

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
  }, [house, progress]);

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
  }, [house, progress]);

  const handleFlyToHouse = useCallback(() => {
    if (!house) return;
    setIsHouseOpen(false);
    setIsCountryPanelOpen(false);
    clearBuildingPopup();
    setFlyToHouseTrigger((prev) => prev + 1);
  }, [house, clearBuildingPopup]);

  const handleOpenChat = useCallback(() => {
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsHouseOpen(false);
    clearBuildingPopup();
    setIsChatOpen(true);
  }, [clearBuildingPopup]);

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      if (tab === 'dunia') {
        handleOpenWorldSheet();
        return;
      }
      if (tab === 'diri') {
        setIsChatOpen(false);
        setIsWorldSheetOpen(false);
        setIsHouseOpen(false);
        clearBuildingPopup();
        setIsProfileOpen(true);
        return;
      }
      if (tab === 'rumah') {
        setIsChatOpen(false);
        setIsWorldSheetOpen(false);
        setIsProfileOpen(false);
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
    : isProfileOpen
      ? 'diri'
      : 'dunia';

  const hasBuildingPopup = Boolean(tappedBuilding || wrongCountryName);

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#dceef8]">
      {/* Real full-screen interactive MapLibre GL JS world map */}
      <WorldMap
        selectedCountry={selectedCountry}
        resetTrigger={resetTrigger}
        house={house}
        ktpUsername={ktp?.username ?? null}
        tappedBuildingRing={tappedBuilding?.footprintRing ?? null}
        flyToHouseTrigger={flyToHouseTrigger}
        onFlyEnd={handleFlyEnd}
        onBuildingTap={handleBuildingTap}
        onMapInteract={() => {
          if (notice) setNotice(null);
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
        onResetWorld={handleResetWorld}
        onOpenWorldSheet={handleOpenWorldSheet}
        onOpenContinentSheet={handleOpenContinentSheet}
      />

      {/* Subtle transient notice */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-32 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] px-4 py-2.5 rounded-2xl bg-slate-900/88 text-white text-[12px] font-semibold shadow-lg backdrop-blur-sm animate-fade-in whitespace-nowrap truncate pointer-events-none"
        >
          {notice}
        </div>
      )}

      {/* Building footprint inspection / claim popup while hunting first house */}
      <BuildingClaimPopup
        building={tappedBuilding}
        wrongCountryName={wrongCountryName}
        onClaim={handleClaimHouse}
        onClose={clearBuildingPopup}
      />

      {/* Country Info & Passport Stamp Panel (appears after flyTo lands at capital) */}
      <CountryInfoPanel
        country={selectedCountry}
        isOpen={
          isCountryPanelOpen &&
          !hasBuildingPopup &&
          !isWorldSheetOpen &&
          !isProfileOpen &&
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
        house={house}
        citizenshipName={citizenshipCountry?.name ?? ktp?.countryCode ?? '-'}
        gold={progress.gold}
        diamond={progress.diamond}
        onClose={() => setIsHouseOpen(false)}
        onFlyToHouse={handleFlyToHouse}
        onStartUpgrade={handleStartUpgrade}
        onInstantFinish={handleInstantFinish}
      />

      {/* Profile, KTP & Passport Collection Sheet (Menu Diri) */}
      <ProfileSheet
        isOpen={isProfileOpen}
        progress={progress}
        ktp={ktp}
        onClose={() => setIsProfileOpen(false)}
        onSelectCountry={handleSelectCountry}
        onOpenWorldSheet={handleOpenWorldSheet}
      />

      {/* Lightweight Chat Preview Drawer */}
      <ChatDrawer
        isOpen={isChatOpen}
        selectedCountry={selectedCountry}
        onClose={() => setIsChatOpen(false)}
      />

      {/* First-time KTP Onboarding Modal (only shown when player has no KTP yet) */}
      <KtpOnboardingModal
        isOpen={isOnboardingOpen}
        onCreateKtp={handleCreateKtp}
        onStartHunting={handleStartHunting}
      />
    </main>
  );
}
