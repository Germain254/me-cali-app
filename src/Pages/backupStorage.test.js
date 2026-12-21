import { createAppBackup, importAppBackup } from './backupStorage';

const CLIENTS_KEY = 'calisthenics-client-records';
const THEME_KEY = 'calisthenics-app-theme';

beforeEach(() => {
  localStorage.clear();
});

test('exports app records, theme, and trainer display name without account secrets', () => {
  localStorage.setItem(CLIENTS_KEY, JSON.stringify([{ id: 'client-1', name: 'Jamie' }]));
  localStorage.setItem(THEME_KEY, 'light');
  localStorage.setItem('calisthenics-local-accounts', JSON.stringify([{
    id: 'trainer-1',
    role: 'trainer',
    passwordHash: 'secret-hash',
    salt: 'secret-salt',
  }]));

  const backup = createAppBackup('Jordan');

  expect(backup).toMatchObject({
    format: 'calisthenics-app-backup',
    version: 1,
    profile: { name: 'Jordan' },
    data: {
      [CLIENTS_KEY]: [{ id: 'client-1', name: 'Jamie' }],
      [THEME_KEY]: 'light',
    },
  });
  expect(JSON.stringify(backup)).not.toContain('secret-hash');
  expect(JSON.stringify(backup)).not.toContain('secret-salt');
  expect(JSON.stringify(backup)).not.toContain('calisthenics-local-accounts');
});

test('merges imported records by ID, preserving others and preferring imported matches', () => {
  localStorage.setItem(CLIENTS_KEY, JSON.stringify([
    { id: 'existing', name: 'Before' },
    { id: 'keep', name: 'Keep me' },
  ]));
  localStorage.setItem(THEME_KEY, 'dark');
  const backup = createAppBackup('Imported Trainer');
  backup.data[CLIENTS_KEY] = [
    { id: 'existing', name: 'Updated' },
    { id: 'new', name: 'New client' },
  ];
  backup.data[THEME_KEY] = 'light';

  const result = importAppBackup(backup);

  expect(result).toEqual({ profileName: 'Imported Trainer' });
  expect(JSON.parse(localStorage.getItem(CLIENTS_KEY))).toEqual([
    { id: 'existing', name: 'Updated' },
    { id: 'keep', name: 'Keep me' },
    { id: 'new', name: 'New client' },
  ]);
  expect(localStorage.getItem(THEME_KEY)).toBe('light');
});

test('rejects unsupported or malformed backups before changing stored data', () => {
  localStorage.setItem(CLIENTS_KEY, JSON.stringify([{ id: 'preserve', name: 'Saved' }]));
  const backup = createAppBackup('Jordan');
  backup.version = 2;

  expect(() => importAppBackup(backup))
    .toThrow('This file is not a supported Calisthenics app backup.');
  expect(JSON.parse(localStorage.getItem(CLIENTS_KEY)))
    .toEqual([{ id: 'preserve', name: 'Saved' }]);
});
