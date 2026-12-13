// Creates an Owner account AND its shop from the command line (the supported way to onboard a shop when public
// sign-up is disabled, the production default). Never deletes or overwrites anything.
//   OWNER_PASSWORD='Choose-A-Strong-One-1' npm run create-owner -- --email owner@shop.pk --name "Ahmed Khan" --shop "StepUp Shoes" --type Shoes [--city Lahore] [--phone 0300...]
// The password is read from OWNER_PASSWORD so it never appears in shell history arguments.
import * as bcrypt from 'bcryptjs';
import { arg, runScript } from './script-context';
import { validatePassword } from '../common/utils/password';

const email = (arg('email') || '').toLowerCase().trim();
const name = arg('name');
const shopName = arg('shop');
const type = arg('type');
const password = process.env.OWNER_PASSWORD;
if (!email || !name || !shopName || !['Shoes', 'Clothes'].includes(type || '') || !password) {
  console.error('Usage: OWNER_PASSWORD=... npm run create-owner -- --email <e> --name <full name> --shop <shop name> --type Shoes|Clothes [--city c] [--phone p]');
  process.exit(1);
}
const pwErr = validatePassword(password, { email, fullName: name });
if (pwErr) {
  console.error('Password rejected: ' + pwErr);
  process.exit(1);
}

runScript(async ({ User, Shop }) => {
  if (await User.findOne({ email })) throw new Error('An account with that email already exists. Nothing was changed.');
  const shop = await Shop.create({ name: shopName, ownerName: name, phone: arg('phone') || '', city: arg('city') || '', address: arg('address') || '', email, type });
  await User.create({ fullName: name, email, passwordHash: await bcrypt.hash(password, 12), role: 'Owner', shopId: shop._id, isActive: true, passwordChangedAt: new Date() });
  console.log(`Created ${type} shop "${shopName}" with Owner ${email}.`);
})
  .then(() => process.exit(0))
  .catch((e) => { console.error(e.message); process.exit(1); });
