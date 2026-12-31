import { useMemo, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  Globe2,
  MapPin,
  Search,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import {
  ALL_COUNTRIES,
  CONTINENTS,
  COUNTRIES_BY_CONTINENT,
  getContinentById,
  type ContinentId,
  type Country,
} from '../data/countries';

interface WorldSheetProps {
  isOpen: boolean;
  initialContinent: ContinentId | null;
  selectedCountry: Country | null;
  visited: Record<string, string>;
  onClose: () => void;
  onSelectCountry: (country: Country) => void;
}

const CONTINENT_ICONS: Record<ContinentId, typeof Globe2> = {
  afrika: Sun,
  amerika: Compass,
  asia: Globe2,
  eropa: MapPin,
  oseania: Waves,
};

export function WorldSheet({
  isOpen,
  initialContinent,
  selectedCountry,
  visited,
  onClose,
  onSelectCountry,
}: WorldSheetProps) {
  const [activeContinentId, setActiveContinentId] = useState<ContinentId | null>(initialContinent);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveContinentId(initialContinent);
      setSearchQuery('');
    }
  }, [isOpen, initialContinent]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeContinent = activeContinentId ? getContinentById(activeContinentId) : null;

  const filteredCountries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const baseList = activeContinentId
      ? COUNTRIES_BY_CONTINENT[activeContinentId]
      : ALL_COUNTRIES;

    const sorted = [...baseList].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (!query) return sorted;

    return sorted.filter((country) => country.name.toLowerCase().includes(query));
  }, [activeContinentId, searchQuery]);

  if (!isOpen) return null;

  const showGlobalSearchResults = !activeContinentId && searchQuery.trim().length > 0;
  const visitedCount = Object.keys(visited).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={activeContinent ? activeContinent.name : 'Semua 195 negara'}
    >
      {/* Dimmed bright backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/28 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      {/* Slide-up bottom sheet */}
      <div className="relative w-full max-w-lg max-h-[78dvh] md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden animate-sheet-up">
        {/* Grab handle */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {activeContinent && (
              <button
                type="button"
                onClick={() => {
                  setActiveContinentId(null);
                  setSearchQuery('');
                }}
                aria-label="Kembali ke daftar benua"
                className="w-9 h-9 -ml-1 rounded-xl flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900 truncate">
                {activeContinent ? activeContinent.name : 'Semua 195 negara'}
              </h2>
              <p className="text-[12px] font-medium text-slate-500 tabular-nums">
                {activeContinent
                  ? `${COUNTRIES_BY_CONTINENT[activeContinent.id].length} negara · Pilih untuk terbang ke peta`
                  : '5 benua · Pilih benua atau cari negara'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel dunia"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 pb-3 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeContinent
                  ? `Cari negara di ${activeContinent.name}…`
                  : 'Cari dari 195 negara…'
              }
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-slate-100/90 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Passport counter bar above list */}
        <div className="px-4 pb-2.5 shrink-0 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-700 tabular-nums">
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] leading-none font-black" aria-hidden="true">
              ✓
            </span>
            <span>Paspor: {visitedCount}/{ALL_COUNTRIES.length} negara</span>
          </div>
          {visitedCount > 0 && (
            <div className="w-20 h-1.5 rounded-full bg-slate-100 overflow-hidden shrink-0" aria-hidden="true">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, (visitedCount / ALL_COUNTRIES.length) * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="h-px bg-slate-100 shrink-0" />

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain pb-safe">
          {!activeContinent && !showGlobalSearchResults ? (
            /* Continent list (Afrika 54, Amerika 35, Asia 48, Eropa 44, Oseania 14) */
            <ul className="divide-y divide-slate-100 px-2 py-1.5">
              {CONTINENTS.map((continent) => {
                const Icon = CONTINENT_ICONS[continent.id];
                const count = COUNTRIES_BY_CONTINENT[continent.id].length;
                return (
                  <li key={continent.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveContinentId(continent.id);
                        setSearchQuery('');
                      }}
                      className="w-full min-h-[64px] flex items-center gap-3.5 px-3 py-2.5 rounded-2xl hover:bg-teal-50/70 active:bg-teal-50 transition-colors text-left cursor-pointer"
                    >
                      <div
                        className={`w-11 h-11 rounded-2xl ${continent.accentBg} ${continent.accentText} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-5 h-5" strokeWidth={2.1} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[15px] font-bold text-slate-900">
                            {continent.name}
                          </span>
                          <span className="text-[12px] font-medium text-slate-400 truncate">
                            {continent.description}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[15px] font-extrabold text-teal-700 tabular-nums">
                          {count}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            /* Country list with flag emoji + Indonesian name */
            <ul className="divide-y divide-slate-100 px-2 py-1">
              {filteredCountries.length === 0 ? (
                <li className="py-12 px-4 text-center">
                  <p className="text-[14px] font-semibold text-slate-700">
                    Negara tidak ditemukan
                  </p>
                  <p className="mt-1 text-[12px] text-slate-500">
                    Coba kata kunci lain untuk "{searchQuery}".
                  </p>
                </li>
              ) : (
                filteredCountries.map((country) => {
                  const isSelected = selectedCountry?.code === country.code;
                  const isVisited = Boolean(visited[country.code.toUpperCase()]);
                  const parentContinent = getContinentById(country.continent);
                  return (
                    <li key={country.code}>
                      <button
                        type="button"
                        onClick={() => onSelectCountry(country)}
                        className={`w-full min-h-[54px] flex items-center gap-3.5 px-3 py-2 rounded-xl transition-colors text-left cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50 text-teal-900'
                            : 'hover:bg-slate-50 active:bg-teal-50/60 text-slate-900'
                        }`}
                      >
                        <span
                          className="text-[24px] leading-none w-8 text-center shrink-0 select-none"
                          aria-hidden="true"
                        >
                          {country.flag}
                        </span>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-[15px] font-semibold truncate">
                              {country.name}
                            </p>
                            {isVisited && (
                              <span
                                title="Sudah dicap di paspor"
                                aria-label="Sudah dicap"
                                className="inline-flex items-center justify-center w-4.5 h-4.5 rounded-full bg-emerald-100 text-emerald-700 shrink-0"
                              >
                                <Check className="w-3 h-3" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          {showGlobalSearchResults && (
                            <p className="text-[11px] font-medium text-slate-500">
                              {parentContinent.name}
                            </p>
                          )}
                        </div>

                        {isSelected ? (
                          <Check className="w-5 h-5 text-teal-600 shrink-0" strokeWidth={2.5} />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
