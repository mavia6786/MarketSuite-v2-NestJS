import { Global, Logger, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { MODEL_DEFINITIONS } from './schemas';
import { shopScopePlugin } from './shop-scope.plugin';
import { CounterService } from './counter.service';

const logger = new Logger('Database');

/** MongoDB Atlas connection string from .env (never logged: it contains the password). */
export function resolveMongoUri(): string {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    // The project runs on MongoDB Atlas only: no silent fallback to a local database.
    throw new Error('MONGO_URI is not set. Put your MongoDB Atlas connection string in management/server/.env (see .env.example).');
  }
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) throw new Error('MONGO_URI must start with mongodb+srv:// (Atlas) or mongodb://.');
  if (process.env.NODE_ENV === 'production' && !uri.startsWith('mongodb+srv://') && process.env.ALLOW_NON_ATLAS_DB !== 'true') {
    logger.warn('MONGO_URI is not a MongoDB Atlas (mongodb+srv://) string. Production is meant to run on Atlas.');
  }
  return uri;
}

export const maskUri = (s: string) => String(s).replace(/\/\/[^@/]+@/g, '//***:***@');

/**
 * Global database module:
 *  - opens ONE Mongoose connection (MongoDB Atlas in production),
 *  - registers the shop-scope plugin on that connection (multi-tenant safety net),
 *  - registers every schema with MongooseModule.forFeature so services can use @InjectModel(...).
 */
@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => ({
        uri: resolveMongoUri(),
        serverSelectionTimeoutMS: 10000,
        retryAttempts: 3,
        retryDelay: 2000,
        connectionFactory: (connection: Connection) => {
          connection.plugin(shopScopePlugin);
          connection.on('connected', () => logger.log(`MongoDB connected: host=${connection.host} db=${connection.name}`));
          connection.on('error', (err) => logger.error(`MongoDB error: ${maskUri(err.message)}`));
          return connection;
        },
      }),
    }),
    MongooseModule.forFeature(MODEL_DEFINITIONS),
  ],
  providers: [CounterService],
  exports: [MongooseModule, CounterService],
})
export class DatabaseModule {}
