import { webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import {
  createLocalAccount,
  getCurrentLocalAccount,
  logoutLocalAccount,
  resetCurrentLocalPassword,
  signInLocalAccount,
} from './localAuth';

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto });
  Object.defineProperty(global, 'TextEncoder', { configurable: true, value: TextEncoder });
});

test('creates trainer accounts locally and verifies passwords without storing plaintext', async () => {
  const account = await createLocalAccount({
    name: 'Jordan Lee',
    phone: '555-0101',
    email: 'Jordan@example.com',
    password: 'a secure password',
  });

  expect(account.email).toBe('jordan@example.com');
  expect(account.passwordHash).toBeUndefined();
  const [storedAccount] = JSON.parse(localStorage.getItem('calisthenics-local-accounts'));
  expect(storedAccount.passwordHash).not.toBe('a secure password');
  expect(storedAccount.salt).toBeTruthy();

  logoutLocalAccount();
  await expect(signInLocalAccount({
    role: 'trainer',
    email: 'JORDAN@example.com',
    password: 'incorrect password',
  })).rejects.toThrow('Invalid email or password.');
  expect(getCurrentLocalAccount()).toBeNull();

  const signedIn = await signInLocalAccount({
    role: 'trainer',
    email: 'JORDAN@example.com',
    password: 'a secure password',
  });
  expect(signedIn.id).toBe(account.id);
  expect(getCurrentLocalAccount('trainer').email).toBe('jordan@example.com');

  await resetCurrentLocalPassword('replacement trainer password');
  logoutLocalAccount();
  await expect(signInLocalAccount({
    role: 'trainer',
    email: 'jordan@example.com',
    password: 'a secure password',
  })).rejects.toThrow('Invalid email or password.');
  await expect(signInLocalAccount({
    role: 'trainer',
    email: 'jordan@example.com',
    password: 'replacement trainer password',
  })).resolves.toMatchObject({ id: account.id });
});

test('removes legacy client login sessions without deleting trainer-managed client records', () => {
  localStorage.setItem('calisthenics-local-account', 'client-1');
  localStorage.setItem('isLoggedIn', 'true');
  localStorage.setItem('calisthenics-local-accounts', JSON.stringify([
    { id: 'trainer-1', role: 'trainer', name: 'Trainer', email: 'trainer@example.com' },
    { id: 'client-1', role: 'client', name: 'Client', email: 'client@example.com' },
  ]));
  localStorage.setItem('calisthenics-client-records', JSON.stringify([{
    id: 'client-1',
    name: 'Alex Athlete',
    dateJoined: '2026-01-01',
    monthlyFee: '120',
  }]));

  expect(getCurrentLocalAccount('trainer')).toBeNull();
  expect(JSON.parse(localStorage.getItem('calisthenics-local-accounts')))
    .toEqual([{ id: 'trainer-1', role: 'trainer', name: 'Trainer', email: 'trainer@example.com' }]);
  expect(JSON.parse(localStorage.getItem('calisthenics-client-records'))[0])
    .toMatchObject({ id: 'client-1', name: 'Alex Athlete', monthlyFee: '120' });
  expect(localStorage.getItem('calisthenics-local-account')).toBeNull();
  expect(localStorage.getItem('isLoggedIn')).toBeNull();
});
