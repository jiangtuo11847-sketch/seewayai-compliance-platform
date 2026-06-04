import React from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Badge } from '@client/src/components/ui/badge';
import { Table } from '@lark-apaas/client-toolkit/antd-table';
import type { ResourceAlertResponse, ResourceAlertItem, ResourceAlertTopItem } from '@shared/api.interface';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle, AlertOctagon, Info } from 'lucide-react';
import MetricLabel from '@client/src/components/MetricLabel';

const ALERT_LEVEL_MAP: Record<string, { label: string; variant: 'destructive' | 'default' | 'secondary' | 'outline' }> = {
  critical: { label: '严重', variant: 'destructive' },
  warning: { label: '警告', variant: 'default' },
  info: { label: '信息', variant: 'secondary' },
};

const RESOURCE_TYPE_MAP: Record<string, string> = {
  server: '服务器',
  database: '数据库',
  network: '网络',
  storage: '存储',
};

const STATUS_MAP: Record<string, { label: string; variant: 'destructive' | 'default' | 'secondary' }> = {
  firing: { label: '告警中', variant: 'destructive' },
  resolved: { label: '已恢复', variant: 'secondary' },
};

const AlertStatsCards: React.FC<{ stats: ResourceAlertResponse['stats'] }> = ({ stats }) => (
  <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <AlertOctagon className="h-4 w-4 text-red-500 mb-1" />
      <MetricLabel label="严重告警" tip="严重级别的告警数量，需要立即处理" />
      <span className="text-xl font-bold text-red-500 font-mono tabular-nums">{stats.criticalCount}</span>
    </div>
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <AlertTriangle className="h-4 w-4 text-orange-500 mb-1" />
      <MetricLabel label="警告告警" tip="警告级别的告警数量，需要关注" />
      <span className="text-xl font-bold text-orange-500 font-mono tabular-nums">{stats.warningCount}</span>
    </div>
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <Info className="h-4 w-4 text-blue-500 mb-1" />
      <MetricLabel label="信息告警" tip="信息级别的告警数量，仅供参考" />
      <span className="text-xl font-bold text-blue-500 font-mono tabular-nums">{stats.infoCount}</span>
    </div>
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <MetricLabel label="告警总数" tip="所有级别告警的总数量" />
      <span className="text-xl font-bold font-mono tabular-nums">{stats.totalAlerts}</span>
    </div>
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <AlertTriangle className="h-4 w-4 text-red-500 mb-1" />
      <MetricLabel label="告警中" tip="当前正在触发的告警数量" />
      <span className="text-xl font-bold text-red-500 font-mono tabular-nums">{stats.firingAlerts}</span>
    </div>
    <div className="rounded-md border border-border/60 bg-card p-3 flex flex-col items-center">
      <CheckCircle className="h-4 w-4 text-green-500 mb-1" />
      <MetricLabel label="已恢复" tip="已从告警状态恢复的数量" />
      <span className="text-xl font-bold text-green-500 font-mono tabular-nums">{stats.resolvedAlerts}</span>
    </div>
  </div>
);

const Top5AlertChart: React.FC<{ data: ResourceAlertTopItem[] }> = ({ data }) => {
  const option: EChartsOption = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    legend: { bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '18%', top: '8%', containLabel: true },
    xAxis: {
      type: 'category',
      data: data.map((d) => d.resourceName),
      axisLabel: { rotate: 20, fontSize: 11 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        name: '告警总数',
        type: 'bar',
        data: data.map((d) => d.alertCount),
        itemStyle: { color: '#f59e0b' },
        barWidth: '35%',
      },
      {
        name: '严重告警',
        type: 'bar',
        data: data.map((d) => d.criticalCount),
        itemStyle: { color: '#ef4444' },
        barWidth: '35%',
      },
    ],
  };

  return (
    <div>
      <h4 className="text-sm font-medium mb-2">Top5 告警资源</h4>
      <ReactECharts option={option} theme="ud" className="h-[280px]" />
    </div>
  );
};

const ProjectAlertChart: React.FC<{ data: ResourceAlertResponse['projectStats'] }> = ({ data }) => {
  const option: EChartsOption = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    legend: { bottom: 0 },
    grid: { left: '3%', right: '4%', bottom: '18%', top: '8%', containLabel: true },
    xAxis: {
      type: 'category',
      data: data.map((d) => d.projectName),
      axisLabel: { fontSize: 11 },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        name: '告警总数',
        type: 'bar',
        data: data.map((d) => d.totalAlerts),
        itemStyle: { color: '#3370eb' },
        barWidth: '30%',
      },
      {
        name: '告警中',
        type: 'bar',
        data: data.map((d) => d.firingAlerts),
        itemStyle: { color: '#ef4444' },
        barWidth: '30%',
      },
    ],
  };

  return (
    <div>
      <h4 className="text-sm font-medium mb-2">分项目告警统计</h4>
      <ReactECharts option={option} theme="ud" className="h-[280px]" />
    </div>
  );
};

const RecentAlertsTable: React.FC<{ alerts: ResourceAlertItem[] }> = ({ alerts }) => {
  const columns = [
    {
      title: '级别',
      dataIndex: 'alertLevel',
      width: 80,
      render: (v: string) => {
        const cfg = ALERT_LEVEL_MAP[v] || { label: v, variant: 'secondary' as const };
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      title: '资源名称',
      dataIndex: 'resourceName',
      width: 140,
      ellipsis: true,
    },
    {
      title: '资源类型',
      dataIndex: 'resourceType',
      width: 90,
      render: (v: string) => RESOURCE_TYPE_MAP[v] || v,
    },
    {
      title: '告警内容',
      dataIndex: 'alertContent',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v: string) => {
        const cfg = STATUS_MAP[v] || { label: v, variant: 'secondary' as const };
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      title: '告警时间',
      dataIndex: 'alertTime',
      width: 150,
      render: (v: string) => (v ? format(new Date(v), 'MM-dd HH:mm') : '-'),
    },
  ];

  return <Table columns={columns} dataSource={alerts} rowKey="id" pagination={false} size="small" />;
};

interface ResourceAlertSectionProps {
  alertData: ResourceAlertResponse | null;
  alertLevel?: string;
  alertStatus?: string;
}

const ResourceAlertSection: React.FC<ResourceAlertSectionProps> = ({ alertData, alertLevel, alertStatus }) => {
  if (!alertData) return null;
  const filteredAlerts = alertData.recentAlerts.filter((item) => {
    if (alertLevel && item.alertLevel !== alertLevel) return false;
    if (alertStatus && item.status !== alertStatus) return false;
    return true;
  });
  const isFiltered = Boolean(alertLevel || alertStatus);

  return (
    <Card className="border-l-4 border-l-orange-500">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            资源告警
          </span>
          {isFiltered && <Badge variant="secondary">已定位问题条目</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <AlertStatsCards stats={alertData.stats} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Top5AlertChart data={alertData.top5Resources} />
          <ProjectAlertChart data={alertData.projectStats} />
        </div>
        <div>
          <h4 className="text-sm font-medium mb-2">{isFiltered ? '定位到的告警条目' : '最近告警'}</h4>
          <RecentAlertsTable alerts={filteredAlerts} />
        </div>
      </CardContent>
    </Card>
  );
};

export default ResourceAlertSection;
