import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export class ProjectScopedQueryDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class DateRangeProjectQueryDto extends ProjectScopedQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;
}

export class PagedProjectQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class RuleTypeQueryDto {
  @IsOptional()
  @IsString()
  ruleType?: string;

  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class UpdatesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  category?: string;

  page = 1;
  pageSize = 10;
}

export class TimeDimensionQueryDto extends DateRangeProjectQueryDto {
  @IsOptional()
  @IsIn(['day', 'week', 'month', 'year'])
  timeDimension = 'month';
}
