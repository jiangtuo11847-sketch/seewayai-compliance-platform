import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { MODULE_KEY, NEED_LOGIN_KEY, ROLES_KEY } from './rbac.decorators';
import { AuthService } from './auth.service';

type RequestWithAuth = Request & {
  userContext?: { userId: string };
  currentUser?: Awaited<ReturnType<AuthService['getCurrentUser']>>;
};

function readCookie(request: Request, name: string): string | null {
  const cookie = request.header('cookie');
  if (!cookie) return null;
  const item = cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const needsLogin = this.reflector.getAllAndOverride<boolean>(NEED_LOGIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? [];
    const moduleKey = this.reflector.getAllAndOverride<string>(MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!needsLogin && roles.length === 0 && !moduleKey) return true;

    const headerIdentity =
      request.header('x-user-id') ||
      request.header('x-local-user') ||
      String(request.query.userId ?? '');
    const sessionUserId = this.authService.verifySessionToken(
      readCookie(request, this.authService.sessionCookieName),
    );
    const identity = sessionUserId || headerIdentity;
    if (!identity) throw new UnauthorizedException('未登录');

    const user = await this.authService.getCurrentUser(identity);
    if (!user) throw new UnauthorizedException('未登录');

    request.userContext = { userId: user.username };
    request.currentUser = user;

    const projectId = String(request.query.projectId ?? request.params?.id ?? '');
    if (moduleKey && !this.authService.canAccessModule(user, moduleKey)) {
      throw new ForbiddenException('没有权限查看该模块');
    }

    if (roles.length > 0 && !this.authService.hasAnyRole(user, roles, projectId)) {
      throw new ForbiddenException('没有权限执行该操作');
    }

    return true;
  }
}
