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

@ApiTags('wallets')
@UseGuards(VerifiedCustomerGuard)
@Controller('wallets')
export class WalletsController {
  constructor(private readonly wallets: WalletsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.wallets.list(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.wallets.get(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: User, @Body({ schema: walletSchema }) body: WalletDto) {
    return this.wallets.create(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateWalletSchema }) body: UpdateWalletDto,
  ) {
    return this.wallets.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.wallets.archive(user.id, id);
  }

  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @Post(':id/withdraw')
  withdraw(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: withdrawSchema }) body: { amount: number },
    @Headers('idempotency-key') key?: string,
  ) {
    return this.wallets.withdraw(user.id, id, body.amount, idempotencyKey(key));
  }
}
