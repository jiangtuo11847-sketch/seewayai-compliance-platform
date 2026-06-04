import React, { useState, useEffect, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import type { SlaTrendItem, SlaTrendGranularity } from '@shared/api.interface';
import { getSlaTrend } from '@client/src/api/platform';
import { logger } from '@lark-apaas/client-toolkit/logger';

const TICKET_TYPE_MAP: Record<string, string> = {
  incident: '故障',
  '故障': '故障',
  change: '变更',
  '变更': '变更',
  request: '服务请求',
  service_request: '服务请求',
  '服务请求': '服务请求',
};

const GRANULARITY_OPTIONS: { value: SlaTrendGranularity; label: string }[] = [
  { value: 'week', label: '按周' },
  { value: 'month', label: '按月' },
  { value: 'year', label: '按年' },
];

const LINE_COLORS: Record<string, string> = {
  incident: '#ef4444',
  '故障': '#ef4444',
  change: '#3370eb',
  '变更': '#3370eb',
  request: '#1bcebf',
  service_request: '#1bcebf',
  '服务请求': '#1bcebf',
};

interface SlaTrendChartProps {
  projectId?: string;
  startDate?: string;
  endDate?: string;
}

const SlaTrendChart: React.FC<SlaTrendChartProps> = ({ projectId, startDate, endDate }) => {
  const [granularity, setGranularity] = useState<SlaTrendGranularity>('month');
  const [items, setItems] = useState<SlaTrendItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getSlaTrend({ granularity, startDate, endDate, projectId });
      setItems(res.items);
    } catch (err) {
      logger.error('获取SLA趋势数据失败', err);
    } finally {
      setLoading(false);
    }
  }, [granularity, startDate, endDate, projectId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const ticketTypes = [...new Set(items.map((d: SlaTrendItem) => d.ticketType))];
  const periods = [...new Set(items.map((d: SlaTrendItem) => d.period))];

  const buildOption = (metricKey: 'avgResponseTime' | 'avgResolutionTime', unit: string, title: string): EChartsOption => {
    const series = ticketTypes.map((tt: string) => ({
      name: TICKET_TYPE_MAP[tt] || tt,
      type: 'line' as const,
      smooth: true,
      data: periods.map((p: string) => {
        const item = items.find((d: SlaTrendItem) => d.period === p && d.ticketType === tt);
        return item ? Number((item[metricKey] ?? 0).toFixed(1)) : null;
      }),
      itemStyle: { color: LINE_COLORS[tt] || '#6b7280' },
    }));

    return {
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          return arr
            .filter((p: any) => p.value != null)
            .map((p: any) => `${p.seriesName}: ${p.value}${unit}`)
            .join('<br/>');
        },
      },
      legend: { bottom: 0 },
      grid: { left: '3%', right: '4%', bottom: '20%', containLabel: true },
      xAxis: { type: 'category', data: periods, boundaryGap: false },
      yAxis: { type: 'value', axisLabel: { formatter: `{value}${unit}` } },
      series,
    };
  };

  const responseOption = buildOption('avgResponseTime', 'min', '响应时间');
  const resolutionOption = buildOption('avgResolutionTime', 'min', '解决时间');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-medium">工单时间趋势</h4>
        <div className="flex gap-1 ml-auto">
          {GRANULARITY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setGranularity(opt.value)}
              className={`px-2.5 py-1 text-xs rounded transition-colors ${
                granularity === opt.value
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="text-center text-muted-foreground text-sm py-8">加载中...</div>
      ) : items.length === 0 ? (
        <div className="text-center text-muted-foreground text-sm py-8">暂无趋势数据</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h5 className="text-xs text-muted-foreground mb-1">平均响应时间</h5>
            <ReactECharts option={responseOption} theme="ud" className="h-[300px]" />
          </div>
          <div>
            <h5 className="text-xs text-muted-foreground mb-1">平均解决时间 (MTTR)</h5>
            <ReactECharts option={resolutionOption} theme="ud" className="h-[300px]" />
          </div>
        </div>
      )}
    </div>
  );
};

export default SlaTrendChart;
