import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BellRing, MailCheck, Plus, Save, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Checkbox } from '@client/src/components/ui/checkbox';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Switch } from '@client/src/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@client/src/components/ui/table';
import { getUsers } from '@/api/auth';
import { getProjectsForSettings } from '@/api/project';
import {
  getNotificationConfig,
  saveNotificationConfig,
  testNotificationConfig,
  type MailGatewayConfig,
  type NotificationRuleConfig,
} from '@/api/platform';
import { APP_MODULE_LABELS, type AppModuleKey } from '@/lib/modules';
import type { CurrentUser } from '@/lib/auth';
import type { ProjectItem } from '@shared/api.interface';

const ROLE_OPTIONS = [
  { value: 'admin', label: '管理员' },
  { value: 'maintainer', label: '维护者' },
  { value: 'viewer', label: '查看者' },
] as const;

const FUNCTION_OPTIONS: Record<NotificationRuleConfig['module'], Array<{ value: string; label: string; events: Array<{ value: string; label: string }> }>> = {
  assets: [
    {
      value: 'asset_expiry',
      label: '资产合同/证照/维保到期',
      events: [
        { value: 'contract_expiring', label: '合同临期' },
        { value: 'certificate_expiring', label: '证书临期' },
        { value: 'license_expiring', label: '许可证临期' },
        { value: 'maintenance_expiring', label: '维保临期' },
      ],
    },
    {
      value: 'asset_risk',
      label: '风险资产治理',
      events: [
        { value: 'sensitive_asset', label: '敏感资产' },
        { value: 'unmanaged_signal', label: '未纳管信号' },
        { value: 'owner_missing', label: '归属缺失' },
      ],
    },
  ],
  cloudCost: [
    {
      value: 'cost_anomaly',
      label: '成本异常',
      events: [
        { value: 'month_over_month_increase', label: '环比上涨' },
        { value: 'budget_exceeded', label: '预算超支' },
        { value: 'unattributed_cost', label: '未归属费用' },
      ],
    },
  ],
  operation: [
    {
      value: 'sla_alert',
      label: 'SLA 与资源告警',
      events: [
        { value: 'sla_breach', label: 'SLA 未达成' },
        { value: 'critical_resource_alert', label: '严重资源告警' },
        { value: 'mttr_degradation', label: 'MTTR 恶化' },
      ],
    },
  ],
  projects: [
    {
      value: 'finance_alert',
      label: '项目财务预警',
      events: [
        { value: 'receipt_overdue', label: '回款逾期' },
        { value: 'payment_overdue', label: '付款逾期' },
        { value: 'manhour_deviation', label: '工时偏离' },
      ],
    },
  ],
  dashboard: [
    {
      value: 'compliance_dynamic',
      label: '法规动态提醒',
      events: [
        { value: 'new_regulation', label: '法规新增' },
        { value: 'regulation_updated', label: '法规更新' },
      ],
    },
  ],
};

const MODULE_OPTIONS: Array<{ value: NotificationRuleConfig['module']; label: string }> = [
  { value: 'assets', label: APP_MODULE_LABELS.assets },
  { value: 'cloudCost', label: APP_MODULE_LABELS.cloudCost },
  { value: 'operation', label: APP_MODULE_LABELS.operation },
  { value: 'projects', label: APP_MODULE_LABELS.projects },
  { value: 'dashboard', label: APP_MODULE_LABELS.dashboard },
];

const EMPTY_GATEWAY: MailGatewayConfig = {
  name: '默认 SMTP 网关',
  enabled: false,
  host: '',
  port: 465,
  secure: true,
  username: '',
  password: '',
  fromName: '合规平台',
  fromEmail: '',
};

function createRule(index: number, gatewayName: string): NotificationRuleConfig {
  return {
    name: index === 0 ? '资产合同证照到期提醒' : `告警规则 ${index + 1}`,
    enabled: true,
    projectId: 'all',
    module: 'assets',
    functionKey: 'asset_expiry',
    eventTypes: ['contract_expiring', 'certificate_expiring', 'license_expiring', 'maintenance_expiring'],
    roles: ['admin', 'maintainer'],
    receiverUsers: [],
    receiverEmails: [],
    remindDays: [60, 30, 7],
    gatewayName,
  };
}

