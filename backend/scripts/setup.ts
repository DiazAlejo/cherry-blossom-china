// Writes throwaway local secrets. Deployed secrets are set separately and never come from this file.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const file = new URL('../.dev.vars', import.meta.url);
if (existsSync(file)) console.log('.dev.vars already exists, left as it is');
else {
  const value = () => randomBytes(32).toString('hex');
  writeFileSync(file, `SIGNING_SECRET=${value()}\nDEV_SIGN_IN_KEY=${value()}\n`, { mode: 0o600 });
  console.log('Wrote .dev.vars with new local secrets');
}
