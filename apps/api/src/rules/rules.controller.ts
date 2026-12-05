import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import type { User } from '../users/user.js';
import {
  type CreateRuleDto,
  createRuleSchema,
  RulesService,
  type UpdateRuleDto,
  updateRuleSchema,
} from './rules.service.js';

@ApiTags('rules')
@UseGuards(VerifiedCustomerGuard)
@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.rules.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: User, @Body({ schema: createRuleSchema }) body: CreateRuleDto) {
    return this.rules.create(user.id, body);
  }

  /** Edit, or pause/resume with `{ "active": false | true }`. */
  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateRuleSchema }) body: UpdateRuleDto,
  ) {
    return this.rules.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.rules.remove(user.id, id);
  }
}
