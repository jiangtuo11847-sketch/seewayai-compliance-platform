/* 前后端共享的类型写在这里 */

// ====== Dashboard 大盘模块 ======

export interface HealthScore {
  totalScore: number;
  complianceScore: number;
  stabilityScore: number;
  costScore: number;
  financeScore: number;
  riskScore: number;
}

export interface CoreMetrics {
  totalProjects: number;
  alertCount: number;
  costAnomalyCount: number;
  pendingTicketCount: number;
  financeAnomalyCount: number;
}

export interface ProjectStatusItem {
  status: string;
  count: number;
  projectNames: string[];
}

export interface AlertTrendSummary {
  items: Array<{ date: string; pending: number; processed: number; total: number }>;
}

export interface ProjectHealthItem {
  projectId: string;
  projectName: string;
  projectCode: string;
  status: string;
  healthScore: number;
}

export type DashboardInsightSeverity = 'critical' | 'warning' | 'normal';
export type DashboardInsightDomain = 'finance' | 'assets' | 'cloudCost' | 'operation' | 'compliance';

export interface DashboardInsightCard {
  id: string;
  domain: DashboardInsightDomain;
  severity: DashboardInsightSeverity;
  title: string;
  metric: string;
  unit?: string;
  summary: string;
  evidence: string;
  action: string;
  to: string;
}

export interface DashboardActionItem {
  id: string;
  severity: DashboardInsightSeverity;
  domain: DashboardInsightDomain;
  title: string;
  projectName: string;
  count: number;
  reason: string;
  nextStep: string;
  to: string;
}

export interface DashboardProjectRiskItem {
  projectId: string;
  projectName: string;
  projectCode: string;
  healthScore: number;
  financeRisk: number;
  assetRisk: number;
  costRisk: number;
  operationRisk: number;
  complianceRisk: number;
  topReason: string;
}

export interface DashboardDomainSignal {
  domain: DashboardInsightDomain;
  label: string;
  severity: DashboardInsightSeverity;
  value: number;
  unit: string;
  action: string;
  to: string;
}

export interface DashboardManagementInsights {
  cards: DashboardInsightCard[];
  actions: DashboardActionItem[];
  projectRisks: DashboardProjectRiskItem[];
  domainSignals: DashboardDomainSignal[];
}

export interface DashboardOverviewResponse {
  healthScore: HealthScore;
  coreMetrics: CoreMetrics;
  projectStatusDistribution: ProjectStatusItem[];
  projectHealthList: ProjectHealthItem[];
  regulationUpdates: RegulationUpdateItem[];
  latestDynamics: RegulationLatestDynamic[];
  industryDynamics: IndustryDynamicItem[];
  managementInsights: DashboardManagementInsights;
}

// ====== Project 项目管理模块 ======

export type ProjectMemberRole = 'viewer' | 'maintainer';

export interface ProjectMember {
  userId: string;
  role: ProjectMemberRole;
}

export interface ProjectItem {
  id: string;
  projectCode: string;
  projectName: string;
  status: string;
  startDate: string;
  endDate: string;
  owner: string;
  members: ProjectMember[] | null;
  remark?: string;
}

export interface ProjectListResponse {
  items: ProjectItem[];
  total: number;
}

export interface ProgressNode {
  name: string;
  plannedDate: string;
  actualDate?: string;
  status: string;
  financeId?: string;
  delayedDate?: string;
}

export interface ProgressData {
  planned: Array<{ date: string; amount: number }>;
  actual: Array<{ date: string; amount: number; status?: string; delayedDate?: string }>;
  deviationRate: number;
  nodes: ProgressNode[];
}

export interface ReceiptProgressResponse extends ProgressData {}

export interface PaymentProgressResponse extends ProgressData {
  supplierName: string;
}

export interface ManhourMonthlyData {
  month: string;
  plannedHours: number;
  actualHours: number;
  deviationRate: number;
}

export interface ManhourBurnupData {
  date: string;
  cumulativePlanned: number;
  cumulativeActual: number;
}

export interface ManhourBurndownData {
  date: string;
  idealRemaining: number;
  actualRemaining: number;
}

export interface ManhourBurnupResponse {
  monthlyData: ManhourMonthlyData[];
  burnupData: ManhourBurnupData[];
  burndownData: ManhourBurndownData[];
  totalBudgetHours: number;
}

