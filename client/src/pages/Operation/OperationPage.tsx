import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { Button } from '@client/src/components/ui/button';
import { Badge } from '@client/src/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@client/src/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import {
  getPlatformHealth,
  getContractCertificates,
  updateContractCertificateStatus,
  getResourceAlerts,
} from '@client/src/api/platform';
import type {
  PlatformHealthResponse,
  ContractCertificateItem,
  ContractCertificateStatus,
  ResourceAlertResponse,
} from '@shared/api.interface';
import { format } from 'date-fns';
import dayjs from 'dayjs';
import { Settings, Pencil } from 'lucide-react';
import MetricLabel from '@client/src/components/MetricLabel';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import HealthCharts from './HealthCharts';
import CertForms from './CertForms';
import AlertTrendChart from '../ComplianceAsset/AlertTrendChart';
import ResourceAlertSection from './ResourceAlertSection';
import { CanRole } from '@/lib/auth';

const TYPE_MAP: Record<string, string> = { contract: '合同', certificate: '证书', compliance_cert: '合规证书', license: '许可证' };
const STATUS_MAP: Record<string, string> = { valid: '有效', expired: '已过期', terminated: '已终止', renewing: '续签中' };
const STATUS_OPTIONS: { value: ContractCertificateStatus; label: string }[] = [
  { value: 'valid', label: '有效' },
  { value: 'expired', label: '已过期' },
  { value: 'terminated', label: '已终止' },
  { value: 'renewing', label: '续签中' },
];

type TimeRangePreset = 'month' | 'quarter' | 'year';

const TIME_RANGE_OPTIONS: { value: TimeRangePreset; label: string }[] = [
  { value: 'month', label: '本月' },
  { value: 'quarter', label: '本季' },
  { value: 'year', label: '本年' },
];

function getDateRange(preset: TimeRangePreset) {
  const now = dayjs();
  if (preset === 'quarter') {
    const quarterStartMonth = Math.floor(now.month() / 3) * 3;
    return {
      startDate: now.month(quarterStartMonth).startOf('month').format('YYYY-MM-DD'),
      endDate: now.month(quarterStartMonth + 2).endOf('month').format('YYYY-MM-DD'),
    };
  }
  if (preset === 'year') {
    return {
      startDate: now.startOf('year').format('YYYY-MM-DD'),
      endDate: now.endOf('year').format('YYYY-MM-DD'),
    };
  }
  return {
    startDate: now.startOf('month').format('YYYY-MM-DD'),
    endDate: now.endOf('month').format('YYYY-MM-DD'),
  };
}

const OperationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [timeRange, setTimeRange] = useState<TimeRangePreset>('month');

  const { selectedProjectId, setSelectedProjectId } = useProjectFilter();
  const [healthData, setHealthData] = useState<PlatformHealthResponse | null>(null);
  const [alertData, setAlertData] = useState<ResourceAlertResponse | null>(null);
  const [certList, setCertList] = useState<ContractCertificateItem[]>([]);
  const [certTotal, setCertTotal] = useState(0);
  const [expiringCount, setExpiringCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [createOpen, setCreateOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<ContractCertificateItem | null>(null);
  const [statusEditOpen, setStatusEditOpen] = useState(false);
  const [statusEditCert, setStatusEditCert] = useState<ContractCertificateItem | null>(null);
  const [editStatus, setEditStatus] = useState<string>('');
  const [editRemark, setEditRemark] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const dateRange = getDateRange(timeRange);
  const alertLevelFilter = searchParams.get('alertLevel') || undefined;
  const alertStatusFilter = searchParams.get('alertStatus') || undefined;

  useEffect(() => {
    const projectId = searchParams.get('projectId');
    if (projectId && projectId !== selectedProjectId) setSelectedProjectId(projectId);
  }, [searchParams, selectedProjectId, setSelectedProjectId]);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await getPlatformHealth({ ...dateRange, projectId: selectedProjectId ?? undefined });
      setHealthData(res);
    } catch (err) {
      logger.error('获取平台健康度失败', err);
    }
  }, [selectedProjectId, dateRange.startDate, dateRange.endDate]);

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await getResourceAlerts({ projectId: selectedProjectId ?? undefined });
      setAlertData(res);
    } catch (err) {
      logger.error('获取资源告警失败', err);
    }
  }, [selectedProjectId]);

  const fetchCerts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getContractCertificates({
        page,
        pageSize,
        type: filterType || undefined,
        status: filterStatus || undefined,
        projectId: selectedProjectId ?? undefined,
      });
      setCertList(res.items);
      setCertTotal(res.total);
      setExpiringCount(res.expiringCount);
    } catch (err) {
      logger.error('获取合同证书列表失败', err);
    } finally {
      setLoading(false);
    }
  }, [page, filterType, filterStatus, selectedProjectId]);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  useEffect(() => {
    fetchCerts();
  }, [fetchCerts]);

  const openReminder = (cert: ContractCertificateItem) => {
    setEditingCert(cert);
    setReminderOpen(true);
  };

  const openStatusEdit = (cert: ContractCertificateItem) => {
    setStatusEditCert(cert);
    setEditStatus(cert.status);
    setEditRemark(cert.remark ?? '');
    setStatusEditOpen(true);
  };

  const handleStatusSave = async () => {
    if (!statusEditCert) return;
    setSaving(true);
    try {
      await updateContractCertificateStatus(statusEditCert.id, {
        status: editStatus,
        remark: editRemark,
      });
      setStatusEditOpen(false);
      fetchCerts();
    } catch (err) {
      logger.error('更新状态失败', err);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: '类型',
      dataIndex: 'type',
      width: 90,
      render: (v: string) => (
        <Badge variant={v === 'contract' ? 'default' : 'secondary'}>
          {TYPE_MAP[v] || v}
        </Badge>
      ),
    },
    { title: '名称', dataIndex: 'name', ellipsis: true },
    {
      title: '到期日',
      dataIndex: 'expireDate',
      width: 120,
      render: (v: string) => (v ? format(new Date(v), 'yyyy-MM-dd') : '-'),
    },
    {
      title: '剩余天数',
      dataIndex: 'daysLeft',
      width: 100,
      render: (v: number) => (
        <span
          className={
            v <= 0
              ? 'text-red-500 font-semibold'
              : v <= 60
                ? 'text-orange-500 font-semibold'
                : ''
          }
        >
          {v} 天
        </span>
      ),
    },
    {
      title: '提醒天数',
      dataIndex: 'remindDays',
      width: 90,
      render: (v: number) => `${v} 天`,
    },
    {
      title: '接收人',
      dataIndex: 'receiverUsers',
      width: 200,
      render: (users: string[]) => (
        <div className="flex flex-wrap gap-1">
          {users.slice(0, 3).map((uid) => (
            <UserDisplay key={uid} userId={uid} />
          ))}
          {users.length > 3 && (
            <span className="text-muted-foreground text-xs">
              +{users.length - 3}
            </span>
          )}
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (v: string, record: ContractCertificateItem) => (
        <div className="flex items-center gap-1">
          <Badge variant={v === 'valid' ? 'default' : v === 'expired' ? 'destructive' : 'secondary'}>
            {STATUS_MAP[v] || v}
          </Badge>
          <CanRole roles={['maintainer', 'admin']} fallback={null}>
            <Button
              variant="ghost"
              size="sm"
              className="h-5 w-5 p-0"
              onClick={() => openStatusEdit(record)}
            >
              <Pencil className="h-3 w-3" />
            </Button>
          </CanRole>
        </div>
      ),
    },
    {
      title: '备注',
      dataIndex: 'remark',
      width: 150,
      ellipsis: true,
      render: (v: string) => v || '-',
    },
    {
      title: '操作',
      width: 100,
      render: (_: unknown, record: ContractCertificateItem) => (
        <CanRole roles={['maintainer', 'admin']} fallback={null}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openReminder(record)}
          >
            <Settings className="h-4 w-4 mr-1" />
            配置提醒
          </Button>
        </CanRole>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* 服务请求 */}
      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle>运维指标汇总</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="flex flex-col items-center justify-center rounded-md border border-border/60 bg-card p-4">
              <MetricLabel label="健康度评分" tip="基于资源可用性、告警状态等指标综合计算，满分100分" />
              <span className={`text-4xl font-bold font-mono tabular-nums ${
                (healthData?.resourceHealthScore ?? 0) >= 90
                  ? 'text-green-500'
                  : (healthData?.resourceHealthScore ?? 0) >= 70
                    ? 'text-blue-500'
                    : 'text-orange-500'
              }`}>
                {healthData?.resourceHealthScore ?? '-'}
              </span>
            </div>
<StatCard label="可用性" tip="系统可用性，即正常运行时间占总时间的百分比，如99.9%（三个九）" value={healthData?.slaAvailability} suffix="%" color="green" />
            <StatCard label="合规告警" tip="基于合规告警处理率和响应速度计算的评分" value={healthData?.complianceScore} suffix="分" color="orange" hint={healthData?.complianceScore === undefined ? '需同步合规告警数据源' : undefined} />
            <div className="flex flex-col items-center justify-center rounded-md border border-border/60 bg-card p-4">
              <MetricLabel label="稳定性评分" tip="基于资源告警的严重程度和数量综合计算，反映系统整体稳定性" />
              <span className={`text-4xl font-bold font-mono tabular-nums ${
                (healthData?.stabilityScore ?? 0) >= 90
                  ? 'text-green-500'
                  : (healthData?.stabilityScore ?? 0) >= 70
                    ? 'text-blue-500'
                    : (healthData?.stabilityScore ?? 0) >= 50
                      ? 'text-orange-500'
                      : 'text-red-500'
              }`}>
                {healthData?.stabilityScore ?? '-'}
              </span>
              <span className="text-xs text-muted-foreground mt-1">{alertData && alertData.stats.totalAlerts > 0 ? '基于资源告警计算' : '需同步资源告警数据源'}</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-medium">健康度与 SLA 趋势</h3>
            <div className="flex gap-2">
              {TIME_RANGE_OPTIONS.map((option) => (
                <Button
                  key={option.value}
                  variant={timeRange === option.value ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTimeRange(option.value)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>
          <HealthCharts
            healthData={healthData}
            projectId={selectedProjectId ?? undefined}
            startDate={dateRange.startDate}
            endDate={dateRange.endDate}
          />
        </CardContent>
      </Card>

      <AlertTrendChart projectId={selectedProjectId ?? undefined} />

      <ResourceAlertSection alertData={alertData} alertLevel={alertLevelFilter} alertStatus={alertStatusFilter} />

      {/* 合同证书管理 */}
      <Card className="border-l-4 border-l-primary">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>合同证书管理</CardTitle>
          <CanRole roles={['maintainer', 'admin']} fallback={null}>
            <Button onClick={() => setCreateOpen(true)}>录入合同/证书</Button>
          </CanRole>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">总数：</span>
              <span className="font-semibold font-mono tabular-nums">{certTotal}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">即将到期：</span>
              <span className="font-semibold font-mono tabular-nums text-orange-500">{expiringCount}</span>
            </div>
          </div>
          <div className="flex gap-3 mb-4">
            <Select
              value={filterType}
              onValueChange={(v) => {
                setFilterType(v === 'all' ? '' : v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="类型筛选" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部</SelectItem>
                <SelectItem value="contract">合同</SelectItem>
                <SelectItem value="certificate">证书</SelectItem>
                <SelectItem value="compliance_cert">合规证书</SelectItem>
                <SelectItem value="license">许可证</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filterStatus}
              onValueChange={(v) => {
                setFilterStatus(v === 'all' ? '' : v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="状态筛选" />
              </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="valid">有效</SelectItem>
                  <SelectItem value="expired">已过期</SelectItem>
                  <SelectItem value="terminated">已终止</SelectItem>
                  <SelectItem value="renewing">续签中</SelectItem>
                </SelectContent>
              </Select>
          </div>
          <Table
            columns={columns}
            dataSource={certList}
            rowKey="id"
            loading={loading}
            pagination={{
              current: page,
              pageSize,
              total: certTotal,
              onChange: (p) => setPage(p),
            }}
          />
        </CardContent>
      </Card>

      <CertForms
        createOpen={createOpen}
        setCreateOpen={setCreateOpen}
        onCreated={fetchCerts}
        reminderOpen={reminderOpen}
        setReminderOpen={setReminderOpen}
        editingCert={editingCert}
        onReminderSaved={() => {
          setEditingCert(null);
          fetchCerts();
        }}
      />

      <Dialog open={statusEditOpen} onOpenChange={setStatusEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>更新状态 - {statusEditCert?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">状态</label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="选择状态" />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">备注</label>
              <textarea
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                placeholder="输入备注说明（可选）"
                value={editRemark}
                onChange={(e) => setEditRemark(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatusEditOpen(false)}
              disabled={saving}
            >
              取消
            </Button>
            <Button onClick={handleStatusSave} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};

const StatCard: React.FC<{
  label: string;
  tip?: string;
  value?: number;
  suffix?: string;
  color?: string;
  hint?: string;
}> = ({ label, tip, value, suffix, color, hint }) => {
  const borderClass =
    color === 'green'
      ? 'border-l-4 border-l-green-500'
      : color === 'orange'
        ? 'border-l-4 border-l-orange-500'
        : color === 'red'
          ? 'border-l-4 border-l-red-500'
          : color === 'blue'
            ? 'border-l-4 border-l-blue-500'
            : '';
  return (
    <div className={`flex flex-col items-center justify-center rounded-md border border-border/60 bg-card p-4 ${borderClass}`}>
      {tip ? <MetricLabel label={label} tip={tip} /> : <span className="text-muted-foreground text-sm">{label}</span>}
      <span className="text-2xl font-semibold font-mono tabular-nums">
        {value !== undefined ? `${Number(value).toFixed(1)}${suffix || ''}` : '-'}
      </span>
      {hint && <span className="text-xs text-muted-foreground mt-1">{hint}</span>}
    </div>
  );
};

export default OperationPage;
