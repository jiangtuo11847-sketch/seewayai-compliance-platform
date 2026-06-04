import { Injectable, Inject, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase, CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import { regulationUpdate } from '@server/database/schema';
import { and, count, desc, eq, gte } from 'drizzle-orm';
import { REGULATION_LIBRARY } from './regulation-library';

@Injectable()
export class RegulationService {
  private readonly logger = new Logger(RegulationService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject() private readonly capabilityService: CapabilityService,
  ) {}

  private getHalfYearCutoffDate() {
    const date = new Date();
    date.setMonth(date.getMonth() - 6);
    return date.toISOString().slice(0, 10);
  }

  async getUpdates(category: string | undefined, page: number, pageSize: number) {
    this.logger.log(`Getting regulation updates, category: ${category ?? 'all'}, page: ${page}, pageSize: ${pageSize}`);

    const conditions = [gte(regulationUpdate.publishDate, this.getHalfYearCutoffDate())];
    if (category) conditions.push(eq(regulationUpdate.category, category));
    const whereClause = and(...conditions);

    const offset = (page - 1) * pageSize;

    const countResult = await this.db.select({ count: count() }).from(regulationUpdate).where(whereClause);
    const total = Number(countResult[0]?.count ?? 0);

    const rows = await this.db.select().from(regulationUpdate).where(whereClause)
      .orderBy(desc(regulationUpdate.publishDate))
      .limit(pageSize)
      .offset(offset);

    return {
      items: rows.map((r: typeof regulationUpdate.$inferSelect) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        summary: r.summary ?? '',
        sourceUrl: r.sourceUrl ?? '',
        publishDate: r.publishDate ?? '',
        status: r.status ?? 'active',
      })),
      total,
    };
  }

  getLibrary(category: string | undefined, keyword: string | undefined, level: string | undefined, page: number, pageSize: number) {
    const normalizedKeyword = keyword?.trim().toLowerCase() ?? '';
    const filtered = REGULATION_LIBRARY.filter((item) => {
      if (category && item.category !== category) return false;
      if (level && item.level !== level) return false;
      if (!normalizedKeyword) return true;
      const haystack = [
        item.title,
        item.authority,
        item.level,
        item.summary,
        ...item.tags,
        ...item.applicableScenarios,
        ...item.keyRequirements,
        ...item.platformActions,
      ].join(' ').toLowerCase();
      return haystack.includes(normalizedKeyword);
    });

    const offset = (page - 1) * pageSize;
    return {
      items: filtered.slice(offset, offset + pageSize),
      total: filtered.length,
    };
  }

  getLibraryDetail(id: string) {
    const item = REGULATION_LIBRARY.find((regulation) => regulation.id === id);
    return item ?? null;
  }

  async searchAndSaveRegulations(): Promise<{ saved: number }> {
    this.logger.log('Starting regulation search and save');

    let fullSummary = '';
    try {
      const plugin = this.capabilityService.load('regulatory_dynamic_search_1');
      const currentYear = new Date().getFullYear();
      const stream = await plugin.callStream('searchSummary', {
        additional_query: `${currentYear} 最新发布 最近半年 政策法规`,
      });

      for await (const chunk of stream as AsyncIterable<{ summary?: string }>) {
        if (chunk.summary) {
          fullSummary += chunk.summary;
        }
      }
    } catch (err) {
      this.logger.error(`Plugin call failed: ${(err as Error).message}`);
      return this.saveFallbackRegulations();
    }

    if (!fullSummary.trim()) {
      this.logger.warn('Empty search result, skipping save');
      return this.saveFallbackRegulations();
    }

    const items = this.parseSearchResult(fullSummary);
    if (items.length === 0) {
      this.logger.warn('No structured items parsed from search result');
      return this.saveFallbackRegulations();
    }

    let saved = 0;
    for (const item of items) {
      try {
        await this.db.insert(regulationUpdate).values({
          title: item.title,
          category: item.category,
          summary: item.summary,
          sourceUrl: item.sourceUrl ?? '',
          publishDate: item.publishDate ?? new Date().toISOString().slice(0, 10),
          status: 'active',
        });
        saved++;
      } catch (err) {
        this.logger.error(`Failed to save regulation: ${(err as Error).message}`);
      }
    }

    this.logger.log(`Saved ${saved} regulation updates`);
    return { saved };
  }

  async askComplianceQuestion(question: string): Promise<{ content: string; source: 'doubao' | 'plugin' | 'local_rules'; diagnostic?: string }> {
    const q = question.trim();
    if (!q) return { content: '请输入需要咨询的合规问题。', source: 'local_rules' };
    const prompt = this.buildCompliancePrompt(q);

    const doubaoResult = await this.askDoubao(prompt);
    if (doubaoResult.content) {
      return { content: doubaoResult.content, source: 'doubao' };
    }

    try {
      const plugin = this.capabilityService.load('ai_compliance_qa_automotive_cyber_1');
      const output = await plugin.call('textGenerate', {
        question: prompt,
      }) as { content?: string; response?: string };
      const content = output.content || output.response;
      if (content?.trim()) return { content, source: 'plugin' };
    } catch (err) {
      this.logger.warn(`AI compliance QA unavailable, using local rules: ${(err as Error).message}`);
    }
    const diagnostic = doubaoResult.diagnostic ?? '未配置或未成功调用豆包模型';
    return {
      content: [
        `【未命中豆包模型，当前为本地规则兜底】`,
        `原因：${diagnostic}`,
        '',
        this.buildLocalComplianceAnswer(q),
      ].join('\n'),
      source: 'local_rules',
      diagnostic,
    };
  }

  private buildCompliancePrompt(question: string) {
    return [
      '你是车联网、自动驾驶、地理信息测绘、网络安全和数据合规方向的企业合规顾问。',
      '请用中文回答，禁止泛泛而谈，必须结合企业合规落地。',
      '输出结构固定为：',
      '1. 结论',
      '2. 适用场景判断',
      '3. 关键合规要求',
      '4. 平台落地动作',
      '5. 需要补充确认的问题',
      '涉及法规依据时，只写法规/制度名称和合规方向，不要编造具体条款号。',
      '回答要覆盖项目、资产、云成本、运维告警、权限、合同证书这些平台模块如何落地。',
      `用户问题：${question}`,
    ].join('\n');
  }

  private async askDoubao(prompt: string): Promise<{ content: string | null; diagnostic?: string }> {
    const apiKey = process.env.ARK_API_KEY;
    if (!apiKey) return { content: null, diagnostic: 'ARK_API_KEY 未配置' };

    const baseUrl = (process.env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/$/, '');
    const model = process.env.ARK_MODEL || 'doubao-seed-2-0-lite-260215';

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: '你是严谨的企业合规顾问，专注车联网、自动驾驶、地理信息测绘、网络安全和数据合规。',
            },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!response.ok) {
        const body = await response.text();
        const diagnostic = `豆包接口返回 ${response.status}: ${body.slice(0, 300)}`;
        this.logger.warn(`Doubao API failed: ${diagnostic}`);
        return { content: null, diagnostic };
      }
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = data.choices?.[0]?.message?.content?.trim() || null;
      return { content, diagnostic: content ? undefined : '豆包接口返回为空' };
    } catch (err) {
      const diagnostic = `豆包接口请求失败: ${(err as Error).message}`;
      this.logger.warn(`${diagnostic}, using fallback rules`);
      return { content: null, diagnostic };
    }
  }

  private async saveFallbackRegulations(): Promise<{ saved: number }> {
    const today = new Date().toISOString().slice(0, 10);
    const compactDate = today.replace(/-/g, '');
    const items = [
      {
        id: `15151515-${compactDate.slice(4, 8)}-4000-8000-000000000101`,
        title: '汽车数据处理合规自查重点更新',
        category: 'data_security',
        summary: '围绕车端数据分类分级、个人信息授权、重要数据识别、日志留存和出境评估形成月度自查清单。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/2021-09/12/content_5640023.htm',
        publishDate: today,
      },
      {
        id: `15151515-${compactDate.slice(4, 8)}-4000-8000-000000000102`,
        title: '智能网联汽车道路测试与示范应用监管提示',
        category: 'autonomous_driving',
        summary: '关注测试车辆安全员、远程监控、事故上报、地图数据使用和运行区域边界管理。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202311/content_6915788.htm',
        publishDate: today,
      },
      {
        id: `15151515-${compactDate.slice(4, 8)}-4000-8000-000000000103`,
        title: '导航电子地图和测绘成果使用合规提示',
        category: 'geo_compliance',
        summary: '强调测绘资质、成果保密、对外提供审批、坐标转换和地图更新链路留痕。',
        sourceUrl: 'https://www.gov.cn/zhengce/zhengceku/202407/content_6965227.htm',
        publishDate: today,
      },
    ];

    let saved = 0;
    for (const item of items) {
      try {
        await this.db.insert(regulationUpdate).values({
          ...item,
          status: 'published',
        } as any).onConflictDoNothing();
        saved++;
      } catch (err) {
        this.logger.warn(`Fallback regulation skipped: ${(err as Error).message}`);
      }
    }
    return { saved };
  }

  private buildLocalComplianceAnswer(question: string) {
    const normalized = question.toLowerCase();
    if (question.includes('出境') || question.includes('跨境')) {
      return [
        '结论',
        '汽车数据出境不能只按“接口开通”处理，必须先把数据属性、接收方、出境路径和项目责任人界定清楚。涉及个人信息、重要数据、测绘地理信息或自动驾驶训练数据时，要按高风险事项管理。',
        '',
        '适用场景判断',
        '1. 车端日志、道路采集数据、位置轨迹、驾驶行为、座舱语音/图像、车辆唯一标识都要先做字段级盘点。',
        '2. 如果境外主体可以直接访问境内数据库、对象存储、日志平台或模型训练集，也应按出境链路评估。',
        '3. 如果只是境内团队使用境外 SaaS，也要确认数据是否实际落到境外或被境外运维访问。',
        '',
        '关键合规要求',
        '1. 数据分类分级：区分个人信息、敏感个人信息、重要数据、测绘成果/地理信息数据和一般运营数据。',
        '2. 出境路径选择：按数据类型和规模判断是否走安全评估、个人信息出境标准合同、认证或内部审批。',
        '3. 接收方约束：明确使用目的、字段范围、保存期限、再转移限制、安全措施、审计权和删除机制。',
        '4. 证据留存：保留字段清单、数据流图、风险评估、审批记录、合同条款、传输日志和访问日志。',
        '',
        '平台落地动作',
        '1. 在资产管理里登记涉及出境的数据表、对象存储桶、日志索引、API 网关和云账号。',
        '2. 在项目财务/项目管理里绑定项目负责人、供应商合同、付款节点和整改责任。',
        '3. 在运维管理里为跨境链路配置资源告警、访问异常告警、SLA 和证书到期提醒。',
        '4. 在权限设置里把查看者限制到必要模块，出境项目建议只给项目维护者处理权限。',
        '',
        '需要补充确认',
        '请补充：出境字段清单、接收国家/地区、境外接收方、出境频率、数据量级、是否含位置轨迹/车内音视频/道路图像/车辆唯一标识。',
      ].join('\n');
    }
    if (question.includes('测绘') || question.includes('地图') || question.includes('地理')) {
      return [
        '结论',
        '地图、道路采集、坐标、轨迹和测绘成果不能按普通业务数据管理。关键不是“有没有地图文件”，而是是否形成可识别地理实体、道路要素、坐标位置或测绘成果的处理链路。',
        '',
        '适用场景判断',
        '1. 自动驾驶采集车生成的道路图像、点云、轨迹、车道线、交通标识和高精地图要素，通常应纳入地理信息合规视角。',
        '2. 第三方标注、外包加工、云端训练和供应商共享，会放大测绘成果管理和数据出境风险。',
        '3. 坐标转换、纠偏、地图更新、道路要素提取都要看资质、授权和审批边界。',
        '',
        '关键合规要求',
        '1. 资质/授权：确认采集、加工、存储、分发、展示各环节是否具备资质或合法授权。',
        '2. 成果管理：测绘成果、导航电子地图、道路要素数据要有密级/敏感级别、使用范围和对外提供控制。',
        '3. 第三方加工：外包标注或算法供应商只能接触必要字段，并保留加工、下载、删除和验收记录。',
        '4. 安全审计：访问、导出、共享、转换和发布动作必须可追溯。',
        '',
        '平台落地动作',
        '1. 在资产管理中给地图数据集、对象存储桶、标注平台、训练集建立项目归属。',
        '2. 在运维管理中配置下载异常、权限变更、证书到期和外部接口调用告警。',
        '3. 在设置里把地图/测绘相关模块权限缩到项目维护者，查看者只开放必要模块。',
        '4. 在合同证书里维护测绘资质、供应商合同、保密协议和授权文件的有效期。',
        '',
        '需要补充确认',
        '请补充：数据类型是原始图像/点云/轨迹/矢量要素/地图瓦片中的哪类，是否外包加工，是否对外提供或用于境外训练。',
      ].join('\n');
    }
    if (question.includes('自动驾驶') || question.includes('智驾')) {
      return [
        '结论',
        '自动驾驶合规不是单一资质问题，至少要同时管理道路测试/示范应用、数据采集与训练、地图测绘、网络安全、供应商和云资源审计。',
        '',
        '适用场景判断',
        '1. 如果项目涉及实车道路测试，要确认测试区域、车辆、驾驶人/安全员、远程监控、事故上报和运行日志。',
        '2. 如果项目涉及模型训练，要确认训练数据来源、授权、脱敏、标注供应商、版本管理和复现实验记录。',
        '3. 如果项目涉及仿真云平台，要把算力资源、对象存储、镜像、模型仓库、账单归属和访问权限串起来。',
        '',
        '关键合规要求',
        '1. 测试运营：测试许可、运行边界、车辆状态、接管记录、事故/异常处置记录。',
        '2. 数据治理：车端数据分类分级、重要数据识别、个人信息处理告知同意或合法基础、日志留存。',
        '3. 算法治理：模型版本、训练数据版本、评测结果、回滚策略和安全缺陷闭环。',
        '4. 供应商治理：芯片、地图、云资源、标注、算法外包供应商的责任边界和安全条款。',
        '',
        '平台落地动作',
        '1. 用项目筛选器把自动驾驶项目下的财务、资产、云成本、运维指标统一联动。',
        '2. 资产管理登记训练集、仿真集群、模型仓库、RDS、对象存储和边缘节点。',
        '3. 云成本管理按项目/成本中心/资源类型归因，识别训练资源异常消耗。',
        '4. 运维管理跟踪 SLA、资源告警、证书合同到期和合规告警处理闭环。',
        '',
        '需要补充确认',
        '请补充：项目处于道路测试、示范运营、量产辅助驾驶、仿真训练还是数据平台阶段；是否使用高精地图或境外云资源。',
      ].join('\n');
    }
    if (question.includes('车联网') || question.includes('数据安全') || normalized.includes('security')) {
      return [
        '结论',
        '车联网数据安全要按“车辆端采集、传输、云端处理、对外共享、删除归档”全链路治理，不能只看应用系统本身。',
        '',
        '适用场景判断',
        '1. 车辆位置、轨迹、驾驶行为、车内外音视频、设备标识、账号信息和远程控制日志都属于重点盘点对象。',
        '2. TSP 平台、App、车端网关、OTA、客服运营、数据中台和算法训练平台需要放在同一数据流图里。',
        '3. 第三方地图、云厂商、芯片/座舱供应商、保险/运营合作方都可能形成共享或委托处理链路。',
        '',
        '关键合规要求',
        '1. 最小必要：采集目的、字段、频率、留存期限和用户授权要匹配。',
        '2. 分类分级：一般运营数据、个人信息、敏感个人信息、重要数据、地理信息数据分别管控。',
        '3. 安全控制：接口鉴权、密钥管理、访问审计、脱敏、加密、备份和漏洞修复要有证据。',
        '4. 闭环处置：发现异常访问、成本异常、资源告警或合规告警后，要能追到项目、负责人和整改状态。',
        '',
        '平台落地动作',
        '1. 管理驾驶舱看项目健康度，发现不健康项目后下钻到财务、资产、云成本和运维指标。',
        '2. 资产管理维护云资源、硬件、数据源和项目归属，避免资产孤岛。',
        '3. 云成本管理校验账号、资源类型、成本中心和责任人归属。',
        '4. 设置模块按用户、项目、模块做最小授权，查看者只开放必要模块。',
        '',
        '需要补充确认',
        '请补充：业务是 TSP、App、OTA、座舱、智驾还是数据平台；是否处理位置轨迹、车内音视频、远程控制或对外共享。',
      ].join('\n');
    }
    return [
      '结论',
      '这个问题需要先落到具体业务场景。车联网合规判断不能只看制度名称，要看数据类型、处理目的、项目边界、系统资产、供应商和权限链路。',
      '',
      '通用判断框架',
      '1. 数据维度：是否涉及个人信息、敏感个人信息、重要数据、测绘地理信息、车端日志或算法训练数据。',
      '2. 系统维度：涉及哪些云账号、数据库、对象存储、API、日志平台、模型仓库和第三方系统。',
      '3. 项目维度：是否有项目负责人、合同证书、审批材料、成本归属和整改闭环。',
      '4. 权限维度：管理员、维护者、查看者是否按模块和项目最小授权。',
      '',
      '平台落地动作',
      '1. 先在项目管理中确认项目和负责人。',
      '2. 在资产管理中补齐云资源/硬件/数据源归属。',
      '3. 在云成本中核对资源账单和成本中心。',
      '4. 在运维管理中检查 SLA、告警和证书合同到期。',
      '5. 在设置中检查用户、角色、模块权限。',
      '',
      '需要补充确认',
      '请说明具体场景、数据类型、是否对外共享/出境、涉及哪些系统和供应商，我再给你拆成可执行的合规检查清单。',
    ].join('\n');
  }

  private parseSearchResult(text: string): Array<{
    title: string;
    category: string;
    summary: string;
    sourceUrl?: string;
    publishDate?: string;
  }> {
    const results: Array<{
      title: string;
      category: string;
      summary: string;
      sourceUrl?: string;
      publishDate?: string;
    }> = [];

    const categoryMap: Record<string, string> = {
      '地理信息': 'geo_compliance',
      '测绘': 'geo_compliance',
      '地图': 'geo_compliance',
      '车联网': 'vehicle_regulation',
      '智能网联': 'vehicle_regulation',
      '自动驾驶': 'vehicle_regulation',
      '汽车': 'vehicle_regulation',
      '数据安全': 'data_security',
      '数据出境': 'data_security',
      '个人信息': 'data_security',
      '网信': 'data_security',
    };

    const blocks = text.split(/\n(?=\d+[\.、\)）])/).filter((s: string) => s.trim());
    if (blocks.length === 0) {
      const lines = text.split('\n').filter((s: string) => s.trim().length > 10);
      for (const line of lines.slice(0, 5)) {
        let category = 'other';
        for (const [keyword, cat] of Object.entries(categoryMap)) {
          if (line.includes(keyword)) { category = cat; break; }
        }
        results.push({
          title: line.replace(/^[\d\.、\)）\s]+/, '').slice(0, 200),
          category,
          summary: line.trim(),
        });
      }
      return results;
    }

    for (const block of blocks.slice(0, 10)) {
      const cleanBlock = block.replace(/^[\d\.、\)）\s]+/, '');
      const firstLine = cleanBlock.split('\n')[0] ?? '';
      const title = firstLine.slice(0, 200).replace(/[*#]/g, '').trim();

      let category = 'other';
      for (const [keyword, cat] of Object.entries(categoryMap)) {
        if (cleanBlock.includes(keyword)) { category = cat; break; }
      }

      const summary = cleanBlock.slice(0, 500).trim();

      const urlMatch = cleanBlock.match(/https?:\/\/[^\s)\]}>]+/);
      const sourceUrl = urlMatch?.[0];

      const dateMatch = cleanBlock.match(/(\d{4})[年\-\.](\d{1,2})[月\-\.]?(\d{0,2})/);
      const publishDate = dateMatch
        ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}${dateMatch[3] ? '-' + dateMatch[3].padStart(2, '0') : ''}`
        : undefined;

      if (title) {
        results.push({ title, category, summary, sourceUrl, publishDate });
      }
    }

    return results;
  }
}
