import { normalizeUser, isValidUserId } from '@client/src/components/business-ui/utils/user';
import type { User } from '@client/src/components/business-ui/types/user';
import type { AccountType, LocalUserInfo } from '@client/src/components/business-ui/api/users/service';

// 直接导出统一的函数
export { normalizeUser, isValidUserId };

// user-display 专用的转换函数
export function userInfoToUser(
  userInfo: LocalUserInfo,
  accountType: AccountType,
): User {
  return {
    user_id: accountType === 'lark' ? userInfo.larkUserID : userInfo.userID,
    larkUserId: userInfo.larkUserID,
    name: userInfo.name,
    avatar: userInfo.avatar,
    user_type: userInfo.userType,
    department: userInfo.department as any,
  };
}

export function createUnknownUser(user_id: string): User {
  return {
    user_id,
    name: '未知用户',
  };
}
