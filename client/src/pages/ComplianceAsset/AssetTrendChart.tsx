import React, { useState, useEffect, useCallback, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Card } from '@client/src/components/ui/card';
import { Button } from '@client/src/components/ui/button';
import * as assetApi from '@client/src/api/asset';
import type { AssetTrendItem } from '@shared/api.interface';

interface AssetTrendChartProps {
  projectId?: string;
  activeType: 'hardware' | 'cloud';
  onActiveTypeChange: (type: 'hardware' | 'cloud') => void;
  onBarClick?: (params: { assetType: 'hardware' | 'cloud'; categoryKey: string }) => void;
}

const HW_TYPE_LABELS: Record<string, string> = {
  firewall: '防火墙', router: '路由器', switch: '交换机',
  storage: '存储', server: '服务器', network: '网络设备', other: '其他',
};

const CLOUD_TYPE_LABELS: Record<string, string> = {
  compute: '计算', storage: '存储', network: '网络',
  database: '数据库', paas: 'PaaS',
  ecs: '云服务器', rds: '云数据库', object_storage: '对象存储', kubernetes: '容器集群',
};

const TYPE_COLOR_MAP: Record<string, string> = {
  firewall: '#ef4444', router: '#f97316', switch: '#3b82f6',
  storage: '#8b5cf6', other: '#6b7280', server: '#14b8a6',
  compute: '#06b6d4', network: '#ec4899', database: '#f59e0b', paas: '#64748b',
  ecs: '#06b6d4', rds: '#f59e0b', object_storage: '#8b5cf6', kubernetes: '#64748b',
};

const RANGE_OPTIONS = [
  { label: '近一季', monthsBack: 3 },
  { label: '近半年', monthsBack: 6 },
  { label: '近一年', monthsBack: 12 },
];

const NEW_COLOR = '#22c55e';
const REMOVED_COLOR = '#ef4444';

function buildDeltaOption(data: AssetTrendItem[]): EChartsOption {
  const months = data.map((d: AssetTrendItem) => d.month);
  const newCounts = data.map((d: AssetTrendItem) => d.newCount);
  const removedCounts = data.map((d: AssetTrendItem) => d.removedCount);

  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '18%', top: '10%', containLabel: true },
    xAxis: { type: 'category', data: months },
    yAxis: { type: 'value', name: '数量' },
    series: [
      {
        name: '新增', type: 'bar', itemStyle: { color: NEW_COLOR },
        data: newCounts, barWidth: '30%',
        label: { show: true, position: 'top', fontSize: 10 },
      },
      {
        name: '减少', type: 'bar', itemStyle: { color: REMOVED_COLOR },
        data: removedCounts, barWidth: '30%',
        label: { show: true, position: 'top', fontSize: 10 },
      },
    ],
  };
}

function buildCategoryOption(data: AssetTrendItem[], typeLabels: Record<string, string>): EChartsOption {
  const months = data.map((d: AssetTrendItem) => d.month);
  const allCategories = Array.from(
    new Set(data.flatMap((d: AssetTrendItem) => d.categories.map((c: { name: string }) => c.name))),
  );

  const categorySeries = allCategories.map((cat: string) => ({
    name: typeLabels[cat] ?? cat,
    type: 'bar' as const,
    stack: 'total',
    emphasis: { focus: 'series' as const },
    itemStyle: { color: TYPE_COLOR_MAP[cat] ?? '#94a3b8' },
    data: data.map((d: AssetTrendItem) => {
      const found = d.categories.find((c: { name: string }) => c.name === cat);
      return found ? found.count : 0;
    }),
  }));

  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { type: 'scroll', bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '20%', top: '10%', containLabel: true },
    xAxis: { type: 'category', data: months },
    yAxis: { type: 'value', name: '资产数' },
    series: categorySeries,
  };
}

