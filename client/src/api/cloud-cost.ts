import { axiosForBackend } from '@/lib/api-client';
import type {
  CostSummaryResponse,
  CostOptimizationListResponse,
  AttributionItem,
  BatchAttributionUpdate,
  CostBillListResponse,
  CostConfigRuleListResponse,
  StorageSyncConfig,
  OptimizationCloudApiConfig,
  CloudApiTestResult,
  OptimizationSyncResult,
} from '@shared/api.interface';

export async function getCostSummary(params?: {
  timeDimension?: string;
  startDate?: string;
  endDate?: string;
  projectId?: string;
}): Promise<CostSummaryResponse> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/summary',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getCostOptimizations(params?: {
  page?: number;
  pageSize?: number;
  status?: string;
  category?: string;
  productCode?: string;
  projectId?: string;
  startDate?: string;
  endDate?: string;
}): Promise<CostOptimizationListResponse> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimizations',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function updateOptimizationStatus(id: string, status: string) {
  const res = await axiosForBackend({
    url: `/api/cloud-cost/optimizations/${id}/status`,
    method: 'PUT',
    data: { status },
  });
  return res.data;
}

export async function redetectOptimization(id: string) {
  const res = await axiosForBackend({
    url: `/api/cloud-cost/optimizations/${id}/redetect`,
    method: 'POST',
  });
  return res.data;
}

export async function detectOptimizations(projectId?: string) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimizations/detect',
    method: 'POST',
    data: { projectId },
  });
  return res.data as { success: boolean; created: number };
}

export async function getAttribution(params?: {
  dimension?: string;
  startDate?: string;
  endDate?: string;
  projectId?: string;
}): Promise<AttributionItem[]> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/attribution',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function batchUpdateAttribution(data: BatchAttributionUpdate) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/attribution/batch',
    method: 'PUT',
    data,
  });
  return res.data as { success: boolean };
}

export async function updateBillAttribution(id: string, data: { belongCompany?: string; costCenter?: string; owner?: string }) {
  const res = await axiosForBackend({
    url: `/api/cloud-cost/bills/${id}/attribution`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function importBills(items: Array<{
  accountId: string;
  resourceType: string;
  costDate: string;
  amount: number;
  belongCompany?: string;
  costCenter?: string;
  owner?: string;
  invoiceId?: string;
  payerAccountId?: string;
  linkedAccountId?: string;
  linkedAccountName?: string;
  recordType?: string;
  productCode?: string;
  productName?: string;
  usageType?: string;
  itemDescription?: string;
  usageQuantity?: number;
  costBeforeTax?: number;
  credits?: number;
  taxAmount?: number;
  taxType?: string;
  totalCost?: number;
  currencyCode?: string;
}>) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/bills/import',
    method: 'POST',
    data: { items },
  });
  return res.data as { success: boolean; count: number };
}

export async function getBillList(params?: {
  page?: number;
  pageSize?: number;
  accountId?: string;
  resourceType?: string;
  startDate?: string;
  endDate?: string;
  projectId?: string;
  belongCompany?: string;
  costCenter?: string;
  owner?: string;
  productCode?: string;
  linkedAccountId?: string;
}): Promise<CostBillListResponse> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/bills',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function downloadBillConfirmation(params: {
  projectId?: string;
  month: string;
}) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/bills/export-confirmation',
    method: 'GET',
    params,
    responseType: 'blob',
  });
  const disposition = String(res.headers?.['content-disposition'] ?? '');
  const fileNameMatch = disposition.match(/filename\*=UTF-8''([^;]+)/) || disposition.match(/filename="?([^";]+)"?/);
  const fileName = fileNameMatch?.[1] ? decodeURIComponent(fileNameMatch[1]) : `Bill-Confirmation-${params.month}.xlsx`;
  return { blob: res.data as Blob, fileName };
}

export async function getConfigRules(params?: {
  ruleType?: string;
  projectId?: string;
}): Promise<CostConfigRuleListResponse> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/config/rules',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function syncBillsFromStorage(projectId?: string): Promise<{
  synced: number;
  reason?: string;
  details?: Array<{ name: string; bucket: string; provider: string; synced: number; error?: string }>;
}> {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/config/s3-sync',
    method: 'POST',
    data: { projectId },
  });
  return res.data;
}

export async function createConfigRule(data: {
  ruleType: string;
  dimension: string;
  sourceKey: string;
  targetValue: string;
  description?: string;
}) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/config/rules',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateConfigRule(id: string, data: Partial<{
  ruleType: string;
  dimension: string;
  sourceKey: string;
  targetValue: string;
  description: string;
}>) {
  const res = await axiosForBackend({
    url: `/api/cloud-cost/config/rules/${id}`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function deleteConfigRule(id: string) {
  const res = await axiosForBackend({
    url: `/api/cloud-cost/config/rules/${id}`,
    method: 'DELETE',
  });
  return res.data;
}

export async function testStorageConnection(config: StorageSyncConfig, configRuleId?: string) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/config/storage-test',
    method: 'POST',
    data: { ...config, ...(configRuleId ? { configRuleId } : {}) },
  });
  return res.data as { success: boolean; message?: string; suggestedRegion?: string };
}

export async function testCloudApiConnection(config: OptimizationCloudApiConfig) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimization/cloud-api/test',
    method: 'POST',
    data: config,
  });
  return res.data as CloudApiTestResult;
}

export async function syncCloudApiInventory(config: OptimizationCloudApiConfig, projectId?: string) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimization/cloud-api/sync-inventory',
    method: 'POST',
    data: { ...config, projectId },
  });
  return res.data as OptimizationSyncResult;
}

export async function syncCloudApiMetrics(config: OptimizationCloudApiConfig, projectId?: string) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimization/cloud-api/sync-metrics',
    method: 'POST',
    data: { ...config, projectId },
  });
  return res.data as OptimizationSyncResult;
}

export async function syncCmdbForOptimization(projectId?: string) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimization/cmdb/sync',
    method: 'POST',
    data: { projectId },
  });
  return res.data as OptimizationSyncResult;
}

export async function getResourceUtilization(params?: { projectId?: string; resourceType?: string }) {
  const res = await axiosForBackend({
    url: '/api/cloud-cost/optimization/utilization',
    method: 'GET',
    params,
  });
  return res.data;
}
