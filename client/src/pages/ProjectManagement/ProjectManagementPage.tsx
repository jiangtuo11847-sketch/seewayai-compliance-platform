import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import { Badge } from '@client/src/components/ui/badge';
import { Input } from '@client/src/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { Search } from 'lucide-react';
import { format } from 'date-fns';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@/lib/api-client';
import { useProjectFilter } from '@/hooks/useProjectFilter';
import type {
  ProjectItem,
  ReceiptProgressResponse,
  PaymentProgressResponse,
  ManhourBurnupResponse,
  FinanceOverviewResponse,
} from '@shared/api.interface';
import { getFinanceOverview } from '@/api/project';
import FinanceOverviewSection from './FinanceOverviewSection';
import ProjectDetailPanel from './ProjectDetailPanel';

const STATUS_MAP: Record<string, { label: string; variant: 'blue' | 'green' | 'gray' | 'orange' }> = {
  planning: { label: '规划中', variant: 'blue' },
  active: { label: '进行中', variant: 'green' },
  completed: { label: '已完成', variant: 'gray' },
  suspended: { label: '已暂停', variant: 'orange' },
};

const VARIANT_CLASS: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
  green: 'bg-green-100 text-green-700 hover:bg-green-200',
  gray: 'bg-gray-100 text-gray-700 hover:bg-gray-200',
  orange: 'bg-orange-100 text-orange-700 hover:bg-orange-200',
};

function getHealthMeta(score: number) {
  if (score >= 80) return { label: '健康', className: 'bg-green-100 text-green-700', bar: 'bg-green-500' };
  if (score >= 60) return { label: '关注', className: 'bg-orange-100 text-orange-700', bar: 'bg-orange-500' };
  return { label: '风险', className: 'bg-red-100 text-red-700', bar: 'bg-red-500' };
}

