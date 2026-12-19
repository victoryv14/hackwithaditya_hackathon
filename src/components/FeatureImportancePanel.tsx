import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';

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
      <section
        className="bg-card border border-stroke rounded-xl p-4 text-xs text-muted"
        aria-label="Random Forest feature importance"
      >
        <div className="flex items-center gap-2 text-secondary font-medium mb-1">
          <BarChart3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Model feature importance</span>
        </div>
        <p className="font-mono text-[11px]">
          Run scripts/ml/export_feature_importance.py to generate public/data/rf_feature_importance.json
        </p>
      </section>
    );
  }

  if (!data) {
    return null;
  }

  const maxPercent = Math.max(...data.factors.map((f) => f.percent), 1);

  return (
    <section
      className="bg-card border border-stroke rounded-xl p-4 sm:p-5 text-primary"
      aria-label="Random Forest feature importance"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-stroke">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-secondary" strokeWidth={1.5} aria-hidden="true" />
          <h2 className="text-sm font-medium text-primary">
            Global RF feature importance
          </h2>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-muted">
          <span>Spatial test ROC-AUC</span>
          <span className="text-primary font-medium">{data.spatial_test_roc_auc.toFixed(4)}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
        {data.factors.map((factor, idx) => {
          const widthPct = (factor.percent / maxPercent) * 100;
          const isTop = idx === 0;
          return (
            <div key={factor.key} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-secondary truncate">{factor.label}</span>
                <span className="font-mono tabular-nums text-primary font-medium">
                  {factor.percent.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-elevated overflow-hidden">
                <div
                  className={`h-full rounded-full ${isTop ? 'bg-sky-focus' : 'bg-secondary/60'}`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-4 pt-3 border-t border-stroke text-[11px] text-muted leading-snug">
        {data.method}. {data.note}
      </p>
    </section>
  );
};
