import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  FileWarning,
  Lock,
  LogOut,
  Navigation,
  Route,
  ShieldCheck,
} from 'lucide-react';
import type { RainfallDuration } from './RainfallTriggerPanel';
import type { Mc3TabKey, RolePolicy, UserRole } from '../config/roleAccess';
import { useLanguage } from '../i18n/LanguageContext';

export interface AuthUser {
  username: string;
  role: UserRole;
  display_name: string;
}

export interface RoadRiskItem {
  id: string;
  name: string;
  status: 'CLOSE' | 'CAUTION' | 'OPEN';
  max_risk: number;
  mean_risk: number;
  high_risk_samples: number;
  coords: [number, number][];
}

export interface EvacuationPlan {
  origin: { lat: number; lng: number };
  shelter: { id: string; name: string; lat: number; lng: number; capacity: number };
  route: {
    strategy: string;
    cost: number;
    distance_km: number;
    max_risk: number;
    mean_risk: number;
    high_risk_cells_crossed: number;
    coords: [number, number][];
  };
  avoids_high_risk: boolean;
}

interface AuditLogRow {
  id: number;
  username: string;
  role: string;
  action: string;
  target: string;
  status: string;
  created_at: string;
}

interface DbUserRow {
  id: number;
  username: string;
  role: UserRole;
  display_name: string;
  created_at: string;
}

interface Mc3ResponsePanelProps {
  apiBaseUrl: string;
  rainfallMm: number;
  durationH: RainfallDuration;
  clickedPos: [number, number] | null;
  roads: RoadRiskItem[];
  evacPlan: EvacuationPlan | null;
  user: AuthUser | null;
  policy: RolePolicy;
  onAuthChange: (user: AuthUser | null) => void;
  onRoadsLoaded: (roads: RoadRiskItem[]) => void;
  onEvacLoaded: (plan: EvacuationPlan | null) => void;
}

