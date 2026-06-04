import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Button } from '@client/src/components/ui/button';
import { Card } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@client/src/components/ui/dialog';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/components/ui/form';
import { Input } from '@client/src/components/ui/input';
import { Textarea } from '@client/src/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Download, Pencil, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import * as asset from '@client/src/api/asset';
import type { HardwareAssetItem } from '@shared/api.interface';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import { CanRole } from '@/lib/auth';

const HW_TYPE_MAP: Record<string, string> = {
  firewall: '防火墙', router: '路由器', switch: '交换机',
  storage: '存储', server: '服务器', network: '网络设备', other: '其他',
};
const HW_STATUS_MAP: Record<string, string> = {
  in_use: '使用中', running: '运行中', idle: '闲置', maintenance: '维护中', disposed: '已报废', scrapped: '已报废',
};
const LIFECYCLE_MAP: Record<string, string> = {
  planning: '规划中', online: '运行中', changing: '变更中', retiring: '待下线', retired: '已下线',
};
const RISK_LEVEL_MAP: Record<string, string> = {
  low: '低风险', medium: '中风险', high: '高风险', critical: '严重',
};

const hwAssetSchema = z.object({
  assetCode: z.string().min(1, '资产编号不能为空'),
  assetName: z.string().min(1, '资产名称不能为空'),
  type: z.string().min(1, '请选择类型'),
  sourceSystem: z.string().optional(),
  externalId: z.string().optional(),
  lifecycleStage: z.string().optional(),
  lastDiscoveredAt: z.string().optional(),
  lastActiveAt: z.string().optional(),
  location: z.string().optional(),
  manufacturer: z.string().optional(),
  model: z.string().optional(),
  serialNumber: z.string().optional(),
  businessSystem: z.string().optional(),
  department: z.string().optional(),
  maintainer: z.string().optional(),
  supplierName: z.string().optional(),
  supplierContact: z.string().optional(),
  contractName: z.string().optional(),
  contractNo: z.string().optional(),
  contractExpireDate: z.string().optional(),
  certificateName: z.string().optional(),
  certificateNo: z.string().optional(),
  certificateExpireDate: z.string().optional(),
  licenseName: z.string().optional(),
  licenseNo: z.string().optional(),
  licenseExpireDate: z.string().optional(),
  maintenanceVendor: z.string().optional(),
  maintenanceLevel: z.string().optional(),
  riskLevel: z.string().optional(),
  riskReason: z.string().optional(),
  isSensitive: z.string().optional(),
  dataCategory: z.string().optional(),
  complianceTags: z.string().optional(),
  purchaseDate: z.string().optional(),
  maintenanceExpireDate: z.string().optional(),
  status: z.string().min(1, '请选择状态'),
  projectId: z.string().optional(),
});
type HwAssetFormData = z.infer<typeof hwAssetSchema>;

interface HardwareAssetTabProps {
  projectId?: string;
  typeFilter?: string;
  issueFilter?: string;
  issueLabel?: string;
  onTypeFilterChange?: (filter: string | undefined) => void;
  onIssueFilterClear?: () => void;
}

const formatDate = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
};

const isWithinDays = (value?: string, days = 60) => {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const diff = Math.ceil((date.getTime() - Date.now()) / 86400000);
  return diff >= 0 && diff <= days;
};

const isSensitiveAsset = (record: HardwareAssetItem) => {
  const text = `${record.type ?? ''} ${record.assetName ?? ''} ${record.dataCategory ?? ''} ${record.complianceTags?.join(' ') ?? ''}`.toLowerCase();
  return Boolean(record.isSensitive) || ['rds', 'database', 'storage', 'object_storage', 'tos', 's3', 'data', '数据', '地图', '测绘', '车端', '日志', 'api', 'personal', 'privacy', 'pii', '重要数据', '个人信息'].some((keyword) => text.includes(keyword));
};

