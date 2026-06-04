import { useState, useEffect, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { getAttribution } from '@client/src/api/cloud-cost';
import type { AttributionItem } from '@shared/api.interface';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import { Loader2, ChevronDown, ChevronUp } from 'lucide-react';

const DIMENSIONS = [
  { key: 'company', label: '按公司' },
  { key: 'costCenter', label: '按成本中心' },
  { key: 'owner', label: '按负责人' },
  { key: 'product', label: '按产品' },
  { key: 'account', label: '按账号' },
] as const;

const CHART_COLORS = ['#1890ff', '#52c41a', '#faad14', '#722ed1', '#13c2c2', '#eb2f96', '#fa541c', '#2f54eb'];

function formatAmount(amount: number): string {
  if (amount >= 10000) {
    return `¥${(amount / 10000).toFixed(2)}万`;
  }
  return `¥${amount.toFixed(2)}`;
}

function buildDemoItems(dimension: string): AttributionItem[] {
  const base = [
    { accountId: '10001', accountName: '生产账号', product: 'AmazonEC2', productName: 'Elastic Compute Cloud', company: '四维图新', costCenter: 'OPS', owner: 'local-admin', amount: 13280, previous: 11420 },
    { accountId: '10002', accountName: '成本账号', product: 'AmazonRDS', productName: 'Relational Database Service', company: '四维图新', costCenter: 'FIN', owner: 'fin-user', amount: 22600, previous: 19800 },
    { accountId: '10003', accountName: '资产账号', product: 'AmazonEKS', productName: 'Elastic Kubernetes Service', company: '四维图新', costCenter: 'ASSET', owner: 'asset-owner', amount: 15800, previous: 14100 },
    { accountId: '10004', accountName: '数据账号', product: 'AmazonRDS', productName: 'Relational Database Service', company: '四维图新', costCenter: 'DATA', owner: 'ops-maintainer', amount: 18150, previous: 17600 },
    { accountId: '20002', accountName: '财务归档账号', product: 'VolcengineTOS', productName: '对象存储 TOS', company: '四维图新', costCenter: 'FIN', owner: 'fin-user', amount: 7100, previous: 6800 },
  ];
  const valueOf = (item: typeof base[number]) => {
    if (dimension === 'costCenter') return item.costCenter;
    if (dimension === 'owner') return item.owner;
    if (dimension === 'product') return item.product;
    if (dimension === 'account') return item.accountId;
    return item.company;
  };
  const displayOf = (item: typeof base[number], value: string) => {
    if (dimension === 'product') return item.productName;
    if (dimension === 'account') return `${item.accountName} (${value})`;
    return value;
  };
  const grouped = new Map<string, { current: number; previous: number; item: typeof base[number] }>();
  for (const item of base) {
    const key = valueOf(item);
    const existing = grouped.get(key);
    grouped.set(key, {
      current: (existing?.current ?? 0) + item.amount,
      previous: (existing?.previous ?? 0) + item.previous,
      item,
    });
  }
  return Array.from(grouped.entries()).map(([key, value]) => ({
    dimensionValue: displayOf(value.item, key),
    rawDimensionValue: key,
    currentAmount: value.current,
    previousAmount: value.previous,
    ratio: value.previous ? ((value.current - value.previous) / value.previous) * 100 : null,
    belongCompany: value.item.company,
    costCenter: value.item.costCenter,
    owner: value.item.owner,
    linkedAccountName: dimension === 'account' ? value.item.accountName : undefined,
  }));
}

function buildBarOption(items: AttributionItem[], dimLabel: string): EChartsOption {
  const sorted = [...items].sort((a, b) => b.currentAmount - a.currentAmount);
  const names = sorted.map((i) => i.dimensionValue || '(空)').reverse();
  const values = sorted.map((i) => i.currentAmount).reverse();
  const total = values.reduce((s, v) => s + v, 0);

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const p = (params as Array<{ name: string; value: number }>)[0];
        return p ? `${p.name}<br/>${formatAmount(p.value)}` : '';
      },
    },
    grid: { top: 10, right: 30, bottom: 10, left: 120, containLabel: true },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: names,
      axisLabel: { width: 100, overflow: 'truncate' },
    },
    series: [{
      type: 'bar',
      data: values,
      itemStyle: {
        color: (params: { dataIndex: number }) => CHART_COLORS[params.dataIndex % CHART_COLORS.length],
        borderRadius: [0, 4, 4, 0],
      },
      barMaxWidth: 24,
      label: {
        show: true,
        position: 'right',
        formatter: (p) => formatAmount(Number(p.value)),
        fontSize: 11,
      },
    }],
  };
}

interface AttributionChartsProps {
  startDate?: string;
  endDate?: string;
}

const AttributionCharts: React.FC<AttributionChartsProps> = ({ startDate, endDate }) => {
  const { selectedProjectId } = useProjectFilter();
  const [dataMap, setDataMap] = useState<Record<string, AttributionItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [expandedDims, setExpandedDims] = useState<Set<string>>(new Set());
  const TOP_N = 10;

  const toggleExpand = (dimKey: string) => {
    setExpandedDims((prev) => {
      const next = new Set(prev);
      if (next.has(dimKey)) next.delete(dimKey);
      else next.add(dimKey);
      return next;
    });
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled(
      DIMENSIONS.map(async (dim) => {
        const data = await getAttribution({ dimension: dim.key, startDate, endDate, projectId: selectedProjectId ?? undefined });
        return { key: dim.key, data };
      }),
    );
    const map: Record<string, AttributionItem[]> = {};
    results.forEach((result, index) => {
      const dim = DIMENSIONS[index];
      if (result.status === 'fulfilled' && result.value.data.length > 0) {
        map[result.value.key] = result.value.data;
      } else {
        if (result.status === 'rejected') {
          console.error(`Failed to fetch cost attribution dimension: ${dim.key}`, result.reason);
        }
        map[dim.key] = selectedProjectId ? [] : buildDemoItems(dim.key);
      }
    });
    setDataMap(map);
    setLoading(false);
  }, [selectedProjectId, startDate, endDate]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="ml-2 text-sm text-muted-foreground">加载归属图表...</span>
      </div>
    );
  }

  const hasAnyData = Object.values(dataMap).some((items) => items.length > 0);

  if (!hasAnyData) {
    return (
      <Card>
        <CardContent className="flex h-32 items-center justify-center text-sm text-muted-foreground">
          当前筛选范围内暂无成本归属数据
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {DIMENSIONS.map((dim) => {
        const allItems = dataMap[dim.key] ?? [];
        if (allItems.length === 0) return null;
        const needTruncate = (dim.key === 'product' || dim.key === 'account') && allItems.length > TOP_N;
        const isExpanded = expandedDims.has(dim.key);
        const items = needTruncate && !isExpanded ? allItems.slice(0, TOP_N) : allItems;
        return (
          <Card key={dim.key} className="border-l-4 border-l-primary">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium">{dim.label} — 成本归属</CardTitle>
                {needTruncate && (
                  <button
                    type="button"
                    onClick={() => toggleExpand(dim.key)}
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    {isExpanded ? '收起' : `展开全部 (${allItems.length})`}
                    {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <ReactECharts
                option={buildBarOption(items, dim.label)}
                theme="ud"
                style={{ height: Math.max(300, items.length * 40 + 60) }}
              />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};

export default AttributionCharts;
