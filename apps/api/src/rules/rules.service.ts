import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { isUniqueViolation } from '../common/http.js';
import type { Database, Tx } from '../database/database.js';
import { beneficiaries, type RuleMethod, splitRules, wallets } from '../database/schema.js';

const ruleFields = {
  /** Optional label, e.g. "Mum's allowance". The destination name is shown when empty. */
  name: z.string().trim().max(60).nullish(),
  method: z.enum(['fixed', 'percentage']),
  /** Fixed: kobo. Percentage: basis points (10000 = 100%). */
  value: z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .meta({ description: 'Fixed: kobo. Percentage: basis points (2500 = 25%)', example: 2500 }),
  /** 1 runs first. */
  priority: z.number().int().min(1).max(10).meta({ description: '1 runs first' }),
};
const percentageCap = (r: { method?: RuleMethod; value?: number }) =>
  r.method !== 'percentage' || r.value === undefined || r.value <= 10_000;
const capMessage = { message: 'A percentage can be at most 100%', path: ['value'] };

export const createRuleSchema = z
  .object({
    destination: z.object({ type: z.enum(['wallet', 'beneficiary']), id: z.uuid() }),
    ...ruleFields,
  })
  .refine(percentageCap, capMessage);
export type CreateRuleDto = z.infer<typeof createRuleSchema>;

export const updateRuleSchema = z
  .object({ ...ruleFields, active: z.boolean() })
  .partial()
  .refine(percentageCap, capMessage);
export type UpdateRuleDto = z.infer<typeof updateRuleSchema>;

const MAX_BASIS_POINTS = 10_000;

/** Split rules: one per destination, run in priority order. */
@Injectable()
export class RulesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string) {
    const rows = await this.db
      .select({
        rule: splitRules,
        walletName: wallets.name,
        beneficiaryName: beneficiaries.accountName,
        nickname: beneficiaries.nickname,
        bankName: beneficiaries.bankName,
      })
      .from(splitRules)
      .leftJoin(wallets, eq(wallets.id, splitRules.walletId))
      .leftJoin(beneficiaries, eq(beneficiaries.id, splitRules.beneficiaryId))
      .where(and(eq(splitRules.userId, userId), isNull(splitRules.deletedAt)))
      .orderBy(asc(splitRules.priority), asc(splitRules.createdAt), asc(splitRules.id));
    const items = rows.map(({ rule, ...d }) => ({
      ...rule,
      destination: rule.walletId
        ? { type: 'wallet' as const, id: rule.walletId, name: d.walletName! }
        : {
            type: 'beneficiary' as const,
            id: rule.beneficiaryId!,
            name: d.nickname ?? d.beneficiaryName!,
            bankName: d.bankName,
          },
    }));
    const active = items.filter((r) => r.active);
    return {
      items,
      totalPercentage: active.filter((r) => r.method === 'percentage').reduce((sum, r) => sum + r.value, 0),
      totalFixed: active.filter((r) => r.method === 'fixed').reduce((sum, r) => sum + r.value, 0),
    };
  }

  async create(userId: string, input: CreateRuleDto) {
    const { destination, ...fields } = input;
    await this.assertDestination(userId, destination);
    return this.db.transaction(async (tx) => {
      await this.assertPercentageTotal(tx, userId, fields.method === 'percentage' ? fields.value : 0);
      try {
        const [rule] = await tx
          .insert(splitRules)
          .values({
            userId,
            ...fields,
            walletId: destination.type === 'wallet' ? destination.id : null,
            beneficiaryId: destination.type === 'beneficiary' ? destination.id : null,
          })
          .returning();
        await this.log(tx, userId, 'rule.created', rule.id, input);
        return rule;
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictException('This destination already has a rule');
        throw error;
      }
    });
  }

  async update(userId: string, id: string, input: UpdateRuleDto) {
    return this.db.transaction(async (tx) => {
      const rule = await this.find(tx, userId, id);
      const next = { ...rule, ...input };
      if (next.method === 'percentage' && next.value > MAX_BASIS_POINTS) {
        throw new BadRequestException('A percentage can be at most 100%');
      }
      if (next.active) await this.assertPercentageTotal(tx, userId, next.method === 'percentage' ? next.value : 0, id);
      const [row] = await tx.update(splitRules).set(input).where(eq(splitRules.id, id)).returning();
      await this.log(tx, userId, 'rule.updated', id, input);
      return row;
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.find(tx, userId, id);
      await tx.update(splitRules).set({ deletedAt: new Date(), active: false }).where(eq(splitRules.id, id));
      await this.log(tx, userId, 'rule.deleted', id, {});
    });
  }

  private async find(tx: Tx, userId: string, id: string) {
    const [rule] = await tx
      .select()
      .from(splitRules)
      .where(and(eq(splitRules.id, id), eq(splitRules.userId, userId), isNull(splitRules.deletedAt)));
    if (!rule) throw new NotFoundException('Rule not found');
    return rule;
  }

  private async assertDestination(userId: string, destination: CreateRuleDto['destination']) {
    const table = destination.type === 'wallet' ? wallets : beneficiaries;
    const [row] = await this.db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, destination.id), eq(table.userId, userId), isNull(table.archivedAt)));
    if (!row) throw new NotFoundException(`${destination.type === 'wallet' ? 'Wallet' : 'Beneficiary'} not found`);
  }

  /** Active percentage rules can't add up to more than 100% of the salary. Locks the user's rules while checking. */
  private async assertPercentageTotal(tx: Tx, userId: string, adding: number, excludeId?: string) {
    if (adding === 0) return;
    const rows = await tx
      .select({ method: splitRules.method, value: splitRules.value })
      .from(splitRules)
      .where(
        and(
          eq(splitRules.userId, userId),
          eq(splitRules.active, true),
          isNull(splitRules.deletedAt),
          excludeId ? ne(splitRules.id, excludeId) : undefined,
        ),
      )
      .for('update');
    const total = rows.filter((r) => r.method === 'percentage').reduce((sum, r) => sum + r.value, 0) + adding;
    if (total > MAX_BASIS_POINTS) {
      throw new BadRequestException(`Percentage rules would add up to ${total / 100}% of your salary`);
    }
  }

  private log(tx: Tx, userId: string, action: string, id: string, metadata: Record<string, unknown>) {
    return this.audit.log(
      { actorId: userId, actorRole: 'customer', action, targetType: 'split_rule', targetId: id, metadata },
      tx,
    );
  }
}
