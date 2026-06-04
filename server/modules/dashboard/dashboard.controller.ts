import { Controller, Get, Query } from '@nestjs/common';
import { CanModule, NeedLogin } from '@server/modules/auth/rbac.decorators';
import { ProjectScopedQueryDto } from '@server/common/dto/base.dto';
import { DashboardService } from './dashboard.service';

@Controller('api/dashboard')
@CanModule('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @NeedLogin()
  @Get('overview')
  async getOverview(@Query() query: ProjectScopedQueryDto) {
    return this.dashboardService.getOverview(query.projectId);
  }

  @NeedLogin()
  @Get('health-score')
  async getHealthScore(@Query() query: ProjectScopedQueryDto) {
    return this.dashboardService.getHealthScore(query.projectId);
  }

  @NeedLogin()
  @Get('core-metrics')
  async getCoreMetrics(@Query() query: ProjectScopedQueryDto) {
    return this.dashboardService.getCoreMetrics(query.projectId);
  }
}
