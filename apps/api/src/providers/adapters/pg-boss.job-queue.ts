import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { PgBoss } from 'pg-boss';
import type { JobHandler, JobQueue, PublishOptions } from '../job-queue.js';

/** JobQueue on pg-boss: jobs live in the same Postgres, no extra infrastructure. */
export class PgBossJobQueue implements JobQueue {
  readonly name = 'pg-boss';
  private readonly logger = new Logger(PgBossJobQueue.name);
  private readonly queues = new Set<string>();

  constructor(private readonly boss: PgBoss) {}

  static async connect(connectionString: string): Promise<PgBossJobQueue> {
    const boss = new PgBoss(connectionString);
    boss.on('error', (error) => new Logger(PgBossJobQueue.name).error(error));
    await boss.start();
    return new PgBossJobQueue(boss);
  }

  async publish<T extends object>(queue: string, data: T, options: PublishOptions = {}): Promise<void> {
    await this.ensureQueue(queue);
    await this.boss.send(queue, data, {
      singletonKey: options.singletonKey,
      startAfter: options.delaySeconds,
      retryLimit: options.retryLimit ?? 5,
      retryBackoff: true,
    });
  }

  async subscribe<T extends object>(queue: string, handler: JobHandler<T>): Promise<void> {
    await this.ensureQueue(queue);
    await this.boss.work<T>(queue, async (jobs) => {
      for (const job of jobs) {
        try {
          await handler(job.data);
        } catch (error) {
          this.logger.warn(`Job ${queue}/${job.id} failed: ${(error as Error).message}`);
          Sentry.captureException(error, { tags: { queue } });
          throw error;
        }
      }
    });
  }

  async schedule(queue: string, cron: string, tz = 'UTC'): Promise<void> {
    await this.ensureQueue(queue);
    await this.boss.schedule(queue, cron, null, { tz });
  }

  async close(): Promise<void> {
    await this.boss.stop({ graceful: true });
  }

  private async ensureQueue(queue: string) {
    if (this.queues.has(queue)) return;
    await this.boss.createQueue(queue);
    this.queues.add(queue);
  }
}
