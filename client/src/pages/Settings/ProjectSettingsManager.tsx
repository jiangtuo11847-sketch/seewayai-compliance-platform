import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@client/src/components/ui/table';
import { Textarea } from '@client/src/components/ui/textarea';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { UserSelect } from '@client/src/components/business-ui/user-select';
import { CanRole } from '@/lib/auth';
import { useProjectFilter } from '@/hooks/useProjectFilter';
import { createProject, deleteProject, getProjectsForSettings, updateProject, updateProjectMembers } from '@/api/project';
import type { ProjectItem, ProjectMember } from '@shared/api.interface';
import { Edit, Plus, Shield, Trash2 } from 'lucide-react';
import { format } from 'date-fns';

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  planning: { label: '规划中', className: 'bg-blue-100 text-blue-700 hover:bg-blue-200' },
  active: { label: '进行中', className: 'bg-green-100 text-green-700 hover:bg-green-200' },
  completed: { label: '已完成', className: 'bg-gray-100 text-gray-700 hover:bg-gray-200' },
  suspended: { label: '已暂停', className: 'bg-orange-100 text-orange-700 hover:bg-orange-200' },
};

const FALLBACK_PROJECTS: ProjectItem[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    projectCode: 'BMW-AD-001',
    projectName: '宝马自动驾驶合规平台',
    status: 'active',
    startDate: '2026-01-15T00:00:00+08:00',
    endDate: '2026-12-31T00:00:00+08:00',
    owner: 'local-admin',
    members: [
      { userId: 'local-admin', role: 'maintainer' },
      { userId: 'ops-maintainer', role: 'maintainer' },
      { userId: 'readonly-user', role: 'viewer' },
    ],
    remark: 'L3 自动驾驶数据、工单 SLA 与运营合规统一管理',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    projectCode: 'QCOM-AD-002',
    projectName: '高通自动驾驶合规云成本平台',
    status: 'active',
    startDate: '2026-02-01T00:00:00+08:00',
    endDate: '2026-10-31T00:00:00+08:00',
    owner: 'local-admin',
    members: [
      { userId: 'local-admin', role: 'maintainer' },
      { userId: 'fin-user', role: 'maintainer' },
      { userId: 'asset-viewer', role: 'viewer' },
    ],
    remark: '智驾芯片仿真云资源账单、归因与优化闭环',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    projectCode: 'MB-CV-003',
    projectName: '奔驰车联网资产合规台账',
    status: 'planning',
    startDate: '2026-05-01T00:00:00+08:00',
    endDate: '2026-11-30T00:00:00+08:00',
    owner: 'local-admin',
    members: [
      { userId: 'asset-owner', role: 'maintainer' },
      { userId: 'asset-viewer', role: 'viewer' },
    ],
    remark: '车联网云资源、边缘节点与 CMDB 主数据同步',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    projectCode: 'NIO-DATA-004',
    projectName: '蔚来车端数据出境评估项目',
    status: 'active',
    startDate: '2026-03-01T00:00:00+08:00',
    endDate: '2026-09-30T00:00:00+08:00',
    owner: 'ops-maintainer',
    members: [
      { userId: 'ops-maintainer', role: 'maintainer' },
      { userId: 'readonly-user', role: 'viewer' },
    ],
    remark: '车端日志、出境评估、整改材料与告警闭环',
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    projectCode: 'BOSCH-FIN-005',
    projectName: '博世智能座舱财务合规项目',
    status: 'active',
    startDate: '2026-04-01T00:00:00+08:00',
    endDate: '2026-12-15T00:00:00+08:00',
    owner: 'fin-user',
    members: [
      { userId: 'fin-user', role: 'maintainer' },
      { userId: 'local-admin', role: 'maintainer' },
    ],
    remark: '智能座舱交付合同、付款偏离和人力成本燃尽跟踪',
  },
  {
    id: '66666666-6666-4666-8666-666666666666',
    projectCode: 'MBLY-ARCH-006',
    projectName: 'Mobileye 自动驾驶资源优化治理',
    status: 'suspended',
    startDate: '2026-01-10T00:00:00+08:00',
    endDate: '2026-08-31T00:00:00+08:00',
    owner: 'asset-owner',
    members: [
      { userId: 'asset-owner', role: 'maintainer' },
      { userId: 'ops-maintainer', role: 'viewer' },
    ],
    remark: '暂停项目资源保留、成本压降和资产回收治理',
  },
];

type ProjectForm = {
  projectCode: string;
  projectName: string;
  status: string;
  startDate: string;
  endDate: string;
  owner: string | null;
  remark: string;
};

const EMPTY_FORM: ProjectForm = {
  projectCode: '',
  projectName: '',
  status: 'planning',
  startDate: '',
  endDate: '',
  owner: null,
  remark: '',
};

function toDateInput(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return format(date, 'yyyy-MM-dd');
}

function toIsoDate(value: string) {
  return value ? new Date(`${value}T00:00:00+08:00`).toISOString() : undefined;
}

