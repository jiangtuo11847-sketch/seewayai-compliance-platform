import React from 'react';
import { Link } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Tooltip, TooltipContent, TooltipTrigger } from '@client/src/components/ui/tooltip';
import { Info } from 'lucide-react';
import type { HealthScore } from '@shared/api.interface';

interface Props {
  healthScore: HealthScore;
}

const getScoreColor = (score: number): string => {
  if (score >= 80) return '#16a34a';
  if (score >= 60) return '#d97706';
  return '#dc2626';
};

const SCORE_ITEMS: Array<{ key: keyof HealthScore; label: string; to?: string; rule: string }> = [
  { key: 'totalScore', label: '综合', rule: '合规30% + 稳定25% + 成本20% + 财务25%。' },
  { key: 'complianceScore', label: '合规', to: '/compliance-assets', rule: '基于合规告警处理率计算。' },
  { key: 'stabilityScore', label: '稳定', to: '/operation', rule: '平台健康度扣减严重、警告和告警中事件影响。' },
  { key: 'costScore', label: '成本', to: '/cloud-cost', rule: '异常账单金额占比越高，评分越低。' },
  { key: 'financeScore', label: '财务', to: '/projects', rule: '综合回款、付款、人力燃尽和偏离风险。' },
  { key: 'riskScore', label: '风险', rule: '综合待处理告警、成本异常和财务逾期节点。' },
];

function ScoreRing({ value }: { value: number }) {
  const color = getScoreColor(value);
  return (
    <div
      className="flex size-10 shrink-0 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(${color} ${Math.max(0, Math.min(100, value))}%, #e5e7eb 0)` }}
    >
      <div className="flex size-7 items-center justify-center rounded-full bg-card">
        <span className="font-mono text-sm font-semibold tabular-nums" style={{ color }}>{value}</span>
      </div>
    </div>
  );
}

function ScoreCell({ item, value }: { item: (typeof SCORE_ITEMS)[number]; value: number }) {
  const content = (
    <div className="flex h-16 items-center gap-2 rounded-md border border-border/60 bg-card px-3 transition-colors hover:bg-accent/50">
      <ScoreRing value={value} />
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <span className="text-sm font-medium">{item.label}</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" className="inline-flex size-4 items-center justify-center rounded hover:bg-muted" onClick={(event) => event.stopPropagation()}>
                <Info className="size-3 text-muted-foreground" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed">{item.rule}</TooltipContent>
          </Tooltip>
        </div>
        <div className="text-xs text-muted-foreground">
          {value >= 80 ? '健康' : value >= 60 ? '需关注' : '高风险'}
        </div>
      </div>
    </div>
  );
  return item.to ? <Link to={item.to} className="block">{content}</Link> : content;
}

export function HealthRadar({ healthScore }: { healthScore: HealthScore }) {
  const radarItems = SCORE_ITEMS.filter((item) => item.key !== 'totalScore');
  const values = radarItems.map((item) => Math.max(0, Math.min(100, Number(healthScore[item.key] ?? 0))));
  const totalScore = Math.max(0, Math.min(100, Number(healthScore.totalScore ?? 0)));
  const color = getScoreColor(totalScore);
  const labelClass = 'absolute z-10 text-[10px] font-medium leading-none text-foreground';
  const option: EChartsOption = {
    color: [color],
    tooltip: {
      trigger: 'item',
      formatter: () => radarItems
        .map((item, index) => `${item.label}: ${values[index]}分`)
        .join('<br/>'),
    },
    radar: {
      radius: '39%',
      center: ['50%', '53%'],
      splitNumber: 4,
      indicator: radarItems.map(() => ({ name: '', max: 100 })),
      axisName: { show: false },
      splitLine: { lineStyle: { color: '#dbe3ee' } },
      splitArea: { areaStyle: { color: ['rgba(248, 250, 252, 0.9)', 'rgba(241, 245, 249, 0.65)'] } },
      axisLine: { lineStyle: { color: '#dbe3ee' } },
    },
    series: [{
      type: 'radar',
      data: [{
        value: values,
        name: 'Health Score',
        areaStyle: { color: `${color}22` },
        lineStyle: { color, width: 2 },
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color },
      }],
    }],
  };

  return (
    <div className="relative h-[152px] w-[152px] shrink-0 self-start overflow-hidden rounded-md border border-border/60 bg-card">
      <span className={`${labelClass} left-1/2 top-2 -translate-x-1/2`}>合规</span>
      <span className={`${labelClass} left-2 top-[58px]`}>稳定</span>
      <span className={`${labelClass} right-2 top-[58px]`}>风险</span>
      <span className={`${labelClass} bottom-3 left-5`}>成本</span>
      <span className={`${labelClass} bottom-3 right-5`}>财务</span>
      <ReactECharts option={option} theme="ud" style={{ height: '100%', width: '100%' }} />
    </div>
  );
}

const HealthScoreSection: React.FC<Props> = ({ healthScore }) => (
  <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
    {SCORE_ITEMS.map((item) => (
      <ScoreCell key={item.key} item={item} value={Number(healthScore[item.key] ?? 0)} />
    ))}
  </div>
);

export default HealthScoreSection;
