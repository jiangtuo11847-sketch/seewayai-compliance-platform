import { Injectable, Logger } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import {
  cloudAsset,
  cloudCost,
  complianceAlert,
  contractCertificate,
  costOptimization,
  hardwareAsset,
  platformHealth,
  project,
  projectFinance,
  resourceAlert,
  resourceUtilization,
  appRole,
  appUser,
  appUserRole,
} from '@server/database/schema';
import { safeStringify } from '@server/common/utils/redact';
import { count, eq, and, desc, asc, sql, inArray } from 'drizzle-orm';
import type {
  FinanceAlertItem,
  FinanceAlertSummary,
  FinanceOverviewMetrics,
  ProjectFinanceHealthItem,
  FinanceOverviewResponse,
  CreateFinanceNodeRequest,
  UpdateFinanceNodeRequest,
} from '@shared/api.interface';
import type { CreateProjectDto } from './dto/project.dto';
import type { RequestWithUserContext } from '@server/common/types/request-context';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  private hasGlobalProjectAccess(currentUser?: RequestWithUserContext['currentUser']) {
    return Boolean(currentUser?.roles.some((role) =>
      role.scopeType === 'global' && ['admin', 'maintainer'].includes(role.roleKey),
    ));
  }

  private projectVisibilityCondition(currentUser?: RequestWithUserContext['currentUser']) {
    if (!currentUser || this.hasGlobalProjectAccess(currentUser)) return undefined;
    const username = currentUser.username;
    return sql`(${project.owner} = ROW(${username})::user_profile or ${project.members} @> ${JSON.stringify([{ userId: username }])}::jsonb)`;
  }

  async getProjects(
    params: { page: number; pageSize: number; status?: string; projectId?: string },
    currentUser?: RequestWithUserContext['currentUser'],
  ) {
    this.logger.log(`Getting projects with params: ${safeStringify(params)}`);

    const conditions = [];
    if (params.status) {
      conditions.push(eq(project.status, params.status));
    }
    if (params.projectId) {
      conditions.push(eq(project.id, params.projectId));
    }
    const visibilityCondition = this.projectVisibilityCondition(currentUser);
    if (visibilityCondition) {
      conditions.push(visibilityCondition);
    }

    const totalResult = await this.db
      .select({ count: count() })
      .from(project)
      .where(conditions.length > 0 ? and(...conditions) : undefined);
    const total = Number(totalResult[0]?.count ?? 0);

    const items = await this.db
      .select()
      .from(project)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(project.createdAt))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize);

    return {
      items: items.map((item) => ({
        id: item.id,
        projectCode: item.projectCode,
        projectName: item.projectName,
        status: item.status ?? 'planning',
        startDate: item.startDate ? item.startDate.toISOString() : '',
        endDate: item.endDate ? item.endDate.toISOString() : '',
        owner: typeof item.owner === 'string' ? item.owner : '',
        members: item.members as Array<{userId: string; role: string}> | null,
        remark: item.remark ?? undefined,
      })),
      total,
    };
  }

  async getProjectsForSettings(params: { page: number; pageSize: number; status?: string }) {
    return this.getProjects(params);
  }

  async createProject(dto: CreateProjectDto, userId: string) {
    this.logger.log(`Creating project by user: ${userId}, dto: ${safeStringify(dto)}`);
    const owner = dto.owner || userId;

    const result = await this.db
      .insert(project)
      .values({
        projectCode: String(dto.projectCode ?? ''),
        projectName: String(dto.projectName ?? ''),
        status: String(dto.status ?? 'planning'),
        startDate: dto.startDate ? new Date(dto.startDate as string) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate as string) : undefined,
        owner,
        members: [{ userId: owner, role: 'maintainer' }],
      } as any)
      .returning({ id: project.id });

    return { id: result[0]?.id ?? '' };
  }

  async getReceiptProgress(projectId: string) {
    this.logger.log(`Getting receipt progress for project: ${projectId}`);

    const records = await this.db
      .select()
      .from(projectFinance)
      .where(and(
        eq(projectFinance.projectId, projectId),
        eq(projectFinance.financeType, 'receipt'),
      ))
      .orderBy(asc(projectFinance.month));

    if (records.length === 0) {
      return {
        planned: [],
        actual: [],
        deviationRate: 0,
        nodes: [],
      };
    }

    const planned: Array<{ date: string; amount: number }> = [];
    const actual: Array<{ date: string; amount: number; status: string; delayedDate?: string }> = [];
    const nodes: Array<{ name: string; plannedDate: string; actualDate: string; status: string; financeId: string; delayedDate?: string }> = [];
    let totalDeviation = 0;

    for (const record of records) {
      const plannedNodes = (record.plannedProgress as { nodes: Array<{ date: string; amount: number }> } | null)?.nodes ?? [];
      const actualNodes = (record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string; delayedDate?: string }> } | null)?.nodes ?? [];

      for (const n of plannedNodes) {
        planned.push({ date: n.date, amount: n.amount });
      }
      for (const n of actualNodes) {
        actual.push({ date: n.date, amount: n.amount, status: n.status ?? 'pending', delayedDate: n.delayedDate });
        nodes.push({
          name: n.date,
          plannedDate: n.date,
          actualDate: n.date,
          status: n.status ?? 'pending',
          financeId: record.id,
          delayedDate: n.delayedDate,
        });
      }
      totalDeviation += record.deviationRate ?? 0;
    }

    return {
      planned,
      actual,
      deviationRate: records.length > 0 ? totalDeviation / records.length : 0,
      nodes,
    };
  }

  async getPaymentProgress(projectId: string) {
    this.logger.log(`Getting payment progress for project: ${projectId}`);

    const records = await this.db
      .select()
      .from(projectFinance)
      .where(and(
        eq(projectFinance.projectId, projectId),
        eq(projectFinance.financeType, 'payment'),
      ))
      .orderBy(asc(projectFinance.month));

    if (records.length === 0) {
      return {
        supplierName: '',
        planned: [],
        actual: [],
        deviationRate: 0,
        nodes: [],
      };
    }

    const planned: Array<{ date: string; amount: number }> = [];
    const actual: Array<{ date: string; amount: number; status: string; delayedDate?: string }> = [];
    const nodes: Array<{ name: string; plannedDate: string; actualDate: string; status: string; financeId: string; delayedDate?: string }> = [];
    let totalDeviation = 0;
    let supplierName = '';

    for (const record of records) {
      const plannedNodes = (record.plannedProgress as { nodes: Array<{ date: string; amount: number }> } | null)?.nodes ?? [];
      const actualNodes = (record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string; delayedDate?: string }> } | null)?.nodes ?? [];

      if (record.supplierName && !supplierName) {
        supplierName = record.supplierName;
      }

      for (const n of plannedNodes) {
        planned.push({ date: n.date, amount: n.amount });
      }
      for (const n of actualNodes) {
        actual.push({ date: n.date, amount: n.amount, status: n.status ?? 'pending', delayedDate: n.delayedDate });
        nodes.push({
          name: n.date,
          plannedDate: n.date,
          actualDate: n.date,
          status: n.status ?? 'pending',
          financeId: record.id,
          delayedDate: n.delayedDate,
        });
      }
      totalDeviation += record.deviationRate ?? 0;
    }

    return {
      supplierName,
      planned,
      actual,
      deviationRate: records.length > 0 ? totalDeviation / records.length : 0,
      nodes,
    };
  }

  async getManhourBurnup(projectId: string) {
    this.logger.log(`Getting manhour burnup for project: ${projectId}`);

    const records = await this.db
      .select()
      .from(projectFinance)
      .where(and(
        eq(projectFinance.projectId, projectId),
        eq(projectFinance.financeType, 'manhour'),
      ))
      .orderBy(asc(projectFinance.month));

    if (records.length === 0) {
      return { monthlyData: [], burnupData: [], burndownData: [], totalBudgetHours: 0 };
    }

    const totalBudgetHours = records.reduce((sum: number, r: typeof records[0]) => sum + (r.plannedHours ?? 0), 0);

    const monthlyData = records.map((r: typeof records[0]) => ({
      month: r.month ?? '',
      plannedHours: r.plannedHours ?? 0,
      actualHours: r.actualHours ?? 0,
      deviationRate: r.deviationRate ?? 0,
    }));

    let cumulativePlanned = 0;
    let cumulativeActual = 0;
    const burnupData = records.map((r: typeof records[0]) => {
      cumulativePlanned += r.plannedHours ?? 0;
      cumulativeActual += r.actualHours ?? 0;
      return {
        date: r.month ?? '',
        cumulativePlanned,
        cumulativeActual,
      };
    });

    let actualRemaining = totalBudgetHours;
    const idealDecrement = totalBudgetHours / records.length;
    let idealRemaining = totalBudgetHours;
    const burndownData = records.map((r: typeof records[0]) => {
      actualRemaining -= r.actualHours ?? 0;
      idealRemaining -= idealDecrement;
      return {
        date: r.month ?? '',
        idealRemaining: Math.max(0, Math.round(idealRemaining * 100) / 100),
        actualRemaining: Math.max(0, Math.round(actualRemaining * 100) / 100),
      };
    });

    return { monthlyData, burnupData, burndownData, totalBudgetHours };
  }

  async getUserProjects(userId: string, currentUser?: RequestWithUserContext['currentUser']) {
    this.logger.log(`Getting projects for user: ${userId}`);
    const roleRank: Record<string, number> = { viewer: 1, maintainer: 2, admin: 3 };
    const globalRole = currentUser?.roles
      .filter((role) => role.scopeType === 'global')
      .sort((a, b) => (roleRank[b.roleKey] ?? 0) - (roleRank[a.roleKey] ?? 0))[0];
    const isGlobalManager = globalRole?.roleKey === 'admin' || globalRole?.roleKey === 'maintainer';

    const allProjects = await this.db
      .select({
        id: project.id,
        projectCode: project.projectCode,
        projectName: project.projectName,
        members: project.members,
        owner: project.owner,
      })
      .from(project);

    return allProjects.flatMap((p) => {
      const ownerStr = typeof p.owner === 'string' ? p.owner : '';
      const members = p.members as Array<{userId: string; role: string}> | null;
      const member = members?.find((m: {userId: string; role: string}) => m.userId === userId);
      let role: string;
      if (isGlobalManager) {
        role = globalRole?.roleKey === 'admin' ? 'maintainer' : globalRole?.roleKey ?? 'viewer';
      } else if (ownerStr === userId) {
        role = 'maintainer';
      } else if (member) {
        role = member.role;
      } else {
        return [];
      }
      return [{
        projectId: p.id,
        projectName: p.projectName,
        projectCode: p.projectCode,
        role,
      }];
    });
  }

  async getFinanceAlerts(projectId: string): Promise<FinanceAlertSummary> {
    this.logger.log(`Getting finance alerts for project: ${projectId}`);

    const records = await this.db
      .select()
      .from(projectFinance)
      .where(eq(projectFinance.projectId, projectId));

    if (records.length === 0) {
      return {
        totalAlerts: 0,
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        overdueCount: 0,
        upcomingCount: 0,
        deviationExceedCount: 0,
        items: [],
      };
    }

    const alerts: FinanceAlertItem[] = [];
    const now = new Date();

    for (const record of records) {
      if (record.financeType !== 'receipt' && record.financeType !== 'payment') continue;

      const actualProgress = record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string }> } | null;
      const nodes = actualProgress?.nodes ?? [];
      const financeType = record.financeType as 'receipt' | 'payment';
      const label = financeType === 'receipt' ? '回款' : '付款';

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];

        if (node.status === 'delayed' || (node.status === 'pending' && node.date && new Date(node.date) < now)) {
          alerts.push({
            id: `${record.id}-${i}-overdue`,
            type: 'overdue',
            level: 'high',
            financeType,
            title: `${node.date} ${label}节点已逾期`,
            description: node.status === 'delayed'
              ? `${label}节点 ${node.date} 已标记延期，金额 ${node.amount}`
              : `${label}节点 ${node.date} 已过计划日期但未完成，金额 ${node.amount}`,
            dueDate: node.date,
          });
        }

        if (node.status === 'pending' && node.date) {
          const dueDate = new Date(node.date);
          const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (daysUntilDue > 0 && daysUntilDue <= 14) {
            alerts.push({
              id: `${record.id}-${i}-upcoming`,
              type: 'upcoming',
              level: daysUntilDue <= 3 ? 'high' : 'medium',
              financeType,
              title: `${node.date} ${label}节点即将到期`,
              description: `${label}节点 ${node.date} 将在 ${daysUntilDue} 天后到期`,
              dueDate: node.date,
            });
          }
        }
      }

      if (record.deviationRate && Math.abs(record.deviationRate) > 0.2) {
        alerts.push({
          id: `${record.id}-deviation`,
          type: 'deviation_exceed',
          level: Math.abs(record.deviationRate) > 0.5 ? 'high' : 'medium',
          financeType,
          title: `${label}偏离率过高`,
          description: `${label}偏离率 ${(record.deviationRate * 100).toFixed(1)}%，超过 20% 阈值`,
          deviationRate: record.deviationRate,
        });
      }
    }

    return {
      totalAlerts: alerts.length,
      highCount: alerts.filter((a: FinanceAlertItem) => a.level === 'high').length,
      mediumCount: alerts.filter((a: FinanceAlertItem) => a.level === 'medium').length,
      lowCount: alerts.filter((a: FinanceAlertItem) => a.level === 'low').length,
      overdueCount: alerts.filter((a: FinanceAlertItem) => a.type === 'overdue').length,
      upcomingCount: alerts.filter((a: FinanceAlertItem) => a.type === 'upcoming').length,
      deviationExceedCount: alerts.filter((a: FinanceAlertItem) => a.type === 'deviation_exceed').length,
      items: alerts,
    };
  }

  async createFinanceNode(projectId: string, dto: CreateFinanceNodeRequest, userId: string) {
    this.logger.log(`Creating finance node for project: ${projectId}, type: ${dto.financeType}`);

    const values: Record<string, unknown> = {
      projectId,
      financeType: dto.financeType,
    };

    if (dto.supplierName) values.supplierName = dto.supplierName;
    if (dto.month) values.month = dto.month;
    if (dto.plannedProgress) values.plannedProgress = dto.plannedProgress;
    if (dto.actualProgress) values.actualProgress = dto.actualProgress;
    if (dto.plannedHours !== undefined) values.plannedHours = dto.plannedHours;
    if (dto.actualHours !== undefined) values.actualHours = dto.actualHours;
    if (dto.plannedHours && dto.actualHours) {
      values.deviationRate = dto.plannedHours > 0
        ? (dto.actualHours - dto.plannedHours) / dto.plannedHours
        : 0;
    }

    const result = await this.db
      .insert(projectFinance)
      .values(values as any)
      .returning({ id: projectFinance.id });

    return { id: result[0]?.id ?? '' };
  }

  async updateFinanceNode(financeId: string, dto: UpdateFinanceNodeRequest) {
    this.logger.log(`Updating finance node: ${financeId}`);

    const values: Record<string, unknown> = {};

    if (dto.supplierName !== undefined) values.supplierName = dto.supplierName;
    if (dto.month !== undefined) values.month = dto.month;
    if (dto.plannedProgress !== undefined) values.plannedProgress = dto.plannedProgress;
    if (dto.actualProgress !== undefined) values.actualProgress = dto.actualProgress;
    if (dto.plannedHours !== undefined) values.plannedHours = dto.plannedHours;
    if (dto.actualHours !== undefined) values.actualHours = dto.actualHours;
    if (dto.deviationRate !== undefined) values.deviationRate = dto.deviationRate;

    await this.db
      .update(projectFinance)
      .set(values as any)
      .where(eq(projectFinance.id, financeId));

    return { success: true };
  }

  async getProjectFinanceRecords(projectId: string) {
    this.logger.log(`Getting finance records for project: ${projectId}`);

    const records = await this.db
      .select()
      .from(projectFinance)
      .where(eq(projectFinance.projectId, projectId))
      .orderBy(asc(projectFinance.financeType), asc(projectFinance.month));

    return records.map((r: typeof records[0]) => ({
      id: r.id,
      projectId: r.projectId,
      financeType: r.financeType,
      supplierName: r.supplierName ?? '',
      month: r.month ?? '',
      plannedProgress: r.plannedProgress,
      actualProgress: r.actualProgress,
      deviationRate: r.deviationRate ?? 0,
      plannedHours: r.plannedHours ?? 0,
      actualHours: r.actualHours ?? 0,
    }));
  }

  async getFinanceOverview(
    projectId?: string,
    currentUser?: RequestWithUserContext['currentUser'],
  ): Promise<FinanceOverviewResponse> {
    this.logger.log(`Getting finance overview, projectId filter: ${projectId ?? 'all'}`);

    const projectConditions = [];
    if (projectId) {
      projectConditions.push(eq(project.id, projectId));
    }
    const visibilityCondition = this.projectVisibilityCondition(currentUser);
    if (visibilityCondition) {
      projectConditions.push(visibilityCondition);
    }
    const projects = await this.db
      .select({ id: project.id, projectName: project.projectName, projectCode: project.projectCode })
      .from(project)
      .where(projectConditions.length > 0 ? and(...projectConditions) : undefined);

    const projectHealth: ProjectFinanceHealthItem[] = [];
    const allAlerts: FinanceAlertItem[] = [];
    let projectsWithAlerts = 0;
    let totalDeviationSum = 0;
    let deviationCount = 0;

    for (const p of projects) {
      const financeRecords = await this.db
        .select()
        .from(projectFinance)
        .where(eq(projectFinance.projectId, p.id));

      let projectHasAlert = false;
      let overdueNodes = 0;
      let totalNodes = 0;
      let totalBudgetHours = 0;
      let totalRemainingHours = 0;

      for (const record of financeRecords) {
        if (record.financeType !== 'receipt' && record.financeType !== 'payment') {
          if (record.financeType === 'manhour') {
            totalBudgetHours += record.plannedHours ?? 0;
            totalRemainingHours += Math.max(0, (record.plannedHours ?? 0) - (record.actualHours ?? 0));
          }
          continue;
        }

        if (record.deviationRate !== null && record.deviationRate !== 0) {
          totalDeviationSum += Math.abs(record.deviationRate);
          deviationCount++;
        }

        const actualProgress = record.actualProgress as { nodes: Array<{ date: string; amount: number; status: string }> } | null;
        const nodes = actualProgress?.nodes ?? [];
        const financeType = record.financeType as 'receipt' | 'payment';
        const label = financeType === 'receipt' ? '回款' : '付款';
        const now = new Date();

        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          totalNodes++;
          if (node.status === 'delayed' || (node.status === 'pending' && node.date && new Date(node.date) < now)) {
            overdueNodes++;
            projectHasAlert = true;
            allAlerts.push({
              id: `${record.id}-${i}-overdue`,
              type: 'overdue',
              level: 'high',
              financeType,
              title: `${p.projectName} - ${node.date} ${label}节点已逾期`,
              description: `${label}节点 ${node.date} 金额 ${node.amount}`,
              dueDate: node.date,
            });
          }
          if (node.status === 'pending' && node.date) {
            const dueDate = new Date(node.date);
            const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            if (daysUntilDue > 0 && daysUntilDue <= 14) {
              projectHasAlert = true;
              allAlerts.push({
                id: `${record.id}-${i}-upcoming`,
                type: 'upcoming',
                level: daysUntilDue <= 3 ? 'high' : 'medium',
                financeType,
                title: `${p.projectName} - ${node.date} ${label}节点即将到期`,
                description: `${label}节点 ${node.date} 将在 ${daysUntilDue} 天后到期`,
                dueDate: node.date,
              });
            }
          }
        }

        if (record.deviationRate && Math.abs(record.deviationRate) > 0.2) {
          projectHasAlert = true;
          allAlerts.push({
            id: `${record.id}-deviation`,
            type: 'deviation_exceed',
            level: Math.abs(record.deviationRate) > 0.5 ? 'high' : 'medium',
            financeType,
            title: `${p.projectName} - ${label}偏离率过高`,
            description: `${label}偏离率 ${(record.deviationRate * 100).toFixed(1)}%，超过 20% 阈值`,
            deviationRate: record.deviationRate,
          });
        }
      }

      if (projectHasAlert) projectsWithAlerts++;

      const overdueRate = totalNodes > 0 ? overdueNodes / totalNodes : 0;
      const burnRate = totalBudgetHours > 0 ? (totalBudgetHours - totalRemainingHours) / totalBudgetHours : 0;
      const healthScore = Math.round(
        Math.max(0, Math.min(100, 100 - overdueRate * 60 - (burnRate > 0.9 ? (burnRate - 0.9) * 200 : 0)))
      );

      projectHealth.push({
        projectId: p.id,
        projectName: p.projectName,
        projectCode: p.projectCode,
        overdueRate,
        burnRate,
        healthScore,
        overdueNodes,
        totalNodes,
        budgetHours: totalBudgetHours,
        remainingHours: totalRemainingHours,
      });
    }

    projectHealth.sort((a: ProjectFinanceHealthItem, b: ProjectFinanceHealthItem) => a.healthScore - b.healthScore);

    const metrics: FinanceOverviewMetrics = {
      totalProjects: projects.length,
      projectsWithAlerts,
      totalOverdueCount: allAlerts.filter((a: FinanceAlertItem) => a.type === 'overdue').length,
      totalUpcomingCount: allAlerts.filter((a: FinanceAlertItem) => a.type === 'upcoming').length,
      totalDeviationExceedCount: allAlerts.filter((a: FinanceAlertItem) => a.type === 'deviation_exceed').length,
      avgDeviationRate: deviationCount > 0 ? totalDeviationSum / deviationCount : 0,
    };

    return {
      metrics,
      projectHealth,
      recentAlerts: allAlerts.slice(0, 20),
    };
  }

  async updateProjectMembers(projectId: string, members: Array<{userId: string; role: string}>) {
    this.logger.log(`Updating members for project: ${projectId}`);
    await this.db
      .update(project)
      .set({ members: members as any })
      .where(eq(project.id, projectId));

    await this.db
      .delete(appUserRole)
      .where(and(eq(appUserRole.scopeType, 'project'), eq(appUserRole.scopeId, projectId)));

    const memberUsernames = Array.from(new Set(members.map((member) => member.userId).filter(Boolean)));
    if (memberUsernames.length > 0) {
      const [users, roles] = await Promise.all([
        this.db.select({ id: appUser.id, username: appUser.username }).from(appUser).where(inArray(appUser.username, memberUsernames)),
        this.db.select({ id: appRole.id, roleKey: appRole.roleKey }).from(appRole).where(inArray(appRole.roleKey, ['viewer', 'maintainer'])),
      ]);
      const userIdByUsername = new Map(users.map((user) => [user.username, user.id]));
      const roleIdByKey = new Map(roles.map((role) => [role.roleKey, role.id]));
      const roleRows = members.flatMap((member) => {
        const userId = userIdByUsername.get(member.userId);
        const roleId = roleIdByKey.get(member.role);
        if (!userId || !roleId) return [];
        return [{
          userId,
          roleId,
          scopeType: 'project',
          scopeId: projectId,
        } as any];
      });
      if (roleRows.length > 0) {
        await this.db.insert(appUserRole).values(roleRows).onConflictDoNothing();
      }
    }
    return { success: true };
  }

  async updateProject(
    id: string,
    dto: {
      projectCode?: string;
      projectName?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      remark?: string;
      owner?: string;
    },
    userId: string,
  ) {
    this.logger.log(`Updating project ${id} by user: ${userId}, dto: ${safeStringify(dto)}`);

    const updateData: Record<string, unknown> = {};
    if (dto.projectCode !== undefined) updateData.projectCode = dto.projectCode;
    if (dto.projectName !== undefined) updateData.projectName = dto.projectName;
    if (dto.status !== undefined) updateData.status = dto.status;
    if (dto.startDate !== undefined) updateData.startDate = dto.startDate ? new Date(dto.startDate) : undefined;
    if (dto.endDate !== undefined) updateData.endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    if (dto.remark !== undefined) updateData.remark = dto.remark;
    if ('owner' in dto && dto.owner !== undefined) updateData.owner = dto.owner;

    if (Object.keys(updateData).length === 0) {
      return { updated: false };
    }

    await this.db
      .update(project)
      .set(updateData as any)
      .where(eq(project.id, id));

    return { updated: true };
  }

  async deleteProject(id: string) {
    this.logger.log(`Deleting project and related demo data: ${id}`);

    await this.db.delete(projectFinance).where(eq(projectFinance.projectId, id));
    await this.db.delete(cloudAsset).where(eq(cloudAsset.projectId, id));
    await this.db.delete(hardwareAsset).where(eq(hardwareAsset.projectId, id));
    await this.db.delete(cloudCost).where(eq(cloudCost.projectId, id));
    await this.db.delete(costOptimization).where(eq(costOptimization.projectId, id));
    await this.db.delete(resourceUtilization).where(eq(resourceUtilization.projectId, id));
    await this.db.delete(platformHealth).where(eq(platformHealth.projectId, id));
    await this.db.delete(resourceAlert).where(eq(resourceAlert.projectId, id));
    await this.db.delete(complianceAlert).where(eq(complianceAlert.projectId, id));
    await this.db.delete(contractCertificate).where(eq(contractCertificate.projectId, id));
    await this.db.delete(project).where(eq(project.id, id));

    return { deleted: true };
  }
}
