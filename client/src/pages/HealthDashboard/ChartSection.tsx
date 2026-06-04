import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import type { HealthScore, ProjectStatusItem, ProjectHealthItem } from '@shared/api.interface';

const STATUS_LABEL: Record<string, string> = {
  planning: '规划中',
  active: '进行中',
  completed: '已完成',
  suspended: '已暂停',
  unknown: '未知',
};

const STATUS_COLORS: Record<string, string> = {
  planning: '#2563eb',
  active: '#16a34a',
  completed: '#64748b',
  suspended: '#d97706',
  unknown: '#94a3b8',
};

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  planning: 'secondary',
  active: 'default',
  completed: 'outline',
  suspended: 'destructive',
  unknown: 'secondary',
};

function scoreColor(score: number) {
  if (score >= 80) return '#16a34a';
  if (score >= 60) return '#d97706';
  return '#dc2626';
}

interface Props {
  projectStatusDistribution: ProjectStatusItem[];
  projectHealthList: ProjectHealthItem[];
  healthScore: HealthScore;
}

const DIMENSION_META: Array<{ key: keyof HealthScore; label: string; to: string }> = [
  { key: 'complianceScore', label: '合规', to: '/compliance-assets' },
  { key: 'stabilityScore', label: '稳定', to: '/operation' },
  { key: 'costScore', label: '成本', to: '/cloud-cost' },
  { key: 'financeScore', label: '财务', to: '/projects' },
  { key: 'riskScore', label: '风险', to: '/operation' },
];

const ChartSection: React.FC<Props> = ({ projectStatusDistribution, projectHealthList, healthScore }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = React.useState(false);
  const totalProjects = projectStatusDistribution.reduce((sum, item) => sum + item.count, 0);
  const sortedProjects = [...projectHealthList].sort((a, b) => a.healthScore - b.healthScore);
  const isSingleProject = projectHealthList.length === 1;
  const currentProject = projectHealthList[0];
  const visibleProjects = expanded ? sortedProjects : sortedProjects.slice(0, 4);
  const weakestDimensions = DIMENSION_META
    .map((item) => ({ ...item, value: Number(healthScore[item.key] ?? 0) }))
    .sort((a, b) => a.value - b.value)
    .slice(0, 3);

  return (
    <div className="grid items-start gap-2 lg:grid-cols-[0.78fr_1.22fr]">
      <div className="min-h-[152px] rounded-md border border-border/60 bg-card px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-sm font-medium">{isSingleProject ? '当前项目状态' : '项目状态'}</span>
          <button type="button" className="text-xs text-primary hover:underline" onClick={() => navigate('/projects')}>
            {totalProjects} 个项目
          </button>
        </div>
        {isSingleProject && currentProject ? (
          <button
            type="button"
            className="flex h-[92px] w-full items-center justify-between rounded-md border border-border/50 px-3 text-left transition-colors hover:bg-accent/50"
            onClick={() => navigate(`/projects?id=${currentProject.projectId}`)}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{currentProject.projectName}</div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge variant={STATUS_VARIANT[currentProject.status] ?? 'secondary'} className="h-5 px-1.5 text-[10px]">
                  {STATUS_LABEL[currentProject.status] ?? currentProject.status}
                </Badge>
                <span className="truncate text-xs text-muted-foreground">{currentProject.projectCode}</span>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-mono text-2xl font-semibold tabular-nums" style={{ color: scoreColor(currentProject.healthScore) }}>{currentProject.healthScore}</div>
              <div className="text-[10px] text-muted-foreground">健康度</div>
            </div>
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              className="flex h-7 w-full overflow-hidden rounded-md bg-muted text-left"
              onClick={() => navigate('/projects')}
              aria-label="查看项目状态分布"
            >
              {projectStatusDistribution.map((item) => (
                <span
                  key={item.status}
                  className="h-full transition-opacity hover:opacity-85"
                  style={{
                    width: `${totalProjects > 0 ? (item.count / totalProjects) * 100 : 0}%`,
                    backgroundColor: STATUS_COLORS[item.status] ?? '#94a3b8',
                  }}
                  title={`${STATUS_LABEL[item.status] ?? item.status} ${item.count} 个`}
                />
              ))}
            </button>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {projectStatusDistribution.map((item) => {
                const percent = totalProjects > 0 ? Math.round((item.count / totalProjects) * 100) : 0;
                return (
                  <button
                    key={item.status}
                    type="button"
                    className="flex items-center justify-between gap-2 rounded-md border border-border/50 px-2 py-1 text-xs transition-colors hover:bg-accent/50"
                    onClick={() => navigate('/projects')}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_COLORS[item.status] ?? '#94a3b8' }} />
                      <span className="truncate text-muted-foreground">{STATUS_LABEL[item.status] ?? item.status}</span>
                    </span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums">{item.count}</span>
                    <span className="sr-only">占比 {percent}%</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="min-h-[152px] rounded-md border border-border/60 bg-card px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-sm font-medium">{isSingleProject ? '健康短板' : '健康度最低项目'}</span>
          {!isSingleProject && sortedProjects.length > 4 && (
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setExpanded((value) => !value)}>
              {expanded ? '收起' : `展开全部 ${sortedProjects.length}`}
            </Button>
          )}
        </div>
        {isSingleProject ? (
          <div className="grid gap-1.5 md:grid-cols-3">
            {weakestDimensions.map((item) => (
              <button
                key={item.key}
                type="button"
                className="rounded-md border border-border/50 px-2 py-1.5 text-left transition-colors hover:bg-accent/50"
                onClick={() => navigate(item.to)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">{item.label}</span>
                  <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: scoreColor(item.value) }}>{item.value}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded bg-muted">
                  <div className="h-full rounded" style={{ width: `${Math.max(0, Math.min(100, item.value))}%`, backgroundColor: scoreColor(item.value) }} />
                </div>
                <div className="mt-1 text-[10px] text-muted-foreground">{item.value >= 80 ? '当前正常' : item.value >= 60 ? '需要关注' : '优先处理'}</div>
              </button>
            ))}
          </div>
        ) : visibleProjects.length === 0 ? (
          <div className="py-2 text-sm text-muted-foreground">暂无项目数据</div>
        ) : (
          <div className="grid gap-1.5 md:grid-cols-2">
            {visibleProjects.map((project) => (
              <button
                key={project.projectId}
                type="button"
                className="flex items-center justify-between gap-2 rounded-md border border-border/50 px-2 py-1 text-left transition-colors hover:bg-accent/50"
                onClick={() => navigate(`/projects?id=${project.projectId}`)}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium">{project.projectName}</div>
                  <div className="mt-0.5 flex items-center gap-1">
                    <Badge variant={STATUS_VARIANT[project.status] ?? 'secondary'} className="h-4 px-1 text-[10px]">
                      {STATUS_LABEL[project.status] ?? project.status}
                    </Badge>
                    <span className="truncate text-[10px] text-muted-foreground">{project.projectCode}</span>
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: scoreColor(project.healthScore) }}>
                  {project.healthScore}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChartSection;
