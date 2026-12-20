import React, { useEffect, useState } from 'react';
import { Compass, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({ open, onClose }) => {
  const { t } = useLanguage();
  const [step, setStep] = useState(0);

  const steps = [
    { title: t.tourStep1Title, body: t.tourStep1Body },
    { title: t.tourStep2Title, body: t.tourStep2Body },
    { title: t.tourStep3Title, body: t.tourStep3Body },
    { title: t.tourStep4Title, body: t.tourStep4Body },
  ];

  useEffect(() => {
    if (!open) {
      setStep(0);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const current = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-[1300] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <div className="w-full max-w-md rounded-xl bg-card border border-stroke-strong shadow-drawer p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-focus flex-shrink-0" aria-hidden="true" />
            <h2 id="onboarding-tour-title" className="text-sm font-semibold text-primary">
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.tourSkip}
            className="p-1 rounded text-muted hover:text-primary hover:bg-elevated"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-secondary leading-relaxed">{current.body}</p>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === step ? 'w-6 bg-sky-focus' : 'w-1.5 bg-stroke-strong'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-muted hover:text-primary px-2 py-1"
          >
            {t.tourSkip}
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="px-3 py-1.5 rounded-md border border-stroke bg-app text-xs font-medium text-secondary hover:text-primary"
              >
                {t.tourBack}
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onClose() : setStep((s) => s + 1))}
              className="px-3.5 py-1.5 rounded-md border border-sky-focus/60 bg-sky-focus/20 text-xs font-semibold text-primary hover:bg-sky-focus/30"
            >
              {isLast ? t.tourDone : t.tourNext}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
