import { Injectable, Logger, Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase, FileService } from '@lark-apaas/fullstack-nestjs-core';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import { CloudApiService } from './cloud-api.service';
import { cloudCost, cloudAsset, costConfigRule, costOptimization, resourceUtilization } from '@server/database/schema';
import { REDACTED_VALUE, safeStringify } from '@server/common/utils/redact';
import { mergeRedactedConfigDescription, redactConfigDescription } from '@server/common/utils/config-description';
import { filterConfigRowsByProject } from '@server/common/utils/config-project-scope';
import { eq, and, count, sql, desc, asc, gte, lte } from 'drizzle-orm';
import * as XLSX from 'xlsx-js-style';
import type {
  CostSummaryResponse,
  CostTrendDriverBreakdown,
  CostTrendDriver,
  CostTrendInsight,
  CostOptimizationListResponse,
  CostOptimizationItem,
  AttributionItem,
  CostBillListResponse,
  CostBillItem,
  CostConfigRule,
  CostConfigRuleListResponse,
  OptimizationCloudApiConfig,
  CloudApiTestResult,
  OptimizationSyncResult,
  ResourceUtilizationResponse,
} from '@shared/api.interface';

type ExportBillRow = {
  id: string;
  accountId: string | null;
  resourceType: string | null;
  costDate: string;
  amount: number | null;
  belongCompany: string | null;
  costCenter: string | null;
  owner: string | null;
  isAnomaly: boolean | null;
  anomalyRate: number | null;
  suggest: string | null;
  invoiceId: string | null;
  payerAccountId: string | null;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  recordType: string | null;
  productCode: string | null;
  productName: string | null;
  usageType: string | null;
  itemDescription: string | null;
  usageQuantity: number | null;
  costBeforeTax: number | null;
  credits: number | null;
  taxAmount: number | null;
  taxType: string | null;
  totalCost: number | null;
  currencyCode: string | null;
  anomalyStatus: string | null;
};

@Injectable()
export class CloudCostService {
  private readonly logger = new Logger(CloudCostService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject() private readonly capabilityService: CapabilityService,
    @Inject() private readonly fileService: FileService,
    @Inject() private readonly cloudApiService: CloudApiService,
  ) {}

  private buildCostMonthConditions(startDate?: string, endDate?: string) {
    const conditions = [];
    const costMonth = sql<string>`substring(${cloudCost.costDate}, 1, 7)`;
    if (startDate) conditions.push(sql`${costMonth} >= ${startDate.slice(0, 7)}`);
    if (endDate) conditions.push(sql`${costMonth} <= ${endDate.slice(0, 7)}`);
    return conditions;
  }

  private normalizeCostMonth(value?: string | Date | null) {
    if (!value) return '';
    if (value instanceof Date) {
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
    }
    const match = String(value).match(/^(\d{4})-(\d{2})/);
    return match ? `${match[1]}-${match[2]}` : String(value).slice(0, 7);
  }

  private isCostDateInRange(costDate: string | Date, startDate?: string, endDate?: string) {
    const costMonth = this.normalizeCostMonth(costDate);
    const startMonth = this.normalizeCostMonth(startDate);
    const endMonth = this.normalizeCostMonth(endDate);
    if (startMonth && costMonth < startMonth) return false;
    if (endMonth && costMonth > endMonth) return false;
    return true;
  }

  private formatAmountText(amount: number) {
    const abs = Math.abs(amount);
    if (abs >= 10000) return `${(amount / 10000).toFixed(2)}万`;
    return amount.toFixed(2);
  }

  private buildPreviousMonthRange(startDate: string, endDate: string) {
    const startMonth = this.normalizeCostMonth(startDate);
    const endMonth = this.normalizeCostMonth(endDate);
    const parseMonth = (month: string) => {
      const [year, monthValue] = month.split('-').map(Number);
      return year * 12 + monthValue - 1;
    };
    const formatMonth = (index: number) => {
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      return `${year}-${String(month).padStart(2, '0')}`;
    };
    const startIndex = parseMonth(startMonth);
    const endIndex = parseMonth(endMonth);
    const monthCount = Math.max(1, endIndex - startIndex + 1);
    return {
      startDate: `${formatMonth(startIndex - monthCount)}-01`,
      endDate: `${formatMonth(endIndex - monthCount)}-31`,
    };
  }

  private getDemoCostRows(projectId?: string) {
    const rows = [
      ['11111111-1111-4111-8111-111111111111', '10001', '生产账号', 'ecs', 'AmazonEC2', 'Elastic Compute Cloud', '四维图新', 'OPS', 'local-admin', 13280, false],
      ['22222222-2222-4222-8222-222222222222', '10002', '成本账号', 'rds', 'AmazonRDS', 'Relational Database Service', '四维图新', 'FIN', 'fin-user', 22600, true],
      ['33333333-3333-4333-8333-333333333333', '10003', '资产账号', 'kubernetes', 'AmazonEKS', 'Elastic Kubernetes Service', '四维图新', 'ASSET', 'asset-owner', 15800, true],
      ['44444444-4444-4444-8444-444444444444', '10004', '数据账号', 'rds', 'AmazonRDS', 'Relational Database Service', '四维图新', 'DATA', 'ops-maintainer', 18150, false],
      ['55555555-5555-4555-8555-555555555555', '20002', '财务归档账号', 'object_storage', 'VolcengineTOS', '对象存储 TOS', '四维图新', 'FIN', 'fin-user', 7100, false],
      ['66666666-6666-4666-8666-666666666666', '10005', '架构优化账号', 'ecs', 'AmazonEC2', 'Elastic Compute Cloud', '四维图新', 'ARCH', 'asset-owner', 13200, true],
    ] as const;
    const now = new Date();
    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
    return rows
      .filter(([rowProjectId]) => !projectId || rowProjectId === projectId)
      .flatMap(([rowProjectId, accountId, accountName, resourceType, productCode, productName, belongCompany, costCenter, owner, amount, isAnomaly], index) => [
        {
          id: `demo-cost-${index + 1}`,
          projectId: rowProjectId,
          accountId,
          resourceType,
          costDate: thisMonth,
          amount,
          belongCompany,
          costCenter,
          owner,
          isAnomaly,
          invoiceId: `DEMO-${thisMonth}-${String(index + 1).padStart(3, '0')}`,
          payerAccountId: accountId.startsWith('2') ? 'payer-volc' : 'payer-aws',
          linkedAccountId: accountId,
          linkedAccountName: accountName,
          recordType: 'LinkedLineItem',
          productCode,
          productName,
          usageType: 'Usage',
          itemDescription: `${productName} 演示账单`,
          usageQuantity: 720,
          costBeforeTax: amount,
          credits: 0,
          taxAmount: 0,
          taxType: 'none',
          totalCost: amount,
          currencyCode: 'CNY',
        },
        {
          id: `demo-cost-prev-${index + 1}`,
          projectId: rowProjectId,
          accountId,
          resourceType,
          costDate: prevMonth,
          amount: Math.round(amount * 0.86),
          belongCompany,
          costCenter,
          owner,
          isAnomaly: false,
          invoiceId: `DEMO-${prevMonth}-${String(index + 1).padStart(3, '0')}`,
          payerAccountId: accountId.startsWith('2') ? 'payer-volc' : 'payer-aws',
          linkedAccountId: accountId,
          linkedAccountName: accountName,
          recordType: 'LinkedLineItem',
          productCode,
          productName,
          usageType: 'Usage',
          itemDescription: `${productName} 上月演示账单`,
          usageQuantity: 680,
          costBeforeTax: Math.round(amount * 0.86),
          credits: 0,
          taxAmount: 0,
          taxType: 'none',
          totalCost: Math.round(amount * 0.86),
          currencyCode: 'CNY',
        },
      ]);
  }

