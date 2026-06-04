import { useState, useEffect, useCallback, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { ColumnsType } from 'antd/es/table';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { ArrowRight } from 'lucide-react';
import MetricLabel from '@client/src/components/MetricLabel';
import {
  getCostSummary,
  getCostOptimizations,
  getAttribution,
  batchUpdateAttribution,
  updateOptimizationStatus,
  redetectOptimization,
  detectOptimizations,
} from '@client/src/api/cloud-cost';
import type {
  CostSummaryResponse,
  CostOptimizationItem,
  AttributionItem,
} from '@shared/api.interface';
import { TrendingUp, TrendingDown, Minus, Loader2, Settings, Pencil, RefreshCw, Zap, ArrowDown, ArrowUp, Brain } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CanRole, useAuth, ROLE_SUBJECT } from '@/lib/auth';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import { Input } from '@client/src/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@client/src/components/ui/dialog';
import { Label } from '@client/src/components/ui/label';
import AttributionCharts from './AttributionCharts';
import { Calendar } from '@client/src/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/components/ui/popover';
import { CalendarIcon } from 'lucide-react';
import dayjs from 'dayjs';

const CATEGORY_MAP: Record<string, { label: string; color: string }> = {
  idle_resource: { label: '闲置资源', color: 'bg-gray-100 text-gray-700 border-gray-200' },
  oversized: { label: '规格过大', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  undersized: { label: '规格不足', color: 'bg-red-100 text-red-700 border-red-200' },
  modernizable: { label: '可现代化', color: 'bg-blue-100 text-blue-700 border-blue-200' },
  paas_candidate: { label: '可PaaS化', color: 'bg-purple-100 text-purple-700 border-purple-200' },
  reserved_candidate: { label: '可预留', color: 'bg-teal-100 text-teal-700 border-teal-200' },
};

const OPT_STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: '待处理', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  adopted: { label: '已采纳', color: 'bg-green-100 text-green-700 border-green-200' },
  dismissed: { label: '已忽略', color: 'bg-gray-100 text-gray-500 border-gray-200' },
};

function formatAmount(amount: number): string {
  if (amount >= 10000) {
    return `¥${(amount / 10000).toFixed(2)}万`;
  }
  return `¥${amount.toFixed(2)}`;
}

function RatioIndicator({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-xs text-muted-foreground">暂无数据</span>;
  }
  if (value > 0) {
    return (
      <span className="text-red-500 text-xs flex items-center gap-1">
        <TrendingUp className="h-3 w-3" />+{value.toFixed(1)}%
      </span>
    );
  }
  if (value < 0) {
    return (
      <span className="text-green-500 text-xs flex items-center gap-1">
        <TrendingDown className="h-3 w-3" />{value.toFixed(1)}%
      </span>
    );
  }
  return (
    <span className="text-muted-foreground text-xs flex items-center gap-1">
      <Minus className="h-3 w-3" />0.0%
    </span>
  );
}

