import { Controller, Get } from '@nestjs/common';

/** Liveness probe (used by hosting platforms and the frontends). */
@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('api/health')
  apiHealth() {
    return { status: 'ok' };
  }
}
