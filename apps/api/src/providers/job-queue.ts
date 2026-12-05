// Port for background jobs and schedules (pg-boss today, BullMQ tomorrow).

export const JOB_QUEUE = Symbol('JOB_QUEUE');

export interface PublishOptions {
  /** Only one queued job per key: duplicates are dropped. */
  singletonKey?: string;
  /** Delay in seconds. */
  delaySeconds?: number;
  retryLimit?: number;
}

export type JobHandler<T> = (data: T) => Promise<void>;

export interface JobQueue {
  readonly name: string;
  publish<T extends object>(queue: string, data: T, options?: PublishOptions): Promise<void>;
  /** Handlers throw to have the job retried with backoff. */
  subscribe<T extends object>(queue: string, handler: JobHandler<T>): Promise<void>;
  /** Cron schedule (UTC unless tz given). */
  schedule(queue: string, cron: string, tz?: string): Promise<void>;
}
