import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, ne } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { Env } from '../config/env.js';
import type { Database } from '../database/database.js';
import { type KycStatus, kycVerifications, users } from '../database/schema.js';
import { SalaryAccountsService } from '../payments/salary-accounts.service.js';
import {
  type HostedKycProvider,
  type IdNumberKycProvider,
  type KycCheckResult,
  KycRouter,
} from '../providers/kyc-provider.js';
import type { User } from '../users/user.js';
import type { IdentityDto, SelfieDto } from './kyc.schemas.js';
import { maskId, namesMatch } from './name-match.js';

type Step = 'identity' | 'liveness' | 'hosted' | 'done';
type Verification = typeof kycVerifications.$inferSelect;

const toStatus = (result: KycCheckResult): KycStatus =>
  result.status === 'rejected' ? 'action_required' : result.status;

/**
 * One verification model for every region; KycRouter picks the provider from the user's country.
 * - id_number (Nigeria): look up the BVN/NIN (name must match the account), then a selfie liveness + face match.
 * - hosted (international): the user verifies ID + liveness on the provider's page; GET /kyc reads the result.
 * Approval opens the salary account. ID numbers are never stored in full.
 */
@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly router: KycRouter,
    private readonly salaryAccounts: SalaryAccountsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async status(user: User) {
    const provider = this.router.forCountry(user.country);
    let latest = await this.latest(user.id);
    let status = user.kycStatus;
    if (provider.flow === 'hosted' && latest?.step === 'hosted' && ['in_progress', 'pending_review'].includes(latest.status)) {
      const outcome = await this.refreshHosted(user, provider, latest);
      if (outcome) [status, latest] = [outcome.status, await this.latest(user.id)];
    }
    return {
      status,
      flow: provider.flow,
      provider: provider.name,
      step: latest?.step ?? (provider.flow === 'hosted' ? 'hosted' : 'identity'),
      idType: latest?.idType ?? null,
      idNumberMasked: latest?.idNumberMasked ?? null,
      reason: latest?.failureReason ?? null,
    };
  }

  async submitIdentity(user: User, input: IdentityDto) {
    this.assertCanVerify(user);
    const kyc = this.idNumberProvider(user);
    const record = await kyc.lookupIdentity(input.idType, input.idNumber);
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
        provider: kyc.name,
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
    const kyc = this.idNumberProvider(user);
    const latest = await this.latest(user.id);
    if (
      !latest ||
      latest.step !== 'liveness' ||
      latest.idType !== input.idType ||
      latest.idNumberMasked !== maskId(input.idNumber)
    ) {
      throw new BadRequestException('Verify your ID number first');
    }

    const result = await kyc.verifySelfie(input.idType, input.idNumber, input.selfieImage);
    return this.complete(user, latest, result, input);
  }

  /** Starts a hosted verification; the web app sends the user to the returned URL. */
  async startSession(user: User) {
    this.assertCanVerify(user);
    const provider = this.router.forCountry(user.country);
    if (provider.flow !== 'hosted') throw new BadRequestException('Verify with your BVN or NIN');

    const session = await provider.createSession({
      userId: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      returnUrl: `${this.config.get('APP_URL', { infer: true })}/verify-identity`,
    });
    await this.db.transaction(async (tx) => {
      await tx.insert(kycVerifications).values({
        userId: user.id,
        idType: 'document',
        provider: provider.name,
        providerReference: session.reference,
        status: 'in_progress',
        step: 'hosted',
      });
      await tx.update(users).set({ kycStatus: 'in_progress' }).where(eq(users.id, user.id));
      await this.audit.log(
        {
          actorId: user.id,
          actorRole: 'customer',
          action: 'kyc.session_started',
          targetType: 'user',
          targetId: user.id,
        },
        tx,
      );
    });
    return { url: session.url };
  }

  /** The new outcome, or null while the provider has nothing new (or is unreachable). */
  private async refreshHosted(user: User, provider: HostedKycProvider, latest: Verification) {
    const result = await provider.getResult(latest.providerReference!).catch((error: Error) => {
      this.logger.warn(`KYC result for ${user.id} unavailable: ${error.message}`);
      return null;
    });
    if (!result || toStatus(result) === latest.status) return null;
    return this.complete(user, latest, result);
  }

  private async complete(
    user: User,
    latest: Verification,
    result: KycCheckResult,
    id?: { idType: 'bvn' | 'nin'; idNumber: string },
  ) {
    const status = toStatus(result);
    const hosted = latest.step === 'hosted';
    const reason =
      status === 'action_required'
        ? (result.reason ??
          (hosted
            ? "We couldn't verify your identity. Try again."
            : "Your selfie didn't match your ID photo. Try again in good light."))
        : null;
    // A hosted review can still change on the provider's side, so it stays readable until it's final.
    const step = status === 'approved' || (!hosted && status === 'pending_review') ? 'done' : latest.step;

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(kycVerifications)
        .set({
          status,
          step,
          providerReference: result.reference ?? latest.providerReference,
          failureReason: reason,
        })
        // A concurrent request already finished this verification.
        .where(and(eq(kycVerifications.id, latest.id), ne(kycVerifications.step, 'done')))
        .returning({ id: kycVerifications.id });
      if (!row) return false;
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
      return true;
    });

    let salaryAccount = null;
    if (updated && status === 'approved') {
      // KYC stays approved if the provider is down; POST /salary-account retries.
      salaryAccount = await this.salaryAccounts.provision(user, id).catch((error: Error) => {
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

  private idNumberProvider(user: User): IdNumberKycProvider {
    const provider = this.router.forCountry(user.country);
    if (provider.flow !== 'id_number') throw new BadRequestException('Start a verification session instead');
    return provider;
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
