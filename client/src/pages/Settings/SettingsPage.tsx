import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@client/src/components/ui/tabs';
import { Badge } from '@client/src/components/ui/badge';
import ProjectPermissionManager from '../Operation/ProjectPermissionManager';
import CostConfigPage from '../CloudCost/CostConfigPage';
import CmdbConfigTab from '../ComplianceAsset/CmdbConfigTab';
import DataSourceConfigTab from '../Operation/DataSourceConfigTab';
import ProjectSettingsManager from './ProjectSettingsManager';
import NotificationSettingsManager from './NotificationSettingsManager';

type SettingsTab = 'projects' | 'permissions' | 'cost' | 'cmdb' | 'operationDatasource' | 'notifications';

const VALID_TABS: SettingsTab[] = ['projects', 'permissions', 'cost', 'cmdb', 'operationDatasource', 'notifications'];

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = useMemo(() => {
    const raw = searchParams.get('tab') as SettingsTab | null;
    return raw && VALID_TABS.includes(raw) ? raw : 'projects';
  }, [searchParams]);

  const changeTab = (value: string) => {
    const next = value as SettingsTab;
    setSearchParams({ tab: next });
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">设置</h1>
          <p className="mt-1 text-sm text-muted-foreground">集中管理项目、系统权限、成本配置、数据源和告警通知。</p>
        </div>
        <Badge variant="secondary">管理员 / 维护者</Badge>
      </div>

      <Tabs value={activeTab} onValueChange={changeTab}>
        <TabsList>
          <TabsTrigger value="projects">项目配置</TabsTrigger>
          <TabsTrigger value="permissions">权限管理</TabsTrigger>
          <TabsTrigger value="cost">成本配置</TabsTrigger>
          <TabsTrigger value="cmdb">CMDB 数据源</TabsTrigger>
          <TabsTrigger value="operationDatasource">运营数据源</TabsTrigger>
          <TabsTrigger value="notifications">告警通知</TabsTrigger>
        </TabsList>
      </Tabs>

      {activeTab === 'projects' && <ProjectSettingsManager />}
      {activeTab === 'permissions' && <ProjectPermissionManager />}
      {activeTab === 'cost' && <CostConfigPage />}
      {activeTab === 'cmdb' && (
        <Card>
          <CardHeader>
            <CardTitle>CMDB 数据源配置</CardTitle>
          </CardHeader>
          <CardContent>
            <CmdbConfigTab />
          </CardContent>
        </Card>
      )}
      {activeTab === 'operationDatasource' && (
        <Card>
          <CardHeader>
            <CardTitle>运营数据源配置</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-8">
              <DataSourceConfigTab
                module="health"
                title="健康度数据源"
                description="配置工单系统API，同步SLA可用性、达成率、MTTR等指标"
                localFields={['score', 'slaAvailability', 'slaReachRate', 'mttr', 'responseTime', 'resourceType', 'ticketType', 'statisticDate']}
                dimensionMap={{ connection: 'platform_health', mapping: 'platform_health', sync: 'platform_health' }}
              />
              <div className="border-t pt-6">
                <DataSourceConfigTab
                  module="compliance"
                  title="合规告警数据源"
                  description="配置合规系统API，同步合规告警数据"
                  localFields={['alertType', 'alertTime', 'level', 'content', 'status']}
                  dimensionMap={{ connection: 'compliance_alert', mapping: 'compliance_alert', sync: 'compliance_alert' }}
                />
              </div>
              <div className="border-t pt-6">
                <DataSourceConfigTab
                  module="alert"
                  title="资源告警数据源"
                  description="配置监控系统API，同步资源告警数据"
                  localFields={['resourceName', 'resourceType', 'alertLevel', 'alertContent', 'status', 'alertTime', 'resolvedTime']}
                  dimensionMap={{ connection: 'resource_alert', mapping: 'resource_alert', sync: 'resource_alert' }}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      {activeTab === 'notifications' && <NotificationSettingsManager />}
    </div>
  );
}
