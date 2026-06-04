import { axiosForBackend } from '@/lib/api-client';
import type { CurrentUser } from '@/lib/auth';
import type { AppModuleKey } from '@/lib/modules';

type RoleAssignmentInput = {
  roleKey: string;
  scopeType?: 'global' | 'project';
  scopeId?: string | null;
};

export async function getUsers() {
  const response = await axiosForBackend<CurrentUser[]>({ url: '/api/auth/users', method: 'GET' });
  return response.data;
}

export async function createUser(data: {
  username: string;
  displayName: string;
  email?: string;
  password?: string;
  roles?: string[];
  modulePermissions?: AppModuleKey[];
}) {
  const response = await axiosForBackend<CurrentUser>({ url: '/api/auth/users', method: 'POST', data });
  return response.data;
}

export async function updateUserRoles(userId: string, roles: string[], modulePermissions?: AppModuleKey[]) {
  const response = await axiosForBackend<CurrentUser>({
    url: `/api/auth/users/${userId}/roles`,
    method: 'PUT',
    data: {
      roles: roles.map((roleKey) => ({ roleKey, scopeType: 'global' })),
      modulePermissions,
    },
  });
  return response.data;
}

export async function updateUserPermissions(
  userId: string,
  roles: RoleAssignmentInput[],
  modulePermissions?: AppModuleKey[],
) {
  const response = await axiosForBackend<CurrentUser>({
    url: `/api/auth/users/${userId}/roles`,
    method: 'PUT',
    data: { roles, modulePermissions },
  });
  return response.data;
}

export async function updateUserStatus(userId: string, status: 'active' | 'disabled') {
  const response = await axiosForBackend<CurrentUser>({
    url: `/api/auth/users/${userId}`,
    method: 'PATCH',
    data: { status },
  });
  return response.data;
}

export async function deleteUser(userId: string) {
  const response = await axiosForBackend<{ ok: boolean }>({
    url: `/api/auth/users/${userId}`,
    method: 'DELETE',
  });
  return response.data;
}
