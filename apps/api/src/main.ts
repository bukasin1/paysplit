import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // Webhook signatures are verified over the exact bytes received.
    rawBody: true,
    logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
  });
  const appUrl = process.env.APP_URL ?? 'http://localhost:3000';

  app.setGlobalPrefix('api', { exclude: ['health', 'ready'] });
  app.enableCors({ origin: [appUrl], credentials: true });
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
