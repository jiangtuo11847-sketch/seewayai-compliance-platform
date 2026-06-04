import { axiosForBackend } from '@/lib/api-client';
import type {
  PlatformHealthResponse,
  ContractCertificateListResponse,
  ResourceAlertResponse,
  CostConfigRuleListResponse,
  DataSourceTestResult,
  DataSourceSyncResult,
  SlaTrendResponse,
} from '@shared/api.interface';

export async function getPlatformHealth(params?: {
  startDate?: string;
  endDate?: string;
  projectId?: string;
}): Promise<PlatformHealthResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/health',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getContractCertificates(params?: {
  page?: number;
  pageSize?: number;
  type?: string;
  status?: string;
  projectId?: string;
}): Promise<ContractCertificateListResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/contract-certificates',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function createContractCertificate(data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: '/api/platform/contract-certificates',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateReminderConfig(id: string, data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: `/api/platform/reminder-config/${id}`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function sendTestReminder(id: string) {
  const res = await axiosForBackend({
    url: `/api/platform/reminder-config/${id}/test-notify`,
    method: 'POST',
  });
  return res.data;
}

export async function updateContractCertificateStatus(id: string, data: { status?: string; remark?: string }) {
  const res = await axiosForBackend({
    url: `/api/platform/contract-certificates/${id}/status`,
    method: 'PATCH',
    data,
  });
  return res.data;
}

export async function getResourceAlerts(params?: {
  projectId?: string;
}): Promise<ResourceAlertResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/resource-alerts',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getDataSourceConfig(params?: {
  module?: 'health' | 'compliance' | 'alert';
  ruleType?: string;
  projectId?: string;
}): Promise<CostConfigRuleListResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/datasource/config',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function createDataSourceConfig(data: {
  ruleType: string; dimension: string; sourceKey: string; targetValue: string; description?: string;
}) {
  const res = await axiosForBackend({
    url: '/api/platform/datasource/config',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateDataSourceConfig(id: string, data: Partial<{
  ruleType: string; dimension: string; sourceKey: string; targetValue: string; description: string;
}>) {
  const res = await axiosForBackend({
    url: `/api/platform/datasource/config/${id}`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function deleteDataSourceConfig(id: string) {
  const res = await axiosForBackend({
    url: `/api/platform/datasource/config/${id}`,
    method: 'DELETE',
  });
  return res.data;
}

export async function getSlaTrend(params?: {
  granularity?: 'week' | 'month' | 'year';
  startDate?: string;
  endDate?: string;
  projectId?: string;
}): Promise<SlaTrendResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/health/sla-trend',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function testDataSourceConnection(ruleId: string): Promise<DataSourceTestResult> {
  const res = await axiosForBackend({
    url: '/api/platform/datasource/test-connection',
    method: 'POST',
    data: { ruleId },
  });
  return res.data;
}

export async function syncDataSource(ruleId: string, module: 'health' | 'compliance' | 'alert'): Promise<DataSourceSyncResult> {
  const res = await axiosForBackend({
    url: '/api/platform/datasource/sync',
    method: 'POST',
    data: { ruleId, module },
  });
  return res.data;
}

export interface MailGatewayConfig {
  id?: string;
  name: string;
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  fromName: string;
  fromEmail: string;
}

export interface NotificationRuleConfig {
  id?: string;
  name: string;
  enabled: boolean;
  projectId: string;
  module: 'assets' | 'cloudCost' | 'operation' | 'projects' | 'dashboard';
  functionKey: string;
  eventTypes: string[];
  roles: Array<'admin' | 'maintainer' | 'viewer'>;
  receiverUsers: string[];
  receiverEmails: string[];
  remindDays: number[];
  gatewayName: string;
}

export interface NotificationConfigResponse {
  gateways: MailGatewayConfig[];
  rules: NotificationRuleConfig[];
}

export async function getNotificationConfig(): Promise<NotificationConfigResponse> {
  const res = await axiosForBackend({
    url: '/api/platform/notification/config',
    method: 'GET',
  });
  return res.data;
}

export async function saveNotificationConfig(data: NotificationConfigResponse): Promise<{ success: boolean }> {
  const res = await axiosForBackend({
    url: '/api/platform/notification/config',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function testNotificationConfig(data: {
  gatewayName: string;
  gatewayConfig?: MailGatewayConfig;
  ruleName?: string;
  receiverEmails?: string[];
}): Promise<{ success: boolean; message: string }> {
  const res = await axiosForBackend({
    url: '/api/platform/notification/test',
    method: 'POST',
    data,
  });
  return res.data;
}
