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
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { ruleListResponse, ruleResponse } from '../common/api-responses.js';

@ApiTags('rules')
@ApiAccess('verified')
@UseGuards(VerifiedCustomerGuard)
@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  @ApiDoc({
    summary: 'List split rules',
    description: 'In priority order, with destination names and totals.',
    response: ruleListResponse,
  })
  list(@CurrentUser() user: User) {
    return this.rules.list(user.id);
  }

  @Post()
  @ApiDoc({
    summary: 'Create a split rule',
    description:
      '`fixed` takes `value` kobo; `percentage` takes `value` basis points (2500 = 25%). Lower `priority` runs first.',
    status: 201,
    response: ruleResponse,
    errors: {
      400: 'Invalid request, or active percentages would pass 100%',
      404: 'Wallet or beneficiary not found',
      409: 'This destination already has a rule',
    },
  })
  create(@CurrentUser() user: User, @Body({ schema: createRuleSchema }) body: CreateRuleDto) {
    return this.rules.create(user.id, body);
  }

  /** Edit, or pause/resume with `{ "active": false | true }`. */
  @Patch(':id')
  @ApiDoc({
    summary: 'Update a split rule',
    description: 'Send only the fields to change. `active: false` pauses the rule.',
    response: ruleResponse,
    errors: {
      400: 'Invalid request, invalid id (must be a UUID), or active percentages would pass 100%',
      404: 'Rule not found',
    },
  })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateRuleSchema }) body: UpdateRuleDto,
  ) {
    return this.rules.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Delete a split rule',
    description: 'Past splits keep their history.',
    status: 204,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Rule not found' },
  })
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.rules.remove(user.id, id);
  }
}