const formDefaults = (projectId?: string): HwAssetFormData => ({
  assetCode: '', assetName: '', type: '', sourceSystem: 'CMDB',
  externalId: '', lifecycleStage: 'online', lastDiscoveredAt: '',
  lastActiveAt: '', location: '', manufacturer: '', model: '',
  serialNumber: '', businessSystem: '', department: '', maintainer: '',
  supplierName: '', supplierContact: '',
  contractName: '', contractNo: '', contractExpireDate: '',
  certificateName: '', certificateNo: '', certificateExpireDate: '',
  licenseName: '', licenseNo: '', licenseExpireDate: '',
  maintenanceVendor: '', maintenanceLevel: '',
  riskLevel: 'low', riskReason: '', isSensitive: 'false', dataCategory: '',
  complianceTags: '', purchaseDate: '', maintenanceExpireDate: '',
  status: 'in_use', projectId: projectId || '',
});

type HwTemplateField = {
  key: keyof HwAssetFormData;
  label: string;
  description: string;
  example: string;
};

const hwTemplateFields: HwTemplateField[] = [
  { key: 'assetCode', label: '资产编号（必填）', description: '硬件资产唯一编号，用于去重和更新', example: 'HW-VALEO-VV-001' },
  { key: 'assetName', label: '资产名称（必填）', description: '资产展示名称，建议使用业务可识别名称', example: 'Valeo VV 线下合规数据库服务器' },
  { key: 'type', label: '资产类型（必填）', description: '服务器、存储、网络设备、防火墙、交换机等', example: 'server' },
  { key: 'sourceSystem', label: '来源系统', description: '资产数据来源，例如 CMDB、人工录入、Excel 导入', example: 'CMDB' },
  { key: 'externalId', label: '外部系统ID', description: '第三方 CMDB 或资产系统中的原始记录 ID', example: 'cmdb-ci-900012' },
  { key: 'lifecycleStage', label: '生命周期阶段', description: 'planning/online/changing/retiring/retired', example: 'online' },
  { key: 'location', label: '位置/机房', description: '资产所在地点、机房、机柜或区域', example: '上海线下实验室 A 区' },
  { key: 'manufacturer', label: '厂商', description: '硬件生产厂商或品牌', example: 'Dell' },
  { key: 'model', label: '型号', description: '设备型号或规格', example: 'PowerEdge R750' },
  { key: 'serialNumber', label: '序列号', description: '设备 SN 或厂商序列号', example: 'SN-VV-202606-001' },
  { key: 'businessSystem', label: '业务系统', description: '资产承载的业务系统或平台', example: 'Valeo VV 线下合规平台' },
  { key: 'department', label: '所属部门', description: '资产责任部门或使用部门', example: '车联网合规交付部' },
  { key: 'maintainer', label: '负责人', description: '资产维护负责人，可填用户名或姓名', example: 'asset-owner' },
  { key: 'supplierName', label: '供应商名称', description: '采购、维保或服务供应商', example: '上海某某系统集成有限公司' },
  { key: 'supplierContact', label: '供应商联系人', description: '供应商联系人及联系方式', example: '张三 13800000000' },
  { key: 'contractName', label: '合同名称', description: '关联采购、维保或服务合同名称', example: 'Valeo VV 线下设备维保合同' },
  { key: 'contractNo', label: '合同编号', description: '关联合同编号', example: 'CT-VALEO-VV-2026-001' },
  { key: 'contractExpireDate', label: '合同到期日', description: '合同到期日期，格式 YYYY-MM-DD', example: '2026-12-31' },
  { key: 'certificateName', label: '证书名称', description: '关联安全、合规或系统证书名称', example: '等保证明材料' },
  { key: 'certificateNo', label: '证书编号', description: '证书或证明材料编号', example: 'CERT-VV-001' },
  { key: 'certificateExpireDate', label: '证书到期日', description: '证书到期日期，格式 YYYY-MM-DD', example: '2026-11-30' },
  { key: 'licenseName', label: '许可证名称', description: '软件授权、系统许可或监管许可证名称', example: '数据库商业授权' },
  { key: 'licenseNo', label: '许可证编号', description: '许可证或授权编号', example: 'LIC-VV-001' },
  { key: 'licenseExpireDate', label: '许可证到期日', description: '许可证到期日期，格式 YYYY-MM-DD', example: '2027-01-31' },
  { key: 'maintenanceVendor', label: '维保厂商', description: '负责维保的厂商或服务商', example: 'Dell 原厂维保' },
  { key: 'maintenanceLevel', label: '维保级别', description: '维保等级或服务等级', example: '7x24' },
  { key: 'riskLevel', label: '风险等级', description: 'low/medium/high/critical', example: 'medium' },
  { key: 'riskReason', label: '风险原因', description: '风险说明，例如临期、负责人缺失、承载敏感数据', example: '合同 60 天内到期' },
  { key: 'isSensitive', label: '是否敏感资产', description: '是否承载重要数据或个人信息，填 true/false 或 是/否', example: 'true' },
  { key: 'dataCategory', label: '数据类别', description: '资产涉及的数据类型', example: '车端日志、诊断数据' },
  { key: 'complianceTags', label: '合规标签', description: '多个标签用中文顿号、分号或竖线分隔', example: '车联网；数据安全；线下环境' },
  { key: 'purchaseDate', label: '采购日期', description: '资产采购日期，格式 YYYY-MM-DD', example: '2025-06-01' },
  { key: 'maintenanceExpireDate', label: '维保到期日', description: '维保到期日期，格式 YYYY-MM-DD', example: '2026-09-30' },
  { key: 'status', label: '资产状态（必填）', description: 'in_use/running/idle/maintenance/disposed', example: 'in_use' },
  { key: 'projectId', label: '项目ID', description: '可不填，上传时默认使用当前选择项目', example: '当前项目可留空' },
];