function parseCommaList(value: string) {
  return value.split(/[,，;]/).map((item) => item.trim()).filter(Boolean);
}

function parseDays(value: string) {
  return parseCommaList(value).map(Number).filter((item) => Number.isFinite(item) && item >= 0);
}

export default function NotificationSettingsManager() {
  const [gateways, setGateways] = useState<MailGatewayConfig[]>([EMPTY_GATEWAY]);
  const [rules, setRules] = useState<NotificationRuleConfig[]>([createRule(0, EMPTY_GATEWAY.name)]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [users, setUsers] = useState<CurrentUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [config, projectRes, userRes] = await Promise.all([
        getNotificationConfig(),
        getProjectsForSettings({ page: 1, pageSize: 200 }),
        getUsers(),
      ]);
      setGateways(config.gateways.length ? config.gateways : [EMPTY_GATEWAY]);
      setRules(config.rules.length ? config.rules : [createRule(0, config.gateways[0]?.name ?? EMPTY_GATEWAY.name)]);
      setProjects(projectRes.items ?? []);
      setUsers(userRes);
    } catch (error) {
      logger.error('加载告警通知配置失败', error);
      toast.error('加载告警通知配置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const gatewayNames = useMemo(() => gateways.map((gateway) => gateway.name).filter(Boolean), [gateways]);
  const enabledRuleCount = rules.filter((rule) => rule.enabled).length;
  const projectOptions = useMemo(() => [{ id: 'all', projectName: '全部项目', projectCode: 'GLOBAL' }, ...projects], [projects]);

  const updateGateway = (index: number, patch: Partial<MailGatewayConfig>) => {
    setGateways((current) => current.map((gateway, itemIndex) => (itemIndex === index ? { ...gateway, ...patch } : gateway)));
  };

  const updateRule = (index: number, patch: Partial<NotificationRuleConfig>) => {
    setRules((current) => current.map((rule, itemIndex) => (itemIndex === index ? { ...rule, ...patch } : rule)));
  };

  const handleModuleChange = (index: number, module: NotificationRuleConfig['module']) => {
    const firstFunction = FUNCTION_OPTIONS[module][0];
    updateRule(index, {
      module,
      functionKey: firstFunction.value,
      eventTypes: firstFunction.events.map((item) => item.value),
    });
  };

  const handleFunctionChange = (index: number, module: NotificationRuleConfig['module'], functionKey: string) => {
    const functionConfig = FUNCTION_OPTIONS[module].find((item) => item.value === functionKey) ?? FUNCTION_OPTIONS[module][0];
    updateRule(index, {
      functionKey,
      eventTypes: functionConfig.events.map((item) => item.value),
    });
  };

  const toggleRuleListValue = (
    index: number,
    field: 'eventTypes' | 'roles' | 'receiverUsers',
    value: string,
    checked: boolean,
  ) => {
    setRules((current) => current.map((rule, itemIndex) => {
      if (itemIndex !== index) return rule;
      const list = rule[field] as string[];
      const next = checked ? Array.from(new Set([...list, value])) : list.filter((item) => item !== value);
      return { ...rule, [field]: next };
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveNotificationConfig({ gateways, rules });
      toast.success('告警通知配置已保存');
      await fetchData();
    } catch (error) {
      logger.error('保存告警通知配置失败', error);
      toast.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (gateway: MailGatewayConfig, rule?: NotificationRuleConfig) => {
    try {
      const res = await testNotificationConfig({
        gatewayName: gateway.name,
        gatewayConfig: gateway,
        ruleName: rule?.name,
        receiverEmails: rule?.receiverEmails,
      });
      toast[res.success ? 'success' : 'error'](res.message);
    } catch (error) {
      logger.error('测试告警通知失败', error);
      toast.error('测试失败');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">邮件网关</div>
            <div className="mt-2 text-2xl font-semibold">{gateways.length}</div>
            <div className="mt-1 text-xs text-muted-foreground">SMTP 发信通道统一维护</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">启用规则</div>
            <div className="mt-2 text-2xl font-semibold">{enabledRuleCount}</div>
            <div className="mt-1 text-xs text-muted-foreground">按项目、角色、功能触发</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-sm text-muted-foreground">覆盖项目</div>
            <div className="mt-2 text-2xl font-semibold">{rules.some((rule) => rule.projectId === 'all') ? '全部' : new Set(rules.map((rule) => rule.projectId)).size}</div>
            <div className="mt-1 text-xs text-muted-foreground">单项目规则优先于全局规则</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <MailCheck className="size-4 text-primary" />
            邮件网关
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setGateways((current) => [...current, { ...EMPTY_GATEWAY, name: `SMTP 网关 ${current.length + 1}` }])}
          >
            <Plus className="mr-1 size-4" />新增网关
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {gateways.map((gateway, index) => (
            <div key={`${gateway.id ?? gateway.name}-${index}`} className="grid gap-3 rounded-md border p-4 lg:grid-cols-12">
              <div className="flex items-center gap-2 lg:col-span-12">
                <Switch checked={gateway.enabled} onCheckedChange={(checked) => updateGateway(index, { enabled: checked })} />
                <Badge variant={gateway.enabled ? 'default' : 'secondary'}>{gateway.enabled ? '启用' : '停用'}</Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  onClick={() => setGateways((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  disabled={gateways.length === 1}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="space-y-1 lg:col-span-3">
                <Label>网关名称</Label>
                <Input value={gateway.name} onChange={(event) => updateGateway(index, { name: event.target.value })} />
              </div>
              <div className="space-y-1 lg:col-span-3">
                <Label>SMTP 主机</Label>
                <Input value={gateway.host} onChange={(event) => updateGateway(index, { host: event.target.value })} placeholder="smtp.example.com" />
              </div>
              <div className="space-y-1 lg:col-span-2">
                <Label>端口</Label>
                <Input type="number" value={gateway.port} onChange={(event) => updateGateway(index, { port: Number(event.target.value) })} />
              </div>
              <div className="space-y-1 lg:col-span-2">
                <Label>安全连接</Label>
                <Select value={gateway.secure ? 'ssl' : 'starttls'} onValueChange={(value) => updateGateway(index, { secure: value === 'ssl' })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ssl">SSL/TLS</SelectItem>
                    <SelectItem value="starttls">STARTTLS/普通</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 lg:col-span-2">
                <Label>发件人名称</Label>
                <Input value={gateway.fromName} onChange={(event) => updateGateway(index, { fromName: event.target.value })} />
              </div>
              <div className="space-y-1 lg:col-span-3">
                <Label>账号</Label>
                <Input value={gateway.username} onChange={(event) => updateGateway(index, { username: event.target.value })} />
              </div>
              <div className="space-y-1 lg:col-span-3">
                <Label>密码/授权码</Label>
                <Input type="password" value={gateway.password ?? ''} onChange={(event) => updateGateway(index, { password: event.target.value })} />
              </div>
              <div className="space-y-1 lg:col-span-4">
                <Label>发件邮箱</Label>
                <Input value={gateway.fromEmail} onChange={(event) => updateGateway(index, { fromEmail: event.target.value })} placeholder="notice@example.com" />
              </div>
              <div className="flex items-end lg:col-span-2">
                <Button variant="outline" onClick={() => handleTest(gateway)} className="w-full">
                  <Send className="mr-1 size-4" />测试网关
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BellRing className="size-4 text-primary" />
            告警规则
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setRules((current) => [...current, createRule(current.length, gatewayNames[0] ?? EMPTY_GATEWAY.name)])}>
            <Plus className="mr-1 size-4" />新增规则
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[180px]">规则</TableHead>
                  <TableHead className="min-w-[180px]">项目</TableHead>
                  <TableHead className="min-w-[170px]">功能模块</TableHead>
                  <TableHead className="min-w-[210px]">功能/事件</TableHead>
                  <TableHead className="min-w-[180px]">接收角色</TableHead>
                  <TableHead className="min-w-[220px]">接收人/邮箱</TableHead>
                  <TableHead className="min-w-[150px]">提醒天数</TableHead>
                  <TableHead className="min-w-[150px]">邮件网关</TableHead>
                  <TableHead className="w-[120px]">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule, index) => {
                  const functionOptions = FUNCTION_OPTIONS[rule.module] ?? FUNCTION_OPTIONS.assets;
                  const eventOptions = functionOptions.find((item) => item.value === rule.functionKey)?.events ?? functionOptions[0].events;
                  return (
                    <TableRow key={`${rule.id ?? rule.name}-${index}`} className="align-top">
                      <TableCell>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Switch checked={rule.enabled} onCheckedChange={(checked) => updateRule(index, { enabled: checked })} />
                            <Badge variant={rule.enabled ? 'default' : 'secondary'}>{rule.enabled ? '启用' : '停用'}</Badge>
                          </div>
                          <Input value={rule.name} onChange={(event) => updateRule(index, { name: event.target.value })} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select value={rule.projectId} onValueChange={(value) => updateRule(index, { projectId: value })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {projectOptions.map((project) => (
                              <SelectItem key={project.id} value={project.id}>
                                {project.projectName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Select value={rule.module} onValueChange={(value) => handleModuleChange(index, value as NotificationRuleConfig['module'])}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {MODULE_OPTIONS.map((module) => (
                              <SelectItem key={module.value} value={module.value}>{module.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-3">
                          <Select value={rule.functionKey} onValueChange={(value) => handleFunctionChange(index, rule.module, value)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {functionOptions.map((item) => (
                                <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="grid gap-2">
                            {eventOptions.map((event) => (
                              <label key={event.value} className="flex items-center gap-2 text-xs">
                                <Checkbox
                                  checked={rule.eventTypes.includes(event.value)}
                                  onCheckedChange={(checked) => toggleRuleListValue(index, 'eventTypes', event.value, checked === true)}
                                />
                                {event.label}
                              </label>
                            ))}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="grid gap-2">
                          {ROLE_OPTIONS.map((role) => (
                            <label key={role.value} className="flex items-center gap-2 text-xs">
                              <Checkbox
                                checked={rule.roles.includes(role.value)}
                                onCheckedChange={(checked) => toggleRuleListValue(index, 'roles', role.value, checked === true)}
                              />
                              {role.label}
                            </label>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-3">
                          <div className="grid max-h-28 gap-2 overflow-y-auto pr-1">
                            {users.map((user) => (
                              <label key={user.id} className="flex items-center gap-2 text-xs">
                                <Checkbox
                                  checked={rule.receiverUsers.includes(user.id)}
                                  onCheckedChange={(checked) => toggleRuleListValue(index, 'receiverUsers', user.id, checked === true)}
                                />
                                <span className="truncate">{user.displayName || user.username}</span>
                              </label>
                            ))}
                          </div>
                          <Input
                            value={rule.receiverEmails.join(',')}
                            onChange={(event) => updateRule(index, { receiverEmails: parseCommaList(event.target.value) })}
                            placeholder="额外邮箱，逗号分隔"
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Input value={rule.remindDays.join(',')} onChange={(event) => updateRule(index, { remindDays: parseDays(event.target.value) })} />
                      </TableCell>
                      <TableCell>
                        <Select value={rule.gatewayName} onValueChange={(value) => updateRule(index, { gatewayName: value })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {gatewayNames.map((name) => (
                              <SelectItem key={name} value={name}>{name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => handleTest(gateways.find((gateway) => gateway.name === rule.gatewayName) ?? gateways[0], rule)}
                          >
                            <Send className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setRules((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              {loading ? '正在加载配置...' : '规则命中顺序：单项目规则优先，全部项目规则作为兜底；接收角色会按项目权限解析到成员。'}
            </div>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="mr-1 size-4" />{saving ? '保存中...' : '保存配置'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
