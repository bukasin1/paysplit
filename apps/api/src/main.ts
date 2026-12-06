import './instrument.js';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { requestLog } from './common/request-log.js';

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
    .setDescription('Salary splitting: accounts, wallets, beneficiaries, rules, splits, transactions and admin.')
    .setVersion('1.0')
    .addCookieAuth('__Host-sid')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, openApi));

  await app.listen(process.env.PORT ?? 4000);
}
await bootstrap();
