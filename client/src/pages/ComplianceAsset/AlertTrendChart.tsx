import React, { useState, useEffect, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { Button } from '@client/src/components/ui/button';
import { Card } from '@client/src/components/ui/card';
import * as compliance from '@client/src/api/compliance';
import type { AlertTrendItem } from '@shared/api.interface';
import dayjs from 'dayjs';

const ALERT_TYPE_ORDER = ['networkBoundary', 'abnormalAccess', 'permissionChange'] as const;

const TYPE_META: Record<string, { label: string; color: string }> = {
  networkBoundary: { label: '网络边界', color: '#2563eb' },
  abnormalAccess: { label: '异常访问', color: '#dc2626' },
  permissionChange: { label: '权限变更', color: '#d97706' },
};

function getTypeLabel(key: string): string {
  return TYPE_META[key]?.label || key;
}

interface AlertTrendChartProps {
  projectId?: string;
}

type RangePreset = 'month' | 'quarter' | 'year';

const RANGE_OPTIONS: { value: RangePreset; label: string }[] = [
  { value: 'month', label: '本月' },
  { value: 'quarter', label: '本季' },
  { value: 'year', label: '本年' },
];

function getRange(preset: RangePreset) {
  const now = dayjs();
  if (preset === 'quarter') {
    const qMonth = Math.floor(now.month() / 3) * 3;
    return {
      startDate: now.month(qMonth).startOf('month').format('YYYY-MM-DD'),
      endDate: now.month(qMonth + 2).endOf('month').format('YYYY-MM-DD'),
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

export default function AlertTrendChart({ projectId }: AlertTrendChartProps) {
  const [timeDimension, setTimeDimension] = useState('month');
  const [rangePreset, setRangePreset] = useState<RangePreset>('year');
  const [data, setData] = useState<Record<string, AlertTrendItem[]>>({});
  const [loading, setLoading] = useState(true);
  const range = getRange(rangePreset);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setData({});
    try {
      const res = await compliance.getAlertTrend({ timeDimension, ...range, projectId });
      setData(res);
    } catch (e) {
      logger.error('获取告警趋势失败', e);
      setData({});
    } finally {
      setLoading(false);
    }
  }, [timeDimension, range.startDate, range.endDate, projectId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const typeKeys = ALERT_TYPE_ORDER.filter((key) => data[key]?.length > 0);
  const allDates = Array.from(new Set(
    typeKeys.flatMap((key) => data[key].map((d) => d.date)),
  )).sort();

  const buildSeries = (items: AlertTrendItem[], name: string, color: string) => ({
    name,
    type: 'line' as const,
    smooth: true,
    symbol: 'circle',
    symbolSize: 6,
    itemStyle: { color },
    data: allDates.map((date) => {
      const found = items.find((i) => i.date === date);
      return found ? found.count : 0;
    }),
  });

  const option: EChartsOption = {
    tooltip: { trigger: 'axis' },
    legend: { type: 'scroll', bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '20%', top: '10%', containLabel: true },
    xAxis: { type: 'category', data: allDates, axisLabel: { rotate: allDates.length > 10 ? 30 : 0 } },
    yAxis: { type: 'value', name: '告警数' },
    series: typeKeys.map((key, idx) =>
      buildSeries(data[key], getTypeLabel(key), TYPE_META[key]?.color ?? ['#2563eb', '#dc2626', '#d97706'][idx % 3]),
    ),
  };

  return (
    <Card className="p-4 border-l-4 border-l-primary">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-medium text-foreground">合规告警趋势</h3>
        <div className="flex flex-wrap justify-end gap-2">
          {RANGE_OPTIONS.map((item) => (
            <Button
              key={item.value}
              variant={rangePreset === item.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => setRangePreset(item.value)}
            >
              {item.label}
            </Button>
          ))}
          {['day', 'month', 'year'].map((dim) => (
            <Button
              key={dim}
              variant={timeDimension === dim ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTimeDimension(dim)}
            >
              {dim === 'day' ? '日' : dim === 'month' ? '月' : '年'}
            </Button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="h-[300px] flex items-center justify-center text-muted-foreground">加载中...</div>
      ) : typeKeys.length === 0 ? (
        <div className="h-[300px] flex items-center justify-center text-muted-foreground">暂无告警数据</div>
      ) : (
        <ReactECharts option={option} theme="ud" className="h-[300px]" />
      )}
    </Card>
  );
}
