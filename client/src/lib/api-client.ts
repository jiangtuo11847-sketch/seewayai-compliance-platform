import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';

export const apiClient = axios.create({
  withCredentials: true,
});

export function axiosForBackend<T = any>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
  return apiClient.request<T>(config);
}
