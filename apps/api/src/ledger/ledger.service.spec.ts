import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, createUser } from '../../test/test-db.js';
import type { Database } from '../database/database.js';
import { wallets } from '../database/schema.js';
import { assertBalanced, LedgerService } from './ledger.service.js';

describe('LedgerService', () => {
  let db: Database;
  let ledger: LedgerService;

  beforeAll(async () => {
    db = await createTestDb();
    ledger = new LedgerService(db);
  });

  it('derives balances from balanced journals', async () => {
    const user = await createUser(db);
    const external = await ledger.account(db, user.id, 'external');
    const salary = await ledger.account(db, user.id, 'salary');

    await ledger.post(db, {
      userId: user.id,
      type: 'salary_payin',
      reference: `payin:${user.id}`,
      description: 'Salary',
      postings: [
        { accountId: external, amount: -50_000 },
        { accountId: salary, amount: 50_000 },
      ],
    });

    expect(await ledger.balance(db, salary)).toBe(50_000);
    expect(await ledger.balance(db, external)).toBe(-50_000);
  });

  it('posts a reference only once', async () => {
    const user = await createUser(db);
    const external = await ledger.account(db, user.id, 'external');
    const salary = await ledger.account(db, user.id, 'salary');
    const journal = {
      userId: user.id,
      type: 'salary_payin' as const,
      reference: `dup:${user.id}`,
      description: 'Salary',
      postings: [
        { accountId: external, amount: -10_000 },
        { accountId: salary, amount: 10_000 },
      ],
    };

    const first = await ledger.post(db, journal);
    const second = await ledger.post(db, journal);

    expect(first.created).toBe(true);
    expect(second).toEqual({ id: first.id, created: false });
    expect(await ledger.balance(db, salary)).toBe(10_000);
  });

  it('reuses the same account per user and type, and per wallet', async () => {
    const user = await createUser(db);
    expect(await ledger.account(db, user.id, 'salary')).toBe(await ledger.account(db, user.id, 'salary'));

    const [wallet] = await db
      .insert(wallets)
      .values({ userId: user.id, name: 'Rent', category: 'housing' })
      .returning();
    const walletAccount = await ledger.walletAccount(db, user.id, wallet.id);
    expect(await ledger.walletAccount(db, user.id, wallet.id)).toBe(walletAccount);
    expect(await ledger.walletBalances([wallet.id])).toEqual(new Map([[wallet.id, 0]]));
  });

  it('runs inside a transaction and rolls back with it', async () => {
    const user = await createUser(db);
    const external = await ledger.account(db, user.id, 'external');
    const salary = await ledger.account(db, user.id, 'salary');

    await expect(
      db.transaction(async (tx) => {
        await ledger.lock(tx, salary);
        await ledger.post(tx, {
          userId: user.id,
          type: 'salary_payin',
          reference: `tx:${user.id}`,
          description: 'Salary',
          postings: [
            { accountId: external, amount: -1 },
            { accountId: salary, amount: 1 },
          ],
        });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await ledger.balance(db, salary)).toBe(0);
  });
});

describe('assertBalanced', () => {
  it('rejects unbalanced, single-sided, zero and fractional postings', () => {
    expect(() =>
      assertBalanced([
        { accountId: 'a', amount: 1 },
        { accountId: 'b', amount: -2 },
      ]),
    ).toThrow(/Unbalanced/);
    expect(() => assertBalanced([{ accountId: 'a', amount: 1 }])).toThrow(/two postings/);
    expect(() =>
      assertBalanced([
        { accountId: 'a', amount: 0 },
        { accountId: 'b', amount: 0 },
      ]),
    ).toThrow(/Invalid/);
    expect(() =>
      assertBalanced([
        { accountId: 'a', amount: 0.5 },
        { accountId: 'b', amount: -0.5 },
      ]),
    ).toThrow(/Invalid/);
  });
});
