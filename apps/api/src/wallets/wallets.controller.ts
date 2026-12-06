import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { VerifiedCustomerGuard } from '../auth/guards.js';
import { idempotencyKey } from '../common/http.js';
import type { User } from '../users/user.js';
import {
  type UpdateWalletDto,
  updateWalletSchema,
  type WalletDto,
  walletSchema,
  WalletsService,
  withdrawSchema,
} from './wallets.service.js';
import { ApiAccess, ApiDoc } from '../common/api-docs.js';
import { walletDetailResponse, walletListResponse, walletResponse } from '../common/api-responses.js';

@ApiTags('wallets')
@ApiAccess('verified')
@UseGuards(VerifiedCustomerGuard)
@Controller('wallets')
export class WalletsController {
  constructor(private readonly wallets: WalletsService) {}

  @Get()
  @ApiDoc({
    summary: 'List wallets',
    description: 'Active wallets with balances, plus the total.',
    response: walletListResponse,
  })
  list(@CurrentUser() user: User) {
    return this.wallets.list(user.id);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Wallet with recent activity',
    response: walletDetailResponse,
    errors: { 400: 'Invalid id (must be a UUID)', 404: 'Wallet not found' },
  })
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.wallets.get(user.id, id);
  }

  @Post()
  @ApiDoc({
    summary: 'Create a wallet',
    status: 201,
    response: walletResponse,
    errors: { 400: 'Invalid request (one message per invalid field)' },
  })
  create(@CurrentUser() user: User, @Body({ schema: walletSchema }) body: WalletDto) {
    return this.wallets.create(user.id, body);
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Update a wallet',
    description: 'Send only the fields to change.',
    response: walletDetailResponse,
    errors: {
      400: 'Invalid request (one message per invalid field), or invalid id (must be a UUID)',
      404: 'Wallet not found',
    },
  })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateWalletSchema }) body: UpdateWalletDto,
  ) {
    return this.wallets.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiDoc({
    summary: 'Archive a wallet',
    status: 204,
    errors: {
      400: 'Invalid id (must be a UUID)',
      404: 'Wallet not found',
      409: 'Move the money out first, or delete the rules that pay into it',
    },
  })
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.wallets.archive(user.id, id);
  }

  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @Post(':id/withdraw')
  @ApiDoc({
    summary: 'Move money back to the salary account',
    description: 'Retrying with the same Idempotency-Key does not move the money twice.',
    status: 201,
    response: walletDetailResponse,
    errors: {
      400: 'Invalid request, missing Idempotency-Key, or not enough money in the wallet',
      404: 'Wallet not found',
    },
  })
  withdraw(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: withdrawSchema }) body: { amount: number },
    @Headers('idempotency-key') key?: string,
  ) {
    return this.wallets.withdraw(user.id, id, body.amount, idempotencyKey(key));
  }
}
