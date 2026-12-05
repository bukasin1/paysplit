import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { Env } from '../config/env.js';
import type { Database } from '../database/database.js';
import { type KycStatus, kycVerifications, users } from '../database/schema.js';
import { SalaryAccountsService } from '../payments/salary-accounts.service.js';
import { KYC_PROVIDER, type KycProvider } from '../providers/kyc-provider.js';
import type { User } from '../users/user.js';
import type { IdentityDto, SelfieDto } from './kyc.schemas.js';
import { maskId, namesMatch } from './name-match.js';

type Step = 'identity' | 'liveness' | 'done';

/**
 * Two steps: look up the BVN/NIN (name must match the account), then a selfie
 * liveness + face match. Approval opens the salary account. ID numbers are never stored in full.
 */
@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(KYC_PROVIDER) private readonly kyc: KycProvider,
    private readonly salaryAccounts: SalaryAccountsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async status(user: User) {
    const latest = await this.latest(user.id);
    return {
      status: user.kycStatus,
      step: latest?.step ?? 'identity',
      idType: latest?.idType ?? null,
      idNumberMasked: latest?.idNumberMasked ?? null,
      reason: latest?.failureReason ?? null,
    };
  }

  async submitIdentity(user: User, input: IdentityDto) {
    this.assertCanVerify(user);
    const record = await this.kyc.lookupIdentity(input.idType, input.idNumber);
    const label = input.idType.toUpperCase();

    let status: KycStatus = 'in_progress';
    let step: Step = 'liveness';
    let reason: string | null = null;
    if (!record) {
      [status, step, reason] = [
        'action_required',
        'identity',
        `We couldn't find that ${label}. Check the number and try again.`,
      ];
    } else if (!namesMatch(record, user) && this.config.get('KYC_STRICT_NAME_MATCH', { infer: true })) {
      [status, step, reason] = [
        'action_required',
        'identity',
        `The name on this ${label} doesn't match the name on your account.`,
      ];
    }

    await this.db.transaction(async (tx) => {
      await tx.insert(kycVerifications).values({
        userId: user.id,
        idType: input.idType,
        idNumberMasked: maskId(input.idNumber),
        provider: this.kyc.name,
        status,
        step,
        matchedName: record ? [record.firstName, record.middleName, record.lastName].filter(Boolean).join(' ') : null,
        failureReason: reason,
      });
      await tx.update(users).set({ kycStatus: status }).where(eq(users.id, user.id));
      await this.audit.log(
        {
          actorId: user.id,
          actorRole: 'customer',
          action: 'kyc.identity_submitted',
          targetType: 'user',
          targetId: user.id,
          metadata: { idType: input.idType, status },
        },
        tx,
      );
    });
    return { status, step, reason };
  }

  async submitSelfie(user: User, input: SelfieDto) {
    this.assertCanVerify(user);
    const latest = await this.latest(user.id);
    if (
      !latest ||
      latest.step !== 'liveness' ||
      latest.idType !== input.idType ||
      latest.idNumberMasked !== maskId(input.idNumber)
    ) {
      throw new BadRequestException('Verify your ID number first');
    }

    const result = await this.kyc.verifySelfie(input.idType, input.idNumber, input.selfieImage);
    const status: KycStatus =
      result.status === 'approved'
        ? 'approved'
        : result.status === 'pending_review'
          ? 'pending_review'
          : 'action_required';
    const reason =
      status === 'action_required'
        ? (result.reason ?? "Your selfie didn't match your ID photo. Try again in good light.")
        : null;

    await this.db.transaction(async (tx) => {
      await tx
        .update(kycVerifications)
        .set({
          status,
          step: status === 'action_required' ? 'liveness' : 'done',
          providerReference: result.reference,
          failureReason: reason,
        })
        .where(eq(kycVerifications.id, latest.id));
      await tx.update(users).set({ kycStatus: status }).where(eq(users.id, user.id));
      await this.audit.log(
        {
          actorId: user.id,
          actorRole: 'customer',
          action: `kyc.${status}`,
          targetType: 'user',
          targetId: user.id,
        },
        tx,
      );
    });

    let salaryAccount = null;
    if (status === 'approved') {
      // KYC stays approved if the provider is down; POST /salary-account retries.
      salaryAccount = await this.salaryAccounts.provision(user, input).catch((error: Error) => {
        this.logger.error(`Salary account for ${user.id} failed: ${error.message}`);
        return null;
      });
      await this.notifications.notify(user.id, {
        type: 'kyc_approved',
        title: 'Identity verified',
        body: salaryAccount
          ? `You're verified. Your salary account is ${salaryAccount.accountNumber} (${salaryAccount.bankName}).`
          : "You're verified. We're finishing your salary account setup.",
        link: '/dashboard',
      });
    }
    return { status, reason, salaryAccount };
  }

  private assertCanVerify(user: User) {
    if (user.kycStatus === 'approved') throw new ConflictException('Identity already verified');
    if (!user.onboarded) throw new BadRequestException('Complete your profile first');
  }

  private async latest(userId: string) {
    const [row] = await this.db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, userId))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);
    return row;
  }
}
