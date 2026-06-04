import { Controller, Get, Post, Query } from '@nestjs/common';
import { CanModule, NeedLogin } from '@server/modules/auth/rbac.decorators';
import { UpdatesQueryDto } from '@server/common/dto/base.dto';
import { IndustryDynamicService } from './industry-dynamic.service';

@Controller('api/industry-dynamic')
@CanModule('dashboard')
export class IndustryDynamicController {
  constructor(private readonly industryDynamicService: IndustryDynamicService) {}

  @NeedLogin()
  @Get('updates')
  async getUpdates(@Query() query: UpdatesQueryDto) {
    return this.industryDynamicService.getUpdates(query.category, query.page, query.pageSize);
  }

  @NeedLogin()
  @Post('refresh')
  async refreshDynamics() {
    return this.industryDynamicService.refreshDynamics();
  }
}
