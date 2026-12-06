import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { Response } from 'express';
import { ProviderError } from '../providers/provider-error.js';

/** Logs the provider's real error; the client gets a safe 502. */
@Catch(ProviderError)
export class ProviderErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Provider');

  catch(error: ProviderError, host: ArgumentsHost) {
    this.logger.error(error.message);
    Sentry.captureException(error);
    host.switchToHttp().getResponse<Response>().status(502).json({
      statusCode: 502,
      error: 'Bad Gateway',
      message: 'A provider we rely on is unavailable right now. Please try again shortly.',
    });
  }
}
