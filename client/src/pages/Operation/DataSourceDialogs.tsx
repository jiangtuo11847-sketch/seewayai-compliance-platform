import React, { useState, useEffect } from 'react';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';
import { Save, Plus, Trash2 } from 'lucide-react';
import type { CostConfigRule, DataSourceConnectionConfig, DataSourceFieldMappingItem } from '@shared/api.interface';

interface ConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRule: CostConfigRule | null;
  onSave: (config: DataSourceConnectionConfig) => void;
}

export const ConnectionDialog: React.FC<ConnectionDialogProps> = ({ open, onOpenChange, editingRule, onSave }) => {
  const initialConfig: DataSourceConnectionConfig = editingRule
    ? (JSON.parse(editingRule.targetValue) as DataSourceConnectionConfig)
    : { name: '', baseUrl: '', authType: 'api_key' as const, authCredential: '', requestTimeout: 30, pageSize: 500, enabled: true };
  const [config, setConfig] = useState<DataSourceConnectionConfig>(initialConfig);

  useEffect(() => {
    setConfig(editingRule ? JSON.parse(editingRule.targetValue) : {
      name: '', baseUrl: '', authType: 'api_key', authCredential: '', requestTimeout: 30, pageSize: 500, enabled: true,
    });
  }, [editingRule, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editingRule ? '编辑连接' : '新增连接'}</DialogTitle>
          <DialogDescription>配置第三方系统 API 连接信息</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">名称</label>
            <Input value={config.name} onChange={(e) => setConfig({ ...config, name: e.target.value })} placeholder="如: Zabbix 主服务" />
          </div>
          <div>
            <label className="text-sm font-medium">Base URL</label>
            <Input value={config.baseUrl} onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })} placeholder="https://zabbix.example.com" />
          </div>
          <div>
            <label className="text-sm font-medium">认证方式</label>
            <Select value={config.authType} onValueChange={(v) => setConfig({ ...config, authType: v as DataSourceConnectionConfig['authType'] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="api_key">API Key</SelectItem>
                <SelectItem value="bearer_token">Bearer Token</SelectItem>
                <SelectItem value="basic_auth">Basic Auth</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">认证凭证</label>
            <Input type="password" value={config.authCredential} onChange={(e) => setConfig({ ...config, authCredential: e.target.value })} placeholder="API Key / Token / user:password" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">超时时间(秒)</label>
              <Input type="number" value={config.requestTimeout} onChange={(e) => setConfig({ ...config, requestTimeout: parseInt(e.target.value, 10) })} />
            </div>
            <div>
              <label className="text-sm font-medium">每页条数</label>
              <Input type="number" value={config.pageSize} onChange={(e) => setConfig({ ...config, pageSize: parseInt(e.target.value, 10) })} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={() => onSave(config)} disabled={!config.name || !config.baseUrl}><Save className="size-3 mr-1" />保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

interface MappingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRule: CostConfigRule | null;
  onSave: (mapping: DataSourceFieldMappingItem) => void;
  localFields: string[];
}

export const MappingDialog: React.FC<MappingDialogProps> = ({ open, onOpenChange, editingRule, onSave, localFields }) => {
  const initialMapping: DataSourceFieldMappingItem = editingRule
    ? (JSON.parse(editingRule.targetValue) as DataSourceFieldMappingItem)
    : { localField: '', remoteField: '' };
  const [mapping, setMapping] = useState<DataSourceFieldMappingItem>(initialMapping);

  useEffect(() => {
    setMapping(editingRule ? JSON.parse(editingRule.targetValue) : { localField: '', remoteField: '' });
  }, [editingRule, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editingRule ? '编辑映射' : '新增映射'}</DialogTitle>
          <DialogDescription>配置本地字段与远端字段的对应关系</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">本地字段</label>
            <Select value={mapping.localField} onValueChange={(v) => setMapping({ ...mapping, localField: v })}>
              <SelectTrigger><SelectValue placeholder="选择本地字段" /></SelectTrigger>
              <SelectContent>
                {localFields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">远端字段名</label>
            <Input value={mapping.remoteField} onChange={(e) => setMapping({ ...mapping, remoteField: e.target.value })} placeholder="如: zabbix_host_name" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={() => onSave(mapping)} disabled={!mapping.localField || !mapping.remoteField}><Save className="size-3 mr-1" />保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

interface SyncDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRule: CostConfigRule | null;
  connectionNames: string[];
  onSave: (config: Record<string, unknown>) => void;
}

export const SyncDialog: React.FC<SyncDialogProps> = ({ open, onOpenChange, editingRule, connectionNames, onSave }) => {
  const initialConfig = editingRule
    ? (JSON.parse(editingRule.targetValue) as Record<string, unknown>)
    : { name: '', connectionName: '', apiPath: '', incrementalField: '', filterParams: '', projectMatchField: '', projectMappings: [], conflictStrategy: 'latest_wins' as const, syncCron: '0 2 * * *', enabled: true };
  const [config, setConfig] = useState<Record<string, unknown>>(initialConfig);

  useEffect(() => {
    setConfig(editingRule ? JSON.parse(editingRule.targetValue) : {
      name: '', connectionName: '', apiPath: '', incrementalField: '', filterParams: '', projectMatchField: '', projectMappings: [], conflictStrategy: 'latest_wins', syncCron: '0 2 * * *', enabled: true,
    });
  }, [editingRule, open]);

  type ProjectMapping = { remoteValue: string; projectId: string };
  const projectMappings: ProjectMapping[] = Array.isArray(config.projectMappings) ? config.projectMappings as ProjectMapping[] : [];

  const addProjectMapping = () => setConfig({ ...config, projectMappings: [...projectMappings, { remoteValue: '', projectId: '' }] });
  const updateProjectMapping = (idx: number, field: keyof ProjectMapping, value: string) => {
    const mappings = [...projectMappings];
    mappings[idx] = { ...mappings[idx], [field]: value };
    setConfig({ ...config, projectMappings: mappings });
  };
  const removeProjectMapping = (idx: number) => setConfig({ ...config, projectMappings: projectMappings.filter((_, i) => i !== idx) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingRule ? '编辑同步' : '新增同步'}</DialogTitle>
          <DialogDescription>配置数据同步策略</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">名称</label>
            <Input value={String(config.name ?? '')} onChange={(e) => setConfig({ ...config, name: e.target.value })} placeholder="如: 每日健康指标同步" />
          </div>
          <div>
            <label className="text-sm font-medium">连接配置</label>
            <Select value={String(config.connectionName ?? '')} onValueChange={(v) => setConfig({ ...config, connectionName: v })}>
              <SelectTrigger><SelectValue placeholder="选择连接" /></SelectTrigger>
              <SelectContent>
                {connectionNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">API 路径</label>
            <Input value={String(config.apiPath ?? '')} onChange={(e) => setConfig({ ...config, apiPath: e.target.value })} placeholder="如: api/v1/health" />
          </div>
          <div>
            <label className="text-sm font-medium">增量同步字段</label>
            <Input value={String(config.incrementalField ?? '')} onChange={(e) => setConfig({ ...config, incrementalField: e.target.value })} placeholder="如: updated_at" />
          </div>
          <div>
            <label className="text-sm font-medium">过滤条件</label>
            <Input value={String(config.filterParams ?? '')} onChange={(e) => setConfig({ ...config, filterParams: e.target.value })} placeholder="可选，JSON格式" />
          </div>
          <div>
            <label className="text-sm font-medium">项目关联字段</label>
            <Input value={String(config.projectMatchField ?? '')} onChange={(e) => setConfig({ ...config, projectMatchField: e.target.value })} placeholder="远端用于匹配项目的字段名" />
          </div>
          <div>
            <label className="text-sm font-medium">项目映射规则</label>
            <div className="space-y-2 mt-1">
              {projectMappings.map((m, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input value={m.remoteValue} onChange={(e) => updateProjectMapping(idx, 'remoteValue', e.target.value)} placeholder="远端字段值" className="flex-1" />
                  <span className="text-muted-foreground">→</span>
                  <Input value={m.projectId} onChange={(e) => updateProjectMapping(idx, 'projectId', e.target.value)} placeholder="项目ID" className="flex-1" />
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => removeProjectMapping(idx)}><Trash2 className="size-3" /></Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={addProjectMapping}><Plus className="size-3 mr-1" />添加映射</Button>
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">冲突策略</label>
            <Select value={String(config.conflictStrategy ?? 'latest_wins')} onValueChange={(v) => setConfig({ ...config, conflictStrategy: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="latest_wins">时间戳优先</SelectItem>
                <SelectItem value="remote_first">远端优先</SelectItem>
                <SelectItem value="local_first">本地优先</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">同步频率 (Cron)</label>
            <Input value={String(config.syncCron ?? '')} onChange={(e) => setConfig({ ...config, syncCron: e.target.value })} placeholder="0 2 * * *" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" checked={Boolean(config.enabled)} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} className="rounded" />
            <span className="text-sm">启用同步</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={() => onSave(config)} disabled={!config.name || !config.connectionName || !config.apiPath}><Save className="size-3 mr-1" />保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