export type FinanceAlertType = 'overdue' | 'upcoming' | 'deviation_exceed';
export type FinanceAlertLevel = 'high' | 'medium' | 'low';

export interface FinanceAlertItem {
  id: string;
  type: FinanceAlertType;
  level: FinanceAlertLevel;
  financeType: 'receipt' | 'payment';
  title: string;
  description: string;
  dueDate?: string;
  deviationRate?: number;
}

export interface FinanceAlertSummary {
  totalAlerts: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  overdueCount: number;
  upcomingCount: number;
  deviationExceedCount: number;
  items: FinanceAlertItem[];
}

export interface CreateFinanceNodeRequest {
  financeType: 'receipt' | 'payment' | 'manhour';
  supplierName?: string;
  month?: string;
  plannedProgress?: { nodes: Array<{ date: string; amount: number }> };
  actualProgress?: { nodes: Array<{ date: string; amount: number; status: string; delayedDate?: string }> };
  plannedHours?: number;
  actualHours?: number;
}

export interface UpdateFinanceNodeRequest {
  supplierName?: string;
  month?: string;
  plannedProgress?: { nodes: Array<{ date: string; amount: number }> };
  actualProgress?: { nodes: Array<{ date: string; amount: number; status: string; delayedDate?: string }> };
  plannedHours?: number;
  actualHours?: number;
  deviationRate?: number;
}

export interface FinanceOverviewMetrics {
  totalProjects: number;
  projectsWithAlerts: number;
  totalOverdueCount: number;
  totalUpcomingCount: number;
  totalDeviationExceedCount: number;
  avgDeviationRate: number;
}

export interface ProjectFinanceHealthItem {
  projectId: string;
  projectName: string;
  projectCode: string;
  overdueRate: number;
  burnRate: number;
  healthScore: number;
  overdueNodes: number;
  totalNodes: number;
  budgetHours: number;
  remainingHours: number;
}

export interface FinanceOverviewResponse {
  metrics: FinanceOverviewMetrics;
  projectHealth: ProjectFinanceHealthItem[];
  recentAlerts: FinanceAlertItem[];
}

// ====== Compliance 合规模块 ======

export interface AlertTrendItem {
  date: string;
  count: number;
}

export interface AlertTrendResponse {
  [alertTypeKey: string]: AlertTrendItem[];
}

// ====== Asset 资产模块 ======

export interface HardwareAssetItem {
  id: string;
  assetCode: string;
  assetName: string;
  type: string;
  sourceSystem?: string;
  externalId?: string;
  lifecycleStage?: string;
  lastDiscoveredAt?: string;
  lastActiveAt?: string;
  location?: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  businessSystem?: string;
  department?: string;
  maintainer?: string;
  supplierName?: string;
  supplierContact?: string;
  contractName?: string;
  contractNo?: string;
  contractExpireDate?: string;
  certificateName?: string;
  certificateNo?: string;
  certificateExpireDate?: string;
  licenseName?: string;
  licenseNo?: string;
  licenseExpireDate?: string;
  maintenanceVendor?: string;
  maintenanceLevel?: string;
  riskLevel?: string;
  riskReason?: string;
  isSensitive?: boolean;
  dataCategory?: string;
  complianceTags?: string[];
  purchaseDate: string;
  maintenanceExpireDate: string;
  status: string;
  owner: string;
  projectId?: string;
}

export interface HardwareAssetStat {
  totalCount: number;
  typeCount: Record<string, number>;
  expiringCount: number;
}

export interface HardwareAssetListResponse {
  items: HardwareAssetItem[];
  total: number;
  stat: HardwareAssetStat;
}

export interface CloudAssetItem {
  id: string;
  resourceId: string;
  resourceName: string;
  type: string;
  vendor: string;
  accountId: string;
  sourceSystem?: string;
  externalId?: string;
  lifecycleStage?: string;
  lastDiscoveredAt?: string;
  lastActiveAt?: string;
  region?: string;
  availabilityZone?: string;
  vpcId?: string;
  subnetId?: string;
  privateIp?: string;
  publicIp?: string;
  instanceSpec?: string;
  businessSystem?: string;
  department?: string;
  maintainer?: string;
  supplierName?: string;
  supplierContact?: string;
  belongCompany: string;
  costCenter: string;
  billingAccountId?: string;
  budgetCode?: string;
  contractName?: string;
  contractNo?: string;
  contractExpireDate?: string;
  certificateName?: string;
  certificateNo?: string;
  certificateExpireDate?: string;
  licenseName?: string;
  licenseNo?: string;
  licenseExpireDate?: string;
  maintenanceVendor?: string;
  maintenanceLevel?: string;
  maintenanceExpireDate?: string;
  riskLevel?: string;
  riskReason?: string;
  isSensitive?: boolean;
  dataCategory?: string;
  dataPurpose?: string;
  isCrossBorder?: boolean;
  isExternallyShared?: boolean;
  complianceTags?: string[];
  owner: string;
  status: string;
  projectId?: string;
}

