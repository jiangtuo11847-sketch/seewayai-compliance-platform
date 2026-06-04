import React from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Card, CardContent } from '@client/src/components/ui/card';
import { AlertTriangle, AlertCircle, TrendingUp, FolderKanban, Heart } from 'lucide-react';
import MetricLabel from '@client/src/components/MetricLabel';
import type { FinanceOverviewResponse, FinanceAlertItem, ProjectFinanceHealthItem } from '@shared/api.interface';

interface Props {
  overview: FinanceOverviewResponse;
}

const ALERT_ICON: Record<string, React.ReactNode> = {
  high: <AlertTriangle className="size-3.5 text-red-500" />,
  medium: <AlertCircle className="size-3.5 text-orange-500" />,
  low: <AlertCircle className="size-3.5 text-green-500" />,
};

function getScoreColor(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 60) return '#f59e0b';
  return '#ef4444';
}

function getScoreLabel(score: number): string {
  if (score >= 80) return '健康';
  if (score >= 60) return '注意';
  return '风险';
}

const FinanceOverviewSection: React.FC<Props> = ({ overview }) => {
  const { metrics, projectHealth, recentAlerts } = overview;

  const avgHealthScore = projectHealth.length > 0
    ? Math.round(projectHealth.reduce((sum: number, p: ProjectFinanceHealthItem) => sum + p.healthScore, 0) / projectHealth.length)
    : 100;

  const statTips: Record<string, string> = {
    '项目总数': '纳入管理的项目总数',
    '逾期节点': '已超过计划日期但未完成的收付款节点数量',
    '即将到期': '30天内即将到期的收付款节点数量',
    '平均健康度': '所有项目财务健康度评分的算术平均值，满分100分',
  };

  const statCards = [
    { icon: FolderKanban, label: '项目总数', value: metrics.totalProjects, color: 'text-primary', bg: 'bg-primary/10' },
    { icon: AlertTriangle, label: '逾期节点', value: metrics.totalOverdueCount, color: 'text-red-500', bg: 'bg-red-100' },
    { icon: TrendingUp, label: '即将到期', value: metrics.totalUpcomingCount, color: 'text-orange-500', bg: 'bg-orange-100' },
    { icon: Heart, label: '平均健康度', value: avgHealthScore, color: avgHealthScore >= 80 ? 'text-green-500' : avgHealthScore >= 60 ? 'text-orange-500' : 'text-red-500', bg: avgHealthScore >= 80 ? 'bg-green-100' : avgHealthScore >= 60 ? 'bg-orange-100' : 'bg-red-100' },
  ];

  const healthBarOption: EChartsOption = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const items = Array.isArray(params) ? params : [params];
        const p = items[0] as { name?: string; dataIndex?: number };
        const item = projectHealth[p.dataIndex ?? 0];
        if (!item) return '';
        return [
          `<b>${item.projectName}</b>`,
          `健康度: ${item.healthScore}分 (${getScoreLabel(item.healthScore)})`,
          `逾期率: ${(item.overdueRate * 100).toFixed(1)}% (${item.overdueNodes}/${item.totalNodes}节点)`,
          `燃尽率: ${(item.burnRate * 100).toFixed(1)}% (剩余${item.remainingHours}h/${item.budgetHours}h)`,
        ].join('<br/>');
      },
    },
    grid: { left: '3%', right: '4%', bottom: '20%', top: '10%', containLabel: true },
    xAxis: {
      type: 'category',
      data: projectHealth.map((d: ProjectFinanceHealthItem) =>
        d.projectName.length > 6 ? d.projectName.slice(0, 6) + '...' : d.projectName
      ),
      axisLabel: { rotate: 30, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      name: '健康度',
      min: 0,
      max: 100,
      axisLabel: { formatter: (v: number) => `${v}分` },
    },
    series: [{
      type: 'bar',
      data: projectHealth.map((d: ProjectFinanceHealthItem) => ({
        value: d.healthScore,
        itemStyle: { color: getScoreColor(d.healthScore) },
      })),
      barWidth: '50%',
      label: {
        show: true,
        position: 'top' as const,
        formatter: (p: any) => `${p.value}分`,
        fontSize: 10,
      },
    }],
  };

  const renderAlertItem = (item: FinanceAlertItem) => (
    <div key={item.id} className="flex items-start gap-2 py-2 border-b last:border-b-0">
      {ALERT_ICON[item.level] ?? ALERT_ICON.low}
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-medium ${item.level === 'high' ? 'text-red-700' : 'text-orange-700'}`}>
          {item.title}
        </p>
        <p className="text-xs text-muted-foreground truncate">{item.description}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <section data-ai-section-type="card-stat">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {statCards.map((s) => (
            <Card key={s.label}>
              <CardContent className="pt-3 pb-3">
                <div className="flex items-center gap-3">
                  <div className={`flex size-9 items-center justify-center rounded-lg ${s.bg}`}>
                    <s.icon className={`size-4 ${s.color}`} />
                  </div>
                  <div>
                    <div className={`text-xl font-bold ${s.color}`}>{s.value}{s.label === '平均健康度' ? '分' : ''}</div>
                    <MetricLabel label={s.label} tip={statTips[s.label] ?? ''} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-4">
            <h3 className="text-sm font-medium text-muted-foreground mb-2">项目财务健康度</h3>
            {projectHealth.length > 0 ? (
              <ReactECharts option={healthBarOption} theme="ud" className="h-[300px]" />
            ) : (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                暂无财务数据
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <h3 className="text-sm font-medium text-muted-foreground mb-2">
              最近预警 ({recentAlerts.length})
            </h3>
            <div className="max-h-[300px] overflow-auto">
              {recentAlerts.length > 0 ? (
                recentAlerts.map(renderAlertItem)
              ) : (
                <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                  暂无预警
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FinanceOverviewSection;