const escapeCsvCell = (value: unknown) => {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const parseCsvLine = (line: string) => {
  const values: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      current += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
};

const normalizeBooleanCsv = (value: unknown) => ['true', '1', '是', 'yes', 'y'].includes(String(value ?? '').trim().toLowerCase());

const toFormData = (record: HardwareAssetItem): HwAssetFormData => ({
  assetCode: record.assetCode || '',
  assetName: record.assetName || '',
  type: record.type || '',
  sourceSystem: record.sourceSystem || '',
  externalId: record.externalId || '',
  lifecycleStage: record.lifecycleStage || 'online',
  lastDiscoveredAt: formatDate(record.lastDiscoveredAt) === '-' ? '' : formatDate(record.lastDiscoveredAt),
  lastActiveAt: formatDate(record.lastActiveAt) === '-' ? '' : formatDate(record.lastActiveAt),
  location: record.location || '',
  manufacturer: record.manufacturer || '',
  model: record.model || '',
  serialNumber: record.serialNumber || '',
  businessSystem: record.businessSystem || '',
  department: record.department || '',
  maintainer: record.maintainer || '',
  supplierName: record.supplierName || '',
  supplierContact: record.supplierContact || '',
  contractName: record.contractName || '',
  contractNo: record.contractNo || '',
  contractExpireDate: formatDate(record.contractExpireDate) === '-' ? '' : formatDate(record.contractExpireDate),
  certificateName: record.certificateName || '',
  certificateNo: record.certificateNo || '',
  certificateExpireDate: formatDate(record.certificateExpireDate) === '-' ? '' : formatDate(record.certificateExpireDate),
  licenseName: record.licenseName || '',
  licenseNo: record.licenseNo || '',
  licenseExpireDate: formatDate(record.licenseExpireDate) === '-' ? '' : formatDate(record.licenseExpireDate),
  maintenanceVendor: record.maintenanceVendor || '',
  maintenanceLevel: record.maintenanceLevel || '',
  riskLevel: record.riskLevel || 'low',
  riskReason: record.riskReason || '',
  isSensitive: record.isSensitive ? 'true' : 'false',
  dataCategory: record.dataCategory || '',
  complianceTags: record.complianceTags?.join('，') || '',
  purchaseDate: formatDate(record.purchaseDate) === '-' ? '' : formatDate(record.purchaseDate),
  maintenanceExpireDate: formatDate(record.maintenanceExpireDate) === '-' ? '' : formatDate(record.maintenanceExpireDate),
  status: record.status || 'in_use',
  projectId: record.projectId || '__none__',
});

const toPayload = (data: HwAssetFormData, fallbackProjectId?: string) => ({
  ...data,
  isSensitive: data.isSensitive === 'true',
  projectId: data.projectId === '__none__' ? undefined : (data.projectId || fallbackProjectId),
});

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-md border border-border/60 p-3">
      <div className="text-sm font-medium text-foreground">{title}</div>
      {children}
    </section>
  );
}