export interface CloudAssetStat {
  totalCount: number;
  typeCount: Record<string, number>;
  vendorCount: Record<string, number>;
}

export interface CloudAssetListResponse {
  items: CloudAssetItem[];
  total: number;
  stat: CloudAssetStat;
}

export interface AssetTrendItem {
  month: string;
  totalCount: number;
  newCount: number;
  removedCount: number;
  categories: Array<{ name: string; count: number; delta: number; removedDelta: number }>;
}

export interface AssetTrendResponse {
  hardware: AssetTrendItem[];
  cloud: AssetTrendItem[];
}

export type AssetInsightSeverity = 'high' | 'medium' | 'low';

export interface AssetInsightMetric {
  key: string;
  label: string;
  value: number;
  unit?: string;
  severity?: AssetInsightSeverity;
  description: string;
  targetAssetType?: 'hardware' | 'cloud';
  targetIssue?: string;
  targetTypeFilter?: string;
}

export interface AssetInsightAction {
  id: string;
  severity: AssetInsightSeverity;
  title: string;
  reason: string;
  action: string;
  affectedCount: number;
  dimension: string;
  examples: string[];
  targetAssetType?: 'hardware' | 'cloud';
  targetIssue?: string;
  targetTypeFilter?: string;
}

export interface AssetDistributionItem {
  key: string;
  label: string;
  count: number;
  ratio: number;
}

export interface AssetProjectPortrait {
  projectId: string;
  projectName: string;
  assetCount: number;
  cloudAssetCount: number;
  hardwareAssetCount: number;
  alertCount: number;
  monthlyCost: number;
  riskCount: number;
  owners: string[];
}

export interface AssetInsightResponse {
  metrics: AssetInsightMetric[];
  actions: AssetInsightAction[];
  typeDistribution: AssetDistributionItem[];
  vendorDistribution: AssetDistributionItem[];
  projectPortraits: AssetProjectPortrait[];
}

// ====== Cloud Cost 云成本模块 ======

export interface CostTrendItem {
  date: string;
  amount: number;
  yearOnYear: number;
  monthOnMonth: number;
}

export interface CostRankingItem {
  accountId?: string;
  accountName?: string;
  type?: string;
  typeName?: string;
  amount: number;
  ratio: number;
}

export interface CostTrendDriver {
  dimension: 'account' | 'product' | 'owner' | 'costCenter' | 'company';
  dimensionName: string;
  value: string;
  label: string;
  ownerName?: string;
  currentAmount: number;
  previousAmount: number;
  deltaAmount: number;
  contributionRate: number;
  breakdowns: CostTrendDriverBreakdown[];
}

export interface CostTrendDriverBreakdown {
  dimension: 'account' | 'product' | 'usageType' | 'itemDescription' | 'owner' | 'costCenter' | 'company';
  dimensionName: string;
  value: string;
  label: string;
  currentAmount: number;
  previousAmount: number;
  deltaAmount: number;
  contributionRate: number;
}

export interface CostTrendInsight {
  period: string;
  previousPeriod: string;
  currentAmount: number;
  previousAmount: number;
  deltaAmount: number;
  deltaRate: number | null;
  direction: 'up' | 'down' | 'flat';
  summary: string;
  drivers: CostTrendDriver[];
}

export interface CostSummaryResponse {
  trendData: CostTrendItem[];
  topAccounts: CostRankingItem[];
  topResourceTypes: CostRankingItem[];
  trendInsights: CostTrendInsight[];
  totalAmount: number;
  yearOnYear: number;
  monthOnMonth: number;
}

export type OptimizationCategory = 'idle_resource' | 'oversized' | 'undersized' | 'modernizable' | 'paas_candidate' | 'reserved_candidate';

