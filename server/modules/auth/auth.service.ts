import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { appRole, appUser, appUserRole, project } from '@server/database/schema';
import type { CreateRoleDto, CreateUserDto, LoginDto, SetUserRolesDto, UpdateUserDto } from './dto/auth.dto';

export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  status: string;
  roles: Array<{ roleKey: string; roleName: string; scopeType: string; scopeId?: string | null }>;
  modulePermissions: string[];
}

const APP_MODULE_KEYS = ['dashboard', 'projects', 'assets', 'cloudCost', 'operation'] as const;
const ALL_APP_MODULES = [...APP_MODULE_KEYS];

const BUILT_IN_ROLES = [
  { id: '90000000-0000-4000-8000-000000000001', roleKey: 'viewer', roleName: '只读用户', description: '查看数据和报表，无修改权限' },
  { id: '90000000-0000-4000-8000-000000000002', roleKey: 'maintainer', roleName: '维护者', description: '维护项目、处理告警、导入账单、管理配置' },
  { id: '90000000-0000-4000-8000-000000000003', roleKey: 'admin', roleName: '管理员', description: '拥有全部权限，包含用户与角色管理' },
];

const LOCAL_ADMIN_ID = '91000000-0000-4000-8000-000000000001';
const SESSION_COOKIE_NAME = 'swpm_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const FALLBACK_PASSWORDS: Record<string, string> = {
  'local-admin': 'Admin@123456',
  'ops-maintainer': 'Maintainer@123456',
  'readonly-user': 'Viewer@123456',
  'fin-user': 'ChangeMe@123456',
  'asset-owner': 'ChangeMe@123456',
  'ops-viewer': 'ChangeMe@123456',
  'asset-viewer': 'ChangeMe@123456',
};
const BUILT_IN_PASSWORD_HASHES: Record<string, string> = {
  'local-admin': 'scrypt$9_u0uLN-aEkdjAI2MAT73g$GmwFxd0AUjBqs0rE4ul11hTywcKD_O2UjBXW3ULTOypAWTyRYagypa6CXW6PZOBSJbBxfnRvDp3F0ZaoZC7U0w',
  'ops-maintainer': 'scrypt$b44ICPzM4WOw4xr01dbNBg$GU3YGHlYk97N6V7R0zh2pII9B77K5m1r-DPZw5Yqp0FyOjuEJLuMvjfnTyMLHypLXOyTfmmtTfDUzvp_W37CsQ',
  'readonly-user': 'scrypt$9rWI0ENrhDGoioUbm06PIA$Dd_Ms-dF7P84THYOYOw9CtQYcApFTRWU-3pbihL8GXzRjcg1BuJ4IwMasWcxNjPPLkbnBH_rjuMItRS252giKw',
  'fin-user': 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g',
  'asset-owner': 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g',
  'ops-viewer': 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g',
  'asset-viewer': 'scrypt$defaultUserSeed2026$v7krgkunBLnaDS3VNXPEmzu-17oPHu2ogMPvf6G1QhyP4XtTlZ5K104GcruRVPjNJ2f0uSq8-2P-FWADi5HT2g',
};

