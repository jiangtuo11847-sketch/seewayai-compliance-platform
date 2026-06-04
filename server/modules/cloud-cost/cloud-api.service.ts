import { Injectable, Logger } from '@nestjs/common';
import {
  EC2Client,
  DescribeInstancesCommand,
  type DescribeInstancesCommandOutput,
  type Instance,
} from '@aws-sdk/client-ec2';
import {
  CloudWatchClient,
  GetMetricStatisticsCommand,
  type GetMetricStatisticsCommandOutput,
} from '@aws-sdk/client-cloudwatch';

export interface AwsConfig {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  roleArn?: string;
}

export interface AwsInstanceInventory {
  instanceId: string;
  instanceName: string;
  instanceType: string;
  state: string;
  region: string;
}

@Injectable()
export class CloudApiService {
  private readonly logger = new Logger(CloudApiService.name);

  private createEc2Client(config: AwsConfig): EC2Client {
    return new EC2Client({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  private createCloudWatchClient(config: AwsConfig): CloudWatchClient {
    return new CloudWatchClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async testConnection(
    config: AwsConfig,
  ): Promise<{ success: boolean; message: string; instanceCount?: number }> {
    try {
      const ec2 = this.createEc2Client(config);
      const response = await ec2.send(
        new DescribeInstancesCommand({
          MaxResults: 5,
          Filters: [{ Name: 'instance-state-name', Values: ['running'] }],
        }),
      );

      let runningCount = 0;
      if (response.Reservations) {
        for (const reservation of response.Reservations) {
          if (reservation.Instances) {
            runningCount += reservation.Instances.length;
          }
        }
      }

      this.logger.log(
        `AWS connection test succeeded in ${config.region}, found ${runningCount} running instances`,
      );
      return {
        success: true,
        message: `连接成功，Region: ${config.region}，发现 ${runningCount} 个运行中的实例`,
        instanceCount: runningCount,
      };
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`AWS connection test failed: ${errMsg}`);

      let userMessage: string;
      if (errMsg.includes('AuthFailure') || errMsg.includes('InvalidClientTokenId')) {
        userMessage = 'AWS凭证无效，请检查Access Key ID和Secret Access Key是否正确';
      } else if (errMsg.includes('UnauthorizedOperation') || errMsg.includes('AccessDenied')) {
        userMessage = 'AWS凭证没有EC2访问权限，请确认IAM策略包含ec2:DescribeInstances';
      } else if (errMsg.includes('InvalidParameterValue')) {
        userMessage = `Region "${config.region}" 无效，请检查Region配置`;
      } else {
        userMessage = `AWS连接失败: ${errMsg}`;
      }
      return { success: false, message: userMessage };
    }
  }

  async fetchInstanceInventory(
    config: AwsConfig,
  ): Promise<AwsInstanceInventory[]> {
    const ec2 = this.createEc2Client(config);
    const results: AwsInstanceInventory[] = [];
    let nextToken: string | undefined;

    do {
      const response: DescribeInstancesCommandOutput = await ec2.send(
        new DescribeInstancesCommand({
          NextToken: nextToken,
          Filters: [{ Name: 'instance-state-name', Values: ['running', 'stopped'] }],
        }),
      );

      if (response.Reservations) {
        for (const reservation of response.Reservations) {
          if (!reservation.Instances) continue;
          for (const instance of reservation.Instances) {
            const nameTag = this.extractNameTag(instance);
            results.push({
              instanceId: instance.InstanceId ?? '',
              instanceName: nameTag,
              instanceType: instance.InstanceType ?? '',
              state: instance.State?.Name ?? 'unknown',
              region: config.region,
            });
          }
        }
      }

      nextToken = response.NextToken;
    } while (nextToken);

    this.logger.log(
      `Fetched ${results.length} instances from ${config.region}`,
    );
    return results;
  }

  async fetchCpuMetrics(
    config: AwsConfig,
    instanceIds: string[],
    period: number = 7,
  ): Promise<Record<string, { avg: number; max: number }>> {
    const cw = this.createCloudWatchClient(config);
    const results: Record<string, { avg: number; max: number }> = {};
    const now = new Date();
    const startTime = new Date(now.getTime() - period * 24 * 60 * 60 * 1000);

    for (const instanceId of instanceIds) {
      try {
        const response: GetMetricStatisticsCommandOutput = await cw.send(
          new GetMetricStatisticsCommand({
            Namespace: 'AWS/EC2',
            MetricName: 'CPUUtilization',
            Dimensions: [
              { Name: 'InstanceId', Value: instanceId },
            ],
            StartTime: startTime,
            EndTime: now,
            Period: 300,
            Statistics: ['Average', 'Maximum'],
          }),
        );

        if (response.Datapoints && response.Datapoints.length > 0) {
          const avgSum = response.Datapoints.reduce(
            (sum: number, dp: { Average?: number }) => sum + (dp.Average ?? 0),
            0,
          );
          const maxVal = Math.max(
            ...response.Datapoints.map((dp: { Maximum?: number }) => dp.Maximum ?? 0),
          );
          results[instanceId] = {
            avg: Math.round((avgSum / response.Datapoints.length) * 100) / 100,
            max: Math.round(maxVal * 100) / 100,
          };
        } else {
          results[instanceId] = { avg: 0, max: 0 };
        }
      } catch (error) {
        this.logger.warn(
          `Failed to fetch CPU metrics for ${instanceId}: ${error instanceof Error ? error.message : 'Unknown'}`,
        );
        results[instanceId] = { avg: 0, max: 0 };
      }
    }

    return results;
  }

  async fetchMemoryMetrics(
    config: AwsConfig,
    instanceIds: string[],
    period: number = 7,
  ): Promise<Record<string, { avg: number }>> {
    const cw = this.createCloudWatchClient(config);
    const results: Record<string, { avg: number }> = {};
    const now = new Date();
    const startTime = new Date(now.getTime() - period * 24 * 60 * 60 * 1000);

    for (const instanceId of instanceIds) {
      try {
        const response: GetMetricStatisticsCommandOutput = await cw.send(
          new GetMetricStatisticsCommand({
            Namespace: 'CWAgent',
            MetricName: 'mem_used_percent',
            Dimensions: [
              { Name: 'InstanceId', Value: instanceId },
            ],
            StartTime: startTime,
            EndTime: now,
            Period: 300,
            Statistics: ['Average'],
          }),
        );

        if (response.Datapoints && response.Datapoints.length > 0) {
          const avgSum = response.Datapoints.reduce(
            (sum: number, dp: { Average?: number }) => sum + (dp.Average ?? 0),
            0,
          );
          results[instanceId] = {
            avg: Math.round((avgSum / response.Datapoints.length) * 100) / 100,
          };
        } else {
          results[instanceId] = { avg: 0 };
        }
      } catch (error) {
        this.logger.warn(
          `Failed to fetch memory metrics for ${instanceId}: ${error instanceof Error ? error.message : 'Unknown'}`,
        );
        results[instanceId] = { avg: 0 };
      }
    }

    return results;
  }

  async fetchNetworkMetrics(
    config: AwsConfig,
    instanceIds: string[],
    period: number = 7,
  ): Promise<Record<string, { inRate: number; outRate: number }>> {
    const cw = this.createCloudWatchClient(config);
    const results: Record<string, { inRate: number; outRate: number }> = {};
    const now = new Date();
    const startTime = new Date(now.getTime() - period * 24 * 60 * 60 * 1000);

    for (const instanceId of instanceIds) {
      try {
        const [inResponse, outResponse] = await Promise.all([
          cw.send(
            new GetMetricStatisticsCommand({
              Namespace: 'AWS/EC2',
              MetricName: 'NetworkIn',
              Dimensions: [
                { Name: 'InstanceId', Value: instanceId },
              ],
              StartTime: startTime,
              EndTime: now,
              Period: 300,
              Statistics: ['Average'],
            }),
          ),
          cw.send(
            new GetMetricStatisticsCommand({
              Namespace: 'AWS/EC2',
              MetricName: 'NetworkOut',
              Dimensions: [
                { Name: 'InstanceId', Value: instanceId },
              ],
              StartTime: startTime,
              EndTime: now,
              Period: 300,
              Statistics: ['Average'],
            }),
          ),
        ]);

        const inAvg =
          inResponse.Datapoints && inResponse.Datapoints.length > 0
            ? inResponse.Datapoints.reduce(
                (sum: number, dp: { Average?: number }) => sum + (dp.Average ?? 0),
                0,
              ) / inResponse.Datapoints.length
            : 0;

        const outAvg =
          outResponse.Datapoints && outResponse.Datapoints.length > 0
            ? outResponse.Datapoints.reduce(
                (sum: number, dp: { Average?: number }) => sum + (dp.Average ?? 0),
                0,
              ) / outResponse.Datapoints.length
            : 0;

        results[instanceId] = {
          inRate: Math.round(inAvg * 100) / 100,
          outRate: Math.round(outAvg * 100) / 100,
        };
      } catch (error) {
        this.logger.warn(
          `Failed to fetch network metrics for ${instanceId}: ${error instanceof Error ? error.message : 'Unknown'}`,
        );
        results[instanceId] = { inRate: 0, outRate: 0 };
      }
    }

    return results;
  }

  private extractNameTag(instance: Instance): string {
    if (instance.Tags && instance.Tags.length > 0) {
      const nameTag = instance.Tags.find(
        (tag: { Key?: string }) => tag.Key === 'Name',
      );
      if (nameTag?.Value) return nameTag.Value;
    }
    return instance.InstanceId ?? '';
  }
}
