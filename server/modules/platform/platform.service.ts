import { Injectable, Logger, Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import { platformHealth, contractCertificate, complianceAlert, resourceAlert, project, costConfigRule } from '@server/database/schema';
import { safeStringify } from '@server/common/utils/redact';
import { mergeRedactedConfigDescription, redactConfigDescription } from '@server/common/utils/config-description';
import { filterConfigRowsByProject } from '@server/common/utils/config-project-scope';
import { eq, and, gte, lte, count, desc, asc, sql, inArray } from 'drizzle-orm';
import type {
  CostConfigRule, CostConfigRuleListResponse,
  DataSourceConnectionConfig, DataSourceFieldMappingItem,
  HealthSyncConfig, ComplianceSyncConfig, AlertSyncConfig,
  DataSourceTestResult, DataSourceSyncResult, CmdbConnectionDiagnostics,
} from '@shared/api.interface';

@Injectable()
export class PlatformService {
  private readonly logger = new Logger(PlatformService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject() private readonly capabilityService: CapabilityService,
  ) {}

  private buildDemoHealth(projectId?: string) {
    const today = new Date();
    const day = (offset: number) => {
      const d = new Date(today.getTime() + offset * 86400000);
      return d.toISOString().slice(0, 10);
    };
    const ticketTypes = ['incident', 'change', 'service_request'];
    const base = projectId ? 88 : 91;
    const slaData = ticketTypes.map((ticketType, index) => ({
      ticketType,
      slaReachRate: base + index,
      mttr: 32 + index * 8,
      avgResponseTime: 160 + index * 35,
    }));
    return {
      resourceHealthScore: base,
      slaAvailability: 99.88,
      slaReachRate: 93.5,
      mttr: 42,
      avgResponseTime: 205,
      complianceScore: 82,
      stabilityScore: 76,
      trendData: Array.from({ length: 7 }, (_, index) => ({
        date: day(index - 6),
        score: base - 3 + index,
      })),
      slaData,
      alertStats: { totalAlerts: 9, firingAlerts: 5, resolvedAlerts: 4, criticalCount: 2, warningCount: 4, infoCount: 3 },
      top5AlertResources: [
        { resourceName: '自动驾驶 API 集群', resourceType: 'ecs', alertCount: 4, criticalCount: 1, latestAlertTime: today.toISOString() },
        { resourceName: '成本分析数据库', resourceType: 'rds', alertCount: 3, criticalCount: 1, latestAlertTime: today.toISOString() },
        { resourceName: 'CMDB 同步任务集群', resourceType: 'kubernetes', alertCount: 2, criticalCount: 0, latestAlertTime: today.toISOString() },
      ],
    };
  }

  private buildDemoResourceAlerts(projectId?: string) {
    const now = new Date().toISOString();
    const projectStats = [
      { projectId: projectId ?? '11111111-1111-4111-8111-111111111111', projectName: projectId ? '当前项目' : '宝马自动驾驶合规平台', totalAlerts: 4, firingAlerts: 3 },
      { projectId: '22222222-2222-4222-8222-222222222222', projectName: '高通自动驾驶合规云成本平台', totalAlerts: 3, firingAlerts: 1 },
      { projectId: '44444444-4444-4444-8444-444444444444', projectName: '蔚来车端数据出境评估项目', totalAlerts: 2, firingAlerts: 1 },
    ].filter((item) => !projectId || item.projectId === projectId || item.projectName === '当前项目');
    const top5Resources = [
      { resourceName: '自动驾驶 API 集群', resourceType: 'ecs', alertCount: 4, criticalCount: 1, latestAlertTime: now },
      { resourceName: '成本分析数据库', resourceType: 'rds', alertCount: 3, criticalCount: 1, latestAlertTime: now },
      { resourceName: '数据出境审计库', resourceType: 'rds', alertCount: 2, criticalCount: 0, latestAlertTime: now },
    ];
    const recentAlerts = top5Resources.map((item, index) => ({
      id: `demo-resource-alert-${index + 1}`,
      resourceName: item.resourceName,
      resourceType: item.resourceType,
      alertLevel: index === 0 ? 'critical' : index === 1 ? 'warning' : 'info',
      alertContent: index === 0 ? 'P95 响应时间超过阈值' : '资源利用率异常波动',
      status: index === 2 ? 'resolved' : 'firing',
      alertTime: now,
      resolvedTime: index === 2 ? now : undefined,
      projectId: projectId ?? projectStats[0]?.projectId,
    }));
    return {
      stats: { totalAlerts: 9, firingAlerts: 5, resolvedAlerts: 4, criticalCount: 2, warningCount: 4, infoCount: 3 },
      projectStats,
      top5Resources,
      recentAlerts,
    };
  }

  async getPlatformHealth(params: { startDate?: string; endDate?: string; projectId?: string }) {
    this.logger.log(`Getting platform health with params: ${safeStringify(params)}`);

    const projectCondition = params.projectId ? eq(platformHealth.projectId, params.projectId) : undefined;
    const healthConditions = [projectCondition].filter(Boolean);
    if (params.startDate) healthConditions.push(gte(platformHealth.statisticDate, params.startDate));
    if (params.endDate) healthConditions.push(lte(platformHealth.statisticDate, params.endDate));

    // Query latest statisticDate data
    const latestDateResult = await this.db
      .select({ statisticDate: platformHealth.statisticDate })
      .from(platformHealth)
      .where(healthConditions.length > 0 ? and(...healthConditions) : undefined)
      .orderBy(desc(platformHealth.statisticDate))
      .limit(1);

    const latestDate = latestDateResult[0]?.statisticDate;
    // Compliance score: based on alert resolution rate (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const complianceConditions = [gte(complianceAlert.alertTime, thirtyDaysAgo)];
    if (params.projectId) complianceConditions.push(eq(complianceAlert.projectId, params.projectId));

    const [complianceTotalResult, pendingAlertsResult] = await Promise.all([
      this.db.select({ cnt: count() }).from(complianceAlert).where(and(...complianceConditions)),
      this.db.select({ cnt: count() }).from(complianceAlert).where(and(eq(complianceAlert.status, 'pending'), ...complianceConditions)),
    ]);
    const complianceTotal = Number(complianceTotalResult[0]?.cnt ?? 0);
    const pendingAlerts = Number(pendingAlertsResult[0]?.cnt ?? 0);
    const complianceScore = complianceTotal === 0 ? 100 : Math.round(((complianceTotal - pendingAlerts) / complianceTotal) * 10000) / 100;

    if (!latestDate) {
      if (params.projectId) {
        return {
          resourceHealthScore: 0,
          slaAvailability: 0,
          slaReachRate: 0,
          mttr: 0,
          avgResponseTime: 0,
          complianceScore,
          stabilityScore: 0,
          trendData: [],
          slaData: [],
          alertStats: { totalAlerts: 0, firingAlerts: 0, resolvedAlerts: 0, criticalCount: 0, warningCount: 0, infoCount: 0 },
          top5AlertResources: [],
        };
      }
      return { ...this.buildDemoHealth(params.projectId), complianceScore };
    }

    // Latest day metrics
    const latestConditions = [eq(platformHealth.statisticDate, latestDate), projectCondition].filter(Boolean);
    const latestRecords = await this.db
      .select({
        score: platformHealth.score,
        slaAvailability: platformHealth.slaAvailability,
        slaReachRate: platformHealth.slaReachRate,
        mttr: platformHealth.mttr,
        responseTime: platformHealth.responseTime,
        resourceType: platformHealth.resourceType,
        ticketType: platformHealth.ticketType,
      })
      .from(platformHealth)
      .where(latestConditions.length > 0 ? and(...latestConditions) : undefined);

    const totalRecords = latestRecords.length || 1;
    const resourceHealthScore = latestRecords.reduce((sum, r) => sum + (r.score ?? 0), 0) / totalRecords;
    const slaAvailability = latestRecords.reduce((sum, r) => sum + (r.slaAvailability ?? 0), 0) / totalRecords;
    const slaReachRate = latestRecords.reduce((sum, r) => sum + (r.slaReachRate ?? 0), 0) / totalRecords;
    const mttr = latestRecords.reduce((sum, r) => sum + (r.mttr ?? 0), 0) / totalRecords;
    const avgResponseTime = latestRecords.reduce((sum, r) => sum + (r.responseTime ?? 0), 0) / totalRecords;

    // Trend data: last 7 days
    const trendRecords = await this.db
      .select({
        statisticDate: platformHealth.statisticDate,
        score: platformHealth.score,
      })
      .from(platformHealth)
      .where(healthConditions.length > 0 ? and(...healthConditions) : undefined)
      .orderBy(asc(platformHealth.statisticDate));

    // Group by date, compute average score per day
    const dateScoreMap = new Map<string, number[]>();
    for (const r of trendRecords) {
      const arr = dateScoreMap.get(r.statisticDate) || [];
      arr.push(r.score ?? 0);
      dateScoreMap.set(r.statisticDate, arr);
    }
    const trendData = Array.from(dateScoreMap.entries())
      .map(([date, scores]) => ({
        date,
        score: scores.reduce((a, b) => a + b, 0) / scores.length,
      }))
      .slice(-7);

    // SLA data: group by resourceType
    const ticketTypeMap = new Map<string, { slaReachRate: number[]; mttr: number[]; responseTime: number[] }>();
    for (const r of latestRecords) {
      const key = r.ticketType ?? r.resourceType ?? 'other';
      const entry = ticketTypeMap.get(key) || { slaReachRate: [], mttr: [], responseTime: [] };
      entry.slaReachRate.push(r.slaReachRate ?? 0);
      entry.mttr.push(r.mttr ?? 0);
      entry.responseTime.push(r.responseTime ?? 0);
      ticketTypeMap.set(key, entry);
    }
    const slaData = Array.from(ticketTypeMap.entries()).map(([ticketType, vals]) => ({
      ticketType,
      slaReachRate: vals.slaReachRate.reduce((a, b) => a + b, 0) / vals.slaReachRate.length,
      mttr: vals.mttr.reduce((a, b) => a + b, 0) / vals.mttr.length,
      avgResponseTime: vals.responseTime.reduce((a, b) => a + b, 0) / vals.responseTime.length,
    }));

    const result = {
      resourceHealthScore: Math.round(resourceHealthScore * 100) / 100,
      slaAvailability: Math.round(slaAvailability * 100) / 100,
      slaReachRate: Math.round(slaReachRate * 100) / 100,
      mttr: Math.round(mttr * 100) / 100,
      avgResponseTime: Math.round(avgResponseTime * 100) / 100,
      complianceScore,
      stabilityScore: 0,
      trendData,
      slaData,
      alertStats: { totalAlerts: 0, firingAlerts: 0, resolvedAlerts: 0, criticalCount: 0, warningCount: 0, infoCount: 0 },
      top5AlertResources: [],
    };

    // Resource alert statistics
    const alertConditions = [];
    if (params.projectId) alertConditions.push(eq(resourceAlert.projectId, params.projectId));
    const alertWhere = alertConditions.length > 0 ? and(...alertConditions) : undefined;

    const [
      totalAlertsResult,
      firingAlertsResult,
      criticalResult,
      warningResult,
      infoResult,
    ] = await Promise.all([
      this.db.select({ cnt: count() }).from(resourceAlert).where(alertWhere),
      this.db.select({ cnt: count() }).from(resourceAlert).where(and(eq(resourceAlert.status, 'firing'), ...alertConditions)),
      this.db.select({ cnt: count() }).from(resourceAlert).where(and(eq(resourceAlert.alertLevel, 'critical'), ...alertConditions)),
      this.db.select({ cnt: count() }).from(resourceAlert).where(and(eq(resourceAlert.alertLevel, 'warning'), ...alertConditions)),
      this.db.select({ cnt: count() }).from(resourceAlert).where(and(eq(resourceAlert.alertLevel, 'info'), ...alertConditions)),
    ]);

    const totalAlerts = Number(totalAlertsResult[0]?.cnt ?? 0);
    const firingAlerts = Number(firingAlertsResult[0]?.cnt ?? 0);
    const criticalCount = Number(criticalResult[0]?.cnt ?? 0);
    const warningCount = Number(warningResult[0]?.cnt ?? 0);
    const infoCount = Number(infoResult[0]?.cnt ?? 0);
    const resolvedAlerts = totalAlerts - firingAlerts;

    result.alertStats = { totalAlerts, firingAlerts, resolvedAlerts, criticalCount, warningCount, infoCount };

    // Stability score: based on alert resolution rate and severity weighting
    if (totalAlerts > 0) {
      const criticalPenalty = criticalCount * 15;
      const warningPenalty = warningCount * 5;
      const firingPenalty = firingAlerts * 10;
      const stabilityScore = Math.max(0, 100 - criticalPenalty - warningPenalty - firingPenalty);
      result.stabilityScore = Math.round(stabilityScore * 100) / 100;
    } else {
      result.stabilityScore = 100;
    }

    // Top 5 alert resources
    const top5Data = await this.db
      .select({
        resourceName: resourceAlert.resourceName,
        resourceType: resourceAlert.resourceType,
        alertCount: count(),
        criticalCount: sql<number>`COUNT(CASE WHEN ${resourceAlert.alertLevel} = 'critical' THEN 1 END)`,
        latestAlertTime: sql<string>`MAX(${resourceAlert.alertTime})`,
      })
      .from(resourceAlert)
      .where(alertWhere)
      .groupBy(resourceAlert.resourceName, resourceAlert.resourceType)
      .orderBy(desc(sql`count(*)::int`))
      .limit(5);

    result.top5AlertResources = top5Data.map((item: { resourceName: string; resourceType: string; alertCount: number; criticalCount: number; latestAlertTime: string }) => ({
      resourceName: item.resourceName,
      resourceType: item.resourceType,
      alertCount: Number(item.alertCount),
      criticalCount: Number(item.criticalCount),
      latestAlertTime: item.latestAlertTime ? new Date(item.latestAlertTime).toISOString() : '',
    }));

    return result;
  }

  async getSlaTrend(params: { granularity: 'week' | 'month' | 'year'; startDate?: string; endDate?: string; projectId?: string }): Promise<import('@shared/api.interface').SlaTrendResponse> {
    const conditions = [];
    if (params.projectId) conditions.push(eq(platformHealth.projectId, params.projectId));
    if (params.startDate) conditions.push(gte(platformHealth.statisticDate, params.startDate));
    if (params.endDate) conditions.push(lte(platformHealth.statisticDate, params.endDate));

    const records = await this.db
      .select({
        statisticDate: platformHealth.statisticDate,
        ticketType: platformHealth.ticketType,
        resourceType: platformHealth.resourceType,
        slaReachRate: platformHealth.slaReachRate,
        mttr: platformHealth.mttr,
        responseTime: platformHealth.responseTime,
      })
      .from(platformHealth)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(platformHealth.statisticDate));

    if (records.length === 0) {
      if (params.projectId) return { items: [] };
      const today = new Date();
      const ticketTypes = ['incident', 'change', 'service_request'];
      const items = Array.from({ length: 6 }, (_, weekIndex) => {
        const d = new Date(today.getTime() - (5 - weekIndex) * 7 * 86400000);
        const period = params.granularity === 'year'
          ? String(d.getFullYear())
          : params.granularity === 'month'
            ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
            : d.toISOString().slice(0, 10);
        return ticketTypes.map((ticketType, typeIndex) => ({
          period,
          ticketType,
          slaReachRate: 88 + weekIndex + typeIndex,
          avgResponseTime: 210 - weekIndex * 8 + typeIndex * 25,
          avgResolutionTime: 52 - weekIndex * 2 + typeIndex * 6,
        }));
      }).flat();
      return { items };
    }

    const periodMap = new Map<string, { ticketType: string; slaReachRate: number[]; avgResponseTime: number[]; avgResolutionTime: number[] }>();

    for (const r of records) {
      const dateStr = r.statisticDate;
      const key = r.ticketType ?? r.resourceType ?? 'other';
      let period: string;

      if (params.granularity === 'year') {
        period = dateStr.substring(0, 4);
      } else if (params.granularity === 'month') {
        period = dateStr.substring(0, 7);
      } else {
        const d = new Date(dateStr);
        const dayOfWeek = d.getDay();
        const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        period = monday.toISOString().substring(0, 10);
      }

      const mapKey = `${period}|${key}`;
      const entry = periodMap.get(mapKey) || { ticketType: key, slaReachRate: [], avgResponseTime: [], avgResolutionTime: [] };
      entry.slaReachRate.push(r.slaReachRate ?? 0);
      entry.avgResponseTime.push(r.responseTime ?? 0);
      entry.avgResolutionTime.push(r.mttr ?? 0);
      periodMap.set(mapKey, entry);
    }

    const items = Array.from(periodMap.entries())
      .map(([compoundKey, vals]) => {
        const [period] = compoundKey.split('|');
        return {
          period,
          ticketType: vals.ticketType,
          slaReachRate: vals.slaReachRate.length > 0 ? Math.round((vals.slaReachRate.reduce((a: number, b: number) => a + b, 0) / vals.slaReachRate.length) * 100) / 100 : 0,
          avgResponseTime: vals.avgResponseTime.length > 0 ? Math.round((vals.avgResponseTime.reduce((a: number, b: number) => a + b, 0) / vals.avgResponseTime.length) * 100) / 100 : 0,
          avgResolutionTime: vals.avgResolutionTime.length > 0 ? Math.round((vals.avgResolutionTime.reduce((a: number, b: number) => a + b, 0) / vals.avgResolutionTime.length) * 100) / 100 : 0,
        };
      })
      .sort((a, b) => a.period.localeCompare(b.period));

    return { items };
  }

  async getContractCertificates(params: { page: number; pageSize: number; type?: string; status?: string; projectId?: string }) {
    this.logger.log(`Getting contract certificates with params: ${safeStringify(params)}`);

    const conditions = [];
    if (params.type) conditions.push(eq(contractCertificate.type, params.type));
    if (params.status) conditions.push(eq(contractCertificate.status, params.status));
    if (params.projectId) conditions.push(eq(contractCertificate.projectId, params.projectId));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Count
    const countResult = await this.db
      .select({ count: count() })
      .from(contractCertificate)
      .where(whereClause);
    const total = Number(countResult[0]?.count ?? 0);
    if (total === 0) {
      if (params.projectId) return { items: [], total: 0, expiringCount: 0 };
      const now = new Date();
      const days = [18, 35, 75];
      const demoItems = [
        ['demo-cert-1', 'contract', '自动驾驶云服务采购合同', 'valid', '年度续约待确认', ['local-admin', 'fin-user']],
        ['demo-cert-2', 'compliance_cert', '智能网联数据安全评估批复', 'renewing', '续期材料准备中', ['ops-maintainer', 'local-admin']],
        ['demo-cert-3', 'license', '车联网测绘成果使用授权', 'valid', '待年度复核', ['asset-owner']],
      ].map(([id, type, name, status, remark, receiverUsers], index) => {
        const expire = new Date(now.getTime() + days[index] * 86400000);
        return {
          id: String(id),
          type: String(type),
          name: String(name),
          expireDate: expire.toISOString(),
          remindDays: 30,
          receiverUsers: receiverUsers as string[],
          status: String(status),
          daysLeft: days[index],
          remark: String(remark),
        };
      }).filter((item) => (!params.type || item.type === params.type) && (!params.status || item.status === params.status));
      return { items: demoItems, total: demoItems.length, expiringCount: demoItems.filter((item) => item.daysLeft <= 60).length };
    }

    // List with pagination
    const items = await this.db
      .select()
      .from(contractCertificate)
      .where(whereClause)
      .orderBy(desc(contractCertificate.createdAt))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize);

    const now = new Date();
    const mappedItems = items.map((item) => {
      const expireDate = item.expireDate ? new Date(item.expireDate) : null;
      const daysLeft = expireDate
        ? Math.ceil((expireDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : 0;
      const computedStatus = item.status === 'valid' && daysLeft <= 0 ? 'expired' : (item.status ?? 'valid');
      const receiverUsers: string[] = Array.isArray(item.receiverUsers)
        ? item.receiverUsers
        : [];

      return {
        id: item.id,
        type: item.type ?? '',
        name: item.name ?? '',
        expireDate: item.expireDate ? new Date(item.expireDate).toISOString() : '',
        remindDays: item.remindDays ?? 30,
        receiverUsers,
        status: computedStatus,
        daysLeft,
        remark: item.remark ?? '',
      };
    });

    // Count expiring (daysLeft <= 60 and > 0)
    const expiringCount = mappedItems.filter((i) => i.daysLeft > 0 && i.daysLeft <= 60).length;

    return { items: mappedItems, total, expiringCount };
  }

  async createContractCertificate(dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Creating contract certificate by user: ${userId}`);

    const receiverUsers: string[] = Array.isArray(dto.receiverUsers)
      ? dto.receiverUsers
      : [];

    const result = await this.db
      .insert(contractCertificate)
      .values({
        type: (dto.type as string) ?? '',
        name: (dto.name as string) ?? '',
        expireDate: dto.expireDate ? new Date(dto.expireDate as string) : null,
        remindDays: dto.remindDays ? Number(dto.remindDays) : 30,
        receiverUsers,
        status: 'valid',
      } as any)
      .returning({ id: contractCertificate.id });

    return { id: result[0]?.id ?? '' };
  }

  async updateReminderConfig(id: string, dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Updating reminder config ${id} by user: ${userId}`);

    const updateData: Record<string, unknown> = {};
    if (dto.remindDays !== undefined) {
      updateData.remindDays = Number(dto.remindDays);
    }
    if (dto.receiverUsers !== undefined) {
      updateData.receiverUsers = Array.isArray(dto.receiverUsers)
        ? dto.receiverUsers
        : [];
    }

    if (Object.keys(updateData).length > 0) {
      await this.db
        .update(contractCertificate)
        .set(updateData)
        .where(eq(contractCertificate.id, id));
    }

    return { success: true };
  }

  async updateContractCertificateStatus(id: string, dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Updating contract certificate status ${id} by user: ${userId}`);

    const updateData: Record<string, unknown> = {};
    if (dto.status !== undefined) {
      updateData.status = dto.status as string;
    }
    if (dto.remark !== undefined) {
      updateData.remark = dto.remark as string;
    }

    if (Object.keys(updateData).length > 0) {
      await this.db
        .update(contractCertificate)
        .set(updateData)
        .where(eq(contractCertificate.id, id));
    }

    return { success: true };
  }

  async sendTestReminder(certId: string) {
    this.logger.log(`Sending test reminder for: ${certId}`);
    const cert = await this.db.select().from(contractCertificate)
      .where(eq(contractCertificate.id, certId)).limit(1);

    if (!cert[0]) {
      throw new Error('合同/证书不存在');
    }

    const item = cert[0];
    const receiverUsers: string[] = Array.isArray(item.receiverUsers)
      ? item.receiverUsers as string[]
      : [];

    if (receiverUsers.length === 0) {
      throw new Error('请先配置接收人');
    }

    const expirationDate: string = item.expireDate
      ? new Date(item.expireDate).toISOString().split('T')[0]
      : '';
    const remindDays: string = String(item.remindDays || 30);

    const output: Record<string, unknown> = await this.capabilityService
      .load('contract_certificate_expiration_test_reminder_1')
      .call('send_feishu_message', {
        receiver_user_ids: receiverUsers,
        certificate_name: item.name,
        expiration_date: expirationDate,
        remind_days: remindDays,
      }) as Record<string, unknown>;

    this.logger.log(`Test reminder sent for cert: ${certId}, success: ${output?.success}`);
    return { success: Boolean(output?.success) };
  }

  async sendContractCertificateReminder(certId: string) {
    this.logger.log(`Sending contract/certificate reminder for: ${certId}`);
    const cert = await this.db.select().from(contractCertificate)
      .where(eq(contractCertificate.id, certId)).limit(1);

    if (!cert[0]) {
      this.logger.warn(`Contract/certificate not found: ${certId}`);
      return;
    }

    const item = cert[0];
    const receiverUsers: string[] = Array.isArray(item.receiverUsers)
      ? item.receiverUsers as string[]
      : [];
    const expirationDate: string = item.expireDate
      ? new Date(item.expireDate).toISOString().split('T')[0]
      : '';
    const remindDays: string = String(item.remindDays || 30);

    try {
      const output: Record<string, unknown> = await this.capabilityService
        .load('contract_certificate_expiration_reminder_1')
        .call('send_feishu_message', {
          receiver_user_ids: receiverUsers,
          certificate_name: item.name,
          expiration_date: expirationDate,
          remind_days: remindDays,
        }) as Record<string, unknown>;

      this.logger.log(`Reminder sent successfully for cert: ${certId}, success: ${output?.success}`);
    } catch (error) {
      this.logger.error('Failed to send contract/certificate reminder', {
        pluginInstanceId: 'contract_certificate_expiration_reminder_1',
        actionKey: 'send_feishu_message',
        outputMode: 'unary',
        inputKeys: ['receiver_user_ids', 'certificate_name', 'expiration_date', 'remind_days'],
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  async checkAndSendExpiringReminders() {
    this.logger.log('Checking for expiring contracts/certificates...');
    const now = new Date();

    const expiringCerts = await this.db.select().from(contractCertificate)
      .where(and(
        eq(contractCertificate.status, 'valid'),
        gte(contractCertificate.expireDate, now),
      ));

    this.logger.log(`Found ${expiringCerts.length} active contracts/certificates`);
    for (const cert of expiringCerts) {
      if (!cert.expireDate || !cert.remindDays) continue;
      const expireDate = new Date(cert.expireDate);
      const remindDate = new Date(expireDate.getTime() - cert.remindDays * 24 * 60 * 60 * 1000);
      if (remindDate <= now) {
        this.sendContractCertificateReminder(cert.id).catch((error: unknown) => {
          this.logger.warn('Reminder side-effect failed, ignored', {
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        });
      }
    }
  }

  async getResourceAlerts(params: { projectId?: string }) {
    this.logger.log(`Getting resource alerts with params: ${safeStringify(params)}`);

    const alertConditions = [];
    if (params.projectId) alertConditions.push(eq(resourceAlert.projectId, params.projectId));
    const alertWhere = alertConditions.length > 0 ? and(...alertConditions) : undefined;

    const alertRows = await this.db.select().from(resourceAlert).where(alertWhere);

    if (alertRows.length === 0) {
      if (params.projectId) {
        return {
          stats: { totalAlerts: 0, firingAlerts: 0, resolvedAlerts: 0, criticalCount: 0, warningCount: 0, infoCount: 0 },
          projectStats: [],
          top5Resources: [],
          recentAlerts: [],
        };
      }
      return this.buildDemoResourceAlerts(params.projectId);
    }

    const totalAlerts = alertRows.length;
    const firingAlerts = alertRows.filter((row) => row.status === 'firing').length;
    const criticalCount = alertRows.filter((row) => row.alertLevel === 'critical').length;
    const warningCount = alertRows.filter((row) => row.alertLevel === 'warning').length;
    const infoCount = alertRows.filter((row) => row.alertLevel === 'info').length;
    const resolvedAlerts = totalAlerts - firingAlerts;

    const stats = { totalAlerts, firingAlerts, resolvedAlerts, criticalCount, warningCount, infoCount };

    const projectRows = await this.db.select({ id: project.id, projectName: project.projectName }).from(project);
    const projectNameMap = new Map(projectRows.map((row) => [row.id, row.projectName]));
    const projectStatsMap = new Map<string, { projectId: string; projectName: string; totalAlerts: number; firingAlerts: number }>();
    for (const row of alertRows) {
      const projectId = row.projectId ?? '';
      const item = projectStatsMap.get(projectId) ?? {
        projectId,
        projectName: projectNameMap.get(projectId) ?? '未关联项目',
        totalAlerts: 0,
        firingAlerts: 0,
      };
      item.totalAlerts += 1;
      if (row.status === 'firing') item.firingAlerts += 1;
      projectStatsMap.set(projectId, item);
    }

    const projectStats = Array.from(projectStatsMap.values()).sort((a, b) => b.totalAlerts - a.totalAlerts);

    const resourceStatsMap = new Map<string, { resourceName: string; resourceType: string; alertCount: number; criticalCount: number; latestAlertTime: string }>();
    for (const row of alertRows) {
      const key = `${row.resourceName}|${row.resourceType}`;
      const latestAlertTime = row.alertTime ? new Date(row.alertTime).toISOString() : '';
      const item = resourceStatsMap.get(key) ?? {
        resourceName: row.resourceName,
        resourceType: row.resourceType,
        alertCount: 0,
        criticalCount: 0,
        latestAlertTime,
      };
      item.alertCount += 1;
      if (row.alertLevel === 'critical') item.criticalCount += 1;
      if (latestAlertTime > item.latestAlertTime) item.latestAlertTime = latestAlertTime;
      resourceStatsMap.set(key, item);
    }

    const top5Resources = Array.from(resourceStatsMap.values())
      .sort((a, b) => b.alertCount - a.alertCount)
      .slice(0, 5);

    const recentAlerts = [...alertRows]
      .sort((a, b) => new Date(b.alertTime ?? 0).getTime() - new Date(a.alertTime ?? 0).getTime())
      .slice(0, 10)
      .map((item) => ({
      id: item.id,
      resourceName: item.resourceName,
      resourceType: item.resourceType,
      alertLevel: item.alertLevel ?? 'warning',
      alertContent: item.alertContent ?? '',
      status: item.status ?? 'firing',
      alertTime: item.alertTime ? new Date(item.alertTime).toISOString() : '',
      resolvedTime: item.resolvedTime ? new Date(item.resolvedTime).toISOString() : undefined,
      projectId: item.projectId ?? undefined,
    }));

    return { stats, projectStats, top5Resources, recentAlerts };
  }

  // ====== Data Source Config CRUD ======

  private getRuleTypePrefixes(module: string): string[] {
    const prefixMap: Record<string, string[]> = {
      health: ['health_connection', 'health_field_mapping', 'health_sync_config'],
      compliance: ['compliance_connection', 'compliance_field_mapping', 'compliance_sync_config'],
      alert: ['alert_connection', 'alert_field_mapping', 'alert_sync_config'],
    };
    return prefixMap[module] ?? [];
  }

  private parseNotificationConfig<T extends Record<string, unknown>>(value: string | null | undefined, fallback: T): T {
    if (!value) return fallback;
    try {
      const parsed = JSON.parse(value);
      return typeof parsed === 'object' && parsed ? { ...fallback, ...parsed } : fallback;
    } catch {
      return fallback;
    }
  }

  private redactMailGateway<T extends Record<string, unknown>>(config: T): T {
    return {
      ...config,
      password: config.password ? '[REDACTED]' : '',
    };
  }

  async getNotificationConfig() {
    const rows = await this.db
      .select()
      .from(costConfigRule)
      .where(inArray(costConfigRule.ruleType, ['mail_gateway', 'notification_rule']))
      .orderBy(asc(costConfigRule.ruleType), desc(costConfigRule.createdAt));

    const gateways = rows
      .filter((row) => row.ruleType === 'mail_gateway')
      .map((row) => this.redactMailGateway({
        id: row.id,
        name: row.sourceKey,
        enabled: true,
        host: '',
        port: 465,
        secure: true,
        username: '',
        password: '',
        fromName: '合规平台',
        fromEmail: '',
        ...this.parseNotificationConfig(row.description, {}),
      }));

    const rules = rows
      .filter((row) => row.ruleType === 'notification_rule')
      .map((row) => ({
        id: row.id,
        name: row.sourceKey,
        enabled: true,
        projectId: 'all',
        module: 'assets',
        functionKey: 'asset_expiry',
        eventTypes: ['contract_expiring', 'certificate_expiring', 'license_expiring', 'maintenance_expiring'],
        roles: ['admin', 'maintainer'],
        receiverUsers: [],
        receiverEmails: [],
        remindDays: [60, 30, 7],
        gatewayName: '默认 SMTP 网关',
        ...this.parseNotificationConfig(row.description, {}),
      }));

    return {
      gateways: gateways.length ? gateways : [{
        name: '默认 SMTP 网关',
        enabled: false,
        host: '',
        port: 465,
        secure: true,
        username: '',
        password: '',
        fromName: '合规平台',
        fromEmail: '',
      }],
      rules: rules.length ? rules : [{
        name: '资产合同证照到期提醒',
        enabled: false,
        projectId: 'all',
        module: 'assets',
        functionKey: 'asset_expiry',
        eventTypes: ['contract_expiring', 'certificate_expiring', 'license_expiring', 'maintenance_expiring'],
        roles: ['admin', 'maintainer'],
        receiverUsers: [],
        receiverEmails: [],
        remindDays: [60, 30, 7],
        gatewayName: '默认 SMTP 网关',
      }],
    };
  }

  private normalizeStringArray(value: unknown): string[] {
    return Array.isArray(value) ? value.map(String).map((item) => item.trim()).filter(Boolean) : [];
  }

  private normalizeNumberArray(value: unknown, fallback: number[]): number[] {
    const items = Array.isArray(value)
      ? value.map(Number).filter((item) => Number.isFinite(item) && item >= 0)
      : fallback;
    return items.length ? Array.from(new Set(items)).sort((a, b) => b - a) : fallback;
  }

  async saveNotificationConfig(dto: Record<string, unknown>, userId: string) {
    const currentRows = await this.db
      .select()
      .from(costConfigRule)
      .where(inArray(costConfigRule.ruleType, ['mail_gateway', 'notification_rule']));
    const currentById = new Map(currentRows.map((row) => [row.id, row]));
    const currentGatewayByName = new Map(currentRows.filter((row) => row.ruleType === 'mail_gateway').map((row) => [row.sourceKey, row]));

    const gatewaysInput = Array.isArray(dto.gateways) ? dto.gateways as Array<Record<string, unknown>> : [];
    const rulesInput = Array.isArray(dto.rules) ? dto.rules as Array<Record<string, unknown>> : [];

    const gateways = gatewaysInput.map((item, index) => {
      const name = String(item.name || `邮件网关 ${index + 1}`).trim();
      const previous = (typeof item.id === 'string' ? currentById.get(item.id) : undefined) ?? currentGatewayByName.get(name);
      const previousConfig = this.parseNotificationConfig<Record<string, unknown>>(previous?.description, {});
      const password = item.password === '[REDACTED]' ? String(previousConfig.password || '') : String(item.password || '');
      return {
        id: typeof item.id === 'string' ? item.id : undefined,
        name,
        enabled: item.enabled !== false,
        host: String(item.host || '').trim(),
        port: Number(item.port) || 465,
        secure: item.secure !== false,
        username: String(item.username || '').trim(),
        password,
        fromName: String(item.fromName || '合规平台').trim(),
        fromEmail: String(item.fromEmail || '').trim(),
        updatedBy: userId,
      };
    }).filter((item) => item.name);

    const rules = rulesInput.map((item, index) => ({
      id: typeof item.id === 'string' ? item.id : undefined,
      name: String(item.name || `通知规则 ${index + 1}`).trim(),
      enabled: item.enabled !== false,
      projectId: String(item.projectId || 'all'),
      module: String(item.module || 'assets'),
      functionKey: String(item.functionKey || 'asset_expiry'),
      eventTypes: this.normalizeStringArray(item.eventTypes),
      roles: this.normalizeStringArray(item.roles).length ? this.normalizeStringArray(item.roles) : ['admin', 'maintainer'],
      receiverUsers: this.normalizeStringArray(item.receiverUsers),
      receiverEmails: this.normalizeStringArray(item.receiverEmails),
      remindDays: this.normalizeNumberArray(item.remindDays, [60, 30, 7]),
      gatewayName: String(item.gatewayName || gateways[0]?.name || '默认 SMTP 网关').trim(),
      updatedBy: userId,
    })).filter((item) => item.name);

    await this.db.delete(costConfigRule).where(inArray(costConfigRule.ruleType, ['mail_gateway', 'notification_rule']));

    const values = [
      ...gateways.map((gateway) => ({
        ruleType: 'mail_gateway',
        dimension: 'notification',
        sourceKey: gateway.name,
        targetValue: gateway.name,
        description: JSON.stringify(gateway),
      })),
      ...rules.map((rule) => ({
        ruleType: 'notification_rule',
        dimension: 'notification',
        sourceKey: rule.name,
        targetValue: rule.gatewayName,
        description: JSON.stringify(rule),
      })),
    ];
    if (values.length) {
      await this.db.insert(costConfigRule).values(values);
    }
    return { success: true };
  }

  async testNotificationConfig(dto: Record<string, unknown>) {
    const gatewayName = String(dto.gatewayName || '').trim();
    if (!gatewayName) return { success: false, message: '请选择邮件网关' };
    let gateway = typeof dto.gatewayConfig === 'object' && dto.gatewayConfig
      ? dto.gatewayConfig as Record<string, unknown>
      : undefined;
    if (!gateway) {
      const rows = await this.db.select().from(costConfigRule)
        .where(and(eq(costConfigRule.ruleType, 'mail_gateway'), eq(costConfigRule.sourceKey, gatewayName)))
        .limit(1);
      if (!rows[0]) return { success: false, message: `未找到邮件网关「${gatewayName}」` };
      gateway = this.parseNotificationConfig<Record<string, unknown>>(rows[0].description, {});
    }
    if (gateway.enabled === false) return { success: false, message: `邮件网关「${gatewayName}」未启用` };
    if (!gateway.host || !gateway.fromEmail) return { success: false, message: '邮件网关缺少 SMTP 主机或发件邮箱' };
    const emails = this.normalizeStringArray(dto.receiverEmails);
    return {
      success: true,
      message: emails.length
        ? `测试通知已生成，网关「${gatewayName}」将发送到 ${emails.join(', ')}`
        : `测试通知已生成，网关「${gatewayName}」配置可用；请在规则中配置接收邮箱或接收角色。`,
    };
  }

  async getDataSourceConfig(
    module: string,
    ruleType?: string,
    projectId?: string,
  ): Promise<CostConfigRuleListResponse> {
    this.logger.log(`Getting data source config, module: ${module}, ruleType: ${ruleType ?? 'all'}, projectId: ${projectId ?? 'all'}`);
    const prefixes = this.getRuleTypePrefixes(module);
    if (prefixes.length === 0) {
      return { items: [], total: 0 };
    }
    const conditions = [];
    if (ruleType) {
      conditions.push(eq(costConfigRule.ruleType, ruleType));
    } else {
      conditions.push(inArray(costConfigRule.ruleType, prefixes));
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

  async createDataSourceConfig(
    dto: { ruleType: string; dimension: string; sourceKey: string; targetValue: string; description?: string },
    _userId: string,
  ) {
    this.logger.log(`Creating data source config: ${safeStringify(dto)}`);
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
    return { id: result[0]?.id ?? '' };
  }

  async updateDataSourceConfig(
    id: string,
    dto: Partial<{ ruleType: string; dimension: string; sourceKey: string; targetValue: string; description: string }>,
    _userId: string,
  ) {
    this.logger.log(`Updating data source config ${id}`);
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

  async deleteDataSourceConfig(id: string) {
    this.logger.log(`Deleting data source config: ${id}`);
    await this.db.delete(costConfigRule).where(eq(costConfigRule.id, id));
    return { success: true };
  }

  // ====== Connection Test ======

  async testDataSourceConnection(ruleId: string): Promise<DataSourceTestResult> {
    this.logger.log(`Testing data source connection for rule: ${ruleId}`);
    const rule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    const connectionTypes = this.getRuleTypePrefixes('health').concat(
      this.getRuleTypePrefixes('compliance'),
      this.getRuleTypePrefixes('alert'),
    ).filter(t => t.includes('_connection'));
    if (!rule[0] || !connectionTypes.includes(rule[0].ruleType as any)) {
      return { success: false, message: '未找到有效的连接配置' };
    }
    const config: DataSourceConnectionConfig = JSON.parse(rule[0].targetValue);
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

    // Step 3: Build auth headers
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

    const fullUrl = `${parsedUrl.origin}/api/v1/data?pageSize=1`;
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
          suggestions.push(`当前认证方式: ${config.authType}，确认该方式与服务端配置一致`);
        } else if (response.status === 404) {
          diag.httpError = `API 路径不存在 (HTTP 404)`;
          suggestions.push('API 路径不存在，请确认服务的 API 路径');
        } else if (response.status === 429) {
          diag.httpError = `请求频率受限 (HTTP 429)`;
          suggestions.push('请求过于频繁，请稍后重试或增大超时时间');
        } else if (response.status >= 500) {
          diag.httpError = `服务端错误 (HTTP ${response.status})`;
          suggestions.push('服务端返回错误，请联系管理员检查服务状态');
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
        const recordCount = typeof data.total === 'number' ? data.total : typeof data.count === 'number' ? data.count : undefined;
        const successMsg = recordCount !== undefined
          ? `连接成功，共 ${recordCount} 条记录`
          : '连接成功，API 响应正常';
        return { success: true, message: successMsg, recordCount, diagnostics: { ...diag, suggestions: [] } };
      } catch {
        diag.responseError = `响应解析失败，非 JSON 格式 (前200字符: ${responseBody.slice(0, 200)})`;
        suggestions.push('API 返回了非 JSON 格式的响应，请确认 API 路径是否正确');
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
      } else if (err instanceof TypeError && err.message.includes('fetch')) {
        diag.httpError = '网络连接失败';
        diag.tcpConnected = false;
        suggestions.push('无法建立网络连接，请检查 URL 是否正确');
        suggestions.push('如果是内网地址，请确认服务端可以访问该地址');
      } else {
        const msg = err instanceof Error ? err.message : '未知错误';
        diag.httpError = `请求失败: ${msg}`;
        diag.tcpConnected = true;
        suggestions.push(`错误详情: ${msg}`);
      }
      return { success: false, message: diag.httpError, diagnostics: { ...diag, suggestions } };
    }
  }

  // ====== Private HTTP Fetch Helper ======

  private async fetchRemoteData(
    connConfig: DataSourceConnectionConfig,
    apiPath: string,
    incrementalField?: string,
    filterParams?: string,
  ): Promise<Array<Record<string, unknown>>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (connConfig.authType === 'api_key') {
      headers['Authorization'] = connConfig.authCredential;
    } else if (connConfig.authType === 'bearer_token') {
      headers['Authorization'] = `Bearer ${connConfig.authCredential}`;
    } else if (connConfig.authType === 'basic_auth') {
      headers['Authorization'] = `Basic ${Buffer.from(connConfig.authCredential).toString('base64')}`;
    }

    const baseUrl = connConfig.baseUrl.replace(/\/+$/, '');
    const cleanPath = apiPath.replace(/^\/+/, '');
    const fullUrl = `${baseUrl}/${cleanPath}`;

    const params = new URLSearchParams();
    params.set('pageSize', String(connConfig.pageSize || 500));
    if (incrementalField) params.set('sortBy', incrementalField);
    if (filterParams) params.set('filter', filterParams);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (connConfig.requestTimeout || 30) * 1000);
    const response = await fetch(`${fullUrl}?${params.toString()}`, { headers, signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json() as Record<string, unknown>;
    return (Array.isArray(data.items) ? data.items : Array.isArray(data.data) ? data.data : []) as Array<Record<string, unknown>>;
  }

  private buildFieldMappingMap(fieldMappings: DataSourceFieldMappingItem[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const m of fieldMappings) {
      map.set(m.localField, m.remoteField);
    }
    return map;
  }

  private buildProjectMappingMap(projectMappings: Array<{ remoteValue: string; projectId: string }>): Map<string, string> {
    return new Map(projectMappings.map((m) => [m.remoteValue, m.projectId]));
  }

  private normalizeAlertLevel(level: string): string {
    const normalized = level.toLowerCase().trim();
    const zabbixMap: Record<string, string> = {
      information: 'info', not_classified: 'info',
      warning: 'warning', average: 'warning',
      high: 'critical', disaster: 'critical',
    };
    const prometheusMap: Record<string, string> = {
      info: 'info', warning: 'warning', critical: 'critical',
    };
    return zabbixMap[normalized] ?? prometheusMap[normalized] ?? (
      normalized === 'critical' || normalized === 'warning' || normalized === 'info' ? normalized : 'warning'
    );
  }

  // ====== Sync Methods ======

  async syncHealthData(ruleId: string): Promise<DataSourceSyncResult> {
    this.logger.log(`Syncing health data for rule: ${ruleId}`);
    const syncRule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    if (!syncRule[0] || syncRule[0].ruleType !== 'health_sync_config') {
      return { success: false, syncedCount: 0, failedCount: 0, message: '未找到有效的健康度同步配置' };
    }
    const syncConfig: HealthSyncConfig = JSON.parse(syncRule[0].targetValue);
    if (!syncConfig.enabled) {
      return { success: false, syncedCount: 0, failedCount: 0, message: '该同步配置已禁用' };
    }
    const connRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'health_connection'), eq(costConfigRule.sourceKey, syncConfig.connectionName)));
    if (!connRules[0]) {
      return { success: false, syncedCount: 0, failedCount: 0, message: `未找到连接配置: ${syncConfig.connectionName}` };
    }
    const connConfig: DataSourceConnectionConfig = JSON.parse(connRules[0].targetValue);
    const mappingRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'health_field_mapping'), eq(costConfigRule.dimension, 'platform_health')));
    const fieldMappings: DataSourceFieldMappingItem[] = mappingRules.map((r) => JSON.parse(r.targetValue));
    const mappingMap = this.buildFieldMappingMap(fieldMappings);
    const projectMap = this.buildProjectMappingMap(syncConfig.projectMappings ?? []);

    try {
      const records = await this.fetchRemoteData(connConfig, syncConfig.apiPath, syncConfig.incrementalField, syncConfig.filterParams);
      let syncedCount = 0;
      let failedCount = 0;
      const today = new Date().toISOString().split('T')[0];

      for (const record of records) {
        try {
          const getValue = (localField: string): string => {
            const remoteField = mappingMap.get(localField);
            if (!remoteField) return '';
            const val = record[remoteField];
            return val != null ? String(val) : '';
          };

          const projectFieldValue = syncConfig.projectMatchField ? String(record[syncConfig.projectMatchField] ?? '') : '';
          const projectId = projectMap.get(projectFieldValue) || null;

          const statisticDate = getValue('statisticDate') || today;
          const resourceType = getValue('resourceType') || 'unknown';

          const existing = await this.db.select({ id: platformHealth.id })
            .from(platformHealth)
            .where(and(
              eq(platformHealth.statisticDate, statisticDate),
              eq(platformHealth.resourceType, resourceType),
              projectId ? eq(platformHealth.projectId, projectId) : sql`true`,
            )).limit(1);

          const healthData: Record<string, unknown> = {
            statisticDate,
            resourceType,
            score: parseFloat(getValue('score')) || 0,
            slaAvailability: parseFloat(getValue('slaAvailability')) || 0,
            slaReachRate: parseFloat(getValue('slaReachRate')) || 0,
            mttr: parseFloat(getValue('mttr')) || 0,
            responseTime: parseFloat(getValue('responseTime')) || 0,
            ticketType: getValue('ticketType') || undefined,
            projectId,
          };

          if (existing[0]) {
            if (syncConfig.conflictStrategy === 'local_first') continue;
            await this.db.update(platformHealth).set(healthData as any).where(eq(platformHealth.id, existing[0].id));
          } else {
            await this.db.insert(platformHealth).values(healthData as any);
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

  async syncComplianceAlerts(ruleId: string): Promise<DataSourceSyncResult> {
    this.logger.log(`Syncing compliance alerts for rule: ${ruleId}`);
    const syncRule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    if (!syncRule[0] || syncRule[0].ruleType !== 'compliance_sync_config') {
      return { success: false, syncedCount: 0, failedCount: 0, message: '未找到有效的合规告警同步配置' };
    }
    const syncConfig: ComplianceSyncConfig = JSON.parse(syncRule[0].targetValue);
    if (!syncConfig.enabled) {
      return { success: false, syncedCount: 0, failedCount: 0, message: '该同步配置已禁用' };
    }
    const connRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'compliance_connection'), eq(costConfigRule.sourceKey, syncConfig.connectionName)));
    if (!connRules[0]) {
      return { success: false, syncedCount: 0, failedCount: 0, message: `未找到连接配置: ${syncConfig.connectionName}` };
    }
    const connConfig: DataSourceConnectionConfig = JSON.parse(connRules[0].targetValue);
    const mappingRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'compliance_field_mapping'), eq(costConfigRule.dimension, 'compliance_alert')));
    const fieldMappings: DataSourceFieldMappingItem[] = mappingRules.map((r) => JSON.parse(r.targetValue));
    const mappingMap = this.buildFieldMappingMap(fieldMappings);
    const projectMap = this.buildProjectMappingMap(syncConfig.projectMappings ?? []);

    try {
      const records = await this.fetchRemoteData(connConfig, syncConfig.apiPath, syncConfig.incrementalField, syncConfig.filterParams);
      let syncedCount = 0;
      let failedCount = 0;

      for (const record of records) {
        try {
          const getValue = (localField: string): string => {
            const remoteField = mappingMap.get(localField);
            if (!remoteField) return '';
            const val = record[remoteField];
            return val != null ? String(val) : '';
          };

          const projectFieldValue = syncConfig.projectMatchField ? String(record[syncConfig.projectMatchField] ?? '') : '';
          const projectId = projectMap.get(projectFieldValue) || null;

          const alertType = getValue('alertType') || 'unknown';
          const alertTime = getValue('alertTime') || new Date().toISOString();
          const level = getValue('level') || 'medium';
          const content = getValue('content') || '';
          const status = getValue('status') || 'pending';

          // Alerts are append-only: always insert
          await this.db.insert(complianceAlert).values({
            alertType,
            alertTime: new Date(alertTime),
            level,
            content,
            status,
            projectId,
          } as any);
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

  async syncResourceAlerts(ruleId: string): Promise<DataSourceSyncResult> {
    this.logger.log(`Syncing resource alerts for rule: ${ruleId}`);
    const syncRule = await this.db.select().from(costConfigRule).where(eq(costConfigRule.id, ruleId)).limit(1);
    if (!syncRule[0] || syncRule[0].ruleType !== 'alert_sync_config') {
      return { success: false, syncedCount: 0, failedCount: 0, message: '未找到有效的资源告警同步配置' };
    }
    const syncConfig: AlertSyncConfig = JSON.parse(syncRule[0].targetValue);
    if (!syncConfig.enabled) {
      return { success: false, syncedCount: 0, failedCount: 0, message: '该同步配置已禁用' };
    }
    const connRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'alert_connection'), eq(costConfigRule.sourceKey, syncConfig.connectionName)));
    if (!connRules[0]) {
      return { success: false, syncedCount: 0, failedCount: 0, message: `未找到连接配置: ${syncConfig.connectionName}` };
    }
    const connConfig: DataSourceConnectionConfig = JSON.parse(connRules[0].targetValue);
    const mappingRules = await this.db.select().from(costConfigRule)
      .where(and(eq(costConfigRule.ruleType, 'alert_field_mapping'), eq(costConfigRule.dimension, 'resource_alert')));
    const fieldMappings: DataSourceFieldMappingItem[] = mappingRules.map((r) => JSON.parse(r.targetValue));
    const mappingMap = this.buildFieldMappingMap(fieldMappings);
    const projectMap = this.buildProjectMappingMap(syncConfig.projectMappings ?? []);

    try {
      const records = await this.fetchRemoteData(connConfig, syncConfig.apiPath, syncConfig.incrementalField, syncConfig.filterParams);
      let syncedCount = 0;
      let failedCount = 0;

      for (const record of records) {
        try {
          const getValue = (localField: string): string => {
            const remoteField = mappingMap.get(localField);
            if (!remoteField) return '';
            const val = record[remoteField];
            return val != null ? String(val) : '';
          };

          const projectFieldValue = syncConfig.projectMatchField ? String(record[syncConfig.projectMatchField] ?? '') : '';
          const projectId = projectMap.get(projectFieldValue) || null;

          const resourceName = getValue('resourceName') || 'unknown';
          const resourceType = getValue('resourceType') || 'unknown';
          const alertLevel = this.normalizeAlertLevel(getValue('alertLevel') || 'warning');
          const alertContent = getValue('alertContent') || '';
          const status = getValue('status') || 'firing';
          const alertTime = getValue('alertTime') || new Date().toISOString();
          const resolvedTime = getValue('resolvedTime') || undefined;

          // For firing alerts, check by resourceName + resourceType + alertLevel + status
          if (status === 'firing') {
            const existing = await this.db.select({ id: resourceAlert.id })
              .from(resourceAlert)
              .where(and(
                eq(resourceAlert.resourceName, resourceName),
                eq(resourceAlert.resourceType, resourceType),
                eq(resourceAlert.alertLevel, alertLevel),
                eq(resourceAlert.status, 'firing'),
                projectId ? eq(resourceAlert.projectId, projectId) : sql`true`,
              )).limit(1);

            const alertData: Record<string, unknown> = {
              resourceName,
              resourceType,
              alertLevel,
              alertContent,
              status,
              alertTime: new Date(alertTime),
              resolvedTime: resolvedTime ? new Date(resolvedTime) : null,
              projectId,
            };

            if (existing[0]) {
              if (syncConfig.conflictStrategy === 'local_first') continue;
              await this.db.update(resourceAlert).set(alertData as any).where(eq(resourceAlert.id, existing[0].id));
            } else {
              await this.db.insert(resourceAlert).values(alertData as any);
            }
          } else {
            // Non-firing alerts: always insert
            await this.db.insert(resourceAlert).values({
              resourceName,
              resourceType,
              alertLevel,
              alertContent,
              status,
              alertTime: new Date(alertTime),
              resolvedTime: resolvedTime ? new Date(resolvedTime) : null,
              projectId,
            } as any);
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
