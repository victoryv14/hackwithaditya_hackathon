import React, { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';

interface FactorImportance {
  key: string;
  label: string;
  importance: number;
  percent: number;
}

interface FeatureImportancePayload {
  model: string;
  spatial_test_roc_auc: number;
  method: string;
  total_importance: number;
  factors: FactorImportance[];
  note: string;
}

export const FeatureImportancePanel: React.FC = () => {
  const { t } = useLanguage();
  const [data, setData] = useState<FeatureImportancePayload | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/data/rf_feature_importance.json')
      .then((res) => {
        if (!res.ok) throw new Error('missing');
        return res.json();
      })
      .then((json: FeatureImportancePayload) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setMissing(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (missing) {
    return (
      <section className="space-y-1.5" aria-label="Random Forest feature importance">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
          RF feature importance
        </h2>
        <p className="font-mono text-[11px] text-muted leading-snug">
          Run scripts/ml/export_feature_importance.py to load importances.
        </p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-2.5" aria-busy="true" aria-label="Loading feature importance">
        <div className="h-3 w-36 bg-elevated rounded animate-pulse" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-1">
            <div className="h-2.5 w-full bg-elevated rounded animate-pulse" />
            <div className="h-1.5 w-3/4 bg-elevated rounded animate-pulse" />
          </div>
        ))}
      </section>
    );
  }

  const maxPercent = Math.max(...data.factors.map((f) => f.percent), 1);

  return (
    <section className="space-y-3" aria-labelledby="rf-importance-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="rf-importance-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary"
        >
          {t.globalRfImportance}
        </h2>
        <span className="font-mono tabular-nums text-[11px] text-muted">
          Gini · 300 trees
        </span>
      </div>

      <div className="space-y-2.5">
        {data.factors.map((factor, idx) => {
          const widthPct = (factor.percent / maxPercent) * 100;
          const isTop = idx === 0;
          return (
            <div key={factor.key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className={isTop ? 'text-primary font-medium' : 'text-secondary'}>
                  {factor.label}
                </span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isTop ? 'text-sky-focus font-medium' : 'text-primary'
                  }`}
                >
                  {factor.percent.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-app border border-stroke/60 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isTop ? 'bg-sky-focus' : 'bg-secondary/55'
                  }`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
