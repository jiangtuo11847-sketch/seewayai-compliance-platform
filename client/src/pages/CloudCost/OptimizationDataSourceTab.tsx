import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  getConfigRules, createConfigRule, updateConfigRule, deleteConfigRule,
  testCloudApiConnection, syncCloudApiInventory, syncCloudApiMetrics, syncCmdbForOptimization,
} from '@client/src/api/cloud-cost';
import type {
  CostConfigRule, OptimizationCloudApiConfig, OptimizationCmdbLinkConfig,
  CloudApiTestResult, OptimizationSyncResult,
} from '@shared/api.interface';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { ColumnsType } from 'antd/es/table';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { Switch } from '@client/src/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@client/src/components/ui/dialog';
import { CloudCog, Database, Plus, Pencil, Trash2, RefreshCw, CheckCircle2, AlertCircle, Server, Activity } from 'lucide-react';
import { CanRole } from '@/lib/auth';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { toast } from 'sonner';

const AWS_REGIONS = [
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2', 'eu-west-1', 'eu-central-1',
  'ap-northeast-1', 'ap-northeast-2', 'ap-southeast-1', 'ap-southeast-2', 'ap-south-1',
  'cn-north-1', 'cn-northwest-1',
];

const EMPTY_CLOUD_API: OptimizationCloudApiConfig = { name: '', provider: 'aws', accessKeyId: '', secretAccessKey: '', region: '', roleArn: '', enabled: true };
const EMPTY_CMDB_LINK: OptimizationCmdbLinkConfig = { name: '', connectionName: '', syncSpecs: true, syncMetrics: false, enabled: true };

const parseCloudApi = (rule: CostConfigRule | undefined): OptimizationCloudApiConfig => {
  if (!rule) return EMPTY_CLOUD_API;
  for (const raw of [rule.description, rule.targetValue]) {
    try {
      const parsed = JSON.parse(raw || '{}');
      if (parsed && typeof parsed === 'object' && ('accessKeyId' in parsed || 'provider' in parsed)) {
        return { ...EMPTY_CLOUD_API, ...parsed };
      }
    } catch {
      // Try the next legacy storage location.
    }
  }
  return { ...EMPTY_CLOUD_API, name: rule.sourceKey, region: rule.targetValue };
};
const parseCmdbLink = (rule: CostConfigRule | undefined): OptimizationCmdbLinkConfig => {
  if (!rule) return EMPTY_CMDB_LINK;
  for (const raw of [rule.description, rule.targetValue]) {
    try {
      const parsed = JSON.parse(raw || '{}');
      if (parsed && typeof parsed === 'object' && ('connectionName' in parsed || 'cmdbConnection' in parsed)) {
        const migrated = parsed as Record<string, unknown>;
        return {
          ...EMPTY_CMDB_LINK,
          ...migrated,
          connectionName: String(migrated.connectionName ?? migrated.cmdbConnection ?? ''),
        };
      }
    } catch {
      // Try the next legacy storage location.
    }
  }
  return { ...EMPTY_CMDB_LINK, name: rule.sourceKey, connectionName: rule.targetValue };
};

interface OptimizationDataSourceTabProps { projectId?: string; projectNameMap: Record<string, string>; }

