import React, { useState } from 'react';
import { HelpCircle, Mountain, PanelRightClose, PanelRightOpen, Volume2, VolumeX } from 'lucide-react';
import type { RolePolicy } from '../config/roleAccess';
import { speakText, stopSpeaking, useLanguage } from '../i18n/LanguageContext';
import { LANG_LABELS, LangCode } from '../i18n/translations';

interface HeaderProps {
  gsiCount: number;
  policy: RolePolicy;
  railOpen: boolean;
  ttsSummary: string;
  onToggleRail: () => void;
  onOpenTour: () => void;
}

const LANGS: LangCode[] = ['en', 'te', 'hi'];

export const Header: React.FC<HeaderProps> = ({
  gsiCount,
  policy,
  railOpen,
  ttsSummary,
  onToggleRail,
  onOpenTour,
}) => {
  const { lang, setLang, t, bcp47 } = useLanguage();
  const [speaking, setSpeaking] = useState(false);

  const roleLabel =
    policy.role === 'admin'
      ? t.roleAdmin
      : policy.role === 'officer'
        ? t.roleOfficer
        : policy.role === 'citizen'
          ? t.roleCitizen
          : t.roleGuest;

  const handleToggleTts = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(ttsSummary, bcp47, () => setSpeaking(false));
    setSpeaking(ok);
  };

  return (
    <header className="h-[52px] flex-shrink-0 bg-card border-b border-stroke px-2 sm:px-4 flex items-center justify-between gap-2 select-none z-[1020] max-w-full overflow-x-hidden">
      {/* Brand */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-md bg-elevated border border-stroke-strong flex items-center justify-center text-sky-focus flex-shrink-0">
          <Mountain className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-[13px] sm:text-sm font-semibold text-primary tracking-tight truncate">
            LRSS
          </h1>
          <span className="text-muted text-xs hidden sm:inline">/</span>
          <span className="text-xs font-medium text-secondary truncate hidden sm:inline">
            {t.district}
          </span>
          {policy.showTechnicalTelemetry && (
            <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-elevated border border-stroke font-mono text-[10px] text-muted">
              EPSG:32644 · 29 m
            </span>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {policy.showTechnicalTelemetry && (
          <div className="hidden xl:flex items-center divide-x divide-stroke rounded-md bg-app border border-stroke text-[11px] font-mono tabular-nums">
            <div className="px-2.5 py-1 flex items-center gap-1.5">
              <span className="text-muted font-sans">{t.mapped}</span>
              <span className="text-primary font-medium">6,998 km²</span>
            </div>
            <div className="px-2.5 py-1 flex items-center gap-1.5">
              <span className="text-muted font-sans">GSI</span>
              <span className="text-primary font-medium">{gsiCount}</span>
            </div>
            <div className="px-2.5 py-1 flex items-center gap-1.5">
              <span className="text-muted font-sans">ROC-AUC</span>
              <span className="text-sky-focus font-medium">0.8979</span>
            </div>
          </div>
        )}

        {/* Language switcher (EN / Telugu / Hindi) */}
        <div
          className="inline-flex items-center rounded-md bg-app border border-stroke p-0.5 text-[10px] font-medium"
          role="group"
          aria-label="Language switcher"
        >
          {LANGS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                stopSpeaking();
                setSpeaking(false);
                setLang(code);
              }}
              aria-pressed={lang === code}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                lang === code
                  ? 'bg-sky-focus/25 text-primary'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>

        {/* TTS Speaker button */}
        <button
          type="button"
          onClick={handleToggleTts}
          className={`inline-flex items-center justify-center w-8 h-8 rounded-md bg-app border text-secondary hover:text-primary hover:bg-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus ${
            speaking ? 'border-sky-focus text-sky-focus' : 'border-stroke'
          }`}
          title={speaking ? t.stopReading : t.readAloud}
          aria-label={speaking ? t.stopReading : t.readAloud}
        >
          {speaking ? (
            <VolumeX className="w-4 h-4" strokeWidth={1.6} />
          ) : (
            <Volume2 className="w-4 h-4" strokeWidth={1.6} />
          )}
        </button>

        {/* Replay Onboarding Tour button */}
        <button
          type="button"
          onClick={onOpenTour}
          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-app border border-stroke text-secondary hover:text-primary hover:bg-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
          title={t.tourButton}
          aria-label={t.tourButton}
        >
          <HelpCircle className="w-4 h-4" strokeWidth={1.6} />
        </button>

        <span className="hidden sm:inline-flex items-center px-2 py-1 rounded-md bg-app border border-stroke text-[10.5px] font-mono text-secondary">
          {roleLabel}
        </span>

        <button
          type="button"
          onClick={onToggleRail}
          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-app border border-stroke text-secondary hover:text-primary hover:bg-elevated hover:border-stroke-strong transition-colors focus:outline-none focus:ring-2 focus:ring-sky-focus"
          aria-label={railOpen ? t.hidePanel : t.showPanel}
          aria-expanded={railOpen}
        >
          {railOpen ? (
            <PanelRightClose className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <PanelRightOpen className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
};