function InputField({ form, name, label, required, type = 'text' }: { form: UseFormReturn<HwAssetFormData>; name: keyof HwAssetFormData; label: string; required?: boolean; type?: string }) {
  return (
    <FormField control={form.control} name={name} render={({ field }) => (
      <FormItem className="flex-1 min-w-[180px]">
        <FormLabel>{label}{required ? <span className="text-destructive"> *</span> : null}</FormLabel>
        <FormControl><Input type={type} placeholder={`请输入${label}`} {...field} /></FormControl>
        <FormMessage />
      </FormItem>
    )} />
  );
}

function SelectField({ form, name, label, options, required }: { form: UseFormReturn<HwAssetFormData>; name: keyof HwAssetFormData; label: string; options: Record<string, string>; required?: boolean }) {
  return (
    <FormField control={form.control} name={name} render={({ field }) => (
      <FormItem className="flex-1 min-w-[180px]">
        <FormLabel>{label}{required ? <span className="text-destructive"> *</span> : null}</FormLabel>
        <Select onValueChange={field.onChange} value={String(field.value || '')}>
          <FormControl><SelectTrigger><SelectValue placeholder={`请选择${label}`} /></SelectTrigger></FormControl>
          <SelectContent>
            {Object.entries(options).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <FormMessage />
      </FormItem>
    )} />
  );
}

function renderAssetForm(form: UseFormReturn<HwAssetFormData>, userProjects: ReturnType<typeof useProjectFilter>['userProjects']) {
  return (
    <div className="space-y-4">
      <FormSection title="资产身份与来源">
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="assetCode" label="资产编号" required />
          <InputField form={form} name="assetName" label="资产名称" required />
          <InputField form={form} name="sourceSystem" label="来源系统" />
          <InputField form={form} name="externalId" label="外部ID" />
        </div>
        <div className="flex flex-wrap gap-4">
          <SelectField form={form} name="type" label="类型" options={HW_TYPE_MAP} required />
          <SelectField form={form} name="lifecycleStage" label="生命周期" options={LIFECYCLE_MAP} />
          <SelectField form={form} name="status" label="状态" options={HW_STATUS_MAP} required />
        </div>
      </FormSection>

      <FormSection title="物理与技术属性">
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="location" label="位置" />
          <InputField form={form} name="manufacturer" label="厂商" />
          <InputField form={form} name="model" label="型号" />
          <InputField form={form} name="serialNumber" label="序列号" />
        </div>
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="purchaseDate" label="采购日期" type="date" />
          <InputField form={form} name="maintenanceExpireDate" label="维保到期日" type="date" />
          <InputField form={form} name="lastDiscoveredAt" label="最近发现" type="date" />
          <InputField form={form} name="lastActiveAt" label="最近活跃" type="date" />
        </div>
      </FormSection>

      <FormSection title="责任归属">
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="businessSystem" label="业务系统" />
          <InputField form={form} name="department" label="归属部门" />
          <InputField form={form} name="maintainer" label="维护人ID" />
          <FormField control={form.control} name="projectId" render={({ field }) => (
            <FormItem className="flex-1 min-w-[180px]">
              <FormLabel>关联项目</FormLabel>
              <Select onValueChange={field.onChange} value={field.value || '__none__'}>
                <FormControl><SelectTrigger><SelectValue placeholder="请选择项目" /></SelectTrigger></FormControl>
                <SelectContent>
                  <SelectItem value="__none__">无</SelectItem>
                  {userProjects.map((p) => <SelectItem key={p.projectId} value={p.projectId}>{p.projectName}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
        </div>
      </FormSection>

      <FormSection title="供应商合同证照">
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="supplierName" label="供应商" />
          <InputField form={form} name="supplierContact" label="供应商联系人" />
          <InputField form={form} name="maintenanceVendor" label="维保供应商" />
          <InputField form={form} name="maintenanceLevel" label="维保等级" />
        </div>
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="contractName" label="合同名称" />
          <InputField form={form} name="contractNo" label="合同编号" />
          <InputField form={form} name="contractExpireDate" label="合同到期日" type="date" />
        </div>
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="certificateName" label="证书名称" />
          <InputField form={form} name="certificateNo" label="证书编号" />
          <InputField form={form} name="certificateExpireDate" label="证书到期日" type="date" />
        </div>
        <div className="flex flex-wrap gap-4">
          <InputField form={form} name="licenseName" label="许可证名称" />
          <InputField form={form} name="licenseNo" label="许可证编号" />
          <InputField form={form} name="licenseExpireDate" label="许可证到期日" type="date" />
        </div>
      </FormSection>

      <FormSection title="合规治理">
        <div className="flex flex-wrap gap-4">
          <SelectField form={form} name="riskLevel" label="风险等级" options={RISK_LEVEL_MAP} />
          <SelectField form={form} name="isSensitive" label="敏感资产" options={{ false: '否', true: '是' }} />
          <InputField form={form} name="dataCategory" label="数据类型" />
        </div>
        <FormField control={form.control} name="complianceTags" render={({ field }) => (
          <FormItem>
            <FormLabel>合规标签</FormLabel>
            <FormControl><Input placeholder="用逗号分隔，例如：车端日志，地图数据，重要数据" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="riskReason" render={({ field }) => (
          <FormItem>
            <FormLabel>风险原因</FormLabel>
            <FormControl><Textarea rows={3} placeholder="说明风险判断依据、待处理动作或例外原因" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
      </FormSection>
    </div>
  );
}

export default function HardwareAssetTab({ projectId, typeFilter, issueFilter, issueLabel, onTypeFilterChange, onIssueFilterClear }: HardwareAssetTabProps) {
  const [items, setItems] = useState<HardwareAssetItem[]>([]);
  const [total, setTotal] = useState(0);
  const [stat, setStat] = useState({ totalCount: 0, typeCount: {} as Record<string, number>, expiringCount: 0 });
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HardwareAssetItem | null>(null);

  const { userProjects } = useProjectFilter();

  const projectNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    userProjects.forEach((p) => { map[p.projectId] = p.projectName; });
    return map;
  }, [userProjects]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await asset.getHardwareAssets({ page, pageSize, projectId, type: typeFilter });
      setItems(res.items);
      setTotal(res.total);
      setStat(res.stat);
    } catch (e) {
      logger.error('获取硬件资产失败', e);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, projectId, typeFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const form = useForm<HwAssetFormData>({
    resolver: zodResolver(hwAssetSchema),
    defaultValues: formDefaults(projectId),
  });

  const filteredItems = useMemo(() => {
    if (!issueFilter) return items;
    return items.filter((record) => {
      const status = String(record.status ?? '').toLowerCase();
      if (issueFilter === 'riskAssets') return !record.maintainer || !record.projectId || isSensitiveAsset(record) || ['high', 'critical'].includes(record.riskLevel || '');
      if (issueFilter === 'sensitiveAssets') return isSensitiveAsset(record);
      if (issueFilter === 'orphanAssets') return !record.maintainer || !record.projectId;
      if (issueFilter === 'idleAssets') return ['idle', 'disposed', 'scrapped', 'retired'].includes(status);
      if (issueFilter === 'expiringCommercials') return [record.contractExpireDate, record.certificateExpireDate, record.licenseExpireDate, record.maintenanceExpireDate].some((value) => isWithinDays(value));
      if (issueFilter === 'missingCommercials') return !record.supplierName || (!record.contractName && !record.certificateName && !record.licenseName && !record.maintenanceExpireDate);
      if (issueFilter === 'alertLinkedAssets') return ['high', 'critical'].includes(record.riskLevel || '') || Boolean(record.riskReason);
      return true;
    });
  }, [items, issueFilter]);

  const downloadTemplate = () => {
    const rows = [
      hwTemplateFields.map((field) => field.label),
      hwTemplateFields.map((field, index) => index === 0 ? `字段含义：${field.description}` : field.description),
      hwTemplateFields.map((field, index) => index === 0 ? `示例填写：${field.example}` : field.example),
      hwTemplateFields.map((field) => field.key === 'projectId' ? (projectId || '') : ''),
    ];
    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '硬件资产导入模板-含字段说明.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleImportFile = async (file: File) => {
    const text = await file.text();
    const [headerLine, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    const headerToKey = new Map<string, keyof HwAssetFormData>();
    hwTemplateFields.forEach((field) => {
      headerToKey.set(field.key, field.key);
      headerToKey.set(field.label, field.key);
      headerToKey.set(field.label.replace(/（.*?）/g, ''), field.key);
    });
    const headers = parseCsvLine(headerLine).map((item) => headerToKey.get(item) ?? headerToKey.get(item.replace(/（.*?）/g, '')) ?? item as keyof HwAssetFormData);
    let success = 0;
    for (const line of lines) {
      const values = parseCsvLine(line);
      if (values[0]?.startsWith('字段含义') || values[0]?.startsWith('示例填写')) continue;
      const row: Record<string, unknown> = {};
      headers.forEach((header, index) => { row[header] = values[index] ?? ''; });
      if (!row.assetCode || !row.assetName) continue;
      await asset.createHardwareAsset({
        ...row,
        projectId: row.projectId || projectId,
        isSensitive: normalizeBooleanCsv(row.isSensitive),
      });
      success++;
    }
    toast.success(`已导入 ${success} 条硬件资产`);
    fetchData();
  };

  const onSubmit = async (data: HwAssetFormData) => {
    try {
      await asset.createHardwareAsset(toPayload(data, projectId));
      setOpen(false);
      form.reset(formDefaults(projectId));
      fetchData();
    } catch (e) {
      logger.error('创建硬件资产失败', e);
    }
  };

  const onEditOpen = (item: HardwareAssetItem) => {
    setEditingItem(item);
    form.reset(toFormData(item));
    setEditOpen(true);
  };

  const onEditSubmit = async (data: HwAssetFormData) => {
    if (!editingItem) return;
    try {
      await asset.updateHardwareAsset(editingItem.id, toPayload(data));
      setEditOpen(false);
      setEditingItem(null);
      form.reset(formDefaults(projectId));
      fetchData();
    } catch (e) {
      logger.error('更新硬件资产失败', e);
    }
  };

  const columns = [
    { title: '编号', dataIndex: 'assetCode', key: 'assetCode', width: 120 },
    {
      title: '名称/业务系统', dataIndex: 'assetName', key: 'assetName', width: 190,
      render: (v: string, record: HardwareAssetItem) => (
        <div>
          <div className="font-medium">{v}</div>
          <div className="text-xs text-muted-foreground">{record.businessSystem || '-'}</div>
        </div>
      ),
    },
    { title: '生命周期', dataIndex: 'lifecycleStage', key: 'lifecycleStage', width: 90, render: (v: string) => LIFECYCLE_MAP[v] || v || '-' },
    { title: '类型', dataIndex: 'type', key: 'type', width: 90, render: (v: string) => HW_TYPE_MAP[v] || v },
    {
      title: '供应商/合同', key: 'supplierContract', width: 170,
      render: (_: unknown, record: HardwareAssetItem) => (
        <div>
          <div>{record.supplierName || record.manufacturer || '-'}</div>
          <div className="text-xs text-muted-foreground">{record.contractName || record.contractNo || '-'}</div>
        </div>
      ),
    },
    {
      title: '位置/型号', key: 'locationModel', width: 150,
      render: (_: unknown, record: HardwareAssetItem) => (
        <div>
          <div>{record.location || '-'}</div>
          <div className="text-xs text-muted-foreground">{[record.manufacturer, record.model].filter(Boolean).join(' / ') || '-'}</div>
        </div>
      ),
    },
    {
      title: '维护人', dataIndex: 'maintainer', key: 'maintainer', width: 120,
      render: (v: string, record: HardwareAssetItem) => v ? <UserDisplay userId={v} /> : (record.owner ? <UserDisplay userId={record.owner} /> : '-'),
    },
    {
      title: '项目', dataIndex: 'projectId', key: 'projectId', width: 130,
      render: (v: string) => v ? (projectNameMap[v] || v) : '-',
    },
    {
      title: '证照/维保到期', key: 'commercialExpiry', width: 125,
      render: (_: unknown, record: HardwareAssetItem) => (
        <div>
          <div>{formatDate(record.contractExpireDate || record.certificateExpireDate || record.licenseExpireDate || record.maintenanceExpireDate)}</div>
          <div className="text-xs text-muted-foreground">{record.certificateName || record.licenseName || record.maintenanceVendor || '-'}</div>
        </div>
      ),
    },
    {
      title: '合规敏感', key: 'sensitive', width: 110,
      render: (_: unknown, record: HardwareAssetItem) => (
        <div className="space-y-1">
          <Badge variant={record.isSensitive ? 'destructive' : 'secondary'}>{record.isSensitive ? '敏感' : '普通'}</Badge>
          <div className="text-xs text-muted-foreground">{record.dataCategory || '-'}</div>
        </div>
      ),
    },
    {
      title: '风险', dataIndex: 'riskLevel', key: 'riskLevel', width: 90,
      render: (v: string) => <Badge variant={v === 'high' || v === 'critical' ? 'destructive' : 'secondary'}>{RISK_LEVEL_MAP[v] || v || '低风险'}</Badge>,
    },
    { title: '最近活跃', dataIndex: 'lastActiveAt', key: 'lastActiveAt', width: 105, render: formatDate },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 120,
      render: (v: string, record: HardwareAssetItem) => (
        <CanRole roles={['maintainer', 'admin']} fallback={<Badge variant="secondary">{HW_STATUS_MAP[v] || v}</Badge>}>
          <Select
            value={v}
            onValueChange={async (newStatus: string) => {
              try {
                await asset.updateHardwareAsset(record.id, { status: newStatus });
                fetchData();
              } catch (e) {
                logger.error('更新状态失败', e);
              }
            }}
          >
            <SelectTrigger className="w-[100px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(HW_STATUS_MAP).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </CanRole>
      ),
    },
    {
      title: '操作', key: 'action', width: 80, fixed: 'right' as const,
      render: (_: unknown, record: HardwareAssetItem) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <Button variant="ghost" size="icon" onClick={() => onEditOpen(record)}>
            <Pencil className="h-4 w-4" />
          </Button>
        </CanRole>
      ),
    },
  ];

  const statCardClass = 'p-3 text-center bg-card border border-border/60';

  return (
    <div className="space-y-4">
      <div data-ai-section-type="card-stat" className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className={statCardClass}>
          <div className="text-2xl font-bold">{stat.totalCount}</div>
          <div className="text-sm text-muted-foreground">资产总数</div>
        </Card>
        {Object.entries(stat.typeCount).map(([k, v]) => (
          <Card key={k} className={statCardClass}>
            <div className="text-2xl font-bold">{v}</div>
            <div className="text-sm text-muted-foreground">{HW_TYPE_MAP[k] || k}</div>
          </Card>
        ))}
        <Card className={statCardClass}>
          <div className="text-2xl font-bold text-warning">{stat.expiringCount}</div>
          <div className="text-sm text-muted-foreground">即将到期</div>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Select value={typeFilter ?? '__all__'} onValueChange={(v) => onTypeFilterChange?.(v === '__all__' ? undefined : v)}>
            <SelectTrigger className="w-[140px]"><SelectValue placeholder="全部类型" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部类型</SelectItem>
              {Object.entries(HW_TYPE_MAP).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          {issueFilter && (
            <Badge variant="outline" className="gap-1">
              {issueLabel ?? '问题筛选'}：{filteredItems.length} 条
              <button type="button" onClick={onIssueFilterClear}><X className="size-3" /></button>
            </Badge>
          )}
        </div>
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={downloadTemplate}><Download className="size-4 mr-1" />下载模板</Button>
            <label>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) handleImportFile(file).catch((error) => {
                    logger.error('导入硬件资产失败', error);
                    toast.error('导入失败，请检查 CSV 表头和数据格式');
                  });
                  event.currentTarget.value = '';
                }}
              />
              <Button asChild variant="outline" size="sm"><span><Upload className="size-4 mr-1" />批量上传</span></Button>
            </label>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => form.reset(formDefaults(projectId))}>录入资产</Button>
              </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
              <DialogHeader><DialogTitle>录入硬件资产</DialogTitle></DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  {renderAssetForm(form, userProjects)}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>取消</Button>
                    <Button type="submit">提交</Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
            </Dialog>
          </div>
        </CanRole>
        <Dialog open={editOpen} onOpenChange={(v) => {
          if (!v) { setEditOpen(false); setEditingItem(null); form.reset(formDefaults(projectId)); }
          else setEditOpen(v);
        }}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>编辑硬件资产</DialogTitle></DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onEditSubmit)} className="space-y-4">
                {renderAssetForm(form, userProjects)}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => { setEditOpen(false); setEditingItem(null); }}>取消</Button>
                  <Button type="submit">保存</Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <Table
        columns={columns}
        dataSource={filteredItems}
        rowKey="id"
        loading={loading}
        pagination={{
          current: page, pageSize, total,
          onChange: (p: number) => setPage(p),
          showSizeChanger: false,
        }}
      />
    </div>
  );
}
