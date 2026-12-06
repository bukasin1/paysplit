import { Public } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService, HealthIndicatorService } from '@nestjs/terminus';
import { sql } from 'drizzle-orm';
import type { Database } from '../database/database.js';

@ApiTags('health')
@Public()
@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  /** Liveness: the process is up. */
  @ApiOperation({ summary: 'Liveness: the process is up', description: 'Used by the host as its health check.' })
  @Get('health')
  live() {
    return { status: 'ok' };
  }

  /** Readiness: the database answers. */
  @ApiOperation({ summary: 'Readiness: the database answers', description: '503 when the database is unreachable.' })
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      async () => {
        const check = this.indicator.check('database');
        try {
          await this.db.execute(sql`select 1`);
          return check.up();
        } catch (error) {
          return check.down({ message: (error as Error).message });
        }
      },
    ]);
  }
}
