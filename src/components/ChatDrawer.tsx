import { useEffect } from 'react';
import { MessageCircle, X } from 'lucide-react';
import type { Country } from '../data/countries';

interface ChatDrawerProps {
  isOpen: boolean;
  selectedCountry: Country | null;
  onClose: () => void;
}

export function ChatDrawer({ isOpen, selectedCountry, onClose }: ChatDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const title = selectedCountry ? `Chat ${selectedCountry.name}` : 'Chat Dunia';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-slate-900/24 backdrop-blur-[2px] animate-fade-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg md:mb-4 bg-white rounded-t-3xl md:rounded-3xl shadow-[0_-10px_36px_rgba(15,23,42,0.15)] overflow-hidden animate-sheet-up pb-safe">
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              {selectedCountry ? (
                <span className="text-lg leading-none">{selectedCountry.flag}</span>
              ) : (
                <MessageCircle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-extrabold text-slate-900 truncate">{title}</h2>
              <p className="text-[12px] text-slate-500">
                Saluran obrolan · Tahap berikutnya
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup chat"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-8 text-center">
          <p className="text-[15px] font-bold text-slate-900">
            {selectedCountry
              ? `Ruang obrolan ${selectedCountry.name} segera hadir`
              : 'Ruang obrolan global segera hadir'}
          </p>
          <p className="mt-1.5 text-[13px] text-slate-500 leading-relaxed max-w-xs mx-auto">
            Saat ini Anda berada di Tahap 1 yang berfokus pada eksplorasi peta dunia, 195 negara, jalan, dan gedung 3D.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 h-11 px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[13px] font-bold transition-colors cursor-pointer"
          >
            Kembali ke Peta
          </button>
        </div>
      </div>
    </div>
  );
}
