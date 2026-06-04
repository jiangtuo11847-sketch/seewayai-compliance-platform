import { axiosForBackend } from '@/lib/api-client';
import type {
  HardwareAssetListResponse,
  CloudAssetListResponse,
  AssetInsightResponse,
  AssetTrendResponse,
  CostConfigRuleListResponse,
  CmdbConnectionTestResult,
  CmdbSyncResult,
} from '@shared/api.interface';

export async function getHardwareAssets(params?: {
  page?: number;
  pageSize?: number;
  type?: string;
  status?: string;
  projectId?: string;
}): Promise<HardwareAssetListResponse> {
  const res = await axiosForBackend({
    url: '/api/assets/hardware',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function createHardwareAsset(data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: '/api/assets/hardware',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateHardwareAsset(id: string, data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: `/api/assets/hardware/${id}`,
    method: 'PATCH',
    data,
  });
  return res.data;
}

export async function getCloudAssets(params?: {
  page?: number;
  pageSize?: number;
  type?: string;
  vendor?: string;
  status?: string;
  projectId?: string;
}): Promise<CloudAssetListResponse> {
  const res = await axiosForBackend({
    url: '/api/assets/cloud',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function createCloudAsset(data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: '/api/assets/cloud',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateCloudAsset(id: string, data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: `/api/assets/cloud/${id}`,
    method: 'PATCH',
    data,
  });
  return res.data;
}

export async function getAssetTrend(params?: { projectId?: string; monthsBack?: number }): Promise<AssetTrendResponse> {
  const res = await axiosForBackend({
    url: '/api/assets/trend',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getAssetInsights(params?: { projectId?: string }): Promise<AssetInsightResponse> {
  const res = await axiosForBackend({
    url: '/api/assets/insights',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getCmdbConfig(params?: {
  ruleType?: string;
  projectId?: string;
}): Promise<CostConfigRuleListResponse> {
  const res = await axiosForBackend({
    url: '/api/assets/cmdb/config',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function createCmdbConfig(data: {
  ruleType: string;
  dimension: string;
  sourceKey: string;
  targetValue: string;
  description?: string;
}) {
  const res = await axiosForBackend({
    url: '/api/assets/cmdb/config',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateCmdbConfig(id: string, data: Partial<{
  ruleType: string;
  dimension: string;
  sourceKey: string;
  targetValue: string;
  description: string;
}>) {
  const res = await axiosForBackend({
    url: `/api/assets/cmdb/config/${id}`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function deleteCmdbConfig(id: string) {
  const res = await axiosForBackend({
    url: `/api/assets/cmdb/config/${id}`,
    method: 'DELETE',
  });
  return res.data;
}

export async function testCmdbConnection(ruleId: string): Promise<CmdbConnectionTestResult> {
  const res = await axiosForBackend({
    url: '/api/assets/cmdb/test-connection',
    method: 'POST',
    data: { ruleId },
  });
  return res.data;
}

export async function syncCmdbAssets(ruleId: string): Promise<CmdbSyncResult> {
  const res = await axiosForBackend({
    url: '/api/assets/cmdb/sync',
    method: 'POST',
    data: { ruleId },
  });
  return res.data;
}
