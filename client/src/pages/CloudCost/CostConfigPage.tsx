import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  getConfigRules,
  createConfigRule,
  updateConfigRule,
  deleteConfigRule,
  testStorageConnection,
  syncBillsFromStorage,
} from '@client/src/api/cloud-cost';
import type { CostConfigRule, StorageSyncConfig, StorageProvider } from '@shared/api.interface';
import OptimizationDataSourceTab from './OptimizationDataSourceTab';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { ColumnsType } from 'antd/es/table';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { Switch } from '@client/src/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@client/src/components/ui/dialog';
import { Plus, Pencil, Trash2, CloudCog, CheckCircle2, AlertCircle } from 'lucide-react';
import { CanRole } from '@/lib/auth';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { toast } from 'sonner';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';

type RuleType = 'account_mapping' | 'tag_mapping' | 'storage_sync' | 'optimization_datasource';
type Dimension = 'belong_company' | 'cost_center' | 'cloud_asset' | 'hardware_asset' | 'platform_health' | 'compliance_alert' | 'resource_alert';

const DIMENSION_LABELS: Record<Dimension, string> = {
  belong_company: '所属公司',
  cost_center: '成本中心',
  cloud_asset: '云资产',
  hardware_asset: '硬件资产',
  platform_health: '平台健康度',
  compliance_alert: '合规告警',
  resource_alert: '资源告警',
};

const SECTION_CONFIG: { key: RuleType; title: string }[] = [
  { key: 'account_mapping', title: '账号映射' },
  { key: 'tag_mapping', title: '标签映射' },
  { key: 'storage_sync', title: '对象存储同步' },
  { key: 'optimization_datasource', title: '优化数据源' },
];

const PROVIDER_LABELS: Record<StorageProvider, string> = {
  aws_s3: 'AWS S3',
  volcengine_tos: '火山引擎 TOS',
};

const AWS_REGIONS = [
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'eu-west-1', 'eu-central-1', 'ap-northeast-1', 'ap-northeast-2',
  'ap-southeast-1', 'ap-southeast-2', 'ap-south-1',
  'cn-north-1', 'cn-northwest-1',
];

const VOLCENGINE_REGIONS = [
  'cn-beijing', 'cn-guangzhou', 'cn-shanghai',
  'cn-nanjing', 'cn-chengdu', 'cn-hongkong',
];

interface MappingFormState {
  sourceKey: string;
  dimension: Dimension;
  targetValue: string;
  description: string;
}

const EMPTY_MAPPING_FORM: MappingFormState = {
  sourceKey: '',
  dimension: 'belong_company',
  targetValue: '',
  description: '',
};

const EMPTY_STORAGE_CONFIG: StorageSyncConfig = {
  name: '',
  projectId: '',
  provider: 'aws_s3',
  bucketName: '',
  region: '',
  accessKeyId: '',
  secretAccessKey: '',
  roleArn: '',
  endpoint: '',
  filePathPrefix: '',
  schedule: '0 9 * * *',
  enabled: true,
};

const parseJsonObject = (raw?: string): Record<string, unknown> | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
};

const parseStorageConfig = (rule: CostConfigRule | undefined): StorageSyncConfig => {
  if (!rule) return EMPTY_STORAGE_CONFIG;
  const targetMeta = parseJsonObject(rule.targetValue);
  const descriptionConfig = parseJsonObject(rule.description);
  const merged = {
    ...EMPTY_STORAGE_CONFIG,
    ...(targetMeta ?? {}),
    ...(descriptionConfig ?? {}),
  };
  if (merged.bucketName || merged.projectId || merged.name) {
    return merged as StorageSyncConfig;
  }
  return { ...EMPTY_STORAGE_CONFIG, bucketName: rule.sourceKey, region: rule.targetValue };
};

