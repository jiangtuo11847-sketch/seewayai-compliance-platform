import React, { useState, useEffect } from 'react';
import { getOverview } from '@/api/dashboard';
import type { DashboardOverviewResponse } from '@shared/api.interface';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { useProjectFilter } from '@/hooks/useProjectFilter';
import HealthScoreSection, { HealthRadar } from './HealthScoreSection';
import ChartSection from './ChartSection';
import RegulationSection from './RegulationSection';
import IndustryDynamicSection from './IndustryDynamicSection';
import ComplianceQASection from './ComplianceQASection';
import ManagementInsightSection from './ManagementInsightSection';

const HealthDashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const { selectedProjectId, selectedProject } = useProjectFilter();

  useEffect(() => {
    async function fetchData() {
      try {
        const res = await getOverview(selectedProjectId ?? undefined);
        setData(res);
      } catch (err) {
        logger.error('Failed to fetch dashboard data', err);
      } finally {
        setInitialLoading(false);
      }
    }
    fetchData();
  }, [selectedProjectId]);

  if (initialLoading) {
    return <div className="p-4 text-center text-muted-foreground">加载中...</div>;
  }

  if (!data) {
    return <div className="p-4 text-center text-muted-foreground">暂无数据</div>;
  }

  const pageTitle = selectedProject
    ? `${selectedProject.projectName} - 项目概览`
    : '健康度总览';

  return (
    <div className="flex flex-col gap-6 p-6">
      {selectedProject && (
        <div className="text-sm text-muted-foreground">
          当前查看：<span className="font-medium text-foreground">{selectedProject.projectName}</span>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight">{pageTitle}</h2>
        <HealthScoreSection healthScore={data.healthScore} />
        <div className="grid items-start gap-2 xl:grid-cols-[152px_1fr]">
          <HealthRadar healthScore={data.healthScore} />
          <ChartSection
            projectStatusDistribution={data.projectStatusDistribution}
            projectHealthList={data.projectHealthList}
            healthScore={data.healthScore}
          />
        </div>
      </section>

      <ManagementInsightSection insights={data.managementInsights} />

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-base font-semibold">动态资讯</h2>
          <span className="text-[11px] text-muted-foreground">法规更新、行业案例与合规问答</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <RegulationSection latestDynamics={data.latestDynamics ?? []} />
          <IndustryDynamicSection dynamics={data.industryDynamics ?? []} />
          <ComplianceQASection />
        </div>
      </section>
    </div>
  );
};

export default HealthDashboardPage;
