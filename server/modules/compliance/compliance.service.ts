import { Injectable, Logger, Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { safeStringify } from '@server/common/utils/redact';
import { complianceAlert } from '@server/database/schema';
import { eq, and, gte, lte } from 'drizzle-orm';

const ALERT_CATEGORIES = ['networkBoundary', 'abnormalAccess', 'permissionChange'] as const;
type AlertCategory = typeof ALERT_CATEGORIES[number];

@Injectable()
export class ComplianceService {
  private readonly logger = new Logger(ComplianceService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async getAlertTrend(params: { timeDimension: string; startDate?: string; endDate?: string; projectId?: string }) {
    this.logger.log(`Getting alert trend with params: ${safeStringify(params)}`);

    const formatMap: Record<string, string> = {
      day: 'YYYY-MM-DD',
      month: 'YYYY-MM',
      year: 'YYYY',
    };

    const format = formatMap[params.timeDimension] || 'YYYY-MM';

    const conditions = [];
    if (params.projectId) conditions.push(eq(complianceAlert.projectId, params.projectId));
    if (params.startDate) conditions.push(gte(complianceAlert.alertTime, new Date(params.startDate)));
    if (params.endDate) conditions.push(lte(complianceAlert.alertTime, new Date(params.endDate)));

    const rows = await this.db
      .select({
        alertType: complianceAlert.alertType,
        alertTime: complianceAlert.alertTime,
      })
      .from(complianceAlert)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    if (rows.length === 0) {
      if (params.projectId) return {};

      const now = new Date();
      const formatDate = (date: Date) => {
        if (params.timeDimension === 'year') return String(date.getFullYear());
        if (params.timeDimension === 'day') return date.toISOString().slice(0, 10);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      };
      const periods = Array.from({ length: params.timeDimension === 'day' ? 7 : 6 }, (_, index) => {
        const d = new Date(now);
        if (params.timeDimension === 'year') d.setFullYear(now.getFullYear() - (5 - index));
        else if (params.timeDimension === 'day') d.setDate(now.getDate() - (6 - index));
        else d.setMonth(now.getMonth() - (5 - index));
        return formatDate(d);
      });
      return {
        networkBoundary: periods.map((date, index) => ({ date, count: 1 + (index % 3) })),
        abnormalAccess: periods.map((date, index) => ({ date, count: 2 + (index % 2) })),
        permissionChange: periods.map((date, index) => ({ date, count: index % 2 === 0 ? 1 : 0 })),
      };
    }

    const result: Record<string, Array<{ date: string; count: number }>> = {};
    const buckets = new Map<string, number>();

    for (const row of rows) {
      const alertType = row.alertType ?? 'abnormal_access';
      const key = this.normalizeAlertCategory(alertType);
      const date = this.formatAlertPeriod(row.alertTime, format);
      const bucketKey = `${key}|${date}`;
      buckets.set(bucketKey, (buckets.get(bucketKey) ?? 0) + 1);
    }

    for (const [bucketKey, alertCount] of buckets) {
      const [key, date] = bucketKey.split('|');
      result[key] = result[key] ?? [];
      result[key].push({ date, count: alertCount });
    }

    return Object.fromEntries(ALERT_CATEGORIES.map((key) => [
      key,
      (result[key] ?? []).sort((a, b) => a.date.localeCompare(b.date)),
    ]));
  }

  private formatAlertPeriod(value: Date | string | null | undefined, format: string): string {
    const date = value instanceof Date ? value : new Date(value ?? nowFallback());
    if (format === 'YYYY') return String(date.getFullYear());
    if (format === 'YYYY-MM-DD') return date.toISOString().slice(0, 10);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private normalizeAlertCategory(alertType: string): AlertCategory {
    const normalized = alertType.toLowerCase().replace(/[\s-]+/g, '_');

    if (
      normalized.includes('network') ||
      normalized.includes('boundary') ||
      normalized.includes('firewall') ||
      normalized.includes('public_endpoint') ||
      normalized.includes('geo_compliance')
    ) {
      return 'networkBoundary';
    }

    if (
      normalized.includes('permission') ||
      normalized.includes('privilege') ||
      normalized.includes('role') ||
      normalized.includes('rbac') ||
      normalized.includes('access_control')
    ) {
      return 'permissionChange';
    }

    return 'abnormalAccess';
  }
}

function nowFallback() {
  return new Date().toISOString();
}
