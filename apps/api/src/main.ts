import './instrument.js';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { requestLog } from './common/request-log.js';

const API_DESCRIPTION = `Salary splitting: salary account, KYC, wallets, beneficiaries, rules, splits, transactions and admin.

**Signing in.** \`POST /api/auth/sign-in\` sets the \`__Host-sid\` cookie (HttpOnly, 7 days at most, 1 day idle). Browsers send it
automatically; other clients must send it back in the \`Cookie\` header. Requests that change data must also come from the web app's
origin (\`Origin\` header), or they get 403. Customers need a verified email for most routes and approved KYC for money routes.

**Money** is always an integer in **kobo** (₦1 = 100). Percentages are **basis points** (2500 = 25%). Times are ISO 8601.

**Errors** all have the same body: \`{ statusCode, message, error }\`. \`message\` is a list of field errors for 400 validation failures.
Every route can return **429** when rate limited (sign-in: 5 tries per 15 minutes) and **500** for unexpected errors.

**Retries.** \`POST /api/splits/run\` and \`POST /api/wallets/{id}/withdraw\` need an \`Idempotency-Key\` header (any unique string per
action). Retrying with the same key returns the first result instead of moving money twice.`;

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
    logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
  });
  const appUrl = process.env.APP_URL ?? 'http://localhost:3000';

  // Behind Render's proxy: rate limits and logs need the client's IP.
  app.set('trust proxy', 1);
  app.use(requestLog);
  // Room for a KYC selfie (base64 JPEG).
  app.useBodyParser('json', { limit: '6mb' });
  app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
  app.enableCors({ origin: [appUrl], credentials: true });
  app.enableCsrfProtection({ trustedOrigins: [appUrl] });
  app.enableShutdownHooks();

  const openApi = new DocumentBuilder()
    .setTitle('PaySplit API')
    .setDescription(API_DESCRIPTION)
    .setVersion('1.0')
    .addCookieAuth('__Host-sid')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, openApi));

  await app.listen(process.env.PORT ?? 4000);
}
await bootstrap();
