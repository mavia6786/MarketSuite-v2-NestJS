// Shop-scope guard (Mongoose connection plugin). Every query on a model that has a `shopId` path must mention shopId
// in its filter, so a forgotten `shopId` can never silently expose another shop's data.
//   default (ENFORCE_SHOP_SCOPE unset or 1) -> throws, so the request fails (500) instead of leaking data
//   ENFORCE_SHOP_SCOPE=0  -> only logs a warning once per model+operation (debugging aid)
// Deliberate cross-shop access: query.setOptions({ allowCrossShop: true }).
// Models that are inherently cross-shop (User, Shop) opt out with schema option { shopScopeExempt: true }.
import { Schema } from 'mongoose';

const OPS = ['find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'countDocuments', 'distinct'] as const;
const warned = new Set<string>();
const enforce = () => process.env.ENFORCE_SHOP_SCOPE !== '0';

function violation(model: string, op: string) {
  const msg = `Unscoped query: ${model}.${op} has no shopId in its filter.`;
  if (enforce()) throw new Error(msg);
  const key = model + op;
  if (!warned.has(key)) {
    warned.add(key);
    console.warn('WARNING (shop scope):', msg);
  }
}

export function shopScopePlugin(schema: Schema) {
  if ((schema as any).options.shopScopeExempt || !schema.path('shopId')) return;
  schema.pre(OPS as any, function (this: any) {
    if (this.getOptions().allowCrossShop) return;
    if (!JSON.stringify(this.getFilter()).includes('"shopId"')) violation(this.model.modelName, this.op);
  });
  schema.pre('aggregate', function (this: any) {
    if (this.options && this.options.allowCrossShop) return;
    const m = this.pipeline().find((s: any) => s.$match);
    if (!m || !JSON.stringify(m.$match).includes('"shopId"')) violation(this._model.modelName, 'aggregate');
  });
}