export interface CostOptimizationItem {
  id: string;
  productCode: string;
  productName: string;
  category: OptimizationCategory;
  currentSpec: string;
  recommendedSpec: string;
  monthlyCostBefore: number;
  monthlyCostAfter: number;
  monthlySavings: number;
  suggestion: string;
  status: string;
  detectTime: string;
}

export interface CostOptimizationListResponse {
  items: CostOptimizationItem[];
  total: number;
  stat: {
    totalCount: number;
    totalSavings: number;
    actualSavings: number;
    adoptedCount: number;
    pendingCount: number;
    dismissedCount: number;
    categoryCount: Record<string, number>;
    productCodes: Array<{ code: string; name: string }>;
  };
}

export interface OptimizationStatusUpdate {
  status: string;
}

export interface CostBillItem {
  id: string;
  accountId: string;
  resourceType: string;
  costDate: string;
  amount: number;
  belongCompany: string;
  costCenter: string;
  owner: string;
  isAnomaly: boolean;
  invoiceId: string;
  payerAccountId: string;
  linkedAccountId: string;
  linkedAccountName: string;
  recordType: string;
  productCode: string;
  productName: string;
  usageType: string;
  itemDescription: string;
  usageQuantity: number;
  costBeforeTax: number;
  credits: number;
  taxAmount: number;
  taxType: string;
  totalCost: number;
  currencyCode: string;
}

export interface CostBillListResponse {
  items: CostBillItem[];
  total: number;
}

export interface AttributionItem {
  dimensionValue: string;
  rawDimensionValue: string;
  currentAmount: number;
  previousAmount: number | null;
  ratio: number | null;
  belongCompany: string;
  costCenter: string;
  owner: string;
  linkedAccountName?: string;
}

export interface BatchAttributionUpdate {
  dimension: string;
  dimensionValue: string;
  rawDimensionValue: string;
  projectId?: string;
  startDate?: string;
  endDate?: string;
  belongCompany?: string;
  costCenter?: string;
  owner?: string;
}

export interface CostConfigRule {
  id: string;
  ruleType: 'account_mapping' | 'tag_mapping' | 'storage_sync' | 'cmdb_connection' | 'cmdb_field_mapping' | 'cmdb_sync_config' | 'health_connection' | 'health_field_mapping' | 'health_sync_config' | 'compliance_connection' | 'compliance_field_mapping' | 'compliance_sync_config' | 'alert_connection' | 'alert_field_mapping' | 'alert_sync_config' | 'optimization_cloud_api' | 'optimization_cmdb_link' | 'mail_gateway' | 'notification_rule';
  dimension: 'belong_company' | 'cost_center' | 'cloud_asset' | 'hardware_asset' | 'platform_health' | 'compliance_alert' | 'resource_alert' | 'notification';
  sourceKey: string;
  targetValue: string;
  description: string;
}

export interface CostConfigRuleListResponse {
  items: CostConfigRule[];
  total: number;
}

export type StorageProvider = 'aws_s3' | 'volcengine_tos';

export interface StorageSyncConfig {
  name: string;
  projectId: string;
  provider: StorageProvider;
  bucketName: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  roleArn: string;
  endpoint: string;
  filePathPrefix: string;
  schedule: string;
  enabled: boolean;
}

// ====== 优化数据源配置 ======

export interface OptimizationCloudApiConfig {
  name: string;
  projectId?: string;
  provider: 'aws';
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  roleArn: string;
  enabled: boolean;
}

export interface OptimizationCmdbLinkConfig {
  name: string;
  projectId?: string;
  connectionName: string;
  syncSpecs: boolean;
  syncMetrics: boolean;
  enabled: boolean;
}

export interface CloudApiTestResult {
  success: boolean;
  message: string;
  instanceCount?: number;
  region?: string;
}

export interface OptimizationSyncResult {
  success: boolean;
  inventorySynced?: number;
  metricsSynced?: number;
  cmdbSynced?: number;
  message: string;
}

export interface ResourceUtilizationItem {
  id: string;
  resourceId: string;
  resourceName: string;
  resourceType: string;
  instanceType: string;
  cpuAvg7d: number;
  cpuAvg30d: number;
  memoryAvg7d: number;
  riCoverage: string;
  status: string;
  dataSource: string;
}

export interface ResourceUtilizationResponse {
  items: ResourceUtilizationItem[];
  total: number;
}

// ====== CMDB 数据源配置 ======

export type CmdbAuthType = 'api_key' | 'basic_auth' | 'bearer_token';

