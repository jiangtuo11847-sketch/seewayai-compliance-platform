import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';
import { Label } from '@client/src/components/ui/label';
import { Input } from '@client/src/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { createUser, deleteUser, getUsers, updateUserPermissions, updateUserStatus } from '@/api/auth';
import type { CurrentUser } from '@/lib/auth';
import { APP_MODULE_KEYS, APP_MODULE_LABELS, type AppModuleKey } from '@/lib/modules';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Save, Trash2, Users } from 'lucide-react';
import { Checkbox } from '@client/src/components/ui/checkbox';

function getGlobalRole(user: CurrentUser) {
  return user.roles.find((role) => role.scopeType === 'global' && role.roleKey === 'admin')?.roleKey ||
    user.roles.find((role) => role.scopeType === 'global' && role.roleKey === 'maintainer')?.roleKey ||
    user.roles.find((role) => role.scopeType === 'global' && role.roleKey === 'viewer')?.roleKey ||
    'viewer';
}

const ProjectPermissionManager: React.FC = () => {
  const [users, setUsers] = useState<CurrentUser[]>([]);
  const [dirtyUserIds, setDirtyUserIds] = useState<Set<string>>(new Set());
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    displayName: '',
    email: '',
    password: 'ChangeMe@123456',
    role: 'viewer',
    modulePermissions: [...APP_MODULE_KEYS] as AppModuleKey[],
  });

  const fetchUsers = useCallback(async () => {
    try {
      setUsers(await getUsers());
      setDirtyUserIds(new Set());
    } catch (err) {
      logger.error('获取用户列表失败', err);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async () => {
    try {
      await createUser({
        username: newUser.username,
        displayName: newUser.displayName,
        email: newUser.email || undefined,
        password: newUser.password,
        roles: [newUser.role],
        modulePermissions: newUser.modulePermissions,
      });
      setUserDialogOpen(false);
      setNewUser({ username: '', displayName: '', email: '', password: 'ChangeMe@123456', role: 'viewer', modulePermissions: [...APP_MODULE_KEYS] as AppModuleKey[] });
      fetchUsers();
    } catch (err) {
      logger.error('创建用户失败', err);
    }
  };

  const markUserDirty = (userId: string) => {
    setDirtyUserIds((current) => new Set(current).add(userId));
  };

  const updateDraftUser = (userId: string, updater: (user: CurrentUser) => CurrentUser) => {
    setUsers((current) => current.map((user) => (user.id === userId ? updater(user) : user)));
    markUserDirty(userId);
  };

  const buildRoleAssignments = (user: CurrentUser) => user.roles.map((role) => ({
    roleKey: role.roleKey,
    scopeType: role.scopeType as 'global' | 'project',
    scopeId: role.scopeId ?? undefined,
  }));

  const handleSaveUserPermissions = async (user: CurrentUser) => {
    setSavingUserId(user.id);
    try {
      await updateUserPermissions(user.id, buildRoleAssignments(user), user.modulePermissions ?? []);
      setDirtyUserIds((current) => {
        const next = new Set(current);
        next.delete(user.id);
        return next;
      });
      await fetchUsers();
    } catch (err) {
      logger.error('更新用户权限失败', err);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleGlobalRoleChange = (user: CurrentUser, roleKey: string) => {
    updateDraftUser(user.id, (current) => {
      const projectRoles = current.roles.filter((role) => role.scopeType === 'project');
      return {
        ...current,
        roles: [
          { roleKey, roleName: roleKey === 'admin' ? '管理员' : roleKey === 'maintainer' ? '维护者' : '只读用户', scopeType: 'global' },
          ...projectRoles,
        ],
        modulePermissions: roleKey === 'viewer' ? current.modulePermissions : ([...APP_MODULE_KEYS] as AppModuleKey[]),
      };
    });
  };

  const handleModulePermissionChange = (user: CurrentUser, moduleKey: AppModuleKey, checked: boolean) => {
    const current = user.modulePermissions ?? [];
    const next = checked
      ? Array.from(new Set([...current, moduleKey]))
      : current.filter((item) => item !== moduleKey);
    updateDraftUser(user.id, (draft) => ({ ...draft, modulePermissions: next }));
  };

  const handleStatusChange = async (user: CurrentUser) => {
    try {
      await updateUserStatus(user.id, user.status === 'active' ? 'disabled' : 'active');
      fetchUsers();
    } catch (err) {
      logger.error('更新用户状态失败', err);
    }
  };

  const handleDeleteUser = async (user: CurrentUser) => {
    if (!await showConfirm(`确定删除用户「${user.displayName || user.username}」？删除后会同时移除他的项目成员关系。`)) return;
    setDeletingUserId(user.id);
    try {
      await deleteUser(user.id);
      setDirtyUserIds((current) => {
        const next = new Set(current);
        next.delete(user.id);
        return next;
      });
      await fetchUsers();
    } catch (err) {
      logger.error('删除用户失败', err);
    } finally {
      setDeletingUserId(null);
    }
  };

  const userColumns = [
    { title: '用户名', dataIndex: 'username', key: 'username', width: 160 },
    { title: '姓名', dataIndex: 'displayName', key: 'displayName' },
    { title: '邮箱', dataIndex: 'email', key: 'email', ellipsis: true, render: (v: string) => v || '-' },
    {
      title: '全局角色',
      key: 'roles',
      width: 150,
      render: (_: unknown, record: CurrentUser) => {
        const globalRole = getGlobalRole(record);
        return (
          <Select value={globalRole} onValueChange={(value) => handleGlobalRoleChange(record, value)}>
            <SelectTrigger className="w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">管理员</SelectItem>
              <SelectItem value="maintainer">维护者</SelectItem>
              <SelectItem value="viewer">查看者</SelectItem>
            </SelectContent>
          </Select>
        );
      },
    },
    {
      title: '可见模块',
      key: 'modulePermissions',
      width: 420,
      render: (_: unknown, record: CurrentUser) => {
        const globalRole = getGlobalRole(record);
        const locked = globalRole === 'admin' || globalRole === 'maintainer';
        const visibleModules = locked ? APP_MODULE_KEYS : (record.modulePermissions ?? []);
        return (
          <div className="grid grid-cols-2 gap-2">
            {APP_MODULE_KEYS.map((moduleKey) => (
              <label key={moduleKey} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={visibleModules.includes(moduleKey)}
                  disabled={locked}
                  onCheckedChange={(checked) => handleModulePermissionChange(record, moduleKey, checked === true)}
                />
                <span className={locked ? 'text-muted-foreground' : ''}>{APP_MODULE_LABELS[moduleKey]}</span>
              </label>
            ))}
          </div>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v: string) => (
        <Badge variant={v === 'active' ? 'default' : 'secondary'}>
          {v === 'active' ? '启用' : '停用'}
        </Badge>
      ),
    },
    {
      title: '操作',
      key: 'action',
      width: 220,
      render: (_: unknown, record: CurrentUser) => (
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            disabled={!dirtyUserIds.has(record.id) || savingUserId === record.id}
            onClick={() => handleSaveUserPermissions(record)}
          >
            <Save className="size-3 mr-1" />
            {savingUserId === record.id ? '保存中' : '保存权限'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleStatusChange(record)}>
            {record.status === 'active' ? '停用' : '启用'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            disabled={deletingUserId === record.id}
            onClick={() => handleDeleteUser(record)}
          >
            <Trash2 className="size-3 mr-1" />
            {deletingUserId === record.id ? '删除中' : '删除'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>用户与全局角色</CardTitle>
          <Button size="sm" onClick={() => setUserDialogOpen(true)}>
            <Users className="size-4 mr-1" />
            新增用户
          </Button>
        </CardHeader>
        <CardContent>
          <Table
            columns={userColumns}
            dataSource={users}
            rowKey="id"
            pagination={false}
          />
        </CardContent>
      </Card>

      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>新增本地用户</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label>用户名</Label>
              <Input value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>姓名</Label>
              <Input value={newUser.displayName} onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>邮箱</Label>
              <Input value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>初始密码</Label>
              <Input value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>全局角色</Label>
              <Select value={newUser.role} onValueChange={(role) => setNewUser({ ...newUser, role })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">管理员</SelectItem>
                  <SelectItem value="maintainer">维护者</SelectItem>
                  <SelectItem value="viewer">查看者</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>查看者可见模块</Label>
              <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                {APP_MODULE_KEYS.map((moduleKey) => (
                  <label key={moduleKey} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={newUser.modulePermissions.includes(moduleKey)}
                      disabled={newUser.role === 'admin' || newUser.role === 'maintainer'}
                      onCheckedChange={(checked) => {
                        const next = checked
                          ? Array.from(new Set([...newUser.modulePermissions, moduleKey]))
                          : newUser.modulePermissions.filter((item) => item !== moduleKey);
                        setNewUser({ ...newUser, modulePermissions: next });
                      }}
                    />
                    <span>{APP_MODULE_LABELS[moduleKey]}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUserDialogOpen(false)}>取消</Button>
            <Button onClick={handleCreateUser} disabled={!newUser.username || !newUser.displayName || newUser.password.length < 8}>
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProjectPermissionManager;
