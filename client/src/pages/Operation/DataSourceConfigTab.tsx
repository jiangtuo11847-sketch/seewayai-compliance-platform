import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Badge } from '@client/src/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@client/src/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@client/src/components/ui/table';
import { Plus, Trash2, Settings, TestTube, Download, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@lark-apaas/client-toolkit/logger';
import {
  getDataSourceConfig,
  createDataSourceConfig,
  updateDataSourceConfig,
  deleteDataSourceConfig,
  testDataSourceConnection,
  syncDataSource,
} from '@client/src/api/platform';
import type {
  CostConfigRule,
  DataSourceConnectionConfig,
  DataSourceFieldMappingItem,
  CmdbConnectionDiagnostics,
} from '@shared/api.interface';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { ConnectionDialog, MappingDialog, SyncDialog } from './DataSourceDialogs';
import { CanRole } from '@/lib/auth';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';

type ConfigTab = 'connection' | 'mapping' | 'sync';

interface DataSourceConfigTabProps {
  module: 'health' | 'compliance' | 'alert';
  title: string;
  description: string;
  localFields: string[];
  dimensionMap: Record<string, string>;
}

const MODULE_LABELS: Record<string, string> = {
  health: '健康度',
  compliance: '合规告警',
  alert: '资源告警',
};

const DataSourceConfigTab: React.FC<DataSourceConfigTabProps> = ({
  module, title, description, localFields, dimensionMap,
}) => {
  const { selectedProjectId, selectedProject } = useProjectFilter();
  const [activeTab, setActiveTab] = useState<ConfigTab>('connection');
  const [rules, setRules] = useState<CostConfigRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [connectionDialogOpen, setConnectionDialogOpen] = useState(false);
  const [mappingDialogOpen, setMappingDialogOpen] = useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CostConfigRule | null>(null);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testResult, setTestResult] = useState<{ ruleId: string; success: boolean; message: string; diagnostics?: CmdbConnectionDiagnostics } | null>(null);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDataSourceConfig({ module, projectId: selectedProjectId ?? undefined });
      setRules(res.items);
    } catch (err) {
      logger.error('Failed to fetch datasource config');
      toast.error('加载数据源配置失败');
    } finally {
      setLoading(false);
    }
  }, [module, selectedProjectId]);

  useEffect(() => { fetchRules(); }, [fetchRules]);

  const connectionRules = rules.filter((r) => r.ruleType === `${module}_connection`);
  const mappingRules = rules.filter((r) => r.ruleType === `${module}_field_mapping`);
  const syncRules = rules.filter((r) => r.ruleType === `${module}_sync_config`);

  const handleSaveConnection = async (config: DataSourceConnectionConfig) => {
    if (!selectedProjectId) {
      toast.warning('请先在顶部选择一个具体项目，再配置数据源');
      return;
    }
    try {
      const scopedConfig = { ...config, projectId: selectedProjectId };
      if (editingRule) {
        await updateDataSourceConfig(editingRule.id, { targetValue: JSON.stringify(scopedConfig) });
      } else {
        await createDataSourceConfig({
          ruleType: `${module}_connection`, dimension: dimensionMap.connection,
          sourceKey: config.name, targetValue: JSON.stringify(scopedConfig),
          description: `${MODULE_LABELS[module]}数据源连接配置`,
        });
      }
      toast.success('保存成功');
      setConnectionDialogOpen(false);
      setEditingRule(null);
      fetchRules();
    } catch (err) {
      logger.error('Failed to save datasource connection');
      toast.error('保存失败');
    }
  };

  const handleSaveMapping = async (mapping: DataSourceFieldMappingItem) => {
    if (!selectedProjectId) {
      toast.warning('请先在顶部选择一个具体项目，再配置字段映射');
      return;
    }
    try {
      const scopedMapping = { ...mapping, projectId: selectedProjectId };
      if (editingRule) {
        await updateDataSourceConfig(editingRule.id, { targetValue: JSON.stringify(scopedMapping) });
      } else {
        await createDataSourceConfig({
          ruleType: `${module}_field_mapping`, dimension: dimensionMap.mapping,
          sourceKey: mapping.localField, targetValue: JSON.stringify(scopedMapping),
          description: `${MODULE_LABELS[module]}字段映射`,
        });
      }
      toast.success('保存成功');
      setMappingDialogOpen(false);
      setEditingRule(null);
      fetchRules();
    } catch (err) {
      logger.error('Failed to save datasource mapping');
      toast.error('保存失败');
    }
  };

  const handleSaveSync = async (config: Record<string, unknown>) => {
    if (!selectedProjectId) {
      toast.warning('请先在顶部选择一个具体项目，再配置同步策略');
      return;
    }
    try {
      const scopedConfig = { ...config, projectId: selectedProjectId };
      if (editingRule) {
        await updateDataSourceConfig(editingRule.id, { targetValue: JSON.stringify(scopedConfig) });
      } else {
        await createDataSourceConfig({
          ruleType: `${module}_sync_config`, dimension: dimensionMap.sync,
          sourceKey: (config as { name: string }).name,
          targetValue: JSON.stringify(scopedConfig),
          description: `${MODULE_LABELS[module]}同步配置`,
        });
      }
      toast.success('保存成功');
      setSyncDialogOpen(false);
      setEditingRule(null);
      fetchRules();
    } catch (err) {
      logger.error('Failed to save datasource sync config');
      toast.error('保存失败');
    }
  };

  const handleDelete = async (rule: CostConfigRule) => {
    if (!await showConfirm('确定删除此配置？')) return;
    try {
      await deleteDataSourceConfig(rule.id);
      toast.success('已删除');
      fetchRules();
    } catch (err) {
      logger.error('Failed to delete datasource config');
      toast.error('删除失败');
    }
  };

  const handleTestConnection = async (ruleId: string) => {
    setTesting(true);
    try {
      const res = await testDataSourceConnection(ruleId);
      setTestResult({ ruleId, success: res.success, message: res.message, diagnostics: res.diagnostics });
    } catch {
      setTestResult({ ruleId, success: false, message: '测试失败' });
    } finally {
      setTesting(false);
    }
  };

  const handleSync = async (ruleId: string) => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await syncDataSource(ruleId, module);
      setSyncResult({ success: res.success, message: res.message });
      if (res.success) fetchRules();
    } catch {
      setSyncResult({ success: false, message: '同步失败' });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {selectedProjectId
              ? `当前仅展示「${selectedProject?.projectName ?? selectedProjectId}」的数据源配置`
              : '当前展示全部项目的数据源配置；新增配置前请先选择具体项目'}
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as ConfigTab)} className="gap-4">
        <TabsList>
          <TabsTrigger value="connection">连接配置</TabsTrigger>
          <TabsTrigger value="mapping">字段映射</TabsTrigger>
          <TabsTrigger value="sync">同步策略</TabsTrigger>
        </TabsList>
      </Tabs>

      {activeTab === 'connection' && (
        <ConnectionSection
          rules={connectionRules} loading={loading}
          onAdd={() => { setEditingRule(null); setTestResult(null); setConnectionDialogOpen(true); }}
          onEdit={(r) => { setEditingRule(r); setTestResult(null); setConnectionDialogOpen(true); }}
          onDelete={handleDelete} onTest={handleTestConnection} testing={testing} testResult={testResult}
        />
      )}
      {activeTab === 'mapping' && (
        <MappingSection
          rules={mappingRules} loading={loading}
          onAdd={() => { setEditingRule(null); setMappingDialogOpen(true); }}
          onEdit={(r) => { setEditingRule(r); setMappingDialogOpen(true); }}
          onDelete={handleDelete}
        />
      )}
      {activeTab === 'sync' && (
        <SyncSection
          rules={syncRules} loading={loading}
          onAdd={() => { setEditingRule(null); setSyncResult(null); setSyncDialogOpen(true); }}
          onEdit={(r) => { setEditingRule(r); setSyncResult(null); setSyncDialogOpen(true); }}
          onDelete={handleDelete} onSync={handleSync} syncing={syncing} syncResult={syncResult}
        />
      )}

      {connectionDialogOpen && (
        <ConnectionDialog
          open={connectionDialogOpen} onOpenChange={setConnectionDialogOpen}
          editingRule={editingRule} onSave={handleSaveConnection}
        />
      )}
      {mappingDialogOpen && (
        <MappingDialog
          open={mappingDialogOpen} onOpenChange={setMappingDialogOpen}
          editingRule={editingRule} onSave={handleSaveMapping} localFields={localFields}
        />
      )}
      {syncDialogOpen && (
        <SyncDialog
          open={syncDialogOpen} onOpenChange={setSyncDialogOpen}
          editingRule={editingRule}
          connectionNames={connectionRules.map((r) => r.sourceKey)}
          onSave={handleSaveSync}
        />
      )}
    </div>
  );
};