export interface CmdbConnectionConfig {
  name: string;
  projectId?: string;
  baseUrl: string;
  authType: CmdbAuthType;
  authCredential: string;
  requestTimeout: number;
  pageSize: number;
  enabled: boolean;
}

export interface CmdbFieldMappingItem {
  projectId?: string;
  localField: string;
  cmdbField: string;
}

export interface CmdbSyncConfig {
  name: string;
  projectId?: string;
  connectionName: string;
  assetType: 'cloud' | 'hardware';
  apiPath: string;
  incrementalField: string;
  filterParams: string;
  projectMatchField: string;
  projectMappings: Array<{ cmdbValue: string; projectId: string }>;
  conflictStrategy: 'latest_wins' | 'remote_first' | 'local_first';
  syncCron: string;
  enabled: boolean;
}

export interface CmdbConnectionTestResult {
  success: boolean;
  message: string;
  assetCount?: number;
  diagnostics?: CmdbConnectionDiagnostics;
}

export interface CmdbConnectionDiagnostics {
  urlParsed: boolean;
  urlValid: boolean;
  urlError?: string;
  dnsResolved: boolean;
  dnsError?: string;
  tcpConnected: boolean;
  tcpError?: string;
  tlsHandshake: boolean;
  tlsError?: string;
  authHeaderSet: boolean;
  httpRequestSent: boolean;
  httpStatus?: number;
  httpStatusText?: string;
  httpError?: string;
  responseParsed: boolean;
  responseError?: string;
  responseTimeMs?: number;
  suggestions?: string[];
}

export interface CmdbSyncResult {
  success: boolean;
  syncedCount: number;
  failedCount: number;
  message: string;
}

// ====== 健康度数据源配置 ======

export type DataSourceAuthType = 'api_key' | 'basic_auth' | 'bearer_token';

export interface DataSourceConnectionConfig {
  name: string;
  projectId?: string;
  baseUrl: string;
  authType: DataSourceAuthType;
  authCredential: string;
  requestTimeout: number;
  pageSize: number;
  enabled: boolean;
}

export interface DataSourceFieldMappingItem {
  projectId?: string;
  localField: string;
  remoteField: string;
}

export interface HealthSyncConfig {
  name: string;
  projectId?: string;
  connectionName: string;
  apiPath: string;
  incrementalField: string;
  filterParams: string;
  projectMatchField: string;
  projectMappings: Array<{ remoteValue: string; projectId: string }>;
  conflictStrategy: 'latest_wins' | 'remote_first' | 'local_first';
  syncCron: string;
  enabled: boolean;
}

export const HEALTH_LOCAL_FIELDS = ['score', 'slaAvailability', 'slaReachRate', 'mttr', 'responseTime', 'resourceType', 'ticketType', 'statisticDate'] as const;

export interface DataSourceTestResult {
  success: boolean;
  message: string;
  recordCount?: number;
  diagnostics?: CmdbConnectionDiagnostics;
}

export interface DataSourceSyncResult {
  success: boolean;
  syncedCount: number;
  failedCount: number;
  message: string;
}

// ====== 合规告警数据源配置 ======

export interface ComplianceSyncConfig {
  name: string;
  projectId?: string;
  connectionName: string;
  apiPath: string;
  incrementalField: string;
  filterParams: string;
  projectMatchField: string;
  projectMappings: Array<{ remoteValue: string; projectId: string }>;
  conflictStrategy: 'latest_wins' | 'remote_first' | 'local_first';
  syncCron: string;
  enabled: boolean;
}

export const COMPLIANCE_LOCAL_FIELDS = ['alertType', 'alertTime', 'level', 'content', 'status'] as const;

// ====== 资源告警数据源配置 ======

export interface AlertSyncConfig {
  name: string;
  projectId?: string;
  connectionName: string;
  apiPath: string;
  incrementalField: string;
  filterParams: string;
  projectMatchField: string;
  projectMappings: Array<{ remoteValue: string; projectId: string }>;
  conflictStrategy: 'latest_wins' | 'remote_first' | 'local_first';
  syncCron: string;
  enabled: boolean;
}

export const ALERT_LOCAL_FIELDS = ['resourceName', 'resourceType', 'alertLevel', 'alertContent', 'status', 'alertTime', 'resolvedTime'] as const;

// ====== Platform 平台运营模块 ======

export interface SlaTicketTypeData {
  ticketType: string;
  slaReachRate: number;
  mttr: number;
  avgResponseTime: number;
}

