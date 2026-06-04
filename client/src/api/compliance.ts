import { axiosForBackend } from '@/lib/api-client';
import type { AlertTrendResponse } from '@shared/api.interface';

export async function getAlertTrend(params?: {
  timeDimension?: string;
  startDate?: string;
  endDate?: string;
  projectId?: string;
}): Promise<AlertTrendResponse> {
  const res = await axiosForBackend({
    url: '/api/compliance/alert-trend',
    method: 'GET',
    params,
  });
  return res.data;
}
