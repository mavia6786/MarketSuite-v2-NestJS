// Gives every shop that has no public slug one (generated from its name; collisions get -2, -3 ...).
//   npm run migrate:slugs            -> dry run: prints what would be set, writes nothing
//   npm run migrate:slugs -- --yes   -> applies it
// Safe to repeat and safe in production: it only ADDS the slug field and never switches a storefront on.
import { runScript } from './script-context';
import { StorefrontService } from '../modules/shop/storefront.service';

runScript(async ({ Shop }) => {
  const apply = process.argv.includes('--yes');
  const storefront = new StorefrontService(Shop);
  const missing = await Shop.find({ $or: [{ slug: { $exists: false } }, { slug: null }, { slug: '' }] }).select('name');
  if (!missing.length) return console.log('All shops already have a slug.');
  for (const shop of missing) {
    if (!apply) { console.log(`would set slug for "${shop.name}" (${shop._id})`); continue; }
    const s = await storefront.ensureSlug(shop);
    console.log(`"${shop.name}" -> ${s.slug}`);
  }
  console.log(apply ? `Done: ${missing.length} shop(s) updated.` : `Dry run: ${missing.length} shop(s) need a slug. Re-run with --yes:  npm run migrate:slugs -- --yes`);
})
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
