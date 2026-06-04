import React from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import type { PlatformHealthResponse, SlaTicketTypeData } from '@shared/api.interface';
import SlaTrendChart from './SlaTrendChart';
import MetricLabel from '@client/src/components/MetricLabel';

const TICKET_TYPE_MAP: Record<string, string> = {
  incident: '故障',
  '故障': '故障',
  change: '变更',
  '变更': '变更',
  request: '服务请求',
  service_request: '服务请求',
  '服务请求': '服务请求',
};

interface HealthChartsProps {
  healthData: PlatformHealthResponse | null;
  projectId?: string;
  startDate?: string;
  endDate?: string;
}

const SlaSummaryCards: React.FC<{ slaData: SlaTicketTypeData[]; overall: { slaReachRate: number; mttr: number; avgResponseTime: number } }> = ({ slaData, overall }) => (
  <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
    <div className="rounded-lg border p-3 flex flex-col items-center">
      <MetricLabel label="整体SLA达成率" tip="所有工单类型的SLA达成率加权平均值" />
      <span className="text-xl font-bold text-primary">{overall.slaReachRate.toFixed(1)}%</span>
    </div>
    <div className="rounded-lg border p-3 flex flex-col items-center">
      <MetricLabel label="平均响应时间" tip="从工单创建到首次响应的平均耗时" />
      <span className="text-xl font-bold text-primary">{overall.avgResponseTime.toFixed(1)}min</span>
    </div>
    <div className="rounded-lg border p-3 flex flex-col items-center">
      <MetricLabel label="平均解决时间(MTTR)" tip="从工单创建到解决关闭的平均耗时" />
      <span className="text-xl font-bold text-primary">{overall.mttr.toFixed(1)}min</span>
    </div>
    {slaData.map((item) => (
      <div key={item.ticketType} className="rounded-lg border p-3 flex flex-col items-center">
        <MetricLabel label={TICKET_TYPE_MAP[item.ticketType] || item.ticketType} tip="该工单类型的SLA达成率，附响应时间和解决时间" />
        <span className="text-xl font-semibold">{item.slaReachRate.toFixed(1)}%</span>
        <span className="text-xs text-muted-foreground">响应 {item.avgResponseTime.toFixed(1)}min / 解决 {item.mttr.toFixed(1)}min</span>
      </div>
    ))}
  </div>
);

const HealthCharts: React.FC<HealthChartsProps> = ({ healthData, projectId, startDate, endDate }) => {
  const trendOption: EChartsOption = {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '20%', containLabel: true },
    xAxis: {
      type: 'category',
      data: healthData?.trendData.map((d) => d.date) || [],
    },
    yAxis: { type: 'value', min: 0, max: 100 },
    series: [
      {
        name: '健康度',
        type: 'line',
        data: healthData?.trendData.map((d) => d.score) || [],
        smooth: true,
        itemStyle: { color: '#3370eb' },
      },
    ],
  };

  const slaData = healthData?.slaData || [];
  const slaPieCharts = slaData.map((d) => {
    const label = TICKET_TYPE_MAP[d.ticketType] || d.ticketType;
    const reached = Number(d.slaReachRate.toFixed(1));
    const missed = Number((100 - d.slaReachRate).toFixed(1));
    const option: EChartsOption = {
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => `${params.name}: ${params.value}%`,
      },
      legend: { bottom: 0, itemGap: 8 },
      series: [
        {
          name: label,
          type: 'pie',
          radius: ['40%', '70%'],
          center: ['50%', '45%'],
          label: { show: false },
          emphasis: { label: { show: false } },
          data: [
            { value: reached, name: '达成', itemStyle: { color: '#1bcebf' } },
            { value: missed, name: '未达成', itemStyle: { color: '#e2e8f0' } },
          ],
        },
      ],
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '38%',
          style: {
            text: `${reached}%`,
            fontSize: 18,
            fontWeight: 'bold',
            fill: '#1bcebf',
            align: 'center' as const,
          },
        },
      ],
    };
    return { label, option };
  });

  const overallSla = {
    slaReachRate: healthData?.slaReachRate ?? 0,
    mttr: healthData?.mttr ?? 0,
    avgResponseTime: healthData?.avgResponseTime ?? 0,
  };

  return (
    <div className="space-y-6">
      <SlaSummaryCards slaData={slaData} overall={overallSla} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h4 className="text-sm font-medium mb-2">健康度趋势</h4>
          <ReactECharts option={trendOption} theme="ud" className="h-[300px]" />
        </div>
        <div>
          <h4 className="text-sm font-medium mb-2">SLA达成率（按工单类型）</h4>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {slaPieCharts.map(({ label, option }) => (
              <div key={label} className="rounded-lg border p-2">
                <p className="text-xs text-muted-foreground text-center mb-1">{label}</p>
                <ReactECharts option={option} theme="ud" className="h-[220px]" />
              </div>
            ))}
            {slaPieCharts.length === 0 && (
              <p className="text-muted-foreground text-sm col-span-full text-center py-8">暂无SLA数据</p>
            )}
          </div>
        </div>
      </div>
      <SlaTrendChart projectId={projectId} startDate={startDate} endDate={endDate} />
    </div>
  );
};

export default HealthCharts;
