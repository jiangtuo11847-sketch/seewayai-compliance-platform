import { SetMetadata } from '@nestjs/common';

export const NEED_LOGIN_KEY = 'local-rbac:needLogin';
export const ROLES_KEY = 'local-rbac:roles';
export const MODULE_KEY = 'local-rbac:module';

export const NeedLogin = () => SetMetadata(NEED_LOGIN_KEY, true);

export const CanRole = (roles: string | string[]) => SetMetadata(
  ROLES_KEY,
  Array.isArray(roles) ? roles : [roles],
);

export const CanModule = (moduleKey: string) => SetMetadata(MODULE_KEY, moduleKey);
