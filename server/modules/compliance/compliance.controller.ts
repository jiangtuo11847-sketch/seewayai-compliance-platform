import { Controller, Get, Query } from '@nestjs/common';
import { CanModule, NeedLogin } from '@server/modules/auth/rbac.decorators';
import { TimeDimensionQueryDto } from '@server/common/dto/base.dto';
import { ComplianceService } from './compliance.service';

@Controller('api/compliance')
@CanModule('operation')
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @NeedLogin()
  @Get('alert-trend')
  async getAlertTrend(@Query() query: TimeDimensionQueryDto) {
    return this.complianceService.getAlertTrend(query);
  }
}
