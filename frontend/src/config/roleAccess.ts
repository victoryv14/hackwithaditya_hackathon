export type UserRole = 'admin' | 'officer' | 'citizen';
export type AppRole = UserRole | 'guest';
export type Mc3TabKey = 'alerts' | 'roads' | 'incident' | 'admin';

export interface RolePolicy {
  role: AppRole;
  label: string;
  description: string;

  // Header & sidebar panel visibility
  showTechnicalTelemetry: boolean;
  showAreaBreakdown: boolean;
  showGsiSearch: boolean;
  showFeatureImportance: boolean;
  showTechnicalIdNote: boolean;

  // Location inspector drawer visibility
  showModelDetails: boolean;

  // Alerts, Routes & Security panel capabilities
  visibleTabs: Mc3TabKey[];
  canSubscribeAlerts: boolean;
  canDispatchAlerts: boolean;
  canViewRoadRisk: boolean;
  canPlanEvacuation: boolean;
  canReportIncident: boolean;
  canViewAuditLogs: boolean;
}

const ROLE_POLICIES: Record<AppRole, RolePolicy> = {
  guest: {
    role: 'guest',
    label: 'Guest',
    description: 'Public risk map and rainfall simulator. Sign in for role tools.',
    showTechnicalTelemetry: false,
    showAreaBreakdown: false,
    showGsiSearch: false,
    showFeatureImportance: false,
    showTechnicalIdNote: false,
    showModelDetails: false,
    visibleTabs: [],
    canSubscribeAlerts: false,
    canDispatchAlerts: false,
    canViewRoadRisk: false,
    canPlanEvacuation: false,
    canReportIncident: false,
    canViewAuditLogs: false,
  },
  citizen: {
    role: 'citizen',
    label: 'Citizen',
    description: 'Village alert notification subscription only.',
    showTechnicalTelemetry: false,
    showAreaBreakdown: false,
    showGsiSearch: false,
    showFeatureImportance: false,
    showTechnicalIdNote: false,
    showModelDetails: false,
    visibleTabs: ['alerts'],
    canSubscribeAlerts: true,
    canDispatchAlerts: false,
    canViewRoadRisk: false,
    canPlanEvacuation: false,
    canReportIncident: false,
    canViewAuditLogs: false,
  },
  officer: {
    role: 'officer',
    label: 'Disaster Officer',
    description: 'Full operational view with live alert dispatch and model diagnostics.',
    showTechnicalTelemetry: true,
    showAreaBreakdown: true,
    showGsiSearch: true,
    showFeatureImportance: true,
    showTechnicalIdNote: true,
    showModelDetails: true,
    visibleTabs: ['alerts', 'roads', 'incident'],
    canSubscribeAlerts: false,
    canDispatchAlerts: true,
    canViewRoadRisk: true,
    canPlanEvacuation: true,
    canReportIncident: true,
    canViewAuditLogs: false,
  },
  admin: {
    role: 'admin',
    label: 'Administrator',
    description: 'Full system access including security audit logs.',
    showTechnicalTelemetry: true,
    showAreaBreakdown: true,
    showGsiSearch: true,
    showFeatureImportance: true,
    showTechnicalIdNote: true,
    showModelDetails: true,
    visibleTabs: ['alerts', 'roads', 'incident', 'admin'],
    canSubscribeAlerts: false,
    canDispatchAlerts: true,
    canViewRoadRisk: true,
    canPlanEvacuation: true,
    canReportIncident: true,
    canViewAuditLogs: true,
  },
};

export function getRolePolicy(role?: UserRole | null): RolePolicy {
  return ROLE_POLICIES[role ?? 'guest'];
}
