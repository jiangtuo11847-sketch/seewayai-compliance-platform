import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { AlertTriangle, ArrowRight, CheckCircle2, CircleDollarSign, ServerCog, ShieldAlert, Siren, WalletCards } from 'lucide-react';
import { Badge } from '@client/src/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import type {
  DashboardActionItem,
  DashboardDomainSignal,
  DashboardInsightCard,
  DashboardInsightDomain,
  DashboardInsightSeverity,
  DashboardManagementInsights,
  DashboardProjectRiskItem,
} from '@shared/api.interface';

interface Props {
  insights: DashboardManagementInsights;
}

const DOMAIN_META: Record<DashboardInsightDomain, { label: string; icon: React.ElementType; color: string }> = {
  finance: { label: '财务', icon: WalletCards, color: '#f97316' },
  assets: { label: '资产', icon: ServerCog, color: '#2563eb' },
  cloudCost: { label: '云成本', icon: CircleDollarSign, color: '#0891b2' },
  operation: { label: '运维', icon: Siren, color: '#dc2626' },
  compliance: { label: '合规', icon: ShieldAlert, color: '#7c3aed' },
};

const SEVERITY_META: Record<DashboardInsightSeverity, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; className: string }> = {
  critical: { label: '高优先级', variant: 'destructive', className: 'border-destructive/40 bg-destructive/5' },
  warning: { label: '需关注', variant: 'secondary', className: 'border-warning/40 bg-warning/5' },
  normal: { label: '正常', variant: 'outline', className: 'border-border/60 bg-card' },
};

