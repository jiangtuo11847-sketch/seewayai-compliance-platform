import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { NeedLogin, CanModule } from '@server/modules/auth/rbac.decorators';
import { UpdatesQueryDto } from '@server/common/dto/base.dto';
import { RegulationService } from './regulation.service';

@Controller('api/regulation')
@CanModule('dashboard')
export class RegulationController {
  constructor(private readonly regulationService: RegulationService) {}

  @NeedLogin()
  @Get('updates')
  async getUpdates(@Query() query: UpdatesQueryDto) {
    return this.regulationService.getUpdates(query.category, query.page, query.pageSize);
  }

  @NeedLogin()
  @Get('library')
  async getLibrary(@Query() query: UpdatesQueryDto, @Query('keyword') keyword?: string, @Query('level') level?: string) {
    return this.regulationService.getLibrary(query.category, keyword, level, query.page, query.pageSize);
  }

  @NeedLogin()
  @Get('library/:id')
  async getLibraryDetail(@Param('id') id: string) {
    return this.regulationService.getLibraryDetail(id);
  }

  @NeedLogin()
  @Post('search-and-save')
  async searchAndSave() {
    return this.regulationService.searchAndSaveRegulations();
  }

  @NeedLogin()
  @Post('qa')
  async askComplianceQuestion(@Body() body: { question?: string }) {
    return this.regulationService.askComplianceQuestion(body.question ?? '');
  }
}
