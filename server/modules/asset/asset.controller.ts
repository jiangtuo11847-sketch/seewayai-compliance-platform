import { Controller, Get, Post, Put, Patch, Delete, Query, Body, Param, Req } from '@nestjs/common';
import { AssetService } from './asset.service';
import { NeedLogin, CanRole, CanModule } from '@server/modules/auth/rbac.decorators';
import type { RequestWithUserContext } from '@server/common/types/request-context';
import {
  AssetIdParamDto,
  AssetTrendQueryDto,
  CloudAssetQueryDto,
  CmdbConfigQueryDto,
  HardwareAssetQueryDto,
  RuleIdBodyDto,
  UpsertCmdbConfigDto,
} from './dto/asset.dto';

@Controller('api/assets')
@CanModule('assets')
export class AssetController {
  constructor(private readonly assetService: AssetService) {}

  @NeedLogin()
  @Get('hardware')
  async getHardwareAssets(@Query() query: HardwareAssetQueryDto) {
    return this.assetService.getHardwareAssets({
      page: query.page,
      pageSize: query.pageSize,
      type: query.type,
      status: query.status,
      projectId: query.projectId,
    });
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('hardware')
  async createHardwareAsset(@Req() req: RequestWithUserContext, @Body() dto: Record<string, unknown>) {
    const { userId } = req.userContext;
    return this.assetService.createHardwareAsset(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Patch('hardware/:id')
  async updateHardwareAsset(@Param() params: AssetIdParamDto, @Body() dto: Record<string, unknown>) {
    return this.assetService.updateHardwareAsset(params.id, dto);
  }

  @NeedLogin()
  @Get('cloud')
  async getCloudAssets(@Query() query: CloudAssetQueryDto) {
    return this.assetService.getCloudAssets({
      page: query.page,
      pageSize: query.pageSize,
      type: query.type,
      vendor: query.vendor,
      status: query.status,
      projectId: query.projectId,
    });
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('cloud')
  async createCloudAsset(@Req() req: RequestWithUserContext, @Body() dto: Record<string, unknown>) {
    const { userId } = req.userContext;
    return this.assetService.createCloudAsset(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Patch('cloud/:id')
  async updateCloudAsset(@Param() params: AssetIdParamDto, @Body() dto: Record<string, unknown>) {
    return this.assetService.updateCloudAsset(params.id, dto);
  }

  @NeedLogin()
  @Get('insights')
  async getAssetInsights(@Query() query: AssetTrendQueryDto) {
    return this.assetService.getAssetInsights(query.projectId);
  }

  @NeedLogin()
  @Get('trend')
  async getAssetTrend(@Query() query: AssetTrendQueryDto) {
    return this.assetService.getAssetTrend(query.projectId, query.monthsBack);
  }

  @NeedLogin()
  @Get('cmdb/config')
  async getCmdbConfig(@Query() query: CmdbConfigQueryDto) {
    return this.assetService.getCmdbConfig(query.ruleType, query.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('cmdb/config')
  async createCmdbConfig(
    @Req() req: RequestWithUserContext,
    @Body() dto: UpsertCmdbConfigDto,
  ) {
    const { userId } = req.userContext;
    return this.assetService.createCmdbConfig(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('cmdb/config/:id')
  async updateCmdbConfig(
    @Param() params: AssetIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Partial<UpsertCmdbConfigDto>,
  ) {
    const { userId } = req.userContext;
    return this.assetService.updateCmdbConfig(params.id, dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Delete('cmdb/config/:id')
  async deleteCmdbConfig(@Param() params: AssetIdParamDto) {
    return this.assetService.deleteCmdbConfig(params.id);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('cmdb/test-connection')
  async testCmdbConnection(@Body() dto: RuleIdBodyDto) {
    return this.assetService.testCmdbConnection(dto.ruleId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('cmdb/sync')
  async syncCmdbAssets(@Body() dto: RuleIdBodyDto) {
    return this.assetService.syncCmdbAssets(dto.ruleId);
  }
}
