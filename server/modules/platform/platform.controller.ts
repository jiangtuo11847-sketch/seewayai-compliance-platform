import { Controller, Get, Post, Put, Patch, Delete, Query, Body, Param, Req } from '@nestjs/common';
import { PlatformService } from './platform.service';
import { NeedLogin, CanRole, CanModule } from '@server/modules/auth/rbac.decorators';
import type { RequestWithUserContext } from '@server/common/types/request-context';
import {
  ContractCertificateQueryDto,
  DataSourceConfigQueryDto,
  DataSourceSyncDto,
  PlatformHealthQueryDto,
  PlatformIdParamDto,
  ResourceAlertsQueryDto,
  RuleIdBodyDto,
  SlaTrendQueryDto,
} from './dto/platform.dto';

@Controller('api/platform')
@CanModule('operation')
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  @NeedLogin()
  @Get('health')
  async getPlatformHealth(@Query() query: PlatformHealthQueryDto) {
    return this.platformService.getPlatformHealth(query);
  }

  @NeedLogin()
  @Get('health/sla-trend')
  async getSlaTrend(@Query() query: SlaTrendQueryDto) {
    return this.platformService.getSlaTrend(query);
  }

  @NeedLogin()
  @Get('contract-certificates')
  async getContractCertificates(@Query() query: ContractCertificateQueryDto) {
    return this.platformService.getContractCertificates({
      page: query.page,
      pageSize: query.pageSize,
      type: query.type,
      status: query.status,
      projectId: query.projectId,
    });
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post('contract-certificates')
  async createContractCertificate(@Req() req: RequestWithUserContext, @Body() dto: Record<string, unknown>) {
    const { userId } = req.userContext;
    return this.platformService.createContractCertificate(dto, userId);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Put('reminder-config/:id')
  async updateReminderConfig(
    @Param() params: PlatformIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Record<string, unknown>,
  ) {
    const { userId } = req.userContext;
    return this.platformService.updateReminderConfig(params.id, dto, userId);
  }

  @NeedLogin()
  @CanRole(['admin'])
  @Post('reminder-config/:id/test-notify')
  async sendTestReminder(@Param() params: PlatformIdParamDto) {
    return this.platformService.sendTestReminder(params.id);
  }

  @NeedLogin()
  @CanRole(['admin', 'maintainer'])
  @Patch('contract-certificates/:id/status')
  async updateContractCertificateStatus(
    @Param() params: PlatformIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Record<string, unknown>,
  ) {
    const { userId } = req.userContext;
    return this.platformService.updateContractCertificateStatus(params.id, dto, userId);
  }

  @NeedLogin()
  @Get('resource-alerts')
  async getResourceAlerts(@Query() query: ResourceAlertsQueryDto) {
    return this.platformService.getResourceAlerts({ projectId: query.projectId });
  }

  // ====== Data Source Config CRUD ======

  @NeedLogin()
  @Get('datasource/config')
  async getDataSourceConfig(@Query() query: DataSourceConfigQueryDto) {
    return this.platformService.getDataSourceConfig(query.module, query.ruleType, query.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('datasource/config')
  async createDataSourceConfig(@Req() req: RequestWithUserContext, @Body() dto: Record<string, unknown>) {
    const { userId } = req.userContext;
    return this.platformService.createDataSourceConfig(
      dto as { ruleType: string; dimension: string; sourceKey: string; targetValue: string; description?: string },
      userId,
    );
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('datasource/config/:id')
  async updateDataSourceConfig(
    @Param() params: PlatformIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Record<string, unknown>,
  ) {
    const { userId } = req.userContext;
    return this.platformService.updateDataSourceConfig(
      params.id,
      dto as Partial<{ ruleType: string; dimension: string; sourceKey: string; targetValue: string; description: string }>,
      userId,
    );
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Delete('datasource/config/:id')
  async deleteDataSourceConfig(@Param() params: PlatformIdParamDto) {
    return this.platformService.deleteDataSourceConfig(params.id);
  }

  // ====== Connection Test ======

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('datasource/test-connection')
  async testDataSourceConnection(@Body() body: RuleIdBodyDto) {
    return this.platformService.testDataSourceConnection(body.ruleId);
  }

  // ====== Sync ======

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('datasource/sync')
  async syncDataSource(@Body() body: DataSourceSyncDto) {
    const { ruleId, module } = body;
    switch (module) {
      case 'health':
        return this.platformService.syncHealthData(ruleId);
      case 'compliance':
        return this.platformService.syncComplianceAlerts(ruleId);
      case 'alert':
        return this.platformService.syncResourceAlerts(ruleId);
      default:
        return { success: false, syncedCount: 0, failedCount: 0, message: `不支持的模块类型: ${module}` };
    }
  }

  // ====== Notification Settings ======

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Get('notification/config')
  async getNotificationConfig() {
    return this.platformService.getNotificationConfig();
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('notification/config')
  async saveNotificationConfig(@Req() req: RequestWithUserContext, @Body() dto: Record<string, unknown>) {
    const { userId } = req.userContext;
    return this.platformService.saveNotificationConfig(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('notification/test')
  async testNotificationConfig(@Body() dto: Record<string, unknown>) {
    return this.platformService.testNotificationConfig(dto);
  }
}
