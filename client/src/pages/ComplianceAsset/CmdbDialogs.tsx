import React, { useState, useEffect } from 'react';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';
import { Textarea } from '@client/src/components/ui/textarea';
import { Save, Plus, Trash2, Wand2 } from 'lucide-react';
import type { CostConfigRule, CmdbConnectionConfig, CmdbFieldMappingItem, CmdbSyncConfig } from '@shared/api.interface';

interface ConnectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRule: CostConfigRule | null;
  onSave: (config: CmdbConnectionConfig) => void;
}

export const ConnectionDialog: React.FC<ConnectionDialogProps> = ({ open, onOpenChange, editingRule, onSave }) => {
  const initialConfig = editingRule ? (JSON.parse(editingRule.targetValue) as CmdbConnectionConfig) : {
    name: '', baseUrl: '', authType: 'api_key' as const, authCredential: '', requestTimeout: 30, pageSize: 500, enabled: true,
  };
  const [config, setConfig] = useState<CmdbConnectionConfig>(initialConfig);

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
          <DialogDescription>配置 CMDB API 连接信息</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">名称</label>
            <Input value={config.name} onChange={(e) => setConfig({ ...config, name: e.target.value })} placeholder="如: 主CMDB" />
          </div>
          <div>
            <label className="text-sm font-medium">Base URL</label>
            <Input value={config.baseUrl} onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })} placeholder="https://cmdb.example.com" />
          </div>
          <div>
            <label className="text-sm font-medium">认证方式</label>
            <Select value={config.authType} onValueChange={(v) => setConfig({ ...config, authType: v as CmdbConnectionConfig['authType'] })}>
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
  onSave: (mapping: CmdbFieldMappingItem & { assetType: 'cloud' | 'hardware' }) => void;
  onSaveMany?: (mappings: Array<CmdbFieldMappingItem & { assetType: 'cloud' | 'hardware' }>) => void;
}