export default function CostConfigPage() {
  const { userProjects, selectedProjectId } = useProjectFilter();
  const [activeTab, setActiveTab] = useState<RuleType>('account_mapping');
  const [rules, setRules] = useState<CostConfigRule[]>([]);
  const [loading, setLoading] = useState(false);

  const [mappingDialogOpen, setMappingDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CostConfigRule | null>(null);
  const [mappingForm, setMappingForm] = useState<MappingFormState>(EMPTY_MAPPING_FORM);

  const [s3DialogOpen, setS3DialogOpen] = useState(false);
  const [editingSyncRule, setEditingSyncRule] = useState<CostConfigRule | null>(null);
  const [storageConfig, setStorageConfig] = useState<StorageSyncConfig>(EMPTY_STORAGE_CONFIG);

  const [submitting, setSubmitting] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [syncingBills, setSyncingBills] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getConfigRules({
        projectId: activeTab === 'storage_sync' ? selectedProjectId ?? undefined : undefined,
      });
      setRules(res.items || []);
    } catch (err) {
      logger.error('Failed to fetch config rules', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedProjectId]);

  useEffect(() => { fetchRules(); }, [fetchRules]);

  const filteredRules = rules.filter((r) => r.ruleType === activeTab);
  const allSyncRules = rules.filter((r) => r.ruleType === 'storage_sync');

  const syncRules = useMemo(() => {
    if (!selectedProjectId) return allSyncRules;
    return allSyncRules.filter((r) => {
      const cfg = parseStorageConfig(r);
      return cfg.projectId === selectedProjectId;
    });
  }, [allSyncRules, selectedProjectId]);

  const projectNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of userProjects) {
      map[p.projectId] = p.projectName;
    }
    return map;
  }, [userProjects]);

  const openCreateMappingDialog = () => {
    setEditingRule(null);
    setMappingForm(EMPTY_MAPPING_FORM);
    setMappingDialogOpen(true);
  };

  const openEditMappingDialog = (rule: CostConfigRule) => {
    setEditingRule(rule);
    setMappingForm({
      sourceKey: rule.sourceKey,
      dimension: rule.dimension as Dimension,
      targetValue: rule.targetValue,
      description: rule.description,
    });
    setMappingDialogOpen(true);
  };

  const openCreateSyncDialog = () => {
    setEditingSyncRule(null);
    setStorageConfig({
      ...EMPTY_STORAGE_CONFIG,
      projectId: selectedProjectId || '',
    });
    setConnectionStatus('idle');
    setErrorMessage('');
    setS3DialogOpen(true);
  };

  const openEditSyncDialog = (rule: CostConfigRule) => {
    setEditingSyncRule(rule);
    setStorageConfig(parseStorageConfig(rule));
    setConnectionStatus('idle');
    setErrorMessage('');
    setS3DialogOpen(true);
  };

  const handleMappingSubmit = async () => {
    if (!mappingForm.sourceKey || !mappingForm.targetValue) {
      toast.warning('请填写必填项');
      return;
    }
    setSubmitting(true);
    try {
      if (editingRule) {
        await updateConfigRule(editingRule.id, {
          ruleType: editingRule.ruleType,
          dimension: mappingForm.dimension,
          sourceKey: mappingForm.sourceKey,
          targetValue: mappingForm.targetValue,
          description: mappingForm.description,
        });
        toast.success('更新成功');
      } else {
        await createConfigRule({
          ruleType: activeTab,
          dimension: mappingForm.dimension,
          sourceKey: mappingForm.sourceKey,
          targetValue: mappingForm.targetValue,
          description: mappingForm.description,
        });
        toast.success('创建成功');
      }
      setMappingDialogOpen(false);
      fetchRules();
    } catch (err) {
      logger.error('Failed to save config rule', err);
      toast.error('保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStorageSave = async () => {
    if (!storageConfig.name.trim()) {
      toast.warning('请填写配置名称');
      return;
    }
    if (!storageConfig.projectId) {
      toast.warning('请选择关联项目');
      return;
    }
    if (!storageConfig.bucketName || !storageConfig.accessKeyId || !storageConfig.secretAccessKey) {
      toast.warning('请填写Bucket名称、Access Key ID和Secret Access Key');
      return;
    }
    if (storageConfig.provider === 'volcengine_tos' && !storageConfig.endpoint) {
      toast.warning('火山引擎 TOS 需要填写 Endpoint');
      return;
    }
    setSubmitting(true);
    try {
      const normalizedConfig: StorageSyncConfig = {
        ...storageConfig,
        name: storageConfig.name.trim(),
        bucketName: storageConfig.bucketName.trim(),
        projectId: storageConfig.projectId,
        region: storageConfig.region,
      };
      const payload = {
        ruleType: 'storage_sync' as const,
        dimension: 'belong_company' as const,
        sourceKey: normalizedConfig.bucketName,
        targetValue: JSON.stringify({
          projectId: normalizedConfig.projectId,
          name: normalizedConfig.name,
          provider: normalizedConfig.provider,
          bucketName: normalizedConfig.bucketName,
          region: normalizedConfig.region,
        }),
        description: JSON.stringify(normalizedConfig),
      };
      if (editingSyncRule) {
        await updateConfigRule(editingSyncRule.id, payload);
        toast.success('同步配置更新成功');
      } else {
        await createConfigRule(payload);
        toast.success('同步配置创建成功');
      }
      setS3DialogOpen(false);
      fetchRules();
    } catch (err) {
      logger.error('Failed to save storage config', err);
      toast.error('保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteConfigRule(id);
      toast.success('删除成功');
      fetchRules();
    } catch (err) {
      logger.error('Failed to delete config rule', err);
      toast.error('删除失败');
    }
  };

  const handleTestConnection = async () => {
    if (!storageConfig.bucketName || !storageConfig.accessKeyId || !storageConfig.secretAccessKey) {
      toast.warning('请先填写Bucket名称和凭证信息');
      return;
    }
    if (storageConfig.provider === 'volcengine_tos' && !storageConfig.endpoint) {
      toast.warning('火山引擎 TOS 需要填写 Endpoint');
      return;
    }
    setTestingConnection(true);
    setConnectionStatus('idle');
    setErrorMessage('');
    try {
      const result = await testStorageConnection(storageConfig, editingSyncRule?.id);
      setConnectionStatus('success');
      if (result.suggestedRegion) {
        setStorageConfig(prev => ({ ...prev, region: result.suggestedRegion! }));
        toast.success(`连接成功，已自动修正区域为 ${result.suggestedRegion}`);
      } else {
        toast.success('连接测试成功，可以访问指定Bucket');
      }
    } catch (err: unknown) {
      setConnectionStatus('error');
      const serverMsg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      const msg = serverMsg || '连接测试失败，请检查凭证和Bucket名称';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleManualSync = async () => {
    if (!storageConfig.projectId) {
      toast.warning('请选择关联项目');
      return;
    }
    setSyncingBills(true);
    try {
      const result = await syncBillsFromStorage(storageConfig.projectId);
      const detail = result.details?.find((item) => item.bucket === storageConfig.bucketName);
      if (detail?.error) {
        toast.error(`同步失败：${detail.error}`);
        return;
      }
      if ((detail?.synced ?? result.synced) > 0) {
        toast.success(`同步完成，导入 ${detail?.synced ?? result.synced} 条账单`);
      } else {
        toast.warning('同步完成，但没有导入账单。请检查 Bucket 前缀、文件格式和账单表头');
      }
    } catch (err) {
      logger.error('Failed to sync bills from storage', err);
      const serverMsg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(serverMsg || '同步失败');
    } finally {
      setSyncingBills(false);
    }
  };

  const handleProviderChange = (provider: StorageProvider) => {
    setStorageConfig(prev => ({
      ...prev,
      provider,
      region: '',
      roleArn: '',
      endpoint: provider === 'volcengine_tos' ? 'tos-cn-beijing.volces.com' : '',
    }));
    setConnectionStatus('idle');
    setErrorMessage('');
  };

  const mappingColumns: ColumnsType<CostConfigRule> = [
    { title: '源键值', dataIndex: 'sourceKey', key: 'sourceKey' },
    {
      title: '映射维度',
      dataIndex: 'dimension',
      key: 'dimension',
      render: (dim: Dimension) => (
        <Badge variant="outline">{DIMENSION_LABELS[dim]}</Badge>
      ),
    },
    { title: '目标值', dataIndex: 'targetValue', key: 'targetValue' },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: CostConfigRule) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => openEditMappingDialog(record)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(record.id)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </CanRole>
      ),
    },
  ];

  const syncColumns: ColumnsType<CostConfigRule> = [
    {
      title: '配置名称',
      key: 'name',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        return <span className="font-medium">{cfg.name || cfg.bucketName}</span>;
      },
    },
    {
      title: '云厂商',
      key: 'provider',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
            {PROVIDER_LABELS[cfg.provider] || cfg.provider}
          </Badge>
        );
      },
    },
    {
      title: '关联项目',
      key: 'project',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        const pName = projectNameMap[cfg.projectId];
        return pName
          ? <Badge variant="outline">{pName}</Badge>
          : <span className="text-muted-foreground">-</span>;
      },
    },
    {
      title: 'Bucket',
      dataIndex: 'sourceKey',
      key: 'sourceKey',
    },
    {
      title: '区域',
      key: 'targetValue',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        return <Badge variant="outline">{cfg.region || record.targetValue}</Badge>;
      },
    },
    {
      title: '路径前缀',
      key: 'prefix',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        return <span className="text-muted-foreground">{cfg.filePathPrefix || '/'}</span>;
      },
    },
    {
      title: '状态',
      key: 'status',
      render: (_: unknown, record: CostConfigRule) => {
        const cfg = parseStorageConfig(record);
        return cfg.enabled
          ? <Badge className="bg-green-50 text-green-700 border-green-200">已启用</Badge>
          : <Badge variant="secondary">已禁用</Badge>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: CostConfigRule) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => openEditSyncDialog(record)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(record.id)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </CanRole>
      ),
    },
  ];

  const regions = storageConfig.provider === 'volcengine_tos' ? VOLCENGINE_REGIONS : AWS_REGIONS;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">成本配置管理</h1>
        <p className="text-muted-foreground mt-1">
          配置账号/标签映射到组织树和财务树，以及对象存储自动同步
        </p>
      </div>

      <div className="flex gap-2">
        {SECTION_CONFIG.map(({ key, title }) => (
          <Button
            key={key}
            variant={activeTab === key ? 'default' : 'outline'}
            onClick={() => setActiveTab(key)}
          >
            {title}
          </Button>
        ))}
      </div>

      {activeTab === 'optimization_datasource' ? (
        <OptimizationDataSourceTab projectId={selectedProjectId} projectNameMap={projectNameMap} />
      ) : activeTab === 'storage_sync' ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
            <CardTitle className="flex items-center gap-2">
              <CloudCog className="h-5 w-5" />
              对象存储账单自动同步
            </CardTitle>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                {syncRules.length} 个配置
              </Badge>
              <CanRole roles={['maintainer', 'admin']} fallback={null}>
                <Button size="sm" onClick={openCreateSyncDialog}>
                  <Plus className="mr-1 h-4 w-4" />
                  添加同步源
                </Button>
              </CanRole>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              支持 AWS S3 和火山引擎 TOS 数据源，每个同步源关联一个项目。系统将每日 09:00 自动从所有已启用的 Bucket 拉取 CSV/Parquet 格式账单文件并导入数据库。
            </p>
            {selectedProjectId && (
              <div className="mb-4 text-sm bg-muted/50 rounded-md px-3 py-2">
                当前筛选：{projectNameMap[selectedProjectId] || selectedProjectId} 下的同步源（选择"全部项目"查看所有）
              </div>
            )}
            {syncRules.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
                <CloudCog className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm">暂无同步配置</p>
                <p className="text-xs mt-1">点击「添加同步源」配置第一个对象存储数据源</p>
              </div>
            ) : (
              <Table
                columns={syncColumns}
                dataSource={syncRules}
                rowKey="id"
                loading={loading}
                pagination={false}
              />
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
            <CardTitle>{SECTION_CONFIG.find((s) => s.key === activeTab)?.title}</CardTitle>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <Button size="sm" onClick={openCreateMappingDialog}>
                <Plus className="mr-1 h-4 w-4" />
                添加规则
              </Button>
            </CanRole>
          </CardHeader>
          <CardContent>
            <Table
              columns={mappingColumns}
              dataSource={filteredRules}
              rowKey="id"
              loading={loading}
              pagination={false}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={mappingDialogOpen} onOpenChange={setMappingDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingRule ? '编辑规则' : '新建规则'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>源键值 <span className="text-destructive">*</span></Label>
              <Input
                value={mappingForm.sourceKey}
                onChange={(e) => setMappingForm((prev) => ({ ...prev, sourceKey: e.target.value }))}
                placeholder={activeTab === 'account_mapping' ? '请输入账号ID' : activeTab === 'tag_mapping' ? '请输入标签键' : '请输入源键值'}
              />
            </div>
            <div className="space-y-2">
              <Label>映射维度 <span className="text-destructive">*</span></Label>
              <Select
                value={mappingForm.dimension}
                onValueChange={(v) => setMappingForm((prev) => ({ ...prev, dimension: v as Dimension }))}
              >
                <SelectTrigger><SelectValue placeholder="选择映射维度" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="belong_company">所属公司</SelectItem>
                  <SelectItem value="cost_center">成本中心</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>目标值 <span className="text-destructive">*</span></Label>
              <Input
                value={mappingForm.targetValue}
                onChange={(e) => setMappingForm((prev) => ({ ...prev, targetValue: e.target.value }))}
                placeholder="请输入目标值"
              />
            </div>
            <div className="space-y-2">
              <Label>描述</Label>
              <Input
                value={mappingForm.description}
                onChange={(e) => setMappingForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="可选，添加描述信息"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMappingDialogOpen(false)}>取消</Button>
            <Button onClick={handleMappingSubmit} disabled={submitting}>
              {submitting ? '保存中...' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={s3DialogOpen} onOpenChange={setS3DialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingSyncRule ? '编辑同步配置' : '添加同步源'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="sync-name">配置名称 <span className="text-destructive">*</span></Label>
                <Input
                  id="sync-name"
                  value={storageConfig.name}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="例如：四维图新-AWS北京区"
                />
                <p className="text-xs text-muted-foreground">为同步源起一个便于识别的名称</p>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="sync-provider">云厂商 <span className="text-destructive">*</span></Label>
                <Select
                  value={storageConfig.provider}
                  onValueChange={(v) => handleProviderChange(v as StorageProvider)}
                >
                  <SelectTrigger id="sync-provider"><SelectValue placeholder="选择云厂商" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aws_s3">AWS S3</SelectItem>
                    <SelectItem value="volcengine_tos">火山引擎 TOS</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">选择账单文件存储的对象存储服务提供商</p>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="sync-project">关联项目 <span className="text-destructive">*</span></Label>
                <Select
                  value={storageConfig.projectId}
                  onValueChange={(v) => setStorageConfig((prev) => ({ ...prev, projectId: v }))}
                >
                  <SelectTrigger id="sync-project"><SelectValue placeholder="选择关联项目" /></SelectTrigger>
                  <SelectContent>
                    {userProjects.map((p) => (
                      <SelectItem key={p.projectId} value={p.projectId}>{p.projectName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">同步的账单数据将归属到所选项目</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sync-bucket">
                  {storageConfig.provider === 'volcengine_tos' ? 'TOS Bucket 名称' : 'S3 Bucket 名称'} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="sync-bucket"
                  value={storageConfig.bucketName}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, bucketName: e.target.value }))}
                  placeholder={storageConfig.provider === 'volcengine_tos' ? '例如：my-billing-bucket' : '例如：my-company-aws-bills'}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sync-region">
                  {storageConfig.provider === 'volcengine_tos' ? 'TOS Region' : 'AWS Region'} <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={storageConfig.region}
                  onValueChange={(v) => setStorageConfig((prev) => ({ ...prev, region: v }))}
                >
                  <SelectTrigger id="sync-region"><SelectValue placeholder="选择区域" /></SelectTrigger>
                  <SelectContent>
                    {regions.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {storageConfig.provider === 'volcengine_tos' && (
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="sync-endpoint">Endpoint <span className="text-destructive">*</span></Label>
                  <Input
                    id="sync-endpoint"
                    value={storageConfig.endpoint}
                    onChange={(e) => setStorageConfig((prev) => ({ ...prev, endpoint: e.target.value }))}
                    placeholder="例如：tos-cn-beijing.volces.com"
                  />
                  <p className="text-xs text-muted-foreground">
                    火山引擎 TOS 的访问域名，格式为 tos-cn-&#123;region&#125;.volces.com
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="sync-accessKey">Access Key ID <span className="text-destructive">*</span></Label>
                <Input
                  id="sync-accessKey"
                  type="password"
                  value={storageConfig.accessKeyId}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, accessKeyId: e.target.value }))}
                  placeholder={storageConfig.provider === 'volcengine_tos' ? 'AKLT...' : 'AKIA...'}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sync-secretKey">Secret Access Key <span className="text-destructive">*</span></Label>
                <Input
                  id="sync-secretKey"
                  type="password"
                  value={storageConfig.secretAccessKey}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, secretAccessKey: e.target.value }))}
                  placeholder="******"
                />
              </div>

              {storageConfig.provider === 'aws_s3' && (
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="sync-roleArn">Role ARN（跨账号访问时填写）</Label>
                  <Input
                    id="sync-roleArn"
                    value={storageConfig.roleArn}
                    onChange={(e) => setStorageConfig((prev) => ({ ...prev, roleArn: e.target.value }))}
                    placeholder="arn:aws-cn:iam::207978965382:role/Cost"
                  />
                  <p className="text-xs text-muted-foreground">留空则直接使用 AKSK 访问；跨账号场景填写目标账号的 Role ARN，系统将自动 AssumeRole</p>
                </div>
              )}

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="sync-prefix">文件路径前缀（可选）</Label>
                <Input
                  id="sync-prefix"
                  value={storageConfig.filePathPrefix}
                  onChange={(e) => setStorageConfig((prev) => ({ ...prev, filePathPrefix: e.target.value }))}
                  placeholder="例如：bills/2026/  或  cost-reports/monthly/"
                />
                <p className="text-xs text-muted-foreground">留空则扫描Bucket根目录，支持按前缀过滤特定目录</p>
              </div>

              <div className="flex items-center justify-between md:col-span-2">
                <div className="flex items-center gap-3">
                  <Label htmlFor="sync-enabled" className="cursor-pointer">启用自动同步</Label>
                  <Switch
                    id="sync-enabled"
                    checked={storageConfig.enabled}
                    onCheckedChange={(v) => setStorageConfig((prev) => ({ ...prev, enabled: v }))}
                  />
                </div>
                <div className="text-sm text-muted-foreground">
                  同步周期：每日 09:00
                </div>
              </div>
            </div>

            {connectionStatus === 'success' && (
              <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">
                <CheckCircle2 className="h-4 w-4" />
                连接测试通过，Bucket 可正常访问
              </div>
            )}
            {connectionStatus === 'error' && (
              <div className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <div>{errorMessage || '连接测试失败，请检查凭证和Bucket名称是否正确'}</div>
              </div>
            )}
          </div>
          <DialogFooter>
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={handleTestConnection}
                  disabled={testingConnection}
                >
                  {testingConnection ? '测试中...' : '测试连接'}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleManualSync}
                  disabled={syncingBills}
                >
                  {syncingBills ? '同步中...' : '立即同步'}
                </Button>
                <Button onClick={handleStorageSave} disabled={submitting}>
                  {submitting ? '保存中...' : (editingSyncRule ? '更新配置' : '保存配置')}
                </Button>
              </div>
            </CanRole>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
