import bcrypt from 'bcryptjs';
import { openDb } from '@/lib/db';
import { demoPasswordFromEnv, seedDemoData } from '@/lib/seed';

test('seedDemoData needs a demo password of 8 or more characters and writes nothing without one', async () => {
  const db = openDb(':memory:');
  await expect(seedDemoData(db, { rounds: 4 } as never)).rejects.toThrow(/DEMO_PASSWORD/);
  await expect(seedDemoData(db, { rounds: 4, password: 'short' })).rejects.toThrow(/DEMO_PASSWORD/);
  expect(db.prepare('SELECT count(*) AS n FROM firms').get()).toEqual({ n: 0 });
});

test('seeded users verify with the password they were given', async () => {
  const db = openDb(':memory:');
  await seedDemoData(db, { rounds: 4, password: 'another-demo-pw' });
  const row = db.prepare("SELECT password_hash FROM users WHERE username = 'alice'").get() as { password_hash: string };
  expect(await bcrypt.compare('another-demo-pw', row.password_hash)).toBe(true);
});

test('demoPasswordFromEnv reads DEMO_PASSWORD and says where to set it when missing', () => {
  expect(demoPasswordFromEnv({ DEMO_PASSWORD: ' pw-from-env ' })).toBe('pw-from-env');
  expect(() => demoPasswordFromEnv({})).toThrow(/Set DEMO_PASSWORD in \.env\.local/);
  expect(() => demoPasswordFromEnv({ DEMO_PASSWORD: '  ' })).toThrow(/Set DEMO_PASSWORD in \.env\.local/);
});
