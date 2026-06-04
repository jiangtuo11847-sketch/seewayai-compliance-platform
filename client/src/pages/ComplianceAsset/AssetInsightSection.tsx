import { useCallback, useEffect, useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { useNavigate } from 'react-router-dom';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { AlertTriangle, Boxes, CalendarClock, Database, Link2, ShieldAlert, UserRoundCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import * as assetApi from '@client/src/api/asset';
import type { AssetDistributionItem, AssetInsightAction, AssetInsightResponse, AssetInsightSeverity } from '@shared/api.interface';

interface AssetInsightSectionProps {
  projectId?: string;
  onAssetDrill: (params: { assetType: 'hardware' | 'cloud'; typeFilter?: string; issueFilter?: string; issueLabel?: string }) => void;
}

const severityClass: Record<AssetInsightSeverity, string> = {
  high: 'bg-red-50 text-red-700 border-red-200',
  medium: 'bg-orange-50 text-orange-700 border-orange-200',
  low: 'bg-green-50 text-green-700 border-green-200',
};

const severityText: Record<AssetInsightSeverity, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

function formatMetricValue(value: number, unit?: string) {
  if (unit === '元') {
    if (value >= 10000) return `¥${(value / 10000).toFixed(1)}万`;
    return `¥${value.toLocaleString()}`;
  }
  return `${value.toLocaleString()}${unit ?? ''}`;
}

function metricIcon(key: string) {
  if (key === 'riskAssets') return ShieldAlert;
  if (key === 'unmanagedSignals') return Link2;
  if (key === 'sensitiveAssets') return Database;
  if (key === 'expiringCommercials') return CalendarClock;
  if (key === 'missingCommercials') return Link2;
  return Boxes;
}

const CLOUD_TYPE_KEYS = new Set(['compute', 'storage', 'network', 'database', 'paas', 'ecs', 'rds', 'object_storage', 'kubernetes']);
const HARDWARE_TYPE_KEYS = new Set(['firewall', 'router', 'switch', 'server', 'storage', 'network', 'other']);

function inferAssetType(typeKey: string): 'hardware' | 'cloud' {
  if (CLOUD_TYPE_KEYS.has(typeKey)) return 'cloud';
  if (HARDWARE_TYPE_KEYS.has(typeKey)) return 'hardware';
  return 'cloud';
}

function buildTypeChartOption(items: AssetDistributionItem[]): EChartsOption {
  return {
    tooltip: { trigger: 'item', formatter: '{b}<br/>{c} 个 ({d}%)' },
    legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 11 } },
    series: [{
      type: 'pie',
      radius: ['45%', '72%'],
      center: ['50%', '43%'],
      avoidLabelOverlap: true,
      label: { show: false },
      data: items.map((item) => ({ name: item.label, value: item.count, key: item.key })),
      color: ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2', '#64748b'],
    }],
  };
}

function buildVendorChartOption(items: AssetDistributionItem[]): EChartsOption {
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 8, right: 12, top: 8, bottom: 20, containLabel: true },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: items.map((item) => item.label).reverse(),
      axisLabel: { width: 78, overflow: 'truncate', fontSize: 11 },
    },
    series: [{
      type: 'bar',
      data: items.map((item) => ({ value: item.count, key: item.key })).reverse(),
      barMaxWidth: 16,
      itemStyle: { color: '#2563eb', borderRadius: [0, 3, 3, 0] },
      label: { show: true, position: 'right', fontSize: 11 },
    }],
  };
}

function ActionCard({ action, onAction }: { action: AssetInsightAction; onAction: (action: AssetInsightAction) => void }) {
  const actionText = action.targetIssue ? '定位问题资产' : '查看详情';

  return (
    <div className="rounded-md border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge className={severityClass[action.severity]}>{severityText[action.severity]}风险</Badge>
            <span className="truncate text-sm font-medium">{action.title}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{action.reason}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-xl font-semibold font-mono tabular-nums">{action.affectedCount}</div>
          <div className="text-xs text-muted-foreground">{action.dimension}</div>
        </div>
      </div>
      <div className="mt-3 rounded border bg-muted/30 px-2 py-1.5 text-xs leading-relaxed">
        <span className="font-medium">处理动作：</span>{action.action}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-1">
          {action.examples.slice(0, 2).map((item) => (
            <span key={item} className="max-w-[180px] truncate rounded border bg-background px-1.5 py-0.5 text-[11px]" title={item}>{item}</span>
          ))}
        </div>
        <Button size="sm" variant="outline" className="h-7 shrink-0 px-2 text-xs" onClick={() => onAction(action)}>
          {actionText}
        </Button>
      </div>
    </div>
  );
}

