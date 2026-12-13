import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from './schemas';

/** Atomic sequence counters (invoice / PO / order numbers) — no duplicate numbers under concurrent sales. */
@Injectable()
export class CounterService {
  constructor(@InjectModel(M.Counter) private readonly counter: Model<any>) {}

  async next(key: string): Promise<number> {
    const doc = await this.counter.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { upsert: true, new: true });
    return doc.seq;
  }
}