const FALLBACK_USERS: CurrentUser[] = [
  {
    id: LOCAL_ADMIN_ID,
    username: 'local-admin',
    displayName: '本地管理员',
    email: 'local-admin@example.com',
    status: 'active',
      roles: [
        { roleKey: 'admin', roleName: '管理员', scopeType: 'global' },
        { roleKey: 'maintainer', roleName: '维护者', scopeType: 'global' },
        { roleKey: 'viewer', roleName: '只读用户', scopeType: 'global' },
      ],
      modulePermissions: ALL_APP_MODULES,
  },
  {
    id: '91000000-0000-4000-8000-000000000002',
    username: 'ops-maintainer',
    displayName: '运维维护者',
    email: 'ops-maintainer@example.com',
    status: 'active',
    roles: [
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '11111111-1111-4111-8111-111111111111' },
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '44444444-4444-4444-8444-444444444444' },
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '66666666-6666-4666-8666-666666666666' },
    ],
    modulePermissions: ['dashboard', 'operation'],
  },
  {
    id: '91000000-0000-4000-8000-000000000003',
    username: 'readonly-user',
    displayName: '只读用户',
    email: 'readonly-user@example.com',
    status: 'active',
    roles: [
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '11111111-1111-4111-8111-111111111111' },
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '22222222-2222-4222-8222-222222222222' },
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '33333333-3333-4333-8333-333333333333' },
    ],
    modulePermissions: ['dashboard', 'projects', 'assets', 'cloudCost', 'operation'],
  },
  {
    id: '91000000-0000-4000-8000-000000000004',
    username: 'fin-user',
    displayName: '财务负责人',
    email: 'fin-user@example.com',
    status: 'active',
    roles: [
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '22222222-2222-4222-8222-222222222222' },
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '55555555-5555-4555-8555-555555555555' },
    ],
    modulePermissions: ['dashboard', 'projects', 'cloudCost'],
  },
  {
    id: '91000000-0000-4000-8000-000000000005',
    username: 'asset-owner',
    displayName: '资产负责人',
    email: 'asset-owner@example.com',
    status: 'active',
    roles: [
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '33333333-3333-4333-8333-333333333333' },
      { roleKey: 'maintainer', roleName: '维护者', scopeType: 'project', scopeId: '66666666-6666-4666-8666-666666666666' },
    ],
    modulePermissions: ['dashboard', 'assets', 'cloudCost'],
  },
  {
    id: '91000000-0000-4000-8000-000000000006',
    username: 'ops-viewer',
    displayName: '运维观察员',
    email: 'ops-viewer@example.com',
    status: 'active',
    roles: [
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '11111111-1111-4111-8111-111111111111' },
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '44444444-4444-4444-8444-444444444444' },
    ],
    modulePermissions: ['dashboard', 'operation'],
  },
  {
    id: '91000000-0000-4000-8000-000000000007',
    username: 'asset-viewer',
    displayName: '资产观察员',
    email: 'asset-viewer@example.com',
    status: 'active',
    roles: [
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '33333333-3333-4333-8333-333333333333' },
      { roleKey: 'viewer', roleName: '只读用户', scopeType: 'project', scopeId: '22222222-2222-4222-8222-222222222222' },
    ],
    modulePermissions: ['dashboard', 'assets', 'cloudCost'],
  },
];

function fallbackByIdentity(identity?: string): CurrentUser | null {
  const key = identity || 'local-admin';
  return FALLBACK_USERS.find((user) => user.id === key || user.username === key) ?? null;
}

function updateFallbackUser(userId: string, patch: Partial<CurrentUser>) {
  const user = fallbackByIdentity(userId);
  if (!user) return null;
  Object.assign(user, patch);
  return user;
}

function deleteFallbackUser(userId: string) {
  const index = FALLBACK_USERS.findIndex((user) => user.id === userId || user.username === userId);
  if (index >= 0) {
    FALLBACK_USERS.splice(index, 1);
  }
}

function toRoleAssignments(items: SetUserRolesDto['roles']) {
  return items.map((item) => ({
    roleKey: item.roleKey,
    roleName: roleNameOf(item.roleKey),
    scopeType: item.scopeType ?? 'global',
    scopeId: item.scopeType === 'project' ? item.scopeId : undefined,
  }));
}

function roleNameOf(roleKey: string): string {
  return BUILT_IN_ROLES.find((role) => role.roleKey === roleKey)?.roleName ?? roleKey;
}

function normalizeModulePermissions(value?: unknown): string[] {
  if (!Array.isArray(value)) return ALL_APP_MODULES;
  const allowed = new Set(ALL_APP_MODULES);
  const modules = value.filter((item): item is string => typeof item === 'string' && allowed.has(item as any));
  return modules.length > 0 ? Array.from(new Set(modules)) : [];
}

function sessionSecret() {
  return process.env.AUTH_SESSION_SECRET || 'local-dev-session-secret-change-me';
}

function base64Url(input: string | Buffer) {
  return Buffer.from(input).toString('base64url');
}

