// Runs a command-line script with the same database connection and models as the API (no HTTP server).
import 'dotenv/config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DatabaseModule } from '../database/database.module';
import { M } from '../database/schemas';

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), DatabaseModule] })
class ScriptModule {}

export type Models = { -readonly [K in keyof typeof M]: Model<any> };

/** Opens the database, gives the script every model, closes the connection afterwards. */
export async function runScript(fn: (models: Models) => Promise<unknown>) {
  const ctx = await NestFactory.createApplicationContext(ScriptModule, { logger: ['error', 'warn'] });
  try {
    const models = {} as Models;
    for (const key of Object.keys(M) as (keyof typeof M)[]) models[key] = ctx.get(getModelToken(M[key]), { strict: false });
    await fn(models);
  } finally {
    await ctx.close();
  }
}

export const arg = (k: string) => {
  const i = process.argv.indexOf('--' + k);
  return i > -1 ? process.argv[i + 1] : undefined;
};