export const Mc3ResponsePanel: React.FC<Mc3ResponsePanelProps> = ({
  apiBaseUrl,
  rainfallMm,
  durationH,
  clickedPos,
  roads,
  evacPlan,
  user,
  policy,
  onAuthChange,
  onRoadsLoaded,
  onEvacLoaded,
}) => {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Mc3TabKey>(policy.visibleTabs[0] ?? 'alerts');
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    if (policy.visibleTabs.length > 0 && !policy.visibleTabs.includes(tab)) {
      setTab(policy.visibleTabs[0]);
    }
  }, [policy.visibleTabs, tab]);
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Subscribe form (citizen only)
  const [subVillage, setSubVillage] = useState('Joshimath');
  const [subContact, setSubContact] = useState('');

  // Auto-dispatch alert form (officer & admin only — targets chosen by location risk)
  const [alertMsg, setAlertMsg] = useState('Move to nearest high-ground shelter immediately.');
  const [lastAffected, setLastAffected] = useState<
    Array<{
      village: string;
      dynamic_score: number;
      risk_level: string;
      recipients_count: number;
    }>
  >([]);

  // Incident form
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [incPhoto, setIncPhoto] = useState<string | null>(null);

  // Audit logs & DB users (admin only)
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [dbUsers, setDbUsers] = useState<DbUserRow[]>([]);

  const authHeaders = (): Record<string, string> =>
    token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      : { 'Content-Type': 'application/json' };

  const flash = (kind: 'ok' | 'err', text: string) => setStatusMsg({ kind, text });

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const payload =
      authMode === 'register'
        ? { username, password, display_name: displayName }
        : { username, password };
    try {
      const res = await fetch(`${apiBaseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || `Authentication failed (${res.status})`);
        return;
      }
      setToken(data.token);
      onAuthChange(data.user);
      setPassword('');
      setDisplayName('');
      flash(
        'ok',
        authMode === 'register'
          ? `Account created & signed in as ${data.user.username} (citizen).`
          : `Signed in as ${data.user.username} (${data.user.role}).`
      );
    } catch {
      flash('err', 'API offline. Start npm run dev.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    onAuthChange(null);
    setAuditLogs([]);
    setDbUsers([]);
    onRoadsLoaded([]);
    onEvacLoaded(null);
    flash('ok', 'Signed out.');
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return flash('err', 'Please sign in first.');
    setBusy(true);
    try {
      const [lat, lng] = clickedPos ?? [30.55, 79.56];
      const res = await fetch(`${apiBaseUrl}/api/subscriptions`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          village: subVillage,
          lat,
          lng,
          channel: 'telegram',
          contact: subContact,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash('err', `${res.status}: ${data.error}`);
      setSubContact('');
      flash('ok', `Subscribed ${data.village} (${data.contact_masked}).`);
    } catch {
      flash('err', 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchAlert = async () => {
    if (!token) return flash('err', 'Please sign in first.');
    setBusy(true);
    setLastAffected([]);
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/dispatch`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          rain_mm: rainfallMm,
          duration_h: durationH,
          message: alertMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash('err', `${res.status}: ${data.error}`);
      const affected = data.affected_locations || [];
      setLastAffected(affected);
      if (data.affected_count === 0) {
        flash(
          'ok',
          `Checked ${data.evaluated_subscriptions} subscribed location(s): none at elevated risk (≥ 0.50).`
        );
        return;
      }
      const tg = data.telegram?.sent ? 'Telegram sent' : 'saved locally';
      flash(
        'ok',
        `Auto-sent to ${data.affected_count} subscriber(s) in ${affected.length} elevated-risk location(s) in ${(data.dispatch_ms / 1000).toFixed(2)}s (${tg}).`
      );
    } catch {
      flash('err', 'Alert request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadRoads = async () => {
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBaseUrl}/api/roads/risk?duration_h=${durationH}&rain_mm=${rainfallMm}`
      );
      const data = await res.json();
      if (!res.ok) return flash('err', data.error || `Error ${res.status}`);
      onRoadsLoaded(data.roads || []);
      flash('ok', `Evaluated ${(data.roads || []).length} Chamoli road segments.`);
    } catch {
      flash('err', 'Failed to load road risk.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlanEvac = async () => {
    setBusy(true);
    try {
      const [lat, lng] = clickedPos ?? [30.48, 79.48];
      const res = await fetch(
        `${apiBaseUrl}/api/evacuation/route?lat=${lat}&lng=${lng}&duration_h=${durationH}&rain_mm=${rainfallMm}`
      );
      const data = await res.json();
      if (!res.ok) return flash('err', data.error || `Error ${res.status}`);
      onEvacLoaded(data);
      flash('ok', `Route ready → ${data.shelter.name} (${data.route.distance_km} km).`);
    } catch {
      flash('err', 'Failed to plan route.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return setIncPhoto(null);
    if (file.size > 2 * 1024 * 1024) {
      flash('err', 'Photo must be <= 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setIncPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return flash('err', 'Please sign in first.');
    setBusy(true);
    try {
      const [lat, lng] = clickedPos ?? [30.4, 79.32];
      const res = await fetch(`${apiBaseUrl}/api/incidents`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title: incTitle,
          description: incDesc,
          lat,
          lng,
          photo_base64: incPhoto,
        }),
      });
      const data = await res.json();
      if (!res.ok) return flash('err', `${res.status}: ${data.error}`);
      setIncTitle('');
      setIncDesc('');
      setIncPhoto(null);
      flash('ok', `Incident #${data.id} reported${data.has_photo ? ' with photo' : ''}.`);
    } catch {
      flash('err', 'Failed to submit incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadAudit = async () => {
    if (!token) return flash('err', 'Please sign in first.');
    setBusy(true);
    try {
      const [auditRes, usersRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/audit-logs`, { headers: authHeaders() }),
        fetch(`${apiBaseUrl}/api/users`, { headers: authHeaders() }),
      ]);
      const data = await auditRes.json();
      if (!auditRes.ok) return flash('err', `${auditRes.status}: ${data.error}`);
      setAuditLogs(data.logs || []);
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setDbUsers(usersData.users || []);
      }
      flash('ok', `Loaded ${(data.logs || []).length} audit entries.`);
    } catch {
      flash('err', 'Failed to load audit logs.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3" aria-labelledby="mc3-heading">
      {/* Section heading encapsulated per role */}
      <div className="flex items-center justify-between gap-2">
        <h2
          id="mc3-heading"
          className="text-[11px] font-semibold uppercase tracking-wider text-secondary flex items-center gap-1.5"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-sky-focus" strokeWidth={1.75} aria-hidden="true" />
          {policy.role === 'guest'
            ? t.accountHeading
            : policy.role === 'citizen'
              ? t.alertNotifHeading
              : t.opsHeading}
        </h2>
        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border border-stroke text-secondary hover:text-primary"
          >
            <span>{user.role.toUpperCase()}</span>
            <LogOut className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Login / Citizen Register bar when signed out */}
      {!user && (
        <form onSubmit={handleAuthSubmit} className="space-y-1.5 p-2.5 rounded-md border border-stroke bg-app">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <div className="flex items-center gap-1 text-secondary">
              <Lock className="w-3 h-3 text-muted" />
              <span>{authMode === 'register' ? t.createAccount : t.signIn}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                setStatusMsg(null);
              }}
              className="text-sky-focus hover:underline font-medium"
            >
              {authMode === 'login' ? t.register : t.backToSignIn}
            </button>
          </div>
          {authMode === 'register' && (
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Full name"
              className="w-full px-2 py-1 rounded bg-card border border-stroke text-xs text-primary"
              aria-label="Full name"
            />
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              autoComplete="username"
              className="px-2 py-1 rounded bg-card border border-stroke text-xs text-primary"
              aria-label="Username"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authMode === 'register' ? 'Password (6+ chars)' : 'Password'}
              autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
              className="px-2 py-1 rounded bg-card border border-stroke text-xs text-primary"
              aria-label="Password"
              required
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-1 rounded bg-sky-focus/20 border border-sky-focus/60 text-xs font-medium text-primary hover:bg-sky-focus/30 disabled:opacity-50"
          >
            {authMode === 'register' ? t.createAccount : t.signIn}
          </button>
        </form>
      )}

      {/* Status banner */}
      {statusMsg && (
        <div
          className={`px-2.5 py-1.5 rounded text-[11px] border ${
            statusMsg.kind === 'ok'
              ? 'border-tier-low/40 bg-tier-low/10 text-tier-low'
              : 'border-tier-veryHigh/45 bg-tier-veryHigh/15 text-tier-veryHigh'
          }`}
          role="status"
        >
          {statusMsg.text}
        </div>
      )}

      {/* Role-filtered Tabs (hidden when 0 or 1 tab is allowed) */}
      {policy.visibleTabs.length > 1 && (
        <div
          className="grid gap-1 p-0.5 rounded-md bg-app border border-stroke text-[10.5px]"
          style={{ gridTemplateColumns: `repeat(${policy.visibleTabs.length}, minmax(0, 1fr))` }}
        >
          {(
            [
              ['alerts', t.tabAlerts],
              ['roads', t.tabRoutes],
              ['incident', t.tabReport],
              ['admin', t.tabAudit],
            ] as [Mc3TabKey, string][]
          )
            .filter(([k]) => policy.visibleTabs.includes(k))
            .map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`py-1 rounded font-medium ${
                  tab === k
                    ? 'bg-elevated text-primary border border-stroke-strong'
                    : 'text-secondary hover:text-primary border border-transparent'
                }`}
              >
                {label}
              </button>
            ))}
        </div>
      )}

      {/* Tab: Alerts & Subscriptions */}
      {tab === 'alerts' && policy.visibleTabs.includes('alerts') && (
        <div className="space-y-2.5">
          {policy.canSubscribeAlerts && (
            <form onSubmit={handleSubscribe} className="space-y-1.5">
              <div className="text-[10.5px] text-secondary flex items-center gap-1">
                <Bell className="w-3 h-3" /> {t.subscribeVillage}
              </div>
              <div className="text-[10px] font-mono text-muted">
                Location: {(clickedPos?.[0] ?? 30.55).toFixed(4)}°N, {(clickedPos?.[1] ?? 79.56).toFixed(4)}°E{' '}
                <span className="font-sans">(click map to change)</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={subVillage}
                  onChange={(e) => setSubVillage(e.target.value)}
                  placeholder="Village"
                  aria-label="Village name"
                  className="px-2 py-1 rounded bg-app border border-stroke text-xs text-primary"
                />
                <input
                  type="text"
                  value={subContact}
                  onChange={(e) => setSubContact(e.target.value)}
                  placeholder="Phone / ID"
                  aria-label="Phone or Telegram contact"
                  className="px-2 py-1 rounded bg-app border border-stroke text-xs text-primary"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1 rounded border border-stroke bg-app text-[11px] text-primary hover:bg-elevated"
              >
                {t.subscribe}
              </button>
            </form>
          )}

          {policy.canDispatchAlerts && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] text-secondary flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-tier-high" /> {t.autoDispatch}
              </div>
              <p className="text-[10px] text-muted leading-snug">
                Automatically checks every subscribed citizen&apos;s location against current rainfall risk
                (dynamic score ≥ 0.50) and notifies only affected areas.
              </p>
              <input
                type="text"
                value={alertMsg}
                onChange={(e) => setAlertMsg(e.target.value)}
                placeholder="Alert message"
                aria-label="Alert message"
                className="w-full px-2 py-1 rounded bg-app border border-stroke text-xs text-primary"
              />
              <button
                type="button"
                onClick={handleDispatchAlert}
                disabled={busy}
                className="w-full py-1.5 rounded bg-tier-veryHigh/20 border border-tier-veryHigh/50 text-[11px] font-semibold text-primary hover:bg-tier-veryHigh/30"
              >
                {t.sendAlertsAffected} ({rainfallMm} mm / {durationH}h)
              </button>
              {lastAffected.length > 0 && (
                <div className="space-y-1 pt-1">
                  {lastAffected.map((loc) => (
                    <div
                      key={loc.village}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-app border border-stroke text-[10px] font-mono"
                    >
                      <span className="text-primary truncate">{loc.village}</span>
                      <span className="text-tier-veryHigh">
                        {loc.risk_level} {loc.dynamic_score.toFixed(2)} ({loc.recipients_count})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab: Roads & Evacuation (officer & admin only) */}
      {tab === 'roads' && (policy.canViewRoadRisk || policy.canPlanEvacuation) && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleLoadRoads}
              disabled={busy}
              className="py-1.5 rounded border border-stroke bg-app text-[11px] font-medium text-primary hover:bg-elevated flex items-center justify-center gap-1"
            >
              <Route className="w-3.5 h-3.5" /> {t.roadRisk}
            </button>
            <button
              type="button"
              onClick={handlePlanEvac}
              disabled={busy}
              className="py-1.5 rounded border border-sky-focus/60 bg-sky-focus/20 text-[11px] font-medium text-primary hover:bg-sky-focus/30 flex items-center justify-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" /> {t.evacRoute}
            </button>
          </div>

          {evacPlan && (
            <div className="p-2 rounded border border-tier-low/40 bg-tier-low/10 text-[11px] space-y-0.5">
              <div className="font-semibold text-primary">{evacPlan.shelter.name}</div>
              <div className="text-secondary font-mono text-[10px]">
                {evacPlan.route.strategy} · {evacPlan.route.distance_km} km · max risk{' '}
                {evacPlan.route.max_risk.toFixed(2)}
              </div>
            </div>
          )}

          {roads.length > 0 && (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {roads.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-app border border-stroke text-[10.5px]"
                >
                  <span className="text-secondary truncate">{r.name}</span>
                  <span
                    className={`font-mono font-semibold flex-shrink-0 ${
                      r.status === 'CLOSE'
                        ? 'text-tier-veryHigh'
                        : r.status === 'CAUTION'
                          ? 'text-tier-moderate'
                          : 'text-tier-low'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Field Incident with Photo */}
      {tab === 'incident' && policy.canReportIncident && (
        <form onSubmit={handleIncidentSubmit} className="space-y-1.5">
          <div className="text-[10.5px] text-secondary flex items-center gap-1">
            <FileWarning className="w-3 h-3" /> {t.reportIncident}
          </div>
          <input
            type="text"
            value={incTitle}
            onChange={(e) => setIncTitle(e.target.value)}
            placeholder="Title (e.g. Boulder fall near Helang)"
            aria-label="Incident title"
            className="w-full px-2 py-1 rounded bg-app border border-stroke text-xs text-primary"
          />
          <textarea
            value={incDesc}
            onChange={(e) => setIncDesc(e.target.value)}
            placeholder="Details"
            aria-label="Incident details"
            rows={2}
            className="w-full px-2 py-1 rounded bg-app border border-stroke text-xs text-primary"
          />
          <input
            type="file"
            accept="image/*"
            aria-label="Upload incident photo"
            onChange={handlePhotoChange}
            className="w-full text-[10.5px] text-secondary"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-1.5 rounded bg-sky-focus/20 border border-sky-focus/60 text-[11px] font-medium text-primary hover:bg-sky-focus/30"
          >
            {t.submitReport}
          </button>
        </form>
      )}

      {/* Tab: Admin Audit Log & DB Users */}
      {tab === 'admin' && policy.canViewAuditLogs && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleLoadAudit}
            disabled={busy}
            className="w-full py-1.5 rounded border border-stroke bg-app text-[11px] font-medium text-primary hover:bg-elevated"
          >
            {t.loadAuditUsers}
          </button>
          {dbUsers.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                SQLite Accounts ({dbUsers.length})
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {dbUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-app border border-stroke text-[10px] font-mono"
                  >
                    <span className="text-primary truncate">{u.username}</span>
                    <span className="text-sky-focus uppercase">{u.role}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1 max-h-44 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-2 py-1 rounded bg-app border border-stroke text-[10px] font-mono"
              >
                <div className="flex justify-between">
                  <span className="text-primary">
                    {log.username} ({log.role})
                  </span>
                  <span
                    className={
                      log.status === 'OK' ? 'text-tier-low' : 'text-tier-veryHigh'
                    }
                  >
                    {log.status}
                  </span>
                </div>
                <div className="text-muted truncate">
                  {log.action} · {log.target}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
