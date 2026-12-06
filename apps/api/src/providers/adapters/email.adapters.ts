import { Logger } from '@nestjs/common';
import type { EmailMessage, EmailProvider } from '../email-provider.js';

/** Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail). */
export class BrevoEmailProvider implements EmailProvider {
  readonly name = 'brevo';

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: parseAddress(this.from),
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Brevo send failed: ${response.status} ${await response.text()}`);
    }
  }
}

/** Development only: prints emails (links included) to the log instead of sending them. */
export class LogEmailProvider implements EmailProvider {
  readonly name = 'log';
  private readonly logger = new Logger('Email');

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(`To ${message.to} | ${message.subject}\n${message.text}`);
  }
}

/** "Name <email>" or "email". */
export function parseAddress(value: string): { name?: string; email: string } {
  const match = /^(.*)<(.+)>$/.exec(value.trim());
  return match ? { name: match[1].trim() || undefined, email: match[2].trim() } : { email: value.trim() };
}