const ProjectManagementPage: React.FC = () => {
  const { selectedProjectId, setSelectedProjectId, refresh: refreshProjectFilter } = useProjectFilter();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [financeOverview, setFinanceOverview] = useState<FinanceOverviewResponse | null>(null);

  const [receiptData, setReceiptData] = useState<ReceiptProgressResponse | null>(null);
  const [paymentData, setPaymentData] = useState<PaymentProgressResponse | null>(null);
  const [manhourData, setManhourData] = useState<ManhourBurnupResponse | null>(null);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axiosForBackend({
        url: '/api/projects',
        method: 'GET',
        params: {
          page,
          pageSize,
          status: statusFilter === 'all' ? undefined : statusFilter,
          projectId: selectedProjectId || undefined,
        },
      });
      const data = res.data;
      let items: ProjectItem[] = data.items ?? [];
      if (searchText) {
        const kw = searchText.toLowerCase();
        items = items.filter(
          (p: ProjectItem) =>
            p.projectName.toLowerCase().includes(kw) ||
            p.projectCode.toLowerCase().includes(kw),
        );
      }
      setProjects(items);
      setTotal(data.total ?? 0);
    } catch (err) {
      logger.error('获取项目列表失败', err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, searchText, selectedProjectId]);

  const fetchFinanceOverview = useCallback(async () => {
    try {
      const data = await getFinanceOverview(selectedProjectId ?? undefined);
      setFinanceOverview(data);
    } catch (err) {
      logger.error('获取财务概览失败', err);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    fetchFinanceOverview();
  }, [fetchFinanceOverview]);

  useEffect(() => {
    const projectIdFromUrl = searchParams.get('id');
    if (projectIdFromUrl && projectIdFromUrl !== selectedProjectId) {
      setSelectedProjectId(projectIdFromUrl);
    }
  }, [searchParams, selectedProjectId, setSelectedProjectId]);

  const fetchDetail = useCallback(async (projectId: string) => {
    setDetailLoading(true);
    try {
      const [receipt, payment, manhour] = await Promise.all([
        axiosForBackend({ url: `/api/projects/${projectId}/receipt-progress`, method: 'GET' }),
        axiosForBackend({ url: `/api/projects/${projectId}/payment-progress`, method: 'GET' }),
        axiosForBackend({ url: `/api/projects/${projectId}/manhour-burnup`, method: 'GET' }),
      ]);
      setReceiptData(receipt.data ?? null);
      setPaymentData(payment.data ?? null);
      setManhourData(manhour.data ?? null);
    } catch (err) {
      logger.error('获取项目详情失败', err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleSelectProject = (record: ProjectItem) => {
    setActiveProject(record);
    fetchDetail(record.id);
  };

  useEffect(() => {
    if (selectedProjectId && projects.length === 1) {
      const p = projects[0];
      setActiveProject(p);
      fetchDetail(p.id);
    } else if (!selectedProjectId) {
      setActiveProject(null);
    }
  }, [selectedProjectId, projects, fetchDetail]);

  const financeHealthByProjectId = React.useMemo(() => {
    return new Map((financeOverview?.projectHealth ?? []).map((item) => [item.projectId, item]));
  }, [financeOverview]);

  const columns = [
    { title: '项目编号', dataIndex: 'projectCode', key: 'projectCode', width: 120 },
    { title: '项目名称', dataIndex: 'projectName', key: 'projectName', width: 260, ellipsis: true },
    {
      title: '财务健康',
      key: 'financeHealth',
      width: 160,
      render: (_: unknown, record: ProjectItem) => {
        const health = financeHealthByProjectId.get(record.id);
        if (!health) return <span className="text-muted-foreground">-</span>;
        const meta = getHealthMeta(health.healthScore);
        return (
          <button
            type="button"
            className="w-full text-left"
            onClick={(event) => {
              event.stopPropagation();
              handleSelectProject(record);
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold tabular-nums">{health.healthScore}分</span>
              <Badge className={meta.className}>{meta.label}</Badge>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full ${meta.bar}`} style={{ width: `${Math.max(0, Math.min(100, health.healthScore))}%` }} />
            </div>
          </button>
        );
      },
    },
    {
      title: '逾期节点',
      key: 'overdueNodes',
      width: 120,
      render: (_: unknown, record: ProjectItem) => {
        const health = financeHealthByProjectId.get(record.id);
        if (!health) return <span className="text-muted-foreground">-</span>;
        const hasRisk = health.overdueNodes > 0;
        return (
          <div className={hasRisk ? 'font-medium text-red-600' : 'text-muted-foreground'}>
            <span className="font-mono tabular-nums">{health.overdueNodes}</span>
            <span className="mx-1 text-muted-foreground">/</span>
            <span className="font-mono tabular-nums">{health.totalNodes}</span>
          </div>
        );
      },
    },
    {
      title: '工时燃尽',
      key: 'burnRate',
      width: 130,
      render: (_: unknown, record: ProjectItem) => {
        const health = financeHealthByProjectId.get(record.id);
        if (!health) return <span className="text-muted-foreground">-</span>;
        const burnRate = Math.round(health.burnRate * 100);
        return (
          <div>
            <div className="font-mono text-sm tabular-nums">{burnRate}%</div>
            <div className="mt-1 text-xs text-muted-foreground">
              剩余 {Math.max(0, Math.round(health.remainingHours)).toLocaleString()}h
            </div>
          </div>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => {
        const m = STATUS_MAP[status];
        if (!m) return status;
        return <Badge className={VARIANT_CLASS[m.variant]}>{m.label}</Badge>;
      },
    },
    {
      title: '起止时间',
      key: 'dateRange',
      width: 220,
      render: (_: unknown, record: ProjectItem) => {
        const s = record.startDate ? format(new Date(record.startDate), 'yyyy-MM-dd') : '-';
        const e = record.endDate ? format(new Date(record.endDate), 'yyyy-MM-dd') : '-';
        return `${s} ~ ${e}`;
      },
    },
    {
      title: '负责人',
      dataIndex: 'owner',
      key: 'owner',
      width: 140,
      render: (ownerId: string) => (ownerId ? <UserDisplay userId={ownerId} /> : '-'),
    },
  ];

  return (
    <div className="flex h-full gap-4 p-4">
      <div className="flex-1 flex flex-col min-w-0 overflow-auto">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-semibold">项目财务管理</h1>
        </div>

        {financeOverview && <FinanceOverviewSection overview={financeOverview} />}

        <div className="flex gap-3 mt-4 mb-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="搜索项目名称/编号"
              className="pl-9"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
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

        <div className="flex-1 min-h-0">
          <Table
            columns={columns}
            dataSource={projects}
            rowKey="id"
            loading={loading}
            tableLayout="fixed"
            scroll={{ x: 1250 }}
            pagination={{
              current: page,
              pageSize,
              total,
              onChange: (p: number) => setPage(p),
            }}
            onRow={(record: ProjectItem) => ({
              onClick: () => handleSelectProject(record),
              className: 'cursor-pointer',
            })}
          />
        </div>
      </div>

      {activeProject && (
        <ProjectDetailPanel
          activeProject={activeProject}
          detailLoading={detailLoading}
          receiptData={receiptData}
          paymentData={paymentData}
          manhourData={manhourData}
          healthData={financeOverview?.projectHealth?.find((h: any) => h.projectId === activeProject.id) ?? null}
          onRefresh={() => {
            fetchDetail(activeProject.id);
            fetchFinanceOverview();
            refreshProjectFilter();
          }}
        />
      )}
    </div>
  );
};

export default ProjectManagementPage;
