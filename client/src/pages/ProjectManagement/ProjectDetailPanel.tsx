import React, { useState } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Badge } from '@client/src/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@client/src/components/ui/tabs';
import { Button } from '@client/src/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Input } from '@client/src/components/ui/input';
import { UserDisplay } from '@client/src/components/business-ui/user-display';
import { AlertTriangle, AlertCircle, CheckCircle2, Plus, Heart } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@/lib/api-client';
import type {
  ProjectItem,
  ReceiptProgressResponse,
  PaymentProgressResponse,
  ManhourBurnupResponse,
  FinanceAlertSummary,
  CreateFinanceNodeRequest,
  ProjectFinanceHealthItem,
} from '@shared/api.interface';
import FinanceNodeDialog from './FinanceNodeDialog';
import { CanRole } from '@/lib/auth';

const STATUS_MAP: Record<string, { label: string; variant: 'blue' | 'green' | 'gray' | 'orange' | 'red' }> = {
  planning: { label: '规划中', variant: 'blue' },
  active: { label: '进行中', variant: 'green' },
  completed: { label: '已完成', variant: 'gray' },
  suspended: { label: '已暂停', variant: 'orange' },
};

const VARIANT_CLASS: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
  green: 'bg-green-100 text-green-700 hover:bg-green-200',
  gray: 'bg-gray-100 text-gray-700 hover:bg-gray-200',
  orange: 'bg-orange-100 text-orange-700 hover:bg-orange-200',
  red: 'bg-red-100 text-red-700 hover:bg-red-200',
};

interface ProjectDetailPanelProps {
  activeProject: ProjectItem;
  detailLoading: boolean;
  receiptData: ReceiptProgressResponse | null;
  paymentData: PaymentProgressResponse | null;
  manhourData: ManhourBurnupResponse | null;
  healthData: ProjectFinanceHealthItem | null;
  onRefresh: () => void;
}