function CompareMetric({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-center gap-1.5">
      <RatioIndicator value={value} />
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function formatSignedAmount(amount: number): string {
  const prefix = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${prefix}${formatAmount(Math.abs(amount))}`;
}

function TrendInsightList({ items }: { items: CostSummaryResponse['trendInsights'] }) {
  const sortedItems = [...(items ?? [])].reverse();
  const [expanded, setExpanded] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('latest');
  const visibleItems = selectedPeriod === 'latest'
    ? sortedItems.slice(0, expanded ? sortedItems.length : 2)
    : sortedItems.filter((item) => item.period === selectedPeriod);

  if (sortedItems.length === 0) {
    return (
      <Card className="border-l-4 border-l-primary">
        <CardContent className="flex h-24 items-center justify-center text-sm text-muted-foreground">
          当前筛选范围内至少需要两个成本月份，才能生成环比原因洞察
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-l-4 border-l-primary">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">成本变动洞察</CardTitle>
        <div className="flex items-center gap-2">
          <Select value={selectedPeriod} onValueChange={(value) => { setSelectedPeriod(value); setExpanded(false); }}>
            <SelectTrigger className="h-7 w-[150px] text-xs">
              <SelectValue placeholder="选择月份" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">最近月份</SelectItem>
              {sortedItems.map((item) => (
                <SelectItem key={item.period} value={item.period}>
                  {item.previousPeriod} → {item.period}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedPeriod === 'latest' && sortedItems.length > 2 && (
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setExpanded((value) => !value)}>
              {expanded ? '收起' : `展开历史(${sortedItems.length})`}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {visibleItems.map((item) => {
          const isUp = item.direction === 'up';
          const isDown = item.direction === 'down';
          const drivers = item.drivers ?? [];
          const deltaAmount = Number(item.deltaAmount ?? 0);
          const deltaRate = typeof item.deltaRate === 'number' && Number.isFinite(item.deltaRate) ? item.deltaRate : null;
          const mainTone = isUp
            ? 'border-red-200 bg-red-50/40'
            : isDown
              ? 'border-green-200 bg-green-50/40'
              : 'border-border bg-muted/20';
          const amountTone = isUp ? 'text-red-600' : isDown ? 'text-green-700' : 'text-muted-foreground';
          const progressTone = isUp ? 'bg-red-500' : isDown ? 'bg-green-600' : 'bg-muted-foreground';
          const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
          return (
            <div key={`${item.previousPeriod}-${item.period}`} className={`rounded-md border p-3 ${mainTone}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon className={`size-4 ${amountTone}`} />
                    <span className="text-sm font-semibold">{item.previousPeriod} → {item.period}</span>
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground" title={item.summary}>
                    {item.summary}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`text-lg font-semibold font-mono tabular-nums ${amountTone}`}>
                    {formatSignedAmount(deltaAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {deltaRate !== null ? `${deltaRate > 0 ? '+' : ''}${deltaRate.toFixed(1)}%` : '无基期'}
                  </div>
                </div>
              </div>
              {drivers.length > 0 && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
                  {drivers.slice(0, 4).map((driver) => {
                    const breakdowns = driver.breakdowns ?? [];
                    const driverDelta = Number(driver.deltaAmount ?? 0);
                    const driverContribution = Number(driver.contributionRate ?? 0);
                    const driverTone = driverDelta >= 0 ? 'text-red-600' : 'text-green-700';
                    const width = Math.min(100, Math.max(8, Math.abs(driverContribution)));
                    const sameDirectionDetails = breakdowns
                      .filter((detail) => driverDelta === 0 || Math.sign(Number(detail.deltaAmount ?? 0)) === Math.sign(driverDelta))
                      .slice(0, 2);
                    const oppositeDirectionDetails = breakdowns
                      .filter((detail) => driverDelta !== 0 && Math.sign(Number(detail.deltaAmount ?? 0)) !== Math.sign(driverDelta))
                      .slice(0, 1);
                    const detailItems = [...sameDirectionDetails, ...oppositeDirectionDetails];
                    return (
                    <div
                      key={`${item.period}-${driver.dimension}-${driver.value}`}
                      className="rounded-md border bg-background px-2.5 py-2"
                      title={`${driver.dimensionName}: ${driver.label}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">{driver.dimensionName}</Badge>
                        <span className={`text-xs font-medium font-mono tabular-nums ${driverTone}`}>
                          {formatSignedAmount(driverDelta)}
                        </span>
                      </div>
                      <div className="mt-1.5 truncate text-xs font-medium">{driver.label}</div>
                      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        负责人：{driver.ownerName || '未指定'}
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${progressTone}`} style={{ width: `${width}%` }} />
                      </div>
                      {detailItems.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {detailItems.map((detail) => {
                            const detailDelta = Number(detail.deltaAmount ?? 0);
                            const detailLabel = detailDelta >= 0 ? '增' : '减';
                            return (
                            <span
                              key={`${item.period}-${driver.dimension}-${driver.value}-${detail.dimension}-${detail.value}`}
                              className="inline-flex max-w-full items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 text-[11px]"
                              title={`${detail.dimensionName}: ${detail.label}`}
                            >
                              <span className={detailDelta >= 0 ? 'shrink-0 text-red-600' : 'shrink-0 text-green-700'}>{detailLabel}</span>
                              <span className="shrink-0 text-muted-foreground">{detail.dimensionName}</span>
                              <span className="truncate">{detail.label}</span>
                              <span className={detailDelta >= 0 ? 'shrink-0 text-red-600' : 'shrink-0 text-green-700'}>
                                {formatSignedAmount(detailDelta)}
                              </span>
                            </span>
                          );
                          })}
                        </div>
                      )}
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

const CloudCostPage: React.FC = () => {
  const navigate = useNavigate();
  const { ability, isLoading: authLoading } = useAuth();
  const { selectedProjectId } = useProjectFilter();
  const canModify =
    !authLoading &&
    (ability.can('maintainer', ROLE_SUBJECT) || ability.can('admin', ROLE_SUBJECT));
  const [summary, setSummary] = useState<CostSummaryResponse | null>(null);
  const [optimizations, setOptimizations] = useState<CostOptimizationItem[]>([]);
  const [optimizationTotal, setOptimizationTotal] = useState(0);
  const [optimizationStat, setOptimizationStat] = useState<{ totalCount: number; totalSavings: number; actualSavings: number; adoptedCount: number; pendingCount: number; dismissedCount: number; categoryCount: Record<string, number>; productCodes: Array<{ code: string; name: string }> }>({ totalCount: 0, totalSavings: 0, actualSavings: 0, adoptedCount: 0, pendingCount: 0, dismissedCount: 0, categoryCount: {}, productCodes: [] });
  const [attribution, setAttribution] = useState<AttributionItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [optLoading, setOptLoading] = useState(false);
  const [attrLoading, setAttrLoading] = useState(false);
  const [optStatus, setOptStatus] = useState<string>('all');
  const [optCategory, setOptCategory] = useState<string>('all');
  const [optProductCode, setOptProductCode] = useState<string>('all');
  const [optSavingsView, setOptSavingsView] = useState<'monthly' | 'yearly'>('monthly');
  const [optTimeRange, setOptTimeRange] = useState<'all' | 'month' | 'quarter' | 'year' | 'custom'>('all');
  const [optCustomStart, setOptCustomStart] = useState<Date | undefined>(undefined);
  const [optCustomEnd, setOptCustomEnd] = useState<Date | undefined>(undefined);
  const [optPage, setOptPage] = useState(1);
  const [detecting, setDetecting] = useState(false);
  const [redetectingId, setRedetectingId] = useState<string | null>(null);
  const optDateRange = useMemo((): { startDate?: string; endDate?: string } => {
    const now = dayjs();
    switch (optTimeRange) {
      case 'all':
        return {};
      case 'month':
        return { startDate: now.startOf('month').format('YYYY-MM-DD'), endDate: now.endOf('month').format('YYYY-MM-DD') };
      case 'quarter': {
        const qMonth = Math.floor(now.month() / 3) * 3;
        return { startDate: now.month(qMonth).startOf('month').format('YYYY-MM-DD'), endDate: now.month(qMonth + 2).endOf('month').format('YYYY-MM-DD') };
      }
      case 'year':
        return { startDate: now.startOf('year').format('YYYY-MM-DD'), endDate: now.endOf('year').format('YYYY-MM-DD') };
      case 'custom':
        return {
          startDate: optCustomStart ? dayjs(optCustomStart).format('YYYY-MM-DD') : undefined,
          endDate: optCustomEnd ? dayjs(optCustomEnd).format('YYYY-MM-DD') : undefined,
        };
      default:
        return {};
    }
  }, [optTimeRange, optCustomStart, optCustomEnd]);
  const optPageSize = 10;
  const [dimension, setDimension] = useState('company');
  const [timeRange, setTimeRange] = useState<'month' | 'quarter' | 'year' | 'custom'>('month');
  const [customStart, setCustomStart] = useState<Date | undefined>(undefined);
  const [customEnd, setCustomEnd] = useState<Date | undefined>(undefined);

  const dateRange = useMemo((): { startDate?: string; endDate?: string } => {
    const now = dayjs();
    switch (timeRange) {
      case 'month':
        return { startDate: now.startOf('month').format('YYYY-MM-DD'), endDate: now.endOf('month').format('YYYY-MM-DD') };
      case 'quarter': {
        const qMonth = Math.floor(now.month() / 3) * 3;
        return { startDate: now.month(qMonth).startOf('month').format('YYYY-MM-DD'), endDate: now.month(qMonth + 2).endOf('month').format('YYYY-MM-DD') };
      }
      case 'year':
        return { startDate: now.startOf('year').format('YYYY-MM-DD'), endDate: now.endOf('year').format('YYYY-MM-DD') };
      case 'custom':
        return {
          startDate: customStart ? dayjs(customStart).format('YYYY-MM-DD') : undefined,
          endDate: customEnd ? dayjs(customEnd).format('YYYY-MM-DD') : undefined,
        };
      default:
        return {};
    }
  }, [timeRange, customStart, customEnd]);

  const fetchSummary = useCallback(async () => {
    try {
      const data = await getCostSummary({ timeDimension: timeRange === 'custom' ? 'month' : timeRange, ...dateRange, projectId: selectedProjectId ?? undefined });
      setSummary(data);
    } catch (err) {
      logger.error('Failed to fetch cost summary', err);
    }
  }, [selectedProjectId, dateRange, timeRange]);

  const fetchOptimizations = useCallback(async () => {
    setOptLoading(true);
    try {
      const params: Record<string, unknown> = {
        page: optPage,
        pageSize: optPageSize,
        projectId: selectedProjectId ?? undefined,
        ...optDateRange,
      };
      if (optStatus !== 'all') params.status = optStatus;
      if (optCategory !== 'all') params.category = optCategory;
      if (optProductCode !== 'all') params.productCode = optProductCode;
      const data = await getCostOptimizations(params);
      setOptimizations(data.items);
      setOptimizationTotal(data.total);
      setOptimizationStat(data.stat);
    } catch (err) {
      logger.error('Failed to fetch optimizations', err);
    } finally {
      setOptLoading(false);
    }
  }, [optPage, optStatus, optCategory, optProductCode, selectedProjectId, optDateRange]);

  const fetchAttribution = useCallback(async () => {
    setAttrLoading(true);
    try {
      const data = await getAttribution({ dimension, ...dateRange, projectId: selectedProjectId ?? undefined });
      setAttribution(data);
    } catch (err) {
      logger.error('Failed to fetch attribution', err);
    } finally {
      setAttrLoading(false);
    }
  }, [dimension, selectedProjectId, dateRange]);

  useEffect(() => {
    const loadAll = async () => {
      await Promise.all([fetchSummary(), fetchOptimizations(), fetchAttribution()]);
      setInitialLoading(false);
    };
    loadAll();
  }, [fetchSummary, fetchOptimizations, fetchAttribution]);

  const trendOption: EChartsOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, data: ['成本金额'] },
    grid: { top: 30, right: 30, bottom: 50, left: 60, containLabel: true },
    xAxis: {
      type: 'category',
      data: summary?.trendData.map((d) => d.date) ?? [],
      boundaryGap: false,
    },
    yAxis: { type: 'value', name: '金额(元)' },
    series: [
      {
        name: '成本金额',
        type: 'line',
        smooth: true,
        data: summary?.trendData.map((d) => d.amount) ?? [],
        itemStyle: { color: '#1890ff' },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(24,144,255,0.3)' }, { offset: 1, color: 'rgba(24,144,255,0.05)' }] } },
      },
    ],
  };

  const barOption: EChartsOption = {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { top: 20, right: 30, bottom: 20, left: 120, containLabel: true },
    xAxis: { type: 'value', name: '金额(元)', boundaryGap: [0, 0] as [number, number] },
    yAxis: {
      type: 'category',
      data: [...(summary?.topAccounts.map((a) => a.accountName && a.accountId ? `${a.accountName} (${a.accountId})` : (a.accountName ?? a.accountId ?? '')) ?? [])].reverse(),
      axisLabel: { width: 100, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        data: [...(summary?.topAccounts.map((a) => a.amount) ?? [])].reverse(),
        itemStyle: { color: '#1890ff' },
      },
    ],
  };

  const pieOption: EChartsOption = {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    series: [
      {
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['50%', '45%'],
        label: { show: false },
        emphasis: { label: { show: false } },
        data: (summary?.topResourceTypes ?? []).map((t) => ({
          name: t.typeName || t.type || '未知',
          value: t.amount,
          type: t.type,
        })),
        color: ['#1890ff', '#52c41a', '#faad14', '#722ed1', '#13c2c2'],
      },
    ],
  };

  const optimizationColumns: ColumnsType<CostOptimizationItem> = [
    {
      title: '资源',
      key: 'resource',
      width: 180,
      render: (_: unknown, record: CostOptimizationItem) => (
        <span className="font-medium text-sm">{record.productName || record.productCode}</span>
      ),
    },
    {
      title: '优化类型',
      dataIndex: 'category',
      key: 'category',
      width: 110,
      render: (val: string) => {
        const cfg = CATEGORY_MAP[val];
        if (!cfg) return val;
        return <Badge className={cfg.color}>{cfg.label}</Badge>;
      },
    },
    {
      title: '当前配置',
      dataIndex: 'currentSpec',
      key: 'currentSpec',
      width: 240,
      render: (val: string) => (
        <span className="font-mono text-sm" title={val}>{val}</span>
      ),
    },
    {
      title: '推荐配置',
      dataIndex: 'recommendedSpec',
      key: 'recommendedSpec',
      width: 240,
      render: (val: string) => (
        <span className="font-mono text-sm text-green-700" title={val}>{val}</span>
      ),
    },
    {
      title: '成本对比',
      key: 'costCompare',
      width: 200,
      render: (_: unknown, record: CostOptimizationItem) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground w-12">优化前</span>
            <span className="font-mono font-medium">{formatAmount(record.monthlyCostBefore)}</span>
            <span className="text-muted-foreground">/月</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground w-12">优化后</span>
            {record.monthlyCostAfter === 0
              ? <span className="text-green-600 font-medium">已释放</span>
              : <span className="font-mono font-medium text-green-600">{formatAmount(record.monthlyCostAfter)}</span>}
            <span className="text-muted-foreground">/月</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground w-12">节约</span>
            {record.monthlySavings > 0
              ? <span className="text-green-600 font-semibold flex items-center gap-0.5"><ArrowDown className="h-3 w-3" />{formatAmount(record.monthlySavings)}</span>
              : record.monthlySavings < 0
                ? <span className="text-orange-600 font-medium flex items-center gap-0.5"><ArrowUp className="h-3 w-3" />{formatAmount(Math.abs(record.monthlySavings))}</span>
                : <span className="text-muted-foreground">无变化</span>}
          </div>
        </div>
      ),
    },
    {
      title: 'AI分析依据',
      dataIndex: 'suggestion',
      key: 'suggestion',
      width: 300,
      render: (val: string) => {
        const shortText = val.split('\n')[0].replace(/^#+\s*/, '').replace(/^\*\*.*?\*\*[:：]?\s*/, '').trim();
        return (
          <div className="flex items-start gap-2">
            <Brain className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <span className="text-sm text-muted-foreground line-clamp-3" title={val}>{shortText}</span>
          </div>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (val: string, record: CostOptimizationItem) => {
        if (val === 'pending') {
          if (canModify) {
            return (
              <Select
                value="pending"
                onValueChange={async (newStatus) => {
                  try {
                    await updateOptimizationStatus(record.id, newStatus);
                    toast.success('状态更新成功');
                    fetchOptimizations();
                  } catch (err) {
                    logger.error('Failed to update optimization status', err);
                    toast.error('状态更新失败');
                  }
                }}
              >
                <SelectTrigger className="h-7 w-[90px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">待处理</SelectItem>
                  <SelectItem value="adopted">已采纳</SelectItem>
                  <SelectItem value="dismissed">已忽略</SelectItem>
                </SelectContent>
              </Select>
            );
          }
          return <Badge className={OPT_STATUS_MAP.pending.color}>待处理</Badge>;
        }
        const cfg = OPT_STATUS_MAP[val] ?? OPT_STATUS_MAP.pending;
        return <Badge className={cfg.color}>{cfg.label}</Badge>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 70,
      render: (_: unknown, record: CostOptimizationItem) => (
        <Button
          variant="ghost"
          size="sm"
          disabled={redetectingId === record.id}
          onClick={async () => {
            setRedetectingId(record.id);
            try {
              await redetectOptimization(record.id);
              toast.success('重新检测完成');
              fetchOptimizations();
            } catch (err) {
              logger.error('Failed to redetect', err);
              toast.error('重新检测失败');
            } finally {
              setRedetectingId(null);
            }
          }}
        >
          {redetectingId === record.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      ),
    },
  ];

  const dimensionTitleMap: Record<string, string> = {
    company: '所属公司',
    costCenter: '成本中心',
    owner: '负责人',
    product: '产品',
    account: '关联账号',
  };

  const [editRow, setEditRow] = useState<AttributionItem | null>(null);
  const [editCompany, setEditCompany] = useState('');
  const [editCostCenter, setEditCostCenter] = useState('');
  const [editOwner, setEditOwner] = useState<string | null>(null);
  const [savingAttribution, setSavingAttribution] = useState(false);

  const openAttributionEdit = (record: AttributionItem) => {
    setEditRow(record);
    setEditCompany(record.belongCompany ?? '');
    setEditCostCenter(record.costCenter ?? '');
    setEditOwner(record.owner || null);
  };

  const handleSaveAttribution = async () => {
    if (!editRow) return;
    setSavingAttribution(true);
    try {
      await batchUpdateAttribution({
        dimension,
        dimensionValue: editRow.dimensionValue,
        rawDimensionValue: editRow.rawDimensionValue,
        projectId: selectedProjectId ?? undefined,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        belongCompany: editCompany,
        costCenter: editCostCenter,
        owner: editOwner ?? '',
      });
      toast.success('归属信息已更新，已应用到当前筛选范围内的账单');
      setEditRow(null);
      fetchAttribution();
    } catch (err) {
      logger.error('更新归属信息失败', err);
      toast.error('更新失败');
    } finally {
      setSavingAttribution(false);
    }
  };

  const buildBillPath = useCallback((filters: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    if (dateRange.startDate) params.set('startDate', dateRange.startDate);
    if (dateRange.endDate) params.set('endDate', dateRange.endDate);
    const query = params.toString();
    return query ? `/cloud-cost/bill?${query}` : '/cloud-cost/bill';
  }, [dateRange]);

  const attributionColumns: ColumnsType<AttributionItem> = [
    {
      title: dimensionTitleMap[dimension] || '维度值',
      dataIndex: 'dimensionValue',
      key: 'dimensionValue',
      width: 200,
      render: (val: string, record: AttributionItem) => {
        if (dimension === 'owner' && val) {
          return <span>{val}</span>;
        }
        if (dimension === 'account' && record.linkedAccountName) {
          return (
            <div>
              <div className="font-medium">{record.linkedAccountName}</div>
              <div className="text-xs text-muted-foreground">{val}</div>
            </div>
          );
        }
        return <span>{val || '-'}</span>;
      },
    },
    {
      title: '所属公司',
      dataIndex: 'belongCompany',
      key: 'belongCompany',
      width: 120,
      render: (val: string) => <span className="text-sm">{val || '-'}</span>,
    },
    {
      title: '成本中心',
      dataIndex: 'costCenter',
      key: 'costCenter',
      width: 120,
      render: (val: string) => <span className="text-sm">{val || '-'}</span>,
    },
    {
      title: '负责人',
      dataIndex: 'owner',
      key: 'owner',
      width: 120,
      render: (val: string) => <span className="text-sm">{val || '-'}</span>,
    },
    {
      title: '当前金额',
      dataIndex: 'currentAmount',
      key: 'currentAmount',
      width: 140,
      render: (val: number) => <span className="font-mono tabular-nums font-medium">{formatAmount(val)}</span>,
    },
    {
      title: '上期金额',
      dataIndex: 'previousAmount',
      key: 'previousAmount',
      width: 140,
      render: (val: number | null) => val !== null ? <span className="font-mono tabular-nums text-muted-foreground">{formatAmount(val)}</span> : <span className="text-muted-foreground">-</span>,
    },
    {
      title: '环比变化',
      dataIndex: 'ratio',
      key: 'ratio',
      width: 120,
      render: (val: number | null) => val !== null ? <RatioIndicator value={val} /> : <span className="text-muted-foreground">-</span>,
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_: unknown, record: AttributionItem) => (
        <div className="flex items-center gap-1">
          <CanRole roles={['maintainer', 'admin']} fallback={null}>
            <Button variant="ghost" size="icon" className="size-7" onClick={() => openAttributionEdit(record)}>
              <Pencil className="size-3.5" />
            </Button>
          </CanRole>
          <Button variant="ghost" size="sm" className="text-xs gap-1" onClick={() => {
            const params = new URLSearchParams();
            if (dimension === 'company') params.set('belongCompany', record.dimensionValue);
            else if (dimension === 'costCenter') params.set('costCenter', record.dimensionValue);
            else if (dimension === 'owner' && record.dimensionValue) params.set('owner', record.dimensionValue);
            else if (dimension === 'product') params.set('productCode', record.dimensionValue);
            else if (dimension === 'account') params.set('linkedAccountId', record.rawDimensionValue || record.dimensionValue);
            if (dateRange.startDate) params.set('startDate', dateRange.startDate);
            if (dateRange.endDate) params.set('endDate', dateRange.endDate);
            navigate(`/cloud-cost/bill?${params.toString()}`);
          }}>
            明细 <ArrowRight className="size-3" />
          </Button>
        </div>
      ),
    },
  ];

  if (initialLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">加载中...</span>
      </div>
    );
  }

  const trendPointCount = summary?.trendData.length ?? 0;
  const yearOnYearValue = trendPointCount >= 13 ? summary?.yearOnYear ?? 0 : null;
  const monthOnMonthValue = trendPointCount >= 2 ? summary?.monthOnMonth ?? 0 : null;

  return (
      <div className="flex flex-col gap-6 p-6">
        {/* 成本概览区 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">成本概览</h2>
              <p className="text-sm text-muted-foreground mt-0.5">查看项目成本趋势与分布</p>
            </div>
          <div className="flex items-center gap-2">
            {[{ key: 'month' as const, label: '本月' }, { key: 'quarter' as const, label: '本季' }, { key: 'year' as const, label: '本年' }].map((item) => (
              <Button
                key={item.key}
                variant={timeRange === item.key ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTimeRange(item.key)}
              >
                {item.label}
              </Button>
            ))}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant={timeRange === 'custom' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setTimeRange('custom')}
                >
                  <CalendarIcon className="size-3.5" />
                  {customStart && customEnd
                    ? `${dayjs(customStart).format('MM/DD')}-${dayjs(customEnd).format('MM/DD')}`
                    : '自定义'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="range"
                  selected={{ from: customStart, to: customEnd }}
                  onSelect={(range) => {
                    setCustomStart(range?.from);
                    setCustomEnd(range?.to);
                  }}
                  numberOfMonths={2}
                />
              </PopoverContent>
            </Popover>
            <div className="w-px h-5 bg-border mx-1" />
            <CanRole roles={['maintainer', 'admin']} fallback={null}>
              <Button variant="ghost" size="icon" onClick={() => navigate('/settings?tab=cost')} title="成本配置">
                <Settings className="size-4" />
              </Button>
            </CanRole>
            <Button variant="outline" size="sm" onClick={() => navigate(buildBillPath({}))}>
              查看全部账单
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-4">
          {/* 总金额卡片 */}
          <Card className="self-start border border-primary/30 bg-card">
            <CardHeader className="pb-2">
              <MetricLabel label="总成本" tip="选定时间范围内所有云资源费用总和" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold font-mono tabular-nums">
                {formatAmount(summary?.totalAmount ?? 0)}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <CompareMetric label="同比" value={yearOnYearValue} />
                <CompareMetric label="环比" value={monthOnMonthValue} />
              </div>
            </CardContent>
          </Card>
          {/* 趋势图 */}
          <Card className="lg:col-span-3 border-l-4 border-l-primary">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">成本趋势</CardTitle>
            </CardHeader>
            <CardContent>
              <ReactECharts option={trendOption} theme="ud" style={{ height: 300 }} />
            </CardContent>
          </Card>
        </div>
        <div className="mb-4">
          <TrendInsightList items={summary?.trendInsights ?? []} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top5账号 */}
          <Card className="cursor-pointer border-l-4 border-l-primary">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Top5 账号</CardTitle>
            </CardHeader>
            <CardContent>
              <ReactECharts
                option={barOption}
                theme="ud"
                style={{ height: 300 }}
                onEvents={{
                  click: (params: unknown) => {
                    const p = params as { name?: string; dataIndex?: number };
                    if (p.dataIndex !== undefined && summary?.topAccounts) {
                      const reversedIndex = summary.topAccounts.length - 1 - p.dataIndex;
                      const account = summary.topAccounts[reversedIndex];
                      if (account?.accountId) {
                        navigate(buildBillPath({ accountId: account.accountId, linkedAccountId: account.accountId }));
                      }
                    }
                  },
                }}
              />
            </CardContent>
          </Card>
          {/* Top5资源类型 */}
          <Card className="cursor-pointer border-l-4 border-l-primary">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Top5 资源类型</CardTitle>
            </CardHeader>
            <CardContent>
              <ReactECharts
                option={pieOption}
                theme="ud"
                style={{ height: 300 }}
                onEvents={{
                  click: (params: unknown) => {
                    const p = params as { name?: string; data?: { type?: string } };
                    if (p.data?.type) {
                      navigate(buildBillPath({ resourceType: p.data.type, productCode: p.data.type }));
                    }
                  },
                }}
              />
            </CardContent>
          </Card>
        </div>
      </div>

        {/* 成本归属图表区 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">成本归属分布</h2>
              <p className="text-sm text-muted-foreground mt-0.5">各维度成本归集可视化</p>
            </div>
          </div>
          <AttributionCharts startDate={dateRange.startDate} endDate={dateRange.endDate} />
        </div>

        {/* 优化建议区 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">优化建议</h2>
              <p className="text-sm text-muted-foreground mt-0.5">按产品维度分析资源利用率，AI生成优化建议与成本节约对比</p>
            </div>
            <div className="flex gap-2">
              <Select value={optProductCode} onValueChange={(v) => { setOptProductCode(v); setOptPage(1); }}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="资源类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部资源</SelectItem>
                  {optimizationStat.productCodes.map((p) => (
                    <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={optCategory} onValueChange={(v) => { setOptCategory(v); setOptPage(1); }}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="筛选类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  {Object.entries(CATEGORY_MAP).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={optStatus} onValueChange={(v) => { setOptStatus(v); setOptPage(1); }}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue placeholder="筛选状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="pending">待处理</SelectItem>
                  <SelectItem value="adopted">已采纳</SelectItem>
                  <SelectItem value="dismissed">已忽略</SelectItem>
                </SelectContent>
              </Select>
              {canModify && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={detecting}
                  onClick={async () => {
                    setDetecting(true);
                    try {
                      const result = await detectOptimizations(selectedProjectId ?? undefined);
                      toast.success(`检测完成，新增${result.created}条优化建议`);
                      fetchOptimizations();
                    } catch (err) {
                      logger.error('Failed to detect optimizations', err);
                      toast.error('检测失败');
                    } finally {
                      setDetecting(false);
                    }
                  }}
                >
                  {detecting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Zap className="h-4 w-4 mr-1" />}
                  一键检测
                </Button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 mb-4">
            <div className="flex bg-muted rounded-md p-0.5">
              <button
                className={`px-3 py-1 text-sm rounded-sm ${optSavingsView === 'monthly' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground'}`}
                onClick={() => setOptSavingsView('monthly')}
              >
                月度
              </button>
              <button
                className={`px-3 py-1 text-sm rounded-sm ${optSavingsView === 'yearly' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground'}`}
                onClick={() => setOptSavingsView('yearly')}
              >
                年度
              </button>
            </div>
            <div className="w-px h-5 bg-border" />
            {[{ key: 'all' as const, label: '全部时间' }, { key: 'month' as const, label: '本月' }, { key: 'quarter' as const, label: '本季' }, { key: 'year' as const, label: '本年' }].map((item) => (
              <Button
                key={item.key}
                variant={optTimeRange === item.key ? 'default' : 'outline'}
                size="sm"
                onClick={() => { setOptTimeRange(item.key); setOptPage(1); }}
              >
                {item.label}
              </Button>
            ))}
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant={optTimeRange === 'custom' ? 'default' : 'outline'}
                  size="sm"
                  className="gap-1.5"
                  onClick={() => { setOptTimeRange('custom'); setOptPage(1); }}
                >
                  <CalendarIcon className="size-3.5" />
                  {optCustomStart && optCustomEnd
                    ? `${dayjs(optCustomStart).format('MM/DD')}-${dayjs(optCustomEnd).format('MM/DD')}`
                    : '自定义'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="range"
                  selected={{ from: optCustomStart, to: optCustomEnd }}
                  onSelect={(range) => {
                    setOptCustomStart(range?.from);
                    setOptCustomEnd(range?.to);
                    setOptPage(1);
                  }}
                  numberOfMonths={2}
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="grid grid-cols-5 gap-3 mb-4">
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="text-sm text-muted-foreground">优化建议总数</div>
                <div className="text-2xl font-semibold mt-1">{optimizationStat.totalCount}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="text-sm text-muted-foreground">{optSavingsView === 'monthly' ? '预计月度可节约' : '预计年度可节约'}</div>
                <div className="text-2xl font-semibold mt-1 text-green-600">{formatAmount(optSavingsView === 'yearly' ? optimizationStat.totalSavings * 12 : optimizationStat.totalSavings)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="text-sm text-muted-foreground">{optSavingsView === 'monthly' ? '实际月度已节约' : '实际年度已节约'}</div>
                <div className="text-2xl font-semibold mt-1 text-emerald-600">{formatAmount(optSavingsView === 'yearly' ? optimizationStat.actualSavings * 12 : optimizationStat.actualSavings)}<span className="text-sm font-normal text-muted-foreground ml-1">（{optimizationStat.adoptedCount}项已采纳）</span></div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="text-sm text-muted-foreground">待处理</div>
                <div className="text-2xl font-semibold mt-1 text-orange-600">{optimizationStat.pendingCount}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="text-sm text-muted-foreground">已忽略</div>
                <div className="text-2xl font-semibold mt-1 text-gray-500">{optimizationStat.dismissedCount}</div>
              </CardContent>
            </Card>
          </div>
          <div className="relative">
            {optLoading && (
              <div className="absolute inset-0 bg-background/60 flex items-center justify-center z-10 rounded-lg">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            )}
            <Card className="border-l-4 border-l-emerald-500">
              <CardContent className="pt-4">
                <Table
                  columns={optimizationColumns}
                  dataSource={optimizations}
                  rowKey="id"
                  pagination={{
                    current: optPage,
                    pageSize: optPageSize,
                    total: optimizationTotal,
                    onChange: (page: number) => setOptPage(page),
                    showSizeChanger: false,
                  }}
                />
              </CardContent>
            </Card>
          </div>
        </div>

      {/* 成本归属区 */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">成本归属</h2>
            <p className="text-sm text-muted-foreground mt-0.5">按维度归集与对比成本数据</p>
          </div>
          <div className="flex gap-2">
            {[
              { key: 'company', label: '按公司' },
              { key: 'costCenter', label: '按成本中心' },
              { key: 'owner', label: '按负责人' },
              { key: 'product', label: '按产品' },
              { key: 'account', label: '按账号' },
            ].map((item) => (
              <Button
                key={item.key}
                variant={dimension === item.key ? 'default' : 'outline'}
                size="sm"
                onClick={() => setDimension(item.key)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>
        <div className="relative">
          {attrLoading && (
            <div className="absolute inset-0 bg-background/60 flex items-center justify-center z-10 rounded-lg">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}
          <Card className="border-l-4 border-l-blue-500">
            <CardContent className="pt-4">
              <Table
                columns={attributionColumns}
                dataSource={attribution}
                rowKey="dimensionValue"
                pagination={false}
                locale={{ emptyText: '当前筛选范围内暂无成本归属数据' }}
              />
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={!!editRow} onOpenChange={(open) => { if (!open) setEditRow(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑归属信息 — {editRow ? (dimension === 'account' ? (editRow.linkedAccountName || editRow.dimensionValue) : editRow.dimensionValue) : ''}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>所属公司</Label>
              <Input value={editCompany} onChange={(e) => setEditCompany(e.target.value)} placeholder="输入所属公司" />
            </div>
            <div className="space-y-2">
              <Label>成本中心</Label>
              <Input value={editCostCenter} onChange={(e) => setEditCostCenter(e.target.value)} placeholder="输入成本中心" />
            </div>
            <div className="space-y-2">
              <Label>负责人</Label>
              <Input value={editOwner ?? ''} onChange={(e) => setEditOwner(e.target.value)} placeholder="输入负责人姓名" />
            </div>
            <p className="text-xs text-muted-foreground">保存后将应用到该维度下所有账单项</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)}>取消</Button>
            <Button onClick={handleSaveAttribution} disabled={savingAttribution}>
              {savingAttribution && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CloudCostPage;
