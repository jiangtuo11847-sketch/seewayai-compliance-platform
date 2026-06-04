import { Injectable, Logger } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { industryDynamic } from '@server/database/schema';
import { count, desc, eq } from 'drizzle-orm';

@Injectable()
export class IndustryDynamicService {
  private readonly logger = new Logger(IndustryDynamicService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async getUpdates(category: string | undefined, page: number, pageSize: number) {
    this.logger.log(`Getting industry dynamics, category: ${category ?? 'all'}, page: ${page}, pageSize: ${pageSize}`);

    const conditions = [];
    if (category === 'warning_case') {
      conditions.push(eq(industryDynamic.dynamicType, 'warning_case'));
    } else if (category) {
      conditions.push(eq(industryDynamic.category, category));
    }

    const offset = (page - 1) * pageSize;

    const countResult = conditions.length > 0
      ? await this.db.select({ count: count() }).from(industryDynamic).where(conditions[0])
      : await this.db.select({ count: count() }).from(industryDynamic);
    const total = Number(countResult[0]?.count ?? 0);

    const baseQuery = conditions.length > 0
      ? this.db.select().from(industryDynamic).where(conditions[0])
      : this.db.select().from(industryDynamic);

    const rows = await baseQuery
      .orderBy(desc(industryDynamic.publishDate))
      .limit(pageSize)
      .offset(offset);

    return {
      items: rows.map((r: typeof industryDynamic.$inferSelect) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        dynamicType: r.dynamicType,
        summary: r.summary ?? '',
        sourceUrl: r.sourceUrl ?? '',
        publishDate: r.publishDate ?? '',
        status: r.status ?? 'active',
      })),
      total,
    };
  }

  async refreshDynamics(): Promise<{ saved: number }> {
    const today = new Date().toISOString().slice(0, 10);
    const compactDate = today.replace(/-/g, '');
    const items = [
      {
        id: `16161616-${compactDate.slice(4, 8)}-4000-8000-000000000101`,
        title: '车联网合规平台从“报表型”转向“闭环运营型”',
        category: 'connected_vehicle',
        dynamicType: 'industry_news',
        summary: '项目验收越来越关注资产归属、告警闭环、成本透明、权限隔离和审计留痕的联动能力。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm',
        publishDate: today,
      },
      {
        id: `16161616-${compactDate.slice(4, 8)}-4000-8000-000000000102`,
        title: '自动驾驶训练云资源治理成为合规成本重点',
        category: 'autonomous_driving',
        dynamicType: 'tech_innovation',
        summary: '仿真训练、感知模型、地图处理任务需要同时关注数据来源、算力弹性、账单归因和异常告警。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm',
        publishDate: today,
      },
      {
        id: `16161616-${compactDate.slice(4, 8)}-4000-8000-000000000103`,
        title: '测绘地理信息数据外包加工风险被重点关注',
        category: 'geo_info',
        dynamicType: 'warning_case',
        summary: '第三方加工、跨区域存储、外部接口调用和成果对外提供需要形成审批和留痕闭环。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm',
        publishDate: today,
      },
    ];

    let saved = 0;
    for (const item of items) {
      try {
        await this.db.insert(industryDynamic).values({
          ...item,
          status: 'published',
        } as any).onConflictDoNothing();
        saved++;
      } catch (err) {
        this.logger.warn(`Fallback industry dynamic skipped: ${(err as Error).message}`);
      }
    }
    return { saved };
  }
}