const ProjectDetailPanel: React.FC<ProjectDetailPanelProps> = ({
  activeProject,
  detailLoading,
  receiptData,
  paymentData,
  manhourData,
  healthData,
  onRefresh,
}) => {
  const [alerts, setAlerts] = useState<FinanceAlertSummary | null>(null);
  const [nodeDialogOpen, setNodeDialogOpen] = useState(false);
  const [editingNodeKey, setEditingNodeKey] = useState<string | null>(null);
  const [delayedDateDraft, setDelayedDateDraft] = useState('');
  const [pendingDelayedKey, setPendingDelayedKey] = useState<string | null>(null);

  const fetchAlerts = async () => {
    try {
      const res = await axiosForBackend({
        url: `/api/projects/${activeProject.id}/finance-alerts`,
        method: 'GET',
      });
      setAlerts(res.data);
    } catch (err) {
      logger.error('获取预警失败', err);
    }
  };

  React.useEffect(() => {
    if (activeProject.id) fetchAlerts();
  }, [activeProject.id]);

  const handleNodeSubmit = async (data: CreateFinanceNodeRequest) => {
    await axiosForBackend({
      url: `/api/projects/${activeProject.id}/finance-nodes`,
      method: 'POST',
      data,
    });
    onRefresh();
    fetchAlerts();
  };

  const handleNodeStatusChange = async (
    financeId: string | undefined,
    nodeIndex: number,
    newStatus: string,
    delayedDate?: string,
  ) => {
    if (!activeProject || !financeId) return;
    try {
      const source = receiptData?.nodes.filter((n) => n.financeId === financeId).length
        ? receiptData
        : paymentData;
      if (!source) return;

      const nodesForThisRecord = source.nodes
        .filter((n) => n.financeId === financeId)
        .map((n) => {
          const actualItem = source.actual.find((a) => a.date === n.name);
          const isTarget = source.nodes.indexOf(n) === nodeIndex;
          const nodeData: { date: string; amount: number; status: string; delayedDate?: string } = {
            date: n.name,
            amount: actualItem?.amount ?? 0,
            status: isTarget ? newStatus : (n.status ?? 'pending'),
          };
          if (isTarget && newStatus === 'delayed' && delayedDate) {
            nodeData.delayedDate = delayedDate;
          } else if (isTarget && newStatus !== 'delayed') {
            nodeData.delayedDate = undefined;
          } else if (n.status === 'delayed' && n.delayedDate) {
            nodeData.delayedDate = n.delayedDate;
          }
          return nodeData;
        });

      await axiosForBackend({
        url: `/api/projects/${activeProject.id}/finance-nodes/${financeId}`,
        method: 'PUT',
        data: { actualProgress: { nodes: nodesForThisRecord } },
      });
      setEditingNodeKey(null);
      setDelayedDateDraft('');
      setPendingDelayedKey(null);
      onRefresh();
      fetchAlerts();
    } catch (err) {
      logger.error('更新节点状态失败', err);
    }
  };

  const buildLineOption = (
    planned: Array<{ date: string; amount: number }>,
    actual: Array<{ date: string; amount: number }>,
  ): EChartsOption => ({
    tooltip: { trigger: 'axis' },
    legend: { data: ['计划进度', '实际进度'], bottom: 0 },
    grid: { top: 20, right: 20, bottom: '22%', left: 50, containLabel: true },
    xAxis: {
      type: 'category',
      data: planned.map((p) => p.date),
      axisLabel: { rotate: 30 },
    },
    yAxis: { type: 'value' },
    series: [
      { name: '计划进度', type: 'line', data: planned.map((p) => p.amount), smooth: true, itemStyle: { color: '#3b82f6' } },
      { name: '实际进度', type: 'line', data: actual.map((a) => a.amount), smooth: true, itemStyle: { color: '#22c55e' } },
    ],
  });

  const buildHealthOption = (health: ProjectFinanceHealthItem): EChartsOption => {
    const onTimeRate = Math.round((1 - health.overdueRate) * 100);
    const budgetRemainRate = health.budgetHours > 0
      ? Math.round((health.remainingHours / health.budgetHours) * 100)
      : 100;
    return {
      tooltip: {},
      radar: {
        indicator: [
          { name: '收付款按时率' },
          { name: '预算剩余率' },
        ],
        center: ['50%', '55%'],
        radius: '65%',
      },
      series: [{
        type: 'radar',
        data: [{
          value: [onTimeRate, budgetRemainRate],
          name: health.projectName,
          areaStyle: { color: 'rgba(24,144,255,0.2)' },
          lineStyle: { color: '#1890ff' },
          itemStyle: { color: '#1890ff' },
        }],
      }],
    };
  };

  const buildBurndownOption = (
    burndownData: Array<{ date: string; idealRemaining: number; actualRemaining: number }>,
  ): EChartsOption => ({
    tooltip: { trigger: 'axis' },
    legend: { data: ['理想剩余', '实际剩余'], bottom: 0 },
    grid: { top: 20, right: 20, bottom: '22%', left: 60, containLabel: true },
    xAxis: {
      type: 'category',
      data: burndownData.map((d) => d.date),
      axisLabel: { rotate: 30 },
    },
    yAxis: { type: 'value', name: '剩余工时(h)' },
    series: [
      { name: '理想剩余', type: 'line', data: burndownData.map((d) => d.idealRemaining), smooth: true, itemStyle: { color: '#3b82f6' }, lineStyle: { type: 'dashed' } },
      { name: '实际剩余', type: 'line', data: burndownData.map((d) => d.actualRemaining), smooth: true, itemStyle: { color: '#ef4444' } },
    ],
  });

  const renderProgressNodes = (
    nodes: Array<{ name: string; plannedDate: string; actualDate?: string; status: string; financeId?: string; delayedDate?: string }>,
    type: 'receipt' | 'payment',
    data: ReceiptProgressResponse | PaymentProgressResponse,
  ) => {
    if (!nodes.length) return <p className="text-muted-foreground text-sm">暂无节点数据</p>;
    return (
      <div className="mt-3 space-y-2">
        {nodes.map((n, i) => {
          const key = `${type}-${i}`;
          const isEditing = editingNodeKey === key;
          const isDelayedEditing = isEditing && (n.status === 'delayed' || pendingDelayedKey === key);
          return (
            <div key={i} className="border-b pb-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{n.name}</span>
                {isEditing ? (
                  <Select
                    value={pendingDelayedKey === key ? 'delayed' : n.status}
                    onValueChange={(v) => {
                      if (v === 'delayed') {
                        setPendingDelayedKey(key);
                        setDelayedDateDraft(n.delayedDate ?? '');
                      } else {
                        setPendingDelayedKey(null);
                        handleNodeStatusChange(n.financeId, i, v);
                      }
                    }}
                  >
                    <SelectTrigger className="w-[100px] h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">进行中</SelectItem>
                      <SelectItem value="completed">已完成</SelectItem>
                      <SelectItem value="delayed">已延期</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <CanRole
                    roles={['maintainer', 'admin']}
                    fallback={(
                      <Badge className={VARIANT_CLASS[n.status === 'completed' ? 'green' : n.status === 'delayed' ? 'orange' : 'blue']}>
                        {n.status === 'completed' ? '已完成' : n.status === 'delayed' ? '已延期' : '进行中'}
                      </Badge>
                    )}
                  >
                    <Badge
                      className={`${VARIANT_CLASS[n.status === 'completed' ? 'green' : n.status === 'delayed' ? 'orange' : 'blue']} cursor-pointer`}
                      onClick={() => {
                        setEditingNodeKey(key);
                        setPendingDelayedKey(null);
                        setDelayedDateDraft('');
                      }}
                    >
                      {n.status === 'completed' ? '已完成' : n.status === 'delayed' ? '已延期' : '进行中'}
                    </Badge>
                  </CanRole>
                )}
              </div>
              {isDelayedEditing && (
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">延期至</span>
                  <Input
                    type="date"
                    value={delayedDateDraft}
                    onChange={(e) => setDelayedDateDraft(e.target.value)}
                    className="h-7 text-xs w-[140px]"
                  />
                  <Button
                    size="sm"
                    className="h-7 text-xs px-2"
                    disabled={!delayedDateDraft}
                    onClick={() => handleNodeStatusChange(n.financeId, i, 'delayed', delayedDateDraft)}
                  >
                    确认
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs px-2"
                    onClick={() => setPendingDelayedKey(null)}
                  >
                    取消
                  </Button>
                </div>
              )}
              {!isEditing && n.status === 'delayed' && n.delayedDate && (
                <span className="text-xs text-orange-600 mt-0.5 block">延期至 {n.delayedDate}</span>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderAlertSummary = () => {
    if (!alerts || alerts.totalAlerts === 0) return null;

    const alertIcon = (level: string) => {
      if (level === 'high') return <AlertTriangle className="size-4 text-red-500" />;
      if (level === 'medium') return <AlertCircle className="size-4 text-orange-500" />;
      return <CheckCircle2 className="size-4 text-green-500" />;
    };

    return (
      <div className="mb-4 rounded-lg border bg-red-50 p-3">
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle className="size-4 text-red-500" />
          <span className="text-sm font-medium text-red-700">
            财务预警 ({alerts.totalAlerts} 项)
          </span>
        </div>
        <div className="space-y-1.5 max-h-36 overflow-auto">
          {alerts.items.slice(0, 5).map((item) => (
            <div key={item.id} className="flex items-start gap-2 text-xs">
              {alertIcon(item.level)}
              <div>
                <span className={item.level === 'high' ? 'text-red-700 font-medium' : 'text-orange-700'}>
                  {item.title}
                </span>
                <p className="text-muted-foreground mt-0.5">{item.description}</p>
              </div>
            </div>
          ))}
          {alerts.items.length > 5 && (
            <p className="text-xs text-muted-foreground">... 还有 {alerts.items.length - 5} 项预警</p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-[520px] flex-shrink-0 bg-card border rounded-lg p-4 overflow-auto">
      <div className="mb-4">
        <h2 className="text-lg font-semibold">{activeProject.projectName}</h2>
        <p className="text-sm text-muted-foreground mt-1">编号: {activeProject.projectCode}</p>
        <div className="flex items-center gap-2 mt-2">
          <Badge className={VARIANT_CLASS[STATUS_MAP[activeProject.status]?.variant ?? 'gray']}>
            {STATUS_MAP[activeProject.status]?.label ?? activeProject.status}
          </Badge>
          <span className="text-sm text-muted-foreground">
            负责人: <UserDisplay userId={activeProject.owner} />
          </span>
        </div>

        <div className="mt-3">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-medium">备注</span>
          </div>
          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
            {activeProject.remark || '暂无备注'}
          </p>
        </div>
      </div>

      {renderAlertSummary()}

      {healthData && (
        <div className="mb-4 rounded-lg border p-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <Heart className="size-4" style={{ color: healthData.healthScore >= 80 ? '#22c55e' : healthData.healthScore >= 60 ? '#f59e0b' : '#ef4444' }} />
                <span className="text-sm font-medium">财务健康度</span>
                <span
                  className="text-lg font-bold"
                  style={{ color: healthData.healthScore >= 80 ? '#22c55e' : healthData.healthScore >= 60 ? '#f59e0b' : '#ef4444' }}
                >
                  {healthData.healthScore}分
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div>逾期率: <span className={healthData.overdueRate > 0 ? 'text-red-500 font-medium' : ''}>{(healthData.overdueRate * 100).toFixed(1)}%</span> ({healthData.overdueNodes}/{healthData.totalNodes}节点)</div>
                <div>燃尽率: <span className={healthData.burnRate > 0.9 ? 'text-red-500 font-medium' : ''}>{(healthData.burnRate * 100).toFixed(1)}%</span> (剩余{healthData.remainingHours}h)</div>
              </div>
            </div>
            <div className="w-[140px] h-[140px] flex-shrink-0">
              <ReactECharts
                option={buildHealthOption(healthData)}
                theme="ud"
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>
        </div>
      )}

      {detailLoading ? (
        <p className="text-muted-foreground text-sm">加载中...</p>
      ) : (
        <>
          <Tabs defaultValue="receipt">
            <div className="flex items-center justify-between mb-2">
              <TabsList>
                <TabsTrigger value="receipt" className="flex-1">回款进度</TabsTrigger>
                <TabsTrigger value="payment" className="flex-1">付款进度</TabsTrigger>
                <TabsTrigger value="manhour" className="flex-1">人力燃尽</TabsTrigger>
              </TabsList>
              <CanRole roles={['maintainer', 'admin']} fallback={null}>
                <Button size="sm" variant="outline" className="ml-2" onClick={() => setNodeDialogOpen(true)}>
                  <Plus className="size-3 mr-1" />
                  录入
                </Button>
              </CanRole>
            </div>

            <TabsContent value="receipt" className="mt-4">
              {receiptData && receiptData.planned.length > 0 ? (
                <>
                  <div className="h-[300px]">
                    <ReactECharts
                      option={buildLineOption(receiptData.planned, receiptData.actual)}
                      theme="ud"
                      style={{ width: '100%', height: '100%' }}
                    />
                  </div>
                  <div className="mt-2 text-sm text-muted-foreground">
                    偏离率: {(receiptData.deviationRate * 100).toFixed(1)}%
                  </div>
                  {renderProgressNodes(receiptData.nodes, 'receipt', receiptData)}
                </>
              ) : (
                <p className="text-muted-foreground text-sm">暂无回款数据</p>
              )}
            </TabsContent>

            <TabsContent value="payment" className="mt-4">
              {paymentData && paymentData.planned.length > 0 ? (
                <>
                  {paymentData.supplierName && (
                    <p className="text-sm mb-2">供应商: {paymentData.supplierName}</p>
                  )}
                  <div className="h-[300px]">
                    <ReactECharts
                      option={buildLineOption(paymentData.planned, paymentData.actual)}
                      theme="ud"
                      style={{ width: '100%', height: '100%' }}
                    />
                  </div>
                  <div className="mt-2 text-sm text-muted-foreground">
                    偏离率: {(paymentData.deviationRate * 100).toFixed(1)}%
                  </div>
                  {renderProgressNodes(paymentData.nodes, 'payment', paymentData)}
                </>
              ) : (
                <p className="text-muted-foreground text-sm">暂无付款数据</p>
              )}
            </TabsContent>

            <TabsContent value="manhour" className="mt-4">
              {manhourData && manhourData.burndownData.length > 0 ? (
                <>
                  <div className="h-[300px]">
                    <ReactECharts
                      option={buildBurndownOption(manhourData.burndownData)}
                      theme="ud"
                      style={{ width: '100%', height: '100%' }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    总预算工时: {manhourData.totalBudgetHours}h
                  </p>
                  <div className="mt-4">
                    <h3 className="text-sm font-medium mb-2">月度数据</h3>
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-1 px-2">月份</th>
                          <th className="text-right py-1 px-2">计划工时</th>
                          <th className="text-right py-1 px-2">实际工时</th>
                          <th className="text-right py-1 px-2">偏离率</th>
                        </tr>
                      </thead>
                      <tbody>
                        {manhourData.monthlyData.map((m, i) => (
                          <tr key={i} className="border-b">
                            <td className="py-1 px-2">{m.month}</td>
                            <td className="text-right py-1 px-2">{m.plannedHours}h</td>
                            <td className="text-right py-1 px-2">{m.actualHours}h</td>
                            <td className="text-right py-1 px-2">{(m.deviationRate * 100).toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">暂无工时数据</p>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}

      <FinanceNodeDialog
        open={nodeDialogOpen}
        onOpenChange={setNodeDialogOpen}
        projectId={activeProject.id}
        onSubmit={handleNodeSubmit}
      />
    </div>
  );
};

export default ProjectDetailPanel;