export default function AssetTrendChart({ projectId, activeType, onActiveTypeChange, onBarClick }: AssetTrendChartProps) {
  const [trendData, setTrendData] = useState<{ hardware: AssetTrendItem[]; cloud: AssetTrendItem[] }>({
    hardware: [],
    cloud: [],
  });
  const [monthsBack, setMonthsBack] = useState(6);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await assetApi.getAssetTrend({ projectId, monthsBack });
      setTrendData(res);
    } catch (e) {
      logger.error('获取资产趋势失败', e);
    } finally {
      setLoading(false);
    }
  }, [projectId, monthsBack]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const typeLabels = activeType === 'hardware' ? HW_TYPE_LABELS : CLOUD_TYPE_LABELS;
  const reverseLabels = useMemo(() => Object.fromEntries(
    Object.entries(typeLabels).map(([k, v]) => [v, k]),
  ), [typeLabels]);

  const currentData = activeType === 'hardware' ? trendData.hardware : trendData.cloud;
  const latestMonth = currentData.length > 0 ? currentData[currentData.length - 1] : null;

  const handleClick = useCallback((params: any) => {
    if (!onBarClick || params.componentType !== 'series') return;
    const seriesName: string = params.seriesName ?? '';
    if (seriesName === '新增' || seriesName === '减少') return;
    const categoryKey = reverseLabels[seriesName] ?? seriesName;
    onBarClick({ assetType: activeType, categoryKey });
  }, [onBarClick, activeType, reverseLabels]);

  const onEvents = useMemo(() => ({ click: handleClick }), [handleClick]);

  if (loading) {
    return (
      <Card className="p-4 border-l-4 border-l-primary">
        <div className="h-[300px] flex items-center justify-center text-muted-foreground">加载中...</div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-medium text-foreground">资产数量月度趋势</h2>
        <div className="flex flex-wrap justify-end gap-2">
          {RANGE_OPTIONS.map((option) => (
            <Button
              key={option.monthsBack}
              variant={monthsBack === option.monthsBack ? 'default' : 'outline'}
              size="sm"
              onClick={() => setMonthsBack(option.monthsBack)}
            >
              {option.label}
            </Button>
          ))}
          <Button variant={activeType === 'hardware' ? 'default' : 'outline'} size="sm" onClick={() => onActiveTypeChange('hardware')}>
            硬件资产
          </Button>
          <Button variant={activeType === 'cloud' ? 'default' : 'outline'} size="sm" onClick={() => onActiveTypeChange('cloud')}>
            云资源资产
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-4 border-border/50">
          <h3 className="text-sm font-medium mb-3">新增 / 减少趋势</h3>
          <ReactECharts option={buildDeltaOption(currentData)} theme="ud" className="h-[280px]" />
        </Card>
        <Card className="p-4 border-border/50">
          <h3 className="text-sm font-medium mb-3">按类型月度分布</h3>
          <ReactECharts option={buildCategoryOption(currentData, typeLabels)} onEvents={onEvents} theme="ud" className="h-[280px]" />
        </Card>
      </div>

      {latestMonth && (
        <Card className="p-4 border-border/50">
          <h3 className="text-sm font-medium mb-3">
            当前资产分类概览
            <span className="text-muted-foreground font-normal ml-2">（{latestMonth.month}）</span>
          </h3>
          <div data-ai-section-type="card-stat" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {latestMonth.categories.map((cat) => {
              const color = TYPE_COLOR_MAP[cat.name] ?? '#6b7280';
              const label = typeLabels[cat.name] ?? cat.name;
              return (
                <div
                  key={cat.name}
                  className="rounded-lg border p-3 flex flex-col items-center cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => onBarClick?.({ assetType: activeType, categoryKey: cat.name })}
                >
                  <div className="w-8 h-1 rounded-full mb-2" style={{ backgroundColor: color }} />
                  <span className="text-2xl font-bold">{cat.count}</span>
                  <span className="text-xs text-muted-foreground mt-0.5">{label}</span>
                  <div className="flex gap-2 mt-1 text-xs">
                    <span className="text-green-600">+{cat.delta}</span>
                    {cat.removedDelta > 0 && <span className="text-red-500">-{cat.removedDelta}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