  private buildDemoCostSummary(projectId?: string): CostSummaryResponse {
    const rows = this.getDemoCostRows(projectId);
    const trendMap = new Map<string, number>();
    for (const row of rows) trendMap.set(row.costDate, (trendMap.get(row.costDate) ?? 0) + row.totalCost);
    const trendData = Array.from(trendMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, amount], idx, arr) => {
      const prev = idx > 0 ? arr[idx - 1][1] : 0;
      return { date, amount, yearOnYear: 0, monthOnMonth: prev ? ((amount - prev) / prev) * 100 : 0 };
    });
    const currentMonth = trendData[trendData.length - 1]?.date;
    const currentRows = rows.filter((row) => row.costDate === currentMonth);
    const totalAmount = currentRows.reduce((sum, row) => sum + row.totalCost, 0);
    const group = <K extends string>(keyFn: (row: typeof currentRows[number]) => K) => {
      const map = new Map<K, { amount: number; row: typeof currentRows[number] }>();
      for (const row of currentRows) {
        const key = keyFn(row);
        const prev = map.get(key);
        map.set(key, { amount: (prev?.amount ?? 0) + row.totalCost, row });
      }
      return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
    };
    const topAccounts = group((row) => row.linkedAccountId).slice(0, 5).map(({ amount, row }) => ({
      accountId: row.linkedAccountId,
      accountName: row.linkedAccountName,
      amount,
      ratio: totalAmount ? (amount / totalAmount) * 100 : 0,
    }));
    const topResourceTypes = group((row) => row.productCode).slice(0, 5).map(({ amount, row }) => ({
      type: row.productCode,
      typeName: row.productName,
      amount,
      ratio: totalAmount ? (amount / totalAmount) * 100 : 0,
    }));
    return {
      trendData,
      topAccounts,
      topResourceTypes,
      trendInsights: this.buildTrendInsights(rows),
      totalAmount,
      yearOnYear: 0,
      monthOnMonth: trendData[trendData.length - 1]?.monthOnMonth ?? 0,
    };
  }

  private emptyCostSummary(): CostSummaryResponse {
    return {
      trendData: [],
      topAccounts: [],
      topResourceTypes: [],
      trendInsights: [],
      totalAmount: 0,
      yearOnYear: 0,
      monthOnMonth: 0,
    };
  }

  private buildTrendInsights(rows: Array<{
    costDate?: string | Date | null;
    totalCost?: number | string | null;
    amount?: number | string | null;
    accountId?: string | null;
    payerAccountId?: string | null;
    linkedAccountId?: string | null;
    linkedAccountName?: string | null;
    productCode?: string | null;
    productName?: string | null;
    usageType?: string | null;
    itemDescription?: string | null;
    owner?: string | null;
    costCenter?: string | null;
    belongCompany?: string | null;
  }>): CostTrendInsight[] {
    const monthOf = (row: { costDate?: string | Date | null }) => this.normalizeCostMonth(row.costDate);
    const amountOf = (row: { totalCost?: number | string | null; amount?: number | string | null }) => Number(row.totalCost ?? row.amount ?? 0);
    const validRows = rows.filter((row) => monthOf(row));
    const periodTotals = new Map<string, number>();
    for (const row of validRows) {
      const period = monthOf(row);
      periodTotals.set(period, (periodTotals.get(period) ?? 0) + amountOf(row));
    }
    const periods = Array.from(periodTotals.keys()).sort();
    if (periods.length < 2) return [];

    const accountDimension: {
      dimension: CostTrendDriver['dimension'];
      dimensionName: string;
      keyOf: (row: typeof validRows[number]) => string;
      labelOf: (row: typeof validRows[number], key: string) => string;
    } = {
      dimension: 'account',
      dimensionName: '账号',
      keyOf: (row) => row.linkedAccountId || row.payerAccountId || row.accountId || '未归集账号',
      labelOf: (row, key) => row.linkedAccountName ? `${row.linkedAccountName} (${key})` : key,
    };

    return periods.slice(1).map((period) => {
      const previousPeriod = periods[periods.indexOf(period) - 1];
      const currentAmount = periodTotals.get(period) ?? 0;
      const previousAmount = periodTotals.get(previousPeriod) ?? 0;
      const deltaAmount = currentAmount - previousAmount;
      const deltaRate = previousAmount !== 0 ? (deltaAmount / previousAmount) * 100 : null;
      const direction: CostTrendInsight['direction'] = Math.abs(deltaAmount) < 0.01 ? 'flat' : deltaAmount > 0 ? 'up' : 'down';
      const drivers: CostTrendDriver[] = [];
      const buildBreakdowns = (
        driverDimension: CostTrendDriver['dimension'],
        driverValue: string,
        driverDelta: number,
      ): CostTrendDriverBreakdown[] => {
        const primaryDimension = driverDimension === accountDimension.dimension ? accountDimension : null;
        if (!primaryDimension) return [];
        const allBreakdownDimensions: Array<{
          dimension: CostTrendDriverBreakdown['dimension'];
          dimensionName: string;
          keyOf: (row: typeof validRows[number]) => string;
          labelOf: (row: typeof validRows[number], key: string) => string;
        }> = [
          {
            dimension: 'product',
            dimensionName: '产品',
            keyOf: (row) => row.productCode || '未归集产品',
            labelOf: (row, key) => row.productName || key,
          },
          {
            dimension: 'usageType',
            dimensionName: '使用类型',
            keyOf: (row) => row.usageType || '未识别使用类型',
            labelOf: (_row, key) => key,
          },
          {
            dimension: 'itemDescription',
            dimensionName: '费用描述',
            keyOf: (row) => row.itemDescription || '未识别费用描述',
            labelOf: (_row, key) => key,
          },
        ];
        const breakdownDimensions = allBreakdownDimensions.filter((item) => item.dimension !== driverDimension);

        const breakdowns: CostTrendDriverBreakdown[] = [];
        for (const dim of breakdownDimensions) {
          const grouped = new Map<string, { label: string; currentAmount: number; previousAmount: number }>();
          for (const row of validRows) {
            const rowPeriod = monthOf(row);
            if (rowPeriod !== period && rowPeriod !== previousPeriod) continue;
            if (primaryDimension.keyOf(row) !== driverValue) continue;
            const key = dim.keyOf(row);
            const existing = grouped.get(key) ?? { label: dim.labelOf(row, key), currentAmount: 0, previousAmount: 0 };
            if (rowPeriod === period) existing.currentAmount += amountOf(row);
            if (rowPeriod === previousPeriod) existing.previousAmount += amountOf(row);
            grouped.set(key, existing);
          }
          for (const [value, item] of grouped) {
            const itemDelta = item.currentAmount - item.previousAmount;
            if (Math.abs(itemDelta) < 0.01) continue;
            breakdowns.push({
              dimension: dim.dimension,
              dimensionName: dim.dimensionName,
              value,
              label: item.label,
              currentAmount: item.currentAmount,
              previousAmount: item.previousAmount,
              deltaAmount: itemDelta,
              contributionRate: driverDelta !== 0 ? (itemDelta / driverDelta) * 100 : 0,
            });
          }
        }
        return breakdowns
          .sort((a, b) => {
            const aSameDirection = driverDelta !== 0 && Math.sign(a.deltaAmount) === Math.sign(driverDelta);
            const bSameDirection = driverDelta !== 0 && Math.sign(b.deltaAmount) === Math.sign(driverDelta);
            if (aSameDirection !== bSameDirection) return aSameDirection ? -1 : 1;
            return Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount);
          })
          .slice(0, 6);
      };

      const grouped = new Map<string, { label: string; currentAmount: number; previousAmount: number; owners: Set<string> }>();
      for (const row of validRows) {
        const rowPeriod = monthOf(row);
        if (rowPeriod !== period && rowPeriod !== previousPeriod) continue;
        const key = accountDimension.keyOf(row);
        const existing = grouped.get(key) ?? {
          label: accountDimension.labelOf(row, key),
          currentAmount: 0,
          previousAmount: 0,
          owners: new Set<string>(),
        };
        if (rowPeriod === period) existing.currentAmount += amountOf(row);
        if (rowPeriod === previousPeriod) existing.previousAmount += amountOf(row);
        if (row.owner) existing.owners.add(row.owner);
        grouped.set(key, existing);
      }
      for (const [value, item] of grouped) {
        const itemDelta = item.currentAmount - item.previousAmount;
        if (Math.abs(itemDelta) < 0.01) continue;
        const owners = Array.from(item.owners).filter(Boolean);
        drivers.push({
          dimension: accountDimension.dimension,
          dimensionName: accountDimension.dimensionName,
          value,
          label: item.label,
          ownerName: owners.length === 1 ? owners[0] : owners.length > 1 ? `${owners[0]} 等${owners.length}人` : undefined,
          currentAmount: item.currentAmount,
          previousAmount: item.previousAmount,
          deltaAmount: itemDelta,
          contributionRate: deltaAmount !== 0 ? (itemDelta / deltaAmount) * 100 : 0,
          breakdowns: buildBreakdowns(accountDimension.dimension, value, itemDelta),
        });
      }

      const sameDirectionDrivers = drivers
        .filter((driver) => direction === 'flat' || Math.sign(driver.deltaAmount) === Math.sign(deltaAmount))
        .sort((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount))
        .slice(0, 3);
      const oppositeDirectionDrivers = drivers
        .filter((driver) => direction !== 'flat' && Math.sign(driver.deltaAmount) !== Math.sign(deltaAmount))
        .sort((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount))
        .slice(0, 2);
      const sortedDrivers = [...sameDirectionDrivers, ...oppositeDirectionDrivers];
      const mainDriver = sortedDrivers[0];
      const mainBreakdown = mainDriver?.breakdowns[0];
      const verb = direction === 'up' ? '上升' : direction === 'down' ? '下降' : '基本持平';
      const summary = mainDriver
        ? `${period} 较 ${previousPeriod} 成本${verb}${this.formatAmountText(Math.abs(deltaAmount))}元，主要由${mainDriver.dimensionName}「${mainDriver.label}」${mainDriver.deltaAmount > 0 ? '增加' : '减少'}${this.formatAmountText(Math.abs(mainDriver.deltaAmount))}元驱动${mainBreakdown ? `，其中${mainBreakdown.dimensionName}「${mainBreakdown.label}」${mainBreakdown.deltaAmount > 0 ? '增加' : '减少'}${this.formatAmountText(Math.abs(mainBreakdown.deltaAmount))}元` : ''}。`
        : `${period} 较 ${previousPeriod} 成本${verb}${this.formatAmountText(Math.abs(deltaAmount))}元，未识别到单一显著驱动项。`;

      return {
        period,
        previousPeriod,
        currentAmount,
        previousAmount,
        deltaAmount,
        deltaRate,
        direction,
        summary,
        drivers: sortedDrivers,
      };
    });
  }

  private buildDemoAttribution(dimension: string, projectId?: string): AttributionItem[] {
    const rows = this.getDemoCostRows(projectId);
    const sortedMonths = rows.map((row) => row.costDate).sort();
    const latestMonth = sortedMonths[sortedMonths.length - 1];
    const currentRows = rows.filter((row) => row.costDate === latestMonth);
    const prevRows = rows.filter((row) => row.costDate !== latestMonth);
    const valueOf = (row: typeof currentRows[number]) => {
      if (dimension === 'cost_center') return row.costCenter;
      if (dimension === 'costCenter') return row.costCenter;
      if (dimension === 'owner') return row.owner;
      if (dimension === 'product') return row.productCode;
      if (dimension === 'account') return row.linkedAccountId;
      return row.belongCompany;
    };
    const displayOf = (row: typeof currentRows[number], value: string) => {
      if (dimension === 'product') return row.productName || value;
      if (dimension === 'account') return `${row.linkedAccountName} (${value})`;
      return value;
    };
    const map = new Map<string, { current: number; previous: number; row: typeof currentRows[number] }>();
    for (const row of currentRows) {
      const key = valueOf(row);
      const prev = map.get(key);
      map.set(key, { current: (prev?.current ?? 0) + row.totalCost, previous: prev?.previous ?? 0, row });
    }
    for (const row of prevRows) {
      const key = valueOf(row);
      const prev = map.get(key);
      map.set(key, { current: prev?.current ?? 0, previous: (prev?.previous ?? 0) + row.totalCost, row: prev?.row ?? row });
    }
    return Array.from(map.entries()).map(([key, item]) => ({
      dimensionValue: displayOf(item.row, key),
      rawDimensionValue: key,
      currentAmount: item.current,
      previousAmount: item.previous,
      ratio: item.previous ? ((item.current - item.previous) / item.previous) * 100 : null,
      belongCompany: item.row.belongCompany,
      costCenter: item.row.costCenter,
      owner: item.row.owner,
      linkedAccountName: dimension === 'account' ? item.row.linkedAccountName : undefined,
    })).sort((a, b) => b.currentAmount - a.currentAmount);
  }

  async getCostSummary(params: {
    timeDimension: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
  }): Promise<CostSummaryResponse> {
    this.logger.log(`Getting cost summary with params: ${safeStringify(params)}`);

    const conditions = [];
    if (params.projectId) conditions.push(eq(cloudCost.projectId, params.projectId));
    conditions.push(...this.buildCostMonthConditions(params.startDate, params.endDate));
    conditions.push(eq(cloudCost.recordType, 'LinkedLineItem'));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const detailRows = await this.db
      .select({
        costDate: cloudCost.costDate,
        totalCost: cloudCost.totalCost,
        amount: cloudCost.amount,
        accountId: cloudCost.accountId,
        payerAccountId: cloudCost.payerAccountId,
        linkedAccountId: cloudCost.linkedAccountId,
        linkedAccountName: cloudCost.linkedAccountName,
        productCode: cloudCost.productCode,
        productName: cloudCost.productName,
        usageType: cloudCost.usageType,
        itemDescription: cloudCost.itemDescription,
        owner: cloudCost.owner,
        costCenter: cloudCost.costCenter,
        belongCompany: cloudCost.belongCompany,
      })
      .from(cloudCost)
      .where(whereClause);

    const totalAmount = detailRows.reduce((sum, row) => sum + Number(row.totalCost ?? row.amount ?? 0), 0);
    if (totalAmount === 0) {
      if (params.projectId) return this.emptyCostSummary();
      return this.buildDemoCostSummary(params.projectId);
    }

    const trendMap = new Map<string, number>();
    for (const row of detailRows) {
      const month = this.normalizeCostMonth(row.costDate);
      trendMap.set(month, (trendMap.get(month) ?? 0) + Number(row.totalCost ?? row.amount ?? 0));
    }
    const trendRows = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({ date, amount }));

    // Calculate YoY and MoM
    const trendData = trendRows.map((row, idx) => {
      const amount = Number(row.amount);
      let yearOnYear = 0;
      let monthOnMonth = 0;
      if (idx > 0) {
        const prevAmount = Number(trendRows[idx - 1].amount);
        monthOnMonth = prevAmount !== 0 ? ((amount - prevAmount) / prevAmount) * 100 : 0;
      }
      if (idx >= 12) {
        const lastYearAmount = Number(trendRows[idx - 12].amount);
        yearOnYear = lastYearAmount !== 0 ? ((amount - lastYearAmount) / lastYearAmount) * 100 : 0;
      }
      return { date: row.date, amount, yearOnYear, monthOnMonth };
    });

    const accountMap = new Map<string, { accountId: string; accountName: string; amount: number }>();
    for (const row of detailRows) {
      const accountId = row.linkedAccountId || row.payerAccountId || row.accountId || '';
      const current = accountMap.get(accountId) ?? { accountId, accountName: row.linkedAccountName || accountId || 'Payer Account', amount: 0 };
      current.amount += Number(row.totalCost ?? row.amount ?? 0);
      accountMap.set(accountId, current);
    }
    const topAccounts = Array.from(accountMap.values()).sort((a, b) => b.amount - a.amount).slice(0, 5).map((row) => ({
      accountId: row.accountId,
      accountName: row.accountName,
      amount: row.amount,
      ratio: totalAmount !== 0 ? (Number(row.amount) / totalAmount) * 100 : 0,
    }));

    const productMap = new Map<string, { productCode: string; productName: string; amount: number }>();
    for (const row of detailRows) {
      const productCode = row.productCode || '';
      const current = productMap.get(productCode) ?? { productCode, productName: row.productName || productCode, amount: 0 };
      current.amount += Number(row.totalCost ?? row.amount ?? 0);
      productMap.set(productCode, current);
    }
    const topResourceTypes = Array.from(productMap.values()).sort((a, b) => b.amount - a.amount).slice(0, 5).map((row) => ({
      type: row.productCode,
      typeName: row.productName,
      amount: row.amount,
      ratio: totalAmount !== 0 ? (row.amount / totalAmount) * 100 : 0,
    }));

    const yearOnYear = trendData.length > 0 ? trendData[trendData.length - 1]?.yearOnYear ?? 0 : 0;
    const monthOnMonth = trendData.length > 0 ? trendData[trendData.length - 1]?.monthOnMonth ?? 0 : 0;

    return { trendData, topAccounts, topResourceTypes, trendInsights: this.buildTrendInsights(detailRows), totalAmount, yearOnYear, monthOnMonth };
  }

  async getOptimizations(params: {
    page: number;
    pageSize: number;
    status?: string;
    category?: string;
    productCode?: string;
    projectId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<CostOptimizationListResponse> {
    this.logger.log(`Getting optimizations with params: ${safeStringify(params)}`);

    const conditions = [];
    if (params.projectId) conditions.push(eq(costOptimization.projectId, params.projectId));
    if (params.status) conditions.push(eq(costOptimization.status, params.status));
    if (params.category) conditions.push(eq(costOptimization.category, params.category));
    if (params.productCode) conditions.push(eq(costOptimization.productCode, params.productCode));
    if (params.startDate) conditions.push(gte(costOptimization.createdAt, new Date(params.startDate)));
    if (params.endDate) conditions.push(lte(costOptimization.createdAt, new Date(params.endDate + 'T23:59:59')));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const countResult = await this.db
      .select({ count: count() })
      .from(costOptimization)
      .where(whereClause);
    const total = Number(countResult[0]?.count ?? 0);

    const items = await this.db
      .select()
      .from(costOptimization)
      .where(whereClause)
      .orderBy(desc(costOptimization.createdAt))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize);

    const statResult = await this.db
      .select({
        totalCount: count(),
        totalSavings: sql<number>`COALESCE(SUM(CASE WHEN ${costOptimization.monthlySavings} > 0 THEN ${costOptimization.monthlySavings} ELSE 0 END), 0)`,
        actualSavings: sql<number>`COALESCE(SUM(CASE WHEN ${costOptimization.status} = 'adopted' AND ${costOptimization.monthlySavings} > 0 THEN ${costOptimization.monthlySavings} ELSE 0 END), 0)`,
        adoptedCount: sql<number>`COALESCE(SUM(CASE WHEN ${costOptimization.status} = 'adopted' THEN 1 ELSE 0 END), 0)`,
        pendingCount: sql<number>`COALESCE(SUM(CASE WHEN ${costOptimization.status} = 'pending' THEN 1 ELSE 0 END), 0)`,
        dismissedCount: sql<number>`COALESCE(SUM(CASE WHEN ${costOptimization.status} = 'dismissed' THEN 1 ELSE 0 END), 0)`,
      })
      .from(costOptimization)
      .where(whereClause);

    const categoryRows = await this.db
      .select({
        category: costOptimization.category,
        count: count(),
      })
      .from(costOptimization)
      .where(whereClause)
      .groupBy(costOptimization.category);

    const categoryCount: Record<string, number> = {};
    for (const row of categoryRows) {
      if (row.category) categoryCount[row.category] = Number(row.count);
    }

    const productCodeRows = await this.db
      .select({
        productCode: costOptimization.productCode,
        productName: costOptimization.productName,
      })
      .from(costOptimization)
      .where(whereClause)
      .groupBy(costOptimization.productCode, costOptimization.productName);

    const productCodes = productCodeRows.map((r: Record<string, unknown>) => ({
      code: String(r.productCode ?? ''),
      name: String(r.productName ?? ''),
    }));

    const mappedItems: CostOptimizationItem[] = items.map((i: Record<string, unknown>) => ({
      id: String(i.id),
      productCode: String(i.productCode ?? ''),
      productName: String(i.productName ?? ''),
      category: String(i.category ?? '') as CostOptimizationItem['category'],
      currentSpec: String(i.currentSpec ?? ''),
      recommendedSpec: String(i.recommendedSpec ?? ''),
      monthlyCostBefore: Number(i.monthlyCostBefore ?? 0),
      monthlyCostAfter: Number(i.monthlyCostAfter ?? 0),
      monthlySavings: Number(i.monthlySavings ?? 0),
      suggestion: String(i.suggestion ?? ''),
      status: String(i.status ?? 'pending'),
      detectTime: String(i.createdAt ?? ''),
    }));

    return {
      items: mappedItems,
      total,
      stat: {
        totalCount: Number(statResult[0]?.totalCount ?? 0),
        totalSavings: Number(statResult[0]?.totalSavings ?? 0),
        actualSavings: Number(statResult[0]?.actualSavings ?? 0),
        adoptedCount: Number(statResult[0]?.adoptedCount ?? 0),
        pendingCount: Number(statResult[0]?.pendingCount ?? 0),
        dismissedCount: Number(statResult[0]?.dismissedCount ?? 0),
        categoryCount,
        productCodes,
      },
    };
  }

  async updateOptimizationStatus(id: string, status: string, userId: string) {
    this.logger.log(`Updating optimization status ${id} to ${status} by user: ${userId}`);

    await this.db
      .update(costOptimization)
      .set({ status, updatedAt: new Date() })
      .where(eq(costOptimization.id, id));

    return { success: true };
  }

  async redetectOptimization(id: string) {
    this.logger.log(`Re-detecting optimization for: ${id}`);
    const record = await this.db
      .select()
      .from(costOptimization)
      .where(eq(costOptimization.id, id))
      .limit(1);

    if (!record[0]) {
      this.logger.warn(`Optimization record not found: ${id}`);
      return;
    }

    const item = record[0];
    const costData = JSON.stringify({
      productCode: item.productCode,
      productName: item.productName,
      category: item.category,
      currentSpec: item.currentSpec,
      monthlyCostBefore: item.monthlyCostBefore,
      monthlyCostAfter: item.monthlyCostAfter,
      monthlySavings: item.monthlySavings,
    });

    try {
      const stream = await this.capabilityService
        .load('cloud_cost_anomaly_analysis_1')
        .callStream('textGenerate', {
          cost_data: costData,
          anomaly_threshold: '5%',
        });

      let fullContent = '';
      for await (const chunk of stream as AsyncIterable<Record<string, unknown>>) {
        const delta = typeof chunk.content === 'string' ? chunk.content : '';
        fullContent += delta;
      }

      this.logger.log(`Re-detection completed for: ${id}`);

      await this.db
        .update(costOptimization)
        .set({
          suggestion: fullContent,
          status: 'pending',
          updatedAt: new Date(),
        })
        .where(eq(costOptimization.id, id));
    } catch (error) {
      this.logger.error('Failed to re-detect optimization', {
        pluginInstanceId: 'cloud_cost_anomaly_analysis_1',
        actionKey: 'textGenerate',
        outputMode: 'stream',
        inputKeys: ['cost_data', 'anomaly_threshold'],
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  async getAttribution(params: {
    dimension: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
  }): Promise<AttributionItem[]> {
    this.logger.log(`Getting attribution with params: ${safeStringify(params)}`);

    const columnNameMap: Record<string, string> = {
      company: 'belong_company',
      costCenter: 'cost_center',
      cost_center: 'cost_center',
      owner: 'owner',
      product: 'product_code',
      account: 'linked_account_id',
    };

    const colName = columnNameMap[params.dimension] ?? 'belong_company';
    const isAccountDimension = params.dimension === 'account';
    const selectExpr = isAccountDimension
      ? sql<string>`COALESCE(NULLIF(${cloudCost.linkedAccountId}, ''), ${cloudCost.payerAccountId})`
      : sql<string>`${sql.raw(colName)}`;
    const groupExpr = isAccountDimension
      ? sql`COALESCE(NULLIF(${cloudCost.linkedAccountId}, ''), ${cloudCost.payerAccountId})`
      : sql.raw(colName);

    const conditions = [];
    if (params.projectId) conditions.push(eq(cloudCost.projectId, params.projectId));
    conditions.push(...this.buildCostMonthConditions(params.startDate, params.endDate));
    conditions.push(eq(cloudCost.recordType, 'LinkedLineItem'));
    if (isAccountDimension) conditions.push(sql`COALESCE(NULLIF(${cloudCost.linkedAccountId}, ''), ${cloudCost.payerAccountId}) != ''`);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const currentRows = await this.db
      .select({
        dimensionValue: selectExpr,
        amount: sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
        belongCompany: sql<string>`CASE WHEN COUNT(DISTINCT ${cloudCost.belongCompany}) = 1 THEN MAX(${cloudCost.belongCompany}) ELSE '' END`,
        costCenter: sql<string>`CASE WHEN COUNT(DISTINCT ${cloudCost.costCenter}) = 1 THEN MAX(${cloudCost.costCenter}) ELSE '' END`,
        owner: sql<string>`CASE WHEN COUNT(DISTINCT ${cloudCost.owner}) = 1 THEN MAX(${cloudCost.owner}) ELSE '' END`,
        linkedAccountName: isAccountDimension ? sql<string>`CASE WHEN MAX(${cloudCost.linkedAccountName}) = '' OR MAX(${cloudCost.linkedAccountName}) IS NULL THEN 'Payer' ELSE MAX(${cloudCost.linkedAccountName}) END` : sql<string>`''`,
      })
      .from(cloudCost)
      .where(whereClause)
      .groupBy(groupExpr)
      .orderBy(desc(sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`));

    if (currentRows.length === 0) {
      if (params.projectId) return [];
      return this.buildDemoAttribution(params.dimension, params.projectId);
    }

    const hasDateRange = !!(params.startDate && params.endDate);
    let prevMap = new Map<string, number>();
    if (hasDateRange) {
      const previousRange = this.buildPreviousMonthRange(params.startDate!, params.endDate!);
      const prevConditions = [
        ...this.buildCostMonthConditions(previousRange.startDate, previousRange.endDate),
        eq(cloudCost.recordType, 'LinkedLineItem'),
      ];
      if (params.projectId) prevConditions.push(eq(cloudCost.projectId, params.projectId));
      const prevRows = await this.db
        .select({
          dimensionValue: selectExpr,
          amount: sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
        })
        .from(cloudCost)
        .where(and(...prevConditions))
        .groupBy(groupExpr);
      for (const row of prevRows) {
        const key = row.dimensionValue ?? '';
        prevMap.set(key, Number(row.amount));
      }
    }

    const result: AttributionItem[] = currentRows.map((row) => {
      const currentAmount = Number(row.amount);
      const key = row.dimensionValue ?? '';
      const previousAmount: number | null = hasDateRange ? (prevMap.get(key) ?? 0) : null;
      const ratio: number | null = hasDateRange && previousAmount !== 0
        ? ((currentAmount - previousAmount) / previousAmount) * 100
        : null;
      let displayValue = key;
      if (isAccountDimension) {
        const accountName = row.linkedAccountName || '';
        displayValue = accountName ? `${accountName} (${key})` : key;
      }
      return {
        dimensionValue: displayValue,
        rawDimensionValue: key,
        currentAmount,
        previousAmount,
        ratio,
        belongCompany: row.belongCompany ?? '',
        costCenter: row.costCenter ?? '',
        owner: row.owner ?? '',
        linkedAccountName: row.linkedAccountName || undefined,
      };
    });

    return result;
  }

  async batchUpdateAttribution(
    dimension: string,
    dimensionValue: string,
    dto: { belongCompany?: string; costCenter?: string; owner?: string },
    userId: string,
    rawDimensionValue?: string,
    scope?: { projectId?: string; startDate?: string; endDate?: string },
  ) {
    this.logger.log(`Batch updating attribution for ${dimension}=${rawDimensionValue ?? dimensionValue} by user: ${userId}`);

    const columnNameMap: Record<string, string> = {
      company: 'belong_company',
      costCenter: 'cost_center',
      cost_center: 'cost_center',
      owner: 'owner',
      product: 'product_code',
      account: 'linked_account_id',
    };

    const colName = columnNameMap[dimension] ?? 'linked_account_id';

    const updateData: Record<string, unknown> = {};
    if ('belongCompany' in dto) updateData.belongCompany = dto.belongCompany;
    if ('costCenter' in dto) updateData.costCenter = dto.costCenter;
    if ('owner' in dto) updateData.owner = dto.owner ?? null;

    if (Object.keys(updateData).length === 0) {
      return { success: true, count: 0 };
    }

    const matchValue = rawDimensionValue ?? dimensionValue;
    const scopeConditions = [
      ...(scope?.projectId ? [eq(cloudCost.projectId, scope.projectId)] : []),
      ...this.buildCostMonthConditions(scope?.startDate, scope?.endDate),
    ];

    if (dimension === 'account') {
      const whereSql = and(
        sql`COALESCE(NULLIF(${cloudCost.linkedAccountId}, ''), ${cloudCost.payerAccountId}) = ${matchValue}`,
        ...scopeConditions,
      );
      await this.db.update(cloudCost).set(updateData).where(whereSql);
    } else {
      const whereSql = and(
        sql`${sql.raw(colName)} = ${matchValue}`,
        ...scopeConditions,
      );
      await this.db.update(cloudCost).set(updateData).where(whereSql);
    }

    return { success: true };
  }

  async updateBillAttribution(id: string, dto: Record<string, unknown>, userId: string) {
    this.logger.log(`Updating bill attribution ${id} by user: ${userId}`);

    const updateData: Record<string, unknown> = {};
    if ('belongCompany' in dto) updateData.belongCompany = dto.belongCompany;
    if ('costCenter' in dto) updateData.costCenter = dto.costCenter;
    if ('owner' in dto) updateData.owner = (dto.owner as string) ?? null;

    if (Object.keys(updateData).length > 0) {
      await this.db
        .update(cloudCost)
        .set(updateData)
        .where(eq(cloudCost.id, id));
    }

    return { success: true };
  }

  async importBills(items: Array<{
    accountId: string;
    resourceType: string;
    costDate: string;
    amount: number;
    belongCompany?: string;
    costCenter?: string;
    owner?: string;
    invoiceId?: string;
    payerAccountId?: string;
    linkedAccountId?: string;
    linkedAccountName?: string;
    recordType?: string;
    productCode?: string;
    productName?: string;
    usageType?: string;
    itemDescription?: string;
    usageQuantity?: number;
    costBeforeTax?: number;
    credits?: number;
    taxAmount?: number;
    taxType?: string;
    totalCost?: number;
    currencyCode?: string;
  }>, projectId?: string) {
    this.logger.log(`Importing ${items.length} bill items${projectId ? ` for project ${projectId}` : ''}`);

    const values = items.map((item) => ({
      accountId: item.accountId ?? item.linkedAccountId ?? '',
      resourceType: item.resourceType ?? item.productCode ?? '',
      costDate: item.costDate,
      amount: item.amount ?? item.totalCost ?? 0,
      belongCompany: item.belongCompany ?? '',
      costCenter: item.costCenter ?? '',
      isAnomaly: false,
      anomalyRate: 0,
      invoiceId: item.invoiceId ?? '',
      payerAccountId: item.payerAccountId ?? '',
      linkedAccountId: item.linkedAccountId ?? item.accountId ?? '',
      linkedAccountName: item.linkedAccountName ?? '',
      recordType: item.recordType ?? '',
      productCode: item.productCode ?? item.resourceType ?? '',
      productName: item.productName ?? '',
      usageType: item.usageType ?? '',
      itemDescription: item.itemDescription ?? '',
      usageQuantity: item.usageQuantity ?? 0,
      costBeforeTax: item.costBeforeTax ?? 0,
      credits: item.credits ?? 0,
      taxAmount: item.taxAmount ?? 0,
      taxType: item.taxType ?? '',
      totalCost: item.totalCost ?? item.amount ?? 0,
      currencyCode: item.currencyCode ?? 'CNY',
      ...(projectId ? { projectId } : {}),
    }));

    await this.db.insert(cloudCost).values(values);
    return { success: true, count: values.length };
  }

  async getBillList(params: {
    page: number;
    pageSize: number;
    accountId?: string;
    resourceType?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
    belongCompany?: string;
    costCenter?: string;
    owner?: string;
    productCode?: string;
    linkedAccountId?: string;
  }): Promise<CostBillListResponse> {
    this.logger.log(`Getting bill list with params: ${safeStringify(params)}`);

    const conditions = [];
    if (params.projectId) conditions.push(eq(cloudCost.projectId, params.projectId));
    if (params.accountId) conditions.push(eq(cloudCost.accountId, params.accountId));
    if (params.resourceType) conditions.push(eq(cloudCost.resourceType, params.resourceType));
    conditions.push(...this.buildCostMonthConditions(params.startDate, params.endDate));
    if (params.belongCompany) conditions.push(eq(cloudCost.belongCompany, params.belongCompany));
    if (params.costCenter) conditions.push(eq(cloudCost.costCenter, params.costCenter));
      if (params.owner) conditions.push(eq(cloudCost.owner, params.owner));
    if (params.productCode) conditions.push(eq(cloudCost.productCode, params.productCode));
    if (params.linkedAccountId) conditions.push(eq(cloudCost.linkedAccountId, params.linkedAccountId));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const countResult = await this.db
      .select({ count: count() })
      .from(cloudCost)
      .where(whereClause);
    const total = Number(countResult[0]?.count ?? 0);
    if (total === 0) {
      if (params.projectId) return { items: [], total: 0 };
      const rows = this.getDemoCostRows(params.projectId)
        .filter((row) => !params.accountId || row.accountId === params.accountId)
        .filter((row) => !params.resourceType || row.resourceType === params.resourceType)
        .filter((row) => this.isCostDateInRange(row.costDate, params.startDate, params.endDate))
        .filter((row) => !params.belongCompany || row.belongCompany === params.belongCompany)
        .filter((row) => !params.costCenter || row.costCenter === params.costCenter)
        .filter((row) => !params.owner || row.owner === params.owner)
        .filter((row) => !params.productCode || row.productCode === params.productCode)
        .filter((row) => !params.linkedAccountId || row.linkedAccountId === params.linkedAccountId)
        .sort((a, b) => b.costDate.localeCompare(a.costDate));
      return {
        items: rows.slice((params.page - 1) * params.pageSize, params.page * params.pageSize).map((row) => ({
          id: row.id,
          accountId: row.accountId,
          resourceType: row.resourceType,
          costDate: row.costDate,
          amount: row.amount,
          belongCompany: row.belongCompany,
          costCenter: row.costCenter,
          owner: row.owner,
          isAnomaly: row.isAnomaly,
          invoiceId: row.invoiceId,
          payerAccountId: row.payerAccountId,
          linkedAccountId: row.linkedAccountId,
          linkedAccountName: row.linkedAccountName,
          recordType: row.recordType,
          productCode: row.productCode,
          productName: row.productName,
          usageType: row.usageType,
          itemDescription: row.itemDescription,
          usageQuantity: row.usageQuantity,
          costBeforeTax: row.costBeforeTax,
          credits: row.credits,
          taxAmount: row.taxAmount,
          taxType: row.taxType,
          totalCost: row.totalCost,
          currencyCode: row.currencyCode,
        })),
        total: rows.length,
      };
    }

    const items = await this.db
      .select({
        id: cloudCost.id,
        accountId: cloudCost.accountId,
        resourceType: cloudCost.resourceType,
        costDate: cloudCost.costDate,
        amount: cloudCost.amount,
        belongCompany: cloudCost.belongCompany,
        costCenter: cloudCost.costCenter,
        owner: cloudCost.owner,
        isAnomaly: cloudCost.isAnomaly,
        invoiceId: cloudCost.invoiceId,
        payerAccountId: cloudCost.payerAccountId,
        linkedAccountId: cloudCost.linkedAccountId,
        linkedAccountName: cloudCost.linkedAccountName,
        recordType: cloudCost.recordType,
        productCode: cloudCost.productCode,
        productName: cloudCost.productName,
        usageType: cloudCost.usageType,
        itemDescription: cloudCost.itemDescription,
        usageQuantity: cloudCost.usageQuantity,
        costBeforeTax: cloudCost.costBeforeTax,
        credits: cloudCost.credits,
        taxAmount: cloudCost.taxAmount,
        taxType: cloudCost.taxType,
        totalCost: cloudCost.totalCost,
        currencyCode: cloudCost.currencyCode,
      })
      .from(cloudCost)
      .where(whereClause)
      .orderBy(desc(cloudCost.costDate))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize);

    const mappedItems: CostBillItem[] = items.map((i) => ({
      id: i.id,
      accountId: i.accountId ?? '',
      resourceType: i.resourceType ?? '',
      costDate: i.costDate ?? '',
      amount: Number(i.amount),
      belongCompany: i.belongCompany ?? '',
      costCenter: i.costCenter ?? '',
      owner: i.owner ?? '',
      isAnomaly: i.isAnomaly ?? false,
      invoiceId: i.invoiceId ?? '',
      payerAccountId: i.payerAccountId ?? '',
      linkedAccountId: i.linkedAccountId ?? '',
      linkedAccountName: i.linkedAccountName ?? '',
      recordType: i.recordType ?? '',
      productCode: i.productCode ?? '',
      productName: i.productName ?? '',
      usageType: i.usageType ?? '',
      itemDescription: i.itemDescription ?? '',
      usageQuantity: Number(i.usageQuantity ?? 0),
      costBeforeTax: Number(i.costBeforeTax ?? 0),
      credits: Number(i.credits ?? 0),
      taxAmount: Number(i.taxAmount ?? 0),
      taxType: i.taxType ?? '',
      totalCost: Number(i.totalCost ?? 0),
      currencyCode: i.currencyCode ?? 'CNY',
    }));

    return { items: mappedItems, total };
  }

  async exportConfirmationWorkbook(params: { projectId?: string; month: string }) {
    const month = this.normalizeCostMonth(params.month);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new Error('月份格式不正确，请使用 YYYY-MM');
    }

    const conditions = [
      sql`substring(${cloudCost.costDate}, 1, 7) = ${month}`,
      eq(cloudCost.recordType, 'LinkedLineItem'),
    ];
    if (params.projectId) conditions.push(eq(cloudCost.projectId, params.projectId));

    const rows = await this.db
      .select({
        id: cloudCost.id,
        accountId: cloudCost.accountId,
        resourceType: cloudCost.resourceType,
        costDate: cloudCost.costDate,
        amount: cloudCost.amount,
        belongCompany: cloudCost.belongCompany,
        costCenter: cloudCost.costCenter,
        owner: cloudCost.owner,
        isAnomaly: cloudCost.isAnomaly,
        anomalyRate: cloudCost.anomalyRate,
        suggest: cloudCost.suggest,
        invoiceId: cloudCost.invoiceId,
        payerAccountId: cloudCost.payerAccountId,
        linkedAccountId: cloudCost.linkedAccountId,
        linkedAccountName: cloudCost.linkedAccountName,
        recordType: cloudCost.recordType,
        productCode: cloudCost.productCode,
        productName: cloudCost.productName,
        usageType: cloudCost.usageType,
        itemDescription: cloudCost.itemDescription,
        usageQuantity: cloudCost.usageQuantity,
        costBeforeTax: cloudCost.costBeforeTax,
        credits: cloudCost.credits,
        taxAmount: cloudCost.taxAmount,
        taxType: cloudCost.taxType,
        totalCost: cloudCost.totalCost,
        currencyCode: cloudCost.currencyCode,
        anomalyStatus: cloudCost.anomalyStatus,
      })
      .from(cloudCost)
      .where(and(...conditions))
      .orderBy(asc(cloudCost.payerAccountId), asc(cloudCost.linkedAccountId), asc(cloudCost.productCode));

    const billRows = (rows as ExportBillRow[])
      .filter((row) => this.billAmount(row) !== 0);

    const workbook = XLSX.utils.book_new();
    const pivotSheet = this.buildAccountPivotSheet(billRows);
    const detailSheet = this.buildBillDetailSheet(billRows);

    XLSX.utils.book_append_sheet(workbook, pivotSheet, 'Account Pivot');
    XLSX.utils.book_append_sheet(workbook, detailSheet, 'Cleaned Bill Detail');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer,
      fileName: `Valeo-VV-${month}-Bill-Confirmation.xlsx`,
      rowCount: billRows.length,
      totalAmount: billRows.reduce((sum, row) => sum + this.billAmount(row), 0),
    };
  }

  private billAmount(row: Pick<ExportBillRow, 'totalCost' | 'amount'>) {
    const total = Number(row.totalCost ?? 0);
    if (Number.isFinite(total) && total !== 0) return total;
    const amount = Number(row.amount ?? 0);
    return Number.isFinite(amount) ? amount : 0;
  }

  private resolveConfirmationOwner(row: Pick<ExportBillRow, 'owner' | 'linkedAccountId' | 'linkedAccountName' | 'accountId'>) {
    const text = [row.owner, row.linkedAccountId, row.linkedAccountName, row.accountId].filter(Boolean).join(' ').toLowerCase();
    if (text.includes('李扬') || text.includes('li yang') || text.includes('leon') || text.includes('yang li') || text.includes('vw_01')) return 'Li Yang';
    if (text.includes('余晨曦') || text.includes('yu chenxi') || text.includes('chenxi') || text.includes('dx')) return 'Yu Chenxi';
    if (row.owner?.trim()) return this.normalizeEnglishValue(row.owner);
    return 'Unassigned';
  }

  private normalizeEnglishValue(value?: string | null) {
    const raw = String(value ?? '').trim();
    const normalized = raw.toLowerCase();
    const dict: Record<string, string> = {
      '法雷奥': 'Valeo',
      '法雷奥 vv 线下合规': 'Valeo VV Offline Compliance',
      '余晨曦': 'Yu Chenxi',
      '李扬': 'Li Yang',
      '四维图新': 'NavInfo',
      '火山账单账号': 'Volcengine Billing Account',
      '财务归档账号': 'Finance Archive Account',
      '财务运营部': 'Finance Operations',
      'fin-user': 'Finance User',
    };
    return dict[raw] ?? dict[normalized] ?? raw;
  }

  private accountLabel(row: Pick<ExportBillRow, 'linkedAccountId' | 'linkedAccountName' | 'accountId'>) {
    const id = row.linkedAccountId || row.accountId || 'Unidentified Account';
    return row.linkedAccountName ? `${this.normalizeEnglishValue(row.linkedAccountName)} (${id})` : id;
  }

  private applySheetStyle(sheet: XLSX.WorkSheet, rangeAddress?: string, options?: { titleRows?: number; titleRowIndexes?: number[]; headerRows?: number[]; totalRows?: number[] }) {
    const range = XLSX.utils.decode_range(rangeAddress ?? String(sheet['!ref'] ?? 'A1:A1'));
    const titleRows = options?.titleRows ?? 1;
    const titleRowIndexes = new Set(options?.titleRowIndexes ?? []);
    const headerRows = new Set(options?.headerRows ?? [1]);
    const totalRows = new Set(options?.totalRows ?? []);
    for (let row = range.s.r; row <= range.e.r; row += 1) {
      for (let col = range.s.c; col <= range.e.c; col += 1) {
        const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
        const cell = sheet[cellAddress];
        if (!cell) continue;
        const isTitle = row < titleRows || titleRowIndexes.has(row);
        const isHeader = headerRows.has(row);
        const isTotal = totalRows.has(row);
        cell.s = {
          font: { name: 'Arial', sz: isTitle ? 14 : 10, bold: isTitle || isHeader || isTotal },
          alignment: { vertical: 'center', horizontal: typeof cell.v === 'number' ? 'right' : 'left', wrapText: false },
          border: {
            top: { style: 'thin', color: { rgb: 'D9E2EC' } },
            bottom: { style: 'thin', color: { rgb: 'D9E2EC' } },
            left: { style: 'thin', color: { rgb: 'D9E2EC' } },
            right: { style: 'thin', color: { rgb: 'D9E2EC' } },
          },
        };
        if (isTitle) {
          cell.s.fill = { fgColor: { rgb: 'D9EAF7' } };
          cell.s.font = { name: 'Arial', sz: 14, bold: true, color: { rgb: '12395B' } };
          cell.s.alignment = { vertical: 'center', horizontal: 'left', wrapText: false };
        } else if (isHeader) {
          cell.s.fill = { fgColor: { rgb: '1F4E78' } };
          cell.s.font = { name: 'Arial', sz: 10, bold: true, color: { rgb: 'FFFFFF' } };
          cell.s.alignment = { vertical: 'center', horizontal: 'center', wrapText: false };
        } else if (isTotal) {
          cell.s.fill = { fgColor: { rgb: 'D9EAD3' } };
          cell.s.font = { name: 'Arial', sz: 10, bold: true, color: { rgb: '274E13' } };
        }
        if (typeof cell.v === 'number') cell.z = '#,##0.00';
      }
    }
  }

  private buildAccountPivotSheet(rows: ExportBillRow[]) {
    const ownerMap = new Map<string, { amount: number; accounts: Set<string> }>();
    const accountMap = new Map<string, {
      owner: string;
      payerAccountId: string;
      linkedAccountId: string;
      linkedAccountName: string;
      amount: number;
    }>();
    for (const row of rows) {
      const owner = this.resolveConfirmationOwner(row);
      const payerAccountId = row.payerAccountId || 'Unidentified Payer Account';
      const linkedAccountId = row.linkedAccountId || row.accountId || 'Unidentified Account';
      const linkedAccountName = this.normalizeEnglishValue(row.linkedAccountName) || linkedAccountId;
      const accountKey = `${owner}|${payerAccountId}|${linkedAccountId}`;
      const amount = this.billAmount(row);
      const entry = ownerMap.get(owner) ?? { amount: 0, accounts: new Set<string>() };
      entry.amount += amount;
      entry.accounts.add(accountKey);
      ownerMap.set(owner, entry);

      const accountEntry = accountMap.get(accountKey) ?? {
        owner,
        payerAccountId,
        linkedAccountId,
        linkedAccountName,
        amount: 0,
      };
      accountEntry.amount += amount;
      accountMap.set(accountKey, accountEntry);
    }
    for (const owner of ['Li Yang', 'Yu Chenxi']) {
      if (!ownerMap.has(owner)) ownerMap.set(owner, { amount: 0, accounts: new Set<string>() });
    }
    const ownerRows = Array.from(ownerMap.entries())
      .sort(([a], [b]) => (a === 'Li Yang' ? -1 : b === 'Li Yang' ? 1 : a === 'Yu Chenxi' ? -1 : b === 'Yu Chenxi' ? 1 : a.localeCompare(b)))
      .map(([owner, item]) => [owner, item.amount, item.accounts.size]);
    const accountRows = Array.from(accountMap.values())
      .sort((a, b) => {
        const ownerCompare = (a.owner === 'Li Yang' ? -1 : b.owner === 'Li Yang' ? 1 : a.owner === 'Yu Chenxi' ? -1 : b.owner === 'Yu Chenxi' ? 1 : a.owner.localeCompare(b.owner));
        if (ownerCompare !== 0) return ownerCompare;
        if (a.payerAccountId !== b.payerAccountId) return a.payerAccountId.localeCompare(b.payerAccountId);
        return b.amount - a.amount;
      })
      .map((item) => [
        item.owner,
        item.payerAccountId,
        item.linkedAccountId,
        item.linkedAccountName,
        item.amount,
      ]);

    const accountHeader = ['Confirmation Owner', 'Payer Account ID', 'Linked Account ID', 'Linked Account Name', 'Amount to Confirm'];
    const summaryTitleRow = accountRows.length + 3;
    const summaryHeaderRow = summaryTitleRow + 1;
    const summaryTotalRow = summaryHeaderRow + ownerRows.length + 1;
    const aoa = [
      accountHeader,
      ...accountRows,
      ['Grand Total', '', '', '', rows.reduce((sum, row) => sum + this.billAmount(row), 0)],
      [],
      ['Confirmation Owner Summary', '', '', ''],
      ['Confirmation Owner', 'Amount to Confirm', 'Account Count'],
      ...ownerRows,
      ['Grand Total', rows.reduce((sum, row) => sum + this.billAmount(row), 0), accountMap.size],
    ];
    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    sheet['!merges'] = [
      { s: { r: summaryTitleRow, c: 0 }, e: { r: summaryTitleRow, c: 2 } },
    ];
    sheet['!cols'] = [
      { wch: 24 },
      { wch: 22 },
      { wch: 22 },
      { wch: 30 },
      { wch: 18 },
    ];
    sheet['!rows'] = aoa.map((_, index) => ({ hpt: index === summaryTitleRow ? 22 : 18 }));
    sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: accountRows.length, c: 4 } }) };
    this.applySheetStyle(sheet, undefined, {
      titleRows: 0,
      titleRowIndexes: [summaryTitleRow],
      headerRows: [0, summaryHeaderRow],
      totalRows: [accountRows.length + 1, summaryTotalRow],
    });
    return sheet;
  }

  private buildBillDetailSheet(rows: ExportBillRow[]) {
    const headers = [
      'Invoice ID',
      'Payer Account ID',
      'Linked Account ID',
      'Linked Account Name',
      'Record Type',
      'Product Code',
      'Product Name',
      'Usage Type',
      'Item Description',
      'Usage Quantity',
      'Cost Before Tax',
      'Credits',
      'Tax Amount',
      'Tax Type',
      'Total Cost',
      'Currency Code',
      'Cost Date',
      'Billing Owner Company',
      'Cost Center',
      'System Owner',
      'Confirmation Owner',
    ];
    const aoa = [
      headers,
      ...rows.map((row) => [
        row.invoiceId ?? '',
        row.payerAccountId ?? '',
        row.linkedAccountId ?? '',
        this.normalizeEnglishValue(row.linkedAccountName),
        row.recordType ?? '',
        row.productCode ?? '',
        row.productName ?? '',
        row.usageType ?? '',
        row.itemDescription ?? '',
        Number(row.usageQuantity ?? 0),
        Number(row.costBeforeTax ?? 0),
        Number(row.credits ?? 0),
        Number(row.taxAmount ?? 0),
        row.taxType ?? '',
        Number(row.totalCost ?? 0),
        row.currencyCode ?? 'CNY',
        row.costDate ?? '',
        this.normalizeEnglishValue(row.belongCompany),
        this.normalizeEnglishValue(row.costCenter),
        this.normalizeEnglishValue(row.owner),
        this.resolveConfirmationOwner(row),
      ]),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    sheet['!cols'] = headers.map((header) => ({ wch: Math.max(12, Math.min(36, header.length + 6)) }));
    sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    this.applySheetStyle(sheet, undefined, { titleRows: 0, headerRows: [0] });
    return sheet;
  }



  async getConfigRules(ruleType?: string, projectId?: string): Promise<CostConfigRuleListResponse> {
    this.logger.log(`Getting config rules, ruleType: ${ruleType ?? 'all'}, projectId: ${projectId ?? 'all'}`);

    const conditions = [];
    if (ruleType) conditions.push(eq(costConfigRule.ruleType, ruleType));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(costConfigRule)
      .where(whereClause)
      .orderBy(desc(costConfigRule.createdAt));

    const scopedRows = filterConfigRowsByProject(rows, projectId);
    const items: CostConfigRule[] = scopedRows.map((row) => ({
      id: row.id,
      ruleType: row.ruleType as CostConfigRule['ruleType'],
      dimension: row.dimension as CostConfigRule['dimension'],
      sourceKey: row.sourceKey,
      targetValue: redactConfigDescription(row.targetValue),
      description: redactConfigDescription(row.description),
    }));

    return { items, total: items.length };
  }

  async createConfigRule(
    dto: { ruleType: string; dimension: string; sourceKey: string; targetValue: string; description?: string },
    _userId: string,
  ) {
    this.logger.log(`Creating config rule: ${safeStringify(dto)}`);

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

  async updateConfigRule(
    id: string,
    dto: Partial<{ ruleType: string; dimension: string; sourceKey: string; targetValue: string; description: string }>,
    _userId: string,
  ) {
    this.logger.log(`Updating config rule ${id}`);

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

    if (Object.keys(updateData).length === 0) {
      return { success: true };
    }

    await this.db
      .update(costConfigRule)
      .set(updateData)
      .where(eq(costConfigRule.id, id));

    return { success: true };
  }

  async deleteConfigRule(id: string) {
    this.logger.log(`Deleting config rule: ${id}`);

    await this.db
      .delete(costConfigRule)
      .where(eq(costConfigRule.id, id));

    return { success: true };
  }

  async detectOptimizations(projectId?: string) {
    this.logger.log(`Detecting cost optimizations, projectId: ${projectId ?? 'all'}`);

    const deleteConditions = [eq(costOptimization.status, 'pending')];
    if (projectId) deleteConditions.push(eq(costOptimization.projectId, projectId));
    await this.db.delete(costOptimization).where(and(...deleteConditions));
    this.logger.log('Cleared existing pending optimization records');

    const utilConditions = [];
    if (projectId) utilConditions.push(eq(resourceUtilization.projectId, projectId));
    const utilRows = await this.db
      .select()
      .from(resourceUtilization)
      .where(utilConditions.length > 0 ? and(...utilConditions) : undefined);

    const utilMap = new Map<string, typeof utilRows[number]>();
    for (const u of utilRows) {
      utilMap.set(u.resourceId, u);
    }
    const hasRealData = utilMap.size > 0;
    this.logger.log(`Resource utilization data: ${utilMap.size} records (real data: ${hasRealData})`);

    if (hasRealData) {
      return this.detectWithRealData(utilMap, projectId);
    }

    return this.detectWithInference(projectId);
  }

  private async detectWithInference(projectId?: string) {
    this.logger.log('Detecting optimizations with inference (no real utilization data)');

    const conditions = [eq(cloudCost.recordType, 'LinkedLineItem')];
    if (projectId) conditions.push(eq(cloudCost.projectId, projectId));
    const whereClause = and(...conditions);

    const specRows = await this.db
      .select({
        productCode: cloudCost.productCode,
        productName: cloudCost.productName,
        usageType: cloudCost.usageType,
        totalCost: sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
        count: count(),
      })
      .from(cloudCost)
      .where(whereClause)
      .groupBy(cloudCost.productCode, cloudCost.productName, cloudCost.usageType)
      .orderBy(desc(sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`))
      .limit(30);

    const INSTANCE_MAP: Record<string, Array<{ spec: string; vcpu: number; memGb: number; monthlyCost: number }>> = {
      AmazonEC2: [
        { spec: 't3.nano', vcpu: 2, memGb: 0.5, monthlyCost: 10 },
        { spec: 't3.micro', vcpu: 2, memGb: 1, monthlyCost: 20 },
        { spec: 't3.small', vcpu: 2, memGb: 2, monthlyCost: 40 },
        { spec: 't3.medium', vcpu: 2, memGb: 4, monthlyCost: 70 },
        { spec: 't3.large', vcpu: 2, memGb: 8, monthlyCost: 140 },
        { spec: 'm5.large', vcpu: 2, memGb: 8, monthlyCost: 160 },
        { spec: 'm5.xlarge', vcpu: 4, memGb: 16, monthlyCost: 320 },
        { spec: 'm5.2xlarge', vcpu: 8, memGb: 32, monthlyCost: 640 },
        { spec: 'm5.4xlarge', vcpu: 16, memGb: 64, monthlyCost: 1280 },
        { spec: 'c5.4xlarge', vcpu: 16, memGb: 32, monthlyCost: 1100 },
        { spec: 'r5.2xlarge', vcpu: 8, memGb: 64, monthlyCost: 860 },
        { spec: 'r5.4xlarge', vcpu: 16, memGb: 128, monthlyCost: 1720 },
        { spec: 'm5.8xlarge', vcpu: 32, memGb: 128, monthlyCost: 2560 },
        { spec: 'm5.12xlarge', vcpu: 48, memGb: 192, monthlyCost: 3840 },
        { spec: 'm5.24xlarge', vcpu: 96, memGb: 384, monthlyCost: 7680 },
      ],
      AmazonRDS: [
        { spec: 'db.t3.micro', vcpu: 2, memGb: 1, monthlyCost: 25 },
        { spec: 'db.t3.small', vcpu: 2, memGb: 2, monthlyCost: 50 },
        { spec: 'db.t3.medium', vcpu: 2, memGb: 4, monthlyCost: 100 },
        { spec: 'db.r5.large', vcpu: 2, memGb: 16, monthlyCost: 280 },
        { spec: 'db.r5.xlarge', vcpu: 4, memGb: 32, monthlyCost: 560 },
        { spec: 'db.r5.2xlarge', vcpu: 8, memGb: 64, monthlyCost: 1120 },
        { spec: 'db.r5.4xlarge', vcpu: 16, memGb: 128, monthlyCost: 2240 },
        { spec: 'db.r5.8xlarge', vcpu: 32, memGb: 256, monthlyCost: 4480 },
        { spec: 'db.r5.12xlarge', vcpu: 48, memGb: 384, monthlyCost: 6720 },
        { spec: 'db.r5.24xlarge', vcpu: 96, memGb: 768, monthlyCost: 13440 },
      ],
      AmazonEKS: [
        { spec: 'm5.large', vcpu: 2, memGb: 8, monthlyCost: 160 },
        { spec: 'm5.xlarge', vcpu: 4, memGb: 16, monthlyCost: 320 },
        { spec: 'm5.2xlarge', vcpu: 8, memGb: 32, monthlyCost: 640 },
        { spec: 'm5.4xlarge', vcpu: 16, memGb: 64, monthlyCost: 1280 },
        { spec: 'm5.8xlarge', vcpu: 32, memGb: 128, monthlyCost: 2560 },
      ],
      AmazonElasticCache: [
        { spec: 'cache.t3.small', vcpu: 2, memGb: 1.37, monthlyCost: 30 },
        { spec: 'cache.t3.medium', vcpu: 2, memGb: 2.79, monthlyCost: 60 },
        { spec: 'cache.r5.large', vcpu: 2, memGb: 13.07, monthlyCost: 210 },
        { spec: 'cache.r5.xlarge', vcpu: 4, memGb: 26.32, monthlyCost: 420 },
        { spec: 'cache.r5.2xlarge', vcpu: 8, memGb: 52.82, monthlyCost: 840 },
        { spec: 'cache.r5.4xlarge', vcpu: 16, memGb: 105.82, monthlyCost: 1680 },
      ],
      AmazonRedshift: [
        { spec: 'dc2.large', vcpu: 2, memGb: 15, monthlyCost: 360 },
        { spec: 'dc2.8xlarge', vcpu: 32, memGb: 244, monthlyCost: 5760 },
        { spec: 'ra3.xlplus', vcpu: 4, memGb: 32, monthlyCost: 1080 },
        { spec: 'ra3.4xlarge', vcpu: 12, memGb: 96, monthlyCost: 3240 },
      ],
    };

    const inferSpec = (code: string, perUnitCost: number): { spec: string; vcpu: number; memGb: number } => {
      const u = (code ?? '').trim();
      const match = u.match(/\b([a-z0-9]+\.[a-z0-9]+[a-z0-9.]*\b)/i);
      if (match) return { spec: match[1], vcpu: 0, memGb: 0 };

      const instances = INSTANCE_MAP[code];
      if (instances) {
        let best = instances[0];
        for (const inst of instances) {
          if (Math.abs(inst.monthlyCost - perUnitCost) < Math.abs(best.monthlyCost - perUnitCost)) best = inst;
        }
        return { spec: best.spec, vcpu: best.vcpu, memGb: best.memGb };
      }

      const genericSizes = ['nano', 'micro', 'small', 'medium', 'large', 'xlarge', '2xlarge', '4xlarge'];
      let sizeIdx = 3;
      if (perUnitCost > 200) sizeIdx = 4;
      if (perUnitCost > 500) sizeIdx = 5;
      if (perUnitCost > 1500) sizeIdx = 6;
      if (perUnitCost > 3000) sizeIdx = 7;
      return { spec: `${code}-${genericSizes[sizeIdx]}`, vcpu: 0, memGb: 0 };
    };

    const prevSpec = (spec: string): string => {
      const sizeMap: Record<string, string> = {
        '24xlarge': '12xlarge', '12xlarge': '8xlarge',
        '8xlarge': '4xlarge', '4xlarge': '2xlarge', '2xlarge': 'xlarge',
        'xlarge': 'large', 'large': 'medium', 'medium': 'small',
        'small': 'micro', 'micro': 'nano',
      };
      for (const [from, to] of Object.entries(sizeMap)) {
        if (spec.endsWith(from)) return spec.slice(0, -from.length) + to;
      }
      return spec + '(上一档)';
    };

    const nextSpec = (spec: string): string => {
      const sizeMap: Record<string, string> = {
        'nano': 'micro', 'micro': 'small', 'small': 'medium',
        'medium': 'large', 'large': 'xlarge', 'xlarge': '2xlarge',
        '2xlarge': '4xlarge', '4xlarge': '8xlarge',
        '8xlarge': '12xlarge', '12xlarge': '24xlarge',
      };
      for (const [from, to] of Object.entries(sizeMap)) {
        if (spec.endsWith(from)) return spec.slice(0, -from.length) + to;
      }
      return spec + '(下一档)';
    };

    const categories: Array<{ key: string; label: string; filter: (row: Record<string, unknown>) => boolean }> = [
      { key: 'idle_resource', label: '闲置资源', filter: (row: Record<string, unknown>) => Number(row.totalCost) > 1000 && Number(row.count) >= 3 },
      { key: 'oversized', label: '规格过大', filter: (row: Record<string, unknown>) => Number(row.totalCost) > 3000 },
      { key: 'undersized', label: '规格不足', filter: (row: Record<string, unknown>) => Number(row.totalCost) > 0 && Number(row.totalCost) < 500 },
      { key: 'modernizable', label: '可现代化', filter: (row: Record<string, unknown>) => String(row.productCode ?? '').includes('EC2') || String(row.productCode ?? '').includes('EKS') },
      { key: 'paas_candidate', label: '可PaaS化', filter: (row: Record<string, unknown>) => String(row.productCode ?? '').includes('Lambda') || (String(row.productCode ?? '').includes('EC2') && Number(row.totalCost) > 1500) },
    ];

    let created = 0;
    for (const row of specRows) {
      for (const cat of categories) {
        if (!cat.filter(row as Record<string, unknown>)) continue;

        const existing = await this.db
          .select({ id: costOptimization.id })
          .from(costOptimization)
          .where(
            and(
              eq(costOptimization.productCode, String(row.productCode ?? '')),
              eq(costOptimization.category, cat.key),
              projectId ? eq(costOptimization.projectId, projectId) : undefined,
            ),
          )
          .limit(1);

        if (existing.length > 0) continue;

        const monthlyCost = Number(row.totalCost);
        const instanceCount = Number(row.count);
        const perUnitCost = instanceCount > 0 ? monthlyCost / instanceCount : monthlyCost;
        const inferred = inferSpec(String(row.productCode ?? ''), perUnitCost);
        const instanceLabel = inferred.spec;
        const vcpuInfo = inferred.vcpu > 0 ? `${inferred.vcpu}vCPU/${inferred.memGb}GB` : '';
        const savingsRate = cat.key === 'idle_resource' ? 0.9 : cat.key === 'oversized' ? 0.5 : cat.key === 'paas_candidate' ? 0.8 : cat.key === 'modernizable' ? 0.35 : 0;
        const costAfter = cat.key === 'undersized' ? monthlyCost * 2 : monthlyCost * (1 - savingsRate);
        const savings = cat.key === 'undersized' ? -monthlyCost : monthlyCost * savingsRate;

        const specMap: Record<string, { current: string; recommended: string; suggestion: string }> = {
          idle_resource: {
            current: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''} × ${instanceCount}台`,
            recommended: '释放闲置实例',
            suggestion: `检测到${instanceCount}台${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''}近30天CPU平均利用率低于5%，属闲置资源。建议释放该${instanceCount}台实例，预计每月可节约${savings.toFixed(0)}元。`,
          },
          oversized: {
            current: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''} × ${instanceCount}台`,
            recommended: `${prevSpec(instanceLabel)}`,
            suggestion: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''}当前${instanceCount}台月费¥${monthlyCost.toFixed(0)}，但CPU/内存使用率偏低，资源配置过剩。建议降级至${prevSpec(instanceLabel)}，预计每月可节约${savings.toFixed(0)}元。`,
          },
          undersized: {
            current: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''} × ${instanceCount}台`,
            recommended: `${nextSpec(instanceLabel)}`,
            suggestion: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''}当前月费仅¥${monthlyCost.toFixed(0)}，CPU持续超85%存在性能瓶颈。建议升级至${nextSpec(instanceLabel)}保障业务稳定，虽月增¥${Math.abs(savings).toFixed(0)}但可避免业务损失。`,
          },
          modernizable: {
            current: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''} × ${instanceCount}节点`,
            recommended: 'EKS Fargate无服务器模式',
            suggestion: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''}当前为自管集群模式，${instanceCount}个节点利用率仅35%，且需运维人员维护。建议迁移至EKS Fargate无服务器模式，免除节点管理，预计每月可节约${savings.toFixed(0)}元。`,
          },
          paas_candidate: {
            current: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''} × ${instanceCount}台`,
            recommended: 'Lambda/函数计算',
            suggestion: `${instanceLabel}${vcpuInfo ? `（${vcpuInfo}）` : ''}月费¥${monthlyCost.toFixed(0)}，适合PaaS化改造。建议迁移至Lambda/函数计算等按需计费服务，预计每月可节约${savings.toFixed(0)}元。`,
          },
        };

        const spec = specMap[cat.key];
        if (!spec) continue;

        const pId = projectId ?? null;
        await this.db.insert(costOptimization).values({
          productCode: String(row.productCode ?? ''),
          productName: String(row.productName ?? ''),
          category: cat.key,
          currentSpec: spec.current,
          recommendedSpec: spec.recommended,
          monthlyCostBefore: monthlyCost,
          monthlyCostAfter: costAfter,
          monthlySavings: savings,
          suggestion: spec.suggestion,
          status: 'pending',
          projectId: pId,
        });
        created++;
      }
    }

    this.logger.log(`Optimization detection (inference) completed, ${created} new items created`);
    return { success: true, created };
  }

  private async detectWithRealData(
    utilMap: Map<string, { resourceId: string; resourceName: string; resourceType: string; instanceType: string | null; vendor: string | null; cpuAvg7D: number | null; cpuAvg30D: number | null; cpuMax7D: number | null; memoryAvg7D: number | null; riCoverage: string | null; spCoverage: string | null; status: string | null; projectId: string | null; dataSource: string | null }>,
    projectId?: string,
  ) {
    this.logger.log('Detecting optimizations with REAL utilization data');

    const prevSpec = (spec: string): string => {
      const sizeMap: Record<string, string> = {
        '24xlarge': '12xlarge', '12xlarge': '8xlarge',
        '8xlarge': '4xlarge', '4xlarge': '2xlarge', '2xlarge': 'xlarge',
        'xlarge': 'large', 'large': 'medium', 'medium': 'small',
        'small': 'micro', 'micro': 'nano',
      };
      for (const [from, to] of Object.entries(sizeMap)) {
        if (spec.endsWith(from)) return spec.slice(0, -from.length) + to;
      }
      return spec + '(上一档)';
    };

    const nextSpec = (spec: string): string => {
      const sizeMap: Record<string, string> = {
        'nano': 'micro', 'micro': 'small', 'small': 'medium',
        'medium': 'large', 'large': 'xlarge', 'xlarge': '2xlarge',
        '2xlarge': '4xlarge', '4xlarge': '8xlarge',
        '8xlarge': '12xlarge', '12xlarge': '24xlarge',
      };
      for (const [from, to] of Object.entries(sizeMap)) {
        if (spec.endsWith(from)) return spec.slice(0, -from.length) + to;
      }
      return spec + '(下一档)';
    };

    const costMap = new Map<string, number>();
    const costConditions = [eq(cloudCost.recordType, 'LinkedLineItem')];
    if (projectId) costConditions.push(eq(cloudCost.projectId, projectId));
    const costRows = await this.db
      .select({
        productCode: cloudCost.productCode,
        totalCost: sql<number>`COALESCE(SUM(${cloudCost.totalCost}), 0)`,
      })
      .from(cloudCost)
      .where(and(...costConditions))
      .groupBy(cloudCost.productCode);
    for (const r of costRows) {
      costMap.set(String(r.productCode ?? ''), Number(r.totalCost));
    }

    let created = 0;
    for (const [, util] of utilMap) {
      const instanceType = util.instanceType || 'unknown';
      const cpuAvg7d = Number(util.cpuAvg7D ?? 0);
      const cpuAvg30d = Number(util.cpuAvg30D ?? 0);
      const memAvg7d = Number(util.memoryAvg7D ?? 0);
      const isRunning = util.status === 'running';
      const isOnDemand = util.riCoverage === 'on_demand' || util.riCoverage === 'partial';

      const productCode = util.resourceType === 'EC2' ? 'AmazonEC2'
        : util.resourceType === 'RDS' ? 'AmazonRDS'
        : util.resourceType === 'ElastiCache' ? 'AmazonElasticCache'
        : util.resourceType === 'Redshift' ? 'AmazonRedshift'
        : util.resourceType === 'EKS' ? 'AmazonEKS'
        : `Amazon${util.resourceType}`;
      const monthlyCost = costMap.get(productCode) ?? 0;
      const dataSourceLabel = util.dataSource === 'cmdb' ? 'CMDB' : 'Cloud API';

      const findings: Array<{ category: string; current: string; recommended: string; suggestion: string; costAfter: number; savings: number }> = [];

      if (isRunning && cpuAvg7d < 5 && cpuAvg30d < 5) {
        const savingsRate = 0.9;
        const savings = monthlyCost * savingsRate;
        findings.push({
          category: 'idle_resource',
          current: `${instanceType}（CPU均值${cpuAvg7d.toFixed(1)}%）`,
          recommended: '释放闲置实例',
          suggestion: `基于${dataSourceLabel}真实监控数据，${instanceType}（${util.resourceName}）近7天CPU平均利用率仅${cpuAvg7d.toFixed(1)}%（30天均值${cpuAvg30d.toFixed(1)}%），属闲置资源。建议释放该实例，预计每月可节约${savings.toFixed(0)}元。`,
          costAfter: monthlyCost * (1 - savingsRate),
          savings,
        });
      }

      if (isRunning && cpuAvg7d >= 5 && cpuAvg7d < 20 && memAvg7d < 30) {
        const savingsRate = 0.5;
        const savings = monthlyCost * savingsRate;
        const downgraded = prevSpec(instanceType);
        findings.push({
          category: 'oversized',
          current: `${instanceType}（CPU均值${cpuAvg7d.toFixed(1)}%，内存${memAvg7d.toFixed(1)}%）`,
          recommended: downgraded,
          suggestion: `基于${dataSourceLabel}真实监控数据，${instanceType}（${util.resourceName}）CPU平均${cpuAvg7d.toFixed(1)}%，内存${memAvg7d.toFixed(1)}%，资源利用率偏低。建议降级至${downgraded}，预计每月可节约${savings.toFixed(0)}元。`,
          costAfter: monthlyCost * (1 - savingsRate),
          savings,
        });
      }

      if (isRunning && cpuAvg7d > 85) {
        const costAfter = monthlyCost * 2;
        const savings = -monthlyCost;
        const upgraded = nextSpec(instanceType);
        findings.push({
          category: 'undersized',
          current: `${instanceType}（CPU均值${cpuAvg7d.toFixed(1)}%）`,
          recommended: upgraded,
          suggestion: `基于${dataSourceLabel}真实监控数据，${instanceType}（${util.resourceName}）CPU持续${cpuAvg7d.toFixed(1)}%，存在性能瓶颈。建议升级至${upgraded}保障业务稳定，虽月增¥${Math.abs(savings).toFixed(0)}但可避免业务损失。`,
          costAfter,
          savings,
        });
      }

      if (isRunning && (util.resourceType === 'EC2' || util.resourceType === 'EKS') && cpuAvg7d < 35) {
        const savingsRate = util.resourceType === 'EKS' ? 0.35 : 0.3;
        const savings = monthlyCost * savingsRate;
        const recommended = util.resourceType === 'EKS' ? 'EKS Fargate无服务器模式' : 'Lambda/函数计算';
        findings.push({
          category: util.resourceType === 'EKS' ? 'modernizable' : 'paas_candidate',
          current: `${instanceType}（CPU均值${cpuAvg7d.toFixed(1)}%）`,
          recommended,
          suggestion: `基于${dataSourceLabel}真实监控数据，${instanceType}（${util.resourceName}）CPU平均仅${cpuAvg7d.toFixed(1)}%，利用率不足。建议迁移至${recommended}，预计每月可节约${savings.toFixed(0)}元。`,
          costAfter: monthlyCost * (1 - savingsRate),
          savings,
        });
      }

      if (isRunning && isOnDemand && monthlyCost > 500) {
        const savingsRate = 0.35;
        const savings = monthlyCost * savingsRate;
        findings.push({
          category: 'reserved_candidate',
          current: `${instanceType}（按需计费，${util.riCoverage}）`,
          recommended: 'Reserved Instance / Savings Plans',
          suggestion: `基于${dataSourceLabel}数据，${instanceType}（${util.resourceName}）当前为按需计费（${util.riCoverage}），月费¥${monthlyCost.toFixed(0)}。建议购买Reserved Instance或Savings Plans，预计每月可节约${savings.toFixed(0)}元（约35%折扣）。`,
          costAfter: monthlyCost * (1 - savingsRate),
          savings,
        });
      }

      for (const f of findings) {
        const existing = await this.db
          .select({ id: costOptimization.id })
          .from(costOptimization)
          .where(
            and(
              eq(costOptimization.productCode, productCode),
              eq(costOptimization.category, f.category),
              projectId ? eq(costOptimization.projectId, projectId) : undefined,
            ),
          )
          .limit(1);

        if (existing.length > 0) continue;

        await this.db.insert(costOptimization).values({
          productCode,
          productName: `${util.resourceName || instanceType}（${util.resourceType}）`,
          category: f.category,
          currentSpec: f.current,
          recommendedSpec: f.recommended,
          monthlyCostBefore: monthlyCost,
          monthlyCostAfter: f.costAfter,
          monthlySavings: f.savings,
          suggestion: f.suggestion,
          status: 'pending',
          projectId: projectId ?? null,
        });
        created++;
      }
    }

    this.logger.log(`Optimization detection (real data) completed, ${created} new items created`);
    return { success: true, created };
  }

  async syncBillsFromStorage(projectId?: string) {
    this.logger.log(`开始从对象存储同步账单数据${projectId ? ` (项目: ${projectId})` : ''}`);

    const allSyncConfigs = await this.db
      .select()
      .from(costConfigRule)
      .where(eq(costConfigRule.ruleType, 'storage_sync'));
    const syncConfigs = filterConfigRowsByProject(allSyncConfigs, projectId);

    if (!syncConfigs.length) {
      this.logger.log('未配置同步规则，跳过');
      return { synced: 0, reason: 'no_config' };
    }

    let totalSynced = 0;
    const results: Array<{ name: string; bucket: string; provider: string; synced: number; error?: string }> = [];

    for (const config of syncConfigs) {
      let storageConfig: { name: string; projectId: string; provider: string; bucketName: string; region: string; accessKeyId: string; secretAccessKey: string; roleArn: string; endpoint: string; filePathPrefix: string; enabled: boolean };
      try {
        const parsedDescription = JSON.parse(config.description || '{}');
        storageConfig = parsedDescription?.bucketName
          ? parsedDescription
          : JSON.parse(config.targetValue || '{}');
      } catch {
        this.logger.log(`存储配置 ${config.sourceKey} 解析失败，跳过`);
        results.push({ name: config.sourceKey, bucket: config.sourceKey, provider: 'unknown', synced: 0, error: 'invalid_config' });
        continue;
      }

      if (!storageConfig.enabled) {
        this.logger.log(`同步 ${storageConfig.bucketName} 已禁用，跳过`);
        results.push({ name: storageConfig.name || storageConfig.bucketName, bucket: storageConfig.bucketName, provider: storageConfig.provider || 'aws_s3', synced: 0, error: 'disabled' });
        continue;
      }

      const provider = storageConfig.provider || 'aws_s3';
      try {
        let bucketSynced = 0;
        if (provider === 'volcengine_tos') {
          bucketSynced = await this.syncFromTos(storageConfig, projectId);
        } else {
          bucketSynced = await this.syncFromS3(storageConfig, projectId);
        }
        totalSynced += bucketSynced;
        results.push({ name: storageConfig.name || storageConfig.bucketName, bucket: storageConfig.bucketName, provider, synced: bucketSynced });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        this.logger.error(`Bucket ${storageConfig.bucketName} 同步失败: ${errMsg}`);
        results.push({ name: storageConfig.name || storageConfig.bucketName, bucket: storageConfig.bucketName, provider, synced: 0, error: errMsg });
      }
    }

    this.logger.log(`对象存储同步完成，共导入 ${totalSynced} 条账单`);
    return { synced: totalSynced, details: results };
  }

  private async syncFromS3(
    s3Config: { name: string; projectId: string; bucketName: string; region: string; accessKeyId: string; secretAccessKey: string; roleArn: string; filePathPrefix: string },
    projectId?: string,
  ): Promise<number> {
    const { S3Client, ListObjectsV2Command, GetObjectCommand } = await import('@aws-sdk/client-s3');
    const { gunzipSync } = await import('node:zlib');
    const creds = await this.getS3Credentials(s3Config);
    const s3 = new S3Client({
      region: s3Config.region,
      credentials: {
        accessKeyId: creds.accessKeyId,
        secretAccessKey: creds.secretAccessKey,
        ...(creds.sessionToken ? { sessionToken: creds.sessionToken } : {}),
      },
    });

    const prefix = s3Config.filePathPrefix || '';
    const listResult = await s3.send(new ListObjectsV2Command({
      Bucket: s3Config.bucketName,
      Prefix: prefix,
    }));

    const objects = listResult.Contents?.filter(
      (obj: { Key?: string; Size?: number }) => {
        if (!obj.Key) return false;
        const key = obj.Key.toLowerCase();
        return key.endsWith('.csv') || key.endsWith('.csv.gz') || key.endsWith('.parquet');
      }
    ) ?? [];

    if (objects.length === 0) {
      this.logger.log(`S3 Bucket ${s3Config.bucketName} 中未找到CSV/Parquet文件`);
      return 0;
    }

    this.logger.log(`S3 Bucket ${s3Config.bucketName} 中发现 ${objects.length} 个账单文件，开始拉取`);

    let bucketSynced = 0;
    for (const obj of objects) {
      const key = obj.Key!;
      try {
        if (key.toLowerCase().endsWith('.parquet')) {
          this.logger.warn(`文件 ${key} 是 Parquet 格式，当前同步器暂不解析 Parquet，请先配置 CUR 输出 CSV/GZIP CSV`);
          continue;
        }
        const getResult = await s3.send(new GetObjectCommand({
          Bucket: s3Config.bucketName,
          Key: key,
        }));
        const body = getResult.Body;
        if (!body) continue;
        const bytes = await body.transformToByteArray();
        const rawBytes = key.toLowerCase().endsWith('.gz') ? gunzipSync(bytes) : bytes;
        const text = new TextDecoder().decode(rawBytes);
        const items = this.parseCsvToBillItems(text);
        if (items.length > 0) {
          await this.importBills(items, s3Config.projectId || projectId);
          bucketSynced += items.length;
          this.logger.log(`文件 ${key} 同步 ${items.length} 条账单`);
        }
      } catch (fileErr) {
        this.logger.error(`文件 ${key} 同步失败: ${fileErr instanceof Error ? fileErr.message : 'Unknown'}`);
      }
    }
    return bucketSynced;
  }

  private async syncFromTos(
    tosConfig: { name: string; projectId: string; bucketName: string; region: string; accessKeyId: string; secretAccessKey: string; endpoint: string; filePathPrefix: string },
    projectId?: string,
  ): Promise<number> {
    const { TosClient } = await import('@volcengine/tos-sdk');
    const { gunzipSync } = await import('node:zlib');
    const client = new TosClient({
      accessKeyId: tosConfig.accessKeyId,
      accessKeySecret: tosConfig.secretAccessKey,
      region: tosConfig.region,
      endpoint: tosConfig.endpoint,
    });

    const prefix = tosConfig.filePathPrefix || '';
    let truncated = true;
    let continuationToken = '';
    let bucketSynced = 0;

    while (truncated) {
      const listResult = await client.listObjectsType2({
        bucket: tosConfig.bucketName,
        prefix,
        continuationToken,
        maxKeys: 1000,
      });

      const objects = (listResult.data.Contents || []).filter(
        (obj: { Key?: string }) => {
          if (!obj.Key) return false;
          const key = obj.Key.toLowerCase();
          return key.endsWith('.csv') || key.endsWith('.csv.gz') || key.endsWith('.parquet');
        }
      );

      if (objects.length === 0 && !continuationToken) {
        this.logger.log(`TOS Bucket ${tosConfig.bucketName} 中未找到CSV/Parquet文件`);
        return 0;
      }

      this.logger.log(`TOS Bucket ${tosConfig.bucketName} 中发现 ${objects.length} 个账单文件，开始拉取`);

      for (const obj of objects) {
        const key = obj.Key!;
        try {
          if (key.toLowerCase().endsWith('.parquet')) {
            this.logger.warn(`TOS文件 ${key} 是 Parquet 格式，当前同步器暂不解析 Parquet，请先配置账单输出 CSV/GZIP CSV`);
            continue;
          }
          const getResult = await client.getObjectV2({
            bucket: tosConfig.bucketName,
            key,
            dataType: 'buffer',
          });
          const content = getResult.data.content;
          if (!content || content.length === 0) continue;
          const rawContent = key.toLowerCase().endsWith('.gz') ? gunzipSync(content) : content;
          const text = rawContent.toString('utf-8');
          const items = this.parseCsvToBillItems(text);
          if (items.length > 0) {
            await this.importBills(items, tosConfig.projectId || projectId);
            bucketSynced += items.length;
            this.logger.log(`TOS文件 ${key} 同步 ${items.length} 条账单`);
          }
        } catch (fileErr) {
          this.logger.error(`TOS文件 ${key} 同步失败: ${fileErr instanceof Error ? fileErr.message : 'Unknown'}`);
        }
      }

      truncated = listResult.data.IsTruncated ?? false;
      continuationToken = listResult.data.NextContinuationToken ?? '';
    }
    return bucketSynced;
  }

  async testTosConnection(dto: {
    configRuleId?: string;
    bucketName: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    endpoint?: string;
    filePathPrefix?: string;
  }) {
    const resolvedDto = await this.resolveStorageConnectionSecrets(dto);
    this.logger.log(`Testing TOS connection for bucket: ${resolvedDto.bucketName}, region: ${resolvedDto.region}, endpoint: ${resolvedDto.endpoint}`);

    if (!resolvedDto.endpoint) {
      throw new Error('火山引擎 TOS 需要提供 Endpoint 参数');
    }

    try {
      const { TosClient } = await import('@volcengine/tos-sdk');
      const client = new TosClient({
        accessKeyId: resolvedDto.accessKeyId,
        accessKeySecret: resolvedDto.secretAccessKey,
        region: resolvedDto.region,
        endpoint: resolvedDto.endpoint,
      });

      const result = await client.listObjectsType2({
        bucket: resolvedDto.bucketName,
        prefix: resolvedDto.filePathPrefix || '',
        maxKeys: 5,
      });

      const fileCount = result.data.Contents?.length ?? 0;
      this.logger.log(`TOS connection test passed for bucket: ${resolvedDto.bucketName}, found ${fileCount} objects`);
      return { success: true, message: `连接成功，Bucket中有 ${fileCount} 个文件${resolvedDto.filePathPrefix ? `（前缀: ${resolvedDto.filePathPrefix}）` : ''}` };
    } catch (error: unknown) {
      const err = error as { code?: number; message?: string };
      const errorCode = err.code ?? 'Unknown';
      this.logger.error(`TOS connection test failed: code=${errorCode}, msg=${err.message}`);

      let userMessage: string;
      if (err.message?.includes('NoSuchBucket') || errorCode === 404) {
        userMessage = `Bucket "${resolvedDto.bucketName}" 不存在，请确认Bucket名称和Region是否正确`;
      } else if (err.message?.includes('AccessDenied') || errorCode === 403) {
        userMessage = 'TOS凭证没有访问该Bucket的权限，请检查Access Key是否拥有tos:ListBucket权限';
      } else if (err.message?.includes('InvalidAccessKeyId') || errorCode === 401) {
        userMessage = 'Access Key ID无效，请检查是否输入正确';
      } else if (err.message?.includes('SignatureDoesNotMatch') || err.message?.includes('Signature')) {
        userMessage = 'Secret Access Key不匹配，请检查是否输入正确';
      } else if (err.message?.includes('ECONNREFUSED') || err.message?.includes('ENOTFOUND') || err.message?.includes('ETIMEDOUT')) {
        userMessage = `无法连接到TOS服务(${resolvedDto.endpoint})，请检查Endpoint是否正确以及网络是否可达`;
      } else {
        userMessage = `TOS连接失败: ${err.message || errorCode}`;
      }
      throw new Error(userMessage);
    }
  }

  private async resolveStorageConnectionSecrets<T extends {
    configRuleId?: string;
    accessKeyId: string;
    secretAccessKey: string;
  }>(dto: T): Promise<T> {
    if (!dto.configRuleId) return dto;
    if (dto.accessKeyId !== REDACTED_VALUE && dto.secretAccessKey !== REDACTED_VALUE) return dto;

    const rows = await this.db
      .select({ description: costConfigRule.description })
      .from(costConfigRule)
      .where(eq(costConfigRule.id, dto.configRuleId))
      .limit(1);

    const rawDescription = rows[0]?.description;
    if (!rawDescription) return dto;

    try {
      const stored = JSON.parse(rawDescription) as Partial<T>;
      return {
        ...dto,
        accessKeyId: dto.accessKeyId === REDACTED_VALUE && typeof stored.accessKeyId === 'string'
          ? stored.accessKeyId
          : dto.accessKeyId,
        secretAccessKey: dto.secretAccessKey === REDACTED_VALUE && typeof stored.secretAccessKey === 'string'
          ? stored.secretAccessKey
          : dto.secretAccessKey,
      };
    } catch {
      return dto;
    }
  }

  private async getS3Credentials(dto: {
    accessKeyId: string;
    secretAccessKey: string;
    roleArn?: string;
    region: string;
  }) {
    if (!dto.roleArn) {
      return { accessKeyId: dto.accessKeyId, secretAccessKey: dto.secretAccessKey };
    }

    this.logger.log(`Assuming role: ${dto.roleArn}`);
    const { STSClient, AssumeRoleCommand } = await import('@aws-sdk/client-sts');
    const sts = new STSClient({
      region: dto.region,
      credentials: { accessKeyId: dto.accessKeyId, secretAccessKey: dto.secretAccessKey },
    });

    const roleSessionName = `cloud-cost-sync-${Date.now()}`;
    const result = await sts.send(new AssumeRoleCommand({
      RoleArn: dto.roleArn,
      RoleSessionName: roleSessionName,
      DurationSeconds: 3600,
    }));

    const creds = result.Credentials;
    if (!creds?.AccessKeyId || !creds?.SecretAccessKey) {
      throw new Error(`AssumeRole 失败: 未返回有效凭证。请确认角色 ${dto.roleArn} 的信任策略允许账号 ${dto.accessKeyId} 进行 AssumeRole`);
    }

    this.logger.log(`AssumeRole succeeded, session expires at ${creds.Expiration?.toISOString()}`);
    return {
      accessKeyId: creds.AccessKeyId,
      secretAccessKey: creds.SecretAccessKey,
      sessionToken: creds.SessionToken,
    };
  }

  async testS3Connection(dto: {
    configRuleId?: string;
    bucketName: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    roleArn?: string;
    filePathPrefix?: string;
  }) {
    const resolvedDto = await this.resolveStorageConnectionSecrets(dto);
    this.logger.log(`Testing S3 connection for bucket: ${resolvedDto.bucketName}, region: ${resolvedDto.region}${resolvedDto.roleArn ? `, role: ${resolvedDto.roleArn}` : ''}`);

    const { S3Client, ListObjectsV2Command } = await import('@aws-sdk/client-s3');

    const tryConnect = async (region: string) => {
      const creds = await this.getS3Credentials({ ...resolvedDto, region });
      const s3 = new S3Client({
        region,
        credentials: {
          accessKeyId: creds.accessKeyId,
          secretAccessKey: creds.secretAccessKey,
          ...(creds.sessionToken ? { sessionToken: creds.sessionToken } : {}),
        },
      });
      const prefix = resolvedDto.filePathPrefix || '';
      return s3.send(new ListObjectsV2Command({
        Bucket: resolvedDto.bucketName,
        Prefix: prefix,
        MaxKeys: 5,
      }));
    };

    try {
      const result = await tryConnect(resolvedDto.region);
      const fileCount = result.Contents?.length ?? 0;
      this.logger.log(`S3 connection test passed for bucket: ${resolvedDto.bucketName}, found ${fileCount} objects`);
      return { success: true, message: `连接成功，Bucket中有 ${fileCount} 个文件${resolvedDto.filePathPrefix ? `（前缀: ${resolvedDto.filePathPrefix}）` : ''}` };
    } catch (error: unknown) {
      const err = error as { name?: string; message?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
      const errorCode = err.name || err.Code || 'Unknown';
      const httpStatus = err.$metadata?.httpStatusCode;

      if ((httpStatus === 301 || errorCode === 'PermanentRedirect') && resolvedDto.region.startsWith('cn-')) {
        const alternateRegion = resolvedDto.region === 'cn-northwest-1' ? 'cn-north-1' : 'cn-northwest-1';
        this.logger.log(`Bucket not in ${resolvedDto.region}, auto-retrying with ${alternateRegion}`);
        try {
          const retryResult = await tryConnect(alternateRegion);
          const fileCount = retryResult.Contents?.length ?? 0;
          this.logger.log(`S3 connection test passed with region ${alternateRegion}`);
          return {
            success: true,
            message: `连接成功（自动检测到正确区域: ${alternateRegion}），Bucket中有 ${fileCount} 个文件`,
            suggestedRegion: alternateRegion,
          };
        } catch (retryErr: unknown) {
          const retryError = retryErr as { name?: string; message?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
          const retryErrorCode = retryError.name || retryError.Code || 'Unknown';
          this.logger.error(
            `Retry with ${alternateRegion} also failed: code=${retryErrorCode}, msg=${retryError.message}`
          );

          if (retryErrorCode === 'AccessDenied') {
            throw new Error(
            `已自动检测到正确区域 ${alternateRegion}，但凭证没有访问该Bucket的权限。请检查Access Key的IAM策略是否包含s3:ListBucket权限，并将Region修改为 ${alternateRegion}`
            );
          }
          if (retryErrorCode === 'NoSuchBucket') {
            throw new Error(
              `Bucket "${resolvedDto.bucketName}" 在 ${resolvedDto.region} 和 ${alternateRegion} 都不存在，请确认Bucket名称是否正确`
            );
          }
          throw new Error(
            `Bucket不在 ${resolvedDto.region}，自动尝试 ${alternateRegion} 也失败(${retryError.message || retryErrorCode})。请在AWS控制台确认Bucket所在区域后修改Region配置`
          );
        }
      }

      let userMessage: string;
      if (err.message?.includes('AssumeRole 失败')) {
        userMessage = err.message;
      } else if (errorCode === 'AccessDenied' && resolvedDto.roleArn && err.message?.includes('sts')) {
        userMessage = `AssumeRole 被拒绝：账号无权扮演角色 ${resolvedDto.roleArn}。请在AWS IAM中检查角色的信任关系是否包含当前 Access Key 所属账号`;
      } else if (errorCode === 'NoSuchBucket') {
        userMessage = `Bucket "${resolvedDto.bucketName}" 不存在，请确认Bucket名称和Region是否正确`;
      } else if (errorCode === 'AccessDenied') {
        userMessage = 'AWS凭证没有访问该Bucket的权限，请检查Access Key的IAM策略是否包含s3:ListBucket权限';
      } else if (errorCode === 'InvalidAccessKeyId') {
        userMessage = 'Access Key ID无效，请检查是否输入正确';
      } else if (errorCode === 'SignatureDoesNotMatch') {
        userMessage = 'Secret Access Key不匹配，请检查是否输入正确';
      } else if (err.message?.includes('ECONNREFUSED') || err.message?.includes('ENOTFOUND') || err.message?.includes('ETIMEDOUT') || err.message?.includes('fetch failed') || err.message?.includes('NetworkError') || errorCode === 'UnknownError') {
        userMessage = `无法连接到AWS S3服务(${resolvedDto.region})，可能是网络限制导致服务端无法访问公网。技术详情: ${err.message}`;
      } else {
        userMessage = `S3连接失败: ${err.message || errorCode}`;
      }

      this.logger.error(
        `S3 connection test failed: code=${errorCode}, status=${httpStatus}, msg=${err.message}`
      );
      throw new Error(userMessage);
    }
  }

  private parseCsvToBillItems(csvText: string): Array<{
    accountId: string;
    resourceType: string;
    costDate: string;
    amount: number;
    belongCompany: string;
    costCenter: string;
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
  }> {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) return [];

    // Parse CSV with proper quoted field handling
    const parseCsvLine = (line: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current.trim());
      return result;
    };

    const headers = parseCsvLine(lines[0]);
    const items: Array<{
      accountId: string;
      resourceType: string;
      costDate: string;
      amount: number;
      belongCompany: string;
      costCenter: string;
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
    }> = [];

    for (let i = 1; i < lines.length; i++) {
      const values = parseCsvLine(lines[i]);
      const row: Record<string, string> = {};
      headers.forEach((h: string, idx: number) => {
        row[h] = values[idx] ?? '';
      });

      // Try AWS CSV fields first, then fallback to generic fields
      const linkedAccountId = row['LinkedAccountId'] ?? row['lineItem/UsageAccountId'] ?? row['accountId'] ?? row['账号ID'] ?? '';
      const payerAccountId = row['PayerAccountId'] ?? row['bill/PayerAccountId'] ?? '';
      const rawAccountName = row['LinkedAccountName'] ?? row['lineItem/UsageAccountName'] ?? '';
      const linkedAccountName = rawAccountName || (linkedAccountId === payerAccountId && payerAccountId ? 'Payer' : '');
      const productCode = row['ProductCode'] ?? row['product/ProductCode'] ?? row['lineItem/ProductCode'] ?? row['resourceType'] ?? row['资源类型'] ?? '';
      const productName = row['ProductName'] ?? row['product/ProductName'] ?? '';
      const costDate = (
        row['BillingPeriodStartDate']?.split(' ')[0] ??
        row['bill/BillingPeriodStartDate']?.split('T')[0] ??
        row['lineItem/UsageStartDate']?.split('T')[0] ??
        row['costDate'] ??
        row['费用日期'] ??
        ''
      ).replace(/\//g, '-');
      const totalCost = parseFloat(
        row['TotalCost'] ??
        row['lineItem/UnblendedCost'] ??
        row['lineItem/NetUnblendedCost'] ??
        row['pricing/publicOnDemandCost'] ??
        row['amount'] ??
        row['金额'] ??
        '0'
      );

      if (!linkedAccountId && !productCode) continue;
      if (!costDate || isNaN(totalCost)) continue;

      items.push({
        accountId: linkedAccountId,
        resourceType: productCode,
        costDate,
        amount: totalCost,
        belongCompany: row['belongCompany'] ?? row['所属公司'] ?? '',
        costCenter: row['costCenter'] ?? row['成本中心'] ?? '',
        invoiceId: row['InvoiceID'] ?? row['bill/InvoiceId'] ?? '',
        payerAccountId,
        linkedAccountId,
        linkedAccountName,
        recordType: row['RecordType'] ?? row['lineItem/LineItemType'] ?? '',
        productCode,
        productName,
        usageType: row['UsageType'] ?? row['lineItem/UsageType'] ?? '',
        itemDescription: row['ItemDescription'] ?? row['lineItem/LineItemDescription'] ?? '',
        usageQuantity: parseFloat(row['UsageQuantity'] ?? row['lineItem/UsageAmount'] ?? '0'),
        costBeforeTax: parseFloat(row['CostBeforeTax'] ?? row['lineItem/UnblendedCost'] ?? '0'),
        credits: parseFloat(row['Credits'] ?? '0'),
        taxAmount: parseFloat(row['TaxAmount'] ?? '0'),
        taxType: row['TaxType'] ?? row['lineItem/TaxType'] ?? '',
        totalCost,
        currencyCode: row['CurrencyCode'] ?? row['lineItem/CurrencyCode'] ?? 'CNY',
      });
    }

    return items;
  }

  async testCloudApiConnection(
    config: OptimizationCloudApiConfig,
  ): Promise<CloudApiTestResult> {
    this.logger.log(`Testing cloud API connection for provider: ${config.provider}, region: ${config.region}`);
    try {
      const result = await this.cloudApiService.testConnection({
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        region: config.region,
        roleArn: config.roleArn || undefined,
      });
      return {
        success: result.success,
        message: result.message,
        instanceCount: result.instanceCount,
        region: config.region,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Cloud API connection test failed: ${errMsg}`);
      return { success: false, message: `连接测试失败: ${errMsg}` };
    }
  }

  async syncCloudApiInventory(
    config: OptimizationCloudApiConfig,
    projectId?: string,
  ): Promise<OptimizationSyncResult> {
    this.logger.log(`Syncing cloud API inventory for region: ${config.region}${projectId ? `, project: ${projectId}` : ''}`);
    try {
      const instances = await this.cloudApiService.fetchInstanceInventory({
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        region: config.region,
        roleArn: config.roleArn || undefined,
      });

      let syncedCount = 0;
      for (const inst of instances) {
        const existing = await this.db
          .select({ id: resourceUtilization.id })
          .from(resourceUtilization)
          .where(eq(resourceUtilization.resourceId, inst.instanceId))
          .limit(1);

        const pId = projectId ?? null;
        if (existing.length > 0) {
          await this.db
            .update(resourceUtilization)
            .set({
              resourceName: inst.instanceName,
              instanceType: inst.instanceType,
              region: inst.region,
              status: inst.state,
              updatedAt: new Date(),
            })
            .where(eq(resourceUtilization.id, existing[0].id));
        } else {
          await this.db.insert(resourceUtilization).values({
            resourceId: inst.instanceId,
            resourceName: inst.instanceName,
            resourceType: 'EC2',
            vendor: 'AWS',
            instanceType: inst.instanceType,
            region: inst.region,
            status: inst.state,
            projectId: pId,
            dataSource: 'api',
          });
        }
        syncedCount++;
      }

      this.logger.log(`Cloud API inventory sync completed, ${syncedCount} items synced`);
      return { success: true, inventorySynced: syncedCount, message: `成功同步 ${syncedCount} 条实例清单数据` };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Cloud API inventory sync failed: ${errMsg}`);
      return { success: false, message: `清单同步失败: ${errMsg}` };
    }
  }

  async syncCloudApiMetrics(
    config: OptimizationCloudApiConfig,
    projectId?: string,
  ): Promise<OptimizationSyncResult> {
    this.logger.log(`Syncing cloud API metrics for region: ${config.region}${projectId ? `, project: ${projectId}` : ''}`);
    try {
      const conditions = [eq(resourceUtilization.dataSource, 'api')];
      if (projectId) conditions.push(eq(resourceUtilization.projectId, projectId));
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const records = await this.db
        .select({
          id: resourceUtilization.id,
          resourceId: resourceUtilization.resourceId,
        })
        .from(resourceUtilization)
        .where(whereClause);

      if (records.length === 0) {
        return { success: true, metricsSynced: 0, message: '未找到需要同步指标的资源' };
      }

      const instanceIds = records.map((r: { resourceId: string }) => r.resourceId);

      const [cpuMetrics, memoryMetrics, networkMetrics] = await Promise.all([
        this.cloudApiService.fetchCpuMetrics({
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          region: config.region,
          roleArn: config.roleArn || undefined,
        }, instanceIds, 7),
        this.cloudApiService.fetchMemoryMetrics({
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          region: config.region,
          roleArn: config.roleArn || undefined,
        }, instanceIds, 7),
        this.cloudApiService.fetchNetworkMetrics({
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          region: config.region,
          roleArn: config.roleArn || undefined,
        }, instanceIds, 7),
      ]);

      let updatedCount = 0;
      for (const record of records) {
        const cpu = cpuMetrics[record.resourceId];
        const mem = memoryMetrics[record.resourceId];
        const net = networkMetrics[record.resourceId];

        if (cpu || mem || net) {
          const updateData: Record<string, unknown> = { updatedAt: new Date() };
          if (cpu) {
            updateData.cpuAvg7D = cpu.avg;
            updateData.cpuMax7D = cpu.max;
          }
          if (mem) {
            updateData.memoryAvg7D = mem.avg;
          }
          if (net) {
            updateData.networkIn7D = net.inRate;
            updateData.networkOut7D = net.outRate;
          }

          await this.db
            .update(resourceUtilization)
            .set(updateData)
            .where(eq(resourceUtilization.id, record.id));
          updatedCount++;
        }
      }

      this.logger.log(`Cloud API metrics sync completed, ${updatedCount} items updated`);
      return { success: true, metricsSynced: updatedCount, message: `成功同步 ${updatedCount} 条资源指标数据` };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Cloud API metrics sync failed: ${errMsg}`);
      return { success: false, message: `指标同步失败: ${errMsg}` };
    }
  }

  async syncCmdbForOptimization(projectId?: string): Promise<OptimizationSyncResult> {
    this.logger.log(`Syncing CMDB data for optimization${projectId ? `, project: ${projectId}` : ''}`);
    try {
      const conditions = [];
      if (projectId) conditions.push(eq(cloudAsset.projectId, projectId));
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const assets = await this.db
        .select()
        .from(cloudAsset)
        .where(whereClause);

      let syncedCount = 0;
      for (const asset of assets) {
        const existing = await this.db
          .select({ id: resourceUtilization.id })
          .from(resourceUtilization)
          .where(eq(resourceUtilization.resourceId, asset.resourceId))
          .limit(1);

        const pId = projectId ?? null;
        if (existing.length > 0) {
          await this.db
            .update(resourceUtilization)
            .set({
              resourceName: asset.resourceName,
              resourceType: asset.type,
              vendor: asset.vendor,
              status: asset.status,
              projectId: pId,
              updatedAt: new Date(),
            })
            .where(eq(resourceUtilization.id, existing[0].id));
        } else {
          await this.db.insert(resourceUtilization).values({
            resourceId: asset.resourceId,
            resourceName: asset.resourceName,
            resourceType: asset.type,
            vendor: asset.vendor,
            instanceType: this.extractInstanceType(asset.resourceName, asset.type),
            status: asset.status,
            projectId: pId,
            dataSource: 'cmdb',
          });
        }
        syncedCount++;
      }

      this.logger.log(`CMDB sync for optimization completed, ${syncedCount} items synced`);
      return { success: true, cmdbSynced: syncedCount, message: `成功从 CMDB 同步 ${syncedCount} 条资产数据` };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`CMDB sync for optimization failed: ${errMsg}`);
      return { success: false, message: `CMDB 同步失败: ${errMsg}` };
    }
  }

  async getResourceUtilization(
    projectId?: string,
    resourceType?: string,
  ): Promise<ResourceUtilizationResponse> {
    this.logger.log(`Getting resource utilization, projectId: ${projectId ?? 'all'}, resourceType: ${resourceType ?? 'all'}`);

    const conditions = [];
    if (projectId) conditions.push(eq(resourceUtilization.projectId, projectId));
    if (resourceType) conditions.push(eq(resourceUtilization.resourceType, resourceType));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(resourceUtilization)
      .where(whereClause)
      .orderBy(desc(resourceUtilization.createdAt));

    const items = rows.map((row) => ({
      id: row.id,
      resourceId: row.resourceId,
      resourceName: row.resourceName ?? '',
      resourceType: row.resourceType ?? '',
      instanceType: row.instanceType ?? '',
      cpuAvg7d: Number(row.cpuAvg7D ?? 0),
      cpuAvg30d: Number(row.cpuAvg30D ?? 0),
      memoryAvg7d: Number(row.memoryAvg7D ?? 0),
      riCoverage: row.riCoverage ?? 'on_demand',
      status: row.status ?? 'running',
      dataSource: row.dataSource ?? 'api',
    }));

    return { items, total: items.length };
  }

  private extractInstanceType(resourceName: string, type: string): string {
    const match = resourceName.match(/\b([a-z0-9]+\.[a-z0-9]+[a-z0-9.]*\b)/i);
    if (match) return match[1];
    return type;
  }
}