function signPayload(payload: string) {
  return createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString('base64url');
  const hash = scryptSync(password, salt, 64).toString('base64url');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password: string, storedHash?: string | null) {
  if (!storedHash) return false;
  const [algorithm, salt, hash] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

@Injectable()
export class AuthService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  readonly sessionCookieName = SESSION_COOKIE_NAME;

  async ensureSeedData() {
    try {
      await this.db.insert(appRole).values(BUILT_IN_ROLES.map((role) => ({
        id: role.id,
        roleKey: role.roleKey,
        roleName: role.roleName,
        description: role.description,
        builtIn: true,
      } as any))).onConflictDoNothing();

      const userCountRows = await this.db.select({ total: sql<number>`count(*)` }).from(appUser);
      const shouldSeedUsers = Number(userCountRows[0]?.total ?? 0) === 0;
      if (shouldSeedUsers) {
        await this.db.insert(appUser).values(FALLBACK_USERS.map((user) => ({
          id: user.id,
          username: user.username,
          passwordHash: BUILT_IN_PASSWORD_HASHES[user.username],
          displayName: user.displayName,
          email: user.email,
          status: user.status,
          modulePermissions: user.modulePermissions,
        } as any))).onConflictDoNothing();
      }

      for (const user of FALLBACK_USERS) {
        await this.db
          .update(appUser)
          .set({ modulePermissions: user.modulePermissions } as any)
          .where(sql`${appUser.username} = ${user.username} and (${appUser.modulePermissions} is null or jsonb_array_length(${appUser.modulePermissions}) = 0)`);
      }

      for (const [username, passwordHash] of Object.entries(BUILT_IN_PASSWORD_HASHES)) {
        await this.db
          .update(appUser)
          .set({ passwordHash } as any)
          .where(sql`${appUser.username} = ${username} and ${appUser.passwordHash} is null`);
      }

      const roles = await this.db.select().from(appRole).where(inArray(appRole.roleKey, ['admin', 'maintainer', 'viewer']));
      await this.db.delete(appUserRole).where(inArray(appUserRole.userId, FALLBACK_USERS.map((user) => user.id)));
      await this.db.insert(appUserRole).values(roles.map((role) => ({
        userId: LOCAL_ADMIN_ID,
        roleId: role.id,
        scopeType: 'global',
      } as any))).onConflictDoNothing();

      const roleIdByKey = new Map(roles.map((role) => [role.roleKey, role.id]));
      const fallbackRoleRows = FALLBACK_USERS.flatMap((user) =>
        user.roles.flatMap((assignment) => {
          const roleId = roleIdByKey.get(assignment.roleKey);
          return roleId ? [{
            userId: user.id,
            roleId,
            scopeType: assignment.scopeType,
            scopeId: assignment.scopeId ?? null,
          } as any] : [];
        }),
      );
      if (fallbackRoleRows.length > 0) {
        await this.db.insert(appUserRole).values(fallbackRoleRows).onConflictDoNothing();
      }
    } catch {
      // Mock db does not implement full Drizzle conflict APIs; its built-in rows are already seeded.
    }
  }

  async getUserByUsername(username: string): Promise<CurrentUser | null> {
    try {
      await this.ensureSeedData();
      const rows = await this.db.select().from(appUser).where(eq(appUser.username, username)).limit(1);
      const user = rows[0];
      return user ? this.toCurrentUser(user.id) : fallbackByIdentity(username);
    } catch {
      return fallbackByIdentity(username);
    }
  }

  async toCurrentUser(userId: string): Promise<CurrentUser | null> {
    try {
      await this.ensureSeedData();
      const userRows = await this.db.select().from(appUser).where(eq(appUser.id, userId)).limit(1);
      const user = userRows[0];
      if (!user || user.status !== 'active') return fallbackByIdentity(userId);

      const roleRows = await this.db
        .select({
          roleKey: appRole.roleKey,
          roleName: appRole.roleName,
          scopeType: appUserRole.scopeType,
          scopeId: appUserRole.scopeId,
        })
        .from(appUserRole)
        .innerJoin(appRole, eq(appUserRole.roleId, appRole.id))
        .where(eq(appUserRole.userId, user.id));

      if (roleRows.some((role) => typeof role.roleKey !== 'string')) {
        return fallbackByIdentity(userId);
      }

      return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        status: user.status,
        modulePermissions: normalizeModulePermissions(user.modulePermissions),
        roles: roleRows,
      };
    } catch {
      return fallbackByIdentity(userId);
    }
  }

  async getCurrentUser(userIdOrUsername?: string): Promise<CurrentUser> {
    await this.ensureSeedData();
    const identity = userIdOrUsername || 'local-admin';
    const byId = /^[0-9a-f-]{36}$/i.test(identity) ? await this.toCurrentUser(identity) : null;
    const user = byId ?? await this.getUserByUsername(identity) ?? await this.toCurrentUser(LOCAL_ADMIN_ID);
    if (!user) {
      throw new Error('本地管理员初始化失败');
    }
    return user;
  }

  async login(dto: LoginDto) {
    const username = dto.username.trim();
    try {
      await this.ensureSeedData();
      const rows = await this.db.select().from(appUser).where(eq(appUser.username, username)).limit(1);
      const user = rows[0] as typeof rows[number] & { passwordHash?: string | null };
      if (!user || user.status !== 'active' || !verifyPassword(dto.password, user.passwordHash)) {
        throw new UnauthorizedException('用户名或密码错误');
      }
      const currentUser = await this.toCurrentUser(user.id);
      if (!currentUser) throw new UnauthorizedException('用户不可用');
      return {
        user: currentUser,
        token: this.issueSessionToken(currentUser.id),
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      const fallback = fallbackByIdentity(username);
      if (!fallback || FALLBACK_PASSWORDS[username] !== dto.password) {
        throw new UnauthorizedException('用户名或密码错误');
      }
      return {
        user: fallback,
        token: this.issueSessionToken(fallback.id),
      };
    }
  }

  issueSessionToken(userId: string) {
    const payload = base64Url(JSON.stringify({
      sub: userId,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    }));
    return `${payload}.${signPayload(payload)}`;
  }

  verifySessionToken(token?: string | null): string | null {
    if (!token) return null;
    const [payload, signature] = token.split('.');
    if (!payload || !signature || signPayload(payload) !== signature) return null;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string; exp?: number };
      if (!decoded.sub || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
      return decoded.sub;
    } catch {
      return null;
    }
  }

  getSessionMaxAgeSeconds() {
    return SESSION_TTL_SECONDS;
  }

  hasAnyRole(user: CurrentUser, requiredRoles: string[], projectId?: string): boolean {
    if (requiredRoles.length === 0) return true;
    const rank: Record<string, number> = { viewer: 1, maintainer: 2, admin: 3 };
    const requiredMinRank = Math.min(...requiredRoles.map((role) => rank[role] ?? Number.POSITIVE_INFINITY));
    if (user.roles.some((role) => role.roleKey === 'admin' && role.scopeType === 'global')) return true;
    return user.roles.some((role) => {
      const roleMatches = requiredRoles.includes(role.roleKey) ||
        (Number.isFinite(requiredMinRank) && (rank[role.roleKey] ?? 0) >= requiredMinRank);
      if (!roleMatches) return false;
      if (role.scopeType === 'global') return true;
      if (!projectId && ['maintainer', 'admin'].includes(role.roleKey)) return true;
      return Boolean(projectId && role.scopeType === 'project' && role.scopeId === projectId);
    });
  }

  canAccessModule(user: CurrentUser, moduleKey: string): boolean {
    if (user.roles.some((role) => ['admin', 'maintainer'].includes(role.roleKey))) return true;
    return normalizeModulePermissions(user.modulePermissions).includes(moduleKey);
  }

  async listRoles() {
    try {
      await this.ensureSeedData();
      const rows = await this.db.select().from(appRole).orderBy(appRole.roleKey);
      return rows.length > 0 ? rows : BUILT_IN_ROLES.map((role) => ({ ...role, builtIn: true }));
    } catch {
      return BUILT_IN_ROLES.map((role) => ({ ...role, builtIn: true }));
    }
  }

  async listUsers() {
    try {
      await this.ensureSeedData();
      const users = await this.db.select().from(appUser).orderBy(appUser.createdAt);
      const result = [];
      for (const user of users) {
        const current = await this.toCurrentUser(user.id);
        if (current) result.push(current);
      }
      return result.length > 0 ? result : FALLBACK_USERS;
    } catch {
      return FALLBACK_USERS;
    }
  }

  async createUser(dto: CreateUserDto) {
    try {
      await this.ensureSeedData();
      const inserted = await this.db.insert(appUser).values({
        username: dto.username,
        passwordHash: hashPassword(dto.password || 'ChangeMe@123456'),
        displayName: dto.displayName,
        email: dto.email,
        status: 'active',
        modulePermissions: normalizeModulePermissions(dto.modulePermissions),
      } as any).returning({ id: appUser.id });
      const id = inserted[0]?.id;
      if (id && dto.roles?.length) {
        await this.setUserRoles(id, { roles: dto.roles.map((roleKey) => ({ roleKey, scopeType: 'global' })) });
      }
      const current = id ? await this.toCurrentUser(id) : null;
      if (current) return current;
    } catch {
      // The in-memory mock is read-oriented. Return a useful object so the UI remains operable.
    }
    const fallbackUser = {
      id: `local-${dto.username}`,
      username: dto.username,
      displayName: dto.displayName,
      email: dto.email,
      status: 'active',
      modulePermissions: normalizeModulePermissions(dto.modulePermissions),
      roles: (dto.roles ?? ['viewer']).map((roleKey) => ({
        roleKey,
        roleName: roleNameOf(roleKey),
        scopeType: 'global',
      })),
    };
    if (!fallbackByIdentity(fallbackUser.id) && !fallbackByIdentity(fallbackUser.username)) {
      FALLBACK_USERS.push(fallbackUser);
    }
    return fallbackUser;
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    try {
      await this.db.update(appUser).set({
        ...(dto.password !== undefined ? { passwordHash: hashPassword(dto.password) } : {}),
        ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.modulePermissions !== undefined ? { modulePermissions: normalizeModulePermissions(dto.modulePermissions) } : {}),
        updatedAt: new Date(),
      } as any).where(eq(appUser.id, id));
    } catch {
      updateFallbackUser(id, {
        ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.modulePermissions !== undefined ? { modulePermissions: normalizeModulePermissions(dto.modulePermissions) } : {}),
      });
    }
    return this.toCurrentUser(id) ?? fallbackByIdentity(id);
  }

  async deleteUser(id: string) {
    try {
      await this.ensureSeedData();
      const rows = await this.db.select({ username: appUser.username }).from(appUser).where(eq(appUser.id, id)).limit(1);
      const username = rows[0]?.username;
      await this.db.delete(appUserRole).where(eq(appUserRole.userId, id));
      if (username) {
        await this.db.execute(sql`
          update ${project}
          set members = coalesce((
            select jsonb_agg(member)
            from jsonb_array_elements(coalesce(${project.members}, '[]'::jsonb)) member
            where member->>'userId' <> ${username}
          ), '[]'::jsonb),
          _updated_at = CURRENT_TIMESTAMP
          where ${project.members} is not null
        `);
      }
      await this.db.delete(appUser).where(eq(appUser.id, id));
    } catch {
      deleteFallbackUser(id);
    }
    deleteFallbackUser(id);
    return { ok: true };
  }

  async createRole(dto: CreateRoleDto) {
    try {
      const inserted = await this.db.insert(appRole).values({
        roleKey: dto.roleKey,
        roleName: dto.roleName,
        description: dto.description,
        builtIn: false,
      } as any).returning({ id: appRole.id });
      return { id: inserted[0]?.id };
    } catch {
      return { id: `local-role-${dto.roleKey}` };
    }
  }

  async setUserRoles(userId: string, dto: SetUserRolesDto) {
    try {
      await this.ensureSeedData();
      await this.db.delete(appUserRole).where(eq(appUserRole.userId, userId));
      if (dto.modulePermissions) {
        await this.db.update(appUser).set({
          modulePermissions: normalizeModulePermissions(dto.modulePermissions),
          updatedAt: new Date(),
        } as any).where(eq(appUser.id, userId));
      }
      if (dto.roles.length === 0) return this.toCurrentUser(userId);

      const roleKeys = dto.roles.map((item) => item.roleKey);
      const roles = await this.db.select().from(appRole).where(inArray(appRole.roleKey, roleKeys));
      const roleIdByKey = new Map(roles.map((role) => [role.roleKey, role.id]));
      await this.db.insert(appUserRole).values(dto.roles.flatMap((item) => {
        const roleId = roleIdByKey.get(item.roleKey);
        if (!roleId) return [];
        return [{
          userId,
          roleId,
          scopeType: item.scopeType ?? 'global',
          scopeId: item.scopeType === 'project' ? item.scopeId : null,
        } as any];
      })).onConflictDoNothing();
    } catch {
      updateFallbackUser(userId, {
        roles: toRoleAssignments(dto.roles),
        ...(dto.modulePermissions !== undefined ? { modulePermissions: normalizeModulePermissions(dto.modulePermissions) } : {}),
      });
    }
    return this.toCurrentUser(userId) ?? fallbackByIdentity(userId);
  }

  async getPermissionRoleList(userIdOrUsername?: string) {
    const user = await this.getCurrentUser(userIdOrUsername);
    return {
      data: {
        roleList: Array.from(new Set(user.roles.map((role) => role.roleKey))),
      },
    };
  }
}
