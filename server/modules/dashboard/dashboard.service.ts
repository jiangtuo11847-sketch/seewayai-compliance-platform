import { Injectable, Logger } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, count, eq, desc, gte, sql as drizzleSql } from 'drizzle-orm';
import { project, complianceAlert, platformHealth, cloudCost, projectFinance, regulationUpdate, industryDynamic, resourceAlert, cloudAsset, hardwareAsset } from '@server/database/schema';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async getHealthScore(projectId?: string) {
    this.logger.log(`Getting health score, projectId: ${projectId ?? 'all'}`);

    const complianceCondition = projectId ? eq(complianceAlert.projectId, projectId) : undefined;
    const platformCondition = projectId ? eq(platformHealth.projectId, projectId) : undefined;
    const costCondition = projectId ? eq(cloudCost.projectId, projectId) : undefined;

    const alertTotalResult = await this.db
      .select({ count: count() })
      .from(complianceAlert)
      .where(complianceCondition);
    const alertTotal = Number(alertTotalResult[0]?.count ?? 0);

    const alertProcessedResult = await this.db
      .select({ count: count() })
      .from(complianceAlert)
      .where(complianceCondition ? and(complianceCondition, eq(complianceAlert.status, 'processed')) : eq(complianceAlert.status, 'processed'));
    const alertProcessed = Number(alertProcessedResult[0]?.count ?? 0);

    const complianceScore = alertTotal > 0
      ? Math.round((alertProcessed / alertTotal) * 100)
      : 100;

    const stabilityResult = await this.db
      .select({ avgScore: platformHealth.score })
      .from(platformHealth)
      .where(platformCondition);
    const stabilityScores = stabilityResult
      .map((r: { avgScore: number | null }) => r.avgScore)
      .filter((s: number | null): s is number => s != null);
    const platformAvgScore = stabilityScores.length > 0
      ? Math.round(stabilityScores.reduce((a: number, b: number) => a + b, 0) / stabilityScores.length)
      : 100;

    const resourceAlertCondition = projectId ? eq(resourceAlert.projectId, projectId) : undefined;
    const [criticalAlertResult, warningAlertResult, firingAlertResult] = await Promise.all([
      this.db
        .select({ count: count() })
        .from(resourceAlert)
        .where(resourceAlertCondition ? and(resourceAlertCondition, eq(resourceAlert.alertLevel, 'critical'), eq(resourceAlert.status, 'firing')) : and(eq(resourceAlert.alertLevel, 'critical'), eq(resourceAlert.status, 'firing'))),
      this.db
        .select({ count: count() })
        .from(resourceAlert)
        .where(resourceAlertCondition ? and(resourceAlertCondition, eq(resourceAlert.alertLevel, 'warning'), eq(resourceAlert.status, 'firing')) : and(eq(resourceAlert.alertLevel, 'warning'), eq(resourceAlert.status, 'firing'))),
      this.db
        .select({ count: count() })
        .from(resourceAlert)
        .where(resourceAlertCondition ? and(resourceAlertCondition, eq(resourceAlert.status, 'firing')) : eq(resourceAlert.status, 'firing')),
    ]);
    const criticalAlerts = Number(criticalAlertResult[0]?.count ?? 0);
    const warningAlerts = Number(warningAlertResult[0]?.count ?? 0);
    const firingAlerts = Number(firingAlertResult[0]?.count ?? 0);
    const nonCriticalFiringAlerts = Math.max(0, firingAlerts - criticalAlerts - warningAlerts);
    const stabilityScore = Math.max(
      0,
      Math.min(100, Math.round(platformAvgScore - criticalAlerts * 20 - warningAlerts * 8 - nonCriticalFiringAlerts * 4)),
    );

    const costTotalResult = await this.db
      .select({
        count: count(),
        totalAmount: drizzleSql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
      })
      .from(cloudCost)
      .where(costCondition);
    const costTotal = Number(costTotalResult[0]?.count ?? 0);
    const costTotalAmount = Number(costTotalResult[0]?.totalAmount ?? 0);

    let costAnomalyCount = 0;
    let costAnomalyAmount = 0;
    if (costTotal > 0) {
      const costAnomalyResult = await this.db
        .select({
          count: count(),
          totalAmount: drizzleSql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
        })
        .from(cloudCost)
        .where(costCondition ? and(costCondition, eq(cloudCost.isAnomaly, true)) : eq(cloudCost.isAnomaly, true));
      costAnomalyCount = Number(costAnomalyResult[0]?.count ?? 0);
      costAnomalyAmount = Number(costAnomalyResult[0]?.totalAmount ?? 0);
    }

    const costScore = costTotalAmount > 0
      ? Math.round(Math.max(0, ((costTotalAmount - costAnomalyAmount) / costTotalAmount) * 100))
      : 100;

    const financeCondition = projectId ? eq(projectFinance.projectId, projectId) : undefined;

    const financeRecords = await this.db
      .select()
      .from(projectFinance)
      .where(financeCondition);

    const hasProjectBusinessData = alertTotal > 0
      || stabilityScores.length > 0
      || criticalAlerts > 0
      || warningAlerts > 0
      || firingAlerts > 0
      || costTotal > 0
      || financeRecords.length > 0;

    if (projectId && !hasProjectBusinessData) {
      return {
        totalScore: 100,
        complianceScore: 100,
        stabilityScore: 100,
        costScore: 100,
        financeScore: 100,
        riskScore: 100,
      };
    }

    let overdueNodes = 0;
    let totalFinanceNodes = 0;
    let totalBudgetHours = 0;
    let totalRemainingHours = 0;
    let deviationPenalty = 0;

    for (const record of financeRecords) {
      if (record.financeType === 'receipt' || record.financeType === 'payment') {
        const actualProgress = record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string }> } | null;
        const nodes = actualProgress?.nodes ?? [];
        const now = new Date();
        for (const node of nodes) {
          totalFinanceNodes++;
          if (node.status === 'delayed' || (node.status === 'pending' && node.date && new Date(node.date) < now)) {
            overdueNodes++;
          }
        }
      }
      if (record.financeType === 'manhour') {
        totalBudgetHours += record.plannedHours ?? 0;
        totalRemainingHours += Math.max(0, (record.plannedHours ?? 0) - (record.actualHours ?? 0));
      }
      const rawDeviation = Math.abs(record.deviationRate ?? 0);
      const normalizedDeviation = rawDeviation > 1 ? rawDeviation / 100 : rawDeviation;
      if (normalizedDeviation > 0.2) {
        deviationPenalty += Math.min(25, (normalizedDeviation - 0.2) * 100);
      }
    }

    const overdueRate = totalFinanceNodes > 0 ? overdueNodes / totalFinanceNodes : 0;
    const burnRate = totalBudgetHours > 0 ? (totalBudgetHours - totalRemainingHours) / totalBudgetHours : 0;
    const financeScore = Math.round(
      Math.max(0, Math.min(100, 100 - overdueRate * 60 - (burnRate > 0.9 ? (burnRate - 0.9) * 200 : 0) - deviationPenalty))
    );

    const riskScore = Math.round(
      Math.max(0, Math.min(100,
        100
        - (alertTotal - alertProcessed) * 5
        - costAnomalyCount * 10
        - overdueNodes * 8
      )),
    );

    const totalScore = Math.round(
      complianceScore * 0.3 + stabilityScore * 0.25 + costScore * 0.2 + financeScore * 0.25,
    );

    return { totalScore, complianceScore, stabilityScore, costScore, financeScore, riskScore };
  }

  async getCoreMetrics(projectId?: string) {
    this.logger.log(`Getting core metrics, projectId: ${projectId ?? 'all'}`);

    const projectCondition = projectId ? eq(project.id, projectId) : undefined;
    const alertCondition = projectId ? eq(complianceAlert.projectId, projectId) : undefined;
    const costCondition = projectId ? eq(cloudCost.projectId, projectId) : undefined;

    const projectResult = await this.db
      .select({ count: count() })
      .from(project)
      .where(projectCondition);
    const totalProjects = Number(projectResult[0]?.count ?? 0);

    const alertResult = await this.db
      .select({ count: count() })
      .from(complianceAlert)
      .where(alertCondition ? and(alertCondition, eq(complianceAlert.status, 'pending')) : eq(complianceAlert.status, 'pending'));
    const alertCount = Number(alertResult[0]?.count ?? 0);

    const costAnomalyResult = await this.db
      .select({ count: count() })
      .from(cloudCost)
      .where(costCondition ? and(costCondition, eq(cloudCost.isAnomaly, true)) : eq(cloudCost.isAnomaly, true));
    const costAnomalyCount = Number(costAnomalyResult[0]?.count ?? 0);

    const pendingTicketCount = 0;

    const financeCondition = projectId ? eq(projectFinance.projectId, projectId) : undefined;
    const financeRecords = await this.db.select().from(projectFinance).where(financeCondition);
    let overdueNodes = 0;
    let burnoutCount = 0;
    for (const record of financeRecords) {
      if (record.financeType === 'receipt' || record.financeType === 'payment') {
        const actualProgress = record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string }> } | null;
        const nodes = actualProgress?.nodes ?? [];
        const now = new Date();
        for (const node of nodes) {
          if (node.status === 'delayed' || (node.status === 'pending' && node.date && new Date(node.date) < now)) {
            overdueNodes++;
          }
        }
      }
      if (record.financeType === 'manhour') {
        const planned = record.plannedHours ?? 0;
        const actual = record.actualHours ?? 0;
        if (planned > 0 && (planned - Math.max(0, planned - actual)) / planned > 0.9) {
          burnoutCount++;
        }
      }
    }
    const financeAnomalyCount = overdueNodes + burnoutCount;

    return { totalProjects, alertCount, costAnomalyCount, pendingTicketCount, financeAnomalyCount };
  }

  async getProjectStatusDistribution(projectId?: string) {
    this.logger.log(`Getting project status distribution, projectId: ${projectId ?? 'all'}`);

    const condition = projectId ? eq(project.id, projectId) : undefined;

    const allProjects = await this.db
      .select({ status: project.status, projectName: project.projectName })
      .from(project)
      .where(condition);

    const grouped = new Map<string, string[]>();
    for (const p of allProjects) {
      const s = p.status ?? 'unknown';
      if (!grouped.has(s)) grouped.set(s, []);
      grouped.get(s)!.push(p.projectName);
    }

    return Array.from(grouped.entries()).map(([status, names]) => ({
      status,
      count: names.length,
      projectNames: names,
    }));
  }

  async getProjectHealthList(projectId?: string) {
    this.logger.log(`Getting project health list, projectId: ${projectId ?? 'all'}`);

    if (projectId) {
      const projectRow = await this.db
        .select({ id: project.id, projectCode: project.projectCode, projectName: project.projectName, status: project.status })
        .from(project)
        .where(eq(project.id, projectId));
      if (projectRow.length === 0) return [];
      const score = await this.getHealthScore(projectId);
      return [{
        projectId: projectRow[0].id,
        projectName: projectRow[0].projectName,
        projectCode: projectRow[0].projectCode,
        status: projectRow[0].status ?? 'unknown',
        healthScore: score.totalScore,
      }];
    }

    const projects = await this.db
      .select({ id: project.id, projectCode: project.projectCode, projectName: project.projectName, status: project.status })
      .from(project)
      .orderBy(project.projectName);

    const list = await Promise.all(
      projects.map(async (p: { id: string; projectCode: string; projectName: string; status: string | null }) => {
        const score = await this.getHealthScore(p.id);
        return {
          projectId: p.id,
          projectName: p.projectName,
          projectCode: p.projectCode,
          status: p.status ?? 'unknown',
          healthScore: score.totalScore,
        };
      }),
    );

    return list;
  }

  async getRegulationUpdates(limit: number = 6) {
    this.logger.log(`Getting latest ${limit} regulation updates`);

    const rows = await this.db
      .select()
      .from(regulationUpdate)
      .orderBy(desc(regulationUpdate.publishDate))
      .limit(limit);

    return rows.map((r: typeof regulationUpdate.$inferSelect) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      summary: r.summary ?? '',
      sourceUrl: r.sourceUrl ?? '',
      publishDate: r.publishDate ?? '',
      status: r.status ?? 'active',
    }));
  }

  async getLatestDynamics(limit: number = 8) {
    this.logger.log(`Getting latest ${limit} regulation dynamics`);
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 6);

    const rows = await this.db
      .select({
        id: regulationUpdate.id,
        title: regulationUpdate.title,
        category: regulationUpdate.category,
        publishDate: regulationUpdate.publishDate,
        status: regulationUpdate.status,
        sourceUrl: regulationUpdate.sourceUrl,
      })
      .from(regulationUpdate)
      .where(gte(regulationUpdate.publishDate, cutoff.toISOString().slice(0, 10)))
      .orderBy(desc(regulationUpdate.publishDate))
      .limit(limit);

    return rows.map((r: { id: string; title: string; category: string; publishDate: string | null; status: string | null; sourceUrl: string | null }) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      publishDate: r.publishDate ?? '',
      status: r.status ?? 'active',
      sourceUrl: r.sourceUrl ?? '',
    }));
  }

  async getIndustryDynamics(limit: number = 6) {
    this.logger.log(`Getting latest ${limit} industry dynamics`);

    const allRows = await this.db
      .select()
      .from(industryDynamic)
      .orderBy(desc(industryDynamic.publishDate));

    const typeOrder = ['warning_case', 'regulatory_update', 'tech_innovation', 'industry_news'] as const;
    const seenIds = new Set<string>();
    const result: typeof industryDynamic.$inferSelect[] = [];

    for (const t of typeOrder) {
      const row = allRows.find((r: typeof industryDynamic.$inferSelect) => r.dynamicType === t && !seenIds.has(r.id));
      if (row) {
        result.push(row);
        seenIds.add(row.id);
      }
    }

    for (const row of allRows) {
      if (result.length >= limit) break;
      if (!seenIds.has(row.id)) {
        result.push(row);
        seenIds.add(row.id);
      }
    }

    return result.map((r: typeof industryDynamic.$inferSelect) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      dynamicType: r.dynamicType,
      summary: r.summary ?? '',
      sourceUrl: r.sourceUrl ?? '',
      publishDate: r.publishDate ?? '',
      status: r.status ?? 'active',
    }));
  }

  private daysUntil(value: unknown) {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) return null;
    return Math.ceil((date.getTime() - Date.now()) / 86400000);
  }

  private isExpiring(value: unknown, days = 60) {
    const left = this.daysUntil(value);
    return left !== null && left >= 0 && left <= days;
  }

  private hasOwner(row: { owner?: unknown; maintainer?: unknown }) {
    const owner = row.maintainer ?? row.owner;
    if (!owner) return false;
    if (typeof owner === 'string') return owner.trim().length > 0;
    if (typeof owner === 'object') {
      const user = owner as { user_id?: string; name?: string };
      return Boolean(user.user_id || user.name);
    }
    return true;
  }

  private severity(value: number, warning: number, critical: number): 'normal' | 'warning' | 'critical' {
    if (value >= critical) return 'critical';
    if (value >= warning) return 'warning';
    return 'normal';
  }

  private formatAmount(value: number) {
    if (Math.abs(value) >= 10000) return `${(value / 10000).toFixed(1)}万`;
    return `${Math.round(value)}`;
  }

  async getManagementInsights(projectId?: string) {
    this.logger.log(`Getting management insights, projectId: ${projectId ?? 'all'}`);
    const projectCondition = projectId ? eq(project.id, projectId) : undefined;
    const scopedProjects = await this.db
      .select({ id: project.id, projectCode: project.projectCode, projectName: project.projectName, status: project.status })
      .from(project)
      .where(projectCondition)
      .orderBy(project.projectName);

    const projectIds = new Set(scopedProjects.map((item) => item.id));
    const projectName = (id?: string | null) => scopedProjects.find((item) => item.id === id)?.projectName ?? '未归属项目';
    const projectCode = (id?: string | null) => scopedProjects.find((item) => item.id === id)?.projectCode ?? '-';

    const scoped = <T extends { projectId?: string | null }>(rows: T[]) => {
      if (!projectId) return rows.filter((row) => !row.projectId || projectIds.has(row.projectId));
      return rows.filter((row) => row.projectId === projectId);
    };

    const [
      complianceRowsAll,
      resourceRowsAll,
      costRowsAll,
      financeRowsAll,
      cloudAssetRowsAll,
      hardwareRowsAll,
      healthRowsAll,
      projectHealthList,
    ] = await Promise.all([
      this.db.select().from(complianceAlert),
      this.db.select().from(resourceAlert),
      this.db.select().from(cloudCost),
      this.db.select().from(projectFinance),
      this.db.select().from(cloudAsset),
      this.db.select().from(hardwareAsset),
      this.db.select().from(platformHealth),
      this.getProjectHealthList(projectId),
    ]);

    const complianceRows = scoped(complianceRowsAll);
    const resourceRows = scoped(resourceRowsAll);
    const costRows = scoped(costRowsAll);
    const financeRows = scoped(financeRowsAll);
    const cloudAssetRows = scoped(cloudAssetRowsAll);
    const hardwareRows = scoped(hardwareRowsAll);
    const healthRows = scoped(healthRowsAll);

    const now = new Date();
    let overdueFinance = 0;
    let deviationFinance = 0;
    for (const record of financeRows) {
      const deviation = Math.abs(record.deviationRate ?? 0);
      if ((deviation > 1 ? deviation / 100 : deviation) > 0.2) deviationFinance++;
      const progress = record.actualProgress as { nodes?: Array<{ date?: string; status?: string }> } | null;
      for (const node of progress?.nodes ?? []) {
        if (node.status === 'delayed' || (node.status === 'pending' && node.date && new Date(node.date) < now)) overdueFinance++;
      }
    }

    const anomalyCostRows = costRows.filter((row) => row.isAnomaly);
    const anomalyAmount = anomalyCostRows.reduce((sum, row) => sum + Number(row.totalCost ?? row.amount ?? 0), 0);
    const totalCost = costRows.reduce((sum, row) => sum + Number(row.totalCost ?? row.amount ?? 0), 0);
    const costByProduct = new Map<string, number>();
    for (const row of anomalyCostRows) {
      const key = row.productName || row.productCode || row.resourceType || '未识别产品';
      costByProduct.set(key, (costByProduct.get(key) ?? 0) + Number(row.totalCost ?? row.amount ?? 0));
    }
    const topCostProduct = [...costByProduct.entries()].sort((a, b) => b[1] - a[1])[0];

    const allAssets = [...cloudAssetRows, ...hardwareRows];
    const orphanAssets = allAssets.filter((row) => !this.hasOwner(row) || !row.projectId).length;
    const sensitiveAssets = allAssets.filter((row) => Boolean(row.isSensitive)).length;
    const expiringAssets = allAssets.filter((row) => this.isExpiring(row.contractExpireDate) || this.isExpiring(row.certificateExpireDate) || this.isExpiring(row.licenseExpireDate) || this.isExpiring(row.maintenanceExpireDate)).length;
    const highRiskAssets = allAssets.filter((row) => ['high', 'critical'].includes(String(row.riskLevel ?? ''))).length;

    const firingResourceRows = resourceRows.filter((row) => row.status === 'firing');
    const firingAlerts = firingResourceRows.length;
    const criticalAlerts = firingResourceRows.filter((row) => row.alertLevel === 'critical').length;
    const warningAlerts = firingResourceRows.filter((row) => row.alertLevel === 'warning').length;
    const slaRows = healthRows.filter((row) => Number(row.slaReachRate ?? 0) > 0);
    const avgSla = slaRows.length ? slaRows.reduce((sum, row) => sum + Number(row.slaReachRate ?? 0), 0) / slaRows.length : 100;
    const avgMttr = healthRows.length ? healthRows.reduce((sum, row) => sum + Number(row.mttr ?? 0), 0) / healthRows.length : 0;
    const operationPressure = Math.min(
      100,
      Math.round(
        criticalAlerts * 30
        + warningAlerts * 12
        + Math.max(0, firingAlerts - criticalAlerts - warningAlerts) * 6
        + Math.max(0, 99 - avgSla) * 2
        + Math.max(0, avgMttr - 30) / 3,
      ),
    );

    const pendingCompliance = complianceRows.filter((row) => row.status !== 'processed').length;
    const criticalCompliance = complianceRows.filter((row) => ['high', 'critical'].includes(String(row.level ?? '')) && row.status !== 'processed').length;
    const weakestProject = [...projectHealthList].sort((a, b) => a.healthScore - b.healthScore)[0];
    const costFocusProjectId = anomalyCostRows.find((row) => row.projectId)?.projectId ?? weakestProject?.projectId ?? projectId;
    const assetFocusProjectId = allAssets.find((row) => row.projectId && (!this.hasOwner(row) || Boolean(row.isSensitive) || ['high', 'critical'].includes(String(row.riskLevel ?? '')) || this.isExpiring(row.contractExpireDate) || this.isExpiring(row.certificateExpireDate) || this.isExpiring(row.licenseExpireDate) || this.isExpiring(row.maintenanceExpireDate)))?.projectId ?? weakestProject?.projectId ?? projectId;
    const operationFocusProjectId = resourceRows.find((row) => row.projectId && (row.status === 'firing' || row.alertLevel === 'critical'))?.projectId ?? weakestProject?.projectId ?? projectId;
    const financeFocusProjectId = financeRows.find((row) => row.projectId && Math.abs(row.deviationRate ?? 0) > 0.2)?.projectId ?? weakestProject?.projectId ?? projectId;
    const projectQuery = (id?: string | null) => id ? `projectId=${encodeURIComponent(id)}` : '';
    const appendQuery = (path: string, params: string[]) => {
      const query = params.filter(Boolean).join('&');
      return query ? `${path}?${query}` : path;
    };

    const cards = [
      {
        id: 'weakest-project',
        domain: 'compliance' as const,
        severity: weakestProject && weakestProject.healthScore < 60 ? 'critical' as const : weakestProject && weakestProject.healthScore < 80 ? 'warning' as const : 'normal' as const,
        title: '最需关注项目',
        metric: weakestProject ? String(weakestProject.healthScore) : '-',
        unit: '分',
        summary: weakestProject ? weakestProject.projectName : '暂无项目风险',
        evidence: weakestProject ? `综合健康度最低，当前状态 ${weakestProject.status}` : '当前范围内没有项目数据',
        action: '查看项目画像并定位拖累维度',
        to: weakestProject ? `/projects?id=${weakestProject.projectId}` : '/projects',
      },
      {
        id: 'cost-exposure',
        domain: 'cloudCost' as const,
        severity: this.severity(anomalyAmount, Math.max(totalCost * 0.05, 10000), Math.max(totalCost * 0.12, 50000)),
        title: '成本异常暴露',
        metric: this.formatAmount(anomalyAmount),
        unit: '元',
        summary: topCostProduct ? `${topCostProduct[0]} 是主要异常来源` : '暂无成本异常',
        evidence: totalCost > 0 ? `异常金额占总成本 ${((anomalyAmount / totalCost) * 100).toFixed(1)}%` : '当前范围内没有云账单',
        action: '下钻成本洞察定位账号、产品和用量原因',
        to: appendQuery('/cloud-cost/bill', [projectQuery(costFocusProjectId), 'anomaly=true']),
      },
      {
        id: 'asset-governance',
        domain: 'assets' as const,
        severity: this.severity(orphanAssets + expiringAssets + highRiskAssets, 3, 8),
        title: '资产治理缺口',
        metric: String(orphanAssets + expiringAssets + highRiskAssets),
        unit: '项',
        summary: `${orphanAssets} 个归属缺口，${expiringAssets} 个临期，${highRiskAssets} 个高风险`,
        evidence: sensitiveAssets > 0 ? `${sensitiveAssets} 个敏感资产需要纳入重点巡检` : '未发现敏感资产标记',
        action: '进入资产管理处理归属、临期和敏感资产',
        to: appendQuery('/compliance-assets', [projectQuery(assetFocusProjectId), 'assetType=cloud', expiringAssets > 0 ? 'issue=expiringCommercials&issueLabel=%E4%B8%B4%E6%9C%9F%E5%90%88%E5%90%8C%E8%AF%81%E7%85%A7' : 'issue=orphanAssets&issueLabel=%E5%BD%92%E5%B1%9E%E7%BC%BA%E5%8F%A3']),
      },
      {
        id: 'operation-pressure',
        domain: 'operation' as const,
        severity: this.severity(operationPressure, 30, 60),
        title: '运维恢复压力',
        metric: `${operationPressure}%`,
        unit: '压力',
        summary: `${firingAlerts} 个告警中，${criticalAlerts} 个严重告警`,
        evidence: `SLA ${Math.round(avgSla)}%，平均 MTTR ${Math.round(avgMttr)} 分钟`,
        action: '优先处理严重告警和 SLA 拖累类型',
        to: appendQuery('/operation', [projectQuery(operationFocusProjectId), 'alertLevel=critical', 'alertStatus=firing']),
      },
    ];

    const actions = [
      {
        id: 'action-finance',
        severity: this.severity(overdueFinance + deviationFinance, 1, 4),
        domain: 'finance' as const,
        title: '财务节点需要复核',
        projectName: financeFocusProjectId ? projectName(financeFocusProjectId) : '全部项目',
        count: overdueFinance + deviationFinance,
        reason: `${overdueFinance} 个逾期节点，${deviationFinance} 条偏离超阈值`,
        nextStep: '确认回款/付款计划和人力燃尽是否需要调整',
        to: financeFocusProjectId ? `/projects?id=${financeFocusProjectId}&focus=finance` : '/projects?focus=finance',
      },
      {
        id: 'action-assets',
        severity: this.severity(orphanAssets + expiringAssets, 2, 6),
        domain: 'assets' as const,
        title: '资产台账需要补齐',
        projectName: assetFocusProjectId ? projectName(assetFocusProjectId) : '全部项目',
        count: orphanAssets + expiringAssets,
        reason: `${orphanAssets} 个缺少归属，${expiringAssets} 个合同/证照/维保临期`,
        nextStep: '补负责人、供应商和到期信息，避免告警无法闭环',
        to: appendQuery('/compliance-assets', [projectQuery(assetFocusProjectId), 'assetType=cloud', 'issue=orphanAssets', 'issueLabel=%E5%BD%92%E5%B1%9E%E7%BC%BA%E5%8F%A3']),
      },
      {
        id: 'action-cost',
        severity: this.severity(anomalyCostRows.length, 1, 5),
        domain: 'cloudCost' as const,
        title: '成本异常需要归因',
        projectName: costFocusProjectId ? projectName(costFocusProjectId) : '全部项目',
        count: anomalyCostRows.length,
        reason: topCostProduct ? `主要集中在 ${topCostProduct[0]}` : '暂无异常账单',
        nextStep: '按账号、产品、用量项拆解环比变化',
        to: appendQuery('/cloud-cost/bill', [projectQuery(costFocusProjectId), 'anomaly=true']),
      },
      {
        id: 'action-operation',
        severity: this.severity(criticalAlerts + pendingCompliance, 2, 6),
        domain: 'operation' as const,
        title: '告警闭环需要推进',
        projectName: operationFocusProjectId ? projectName(operationFocusProjectId) : '全部项目',
        count: criticalAlerts + pendingCompliance,
        reason: `${criticalAlerts} 个严重资源告警，${pendingCompliance} 个待处理合规告警`,
        nextStep: '先处理严重告警，再回填处理结论',
        to: appendQuery('/operation', [projectQuery(operationFocusProjectId), 'alertLevel=critical', 'alertStatus=firing']),
      },
    ].filter((item) => item.count > 0).sort((a, b) => {
      const rank = { critical: 3, warning: 2, normal: 1 };
      return rank[b.severity] - rank[a.severity] || b.count - a.count;
    });

    const projectRisks = await Promise.all(scopedProjects.map(async (item) => {
      const health = projectHealthList.find((row) => row.projectId === item.id)?.healthScore ?? (await this.getHealthScore(item.id)).totalScore;
      const financeRisk = financeRows.filter((row) => row.projectId === item.id).reduce((sum, row) => sum + (Math.abs(row.deviationRate ?? 0) > 0.2 ? 1 : 0), 0);
      const assetRisk = allAssets.filter((row) => row.projectId === item.id && (!this.hasOwner(row) || Boolean(row.isSensitive) || ['high', 'critical'].includes(String(row.riskLevel ?? '')) || this.isExpiring(row.contractExpireDate) || this.isExpiring(row.certificateExpireDate) || this.isExpiring(row.licenseExpireDate) || this.isExpiring(row.maintenanceExpireDate))).length;
      const projectCostRisk = anomalyCostRows.filter((row) => row.projectId === item.id).length;
      const operationRisk = resourceRows.filter((row) => row.projectId === item.id && (row.status === 'firing' || row.alertLevel === 'critical')).length;
      const complianceRisk = complianceRows.filter((row) => row.projectId === item.id && row.status !== 'processed').length;
      const reasonEntries = [
        ['资产', assetRisk],
        ['运维', operationRisk],
        ['合规', complianceRisk],
        ['成本', projectCostRisk],
        ['财务', financeRisk],
      ].sort((a, b) => Number(b[1]) - Number(a[1]));
      return {
        projectId: item.id,
        projectName: item.projectName,
        projectCode: item.projectCode,
        healthScore: health,
        financeRisk,
        assetRisk,
        costRisk: projectCostRisk,
        operationRisk,
        complianceRisk,
        topReason: Number(reasonEntries[0]?.[1] ?? 0) > 0 ? `${reasonEntries[0][0]}风险最高` : '暂无突出风险',
      };
    }));

    const domainSignals = [
      { domain: 'finance' as const, label: '财务偏离', severity: this.severity(overdueFinance + deviationFinance, 1, 4), value: overdueFinance + deviationFinance, unit: '项', action: '处理逾期和偏离节点', to: financeFocusProjectId ? `/projects?id=${financeFocusProjectId}&focus=finance` : '/projects?focus=finance' },
      { domain: 'assets' as const, label: '资产治理', severity: this.severity(orphanAssets + expiringAssets + highRiskAssets, 3, 8), value: orphanAssets + expiringAssets + highRiskAssets, unit: '项', action: '补齐归属与到期信息', to: appendQuery('/compliance-assets', [projectQuery(assetFocusProjectId), 'assetType=cloud', 'issue=riskAssets', 'issueLabel=%E9%A3%8E%E9%99%A9%E8%B5%84%E4%BA%A7']) },
      { domain: 'cloudCost' as const, label: '成本异常', severity: this.severity(anomalyCostRows.length, 1, 5), value: anomalyCostRows.length, unit: '条', action: '拆解账号和产品驱动', to: appendQuery('/cloud-cost/bill', [projectQuery(costFocusProjectId), 'anomaly=true']) },
      { domain: 'operation' as const, label: '运维告警', severity: this.severity(firingAlerts + criticalAlerts, 2, 6), value: firingAlerts + criticalAlerts, unit: '个', action: '处理严重和告警中事件', to: appendQuery('/operation', [projectQuery(operationFocusProjectId), 'alertLevel=critical', 'alertStatus=firing']) },
      { domain: 'compliance' as const, label: '合规闭环', severity: this.severity(pendingCompliance + criticalCompliance, 2, 6), value: pendingCompliance + criticalCompliance, unit: '个', action: '关闭待处理合规告警', to: appendQuery('/operation', [projectQuery(operationFocusProjectId)]) },
    ];

    return {
      cards,
      actions,
      projectRisks: projectRisks.sort((a, b) => a.healthScore - b.healthScore).slice(0, projectId ? 1 : 8),
      domainSignals,
    };
  }

  async getOverview(projectId?: string) {
    this.logger.log(`Getting dashboard overview, projectId: ${projectId ?? 'all'}`);

    const [healthScore, coreMetrics, projectStatusDistribution, projectHealthList, regulationUpdates, latestDynamics, industryDynamics, managementInsights] = await Promise.all([
      this.getHealthScore(projectId),
      this.getCoreMetrics(projectId),
      this.getProjectStatusDistribution(projectId),
      this.getProjectHealthList(projectId),
      this.getRegulationUpdates(),
      this.getLatestDynamics(),
      this.getIndustryDynamics(),
      this.getManagementInsights(projectId),
    ]);

    return {
      healthScore,
      coreMetrics,
      projectStatusDistribution,
      projectHealthList,
      regulationUpdates,
      latestDynamics,
      industryDynamics,
      managementInsights,
    };
  }
}