export default function OptimizationDataSourceTab({ projectId }: OptimizationDataSourceTabProps) {
  const [rules, setRules] = useState<CostConfigRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [cloudApiDialogOpen, setCloudApiDialogOpen] = useState(false);
  const [editingCloudApiRule, setEditingCloudApiRule] = useState<CostConfigRule | null>(null);
  const [cloudApiConfig, setCloudApiConfig] = useState<OptimizationCloudApiConfig>(EMPTY_CLOUD_API);
  const [cmdbDialogOpen, setCmdbDialogOpen] = useState(false);
  const [editingCmdbRule, setEditingCmdbRule] = useState<CostConfigRule | null>(null);
  const [cmdbLinkConfig, setCmdbLinkConfig] = useState<OptimizationCmdbLinkConfig>(EMPTY_CMDB_LINK);
  const [submitting, setSubmitting] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const cmdbConnections = useMemo(() => rules.filter((r: CostConfigRule) => r.ruleType === 'cmdb_connection'), [rules]);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try { const res = await getConfigRules({ projectId }); setRules(res.items || []); } catch (err) { logger.error('Failed to fetch config rules', err); }
    finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { fetchRules(); }, [fetchRules]);

  const cloudApiRules = useMemo(() => rules.filter((r: CostConfigRule) => r.ruleType === 'optimization_cloud_api'), [rules]);
  const cmdbLinkRules = useMemo(() => rules.filter((r: CostConfigRule) => r.ruleType === 'optimization_cmdb_link'), [rules]);

  const openCreateCloudApi = () => { setEditingCloudApiRule(null); setCloudApiConfig({ ...EMPTY_CLOUD_API, projectId }); setConnectionStatus('idle'); setErrorMessage(''); setCloudApiDialogOpen(true); };
  const openEditCloudApi = (rule: CostConfigRule) => { setEditingCloudApiRule(rule); setCloudApiConfig(parseCloudApi(rule)); setConnectionStatus('idle'); setErrorMessage(''); setCloudApiDialogOpen(true); };
  const openCreateCmdb = () => { setEditingCmdbRule(null); setCmdbLinkConfig({ ...EMPTY_CMDB_LINK, projectId }); setCmdbDialogOpen(true); };
  const openEditCmdb = (rule: CostConfigRule) => { setEditingCmdbRule(rule); setCmdbLinkConfig(parseCmdbLink(rule)); setCmdbDialogOpen(true); };

  const handleCloudApiSave = async () => {
    if (!projectId) { toast.warning('请先在顶部选择一个具体项目，再配置优化数据源'); return; }
    if (!cloudApiConfig.name.trim() || !cloudApiConfig.accessKeyId || !cloudApiConfig.secretAccessKey || !cloudApiConfig.region) { toast.warning('请填写必填项'); return; }
    setSubmitting(true);
    try {
      const scopedConfig = { ...cloudApiConfig, projectId };
      const payload = { ruleType: 'optimization_cloud_api' as const, dimension: 'belong_company' as const, sourceKey: cloudApiConfig.name, targetValue: cloudApiConfig.region, description: JSON.stringify(scopedConfig) };
      if (editingCloudApiRule) { await updateConfigRule(editingCloudApiRule.id, payload); toast.success('云 API 配置更新成功'); }
      else { await createConfigRule(payload); toast.success('云 API 配置创建成功'); }
      setCloudApiDialogOpen(false); fetchRules();
    } catch (err) { logger.error('Failed to save cloud API config', err); toast.error('保存失败'); }
    finally { setSubmitting(false); }
  };

  const handleCmdbSave = async () => {
    if (!projectId) { toast.warning('请先在顶部选择一个具体项目，再配置优化数据源'); return; }
    if (!cmdbLinkConfig.name.trim() || !cmdbLinkConfig.connectionName) { toast.warning('请填写必填项'); return; }
    setSubmitting(true);
    try {
      const scopedConfig = { ...cmdbLinkConfig, projectId };
      const payload = { ruleType: 'optimization_cmdb_link' as const, dimension: 'belong_company' as const, sourceKey: cmdbLinkConfig.name, targetValue: cmdbLinkConfig.connectionName, description: JSON.stringify(scopedConfig) };
      if (editingCmdbRule) { await updateConfigRule(editingCmdbRule.id, payload); toast.success('CMDB 链接配置更新成功'); }
      else { await createConfigRule(payload); toast.success('CMDB 链接配置创建成功'); }
      setCmdbDialogOpen(false); fetchRules();
    } catch (err) { logger.error('Failed to save CMDB link config', err); toast.error('保存失败'); }
    finally { setSubmitting(false); }
  };

  const handleDelete = async (id: string) => {
    try { await deleteConfigRule(id); toast.success('删除成功'); fetchRules(); } catch (err) { logger.error('Failed to delete config rule', err); toast.error('删除失败'); }
  };

  const handleTestCloudApi = async () => {
    if (!cloudApiConfig.accessKeyId || !cloudApiConfig.secretAccessKey || !cloudApiConfig.region) { toast.warning('请先填写凭证和区域信息'); return; }
    setTestingConnection(true); setConnectionStatus('idle'); setErrorMessage('');
    try {
      const result: CloudApiTestResult = await testCloudApiConnection(cloudApiConfig);
      setConnectionStatus('success'); toast.success(result.message || '连接测试成功');
    } catch (err: unknown) {
      setConnectionStatus('error');
      const serverMsg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      const msg = serverMsg || '连接测试失败，请检查凭证和区域信息'; setErrorMessage(msg); toast.error(msg);
    } finally { setTestingConnection(false); }
  };

  const handleSyncInventory = async (rule: CostConfigRule) => {
    setSyncingId(rule.id);
    try {
      const config = parseCloudApi(rule);
      const result: OptimizationSyncResult = await syncCloudApiInventory(config, projectId);
      toast[result.success ? 'success' : 'error'](result.success ? `实例清单同步完成，共同步 ${result.inventorySynced || 0} 条` : (result.message || '同步失败'));
    } catch (err) { logger.error('Failed to sync inventory', err); toast.error('同步失败'); }
    finally { setSyncingId(null); }
  };

  const handleSyncMetrics = async (rule: CostConfigRule) => {
    setSyncingId(rule.id);
    try {
      const config = parseCloudApi(rule);
      const result: OptimizationSyncResult = await syncCloudApiMetrics(config, projectId);
      toast[result.success ? 'success' : 'error'](result.success ? `性能指标同步完成，共同步 ${result.metricsSynced || 0} 条` : (result.message || '同步失败'));
    } catch (err) { logger.error('Failed to sync metrics', err); toast.error('同步失败'); }
    finally { setSyncingId(null); }
  };

  const handleSyncCmdb = async (rule: CostConfigRule) => {
    setSyncingId(rule.id);
    try {
      const result: OptimizationSyncResult = await syncCmdbForOptimization(projectId);
      toast[result.success ? 'success' : 'error'](result.success ? `CMDB 数据同步完成，共同步 ${result.cmdbSynced || 0} 条` : (result.message || '同步失败'));
    } catch (err) { logger.error('Failed to sync CMDB', err); toast.error('同步失败'); }
    finally { setSyncingId(null); }
  };

  const cloudApiColumns: ColumnsType<CostConfigRule> = [
    { title: '配置名称', key: 'name', render: (_: unknown, record: CostConfigRule) => <span className="font-medium">{parseCloudApi(record).name}</span> },
    { title: '区域', key: 'region', render: (_: unknown, record: CostConfigRule) => <Badge variant="outline">{parseCloudApi(record).region}</Badge> },
    { title: '状态', key: 'status', render: (_: unknown, record: CostConfigRule) => parseCloudApi(record).enabled ? <Badge className="bg-green-50 text-green-700 border-green-200">已启用</Badge> : <Badge variant="secondary">已禁用</Badge> },
    {
      title: '操作', key: 'actions', width: 200, render: (_: unknown, record: CostConfigRule) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <div className="flex gap-1 items-center flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => openEditCloudApi(record)}><Pencil className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(record.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            <Button variant="outline" size="sm" onClick={() => handleSyncInventory(record)} disabled={syncingId === record.id}><Server className="h-3 w-3 mr-1" />{syncingId === record.id ? '同步中...' : '同步实例'}</Button>
            <Button variant="outline" size="sm" onClick={() => handleSyncMetrics(record)} disabled={syncingId === record.id}><Activity className="h-3 w-3 mr-1" />{syncingId === record.id ? '同步中...' : '同步指标'}</Button>
          </div>
        </CanRole>
      ),
    },
  ];

  const cmdbLinkColumns: ColumnsType<CostConfigRule> = [
    { title: '配置名称', key: 'name', render: (_: unknown, record: CostConfigRule) => <span className="font-medium">{parseCmdbLink(record).name}</span> },
    { title: 'CMDB 连接', key: 'connectionName', render: (_: unknown, record: CostConfigRule) => <Badge variant="outline">{parseCmdbLink(record).connectionName}</Badge> },
    { title: '状态', key: 'status', render: (_: unknown, record: CostConfigRule) => parseCmdbLink(record).enabled ? <Badge className="bg-green-50 text-green-700 border-green-200">已启用</Badge> : <Badge variant="secondary">已禁用</Badge> },
    {
      title: '操作', key: 'actions', width: 160, render: (_: unknown, record: CostConfigRule) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <div className="flex gap-1 items-center">
            <Button variant="ghost" size="sm" onClick={() => openEditCmdb(record)}><Pencil className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(record.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            <Button variant="outline" size="sm" onClick={() => handleSyncCmdb(record)} disabled={syncingId === record.id}><RefreshCw className={`h-3 w-3 mr-1 ${syncingId === record.id ? 'animate-spin' : ''}`} />{syncingId === record.id ? '同步中...' : '同步数据'}</Button>
          </div>
        </CanRole>
      ),
    },
  ];

  const renderEmpty = (icon: React.ReactNode, text: string) => (
    <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
      <div className="h-10 w-10 mx-auto mb-3 opacity-40">{icon}</div>
      <p className="text-sm">暂无{text}配置</p>
      <p className="text-xs mt-1">点击按钮配置第一个数据源</p>
    </div>
  );

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {projectId ? '当前仅展示所选项目的优化数据源配置' : '当前展示全部项目的优化数据源配置；新增配置前请先选择具体项目'}
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <CardTitle className="flex items-center gap-2"><CloudCog className="h-5 w-5" />云厂商 API</CardTitle>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{cloudApiRules.length} 个配置</Badge>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <Button size="sm" onClick={openCreateCloudApi}><Plus className="mr-1 h-4 w-4" />添加云 API</Button>
            </CanRole>
          </div>
        </CardHeader>
        <CardContent>
          {cloudApiRules.length === 0 ? renderEmpty(<CloudCog className="h-10 w-10" />, '云 API') : (
            <Table columns={cloudApiColumns} dataSource={cloudApiRules} rowKey="id" loading={loading} pagination={false} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <CardTitle className="flex items-center gap-2"><Database className="h-5 w-5" />CMDB 数据源</CardTitle>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{cmdbLinkRules.length} 个配置</Badge>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <Button size="sm" onClick={openCreateCmdb}><Plus className="mr-1 h-4 w-4" />添加 CMDB 链接</Button>
            </CanRole>
          </div>
        </CardHeader>
        <CardContent>
          {cmdbLinkRules.length === 0 ? renderEmpty(<Database className="h-10 w-10" />, 'CMDB 链接') : (
            <Table columns={cmdbLinkColumns} dataSource={cmdbLinkRules} rowKey="id" loading={loading} pagination={false} />
          )}
        </CardContent>
      </Card>

      <Dialog open={cloudApiDialogOpen} onOpenChange={setCloudApiDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editingCloudApiRule ? '编辑云 API 配置' : '添加云 API 配置'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="cloud-api-name">配置名称 <span className="text-destructive">*</span></Label>
              <Input id="cloud-api-name" value={cloudApiConfig.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCloudApiConfig((prev) => ({ ...prev, name: e.target.value }))} placeholder="例如：AWS-生产环境" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloud-api-region">AWS Region <span className="text-destructive">*</span></Label>
              <Select value={cloudApiConfig.region} onValueChange={(v: string) => setCloudApiConfig((prev) => ({ ...prev, region: v }))}>
                <SelectTrigger id="cloud-api-region"><SelectValue placeholder="选择区域" /></SelectTrigger>
                <SelectContent>{AWS_REGIONS.map((r: string) => (<SelectItem key={r} value={r}>{r}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloud-api-accessKey">Access Key ID <span className="text-destructive">*</span></Label>
              <Input id="cloud-api-accessKey" type="password" value={cloudApiConfig.accessKeyId} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCloudApiConfig((prev) => ({ ...prev, accessKeyId: e.target.value }))} placeholder="AKIA..." />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloud-api-secretKey">Secret Access Key <span className="text-destructive">*</span></Label>
              <Input id="cloud-api-secretKey" type="password" value={cloudApiConfig.secretAccessKey} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCloudApiConfig((prev) => ({ ...prev, secretAccessKey: e.target.value }))} placeholder="******" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cloud-api-roleArn">Role ARN（跨账号访问时填写）</Label>
              <Input id="cloud-api-roleArn" value={cloudApiConfig.roleArn} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCloudApiConfig((prev) => ({ ...prev, roleArn: e.target.value }))} placeholder="arn:aws:iam::123456789:role/CostOptimization" />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Label htmlFor="cloud-api-enabled" className="cursor-pointer">启用</Label>
                <Switch id="cloud-api-enabled" checked={cloudApiConfig.enabled} onCheckedChange={(v: boolean) => setCloudApiConfig((prev) => ({ ...prev, enabled: v }))} />
              </div>
            </div>
            {connectionStatus === 'success' && (<div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3"><CheckCircle2 className="h-4 w-4" />连接测试通过</div>)}
            {connectionStatus === 'error' && (<div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"><AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /><div>{errorMessage || '连接测试失败，请检查凭证和区域信息'}</div></div>)}
          </div>
          <DialogFooter>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <div className="flex gap-3">
                <Button variant="outline" onClick={handleTestCloudApi} disabled={testingConnection}>{testingConnection ? '测试中...' : '测试连接'}</Button>
                <Button onClick={handleCloudApiSave} disabled={submitting}>{submitting ? '保存中...' : (editingCloudApiRule ? '更新配置' : '保存配置')}</Button>
              </div>
            </CanRole>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cmdbDialogOpen} onOpenChange={setCmdbDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingCmdbRule ? '编辑 CMDB 链接配置' : '添加 CMDB 链接配置'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="cmdb-name">配置名称 <span className="text-destructive">*</span></Label>
              <Input id="cmdb-name" value={cmdbLinkConfig.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCmdbLinkConfig((prev) => ({ ...prev, name: e.target.value }))} placeholder="例如：CMDB-生产环境" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cmdb-connection">关联 CMDB 连接 <span className="text-destructive">*</span></Label>
              <Select value={cmdbLinkConfig.connectionName} onValueChange={(v: string) => setCmdbLinkConfig((prev) => ({ ...prev, connectionName: v }))}>
                <SelectTrigger id="cmdb-connection"><SelectValue placeholder="选择 CMDB 连接" /></SelectTrigger>
                <SelectContent>
                  {cmdbConnections.length === 0 ? (<SelectItem value="__none__" disabled>暂无可用连接，请先在资产管理中配置 CMDB 连接</SelectItem>) : (cmdbConnections.map((conn: CostConfigRule) => (<SelectItem key={conn.id} value={conn.sourceKey}>{conn.sourceKey}</SelectItem>)))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Label htmlFor="cmdb-syncSpecs" className="cursor-pointer">同步资源规格</Label>
                <Switch id="cmdb-syncSpecs" checked={cmdbLinkConfig.syncSpecs} onCheckedChange={(v: boolean) => setCmdbLinkConfig((prev) => ({ ...prev, syncSpecs: v }))} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Label htmlFor="cmdb-syncMetrics" className="cursor-pointer">同步性能指标</Label>
                <Switch id="cmdb-syncMetrics" checked={cmdbLinkConfig.syncMetrics} onCheckedChange={(v: boolean) => setCmdbLinkConfig((prev) => ({ ...prev, syncMetrics: v }))} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Label htmlFor="cmdb-enabled" className="cursor-pointer">启用</Label>
                <Switch id="cmdb-enabled" checked={cmdbLinkConfig.enabled} onCheckedChange={(v: boolean) => setCmdbLinkConfig((prev) => ({ ...prev, enabled: v }))} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setCmdbDialogOpen(false)}>取消</Button>
                <Button onClick={handleCmdbSave} disabled={submitting}>{submitting ? '保存中...' : (editingCmdbRule ? '更新配置' : '保存配置')}</Button>
              </div>
            </CanRole>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
