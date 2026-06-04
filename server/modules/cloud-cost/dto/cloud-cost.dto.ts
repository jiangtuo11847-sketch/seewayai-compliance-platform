import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import {
  DateRangeProjectQueryDto,
  PaginationQueryDto,
  ProjectScopedQueryDto,
  RuleTypeQueryDto,
  TimeDimensionQueryDto,
} from '@server/common/dto/base.dto';

export class CostSummaryQueryDto extends TimeDimensionQueryDto {}

export class CloudCostIdParamDto {
  @IsUUID()
  id!: string;
}

export class CostOptimizationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  productCode?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;
}

export class CostAttributionQueryDto extends DateRangeProjectQueryDto {
  @IsOptional()
  @IsIn(['company', 'costCenter', 'cost_center', 'owner', 'product', 'account'])
  dimension = 'company';
}

export class BatchAttributionUpdateDto {
  @IsIn(['company', 'costCenter', 'cost_center', 'owner', 'product', 'account'])
  dimension!: string;

  @IsString()
  dimensionValue!: string;

  @IsOptional()
  @IsString()
  rawDimensionValue?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;

  @IsOptional()
  @IsString()
  belongCompany?: string;

  @IsOptional()
  @IsString()
  costCenter?: string;

  @IsOptional()
  @IsString()
  owner?: string;
}

export class BillImportItemDto {
  @IsString()
  accountId!: string;

  @IsString()
  resourceType!: string;

  @IsISO8601({ strict: true })
  costDate!: string;

  @Type(() => Number)
  @IsNumber()
  amount!: number;

  @IsOptional()
  @IsString()
  belongCompany?: string;

  @IsOptional()
  @IsString()
  costCenter?: string;

  @IsOptional()
  @IsString()
  owner?: string;
}

export class ImportBillsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BillImportItemDto)
  items!: BillImportItemDto[];
}

export class BillListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  accountId?: string;

  @IsOptional()
  @IsString()
  resourceType?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsString()
  belongCompany?: string;

  @IsOptional()
  @IsString()
  costCenter?: string;

  @IsOptional()
  @IsString()
  owner?: string;

  @IsOptional()
  @IsString()
  productCode?: string;

  @IsOptional()
  @IsString()
  linkedAccountId?: string;
}

export class BillExportQueryDto extends DateRangeProjectQueryDto {
  @IsString()
  month!: string;
}

export class ConfigRuleQueryDto extends RuleTypeQueryDto {}

export class ConfigRuleDto {
  @IsString()
  ruleType!: string;

  @IsString()
  dimension!: string;

  @IsString()
  sourceKey!: string;

  @IsString()
  targetValue!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class DetectOptimizationsDto extends ProjectScopedQueryDto {}

export class StorageSyncDto extends ProjectScopedQueryDto {}

export class StorageConnectionDto {
  @IsOptional()
  @IsUUID()
  configRuleId?: string;

  @IsIn(['aws_s3', 'volcengine_tos'])
  provider!: string;

  @IsString()
  bucketName!: string;

  @IsString()
  region!: string;

  @IsString()
  accessKeyId!: string;

  @IsString()
  secretAccessKey!: string;

  @IsOptional()
  @IsString()
  roleArn?: string;

  @IsOptional()
  @IsString()
  endpoint?: string;

  @IsOptional()
  @IsString()
  filePathPrefix?: string;
}

export class S3ConnectionDto extends StorageConnectionDto {
  provider = 'aws_s3';
}

export class OptimizationCloudApiConfigDto {
  @IsString()
  name!: string;

  @IsIn(['aws'])
  provider!: 'aws';

  @IsString()
  accessKeyId!: string;

  @IsString()
  secretAccessKey!: string;

  @IsString()
  region!: string;

  @IsOptional()
  @IsString()
  roleArn = '';

  @IsOptional()
  @IsBoolean()
  enabled = true;

  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class ResourceUtilizationQueryDto extends ProjectScopedQueryDto {
  @IsOptional()
  @IsString()
  resourceType?: string;
}

export class UpdateOptimizationStatusDto {
  @IsString()
  status!: string;
}
