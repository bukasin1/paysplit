import { Module } from '@nestjs/common';
import { SplitRunsService } from './split-runs.service.js';
import { SplitsController } from './splits.controller.js';

@Module({
  controllers: [SplitsController],
  providers: [SplitRunsService],
  exports: [SplitRunsService],
})
export class SplitsModule {}
