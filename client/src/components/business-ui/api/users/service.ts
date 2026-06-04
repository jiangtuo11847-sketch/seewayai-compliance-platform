import { axiosForBackend } from '@/lib/api-client';

export type AccountType = 'apaas' | 'lark';

export interface LocalUserInfo {
  userID: string;
  larkUserID?: string;
  name: { zh_cn: string; en_us?: string };
  avatar?: string;
  userType?: '_employee';
  department?: unknown;
  email?: string | null;
}

export interface SearchUsersParams {
  query?: string;
  pageSize?: number;
}

export interface SearchUsersResponse {
  data: {
    userList: LocalUserInfo[];
  };
}

export interface BatchGetUsersResponse {
  data: {
    userInfoMap: Record<string, LocalUserInfo>;
  };
}

export interface ConvertExternalContactResponse {
  data: LocalUserInfo;
}

function toLocalUserInfo(user: {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
}): LocalUserInfo {
  return {
    userID: user.username,
    larkUserID: user.username,
    name: { zh_cn: user.displayName, en_us: user.displayName },
    avatar: undefined,
    userType: '_employee',
    email: user.email,
  };
}

export async function searchUsers(
  params: SearchUsersParams,
): Promise<SearchUsersResponse> {
  const response = await axiosForBackend<Array<{
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
  }>>({
    url: '/api/auth/users/search',
    method: 'GET',
  });
  const query = params.query?.trim().toLowerCase();
  const users = response.data.map(toLocalUserInfo).filter((user) => {
    if (!query) return true;
    return user.userID.toLowerCase().includes(query) ||
      user.name.zh_cn.toLowerCase().includes(query) ||
      (user.email ?? '').toLowerCase().includes(query);
  });
  return { data: { userList: users.slice(0, params.pageSize ?? 100) } };
}

export async function listUsersByIds(
  userIds: string[],
): Promise<BatchGetUsersResponse> {
  if (userIds.length === 0) return { data: { userInfoMap: {} } };
  const response = await searchUsers({ pageSize: 500 });
  const requested = new Set(userIds);
  const userInfoMap = Object.fromEntries(
    response.data.userList
      .filter((user) => requested.has(user.userID))
      .map((user) => [user.userID, user]),
  );
  return { data: { userInfoMap } };
}

export async function convertExternalContact(
  larkUserID: string,
): Promise<ConvertExternalContactResponse> {
  const response = await listUsersByIds([larkUserID]);
  const user = response.data.userInfoMap[larkUserID];
  return { data: user };
}