const ConnectionSection: React.FC<{
  rules: CostConfigRule[]; loading: boolean;
  onAdd: () => void; onEdit: (r: CostConfigRule) => void; onDelete: (r: CostConfigRule) => void;
  onTest: (id: string) => void; testing: boolean; testResult: { ruleId: string; success: boolean; message: string; diagnostics?: CmdbConnectionDiagnostics } | null;
}> = ({ rules, loading, onAdd, onEdit, onDelete, onTest, testing, testResult }) => (
  <div>
    <CanRole roles={['maintainer', 'admin']} fallback={null}>
      <div className="flex justify-end mb-3"><Button size="sm" onClick={onAdd}><Plus className="size-4 mr-1" />新增连接</Button></div>
    </CanRole>
    {loading ? <p className="text-sm text-muted-foreground">加载中...</p> : (
      <Table>
        <TableHeader><TableRow><TableHead>名称</TableHead><TableHead>Base URL</TableHead><TableHead>认证方式</TableHead><TableHead>状态</TableHead><TableHead className="w-[200px]">操作</TableHead></TableRow></TableHeader>
        <TableBody>
          {rules.length === 0 ? (
            <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">暂无连接配置</TableCell></TableRow>
          ) : rules.map((r) => {
            const cfg = JSON.parse(r.targetValue) as DataSourceConnectionConfig;
            return (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{cfg.name}</TableCell>
                <TableCell className="text-xs font-mono">{cfg.baseUrl}</TableCell>
                <TableCell><Badge variant="outline">{cfg.authType}</Badge></TableCell>
                <TableCell>
                  {testResult?.ruleId === r.id
                    ? testResult.success
                      ? <span className="text-green-600 text-sm"><CheckCircle2 className="size-3 inline mr-1" />已连通</span>
                      : <span className="text-red-600 text-sm"><XCircle className="size-3 inline mr-1" />失败</span>
                    : <span className="text-muted-foreground text-sm">未测试</span>}
                </TableCell>
                <TableCell>
                  <CanRole roles={['maintainer', 'admin']} fallback={<span className="text-xs text-muted-foreground">只读</span>}>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onTest(r.id)} disabled={testing}>
                        {testing ? <Loader2 className="size-3 animate-spin mr-1" /> : <TestTube className="size-3 mr-1" />}测试
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onEdit(r)}><Settings className="size-3 mr-1" />编辑</Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs text-red-600" onClick={() => onDelete(r)}><Trash2 className="size-3" /></Button>
                    </div>
                  </CanRole>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    )}
    {testResult && <TestResultPanel result={testResult} />}
  </div>
);

const MappingSection: React.FC<{
  rules: CostConfigRule[]; loading: boolean;
  onAdd: () => void; onEdit: (r: CostConfigRule) => void; onDelete: (r: CostConfigRule) => void;
}> = ({ rules, loading, onAdd, onEdit, onDelete }) => (
  <div>
    <CanRole roles={['maintainer', 'admin']} fallback={null}>
      <div className="flex justify-end mb-3"><Button size="sm" onClick={onAdd}><Plus className="size-4 mr-1" />新增映射</Button></div>
    </CanRole>
    {loading ? <p className="text-sm text-muted-foreground">加载中...</p> : (
      <Table>
        <TableHeader><TableRow><TableHead>本地字段</TableHead><TableHead>远端字段</TableHead><TableHead className="w-[120px]">操作</TableHead></TableRow></TableHeader>
        <TableBody>
          {rules.length === 0 ? (
            <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">暂无映射</TableCell></TableRow>
          ) : rules.map((r) => {
            const m = JSON.parse(r.targetValue) as DataSourceFieldMappingItem;
            return (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-sm">{m.localField}</TableCell>
                <TableCell className="font-mono text-sm">{m.remoteField}</TableCell>
                <TableCell>
                  <CanRole roles={['maintainer', 'admin']} fallback={<span className="text-xs text-muted-foreground">只读</span>}>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onEdit(r)}><Settings className="size-3 mr-1" />编辑</Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs text-red-600" onClick={() => onDelete(r)}><Trash2 className="size-3" /></Button>
                    </div>
                  </CanRole>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    )}
  </div>
);

const SyncSection: React.FC<{
  rules: CostConfigRule[]; loading: boolean;
  onAdd: () => void; onEdit: (r: CostConfigRule) => void; onDelete: (r: CostConfigRule) => void;
  onSync: (id: string) => void; syncing: boolean; syncResult: { success: boolean; message: string } | null;
}> = ({ rules, loading, onAdd, onEdit, onDelete, onSync, syncing, syncResult }) => (
  <div>
    <CanRole roles={['maintainer', 'admin']} fallback={null}>
      <div className="flex justify-end mb-3"><Button size="sm" onClick={onAdd}><Plus className="size-4 mr-1" />新增同步</Button></div>
    </CanRole>
    {loading ? <p className="text-sm text-muted-foreground">加载中...</p> : (
      <Table>
        <TableHeader><TableRow><TableHead>名称</TableHead><TableHead>连接配置</TableHead><TableHead>API路径</TableHead><TableHead>同步频率</TableHead><TableHead>状态</TableHead><TableHead className="w-[200px]">操作</TableHead></TableRow></TableHeader>
        <TableBody>
          {rules.length === 0 ? (
            <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">暂无同步配置</TableCell></TableRow>
          ) : rules.map((r) => {
            const cfg = JSON.parse(r.targetValue) as Record<string, unknown>;
            return (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{(cfg as { name: string }).name}</TableCell>
                <TableCell className="text-sm">{(cfg as { connectionName: string }).connectionName}</TableCell>
                <TableCell className="font-mono text-xs">{(cfg as { apiPath: string }).apiPath}</TableCell>
                <TableCell className="font-mono text-xs">{(cfg as { syncCron: string }).syncCron}</TableCell>
                <TableCell><Badge variant={(cfg as { enabled: boolean }).enabled ? 'default' : 'secondary'}>{(cfg as { enabled: boolean }).enabled ? '已启用' : '已禁用'}</Badge></TableCell>
                <TableCell>
                  <CanRole roles={['maintainer', 'admin']} fallback={<span className="text-xs text-muted-foreground">只读</span>}>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onSync(r.id)} disabled={syncing || !(cfg as { enabled: boolean }).enabled}>
                        {syncing ? <Loader2 className="size-3 animate-spin mr-1" /> : <Download className="size-3 mr-1" />}同步
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onEdit(r)}><Settings className="size-3 mr-1" />编辑</Button>
                      <Button variant="ghost" size="sm" className="h-7 text-xs text-red-600" onClick={() => onDelete(r)}><Trash2 className="size-3" /></Button>
                    </div>
                  </CanRole>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    )}
    {syncResult && <div className={`mt-3 p-2 rounded text-sm ${syncResult.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{syncResult.message}</div>}
  </div>
);

const TestResultPanel: React.FC<{
  result: { ruleId: string; success: boolean; message: string; diagnostics?: CmdbConnectionDiagnostics };
}> = ({ result }) => {
  const diag = result.diagnostics;
  const [expanded, setExpanded] = useState(false);

  if (!diag) {
    return (
      <div className={`mt-3 p-2 rounded text-sm ${result.success ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
        {result.message}
      </div>
    );
  }

  const steps = [
    { label: 'URL 解析', ok: diag.urlValid, error: diag.urlError },
    { label: 'DNS 解析', ok: diag.dnsResolved, error: diag.dnsError },
    { label: 'TCP 连接', ok: diag.tcpConnected, error: diag.tcpError },
    { label: 'TLS 握手', ok: diag.tlsHandshake, skip: !diag.tlsHandshake && !diag.tcpConnected && !diag.httpRequestSent && diag.dnsResolved, error: diag.tlsError },
    { label: '认证配置', ok: diag.authHeaderSet, warn: !diag.authHeaderSet },
    { label: 'HTTP 请求', ok: diag.httpRequestSent, error: diag.httpError },
    { label: '响应解析', ok: diag.responseParsed, error: diag.responseError },
  ];

  return (
    <div className={`mt-3 rounded border ${result.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
      <div className={`px-3 py-2 text-sm font-medium flex items-center justify-between ${result.success ? 'text-green-700' : 'text-red-700'}`}>
        <span>{result.success ? <CheckCircle2 className="size-4 inline mr-1" /> : <XCircle className="size-4 inline mr-1" />}{result.message}</span>
        {diag.responseTimeMs !== undefined && <span className="text-xs font-normal opacity-70">耗时 {diag.responseTimeMs}ms</span>}
      </div>
      <button className="w-full px-3 py-1 text-xs text-left text-muted-foreground hover:text-foreground border-t flex items-center gap-1" onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起' : '展开'}诊断详情
      </button>
      {expanded && (
        <div className="px-3 py-2 border-t space-y-1.5">
          {steps.map((step) => {
            if (step.skip) return null;
            return (
              <div key={step.label} className="flex items-start gap-2 text-xs">
                <span className={`mt-0.5 shrink-0 ${step.ok ? 'text-green-600' : step.warn ? 'text-amber-500' : step.error ? 'text-red-600' : 'text-muted-foreground'}`}>
                  {step.ok ? <CheckCircle2 className="size-3" /> : step.warn ? <span className="inline-block size-3 rounded-full bg-amber-400" /> : <XCircle className="size-3" />}
                </span>
                <div className="flex-1">
                  <span className={step.ok ? 'text-green-700' : step.warn ? 'text-amber-700' : step.error ? 'text-red-700' : 'text-muted-foreground'}>
                    {step.label}
                  </span>
                  {step.ok && <span className="ml-1 text-muted-foreground">OK</span>}
                  {step.warn && <span className="ml-1 text-amber-600">未配置</span>}
                  {step.error && <span className="ml-1 text-red-600">{step.error}</span>}
                </div>
              </div>
            );
          })}
          {diag.httpStatus && <div className="text-xs text-muted-foreground pt-1 border-t">HTTP Status: {diag.httpStatus} {diag.httpStatusText}</div>}
          {diag.suggestions && diag.suggestions.length > 0 && (
            <div className="pt-1.5 border-t space-y-1">
              <div className="text-xs font-medium text-foreground">建议操作:</div>
              {diag.suggestions.map((s: string, i: number) => (
                <div key={i} className="text-xs text-muted-foreground flex items-start gap-1">
                  <span className="shrink-0 mt-0.5">•</span><span>{s}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default DataSourceConfigTab;
