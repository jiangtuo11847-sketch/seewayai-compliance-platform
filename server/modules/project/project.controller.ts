import { Controller, Delete, Get, Post, Put, Patch, Query, Body, Req, Param } from '@nestjs/common';
import { ProjectService } from './project.service';
import { NeedLogin, CanRole, CanModule } from '@server/modules/auth/rbac.decorators';
import type { CreateFinanceNodeRequest, UpdateFinanceNodeRequest } from '@shared/api.interface';
import type { RequestWithUserContext } from '@server/common/types/request-context';
import { ProjectScopedQueryDto } from '@server/common/dto/base.dto';
import {
  CreateProjectDto,
  FinanceNodeParamDto,
  ProjectIdParamDto,
  ProjectListQueryDto,
  UpdateProjectDto,
  UpdateProjectMembersDto,
} from './dto/project.dto';

@Controller('api/projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @NeedLogin()
  @CanModule('projects')
  @Get()
  async getProjects(@Query() query: ProjectListQueryDto, @Req() req: RequestWithUserContext) {
    return this.projectService.getProjects({
      page: query.page,
      pageSize: query.pageSize,
      status: query.status,
      projectId: query.projectId,
    }, req.currentUser);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post()
  async createProject(@Req() req: RequestWithUserContext, @Body() dto: CreateProjectDto) {
    const { userId } = req.userContext;
    return this.projectService.createProject(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Get('settings/list')
  async getProjectsForSettings(@Query() query: ProjectListQueryDto) {
    return this.projectService.getProjectsForSettings({
      page: query.page,
      pageSize: query.pageSize,
      status: query.status,
    });
  }

  @NeedLogin()
  @CanModule('projects')
  @Get('finance-overview')
  async getFinanceOverview(@Query() query: ProjectScopedQueryDto, @Req() req: RequestWithUserContext) {
    return this.projectService.getFinanceOverview(query.projectId, req.currentUser);
  }

  @NeedLogin()
  @Get('user-projects/mine')
  async getUserProjects(@Req() req: RequestWithUserContext) {
    const { userId } = req.userContext;
    return this.projectService.getUserProjects(userId, req.currentUser);
  }

  @NeedLogin()
  @CanModule('projects')
  @Get(':id/receipt-progress')
  async getReceiptProgress(@Param() params: ProjectIdParamDto) {
    return this.projectService.getReceiptProgress(params.id);
  }

  @NeedLogin()
  @CanModule('projects')
  @Get(':id/payment-progress')
  async getPaymentProgress(@Param() params: ProjectIdParamDto) {
    return this.projectService.getPaymentProgress(params.id);
  }

  @NeedLogin()
  @CanModule('projects')
  @Get(':id/manhour-burnup')
  async getManhourBurnup(@Param() params: ProjectIdParamDto) {
    return this.projectService.getManhourBurnup(params.id);
  }

  @NeedLogin()
  @CanModule('projects')
  @Get(':id/finance-alerts')
  async getFinanceAlerts(@Param() params: ProjectIdParamDto) {
    return this.projectService.getFinanceAlerts(params.id);
  }

  @NeedLogin()
  @CanModule('projects')
  @Get(':id/finance-records')
  async getFinanceRecords(@Param() params: ProjectIdParamDto) {
    return this.projectService.getProjectFinanceRecords(params.id);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post(':id/finance-nodes')
  async createFinanceNode(
    @Param() params: ProjectIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: CreateFinanceNodeRequest,
  ) {
    const { userId } = req.userContext;
    return this.projectService.createFinanceNode(params.id, dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put(':id/finance-nodes/:financeId')
  async updateFinanceNode(
    @Param() params: FinanceNodeParamDto,
    @Body() dto: UpdateFinanceNodeRequest,
  ) {
    return this.projectService.updateFinanceNode(params.financeId, dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put(':id/members')
  async updateProjectMembers(
    @Param() params: ProjectIdParamDto,
    @Body() body: UpdateProjectMembersDto,
  ) {
    return this.projectService.updateProjectMembers(params.id, body.members);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Patch(':id')
  async updateProject(
    @Param() params: ProjectIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: UpdateProjectDto,
  ) {
    const { userId } = req.userContext;
    return this.projectService.updateProject(params.id, dto, userId);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Delete(':id')
  async deleteProject(@Param() params: ProjectIdParamDto) {
    return this.projectService.deleteProject(params.id);
  }
}
