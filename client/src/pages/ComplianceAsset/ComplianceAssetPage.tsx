import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '@client/src/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@client/src/components/ui/tabs';
import { useProjectFilter } from '@client/src/hooks/useProjectFilter';
import AssetTrendChart from './AssetTrendChart';
import AssetInsightSection from './AssetInsightSection';
import HardwareAssetTab from './HardwareAssetTab';
import CloudAssetTab from './CloudAssetTab';

interface ComplianceAssetPageProps {}

export interface AssetDrillParams {
  assetType: 'hardware' | 'cloud';
  typeFilter?: string;
  issueFilter?: string;
  issueLabel?: string;
}

const ComplianceAssetPage: React.FC<ComplianceAssetPageProps> = () => {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'hardware' | 'cloud'>((searchParams.get('assetType') as 'hardware' | 'cloud') || 'hardware');
  const [typeFilter, setTypeFilter] = useState<string | undefined>(searchParams.get('type') || undefined);
  const [issueFilter, setIssueFilter] = useState<string | undefined>(searchParams.get('issue') || undefined);
  const [issueLabel, setIssueLabel] = useState<string | undefined>(searchParams.get('issueLabel') || undefined);
  const { selectedProjectId, setSelectedProjectId } = useProjectFilter();

  React.useEffect(() => {
    const projectId = searchParams.get('projectId');
    if (projectId && projectId !== selectedProjectId) setSelectedProjectId(projectId);
    const assetType = searchParams.get('assetType');
    if (assetType === 'hardware' || assetType === 'cloud') setActiveTab(assetType);
    setTypeFilter(searchParams.get('type') || undefined);
    setIssueFilter(searchParams.get('issue') || undefined);
    setIssueLabel(searchParams.get('issueLabel') || undefined);
  }, [searchParams, selectedProjectId, setSelectedProjectId]);

  const handleBarClick = (params: { assetType: 'hardware' | 'cloud'; categoryKey: string }) => {
    setActiveTab(params.assetType);
    setTypeFilter(params.categoryKey);
  };

  const handleTabChange = (tab: 'hardware' | 'cloud') => {
    setActiveTab(tab);
    setTypeFilter(undefined);
    setIssueFilter(undefined);
    setIssueLabel(undefined);
  };

  const handleAssetDrill = (params: AssetDrillParams) => {
    setActiveTab(params.assetType);
    setTypeFilter(params.typeFilter);
    setIssueFilter(params.issueFilter);
    setIssueLabel(params.issueLabel);
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">资产管理</h1>
          <p className="text-sm text-muted-foreground mt-1">
            管理硬件、云资源、归属责任、成本信号和合规敏感资产
          </p>
        </div>
      </div>
      <AssetInsightSection projectId={selectedProjectId ?? undefined} onAssetDrill={handleAssetDrill} />
      <AssetTrendChart projectId={selectedProjectId ?? undefined} activeType={activeTab} onActiveTypeChange={handleTabChange} onBarClick={handleBarClick} />
      <Card className="p-4 border-border/50 shadow-sm">
        <Tabs value={activeTab} onValueChange={(value) => handleTabChange(value as 'hardware' | 'cloud')} className="gap-4">
          <TabsList>
            <TabsTrigger value="hardware">硬件资产</TabsTrigger>
            <TabsTrigger value="cloud">云资源资产</TabsTrigger>
          </TabsList>
        </Tabs>
        {activeTab === 'hardware' ? (
          <HardwareAssetTab
            projectId={selectedProjectId ?? undefined}
            typeFilter={typeFilter}
            issueFilter={issueFilter}
            issueLabel={issueLabel}
            onIssueFilterClear={() => { setIssueFilter(undefined); setIssueLabel(undefined); }}
            onTypeFilterChange={(value) => { setTypeFilter(value); setIssueFilter(undefined); setIssueLabel(undefined); }}
          />
        ) : (
          <CloudAssetTab
            projectId={selectedProjectId ?? undefined}
            typeFilter={typeFilter}
            issueFilter={issueFilter}
            issueLabel={issueLabel}
            onIssueFilterClear={() => { setIssueFilter(undefined); setIssueLabel(undefined); }}
            onTypeFilterChange={(value) => { setTypeFilter(value); setIssueFilter(undefined); setIssueLabel(undefined); }}
          />
        )}
      </Card>
    </div>
  );
};

export default ComplianceAssetPage;
