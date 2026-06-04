import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ShieldCheck } from 'lucide-react';
import { APP_MODULE_KEYS, type AppModuleKey } from '@/lib/modules';

export const ROLE_SUBJECT = 'app';

export interface AppRoleAssignment {
  roleKey: string;
  roleName: string;
  scopeType: string;
  scopeId?: string | null;
}

export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  status: string;
  roles: AppRoleAssignment[];
  modulePermissions: AppModuleKey[];
}

interface AuthContextValue {
  currentUser: CurrentUser | null;
  isLoading: boolean;
  ability: { can: (role: string, subject?: string) => boolean };
  hasAnyRole: (roles: string[]) => boolean;
  canAccessModule: (moduleKey: AppModuleKey) => boolean;
  canManageSettings: () => boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function userHasRole(user: CurrentUser | null, roles: string[]) {
  if (!user) return false;
  if (roles.length === 0) return true;
  const rank: Record<string, number> = { viewer: 1, maintainer: 2, admin: 3 };
  const userMaxRank = Math.max(0, ...user.roles.map((role) => rank[role.roleKey] ?? 0));
  const requiredMinRank = Math.min(...roles.map((role) => rank[role] ?? Number.POSITIVE_INFINITY));
  if (Number.isFinite(requiredMinRank) && userMaxRank >= requiredMinRank) return true;
  return user.roles.some((role) => roles.includes(role.roleKey));
}

function userCanAccessModule(user: CurrentUser | null, moduleKey: AppModuleKey) {
  if (!user) return false;
  if (userHasRole(user, ['maintainer', 'admin'])) return true;
  return (user.modulePermissions ?? []).includes(moduleKey);
}

const LoginScreen = ({ onLogin }: { onLogin: (username: string, password: string) => Promise<void> }) => {
  const [username, setUsername] = useState('local-admin');
  const [password, setPassword] = useState('Admin@123456');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">四维图新合规项目管理平台</h1>
            <p className="text-sm text-muted-foreground">本地账号权限体系</p>
          </div>
        </div>
        <form
          className="space-y-4 rounded-md border bg-card p-5"
          onSubmit={async (event) => {
            event.preventDefault();
            setSubmitting(true);
            setError('');
            try {
              await onLogin(username, password);
            } catch {
              setError('用户名或密码错误');
            } finally {
              setSubmitting(false);
            }
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="username">用户名</Label>
            <Input id="username" value={username} onChange={(event) => setUsername(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" type="submit" disabled={submitting}>
            {submitting ? '登录中...' : '登录'}
          </Button>
        </form>
      </div>
    </div>
  );
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiClient.get<CurrentUser>('/api/auth/me');
      setCurrentUser(response.data);
    } catch {
      setCurrentUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await apiClient.post<CurrentUser>('/api/auth/login', { username, password });
    setCurrentUser(response.data);
  }, []);

  const logout = useCallback(async () => {
    await apiClient.post('/api/auth/logout');
    setCurrentUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    currentUser,
    isLoading,
    ability: {
      can: (role: string) => userHasRole(currentUser, [role]),
    },
    hasAnyRole: (roles: string[]) => userHasRole(currentUser, roles),
    canAccessModule: (moduleKey: AppModuleKey) => userCanAccessModule(currentUser, moduleKey),
    canManageSettings: () => userHasRole(currentUser, ['maintainer', 'admin']),
    login,
    logout,
    refresh,
  }), [currentUser, isLoading, login, logout, refresh]);

  if (isLoading) {
    return <div className="min-h-screen bg-background" />;
  }

  if (!currentUser) {
    return <LoginScreen onLogin={login} />;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

export function useCurrentUserProfile() {
  const { currentUser } = useAuth();
  return currentUser
    ? {
        user_id: currentUser.username,
        id: currentUser.id,
        name: currentUser.displayName,
        avatar: undefined,
        email: currentUser.email,
      }
    : null;
}

export const CanRole = ({
  roles,
  fallback = null,
  children,
}: {
  roles: string[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const { hasAnyRole } = useAuth();
  return hasAnyRole(roles) ? <>{children}</> : <>{fallback}</>;
};

export const CanModule = ({
  moduleKey,
  fallback = null,
  children,
}: {
  moduleKey: AppModuleKey;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const { canAccessModule } = useAuth();
  return canAccessModule(moduleKey) ? <>{children}</> : <>{fallback}</>;
};

export function firstAccessibleModule(user: CurrentUser | null): AppModuleKey {
  return (APP_MODULE_KEYS.find((moduleKey) => userCanAccessModule(user, moduleKey as AppModuleKey)) ?? 'dashboard') as AppModuleKey;
}
