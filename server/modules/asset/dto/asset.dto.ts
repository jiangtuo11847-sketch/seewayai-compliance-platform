import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PagedProjectQueryDto, ProjectScopedQueryDto, RuleTypeQueryDto } from '@server/common/dto/base.dto';

export class AssetIdParamDto {
  @IsUUID()
  id!: string;
}

export class RuleIdBodyDto {
  @IsUUID()
  ruleId!: string;
}

export class HardwareAssetQueryDto extends PagedProjectQueryDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsIn(['in_use', 'idle', 'maintenance', 'disposed'])
  status?: string;
}

export class CloudAssetQueryDto extends PagedProjectQueryDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  vendor?: string;

  @IsOptional()
  @IsIn(['running', 'stopped', 'terminated'])
  status?: string;
}

export class AssetTrendQueryDto extends ProjectScopedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(3)
  @Max(36)
  monthsBack = 6;
}

export class CmdbConfigQueryDto extends RuleTypeQueryDto {}

export class UpsertCmdbConfigDto {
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