export const MappingDialog: React.FC<MappingDialogProps> = ({ open, onOpenChange, editingRule, onSave, onSaveMany }) => {
  const initialMapping = editingRule ? {
    ...(JSON.parse(editingRule.targetValue) as CmdbFieldMappingItem),
    assetType: editingRule.dimension === 'cloud_asset' ? 'cloud' as const : 'hardware' as const,
  } : { localField: '', cmdbField: '', assetType: 'cloud' as const };
  const [mapping, setMapping] = useState<CmdbFieldMappingItem & { assetType: 'cloud' | 'hardware' }>(initialMapping);
  const [bulkText, setBulkText] = useState('');

  useEffect(() => {
    setMapping(editingRule ? {
      ...(JSON.parse(editingRule.targetValue) as CmdbFieldMappingItem),
      assetType: editingRule.dimension === 'cloud_asset' ? 'cloud' : 'hardware',
    } : { localField: '', cmdbField: '', assetType: 'cloud' });
  }, [editingRule, open]);

  const cloudFields = [
    'resourceId', 'resourceName', 'type', 'vendor', 'accountId', 'sourceSystem', 'externalId',
    'lifecycleStage', 'lastDiscoveredAt', 'lastActiveAt', 'region', 'availabilityZone', 'vpcId',
    'subnetId', 'privateIp', 'publicIp', 'instanceSpec', 'businessSystem', 'department', 'maintainer',
    'supplierName', 'supplierContact', 'belongCompany', 'costCenter', 'billingAccountId', 'budgetCode',
    'contractName', 'contractNo', 'contractExpireDate', 'certificateName', 'certificateNo',
    'certificateExpireDate', 'licenseName', 'licenseNo', 'licenseExpireDate', 'maintenanceVendor',
    'maintenanceLevel', 'maintenanceExpireDate', 'riskLevel', 'riskReason', 'isSensitive',
    'dataCategory', 'dataPurpose', 'isCrossBorder', 'isExternallyShared', 'complianceTags', 'status',
  ];
  const hardwareFields = [
    'assetCode', 'assetName', 'type', 'sourceSystem', 'externalId', 'lifecycleStage',
    'lastDiscoveredAt', 'lastActiveAt', 'location', 'manufacturer', 'model', 'serialNumber',
    'businessSystem', 'department', 'maintainer', 'supplierName', 'supplierContact',
    'contractName', 'contractNo', 'contractExpireDate', 'certificateName', 'certificateNo',
    'certificateExpireDate', 'licenseName', 'licenseNo', 'licenseExpireDate', 'maintenanceVendor',
    'maintenanceLevel', 'riskLevel', 'riskReason', 'isSensitive', 'dataCategory', 'complianceTags',
    'purchaseDate', 'maintenanceExpireDate', 'status',
  ];
  const localFields = mapping.assetType === 'cloud' ? cloudFields : hardwareFields;
  const coreTemplates: Record<'cloud' | 'hardware', Array<CmdbFieldMappingItem & { assetType: 'cloud' | 'hardware' }>> = {
    cloud: [
      { assetType: 'cloud', localField: 'resourceId', cmdbField: 'resource_id' },
      { assetType: 'cloud', localField: 'resourceName', cmdbField: 'resource_name' },
      { assetType: 'cloud', localField: 'type', cmdbField: 'resource_type' },
      { assetType: 'cloud', localField: 'vendor', cmdbField: 'cloud_provider' },
      { assetType: 'cloud', localField: 'accountId', cmdbField: 'account_id' },
      { assetType: 'cloud', localField: 'region', cmdbField: 'region' },
      { assetType: 'cloud', localField: 'businessSystem', cmdbField: 'business_system' },
      { assetType: 'cloud', localField: 'department', cmdbField: 'department' },
      { assetType: 'cloud', localField: 'maintainer', cmdbField: 'owner' },
      { assetType: 'cloud', localField: 'status', cmdbField: 'status' },
    ],
    hardware: [
      { assetType: 'hardware', localField: 'assetCode', cmdbField: 'asset_code' },
      { assetType: 'hardware', localField: 'assetName', cmdbField: 'asset_name' },
      { assetType: 'hardware', localField: 'type', cmdbField: 'asset_type' },
      { assetType: 'hardware', localField: 'location', cmdbField: 'location' },
      { assetType: 'hardware', localField: 'manufacturer', cmdbField: 'manufacturer' },
      { assetType: 'hardware', localField: 'model', cmdbField: 'model' },
      { assetType: 'hardware', localField: 'serialNumber', cmdbField: 'serial_number' },
      { assetType: 'hardware', localField: 'businessSystem', cmdbField: 'business_system' },
      { assetType: 'hardware', localField: 'department', cmdbField: 'department' },
      { assetType: 'hardware', localField: 'maintainer', cmdbField: 'owner' },
      { assetType: 'hardware', localField: 'status', cmdbField: 'status' },
    ],
  };

  const parseBulkMappings = () => bulkText
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [localField, cmdbField] = line.split(/[,，\t=]/).map((item) => item.trim());
      return { assetType: mapping.assetType, localField, cmdbField };
    })
    .filter((item) => item.localField && item.cmdbField);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingRule ? '编辑映射' : '新增映射'}</DialogTitle>
          <DialogDescription>只需要配置关键字段；其他字段同步时会按常见 CMDB 字段名自动识别</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!editingRule && (
            <div className="rounded-md border bg-muted/30 p-3">
              <div className="mb-2 text-sm font-medium">快速配置</div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => onSaveMany?.(coreTemplates[mapping.assetType])}>
                  <Wand2 className="mr-1 size-3" />保存核心字段模板
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkText(coreTemplates[mapping.assetType].map((item) => `${item.localField},${item.cmdbField}`).join('\n'))}
                >
                  填入模板到批量区
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                云资产只强依赖 resourceId，硬件资产只强依赖 assetCode；名称、类型、负责人等字段可自动识别或后续补充。
              </p>
            </div>
          )}
          <div>
            <label className="text-sm font-medium">资产类型</label>
            <Select value={mapping.assetType} onValueChange={(v) => setMapping({ ...mapping, assetType: v as 'cloud' | 'hardware', localField: '' })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cloud">云资产</SelectItem>
                <SelectItem value="hardware">硬件资产</SelectItem>
              </SelectContent>
            </Select>
          </div>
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
            <label className="text-sm font-medium">CMDB 字段名</label>
            <Input value={mapping.cmdbField} onChange={(e) => setMapping({ ...mapping, cmdbField: e.target.value })} placeholder="如: cmdb_resource_id" />
          </div>
          {!editingRule && (
            <div>
              <label className="text-sm font-medium">批量粘贴映射</label>
              <Textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'每行一组：本地字段,CMDB字段\n例如：\nresourceId,resource_id\nresourceName,name\nmaintainer,owner'}
                className="mt-1 min-h-28 font-mono text-xs"
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          {!editingRule && (
            <Button variant="outline" onClick={() => onSaveMany?.(parseBulkMappings())} disabled={parseBulkMappings().length === 0}>
              <Save className="size-3 mr-1" />批量保存
            </Button>
          )}
          <Button onClick={() => onSave(mapping)} disabled={!mapping.localField || !mapping.cmdbField}><Save className="size-3 mr-1" />保存</Button>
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
  onSave: (config: CmdbSyncConfig) => void;
}

export const SyncDialog: React.FC<SyncDialogProps> = ({ open, onOpenChange, editingRule, connectionNames, onSave }) => {
  const initialConfig = editingRule ? (JSON.parse(editingRule.targetValue) as CmdbSyncConfig) : {
    name: '', connectionName: '', assetType: 'cloud' as const, apiPath: '', incrementalField: '', filterParams: '', projectMatchField: '', projectMappings: [], conflictStrategy: 'latest_wins' as const, syncCron: '0 2 * * *', enabled: true,
  };
  const [config, setConfig] = useState<CmdbSyncConfig>(initialConfig);

  useEffect(() => {
    setConfig(editingRule ? JSON.parse(editingRule.targetValue) : {
      name: '', connectionName: '', assetType: 'cloud', apiPath: '', incrementalField: '', filterParams: '', projectMatchField: '', projectMappings: [], conflictStrategy: 'latest_wins', syncCron: '0 2 * * *', enabled: true,
    });
  }, [editingRule, open]);

  const addProjectMapping = () => {
    setConfig({ ...config, projectMappings: [...config.projectMappings, { cmdbValue: '', projectId: '' }] });
  };

  const updateProjectMapping = (idx: number, field: 'cmdbValue' | 'projectId', value: string) => {
    const mappings = [...config.projectMappings];
    mappings[idx] = { ...mappings[idx], [field]: value };
    setConfig({ ...config, projectMappings: mappings });
  };

  const removeProjectMapping = (idx: number) => {
    setConfig({ ...config, projectMappings: config.projectMappings.filter((_, i) => i !== idx) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingRule ? '编辑同步' : '新增同步'}</DialogTitle>
          <DialogDescription>配置 CMDB 资产同步策略</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">名称</label>
            <Input value={config.name} onChange={(e) => setConfig({ ...config, name: e.target.value })} placeholder="如: 每日云资产同步" />
          </div>
          <div>
            <label className="text-sm font-medium">连接配置</label>
            <Select value={config.connectionName} onValueChange={(v) => setConfig({ ...config, connectionName: v })}>
              <SelectTrigger><SelectValue placeholder="选择连接" /></SelectTrigger>
              <SelectContent>
                {connectionNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">资产类型</label>
            <Select value={config.assetType} onValueChange={(v) => setConfig({ ...config, assetType: v as 'cloud' | 'hardware' })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cloud">云资产</SelectItem>
                <SelectItem value="hardware">硬件资产</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">API 路径</label>
            <Input value={config.apiPath} onChange={(e) => setConfig({ ...config, apiPath: e.target.value })} placeholder="如: api/v1/assets" />
          </div>
          <div>
            <label className="text-sm font-medium">增量同步字段</label>
            <Input value={config.incrementalField} onChange={(e) => setConfig({ ...config, incrementalField: e.target.value })} placeholder="如: updated_at" />
          </div>
          <div>
            <label className="text-sm font-medium">过滤条件</label>
            <Input value={config.filterParams} onChange={(e) => setConfig({ ...config, filterParams: e.target.value })} placeholder="可选，JSON格式" />
          </div>
          <div>
            <label className="text-sm font-medium">项目关联字段</label>
            <Input value={config.projectMatchField} onChange={(e) => setConfig({ ...config, projectMatchField: e.target.value })} placeholder="CMDB中用于匹配项目的字段名" />
          </div>
          <div>
            <label className="text-sm font-medium">项目映射规则</label>
            <div className="space-y-2 mt-1">
              {config.projectMappings.map((m, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input value={m.cmdbValue} onChange={(e) => updateProjectMapping(idx, 'cmdbValue', e.target.value)} placeholder="CMDB字段值" className="flex-1" />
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
            <Select value={config.conflictStrategy} onValueChange={(v) => setConfig({ ...config, conflictStrategy: v as CmdbSyncConfig['conflictStrategy'] })}>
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
            <Input value={config.syncCron} onChange={(e) => setConfig({ ...config, syncCron: e.target.value })} placeholder="0 2 * * *" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" checked={config.enabled} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} className="rounded" />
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
