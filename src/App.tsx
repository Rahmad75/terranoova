import { useCallback, useEffect, useState } from 'react';
import { BottomNav, type NavTabId } from './components/BottomNav';
import { ChatDrawer } from './components/ChatDrawer';
import { TopBar } from './components/TopBar';
import { WorldMap } from './components/WorldMap';
import { WorldSheet } from './components/WorldSheet';
import { getContinentById, type ContinentId, type Country } from './data/countries';

const TAB_LABELS: Record<Exclude<NavTabId, 'dunia'>, string> = {
  rumah: 'Rumah',
  negara: 'Negara',
  diri: 'Diri',
  properti: 'Properti',
  aliansi: 'Aliansi',
  berita: 'Berita',
};

export default function App() {
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [isWorldSheetOpen, setIsWorldSheetOpen] = useState(false);
  const [sheetContinent, setSheetContinent] = useState<ContinentId | null>(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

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
    setSheetContinent(null);
    setIsWorldSheetOpen(true);
  }, []);

  const handleOpenContinentSheet = useCallback((continentId: ContinentId) => {
    setIsChatOpen(false);
    setSheetContinent(continentId);
    setIsWorldSheetOpen(true);
  }, []);

  const handleSelectCountry = useCallback((country: Country) => {
    setSelectedCountry(country);
    setIsWorldSheetOpen(false);
    setSheetContinent(null);
    setNotice(null);
  }, []);

  const handleResetWorld = useCallback(() => {
    setSelectedCountry(null);
    setResetTrigger((prev) => prev + 1);
  }, []);

  const handleSelectTab = useCallback(
    (tab: NavTabId) => {
      if (tab === 'dunia') {
        handleOpenWorldSheet();
        return;
      }
      setNotice(`Menu ${TAB_LABELS[tab]} akan tersedia di tahap berikutnya.`);
    },
    [handleOpenWorldSheet],
  );

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#dceef8]">
      {/* Real full-screen interactive MapLibre GL JS world map */}
      <WorldMap
        selectedCountry={selectedCountry}
        resetTrigger={resetTrigger}
        onMapInteract={() => {
          if (notice) setNotice(null);
        }}
      />

      {/* Floating Top Bar & Breadcrumb */}
      <TopBar
        selectedCountry={selectedCountry}
        selectedContinent={selectedContinent}
        onResetWorld={handleResetWorld}
        onOpenWorldSheet={handleOpenWorldSheet}
        onOpenContinentSheet={handleOpenContinentSheet}
      />

      {/* Subtle transient notice for non-active stage-1 menus */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-32 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] px-4 py-2.5 rounded-2xl bg-slate-900/88 text-white text-[12px] font-semibold shadow-lg backdrop-blur-sm animate-fade-in whitespace-nowrap truncate pointer-events-none"
        >
          {notice}
        </div>
      )}

      {/* Floating Chat Button + 7-item Bottom Navigation */}
      <BottomNav
        activeTab="dunia"
        selectedCountry={selectedCountry}
        onSelectTab={handleSelectTab}
        onOpenChat={() => {
          setIsWorldSheetOpen(false);
          setIsChatOpen(true);
        }}
      />

      {/* Bottom Sheet: All 195 Countries & Continents */}
      <WorldSheet
        isOpen={isWorldSheetOpen}
        initialContinent={sheetContinent}
        selectedCountry={selectedCountry}
        onClose={() => setIsWorldSheetOpen(false)}
        onSelectCountry={handleSelectCountry}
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
