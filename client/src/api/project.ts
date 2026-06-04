import { axiosForBackend } from '@/lib/api-client';
import type {
  ProjectListResponse,
  ReceiptProgressResponse,
  PaymentProgressResponse,
  ManhourBurnupResponse,
  UserProjectPermission,
  ProjectMember,
  FinanceAlertSummary,
  FinanceOverviewResponse,
  CreateFinanceNodeRequest,
  UpdateFinanceNodeRequest,
} from '@shared/api.interface';

export async function getProjects(params?: {
  page?: number;
  pageSize?: number;
  status?: string;
  projectId?: string;
}): Promise<ProjectListResponse> {
  const res = await axiosForBackend({
    url: '/api/projects',
    method: 'GET',
    params,
  });
  return res.data;
}

export async function getProjectsForSettings(params?: {
  page?: number;
  pageSize?: number;
  status?: string;
}): Promise<ProjectListResponse> {
  try {
    const res = await axiosForBackend({
      url: '/api/projects/settings/list',
      method: 'GET',
      params,
    });
    return res.data;
  } catch {
    return getProjects(params);
  }
}

export async function createProject(data: Record<string, unknown>) {
  const res = await axiosForBackend({
    url: '/api/projects',
    method: 'POST',
    data,
  });
  return res.data;
}

export async function getReceiptProgress(projectId: string): Promise<ReceiptProgressResponse> {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/receipt-progress`,
    method: 'GET',
  });
  return res.data;
}

export async function getPaymentProgress(projectId: string): Promise<PaymentProgressResponse> {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/payment-progress`,
    method: 'GET',
  });
  return res.data;
}

export async function getManhourBurnup(projectId: string): Promise<ManhourBurnupResponse> {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/manhour-burnup`,
    method: 'GET',
  });
  return res.data;
}

export async function getFinanceAlerts(projectId: string): Promise<FinanceAlertSummary> {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/finance-alerts`,
    method: 'GET',
  });
  return res.data;
}

export async function getFinanceRecords(projectId: string) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/finance-records`,
    method: 'GET',
  });
  return res.data;
}

export async function createFinanceNode(
  projectId: string,
  data: CreateFinanceNodeRequest,
) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/finance-nodes`,
    method: 'POST',
    data,
  });
  return res.data;
}

export async function updateFinanceNode(
  projectId: string,
  financeId: string,
  data: UpdateFinanceNodeRequest,
) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/finance-nodes/${financeId}`,
    method: 'PUT',
    data,
  });
  return res.data;
}

export async function getFinanceOverview(projectId?: string): Promise<FinanceOverviewResponse> {
  const res = await axiosForBackend({
    url: '/api/projects/finance-overview',
    method: 'GET',
    params: projectId ? { projectId } : undefined,
  });
  return res.data;
}

export async function getUserProjects(): Promise<UserProjectPermission[]> {
  const res = await axiosForBackend({
    url: '/api/projects/user-projects/mine',
    method: 'GET',
  });
  return res.data ?? [];
}

export async function updateProjectMembers(
  projectId: string,
  members: ProjectMember[],
) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}/members`,
    method: 'PUT',
    data: { members },
  });
  return res.data;
}

export async function updateProject(
  projectId: string,
  data: {
    projectCode?: string;
    projectName?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    remark?: string;
    owner?: string;
  },
) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}`,
    method: 'PATCH',
    data,
  });
  return res.data;
}

export async function deleteProject(projectId: string) {
  const res = await axiosForBackend({
    url: `/api/projects/${projectId}`,
    method: 'DELETE',
  });
  return res.data;
}
