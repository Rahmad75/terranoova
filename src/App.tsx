import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type NavTabId } from './components/BottomNav';
import { ChatDrawer } from './components/ChatDrawer';
import { CountryInfoPanel } from './components/CountryInfoPanel';
import { ProfileSheet } from './components/ProfileSheet';
import { TopBar } from './components/TopBar';
import { WorldMap } from './components/WorldMap';
import { WorldSheet } from './components/WorldSheet';
import { getContinentById, type ContinentId, type Country } from './data/countries';
import {
  loadPassportProgress,
  stampCountryInProgress,
  type PassportProgress,
} from './utils/passportStorage';

const TAB_LABELS: Record<Exclude<NavTabId, 'dunia' | 'diri'>, string> = {
  rumah: 'Rumah',
  negara: 'Negara',
  properti: 'Properti',
  aliansi: 'Aliansi',
  berita: 'Berita',
};

export default function App() {
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isCountryPanelOpen, setIsCountryPanelOpen] = useState(false);
  const [isWorldSheetOpen, setIsWorldSheetOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [sheetContinent, setSheetContinent] = useState<ContinentId | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<PassportProgress>(() => loadPassportProgress());

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const selectedContinent = selectedCountry
    ? getContinentById(selectedCountry.continent)
    : null;

  const handleOpenWorldSheet = useCallback(() => {
    setIsChatOpen(false);
    setIsProfileOpen(false);
    setSheetContinent(null);
    setIsWorldSheetOpen(true);
  }, []);

  const handleOpenContinentSheet = useCallback((continentId: ContinentId) => {
    setIsChatOpen(false);
    setIsProfileOpen(false);
    setSheetContinent(continentId);
    setIsWorldSheetOpen(true);
  }, []);

  const handleSelectCountry = useCallback((country: Country) => {
    setSelectedCountry(country);
    setIsCountryPanelOpen(false);
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsChatOpen(false);
    setSheetContinent(null);
    setNotice(null);
  }, []);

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
    setResetTrigger((prev) => prev + 1);
  }, []);

  const handleStampCountry = useCallback(
    (country: Country): { rewarded: boolean; leveledUp: boolean } => {
      // Strictly enforce: can only stamp when this country's panel is currently open on the map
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

  const handleOpenChat = useCallback(() => {
    setIsWorldSheetOpen(false);
    setIsProfileOpen(false);
    setIsChatOpen(true);
  }, []);

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      if (tab === 'dunia') {
        handleOpenWorldSheet();
        return;
      }
      if (tab === 'diri') {
        setIsChatOpen(false);
        setIsWorldSheetOpen(false);
        setIsProfileOpen(true);
        return;
      }
      setNotice(`Menu ${TAB_LABELS[tab]} akan tersedia di tahap berikutnya.`);
    },
    [handleOpenWorldSheet],
  );

  const visitedDateIso = selectedCountry
    ? progress.visited[selectedCountry.code.toUpperCase()] ?? null
    : null;

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#dceef8]">
      {/* Real full-screen interactive MapLibre GL JS world map */}
      <WorldMap
        selectedCountry={selectedCountry}
        resetTrigger={resetTrigger}
        onFlyEnd={handleFlyEnd}
        onMapInteract={() => {
          if (notice) setNotice(null);
        }}
      />

      {/* Floating Top Bar & Breadcrumb */}
      <TopBar
        selectedCountry={selectedCountry}
        selectedContinent={selectedContinent}
        gold={progress.gold}
        level={progress.level}
        onResetWorld={handleResetWorld}
        onOpenWorldSheet={handleOpenWorldSheet}
        onOpenContinentSheet={handleOpenContinentSheet}
      />

      {/* Subtle transient notice for non-active menus */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-32 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] px-4 py-2.5 rounded-2xl bg-slate-900/88 text-white text-[12px] font-semibold shadow-lg backdrop-blur-sm animate-fade-in whitespace-nowrap truncate pointer-events-none"
        >
          {notice}
        </div>
      )}

      {/* Country Info & Passport Stamp Panel (appears after flyTo lands at capital) */}
      <CountryInfoPanel
        country={selectedCountry}
        isOpen={isCountryPanelOpen && !isWorldSheetOpen && !isProfileOpen && !isChatOpen}
        visitedDateIso={visitedDateIso}
        onStamp={handleStampCountry}
        onOpenChat={handleOpenChat}
        onClose={() => setIsCountryPanelOpen(false)}
      />

      {/* Floating Chat Button + 7-item Bottom Navigation */}
      <BottomNav
        activeTab={isProfileOpen ? 'diri' : 'dunia'}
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

      {/* Profile & Passport Collection Sheet (Menu Diri) */}
      <ProfileSheet
        isOpen={isProfileOpen}
        progress={progress}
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
    </main>
  );
}