export interface ResourceAlertStats {
  totalAlerts: number;
  firingAlerts: number;
  resolvedAlerts: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
}

export interface ResourceAlertProjectStats {
  projectId: string;
  projectName: string;
  totalAlerts: number;
  firingAlerts: number;
}

export interface ResourceAlertTopItem {
  resourceName: string;
  resourceType: string;
  alertCount: number;
  criticalCount: number;
  latestAlertTime: string;
}

export interface ResourceAlertItem {
  id: string;
  resourceName: string;
  resourceType: string;
  alertLevel: string;
  alertContent: string;
  status: string;
  alertTime: string;
  resolvedTime?: string;
  projectId?: string;
}

export interface ResourceAlertResponse {
  stats: ResourceAlertStats;
  projectStats: ResourceAlertProjectStats[];
  top5Resources: ResourceAlertTopItem[];
  recentAlerts: ResourceAlertItem[];
}

export interface PlatformHealthResponse {
  resourceHealthScore: number;
  slaAvailability: number;
  slaReachRate: number;
  mttr: number;
  avgResponseTime: number;
  complianceScore: number;
  stabilityScore: number;
  trendData: Array<{ date: string; score: number }>;
  slaData: SlaTicketTypeData[];
  alertStats: ResourceAlertStats;
  top5AlertResources: ResourceAlertTopItem[];
}

export type SlaTrendGranularity = 'week' | 'month' | 'year';

export interface SlaTrendItem {
  period: string;
  ticketType: string;
  slaReachRate: number;
  avgResponseTime: number;
  avgResolutionTime: number;
}

export interface SlaTrendResponse {
  items: SlaTrendItem[];
}

export type ContractCertificateStatus = 'valid' | 'expired' | 'terminated' | 'renewing';

export interface ContractCertificateItem {
  id: string;
  type: string;
  name: string;
  expireDate: string;
  remindDays: number;
  receiverUsers: string[];
  status: string;
  daysLeft: number;
  remark?: string;
}

export interface ContractCertificateStatusUpdate {
  status?: string;
  remark?: string;
}

export interface ContractCertificateListResponse {
  items: ContractCertificateItem[];
  total: number;
  expiringCount: number;
}

// ====== Regulation 法规动态模块 ======

export type RegulationCategory = 'geo_compliance' | 'vehicle_regulation' | 'data_security' | 'autonomous_driving' | 'other';

export interface RegulationUpdateItem {
  id: string;
  title: string;
  category: RegulationCategory;
  summary: string;
  sourceUrl: string;
  publishDate: string;
  status: string;
}

export interface RegulationUpdateListResponse {
  items: RegulationUpdateItem[];
  total: number;
}

export interface RegulationLibraryItem {
  id: string;
  title: string;
  category: RegulationCategory;
  authority: string;
  level: string;
  effectiveDate: string;
  status: string;
  sourceUrl: string;
  tags: string[];
  summary: string;
  applicableScenarios: string[];
  keyRequirements: string[];
  platformActions: string[];
}

export interface RegulationLibraryListResponse {
  items: RegulationLibraryItem[];
  total: number;
}

export interface RegulationLatestDynamic {
  id: string;
  title: string;
  category: RegulationCategory;
  publishDate: string;
  status: string;
  sourceUrl: string;
}

export interface RegulationLatestDynamicsResponse {
  items: RegulationLatestDynamic[];
  total: number;
}

// ====== 行业动态模块 ======

export type IndustryDynamicCategory = 'connected_vehicle' | 'autonomous_driving' | 'geo_info';

export type IndustryDynamicType = 'tech_innovation' | 'industry_news' | 'regulatory_update' | 'warning_case';

export interface IndustryDynamicItem {
  id: string;
  title: string;
  category: IndustryDynamicCategory;
  dynamicType: IndustryDynamicType;
  summary: string;
  sourceUrl: string;
  publishDate: string;
  status: string;
}

export interface IndustryDynamicListResponse {
  items: IndustryDynamicItem[];
  total: number;
}

// ====== Permission 权限模块 ======

export interface UserProjectPermission {
  projectId: string;
  projectName: string;
  projectCode: string;
  role: ProjectMemberRole;
}

export interface UserPermissionsResponse {
  projects: UserProjectPermission[];
  isGlobalViewer: boolean;
}

export interface ProjectMemberUpdate {
  members: ProjectMember[];
}
