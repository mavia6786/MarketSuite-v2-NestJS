// One-time upgrade for databases created BEFORE profit/loss support: shoe products without a cost price get a
// placeholder (70% of selling price). Refuses to run in production and needs --yes.
//   npm run migrate -- --yes
import 'dotenv/config';
import { runScript } from './script-context';

if (process.env.NODE_ENV === 'production') { console.error('Refusing to run migrate in production.'); process.exit(1); }
if (!process.argv.includes('--yes')) {
  console.error('This writes PLACEHOLDER cost prices (70% of selling price) on shoe products that have none.\nRe-run with --yes to confirm:  npm run migrate -- --yes');
  process.exit(1);
}

runScript(async ({ ShoeProduct }) => {
  const missing = await ShoeProduct.find({ $or: [{ costPrice: { $exists: false } }, { costPrice: 0 }, { costPrice: null }] }).setOptions({ allowCrossShop: true } as any);
  for (const p of missing) {
    p.costPrice = Math.round((p.price || 0) * 0.7);
    await p.save();
  }
  console.log(`Shoe products updated with placeholder cost (70% of price): ${missing.length}`);
})
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
