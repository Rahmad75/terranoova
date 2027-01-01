import { useEffect, useState } from 'react';
import { ChevronRight, Share2, Sparkles, X } from 'lucide-react';
import {
  TUTORIAL_TOTAL_STEPS,
  type TutorialStepDef,
} from '../data/tutorial';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface TutorialOverlayProps {
  isOpen: boolean;
  step: TutorialStepDef;
  targetSelector: string | null;
  rewardLabel?: string | null;
  rewardClaimed?: boolean;
  isBusy?: boolean;
  onAdvance: () => void;
  onSkip: () => void;
  onClose: () => void;
  onShare: () => void;
}

function measureTarget(selector: string | null): SpotlightRect | null {
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return null;
  if (
    rect.bottom < -40 ||
    rect.top > window.innerHeight + 40 ||
    rect.right < -40 ||
    rect.left > window.innerWidth + 40
  ) {
    return null;
  }
  const pad = 6;
  return {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
    height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
  };
}

export function TutorialOverlay({
  isOpen,
  step,
  targetSelector,
  rewardLabel = null,
  rewardClaimed = false,
  isBusy = false,
  onAdvance,
  onSkip,
  onClose,
  onShare,
}: TutorialOverlayProps) {
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800,
  );

  useEffect(() => {
    if (!isOpen) {
      setTargetRect(null);
      return;
    }
    const update = () => {
      setViewportHeight(window.innerHeight);
      setTargetRect(measureTarget(targetSelector));
    };
    update();
    const interval = window.setInterval(update, 180);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [isOpen, targetSelector, step.id]);

  if (!isOpen) return null;

  const isClosing = step.id === 'closing';
  const stepNum = step.index + 1;

  // Position compact card opposite the spotlight so the highlighted control stays visible & clickable
  const targetCenterY = targetRect ? targetRect.top + targetRect.height / 2 : viewportHeight * 0.5;
  const placeAtTop = Boolean(
    step.id === 'ktp' ||
      (targetRect && targetCenterY >= viewportHeight * 0.48),
  );

  const positionClass = placeAtTop
    ? 'top-[calc(max(0.5rem,env(safe-area-inset-top))+10px)]'
    : 'bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+134px)]';

  return (
    <div
      className="fixed inset-0 z-[75] pointer-events-none"
      aria-live="polite"
      aria-label={`Tutorial langkah ${stepNum} dari ${TUTORIAL_TOTAL_STEPS}`}
    >
      {/* Non-blocking pulsing spotlight ring over the exact target element */}
      {targetRect && (
        <div
          className="fixed rounded-2xl border-[3px] border-teal-500 shadow-[0_0_0_4px_rgba(20,184,166,0.28),0_0_24px_rgba(20,184,166,0.45)] animate-pulse pointer-events-none transition-all duration-200"
          style={{
            top: `${targetRect.top}px`,
            left: `${targetRect.left}px`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
          }}
        />
      )}

      {/* Small bright tutorial card (leaves map & real buttons visible and interactive) */}
      <div
        className={`fixed left-3 right-3 ${positionClass} flex justify-center pointer-events-none`}
      >
        <div className="pointer-events-auto w-full max-w-sm rounded-2xl bg-white/97 backdrop-blur-md border border-teal-200 shadow-[0_14px_38px_rgba(15,23,42,0.22)] p-3.5 animate-fade-in">
          {/* Header row */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-extrabold tabular-nums">
                  <Sparkles className="w-2.5 h-2.5 text-teal-600" />
                  Langkah {stepNum}/{TUTORIAL_TOTAL_STEPS}
                </span>
                {step.actionHint && (
                  <span className="text-[10px] font-bold text-amber-700 truncate">
                    {step.actionHint}
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-[14px] font-extrabold tracking-tight text-slate-900 leading-tight">
                {step.title}
              </h3>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup tutorial"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Short 1-2 sentence instruction */}
          <p className="mt-1.5 text-[12px] font-medium text-slate-600 leading-snug">
            {step.body}
          </p>

          {/* One-time reward callout on closing step */}
          {isClosing && rewardLabel && !rewardClaimed && (
            <div className="mt-2 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-800">
              Hadiah selesai: +{rewardLabel} (masuk Dompet, sekali saja)
            </div>
          )}

          {/* Slim progress strip */}
          <div className="mt-2.5 h-1 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.round((stepNum / TUTORIAL_TOTAL_STEPS) * 100)}%` }}
            />
          </div>

          {/* Action buttons */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSkip}
              disabled={isBusy}
              className="h-8 px-2.5 rounded-lg text-[11.5px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Lewati
            </button>

            <div className="flex items-center gap-1.5">
              {isClosing && (
                <button
                  type="button"
                  onClick={onShare}
                  className="h-8 px-3 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Bagikan
                </button>
              )}

              {step.allowManualAdvance && (
                <button
                  type="button"
                  onClick={onAdvance}
                  disabled={isBusy}
                  className="h-8 px-3.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11.5px] font-extrabold inline-flex items-center gap-1 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{step.manualLabel ?? 'Lanjut'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
