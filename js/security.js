// Step 1: load sample data on first launch. Passcode and lock arrive in step 7.
import { isEmpty, seedSample, setSetting } from './db.js';

export async function startSecurity() {
  if (isEmpty()) {
    await seedSample();
    await setSetting('setupDone', true);
  }
}
