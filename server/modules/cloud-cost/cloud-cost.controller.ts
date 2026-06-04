import { Controller, Get, Put, Post, Delete, Query, Body, Param, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CloudCostService } from './cloud-cost.service';
import { NeedLogin, CanRole, CanModule } from '@server/modules/auth/rbac.decorators';
import { BadRequestException } from '@nestjs/common';
import type { RequestWithUserContext } from '@server/common/types/request-context';
import {
  BatchAttributionUpdateDto,
  BillExportQueryDto,
  BillListQueryDto,
  CloudCostIdParamDto,
  ConfigRuleDto,
  ConfigRuleQueryDto,
  CostAttributionQueryDto,
  CostOptimizationsQueryDto,
  CostSummaryQueryDto,
  DetectOptimizationsDto,
  ImportBillsDto,
  OptimizationCloudApiConfigDto,
  ResourceUtilizationQueryDto,
  S3ConnectionDto,
  StorageConnectionDto,
  StorageSyncDto,
  UpdateOptimizationStatusDto,
} from './dto/cloud-cost.dto';

@Controller('api/cloud-cost')
@CanModule('cloudCost')
export class CloudCostController {
  constructor(private readonly cloudCostService: CloudCostService) {}

  @NeedLogin()
  @Get('summary')
  async getCostSummary(@Query() query: CostSummaryQueryDto) {
    return this.cloudCostService.getCostSummary(query);
  }

  @NeedLogin()
  @Get('optimizations')
  async getOptimizations(@Query() query: CostOptimizationsQueryDto) {
    return this.cloudCostService.getOptimizations(query);
  }

  @NeedLogin()
  @Get('attribution')
  async getAttribution(@Query() query: CostAttributionQueryDto) {
    return this.cloudCostService.getAttribution(query);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('attribution/batch')
  async batchUpdateAttribution(
    @Req() req: RequestWithUserContext,
    @Body() dto: BatchAttributionUpdateDto,
  ) {
    const { userId } = req.userContext;
    return this.cloudCostService.batchUpdateAttribution(
      dto.dimension,
      dto.dimensionValue,
      { belongCompany: dto.belongCompany, costCenter: dto.costCenter, owner: dto.owner },
      userId,
      dto.rawDimensionValue,
      { projectId: dto.projectId, startDate: dto.startDate, endDate: dto.endDate },
    );
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('bills/import')
  async importBills(
    @Body() dto: ImportBillsDto,
  ) {
    return this.cloudCostService.importBills(dto.items);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('bills/:id/attribution')
  async updateBillAttribution(
    @Param() params: CloudCostIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Record<string, unknown>,
  ) {
    const { userId } = req.userContext;
    return this.cloudCostService.updateBillAttribution(params.id, dto, userId);
  }

  @NeedLogin()
  @Get('bills/export-confirmation')
  async exportBillConfirmation(
    @Query() query: BillExportQueryDto,
    @Res() res: Response,
  ) {
    try {
      const result = await this.cloudCostService.exportConfirmationWorkbook({
        projectId: query.projectId,
        month: query.month,
      });
      const encodedFileName = encodeURIComponent(result.fileName);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${encodedFileName}"; filename*=UTF-8''${encodedFileName}`);
      res.setHeader('X-Bill-Row-Count', String(result.rowCount));
      res.setHeader('X-Bill-Total-Amount', String(result.totalAmount));
      res.send(result.buffer);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : '导出账单失败');
    }
  }

  @NeedLogin()
  @Get('bills')
  async getBillList(@Query() query: BillListQueryDto) {
    return this.cloudCostService.getBillList(query);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('optimizations/:id/status')
  async updateOptimizationStatus(
    @Param() params: CloudCostIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: UpdateOptimizationStatusDto,
  ) {
    const { userId } = req.userContext;
    return this.cloudCostService.updateOptimizationStatus(params.id, dto.status, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimizations/:id/redetect')
  async redetectOptimization(@Param() params: CloudCostIdParamDto) {
    return this.cloudCostService.redetectOptimization(params.id);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimizations/detect')
  async detectOptimizations(@Body() dto: DetectOptimizationsDto) {
    return this.cloudCostService.detectOptimizations(dto.projectId);
  }

  @NeedLogin()
  @Get('config/rules')
  async getConfigRules(@Query() query: ConfigRuleQueryDto) {
    return this.cloudCostService.getConfigRules(query.ruleType, query.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('config/rules')
  async createConfigRule(
    @Req() req: RequestWithUserContext,
    @Body() dto: ConfigRuleDto,
  ) {
    const { userId } = req.userContext;
    return this.cloudCostService.createConfigRule(dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Put('config/rules/:id')
  async updateConfigRule(
    @Param() params: CloudCostIdParamDto,
    @Req() req: RequestWithUserContext,
    @Body() dto: Partial<ConfigRuleDto>,
  ) {
    const { userId } = req.userContext;
    return this.cloudCostService.updateConfigRule(params.id, dto, userId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Delete('config/rules/:id')
  async deleteConfigRule(@Param() params: CloudCostIdParamDto) {
    return this.cloudCostService.deleteConfigRule(params.id);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('config/s3-sync')
  async syncBillsFromStorage(@Body() dto: StorageSyncDto) {
    return this.cloudCostService.syncBillsFromStorage(dto.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('config/s3-test')
  async testS3Connection(@Body() dto: S3ConnectionDto) {
    try {
      return await this.cloudCostService.testS3Connection(dto);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'S3连接测试失败');
    }
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('config/storage-test')
  async testStorageConnection(@Body() dto: StorageConnectionDto) {
    try {
      if (dto.provider === 'volcengine_tos') {
        return await this.cloudCostService.testTosConnection(dto);
      }
      return await this.cloudCostService.testS3Connection(dto);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : '连接测试失败');
    }
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimization/cloud-api/test')
  async testCloudApiConnection(@Body() dto: OptimizationCloudApiConfigDto) {
    return this.cloudCostService.testCloudApiConnection(dto);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimization/cloud-api/sync-inventory')
  async syncCloudApiInventory(@Body() dto: OptimizationCloudApiConfigDto) {
    return this.cloudCostService.syncCloudApiInventory(dto, dto.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimization/cloud-api/sync-metrics')
  async syncCloudApiMetrics(@Body() dto: OptimizationCloudApiConfigDto) {
    return this.cloudCostService.syncCloudApiMetrics(dto, dto.projectId);
  }

  @NeedLogin()
  @CanRole(['maintainer', 'admin'])
  @Post('optimization/cmdb/sync')
  async syncCmdbForOptimization(@Body() dto: StorageSyncDto) {
    return this.cloudCostService.syncCmdbForOptimization(dto.projectId);
  }

  @NeedLogin()
  @Get('optimization/utilization')
  async getResourceUtilization(@Query() query: ResourceUtilizationQueryDto) {
    return this.cloudCostService.getResourceUtilization(query.projectId, query.resourceType);
  }
}
