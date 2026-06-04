import { axiosForBackend } from '@/lib/api-client';
import type {
  HealthScore,
  CoreMetrics,
  DashboardOverviewResponse,
  RegulationUpdateListResponse,
  RegulationLibraryListResponse,
  RegulationLibraryItem,
  IndustryDynamicListResponse,
} from '@shared/api.interface';

export async function getOverview(projectId?: string): Promise<DashboardOverviewResponse> {
  const res = await axiosForBackend({
    url: '/api/dashboard/overview',
    method: 'GET',
    params: projectId ? { projectId } : undefined,
  });
  return res.data;
}

export async function getHealthScore(projectId?: string): Promise<HealthScore> {
  const res = await axiosForBackend({
    url: '/api/dashboard/health-score',
    method: 'GET',
    params: projectId ? { projectId } : undefined,
  });
  return res.data;
}

export async function getCoreMetrics(projectId?: string): Promise<CoreMetrics> {
  const res = await axiosForBackend({
    url: '/api/dashboard/core-metrics',
    method: 'GET',
    params: projectId ? { projectId } : undefined,
  });
  return res.data;
}

export async function getRegulationUpdates(category?: string, page?: number, pageSize?: number): Promise<RegulationUpdateListResponse> {
  const res = await axiosForBackend({
    url: '/api/regulation/updates',
    method: 'GET',
    params: { ...(category ? { category } : {}), ...(page ? { page } : {}), ...(pageSize ? { pageSize } : {}) },
  });
  return res.data;
}

export async function getRegulationLibrary(params?: {
  category?: string;
  keyword?: string;
  level?: string;
  page?: number;
  pageSize?: number;
}): Promise<RegulationLibraryListResponse> {
  const res = await axiosForBackend({
    url: '/api/regulation/library',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getRegulationLibraryDetail(id: string): Promise<RegulationLibraryItem | null> {
  const res = await axiosForBackend({
    url: `/api/regulation/library/${id}`,
    method: 'GET',
  });
  return res.data;
}

export async function refreshRegulationUpdates(): Promise<{ saved: number }> {
  const res = await axiosForBackend({
    url: '/api/regulation/search-and-save',
    method: 'POST',
  });
  return res.data;
}

export async function getIndustryDynamics(category?: string, page?: number, pageSize?: number): Promise<IndustryDynamicListResponse> {
  const res = await axiosForBackend({
    url: '/api/industry-dynamic/updates',
    method: 'GET',
    params: { ...(category ? { category } : {}), ...(page ? { page } : {}), ...(pageSize ? { pageSize } : {}) },
  });
  return res.data;
}

export async function refreshIndustryDynamics(): Promise<{ saved: number }> {
  const res = await axiosForBackend({
    url: '/api/industry-dynamic/refresh',
    method: 'POST',
  });
  return res.data;
}

export async function askComplianceQuestion(question: string): Promise<{ content: string; source: 'doubao' | 'plugin' | 'local_rules'; diagnostic?: string }> {
  const res = await axiosForBackend({
    url: '/api/regulation/qa',
    method: 'POST',
    data: { question },
  });
  return res.data;
}