function projectToForm(project: ProjectItem): ProjectForm {
  return {
    projectCode: project.projectCode,
    projectName: project.projectName,
    status: project.status || 'planning',
    startDate: toDateInput(project.startDate),
    endDate: toDateInput(project.endDate),
    owner: project.owner || null,
    remark: project.remark ?? '',
  };
}

const ProjectSettingsManager: React.FC = () => {
  const { refresh: refreshProjectFilter } = useProjectFilter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [form, setForm] = useState<ProjectForm>(EMPTY_FORM);
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [memberProject, setMemberProject] = useState<ProjectItem | null>(null);
  const [editMembers, setEditMembers] = useState<ProjectMember[]>([]);
  const [addUserId, setAddUserId] = useState<string | null>(null);
  const [addRole, setAddRole] = useState<ProjectMember['role']>('viewer');

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await getProjectsForSettings({
        page: 1,
        pageSize: 100,
        status: statusFilter === 'all' ? undefined : statusFilter,
      });
      setProjects(res.items?.length ? res.items : FALLBACK_PROJECTS);
    } catch (err) {
      setProjects(FALLBACK_PROJECTS);
      setLoadError('项目列表接口暂不可用，当前展示内置演示项目。请重启 dev 服务后可恢复真实接口数据。');
      logger.error('获取项目列表失败', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const filteredProjects = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();
    if (!keyword) return projects;
    return projects.filter((project) =>
      project.projectCode.toLowerCase().includes(keyword) ||
      project.projectName.toLowerCase().includes(keyword) ||
      (project.remark ?? '').toLowerCase().includes(keyword),
    );
  }, [projects, searchText]);

  const openCreateDialog = () => {
    setEditingProject(null);
    setForm(EMPTY_FORM);
    setProjectDialogOpen(true);
  };

  const openEditDialog = (project: ProjectItem) => {
    setEditingProject(project);
    setForm(projectToForm(project));
    setProjectDialogOpen(true);
  };

  const handleSaveProject = async () => {
    if (!form.projectCode.trim() || !form.projectName.trim()) return;
    const payload = {
      projectCode: form.projectCode.trim(),
      projectName: form.projectName.trim(),
      status: form.status,
      startDate: toIsoDate(form.startDate),
      endDate: toIsoDate(form.endDate),
      owner: form.owner || undefined,
      remark: form.remark,
    };

    try {
      if (editingProject) {
        await updateProject(editingProject.id, payload);
      } else {
        await createProject(payload);
      }
      setProjectDialogOpen(false);
      await fetchProjects();
      refreshProjectFilter();
    } catch (err) {
      logger.error(editingProject ? '更新项目失败' : '创建项目失败', err);
    }
  };

  const handleDeleteProject = async (project: ProjectItem) => {
    if (!await showConfirm(`确定删除项目「${project.projectName}」？删除后会同步清理该项目关联的演示业务数据。`)) return;
    try {
      await deleteProject(project.id);
      await fetchProjects();
      refreshProjectFilter();
    } catch (err) {
      logger.error('删除项目失败', err);
    }
  };

  const openMemberDialog = (project: ProjectItem) => {
    setMemberProject(project);
    setEditMembers(project.members ?? []);
    setAddUserId(null);
    setAddRole('viewer');
    setMemberDialogOpen(true);
  };

  const handleAddMember = () => {
    if (!addUserId || editMembers.some((member) => member.userId === addUserId)) return;
    setEditMembers((current) => [...current, { userId: addUserId, role: addRole }]);
    setAddUserId(null);
    setAddRole('viewer');
  };

  const handleSaveMembers = async () => {
    if (!memberProject) return;
    try {
      await updateProjectMembers(memberProject.id, editMembers);
      setMemberDialogOpen(false);
      await fetchProjects();
      refreshProjectFilter();
    } catch (err) {
      logger.error('保存项目成员失败', err);
    }
  };

  const renderMemberName = (member: ProjectMember) => (
    <span className="font-medium text-foreground">{member.userId}</span>
  );

  return (
    <>
      <Card className="min-w-0">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>项目配置</CardTitle>
          <Button size="sm" onClick={openCreateDialog}>
            <Plus className="size-4 mr-1" />
            新建项目
          </Button>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              className="max-w-xs"
              placeholder="搜索项目编号/名称/备注"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="全部状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="planning">规划中</SelectItem>
                <SelectItem value="active">进行中</SelectItem>
                <SelectItem value="completed">已完成</SelectItem>
                <SelectItem value="suspended">已暂停</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {loadError && (
            <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {loadError}
            </div>
          )}
          <div className="min-w-0 overflow-x-auto">
            <div className="min-w-[1080px]">
              <Table
                className="table-fixed border-separate border-spacing-0 rounded-md border"
              >
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-[130px] px-4">项目编号</TableHead>
                    <TableHead className="w-[260px] px-4">项目名称</TableHead>
                    <TableHead className="w-[100px] px-4">状态</TableHead>
                    <TableHead className="w-[220px] px-4">起止时间</TableHead>
                    <TableHead className="w-[140px] px-4">负责人</TableHead>
                    <TableHead className="w-[260px] px-4">项目成员</TableHead>
                    <TableHead className="w-[220px] px-4">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                        加载中...
                      </TableCell>
                    </TableRow>
                  )}
                  {!loading && filteredProjects.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-muted-foreground">
                        暂无项目数据
                      </TableCell>
                    </TableRow>
                  )}
                  {!loading && filteredProjects.map((project) => {
                    const members = project.members ?? [];
                    const statusMeta = STATUS_MAP[project.status] ?? STATUS_MAP.planning;
                    return (
                      <TableRow key={project.id}>
                        <TableCell className="px-4 font-mono text-xs">{project.projectCode}</TableCell>
                        <TableCell className="px-4">
                          <div className="truncate font-medium">{project.projectName}</div>
                          {project.remark && (
                            <div className="mt-1 truncate text-xs text-muted-foreground">{project.remark}</div>
                          )}
                        </TableCell>
                        <TableCell className="px-4">
                          <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                        </TableCell>
                        <TableCell className="px-4 text-sm text-muted-foreground">
                          {(toDateInput(project.startDate) || '-') + ' ~ ' + (toDateInput(project.endDate) || '-')}
                        </TableCell>
                        <TableCell className="px-4 text-sm">{project.owner || '-'}</TableCell>
                        <TableCell className="px-4">
                          {members.length === 0 ? (
                            <span className="text-sm text-muted-foreground">暂无成员</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {members.slice(0, 3).map((member) => (
                                <span key={member.userId} className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs">
                                  {renderMemberName(member)}
                                  <span className="text-muted-foreground">{member.role === 'maintainer' ? '维护' : '查看'}</span>
                                </span>
                              ))}
                              {members.length > 3 && <span className="text-xs text-muted-foreground">+{members.length - 3}</span>}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-4">
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => openEditDialog(project)}>
                              <Edit className="size-3 mr-1" />
                              编辑
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openMemberDialog(project)}>
                              <Shield className="size-3 mr-1" />
                              成员
                            </Button>
                            <CanRole roles={['admin']} fallback={null}>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => handleDeleteProject(project)}
                              >
                                <Trash2 className="size-3 mr-1" />
                                删除
                              </Button>
                            </CanRole>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={projectDialogOpen} onOpenChange={setProjectDialogOpen}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>{editingProject ? '编辑项目' : '新建项目'}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="grid gap-2">
              <Label>项目编号</Label>
              <Input value={form.projectCode} onChange={(event) => setForm({ ...form, projectCode: event.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>项目名称</Label>
              <Input value={form.projectName} onChange={(event) => setForm({ ...form, projectName: event.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>状态</Label>
              <Select value={form.status} onValueChange={(status) => setForm({ ...form, status })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="planning">规划中</SelectItem>
                  <SelectItem value="active">进行中</SelectItem>
                  <SelectItem value="completed">已完成</SelectItem>
                  <SelectItem value="suspended">已暂停</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>负责人</Label>
              <UserSelect value={form.owner} onChange={(owner) => setForm({ ...form, owner })} placeholder="选择负责人" />
            </div>
            <div className="grid gap-2">
              <Label>开始日期</Label>
              <Input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>结束日期</Label>
              <Input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
            </div>
            <div className="col-span-2 grid gap-2">
              <Label>项目备注</Label>
              <Textarea
                value={form.remark}
                onChange={(event) => setForm({ ...form, remark: event.target.value })}
                rows={3}
                placeholder="记录项目范围、健康度口径、交付约束等说明"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProjectDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveProject} disabled={!form.projectCode.trim() || !form.projectName.trim()}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={memberDialogOpen} onOpenChange={setMemberDialogOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>项目成员与可见范围</DialogTitle>
          </DialogHeader>
          <div>
            <h3 className="text-sm font-medium">{memberProject?.projectName}</h3>
            <p className="text-sm text-muted-foreground">查看者可查看该项目数据，维护者可维护该项目业务数据。</p>
          </div>
          <div className="space-y-3">
            {editMembers.map((member) => (
              <div key={member.userId} className="flex items-center gap-3 rounded-md border p-3">
                <div className="flex-1">
                  <UserDisplay userId={member.userId} />
                </div>
                <Select
                  value={member.role}
                  onValueChange={(role) =>
                    setEditMembers((current) =>
                      current.map((item) =>
                        item.userId === member.userId ? { ...item, role: role as ProjectMember['role'] } : item,
                      ),
                    )
                  }
                >
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="viewer">查看者</SelectItem>
                    <SelectItem value="maintainer">维护者</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setEditMembers((current) => current.filter((item) => item.userId !== member.userId))}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
            {editMembers.length === 0 && (
              <p className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">暂无成员，请添加可见成员</p>
            )}
          </div>
          <div className="border-t pt-4">
            <Label className="mb-2 block">添加成员</Label>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <UserSelect value={addUserId} onChange={setAddUserId} placeholder="选择用户" />
              </div>
              <Select value={addRole} onValueChange={(role) => setAddRole(role as ProjectMember['role'])}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewer">查看者</SelectItem>
                  <SelectItem value="maintainer">维护者</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={handleAddMember} disabled={!addUserId}>
                <Plus className="size-4 mr-1" />
                添加
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMemberDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveMembers}>保存成员</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProjectSettingsManager;
