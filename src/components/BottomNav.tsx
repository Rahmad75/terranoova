import {
  Building2,
  Flag,
  Globe2,
  Home,
  MessageCircle,
  Newspaper,
  Shield,
  User,
} from 'lucide-react';
import type { Country } from '../data/countries';

export type NavTabId =
  | 'rumah'
  | 'negara'
  | 'diri'
  | 'properti'
  | 'aliansi'
  | 'berita'
  | 'dunia';

const NAV_ITEMS: { id: NavTabId; label: string; icon: typeof Home }[] = [
  { id: 'rumah', label: 'Rumah', icon: Home },
  { id: 'negara', label: 'Negara', icon: Flag },
  { id: 'diri', label: 'Diri', icon: User },
  { id: 'properti', label: 'Properti', icon: Building2 },
  { id: 'aliansi', label: 'Aliansi', icon: Shield },
  { id: 'berita', label: 'Berita', icon: Newspaper },
  { id: 'dunia', label: 'Dunia', icon: Globe2 },
];

interface BottomNavProps {
  activeTab: NavTabId;
  selectedCountry: Country | null;
  onSelectTab: (tab: NavTabId) => void;
  onOpenChat: () => void;
}

export function BottomNav({
  activeTab,
  selectedCountry,
  onSelectTab,
  onOpenChat,
}: BottomNavProps) {
  const chatLabel = selectedCountry ? `Chat ${selectedCountry.name}` : 'Chat';

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-2.5 pb-safe">
      <div className="max-w-lg mx-auto mb-2 flex flex-col gap-2">
        {/* Floating Chat button above bottom nav */}
        <div className="flex items-center justify-start px-0.5">
          <button
            type="button"
            onClick={onOpenChat}
            className="pointer-events-auto inline-flex items-center gap-2 max-w-[82%] h-11 px-4 rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-[0.97] text-white shadow-[0_8px_22px_rgba(13,148,136,0.34)] transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.2} />
            <span className="text-[13px] font-bold truncate whitespace-nowrap">
              {chatLabel}
            </span>
          </button>
        </div>

        {/* Floating 7-item Bottom Navigation Dock */}
        <nav
          aria-label="Navigasi utama"
          className="pointer-events-auto grid grid-cols-7 items-center px-1 py-1.5 rounded-2xl bg-white/94 backdrop-blur-md shadow-[0_8px_28px_rgba(15,23,42,0.14)] border border-white/85"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tutorial={`nav-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-700'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50/80'
                }`}
              >
                <Icon
                  className="w-[18px] h-[18px] shrink-0"
                  strokeWidth={isActive ? 2.4 : 1.9}
                />
                <span
                  className={`text-[10px] leading-none whitespace-nowrap tracking-[-0.02em] ${
                    isActive ? 'font-bold text-teal-800' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
