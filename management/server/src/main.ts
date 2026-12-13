import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';

process.on('unhandledRejection', (reason) => new Logger('Process').error(`Unhandled rejection: ${String(reason)}`));

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT) || 5000;
  await app.listen(port);
  new Logger('Bootstrap').log(`MarketSuite API (NestJS) running on port ${port}`);
}
bootstrap();