function InsightCard({ item }: { item: DashboardInsightCard }) {
  const domain = DOMAIN_META[item.domain];
  const severity = SEVERITY_META[item.severity];
  const Icon = domain.icon;
  return (
    <Link to={item.to} className="block">
      <Card className={`h-full transition-colors hover:bg-accent/50 ${severity.className}`}>
        <CardContent className="p-4">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-md border bg-background">
                <Icon className="size-4" style={{ color: domain.color }} />
              </span>
              <div>
                <div className="text-sm font-medium">{item.title}</div>
                <div className="text-xs text-muted-foreground">{domain.label}</div>
              </div>
            </div>
            <Badge variant={severity.variant}>{severity.label}</Badge>
          </div>
          <div className="flex items-end gap-1">
            <span className="font-mono text-2xl font-semibold tabular-nums">{item.metric}</span>
            {item.unit && <span className="pb-1 text-xs text-muted-foreground">{item.unit}</span>}
          </div>
          <div className="mt-2 text-sm font-medium">{item.summary}</div>
          <div className="mt-1 text-xs text-muted-foreground">{item.evidence}</div>
          <div className="mt-3 flex items-center text-xs text-primary">
            {item.action}
            <ArrowRight className="ml-1 size-3" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function ActionQueue({ actions }: { actions: DashboardActionItem[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="size-4 text-warning" />
          管理动作队列
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {actions.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-green-600" />
            当前没有需要立即处理的跨模块动作
          </div>
        ) : actions.slice(0, 5).map((action) => {
          const domain = DOMAIN_META[action.domain];
          const Icon = domain.icon;
          return (
            <Link key={action.id} to={action.to} className="block rounded-md border p-3 transition-colors hover:bg-accent/50">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <Icon className="mt-0.5 size-4 shrink-0" style={{ color: domain.color }} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{action.title}</span>
                      <Badge variant={SEVERITY_META[action.severity].variant} className="text-[10px]">{SEVERITY_META[action.severity].label}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{action.reason}</div>
                    <div className="mt-1 text-[11px] text-muted-foreground">定位项目：{action.projectName}</div>
                    <div className="mt-1 text-xs text-primary">{action.nextStep}</div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-lg font-semibold">{action.count}</div>
                  <div className="text-[10px] text-muted-foreground">{domain.label}</div>
                </div>
              </div>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

function DomainSignals({ signals }: { signals: DashboardDomainSignal[] }) {
  const navigate = useNavigate();
  const option: EChartsOption = {
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    xAxis: { type: 'value', axisLabel: { color: '#64748b' }, splitLine: { lineStyle: { color: '#e5e7eb' } } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: signals.map((item) => item.label),
      axisLabel: { color: '#334155' },
    },
    series: [{
      type: 'bar',
      data: signals.map((item) => ({
        value: item.value,
        itemStyle: { color: DOMAIN_META[item.domain].color },
      })),
      barWidth: 14,
      label: { show: true, position: 'right', formatter: (params: unknown) => {
        const p = params as { dataIndex: number; value: number };
        const item = signals[p.dataIndex];
        return `${p.value}${item.unit}`;
      } },
    }],
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const p = (params as Array<{ dataIndex: number }>)[0];
        const item = signals[p.dataIndex];
        return `${item.label}<br/>${item.value}${item.unit}<br/>${item.action}`;
      },
    },
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">领域风险信号</CardTitle>
      </CardHeader>
      <CardContent>
        <ReactECharts
          option={option}
          theme="ud"
          className="h-[260px] cursor-pointer"
          onEvents={{
            click: (params: { dataIndex: number }) => {
              const target = signals[params.dataIndex]?.to;
              if (target) navigate(target);
            },
          }}
        />
      </CardContent>
    </Card>
  );
}

function ProjectRiskMatrix({ projects }: { projects: DashboardProjectRiskItem[] }) {
  const navigate = useNavigate();
  const domains: Array<{ key: keyof DashboardProjectRiskItem; label: string; domain: DashboardInsightDomain }> = [
    { key: 'financeRisk', label: '财务', domain: 'finance' },
    { key: 'assetRisk', label: '资产', domain: 'assets' },
    { key: 'costRisk', label: '成本', domain: 'cloudCost' },
    { key: 'operationRisk', label: '运维', domain: 'operation' },
    { key: 'complianceRisk', label: '合规', domain: 'compliance' },
  ];
  const topProjects = projects.slice(0, 6);
  const option: EChartsOption = {
    tooltip: {
      formatter: (params: unknown) => {
        const p = params as { value: [number, number, number] };
        const project = topProjects[p.value[1]];
        const domain = domains[p.value[0]];
        return `${project.projectName}<br/>${domain.label}风险：${p.value[2]}<br/>${project.topReason}`;
      },
    },
    grid: { left: 92, right: 16, top: 18, bottom: 40 },
    xAxis: { type: 'category', data: domains.map((item) => item.label), axisLabel: { color: '#334155' } },
    yAxis: { type: 'category', data: topProjects.map((item) => item.projectName), axisLabel: { color: '#334155', width: 78, overflow: 'truncate' } },
    visualMap: { min: 0, max: 10, show: false, inRange: { color: ['#f1f5f9', '#f59e0b', '#dc2626'] } },
    series: [{
      type: 'heatmap',
      data: topProjects.flatMap((project, y) => domains.map((domain, x) => [x, y, Number(project[domain.key] ?? 0)])),
      label: { show: true, color: '#0f172a' },
      emphasis: { itemStyle: { borderColor: '#0f172a', borderWidth: 1 } },
    }],
  };
  const targetFor = (project: DashboardProjectRiskItem, domain: DashboardInsightDomain) => {
    const projectId = encodeURIComponent(project.projectId);
    if (domain === 'finance') return `/projects?id=${projectId}&focus=finance`;
    if (domain === 'assets') return `/compliance-assets?projectId=${projectId}&assetType=cloud&issue=riskAssets&issueLabel=${encodeURIComponent('风险资产')}`;
    if (domain === 'cloudCost') return `/cloud-cost/bill?projectId=${projectId}&anomaly=true`;
    if (domain === 'operation') return `/operation?projectId=${projectId}&alertStatus=firing`;
    return `/operation?projectId=${projectId}`;
  };
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">项目风险矩阵</CardTitle>
      </CardHeader>
      <CardContent>
        {topProjects.length === 0 ? (
          <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">暂无项目风险数据</div>
        ) : (
          <>
            <ReactECharts
              option={option}
              theme="ud"
              className="h-[280px] cursor-pointer"
              onEvents={{
                click: (params: { value: [number, number, number] }) => {
                  const [x, y] = params.value;
                  const project = topProjects[y];
                  const domain = domains[x];
                  if (project && domain) navigate(targetFor(project, domain.domain));
                },
              }}
            />
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {topProjects.slice(0, 4).map((project) => (
                <Link key={project.projectId} to={`/projects?id=${project.projectId}`} className="rounded-md border p-2 text-xs transition-colors hover:bg-accent/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{project.projectName}</span>
                    <span className="font-mono">{project.healthScore}分</span>
                  </div>
                  <div className="mt-1 text-muted-foreground">{project.topReason}</div>
                </Link>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function ManagementInsightSection({ insights }: Props) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">管理洞察</h2>
          <p className="text-sm text-muted-foreground">跨财务、资产、云成本、运维和合规的可行动信号</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {insights.cards.map((item) => <InsightCard key={item.id} item={item} />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <ActionQueue actions={insights.actions} />
        <DomainSignals signals={insights.domainSignals} />
      </div>
      <ProjectRiskMatrix projects={insights.projectRisks} />
    </section>
  );
}
