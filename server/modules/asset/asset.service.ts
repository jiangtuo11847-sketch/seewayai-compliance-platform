import { Injectable, Logger, Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import { hardwareAsset, cloudAsset, costConfigRule, cloudCost, resourceAlert, complianceAlert, project } from '@server/database/schema';
import { safeStringify } from '@server/common/utils/redact';
import { mergeRedactedConfigDescription, redactConfigDescription } from '@server/common/utils/config-description';
import { filterConfigRowsByProject } from '@server/common/utils/config-project-scope';
import { eq, and, gte, lte, count, sql, desc, inArray } from 'drizzle-orm';
import type {
  AssetInsightAction,
  AssetInsightResponse,
  CostConfigRuleListResponse,
  CostConfigRule,
  CmdbConnectionConfig,
  CmdbFieldMappingItem,
  CmdbSyncConfig,
  CmdbConnectionTestResult,
  CmdbSyncResult,
  CmdbConnectionDiagnostics,
} from '@shared/api.interface';

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject() private readonly capabilityService: CapabilityService,
  ) {}

  private normalizeMonth(value?: string | Date | null) {
    if (!value) return '';
    if (value instanceof Date) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
    const match = String(value).match(/^(\d{4})-(\d{2})/);
    return match ? `${match[1]}-${match[2]}` : String(value).slice(0, 7);
  }

  private optionalDate(value: unknown) {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private optionalBoolean(value: unknown) {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === '1' || value === 1) return true;
    if (value === 'false' || value === '0' || value === 0) return false;
    return undefined;
  }

  private parseTags(value: unknown): string[] | undefined {
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value !== 'string') return undefined;
    return value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
  }

  private readMappedValue(record: Record<string, unknown>, fieldPath?: string) {
    if (!fieldPath) return undefined;
    return fieldPath.split('.').reduce<unknown>((current, key) => {
      if (!current || typeof current !== 'object') return undefined;
      return (current as Record<string, unknown>)[key];
    }, record);
  }

  private toSnakeCase(value: string) {
    return value.replace(/[A-Z]/g, (match) => `_${match.toLowerCase()}`);
  }

  private getCmdbFieldCandidates(localField: string) {
    const aliases: Record<string, string[]> = {
      resourceId: ['resource_id', 'cmdb_resource_id', 'instance_id', 'asset_id', 'ci_id', 'id'],
      resourceName: ['resource_name', 'instance_name', 'asset_name', 'ci_name', 'name', 'hostname'],
      assetCode: ['asset_code', 'asset_id', 'ci_code', 'cmdb_asset_code', 'serial_number', 'sn', 'id'],
      assetName: ['asset_name', 'ci_name', 'name', 'hostname', 'device_name'],
      type: ['type', 'resource_type', 'asset_type', 'ci_type', 'category'],
      vendor: ['vendor', 'cloud_vendor', 'provider', 'cloud_provider'],
      accountId: ['account_id', 'cloud_account_id', 'billing_account_id'],
      sourceSystem: ['source_system', 'source', 'system'],
      externalId: ['external_id', 'cmdb_id', 'ci_id', 'id'],
      lifecycleStage: ['lifecycle_stage', 'lifecycle', 'stage'],
      lastDiscoveredAt: ['last_discovered_at', 'discovered_at', 'last_scan_time'],
      lastActiveAt: ['last_active_at', 'last_seen_at', 'last_active_time'],
      region: ['region', 'cloud_region'],
      availabilityZone: ['availability_zone', 'az', 'zone'],
      vpcId: ['vpc_id', 'vpc'],
      subnetId: ['subnet_id', 'subnet'],
      privateIp: ['private_ip', 'intranet_ip', 'inner_ip', 'ip'],
      publicIp: ['public_ip', 'internet_ip', 'eip'],
      instanceSpec: ['instance_spec', 'spec', 'flavor', 'instance_type'],
      location: ['location', 'rack_location', 'idc', 'site'],
      manufacturer: ['manufacturer', 'brand', 'vendor'],
      model: ['model', 'device_model'],
      serialNumber: ['serial_number', 'sn', 'serial_no'],
      businessSystem: ['business_system', 'biz_system', 'application', 'app_name'],
      department: ['department', 'dept', 'owner_department'],
      maintainer: ['maintainer', 'owner', 'asset_owner', 'responsible_person'],
      supplierName: ['supplier_name', 'supplier', 'vendor_name'],
      supplierContact: ['supplier_contact', 'vendor_contact'],
      belongCompany: ['belong_company', 'company', 'legal_entity'],
      costCenter: ['cost_center', 'costcenter', 'cost_center_code'],
      billingAccountId: ['billing_account_id', 'account_id', 'cloud_account_id'],
      budgetCode: ['budget_code', 'budget_id'],
      contractName: ['contract_name', 'contract'],
      contractNo: ['contract_no', 'contract_number'],
      contractExpireDate: ['contract_expire_date', 'contract_end_date'],
      certificateName: ['certificate_name', 'cert_name'],
      certificateNo: ['certificate_no', 'cert_no'],
      certificateExpireDate: ['certificate_expire_date', 'cert_expire_date'],
      licenseName: ['license_name'],
      licenseNo: ['license_no'],
      licenseExpireDate: ['license_expire_date'],
      maintenanceVendor: ['maintenance_vendor', 'maintenance_supplier'],
      maintenanceLevel: ['maintenance_level', 'support_level'],
      maintenanceExpireDate: ['maintenance_expire_date', 'maintenance_end_date', 'warranty_expire_date'],
      riskLevel: ['risk_level', 'risk'],
      riskReason: ['risk_reason', 'risk_desc'],
      isSensitive: ['is_sensitive', 'sensitive'],
      dataCategory: ['data_category', 'data_type'],
      dataPurpose: ['data_purpose', 'purpose'],
      isCrossBorder: ['is_cross_border', 'cross_border'],
      isExternallyShared: ['is_externally_shared', 'external_shared'],
      complianceTags: ['compliance_tags', 'tags', 'labels'],
      purchaseDate: ['purchase_date', 'buy_date'],
      status: ['status', 'state'],
    };
    return Array.from(new Set([localField, this.toSnakeCase(localField), ...(aliases[localField] ?? [])]));
  }

  private readAutoMappedValue(record: Record<string, unknown>, localField: string, explicitField?: string) {
    const explicitValue = this.readMappedValue(record, explicitField);
    if (explicitValue !== undefined && explicitValue !== null && explicitValue !== '') return explicitValue;
    for (const field of this.getCmdbFieldCandidates(localField)) {
      const value = this.readMappedValue(record, field);
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  }

  private parseConfigTarget<T extends Record<string, unknown>>(value: string | null | undefined, fallback: T): T {
    if (!value) return fallback;
    try {
      const parsed = JSON.parse(value);
      return typeof parsed === 'object' && parsed ? { ...fallback, ...parsed } : fallback;
    } catch {
      return fallback;
    }
  }

  private getConfigProjectId(row: { targetValue?: string | null; description?: string | null }) {
    const target = this.parseConfigTarget<Record<string, unknown>>(row.targetValue, {});
    const description = this.parseConfigTarget<Record<string, unknown>>(row.description, {});
    const projectId = target.projectId ?? description.projectId;
    return typeof projectId === 'string' && projectId ? projectId : undefined;
  }

  private scopeConfigRows<T extends { targetValue?: string | null; description?: string | null }>(rows: T[], projectId?: string) {
    if (!projectId) return rows;
    return rows.filter((row) => {
      const rowProjectId = this.getConfigProjectId(row);
      return !rowProjectId || rowProjectId === projectId;
    });
  }

  private normalizeMappedValue(localField: string, value: unknown) {
    if (value === undefined || value === null) return undefined;
    if (['lastDiscoveredAt', 'lastActiveAt', 'purchaseDate', 'maintenanceExpireDate', 'contractExpireDate', 'certificateExpireDate', 'licenseExpireDate'].includes(localField)) {
      return this.optionalDate(value) ?? null;
    }
    if (['isSensitive', 'isCrossBorder', 'isExternallyShared'].includes(localField)) {
      return this.optionalBoolean(value) ?? false;
    }
    if (localField === 'complianceTags') {
      return this.parseTags(value) ?? [];
    }
    return String(value);
  }

  private daysUntil(value: unknown) {
    const date = this.optionalDate(value);
    if (!date) return null;
    return Math.ceil((date.getTime() - Date.now()) / 86400000);
  }

  private assetName(asset: { resourceName?: unknown; assetName?: unknown }) {
    return String(asset.resourceName ?? asset.assetName ?? '');
  }

  private isExpiringAsset(asset: { maintenanceExpireDate?: unknown; contractExpireDate?: unknown; certificateExpireDate?: unknown; licenseExpireDate?: unknown }) {
    return [asset.maintenanceExpireDate, asset.contractExpireDate, asset.certificateExpireDate, asset.licenseExpireDate]
      .some((value) => {
        const days = this.daysUntil(value);
        return days !== null && days >= 0 && days <= 60;
      });
  }

  private isMissingCommercialInfo(asset: { supplierName?: unknown; contractName?: unknown; certificateName?: unknown; licenseName?: unknown; maintenanceExpireDate?: unknown }) {
    return !asset.supplierName || (!asset.contractName && !asset.certificateName && !asset.licenseName && !asset.maintenanceExpireDate);
  }

  private hasOwner(asset: { owner?: unknown; maintainer?: unknown }) {
    return Boolean(asset.owner || asset.maintainer);
  }

  private isSensitiveAsset(asset: { type?: unknown; resourceName?: unknown; assetName?: unknown; isSensitive?: unknown; dataCategory?: unknown; complianceTags?: unknown }) {
    if (asset.isSensitive === true || asset.isSensitive === 'true') return true;
    const tags = Array.isArray(asset.complianceTags) ? asset.complianceTags.join(' ') : '';
    const text = `${asset.type ?? ''} ${asset.resourceName ?? ''} ${asset.assetName ?? ''} ${asset.dataCategory ?? ''} ${tags}`.toLowerCase();
    return ['rds', 'database', 'storage', 'object_storage', 'tos', 's3', 'data', '数据', '地图', '测绘', '车端', '日志', 'api', 'personal', 'privacy', 'pii', '重要数据', '个人信息'].some((keyword) => text.includes(keyword));
  }

  private addDistribution(map: Map<string, number>, key: string) {
    map.set(key || 'unknown', (map.get(key || 'unknown') ?? 0) + 1);
  }

  private buildDistribution(map: Map<string, number>, total: number, labels: Record<string, string> = {}) {
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([key, countValue]) => ({
        key,
        label: labels[key] ?? key,
        count: countValue,
        ratio: total > 0 ? (countValue / total) * 100 : 0,
      }));
  }

  private buildDemoAssetInsights(projectId?: string): AssetInsightResponse {
    if (projectId) {
      return {
        metrics: [
          { key: 'totalAssets', label: '纳管资产', value: 0, description: '当前项目暂无资产台账记录' },
          { key: 'riskAssets', label: '风险资产', value: 0, description: '暂无可计算风险' },
          { key: 'unmanagedSignals', label: '未纳管信号', value: 0, description: '暂无账单或告警反查到的未纳管资产' },
          { key: 'sensitiveAssets', label: '合规敏感资产', value: 0, description: '暂无敏感数据资产标记' },
          { key: 'expiringCommercials', label: '临期合同证照', value: 0, description: '暂无临期合同、证书、许可或维保' },
          { key: 'missingCommercials', label: '供应商合同缺失', value: 0, description: '暂无供应商或合同证照缺失资产' },
        ],
        actions: [],
        typeDistribution: [],
        vendorDistribution: [],
        projectPortraits: [],
      };
    }
    return {
      metrics: [
        { key: 'totalAssets', label: '纳管资产', value: 28, description: '硬件、云资源合计纳管资产数' },
        { key: 'riskAssets', label: '风险资产', value: 7, severity: 'high', description: '未归属、未负责人、告警或合规敏感资产' },
        { key: 'unmanagedSignals', label: '未纳管信号', value: 5, severity: 'medium', description: '账单或告警出现但资产台账未登记' },
        { key: 'sensitiveAssets', label: '合规敏感资产', value: 9, severity: 'medium', description: '对象存储、数据库、地图/车端数据链路等资产' },
        { key: 'expiringCommercials', label: '临期合同证照', value: 4, severity: 'medium', description: '合同、证书、许可或维保 60 天内到期' },
        { key: 'missingCommercials', label: '供应商合同缺失', value: 3, severity: 'medium', description: '供应商或合同、证书、许可、维保信息不完整' },
      ],
      actions: [
        { id: 'demo-unmanaged', severity: 'high', title: '账单反查发现未建档云资源', reason: '账单里有账号/产品持续产生费用，但云资产台账没有对应资源记录。', action: '先核对账单账号和产品，再在云资产清单补建资源，绑定项目、维护人、成本中心和供应商合同。', affectedCount: 3, dimension: '云账单', examples: ['valeo_aws_vv_01 / AmazonEC2', 'qcom_ad_cost / AmazonRDS'], targetAssetType: 'cloud', targetIssue: 'unmanagedSignals' },
        { id: 'asset-commercial-expiring', severity: 'medium', title: '资产合同/证书/维保临期', reason: '4 个资产的云服务合同、测绘授权、数据安全评估材料或维保即将到期。', action: '定位临期资产，补齐供应商、合同编号、证书编号和续期负责人，确认续约或替代方案。', affectedCount: 4, dimension: '合同证照', examples: ['数据出境边界防火墙', '成本分析数据库', '账单对象存储桶'], targetAssetType: 'cloud', targetIssue: 'expiringCommercials' },
        { id: 'demo-sensitive', severity: 'medium', title: '敏感数据资产治理信息不完整', reason: '对象存储和数据库资产涉及车端日志、地图数据或财务凭证。', action: '定位敏感资产，补充数据类型、处理目的、是否出境/共享、责任人和合规依据。', affectedCount: 4, dimension: '合规标签', examples: ['账单对象存储桶', '自动驾驶合规数据库服务器'], targetAssetType: 'cloud', targetIssue: 'sensitiveAssets', targetTypeFilter: 'object_storage' },
        { id: 'demo-alert', severity: 'medium', title: '告警资产需要补齐影响面画像', reason: '多个资产近期存在未恢复资源告警，需要判断告警影响的项目、业务系统、责任人和整改状态。', action: '定位告警资产，补齐业务系统和维护人，并在运维告警中完成整改闭环。', affectedCount: 2, dimension: '资源告警', examples: ['运维 API 集群', '成本分析数据库'], targetAssetType: 'cloud', targetIssue: 'alertLinkedAssets' },
      ],
      typeDistribution: [
        { key: 'ecs', label: '云服务器', count: 8, ratio: 28.6 },
        { key: 'rds', label: '云数据库', count: 5, ratio: 17.9 },
        { key: 'object_storage', label: '对象存储', count: 4, ratio: 14.3 },
        { key: 'server', label: '服务器', count: 4, ratio: 14.3 },
      ],
      vendorDistribution: [
        { key: 'AWS', label: 'AWS', count: 11, ratio: 61.1 },
        { key: 'Volcengine', label: '火山引擎', count: 5, ratio: 27.8 },
        { key: 'OnPrem', label: '本地机房', count: 2, ratio: 11.1 },
      ],
      projectPortraits: [
        { projectId: '11111111-1111-4111-8111-111111111111', projectName: '宝马自动驾驶合规平台', assetCount: 8, cloudAssetCount: 5, hardwareAssetCount: 3, alertCount: 2, monthlyCost: 12600, riskCount: 2, owners: ['local-admin'] },
        { projectId: '22222222-2222-4222-8222-222222222222', projectName: '高通自动驾驶合规云成本平台', assetCount: 6, cloudAssetCount: 4, hardwareAssetCount: 2, alertCount: 1, monthlyCost: 21800, riskCount: 3, owners: ['local-admin', 'fin-user'] },
      ],
    };
  }

  async getHardwareAssets(params: { page: number; pageSize: number; type?: string; status?: string; projectId?: string }) {
    this.logger.log(`Getting hardware assets with params: ${safeStringify(params)}`);
    const conditions = [];
    if (params.projectId) conditions.push(eq(hardwareAsset.projectId, params.projectId));
    if (params.type) conditions.push(eq(hardwareAsset.type, params.type));
    if (params.status) conditions.push(eq(hardwareAsset.status, params.status));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const statWhereClause = params.projectId ? eq(hardwareAsset.projectId, params.projectId) : undefined;

    const [items, totalResult, statResult] = await Promise.all([
      this.db.select().from(hardwareAsset).where(whereClause)
        .limit(params.pageSize).offset((params.page - 1) * params.pageSize),
      this.db.select({ count: count() }).from(hardwareAsset).where(whereClause),
      this.db.select({
        type: hardwareAsset.type,
        count: count(),
      }).from(hardwareAsset).where(statWhereClause).groupBy(hardwareAsset.type),
    ]);

    const totalCount = Number(totalResult[0]?.count ?? 0);
    if (totalCount === 0) {
      if (params.projectId) {
        return { items: [], total: 0, stat: { totalCount: 0, typeCount: {}, expiringCount: 0 } };
      }
      const demoItems = [
        { id: 'demo-hw-1', assetCode: 'HW-AD-001', assetName: '自动驾驶合规数据库服务器', type: 'server', purchaseDate: new Date('2025-03-12').toISOString(), maintenanceExpireDate: new Date(Date.now() + 35 * 86400000).toISOString(), status: 'in_use', owner: 'local-admin', projectId: params.projectId ?? '11111111-1111-4111-8111-111111111111' },
        { id: 'demo-hw-2', assetCode: 'HW-CV-002', assetName: '车联网边界防火墙', type: 'network', purchaseDate: new Date('2025-08-20').toISOString(), maintenanceExpireDate: new Date(Date.now() + 52 * 86400000).toISOString(), status: 'maintenance', owner: 'ops-maintainer', projectId: params.projectId ?? '44444444-4444-4444-8444-444444444444' },
        { id: 'demo-hw-3', assetCode: 'HW-FIN-003', assetName: '财务凭证归档存储阵列', type: 'storage', purchaseDate: new Date('2025-11-02').toISOString(), maintenanceExpireDate: new Date(Date.now() + 180 * 86400000).toISOString(), status: 'in_use', owner: 'fin-user', projectId: params.projectId ?? '55555555-5555-4555-8555-555555555555' },
      ].filter((item) => (!params.type || item.type === params.type) && (!params.status || item.status === params.status));
      const typeCount = demoItems.reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.type]: (acc[item.type] ?? 0) + 1 }), {});
      return { items: demoItems, total: demoItems.length, stat: { totalCount: demoItems.length, typeCount, expiringCount: demoItems.filter((item) => new Date(item.maintenanceExpireDate).getTime() - Date.now() <= 60 * 86400000).length } };
    }
    const typeCount: Record<string, number> = {};
    for (const row of statResult) {
      typeCount[row.type] = Number(row.count);
    }

    const now = new Date();
    const twoMonthsLater = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const expiringResult = await this.db.select({ count: count() }).from(hardwareAsset)
      .where(and(
        ...(params.projectId ? [eq(hardwareAsset.projectId, params.projectId)] : []),
        gte(hardwareAsset.maintenanceExpireDate, now),
        lte(hardwareAsset.maintenanceExpireDate, twoMonthsLater),
      ));
    const expiringCount = Number(expiringResult[0]?.count ?? 0);

    return {
      items: items.map((item: Record<string, unknown>) => ({
        ...item,
        owner: typeof item.owner === 'string' ? item.owner : '',
      })),
      total: totalCount,
      stat: { totalCount, typeCount, expiringCount },
    };
  }

  async createHardwareAsset(dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Creating hardware asset by user: ${userId}`);
    const result = await this.db.insert(hardwareAsset).values({
      assetCode: dto.assetCode as string,
      assetName: dto.assetName as string,
      type: dto.type as string,
      sourceSystem: dto.sourceSystem as string | undefined,
      externalId: dto.externalId as string | undefined,
      lifecycleStage: dto.lifecycleStage as string | undefined,
      lastDiscoveredAt: this.optionalDate(dto.lastDiscoveredAt),
      lastActiveAt: this.optionalDate(dto.lastActiveAt),
      location: dto.location as string | undefined,
      manufacturer: dto.manufacturer as string | undefined,
      model: dto.model as string | undefined,
      serialNumber: dto.serialNumber as string | undefined,
      businessSystem: dto.businessSystem as string | undefined,
      department: dto.department as string | undefined,
      maintainer: dto.maintainer as string | undefined,
      supplierName: dto.supplierName as string | undefined,
      supplierContact: dto.supplierContact as string | undefined,
      contractName: dto.contractName as string | undefined,
      contractNo: dto.contractNo as string | undefined,
      contractExpireDate: this.optionalDate(dto.contractExpireDate),
      certificateName: dto.certificateName as string | undefined,
      certificateNo: dto.certificateNo as string | undefined,
      certificateExpireDate: this.optionalDate(dto.certificateExpireDate),
      licenseName: dto.licenseName as string | undefined,
      licenseNo: dto.licenseNo as string | undefined,
      licenseExpireDate: this.optionalDate(dto.licenseExpireDate),
      maintenanceVendor: dto.maintenanceVendor as string | undefined,
      maintenanceLevel: dto.maintenanceLevel as string | undefined,
      riskLevel: dto.riskLevel as string | undefined,
      riskReason: dto.riskReason as string | undefined,
      isSensitive: this.optionalBoolean(dto.isSensitive) ?? false,
      dataCategory: dto.dataCategory as string | undefined,
      complianceTags: this.parseTags(dto.complianceTags) ?? [],
      purchaseDate: this.optionalDate(dto.purchaseDate),
      maintenanceExpireDate: this.optionalDate(dto.maintenanceExpireDate),
      status: (dto.status as string) || 'in_use',
      owner: userId,
      projectId: dto.projectId ? dto.projectId as string : undefined,
    }).returning();
    return { id: result[0]?.id };
  }

  async getCloudAssets(params: { page: number; pageSize: number; type?: string; vendor?: string; status?: string; projectId?: string }) {
    this.logger.log(`Getting cloud assets with params: ${safeStringify(params)}`);
    const conditions = [];
    if (params.projectId) conditions.push(eq(cloudAsset.projectId, params.projectId));
    if (params.type) conditions.push(eq(cloudAsset.type, params.type));
    if (params.vendor) conditions.push(eq(cloudAsset.vendor, params.vendor));
    if (params.status) conditions.push(eq(cloudAsset.status, params.status));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const statWhereClause = params.projectId ? eq(cloudAsset.projectId, params.projectId) : undefined;

    const [items, totalResult, typeStatResult, vendorStatResult] = await Promise.all([
      this.db.select().from(cloudAsset).where(whereClause)
        .limit(params.pageSize).offset((params.page - 1) * params.pageSize),
      this.db.select({ count: count() }).from(cloudAsset).where(whereClause),
      this.db.select({
        type: cloudAsset.type,
        count: count(),
      }).from(cloudAsset).where(statWhereClause).groupBy(cloudAsset.type),
      this.db.select({
        vendor: cloudAsset.vendor,
        count: count(),
      }).from(cloudAsset).where(statWhereClause).groupBy(cloudAsset.vendor),
    ]);

    const totalCount = Number(totalResult[0]?.count ?? 0);
    if (totalCount === 0) {
      if (params.projectId) {
        return { items: [], total: 0, stat: { totalCount: 0, typeCount: {}, vendorCount: {} } };
      }
      const demoItems = [
        { id: 'demo-ca-1', resourceId: 'i-ad-demo-001', resourceName: '自动驾驶 API 集群', type: 'ecs', vendor: 'AWS', accountId: '10001', belongCompany: '四维图新', costCenter: 'OPS', owner: 'local-admin', status: 'running', projectId: params.projectId ?? '11111111-1111-4111-8111-111111111111' },
        { id: 'demo-ca-2', resourceId: 'rds-cost-demo-002', resourceName: '成本分析数据库', type: 'rds', vendor: 'AWS', accountId: '10002', belongCompany: '四维图新', costCenter: 'FIN', owner: 'fin-user', status: 'running', projectId: params.projectId ?? '22222222-2222-4222-8222-222222222222' },
        { id: 'demo-ca-3', resourceId: 'tos-bill-demo-003', resourceName: '账单对象存储桶', type: 'object_storage', vendor: 'Volcengine', accountId: '20002', belongCompany: '四维图新', costCenter: 'FIN', owner: 'fin-user', status: 'running', projectId: params.projectId ?? '55555555-5555-4555-8555-555555555555' },
        { id: 'demo-ca-4', resourceId: 'eks-cmdb-demo-004', resourceName: 'CMDB 同步任务集群', type: 'kubernetes', vendor: 'AWS', accountId: '10003', belongCompany: '四维图新', costCenter: 'ASSET', owner: 'asset-owner', status: 'running', projectId: params.projectId ?? '33333333-3333-4333-8333-333333333333' },
      ].filter((item) => (!params.type || item.type === params.type) && (!params.vendor || item.vendor === params.vendor) && (!params.status || item.status === params.status));
      const typeCount = demoItems.reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.type]: (acc[item.type] ?? 0) + 1 }), {});
      const vendorCount = demoItems.reduce<Record<string, number>>((acc, item) => ({ ...acc, [item.vendor]: (acc[item.vendor] ?? 0) + 1 }), {});
      return { items: demoItems, total: demoItems.length, stat: { totalCount: demoItems.length, typeCount, vendorCount } };
    }
    const typeCount: Record<string, number> = {};
    for (const row of typeStatResult) {
      typeCount[row.type] = Number(row.count);
    }
    const vendorCount: Record<string, number> = {};
    for (const row of vendorStatResult) {
      vendorCount[row.vendor] = Number(row.count);
    }

    return {
      items: items.map((item: Record<string, unknown>) => ({
        ...item,
        owner: typeof item.owner === 'string' ? item.owner : '',
      })),
      total: totalCount,
      stat: { totalCount, typeCount, vendorCount },
    };
  }

  async createCloudAsset(dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Creating cloud asset by user: ${userId}`);
    const result = await this.db.insert(cloudAsset).values({
      resourceId: dto.resourceId as string,
      resourceName: dto.resourceName as string,
      type: dto.type as string,
      vendor: dto.vendor as string,
      accountId: dto.accountId as string,
      sourceSystem: dto.sourceSystem as string | undefined,
      externalId: dto.externalId as string | undefined,
      lifecycleStage: dto.lifecycleStage as string | undefined,
      lastDiscoveredAt: this.optionalDate(dto.lastDiscoveredAt),
      lastActiveAt: this.optionalDate(dto.lastActiveAt),
      region: dto.region as string | undefined,
      availabilityZone: dto.availabilityZone as string | undefined,
      vpcId: dto.vpcId as string | undefined,
      subnetId: dto.subnetId as string | undefined,
      privateIp: dto.privateIp as string | undefined,
      publicIp: dto.publicIp as string | undefined,
      instanceSpec: dto.instanceSpec as string | undefined,
      businessSystem: dto.businessSystem as string | undefined,
      department: dto.department as string | undefined,
      maintainer: dto.maintainer as string | undefined,
      supplierName: dto.supplierName as string | undefined,
      supplierContact: dto.supplierContact as string | undefined,
      belongCompany: dto.belongCompany as string,
      costCenter: dto.costCenter as string,
      billingAccountId: dto.billingAccountId as string | undefined,
      budgetCode: dto.budgetCode as string | undefined,
      contractName: dto.contractName as string | undefined,
      contractNo: dto.contractNo as string | undefined,
      contractExpireDate: this.optionalDate(dto.contractExpireDate),
      certificateName: dto.certificateName as string | undefined,
      certificateNo: dto.certificateNo as string | undefined,
      certificateExpireDate: this.optionalDate(dto.certificateExpireDate),
      licenseName: dto.licenseName as string | undefined,
      licenseNo: dto.licenseNo as string | undefined,
      licenseExpireDate: this.optionalDate(dto.licenseExpireDate),
      maintenanceVendor: dto.maintenanceVendor as string | undefined,
      maintenanceLevel: dto.maintenanceLevel as string | undefined,
      maintenanceExpireDate: this.optionalDate(dto.maintenanceExpireDate),
      riskLevel: dto.riskLevel as string | undefined,
      riskReason: dto.riskReason as string | undefined,
      isSensitive: this.optionalBoolean(dto.isSensitive) ?? false,
      dataCategory: dto.dataCategory as string | undefined,
      dataPurpose: dto.dataPurpose as string | undefined,
      isCrossBorder: this.optionalBoolean(dto.isCrossBorder) ?? false,
      isExternallyShared: this.optionalBoolean(dto.isExternallyShared) ?? false,
      complianceTags: this.parseTags(dto.complianceTags) ?? [],
      status: (dto.status as string) || 'running',
      owner: userId,
      projectId: dto.projectId ? dto.projectId as string : undefined,
    }).returning();
    return { id: result[0]?.id };
  }

  async updateHardwareAsset(id: string, dto: Record<string, unknown>) {
    this.logger.log(`Updating hardware asset: ${id}`);
    const updateData: Record<string, unknown> = {};
    if (dto.assetCode !== undefined) updateData.assetCode = dto.assetCode as string;
    if (dto.assetName !== undefined) updateData.assetName = dto.assetName as string;
    if (dto.type !== undefined) updateData.type = dto.type as string;
    if (dto.sourceSystem !== undefined) updateData.sourceSystem = dto.sourceSystem as string;
    if (dto.externalId !== undefined) updateData.externalId = dto.externalId as string;
    if (dto.lifecycleStage !== undefined) updateData.lifecycleStage = dto.lifecycleStage as string;
    if (dto.lastDiscoveredAt !== undefined) updateData.lastDiscoveredAt = this.optionalDate(dto.lastDiscoveredAt) ?? null;
    if (dto.lastActiveAt !== undefined) updateData.lastActiveAt = this.optionalDate(dto.lastActiveAt) ?? null;
    if (dto.location !== undefined) updateData.location = dto.location as string;
    if (dto.manufacturer !== undefined) updateData.manufacturer = dto.manufacturer as string;
    if (dto.model !== undefined) updateData.model = dto.model as string;
    if (dto.serialNumber !== undefined) updateData.serialNumber = dto.serialNumber as string;
    if (dto.businessSystem !== undefined) updateData.businessSystem = dto.businessSystem as string;
    if (dto.department !== undefined) updateData.department = dto.department as string;
    if (dto.maintainer !== undefined) updateData.maintainer = dto.maintainer as string;
    if (dto.supplierName !== undefined) updateData.supplierName = dto.supplierName as string;
    if (dto.supplierContact !== undefined) updateData.supplierContact = dto.supplierContact as string;
    if (dto.contractName !== undefined) updateData.contractName = dto.contractName as string;
    if (dto.contractNo !== undefined) updateData.contractNo = dto.contractNo as string;
    if (dto.contractExpireDate !== undefined) updateData.contractExpireDate = this.optionalDate(dto.contractExpireDate) ?? null;
    if (dto.certificateName !== undefined) updateData.certificateName = dto.certificateName as string;
    if (dto.certificateNo !== undefined) updateData.certificateNo = dto.certificateNo as string;
    if (dto.certificateExpireDate !== undefined) updateData.certificateExpireDate = this.optionalDate(dto.certificateExpireDate) ?? null;
    if (dto.licenseName !== undefined) updateData.licenseName = dto.licenseName as string;
    if (dto.licenseNo !== undefined) updateData.licenseNo = dto.licenseNo as string;
    if (dto.licenseExpireDate !== undefined) updateData.licenseExpireDate = this.optionalDate(dto.licenseExpireDate) ?? null;
    if (dto.maintenanceVendor !== undefined) updateData.maintenanceVendor = dto.maintenanceVendor as string;
    if (dto.maintenanceLevel !== undefined) updateData.maintenanceLevel = dto.maintenanceLevel as string;
    if (dto.riskLevel !== undefined) updateData.riskLevel = dto.riskLevel as string;
    if (dto.riskReason !== undefined) updateData.riskReason = dto.riskReason as string;
    if (dto.isSensitive !== undefined) updateData.isSensitive = this.optionalBoolean(dto.isSensitive) ?? false;
    if (dto.dataCategory !== undefined) updateData.dataCategory = dto.dataCategory as string;
    if (dto.complianceTags !== undefined) updateData.complianceTags = this.parseTags(dto.complianceTags) ?? [];
    if (dto.status !== undefined) updateData.status = dto.status as string;
    if (dto.purchaseDate !== undefined) updateData.purchaseDate = this.optionalDate(dto.purchaseDate) ?? null;
    if (dto.maintenanceExpireDate !== undefined) updateData.maintenanceExpireDate = this.optionalDate(dto.maintenanceExpireDate) ?? null;
    if (dto.projectId !== undefined) updateData.projectId = dto.projectId as string;
    const result = await this.db.update(hardwareAsset)
      .set(updateData as any)
      .where(eq(hardwareAsset.id, id))
      .returning();
    return result[0] ?? null;
  }

  async updateCloudAsset(id: string, dto: Record<string, unknown>) {
    this.logger.log(`Updating cloud asset: ${id}`);
    const updateData: Record<string, unknown> = {};
    if (dto.resourceId !== undefined) updateData.resourceId = dto.resourceId as string;
    if (dto.resourceName !== undefined) updateData.resourceName = dto.resourceName as string;
    if (dto.type !== undefined) updateData.type = dto.type as string;
    if (dto.vendor !== undefined) updateData.vendor = dto.vendor as string;
    if (dto.accountId !== undefined) updateData.accountId = dto.accountId as string;
    if (dto.sourceSystem !== undefined) updateData.sourceSystem = dto.sourceSystem as string;
    if (dto.externalId !== undefined) updateData.externalId = dto.externalId as string;
    if (dto.lifecycleStage !== undefined) updateData.lifecycleStage = dto.lifecycleStage as string;
    if (dto.lastDiscoveredAt !== undefined) updateData.lastDiscoveredAt = this.optionalDate(dto.lastDiscoveredAt) ?? null;
    if (dto.lastActiveAt !== undefined) updateData.lastActiveAt = this.optionalDate(dto.lastActiveAt) ?? null;
    if (dto.region !== undefined) updateData.region = dto.region as string;
    if (dto.availabilityZone !== undefined) updateData.availabilityZone = dto.availabilityZone as string;
    if (dto.vpcId !== undefined) updateData.vpcId = dto.vpcId as string;
    if (dto.subnetId !== undefined) updateData.subnetId = dto.subnetId as string;
    if (dto.privateIp !== undefined) updateData.privateIp = dto.privateIp as string;
    if (dto.publicIp !== undefined) updateData.publicIp = dto.publicIp as string;
    if (dto.instanceSpec !== undefined) updateData.instanceSpec = dto.instanceSpec as string;
    if (dto.businessSystem !== undefined) updateData.businessSystem = dto.businessSystem as string;
    if (dto.department !== undefined) updateData.department = dto.department as string;
    if (dto.maintainer !== undefined) updateData.maintainer = dto.maintainer as string;
    if (dto.supplierName !== undefined) updateData.supplierName = dto.supplierName as string;
    if (dto.supplierContact !== undefined) updateData.supplierContact = dto.supplierContact as string;
    if (dto.belongCompany !== undefined) updateData.belongCompany = dto.belongCompany as string;
    if (dto.costCenter !== undefined) updateData.costCenter = dto.costCenter as string;
    if (dto.billingAccountId !== undefined) updateData.billingAccountId = dto.billingAccountId as string;
    if (dto.budgetCode !== undefined) updateData.budgetCode = dto.budgetCode as string;
    if (dto.contractName !== undefined) updateData.contractName = dto.contractName as string;
    if (dto.contractNo !== undefined) updateData.contractNo = dto.contractNo as string;
    if (dto.contractExpireDate !== undefined) updateData.contractExpireDate = this.optionalDate(dto.contractExpireDate) ?? null;
    if (dto.certificateName !== undefined) updateData.certificateName = dto.certificateName as string;
    if (dto.certificateNo !== undefined) updateData.certificateNo = dto.certificateNo as string;
    if (dto.certificateExpireDate !== undefined) updateData.certificateExpireDate = this.optionalDate(dto.certificateExpireDate) ?? null;
    if (dto.licenseName !== undefined) updateData.licenseName = dto.licenseName as string;
    if (dto.licenseNo !== undefined) updateData.licenseNo = dto.licenseNo as string;
    if (dto.licenseExpireDate !== undefined) updateData.licenseExpireDate = this.optionalDate(dto.licenseExpireDate) ?? null;
    if (dto.maintenanceVendor !== undefined) updateData.maintenanceVendor = dto.maintenanceVendor as string;
    if (dto.maintenanceLevel !== undefined) updateData.maintenanceLevel = dto.maintenanceLevel as string;
    if (dto.maintenanceExpireDate !== undefined) updateData.maintenanceExpireDate = this.optionalDate(dto.maintenanceExpireDate) ?? null;
    if (dto.riskLevel !== undefined) updateData.riskLevel = dto.riskLevel as string;
    if (dto.riskReason !== undefined) updateData.riskReason = dto.riskReason as string;
    if (dto.isSensitive !== undefined) updateData.isSensitive = this.optionalBoolean(dto.isSensitive) ?? false;
    if (dto.dataCategory !== undefined) updateData.dataCategory = dto.dataCategory as string;
    if (dto.dataPurpose !== undefined) updateData.dataPurpose = dto.dataPurpose as string;
    if (dto.isCrossBorder !== undefined) updateData.isCrossBorder = this.optionalBoolean(dto.isCrossBorder) ?? false;
    if (dto.isExternallyShared !== undefined) updateData.isExternallyShared = this.optionalBoolean(dto.isExternallyShared) ?? false;
    if (dto.complianceTags !== undefined) updateData.complianceTags = this.parseTags(dto.complianceTags) ?? [];
    if (dto.status !== undefined) updateData.status = dto.status as string;
    if (dto.projectId !== undefined) updateData.projectId = dto.projectId as string;
    const result = await this.db.update(cloudAsset)
      .set(updateData as any)
      .where(eq(cloudAsset.id, id))
      .returning();
    return result[0] ?? null;
  }

  async getAssetInsights(projectId?: string): Promise<AssetInsightResponse> {
    this.logger.log(`Getting asset insights, projectId: ${projectId ?? 'all'}`);
    const projectCondition = projectId ? eq(project.id, projectId) : undefined;
    const cloudCondition = projectId ? eq(cloudAsset.projectId, projectId) : undefined;
    const hardwareCondition = projectId ? eq(hardwareAsset.projectId, projectId) : undefined;
    const costCondition = projectId ? eq(cloudCost.projectId, projectId) : undefined;
    const resourceAlertCondition = projectId ? eq(resourceAlert.projectId, projectId) : undefined;
    const complianceAlertCondition = projectId ? eq(complianceAlert.projectId, projectId) : undefined;

    const [cloudRows, hardwareRows, costRows, resourceAlertRows, complianceAlertRows, projectRows] = await Promise.all([
      this.db.select().from(cloudAsset).where(cloudCondition),
      this.db.select().from(hardwareAsset).where(hardwareCondition),
      this.db.select().from(cloudCost).where(costCondition),
      this.db.select().from(resourceAlert).where(resourceAlertCondition),
      this.db.select().from(complianceAlert).where(complianceAlertCondition),
      this.db.select().from(project).where(projectCondition),
    ]);

    const totalAssets = cloudRows.length + hardwareRows.length;
    if (totalAssets === 0 && costRows.length === 0 && resourceAlertRows.length === 0 && complianceAlertRows.length === 0) {
      return this.buildDemoAssetInsights(projectId);
    }

    const projectNameMap = new Map<string, string>();
    for (const row of projectRows) projectNameMap.set(String(row.id), row.projectName ?? String(row.id));

    const cloudKeys = new Set<string>();
    const cloudAccountTypeKeys = new Set<string>();
    for (const row of cloudRows) {
      cloudKeys.add(String(row.resourceId || '').toLowerCase());
      cloudKeys.add(String(row.resourceName || '').toLowerCase());
      cloudAccountTypeKeys.add(`${row.accountId || ''}::${row.type || ''}`.toLowerCase());
    }

    const typeMap = new Map<string, number>();
    const vendorMap = new Map<string, number>();
    let missingOwner = 0;
    let missingProject = 0;
    let missingCostCenter = 0;
    let idleCount = 0;
    let sensitiveCount = 0;
    let sensitiveWithoutOwner = 0;
    let expiringDocCount = 0;
    let missingCommercialCount = 0;

    for (const row of cloudRows) {
      this.addDistribution(typeMap, String(row.type ?? 'unknown'));
      this.addDistribution(vendorMap, String(row.vendor ?? 'unknown'));
      if (!this.hasOwner(row)) missingOwner++;
      if (!row.projectId) missingProject++;
      if (!row.costCenter) missingCostCenter++;
      if (['idle', 'stopped', 'terminated'].includes(String(row.status ?? '').toLowerCase())) idleCount++;
      if (this.isExpiringAsset(row)) expiringDocCount++;
      if (this.isMissingCommercialInfo(row)) missingCommercialCount++;
      if (this.isSensitiveAsset(row)) {
        sensitiveCount++;
        if (!this.hasOwner(row)) sensitiveWithoutOwner++;
      }
    }
    for (const row of hardwareRows) {
      this.addDistribution(typeMap, String(row.type ?? 'unknown'));
      this.addDistribution(vendorMap, 'OnPrem');
      if (!this.hasOwner(row)) missingOwner++;
      if (!row.projectId) missingProject++;
      if (['idle', 'disposed', 'retired'].includes(String(row.status ?? '').toLowerCase())) idleCount++;
      if (this.isExpiringAsset(row)) expiringDocCount++;
      if (this.isMissingCommercialInfo(row)) missingCommercialCount++;
      if (this.isSensitiveAsset(row)) {
        sensitiveCount++;
        if (!this.hasOwner(row)) sensitiveWithoutOwner++;
      }
    }

    const latestCostMonth = costRows
      .map((row) => this.normalizeMonth(row.costDate))
      .filter(Boolean)
      .sort()
      .at(-1);
    let monthlyCost = 0;
    const unmanagedSignals = new Map<string, { amount: number; label: string }>();
    for (const row of costRows) {
      const month = this.normalizeMonth(row.costDate);
      const amount = Number(row.totalCost ?? row.amount ?? 0);
      if (latestCostMonth && month === latestCostMonth) monthlyCost += amount;
      const accountTypeKey = `${row.linkedAccountId || row.accountId || ''}::${row.resourceType || row.productCode || ''}`.toLowerCase();
      const accountProductKey = `${row.linkedAccountId || row.accountId || ''}::${row.productCode || row.resourceType || ''}`.toLowerCase();
      const matched = cloudAccountTypeKeys.has(accountTypeKey)
        || cloudAccountTypeKeys.has(accountProductKey)
        || cloudKeys.has(String(row.itemDescription || '').toLowerCase());
      if (!matched) {
        const key = `${row.linkedAccountId || row.accountId || 'unknown'} / ${row.productCode || row.resourceType || 'unknown'}`;
        const existing = unmanagedSignals.get(key) ?? { amount: 0, label: key };
        existing.amount += amount;
        unmanagedSignals.set(key, existing);
      }
    }

    const firingAlertRows = resourceAlertRows.filter((row) => String(row.status ?? '') !== 'resolved');
    const alertAssetNames = new Set(firingAlertRows.map((row) => String(row.resourceName ?? '').toLowerCase()));
    const alertedAssets = [...cloudRows, ...hardwareRows].filter((row) => {
      const name = String('resourceName' in row ? row.resourceName : row.assetName).toLowerCase();
      return alertAssetNames.has(name);
    });
    const complianceOpenCount = complianceAlertRows.filter((row) => String(row.status ?? '') !== 'processed').length;
    const riskAssets = new Set<string>();
    const cloudRiskAssets = new Set<string>();
    const hardwareRiskAssets = new Set<string>();
    for (const row of [...cloudRows, ...hardwareRows]) {
      const id = String(row.id);
      if (!this.hasOwner(row) || !row.projectId || this.isSensitiveAsset(row)) {
        riskAssets.add(id);
        if ('resourceName' in row) cloudRiskAssets.add(id);
        else hardwareRiskAssets.add(id);
      }
    }
    for (const row of alertedAssets) {
      const id = String(row.id);
      riskAssets.add(id);
      if ('resourceName' in row) cloudRiskAssets.add(id);
      else hardwareRiskAssets.add(id);
    }
    const pickTargetAssetType = (cloudCount: number, hardwareCount: number): 'cloud' | 'hardware' => (
      cloudCount >= hardwareCount ? 'cloud' : 'hardware'
    );
    const issueCounts = {
      riskAssets: {
        cloud: cloudRiskAssets.size,
        hardware: hardwareRiskAssets.size,
      },
      sensitiveAssets: {
        cloud: cloudRows.filter((row) => this.isSensitiveAsset(row)).length,
        hardware: hardwareRows.filter((row) => this.isSensitiveAsset(row)).length,
      },
      orphanAssets: {
        cloud: cloudRows.filter((row) => !this.hasOwner(row) || !row.projectId).length,
        hardware: hardwareRows.filter((row) => !this.hasOwner(row) || !row.projectId).length,
      },
      idleAssets: {
        cloud: cloudRows.filter((row) => ['idle', 'stopped', 'terminated'].includes(String(row.status ?? '').toLowerCase())).length,
        hardware: hardwareRows.filter((row) => ['idle', 'disposed', 'retired'].includes(String(row.status ?? '').toLowerCase())).length,
      },
      expiringCommercials: {
        cloud: cloudRows.filter((row) => this.isExpiringAsset(row)).length,
        hardware: hardwareRows.filter((row) => this.isExpiringAsset(row)).length,
      },
      missingCommercials: {
        cloud: cloudRows.filter((row) => this.isMissingCommercialInfo(row)).length,
        hardware: hardwareRows.filter((row) => this.isMissingCommercialInfo(row)).length,
      },
      alertLinkedAssets: {
        cloud: alertedAssets.filter((row) => 'resourceName' in row).length,
        hardware: alertedAssets.filter((row) => !('resourceName' in row)).length,
      },
    };

    const actions: AssetInsightAction[] = [];
    const unmanagedItems = Array.from(unmanagedSignals.values()).sort((a, b) => b.amount - a.amount);
    if (unmanagedItems.length > 0) {
      actions.push({
        id: 'unmanaged-cloud-cost',
        severity: 'high',
        title: '云账单反查发现未纳管资产',
        reason: `最新账单中有 ${unmanagedItems.length} 个账号/产品组合没有匹配到云资产台账。`,
        action: '从账单补建云资产，绑定项目、负责人、成本中心，并确认是否仍在使用。',
        affectedCount: unmanagedItems.length,
        dimension: '云账单',
        examples: unmanagedItems.slice(0, 3).map((item) => item.label),
        targetAssetType: 'cloud',
        targetIssue: 'unmanagedSignals',
      });
    }
    if (missingOwner > 0 || missingProject > 0) {
      actions.push({
        id: 'orphan-assets',
        severity: missingOwner + missingProject > 5 ? 'high' : 'medium',
        title: '孤儿资产需要补齐责任链',
        reason: `${missingOwner} 个资产缺少负责人，${missingProject} 个资产缺少项目归属。`,
        action: '按账号、资源名称和成本中心反查归属，补齐项目、负责人和维护角色。',
        affectedCount: missingOwner + missingProject,
        dimension: '责任归属',
        examples: [...cloudRows.filter((row) => !this.hasOwner(row) || !row.projectId).slice(0, 2).map((row) => row.resourceName), ...hardwareRows.filter((row) => !this.hasOwner(row) || !row.projectId).slice(0, 1).map((row) => row.assetName)].filter(Boolean),
        targetAssetType: pickTargetAssetType(issueCounts.orphanAssets.cloud, issueCounts.orphanAssets.hardware),
        targetIssue: 'orphanAssets',
      });
    }
    if (sensitiveCount > 0) {
      actions.push({
        id: 'sensitive-assets',
        severity: sensitiveWithoutOwner > 0 || complianceOpenCount > 0 ? 'high' : 'medium',
        title: '合规敏感资产需要数据治理标签',
        reason: `识别到 ${sensitiveCount} 个数据库、对象存储、日志、地图或车端数据相关资产。`,
        action: '补充数据类型、处理目的、是否出境/共享、责任人和合规依据，关联法规库与告警闭环。',
        affectedCount: sensitiveCount,
        dimension: '合规敏感',
        examples: [...cloudRows, ...hardwareRows].filter((row) => this.isSensitiveAsset(row)).slice(0, 3).map((row) => String('resourceName' in row ? row.resourceName : row.assetName)),
        targetAssetType: pickTargetAssetType(issueCounts.sensitiveAssets.cloud, issueCounts.sensitiveAssets.hardware),
        targetIssue: 'sensitiveAssets',
      });
    }
    if (idleCount > 0) {
      actions.push({
        id: 'idle-assets',
        severity: 'medium',
        title: '闲置/停用资产可进入回收评估',
        reason: `资产台账中有 ${idleCount} 个资产处于 idle、stopped、terminated、retired 或 disposed 状态。`,
        action: '对闲置资产进行成本、告警、依赖关系复核，确认可释放或转入低成本状态。',
        affectedCount: idleCount,
        dimension: '生命周期',
        examples: [...cloudRows, ...hardwareRows].filter((row) => ['idle', 'stopped', 'terminated', 'retired', 'disposed'].includes(String(row.status ?? '').toLowerCase())).slice(0, 3).map((row) => String('resourceName' in row ? row.resourceName : row.assetName)),
        targetAssetType: pickTargetAssetType(issueCounts.idleAssets.cloud, issueCounts.idleAssets.hardware),
        targetIssue: 'idleAssets',
      });
    }
    if (expiringDocCount > 0) {
      const expiringAssets = [...cloudRows, ...hardwareRows].filter((row) => this.isExpiringAsset(row));
      actions.push({
        id: 'asset-commercial-expiring',
        severity: expiringDocCount > 3 ? 'high' : 'medium',
        title: '资产合同/证书/维保临期',
        reason: `未来 60 天内有 ${expiringDocCount} 个资产存在合同、证书、许可或维保到期。`,
        action: '在资产台账中确认供应商、合同编号、证书编号和续期负责人，完成续约或替代方案确认。',
        affectedCount: expiringDocCount,
        dimension: '合同证照',
        examples: expiringAssets.slice(0, 3).map((row) => this.assetName(row)).filter(Boolean),
        targetAssetType: pickTargetAssetType(issueCounts.expiringCommercials.cloud, issueCounts.expiringCommercials.hardware),
        targetIssue: 'expiringCommercials',
      });
    }
    if (missingCommercialCount > 0) {
      const missingAssets = [...cloudRows, ...hardwareRows].filter((row) => this.isMissingCommercialInfo(row));
      actions.push({
        id: 'asset-commercial-missing',
        severity: missingCommercialCount > 5 ? 'high' : 'medium',
        title: '资产供应商和合同证照信息不完整',
        reason: `${missingCommercialCount} 个资产缺少供应商，或没有维护合同、证书、许可、维保任一有效凭据。`,
        action: '补齐供应商、合同/证书/许可名称编号和到期日，后续到期提醒统一从资产台账触发。',
        affectedCount: missingCommercialCount,
        dimension: '供应商合同',
        examples: missingAssets.slice(0, 3).map((row) => this.assetName(row)).filter(Boolean),
        targetAssetType: pickTargetAssetType(issueCounts.missingCommercials.cloud, issueCounts.missingCommercials.hardware),
        targetIssue: 'missingCommercials',
      });
    }
    if (firingAlertRows.length > 0) {
      actions.push({
        id: 'alert-linked-assets',
        severity: firingAlertRows.some((row) => row.alertLevel === 'critical') ? 'high' : 'medium',
        title: '告警资产需要补齐影响面画像',
        reason: `当前有 ${firingAlertRows.length} 条未恢复资源告警，需要判断影响的项目、业务系统、责任人和整改状态。`,
        action: '定位告警资产，补齐业务系统和维护人，并在运维告警中完成整改闭环。',
        affectedCount: firingAlertRows.length,
        dimension: '运维告警',
        examples: firingAlertRows.slice(0, 3).map((row) => row.resourceName),
        targetAssetType: pickTargetAssetType(issueCounts.alertLinkedAssets.cloud, issueCounts.alertLinkedAssets.hardware),
        targetIssue: 'alertLinkedAssets',
      });
    }

    const projectMap = new Map<string, {
      projectName: string;
      assetCount: number;
      cloudAssetCount: number;
      hardwareAssetCount: number;
      alertCount: number;
      monthlyCost: number;
      riskCount: number;
      owners: Set<string>;
    }>();
    const ensureProject = (id?: string | null) => {
      const projectKey = id || 'unassigned';
      const existing = projectMap.get(projectKey) ?? {
        projectName: projectNameMap.get(projectKey) ?? (projectKey === 'unassigned' ? '未归属项目' : projectKey),
        assetCount: 0,
        cloudAssetCount: 0,
        hardwareAssetCount: 0,
        alertCount: 0,
        monthlyCost: 0,
        riskCount: 0,
        owners: new Set<string>(),
      };
      projectMap.set(projectKey, existing);
      return existing;
    };
    for (const row of cloudRows) {
      const entry = ensureProject(row.projectId);
      entry.assetCount++;
      entry.cloudAssetCount++;
      if (row.maintainer || row.owner) entry.owners.add(row.maintainer || row.owner);
      if (!this.hasOwner(row) || this.isSensitiveAsset(row) || !row.projectId) entry.riskCount++;
    }
    for (const row of hardwareRows) {
      const entry = ensureProject(row.projectId);
      entry.assetCount++;
      entry.hardwareAssetCount++;
      if (row.maintainer || row.owner) entry.owners.add(row.maintainer || row.owner);
      if (!this.hasOwner(row) || this.isSensitiveAsset(row) || !row.projectId) entry.riskCount++;
    }
    for (const row of firingAlertRows) ensureProject(row.projectId).alertCount++;
    for (const row of costRows) {
      if (latestCostMonth && this.normalizeMonth(row.costDate) === latestCostMonth) {
        ensureProject(row.projectId).monthlyCost += Number(row.totalCost ?? row.amount ?? 0);
      }
    }

    return {
      metrics: [
        { key: 'totalAssets', label: '纳管资产', value: totalAssets, description: '硬件资产和云资源资产合计' },
        { key: 'riskAssets', label: '风险资产', value: riskAssets.size, severity: riskAssets.size > 0 ? 'high' : 'low', description: '资产台账内未归属、未负责人、敏感或告警相关资产', targetIssue: 'riskAssets', targetAssetType: pickTargetAssetType(issueCounts.riskAssets.cloud, issueCounts.riskAssets.hardware) },
        { key: 'unmanagedSignals', label: '未纳管信号', value: unmanagedItems.length, severity: unmanagedItems.length > 0 ? 'medium' : 'low', description: '账单中出现但资产台账没有匹配的账号/产品组合' },
        { key: 'sensitiveAssets', label: '合规敏感资产', value: sensitiveCount, severity: sensitiveCount > 0 ? 'medium' : 'low', description: '数据库、对象存储、地图、车端日志、API 等资产', targetIssue: 'sensitiveAssets', targetAssetType: pickTargetAssetType(issueCounts.sensitiveAssets.cloud, issueCounts.sensitiveAssets.hardware) },
        { key: 'expiringCommercials', label: '临期合同证照', value: expiringDocCount, severity: expiringDocCount > 0 ? 'medium' : 'low', description: '未来 60 天内合同、证书、许可或维保临期资产', targetIssue: 'expiringCommercials', targetAssetType: pickTargetAssetType(issueCounts.expiringCommercials.cloud, issueCounts.expiringCommercials.hardware) },
        { key: 'missingCommercials', label: '供应商合同缺失', value: missingCommercialCount, severity: missingCommercialCount > 0 ? 'medium' : 'low', description: '缺少供应商或合同、证书、许可、维保信息的资产', targetIssue: 'missingCommercials', targetAssetType: pickTargetAssetType(issueCounts.missingCommercials.cloud, issueCounts.missingCommercials.hardware) },
      ],
      actions: actions.sort((a, b) => {
        const weight = { high: 3, medium: 2, low: 1 };
        return weight[b.severity] - weight[a.severity] || b.affectedCount - a.affectedCount;
      }).slice(0, 5),
      typeDistribution: this.buildDistribution(typeMap, totalAssets),
      vendorDistribution: this.buildDistribution(vendorMap, totalAssets),
      projectPortraits: Array.from(projectMap.entries())
        .map(([id, item]) => ({
          projectId: id,
          projectName: item.projectName,
          assetCount: item.assetCount,
          cloudAssetCount: item.cloudAssetCount,
          hardwareAssetCount: item.hardwareAssetCount,
          alertCount: item.alertCount,
          monthlyCost: item.monthlyCost,
          riskCount: item.riskCount,
          owners: Array.from(item.owners).slice(0, 4),
        }))
        .sort((a, b) => b.riskCount - a.riskCount || b.assetCount - a.assetCount)
        .slice(0, 6),
    };
  }

  async sendMaintenanceAlert(assetId: string) {
    this.logger.log(`Sending maintenance alert for asset: ${assetId}`);
    const asset = await this.db.select().from(hardwareAsset).where(eq(hardwareAsset.id, assetId)).limit(1);
    if (!asset[0]) {
      this.logger.warn(`Asset not found: ${assetId}`);
      return;
    }

    const item = asset[0];
    const ownerUserId: string = typeof item.owner === 'string' ? item.owner : '';
    const expiryDate: string = item.maintenanceExpireDate
      ? new Date(item.maintenanceExpireDate).toISOString().split('T')[0]
      : '';

    try {
      const output: Record<string, unknown> = await this.capabilityService
        .load('maintenance_expiry_alert_feishu_1')
        .call('send_feishu_message', {
          asset_name: item.assetName,
          asset_number: item.assetCode,
          expiry_date: expiryDate,
          responsible_user_id: ownerUserId,
        }) as Record<string, unknown>;

      this.logger.log(`Maintenance alert sent successfully for asset: ${assetId}, success: ${output?.success}`);
    } catch (error) {
      this.logger.error('Failed to send maintenance alert', {
        pluginInstanceId: 'maintenance_expiry_alert_feishu_1',
        actionKey: 'send_feishu_message',
        outputMode: 'unary',
        inputKeys: ['asset_name', 'expiry_date', 'responsible_user_id'],
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  private buildMonthRange(monthsBack: number): { months: string[]; startDate: Date } {
    const now = new Date();
    const months: string[] = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const startDate = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
    return { months, startDate };
  }

  private async computeTrendForTable(
    table: typeof hardwareAsset | typeof cloudAsset,
    categoryField: typeof hardwareAsset.type | typeof cloudAsset.type | typeof cloudAsset.vendor,
    months: string[],
    startDate: Date,
    projectId?: string,
  ) {
    const whereClause = projectId ? eq(table.projectId as any, projectId) : undefined;

    const allRecords = await this.db.select({
      createdAt: table.createdAt,
      updatedAt: table.updatedAt,
      category: categoryField,
      status: table.status,
    }).from(table).where(whereClause);

    const result = months.map((month, idx) => {
      const [year, mon] = month.split('-').map(Number);
      const monthStart = new Date(year, mon - 1, 1);
      const monthEnd = new Date(year, mon, 1);
      const prevMonthStart = idx > 0
        ? new Date(Number(months[idx - 1].split('-')[0]), Number(months[idx - 1].split('-')[1]) - 1, 1)
        : null;

      let totalCount = 0;
      let newCount = 0;
      let removedCount = 0;
      const categoryMap = new Map<string, { count: number; delta: number; prevCount: number }>();

      for (const record of allRecords) {
        const created = record.createdAt instanceof Date ? record.createdAt : new Date(String(record.createdAt ?? ''));
        if (isNaN(created.getTime())) continue;

        const isActive = record.status !== 'disposed' && record.status !== 'terminated';
        const createdBeforeMonthEnd = created < monthEnd;
        if (!createdBeforeMonthEnd) continue;

        const wasActiveInMonth = isActive || (record.updatedAt instanceof Date ? record.updatedAt : new Date(String(record.updatedAt ?? ''))) >= monthStart;

        const cat = String(record.category ?? 'unknown');
        const entry = categoryMap.get(cat) ?? { count: 0, delta: 0, prevCount: 0 };

        if (wasActiveInMonth) {
          totalCount++;
          entry.count++;
          if (created >= monthStart && created < monthEnd) {
            newCount++;
            entry.delta++;
          }
        }

        if (prevMonthStart) {
          const wasActiveInPrevMonth = isActive || (record.updatedAt instanceof Date ? record.updatedAt : new Date(String(record.updatedAt ?? ''))) >= prevMonthStart;
          if (wasActiveInPrevMonth && created < monthStart) {
            entry.prevCount++;
          }
        }

        categoryMap.set(cat, entry);
      }

      for (const entry of categoryMap.values()) {
        if (entry.prevCount > entry.count && entry.delta === 0) {
          removedCount += entry.prevCount - entry.count;
        }
      }

      return {
        month,
        totalCount,
        newCount,
        removedCount,
        categories: Array.from(categoryMap.entries()).map(([name, data]) => ({
          name,
          count: data.count,
          delta: data.delta,
          removedDelta: data.prevCount > data.count ? data.prevCount - data.count : 0,
        })),
      };
    });

    return result;
  }

  async getAssetTrend(projectId?: string, monthsBack = 6) {
    this.logger.log(`Getting asset trend, projectId: ${projectId ?? 'all'}`);
    const { months, startDate } = this.buildMonthRange(monthsBack);

    const [hardware, cloud] = await Promise.all([
      this.computeTrendForTable(hardwareAsset, hardwareAsset.type, months, startDate, projectId),
      this.computeTrendForTable(cloudAsset, cloudAsset.type, months, startDate, projectId),
    ]);

    const hasData = [...hardware, ...cloud].some((item) => item.totalCount > 0 || item.newCount > 0 || item.removedCount > 0);
    if (!hasData) {
      if (projectId) return { hardware, cloud };
      const demoCategories = {
        hardware: ['server', 'network', 'storage'],
        cloud: ['ecs', 'rds', 'object_storage', 'kubernetes'],
      };
      const build = (names: string[], base: number) => months.map((month, index) => ({
        month,
        totalCount: base + index * 2,
        newCount: index === 0 ? base : 2,
        removedCount: index % 3 === 0 && index > 0 ? 1 : 0,
        categories: names.map((name, typeIndex) => ({
          name,
          count: Math.max(1, Math.round((base + index * 2) / names.length) + typeIndex),
          delta: index === 0 ? 1 : (typeIndex === index % names.length ? 1 : 0),
          removedDelta: index % 3 === 0 && typeIndex === 0 ? 1 : 0,
        })),
      }));
      return { hardware: build(demoCategories.hardware, projectId ? 4 : 12), cloud: build(demoCategories.cloud, projectId ? 5 : 18) };
    }

    return { hardware, cloud };
  }

  async checkAndSendExpiringAlerts() {
    this.logger.log('Checking for expiring hardware assets...');
    const now = new Date();
    const twoMonthsLater = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const expiringAssets = await this.db.select().from(hardwareAsset)
      .where(and(
        gte(hardwareAsset.maintenanceExpireDate, now),
        lte(hardwareAsset.maintenanceExpireDate, twoMonthsLater),
        eq(hardwareAsset.status, 'in_use'),
      ));

    this.logger.log(`Found ${expiringAssets.length} expiring assets`);
    for (const asset of expiringAssets) {
      this.sendMaintenanceAlert(asset.id).catch((error: unknown) => {
        this.logger.warn('Maintenance alert side-effect failed, ignored', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      });
    }
  }

  async getCmdbConfig(ruleType?: string, projectId?: string): Promise<CostConfigRuleListResponse> {
    this.logger.log(`Getting CMDB config, ruleType: ${ruleType ?? 'all'}, projectId: ${projectId ?? 'all'}`);
    const cmdbTypes = ['cmdb_connection', 'cmdb_field_mapping', 'cmdb_sync_config'];
    const conditions = [];
    if (ruleType) {
      conditions.push(eq(costConfigRule.ruleType, ruleType));
    } else {
      conditions.push(inArray(costConfigRule.ruleType, cmdbTypes));
    }
    const rows = await this.db
      .select()
      .from(costConfigRule)
      .where(and(...conditions))
      .orderBy(desc(costConfigRule.createdAt));
    const scopedRows = filterConfigRowsByProject(rows, projectId);
    const items: CostConfigRule[] = scopedRows.map((row) => ({
      id: row.id,
      ruleType: row.ruleType as CostConfigRule['ruleType'],
      dimension: row.dimension as CostConfigRule['dimension'],
      sourceKey: row.sourceKey,
      targetValue: row.targetValue,
      description: redactConfigDescription(row.description),
    }));
    return { items, total: items.length };
  }

  async createCmdbConfig(
    dto: { ruleType: string; dimension: string; sourceKey: string; targetValue: string; description?: string },
    _userId: string,
  ) {
    this.logger.log(`Creating CMDB config: ${safeStringify(dto)}`);
    const result = await this.db
      .insert(costConfigRule)
      .values({
        ruleType: dto.ruleType,
        dimension: dto.dimension,
        sourceKey: dto.sourceKey,
        targetValue: dto.targetValue,
        description: dto.description ?? '',
      })
      .returning({ id: costConfigRule.id });
    return { success: true, id: result[0]?.id ?? '' };
  }

  async updateCmdbConfig(
    id: string,
    dto: Partial<{ ruleType: string; dimension: string; sourceKey: string; targetValue: string; description: string }>,
    _userId: string,
  ) {
    this.logger.log(`Updating CMDB config ${id}`);
    const updateData: Record<string, unknown> = {};
    if (dto.ruleType !== undefined) updateData.ruleType = dto.ruleType;
    if (dto.dimension !== undefined) updateData.dimension = dto.dimension;
    if (dto.sourceKey !== undefined) updateData.sourceKey = dto.sourceKey;
    if (dto.targetValue !== undefined) updateData.targetValue = dto.targetValue;
    if (dto.description !== undefined) {
      const current = await this.db
        .select({ description: costConfigRule.description })
        .from(costConfigRule)
        .where(eq(costConfigRule.id, id))
        .limit(1);
      updateData.description = mergeRedactedConfigDescription(dto.description, current[0]?.description ?? undefined);
    }
    if (Object.keys(updateData).length === 0) return { success: true };
    await this.db.update(costConfigRule).set(updateData).where(eq(costConfigRule.id, id));
    return { success: true };
  }

  async deleteCmdbConfig(id: string) {
    this.logger.log(`Deleting CMDB config: ${id}`);
    await this.db.delete(costConfigRule).where(eq(costConfigRule.id, id));
    return { success: true };
  }

  async testCmdbConnection(ruleId: string): Promise<CmdbConnectionTestResult> {
    this.logger.log(`Testing CMDB connection for rule: ${ruleId}`);
    const rule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    if (!rule[0] || rule[0].ruleType !== 'cmdb_connection') {
      return { success: false, message: '未找到有效的CMDB连接配置' };
    }
    const config: CmdbConnectionConfig = JSON.parse(rule[0].targetValue);
    const diag: CmdbConnectionDiagnostics = {
      urlParsed: false, urlValid: false,
      dnsResolved: false, tcpConnected: false, tlsHandshake: false,
      authHeaderSet: false, httpRequestSent: false,
      responseParsed: false,
    };
    const suggestions: string[] = [];

    // Step 1: URL parse
    diag.urlParsed = true;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(config.baseUrl);
      diag.urlValid = true;
    } catch {
      diag.urlError = `URL 格式无效: ${config.baseUrl}`;
      suggestions.push('请检查 Base URL 格式，确保以 http:// 或 https:// 开头');
      return { success: false, message: diag.urlError, diagnostics: { ...diag, suggestions } };
    }

    // Step 2: DNS resolve
    const startTime = Date.now();
    try {
      const dnsUrl = `${parsedUrl.protocol}//${parsedUrl.hostname}`;
      const dnsController = new AbortController();
      const dnsTimeout = setTimeout(() => dnsController.abort(), 10000);
      await fetch(dnsUrl, { method: 'HEAD', signal: dnsController.signal, redirect: 'manual' }).catch(() => {});
      clearTimeout(dnsTimeout);
      diag.dnsResolved = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DNS resolve failed';
      diag.dnsError = `DNS 解析失败: ${parsedUrl.hostname} - ${msg}`;
      suggestions.push(`无法解析域名 ${parsedUrl.hostname}，请检查域名是否正确`);
      suggestions.push('如果是内网地址，请确认服务端网络可以访问该域名');
      return { success: false, message: diag.dnsError, diagnostics: { ...diag, suggestions } };
    }

    // Step 3: TCP + TLS + HTTP request (combined in fetch)
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.authType === 'api_key') {
      headers['Authorization'] = config.authCredential;
      diag.authHeaderSet = !!config.authCredential;
    } else if (config.authType === 'bearer_token') {
      headers['Authorization'] = `Bearer ${config.authCredential}`;
      diag.authHeaderSet = !!config.authCredential;
    } else if (config.authType === 'basic_auth') {
      diag.authHeaderSet = !!config.authCredential;
      if (config.authCredential) {
        headers['Authorization'] = `Basic ${Buffer.from(config.authCredential).toString('base64')}`;
      }
    }
    if (!diag.authHeaderSet) {
      suggestions.push('认证凭证为空，请在连接配置中填写认证信息');
    }

    const fullUrl = `${parsedUrl.origin}/api/v1/assets?pageSize=1`;
    diag.tcpConnected = true;
    diag.tlsHandshake = parsedUrl.protocol === 'https:';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), (config.requestTimeout || 30) * 1000);
      const response = await fetch(fullUrl, { headers, signal: controller.signal });
      clearTimeout(timeout);
      diag.httpRequestSent = true;
      diag.httpStatus = response.status;
      diag.httpStatusText = response.statusText;
      diag.responseTimeMs = Date.now() - startTime;

      if (!response.ok) {
        diag.responseParsed = false;
        if (response.status === 401 || response.status === 403) {
          diag.httpError = `认证失败 (HTTP ${response.status})`;
          suggestions.push('认证失败，请检查 API Key / Token / 用户名密码是否正确');
          suggestions.push(`当前认证方式: ${config.authType}，确认该方式与 CMDB 服务端配置一致`);
        } else if (response.status === 404) {
          diag.httpError = `API 路径不存在 (HTTP 404)`;
          suggestions.push('API 路径 /api/v1/assets 不存在，请确认 CMDB 服务的 API 路径');
        } else if (response.status === 429) {
          diag.httpError = `请求频率受限 (HTTP 429)`;
          suggestions.push('请求过于频繁，请稍后重试或增大超时时间');
        } else if (response.status >= 500) {
          diag.httpError = `服务端错误 (HTTP ${response.status})`;
          suggestions.push('CMDB 服务端返回错误，请联系 CMDB 管理员检查服务状态');
          diag.tcpConnected = true;
          diag.tlsHandshake = true;
        } else {
          diag.httpError = `HTTP ${response.status}: ${response.statusText}`;
        }
        return { success: false, message: diag.httpError, diagnostics: { ...diag, suggestions } };
      }

      // Step 4: Parse response
      let responseBody = '';
      try {
        responseBody = await response.text();
        const data = JSON.parse(responseBody) as Record<string, unknown>;
        diag.responseParsed = true;
        const assetCount = typeof data.total === 'number' ? data.total : typeof data.count === 'number' ? data.count : undefined;
        const successMsg = assetCount !== undefined
          ? `连接成功，共 ${assetCount} 条资产记录`
          : '连接成功，API 响应正常';
        return { success: true, message: successMsg, assetCount, diagnostics: { ...diag, suggestions: [] } };
      } catch {
        diag.responseError = `响应解析失败，非 JSON 格式 (前200字符: ${responseBody.slice(0, 200)})`;
        suggestions.push('API 返回了非 JSON 格式的响应，请确认 API 路径是否正确');
        suggestions.push('如果 CMDB 使用自定义 API 路径，请在同步策略中配置正确的 API 路径');
        diag.httpRequestSent = true;
        diag.tcpConnected = true;
        diag.tlsHandshake = parsedUrl.protocol === 'https:';
        return { success: false, message: diag.responseError, diagnostics: { ...diag, suggestions } };
      }
    } catch (err) {
      diag.responseTimeMs = Date.now() - startTime;
      if (err instanceof DOMException && err.name === 'AbortError') {
        diag.httpError = `请求超时 (${config.requestTimeout || 30}秒)`;
        diag.tcpConnected = true;
        diag.tlsHandshake = parsedUrl.protocol === 'https:';
        suggestions.push('请求超时，请尝试增大超时时间或检查网络连接');
        suggestions.push(`当前超时设置: ${config.requestTimeout || 30} 秒，建议尝试 60 秒`);
      } else if (err instanceof TypeError && err.message.includes('fetch')) {
        diag.httpError = '网络连接失败';
        diag.tcpConnected = false;
        suggestions.push('无法建立网络连接，请检查 URL 是否正确');
        suggestions.push('如果是内网地址，请确认服务端可以访问该地址');
        suggestions.push('检查是否有防火墙或代理阻止了出站请求');
      } else {
        const msg = err instanceof Error ? err.message : '未知错误';
        diag.httpError = `请求失败: ${msg}`;
        diag.tcpConnected = true;
        suggestions.push(`错误详情: ${msg}`);
      }
      return { success: false, message: diag.httpError, diagnostics: { ...diag, suggestions } };
    }
  }

  async syncCmdbAssets(ruleId: string): Promise<CmdbSyncResult> {
    this.logger.log(`Syncing CMDB assets for rule: ${ruleId}`);
    const syncRule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    if (!syncRule[0] || syncRule[0].ruleType !== 'cmdb_sync_config') {
      return { success: false, syncedCount: 0, failedCount: 0, message: '未找到有效的CMDB同步配置' };
    }
    const syncConfig: CmdbSyncConfig = JSON.parse(syncRule[0].targetValue);
    if (!syncConfig.enabled) {
      return { success: false, syncedCount: 0, failedCount: 0, message: '该同步配置已禁用' };
    }
    const connRows = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'cmdb_connection'), eq(costConfigRule.sourceKey, syncConfig.connectionName)));
    const connRules = this.scopeConfigRows(connRows, syncConfig.projectId);
    if (!connRules[0]) {
      return { success: false, syncedCount: 0, failedCount: 0, message: `未找到连接配置: ${syncConfig.connectionName}` };
    }
    const connConfig: CmdbConnectionConfig = JSON.parse(connRules[0].targetValue);
    const mappingRows = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'cmdb_field_mapping'), eq(costConfigRule.dimension, syncConfig.assetType === 'cloud' ? 'cloud_asset' : 'hardware_asset')));
    const mappingRules = this.scopeConfigRows(mappingRows, syncConfig.projectId);
    const fieldMappings: CmdbFieldMappingItem[] = mappingRules.map((r) => JSON.parse(r.targetValue));
    const mappingMap = new Map<string, string>();
    for (const m of fieldMappings) {
      mappingMap.set(m.localField, m.cmdbField);
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (connConfig.authType === 'api_key') headers['Authorization'] = connConfig.authCredential;
      else if (connConfig.authType === 'bearer_token') headers['Authorization'] = `Bearer ${connConfig.authCredential}`;
      else if (connConfig.authType === 'basic_auth') headers['Authorization'] = `Basic ${Buffer.from(connConfig.authCredential).toString('base64')}`;
      const baseUrl = connConfig.baseUrl.replace(/\/+$/, '');
      const apiPath = syncConfig.apiPath.replace(/^\/+/, '');
      const fullUrl = `${baseUrl}/${apiPath}`;
      const params = new URLSearchParams();
      params.set('pageSize', String(connConfig.pageSize || 500));
      if (syncConfig.incrementalField) params.set('sortBy', syncConfig.incrementalField);
      if (syncConfig.filterParams) params.set('filter', syncConfig.filterParams);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), (connConfig.requestTimeout || 30) * 1000);
      const response = await fetch(`${fullUrl}?${params.toString()}`, { headers, signal: controller.signal });
      clearTimeout(timeout);
      if (!response.ok) {
        return { success: false, syncedCount: 0, failedCount: 0, message: `HTTP ${response.status}` };
      }
      const data = await response.json() as Record<string, unknown>;
      const records = (Array.isArray(data.items) ? data.items : Array.isArray(data.data) ? data.data : []) as Array<Record<string, unknown>>;
      let syncedCount = 0;
      let failedCount = 0;
      const projectMappingMap = new Map((syncConfig.projectMappings ?? []).map((m) => [m.cmdbValue, m.projectId]));
      for (const record of records) {
        try {
          const getRawValue = (localField: string): unknown => {
            const cmdbField = mappingMap.get(localField);
            return this.readAutoMappedValue(record, localField, cmdbField);
          };
          const getValue = (localField: string): string => {
            const val = getRawValue(localField);
            return val != null ? String(val) : '';
          };
          const buildMappedAssetData = (fields: string[]) => {
            const data: Record<string, unknown> = {};
            for (const field of fields) {
              const raw = getRawValue(field);
              const normalized = this.normalizeMappedValue(field, raw);
              if (normalized !== undefined) data[field] = normalized;
            }
            return data;
          };
          const projectFieldValue = syncConfig.projectMatchField ? String(record[syncConfig.projectMatchField] ?? '') : '';
          const projectId = projectMappingMap.get(projectFieldValue) || syncConfig.projectId || null;
          if (syncConfig.assetType === 'cloud') {
            const resourceId = getValue('resourceId');
            if (!resourceId) { failedCount++; continue; }
            const existing = await this.db.select({ id: cloudAsset.id }).from(cloudAsset)
              .where(eq(cloudAsset.resourceId, resourceId)).limit(1);
            const assetData: Record<string, unknown> = {
              ...buildMappedAssetData([
                'sourceSystem', 'externalId', 'lifecycleStage', 'lastDiscoveredAt', 'lastActiveAt',
                'region', 'availabilityZone', 'vpcId', 'subnetId', 'privateIp', 'publicIp', 'instanceSpec',
                'businessSystem', 'department', 'maintainer', 'supplierName', 'supplierContact',
                'billingAccountId', 'budgetCode', 'contractName', 'contractNo', 'contractExpireDate',
                'certificateName', 'certificateNo', 'certificateExpireDate', 'licenseName', 'licenseNo',
                'licenseExpireDate', 'maintenanceVendor', 'maintenanceLevel', 'maintenanceExpireDate',
                'riskLevel', 'riskReason', 'isSensitive', 'dataCategory', 'dataPurpose', 'isCrossBorder',
                'isExternallyShared', 'complianceTags',
              ]),
              resourceId,
              resourceName: getValue('resourceName') || resourceId,
              type: getValue('type') || 'unknown',
              vendor: getValue('vendor') || 'unknown',
              accountId: getValue('accountId'),
              belongCompany: getValue('belongCompany'),
              costCenter: getValue('costCenter'),
              status: getValue('status') || 'running',
              projectId,
            };
            if (existing[0]) {
              if (syncConfig.conflictStrategy === 'local_first') continue;
              await this.db.update(cloudAsset).set(assetData as any).where(eq(cloudAsset.id, existing[0].id));
            } else {
              await this.db.insert(cloudAsset).values({ ...assetData, owner: '' } as any);
            }
          } else {
            const assetCode = getValue('assetCode');
            if (!assetCode) { failedCount++; continue; }
            const existing = await this.db.select({ id: hardwareAsset.id }).from(hardwareAsset)
              .where(eq(hardwareAsset.assetCode, assetCode)).limit(1);
            const assetData: Record<string, unknown> = {
              ...buildMappedAssetData([
                'sourceSystem', 'externalId', 'lifecycleStage', 'lastDiscoveredAt', 'lastActiveAt',
                'location', 'manufacturer', 'model', 'serialNumber', 'businessSystem', 'department',
                'maintainer', 'supplierName', 'supplierContact', 'contractName', 'contractNo',
                'contractExpireDate', 'certificateName', 'certificateNo', 'certificateExpireDate',
                'licenseName', 'licenseNo', 'licenseExpireDate', 'maintenanceVendor', 'maintenanceLevel',
                'riskLevel', 'riskReason', 'isSensitive', 'dataCategory', 'complianceTags',
                'purchaseDate', 'maintenanceExpireDate',
              ]),
              assetCode,
              assetName: getValue('assetName') || assetCode,
              type: getValue('type') || 'unknown',
              status: getValue('status') || 'in_use',
              projectId,
            };
            if (existing[0]) {
              if (syncConfig.conflictStrategy === 'local_first') continue;
              await this.db.update(hardwareAsset).set(assetData as any).where(eq(hardwareAsset.id, existing[0].id));
            } else {
              await this.db.insert(hardwareAsset).values({ ...assetData, owner: '' } as any);
            }
          }
          syncedCount++;
        } catch {
          failedCount++;
        }
      }
      return { success: true, syncedCount, failedCount, message: `同步完成: ${syncedCount} 成功, ${failedCount} 失败` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误';
      return { success: false, syncedCount: 0, failedCount: 0, message: `同步失败: ${msg}` };
    }
  }
}