export default function AssetInsightSection({ projectId, onAssetDrill }: AssetInsightSectionProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<AssetInsightResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await assetApi.getAssetInsights({ projectId });
      setData(res);
    } catch (error) {
      logger.error('获取资产洞察失败', error);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const topProject = useMemo(() => data?.projectPortraits[0], [data]);
  const visibleMetrics = useMemo(() => (data?.metrics ?? []).filter((metric) => metric.key !== 'monthlyCost'), [data]);

  const handleAction = useCallback((action: AssetInsightAction) => {
    if (action.targetIssue === 'unmanagedSignals') {
      navigate('/cloud-cost/bill');
      return;
    }
    if (action.targetIssue) {
      onAssetDrill({
        assetType: action.targetAssetType ?? 'cloud',
        typeFilter: action.targetTypeFilter,
        issueFilter: action.targetIssue,
        issueLabel: action.title,
      });
      return;
    }
    if (action.id === 'unmanaged-cloud-cost') navigate('/cloud-cost/bill');
    else onAssetDrill({ assetType: 'cloud' });
  }, [navigate, onAssetDrill]);

  const typeChartEvents = useMemo(() => ({
    click: (params: { data?: { key?: string } }) => {
      const key = params.data?.key;
      if (key) onAssetDrill({ assetType: inferAssetType(key), typeFilter: key });
    },
  }), [onAssetDrill]);

  if (loading) {
    return (
      <Card className="border-l-4 border-l-primary">
        <CardContent className="flex h-32 items-center justify-center text-sm text-muted-foreground">加载资产洞察...</CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card className="border-l-4 border-l-primary">
        <CardContent className="flex h-24 items-center justify-center text-sm text-muted-foreground">暂无资产洞察数据</CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {visibleMetrics.map((metric) => {
          const Icon = metricIcon(metric.key);
          return (
            <Card
              key={metric.key}
              className="border-border/60 cursor-pointer transition-colors hover:bg-muted/30"
              onClick={() => {
                if (metric.key === 'unmanagedSignals') navigate('/cloud-cost/bill');
                else if (metric.targetIssue) onAssetDrill({
                  assetType: metric.targetAssetType ?? 'cloud',
                  typeFilter: metric.targetTypeFilter,
                  issueFilter: metric.targetIssue,
                  issueLabel: metric.label,
                });
                else onAssetDrill({ assetType: 'cloud' });
              }}
            >
              <CardContent className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">{metric.label}</div>
                    <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">{formatMetricValue(metric.value, metric.unit)}</div>
                  </div>
                  <div className="rounded-md border bg-muted/40 p-1.5">
                    <Icon className="size-4 text-primary" />
                  </div>
                </div>
                <div className="mt-2 truncate text-xs text-muted-foreground" title={metric.description}>{metric.description}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 border-l-4 border-l-primary">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <AlertTriangle className="size-4 text-primary" />
              待处理资产问题
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {data.actions.length > 0 ? data.actions.map((action) => <ActionCard key={action.id} action={action} onAction={handleAction} />) : (
              <div className="col-span-full rounded-md border bg-muted/20 p-4 text-center text-sm text-muted-foreground">当前筛选范围内暂无待处理资产治理动作</div>
            )}
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">资产画像分布</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-2 text-xs text-muted-foreground">类型分布</div>
              <ReactECharts option={buildTypeChartOption(data.typeDistribution)} onEvents={typeChartEvents} theme="ud" style={{ height: 190 }} />
            </div>
            <div>
              <div className="mb-2 text-xs text-muted-foreground">供应商/环境</div>
              <ReactECharts option={buildVendorChartOption(data.vendorDistribution)} theme="ud" style={{ height: 120 }} />
            </div>
            {topProject && (
              <div className="rounded-md border bg-muted/20 p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <UserRoundCheck className="size-3.5" />
                  风险最高项目
                </div>
                <div className="mt-1 text-sm font-medium">{topProject.projectName}</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                  <div><div className="font-mono text-base">{topProject.assetCount}</div><div className="text-muted-foreground">资产</div></div>
                  <div><div className="font-mono text-base text-orange-600">{topProject.riskCount}</div><div className="text-muted-foreground">风险</div></div>
                  <div><div className="font-mono text-base">{topProject.alertCount}</div><div className="text-muted-foreground">告警</div></div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {data.projectPortraits.length > 0 && (
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">项目资产画像</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {data.projectPortraits.map((item) => (
              <div key={item.projectId} className="rounded-md border bg-card p-3">
                <div className="truncate text-sm font-medium" title={item.projectName}>{item.projectName}</div>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
                  <div><div className="font-mono text-base">{item.assetCount}</div><div className="text-muted-foreground">总资产</div></div>
                  <div><div className="font-mono text-base">{item.cloudAssetCount}</div><div className="text-muted-foreground">云</div></div>
                  <div><div className="font-mono text-base">{item.hardwareAssetCount}</div><div className="text-muted-foreground">硬件</div></div>
                  <div><div className="font-mono text-base text-orange-600">{item.riskCount}</div><div className="text-muted-foreground">风险</div></div>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">按风险资产、未恢复告警和资产数量排序</div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
