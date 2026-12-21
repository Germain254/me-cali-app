const ACCOUNTS_KEY = 'calisthenics-local-accounts';
const SESSION_KEY = 'calisthenics-local-account';
const PASSWORD_ITERATIONS = 210000;
const saveAccounts = (accounts) => localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));

const readAccounts = () => {
  const saved = localStorage.getItem(ACCOUNTS_KEY);
  if (!saved) return [];
  const accounts = JSON.parse(saved);
  if (!Array.isArray(accounts)) throw new Error('Saved accounts have an invalid format.');
  const remainingAccounts = accounts.filter((account) => account?.role !== 'client');
  if (remainingAccounts.length !== accounts.length) {
    const activeId = localStorage.getItem(SESSION_KEY);
    if (accounts.some((account) => account?.role === 'client' && account.id === activeId)) {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('isLoggedIn');
    }
    saveAccounts(remainingAccounts);
  }
  return remainingAccounts;
};

const getCrypto = () => {
  if (!window.crypto?.subtle || !window.crypto?.getRandomValues) {
    throw new Error('Secure local sign-in is unavailable in this browser.');
  }
  return window.crypto;
};

const randomHex = (length = 16) => {
  const bytes = new Uint8Array(length);
  getCrypto().getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const hashPassword = async (password, salt) => {
  const crypto = getCrypto();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const result = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: Uint8Array.from(salt.match(/.{2}/g), (byte) => parseInt(byte, 16)),
    iterations: PASSWORD_ITERATIONS,
    hash: 'SHA-256',
  }, key, 256);
  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const publicAccount = ({ passwordHash, salt, ...account }) => account;

export const createLocalAccount = async ({ name, email, phone = '', password }) => {
  if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new Error('Enter your name and a valid email address.');
  }
  if (password.length < 10) throw new Error('Password must be at least 10 characters long.');
  const normalizedEmail = email.trim().toLocaleLowerCase();
  const accounts = readAccounts();
  if (accounts.some((account) => account.email === normalizedEmail)) {
    throw new Error('An account with this email already exists on this device.');
  }

  const id = randomHex(16);
  const salt = randomHex(16);
  const account = {
    id,
    role: 'trainer',
    name: name.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    salt,
    passwordHash: await hashPassword(password, salt),
    theme: 'dark',
    mustChangePassword: false,
  };

  saveAccounts([...accounts, account]);
  localStorage.setItem(SESSION_KEY, id);
  return publicAccount(account);
};

export const signInLocalAccount = async ({ role, email, password }) => {
  const normalizedEmail = email.trim().toLocaleLowerCase();
  const account = readAccounts().find(
    (item) => item.role === role && item.email === normalizedEmail
  );
  if (!account || (await hashPassword(password, account.salt)) !== account.passwordHash) {
    throw new Error('Invalid email or password.');
  }
  localStorage.setItem(SESSION_KEY, account.id);
  return publicAccount(account);
};

export const getCurrentLocalAccount = (role) => {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  const account = readAccounts().find((item) => item.id === id);
  if (!account || (role && account.role !== role)) return null;
  return publicAccount(account);
};

export const updateLocalProfile = (updates) => {
  const current = getCurrentLocalAccount();
  if (!current) throw new Error('Sign in before updating your profile.');
  const accounts = readAccounts();
  const account = accounts.find((item) => item.id === current.id);
  const next = { ...account, ...updates };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((next.email || '').trim())) {
    throw new Error('Enter a valid email address.');
  }
  if (next.email.trim().toLocaleLowerCase() !== account.email) {
    const email = next.email.trim().toLocaleLowerCase();
    if (accounts.some((item) => item.id !== account.id && item.email === email)) {
      throw new Error('An account with this email already exists on this device.');
    }
    next.email = email;
  }
  saveAccounts(accounts.map((item) => item.id === account.id ? next : item));
  return publicAccount(next);
};

export const changeLocalPassword = async ({ currentPassword, newPassword }) => {
  const account = readAccounts().find((item) => item.id === localStorage.getItem(SESSION_KEY));
  if (!account) throw new Error('Sign in before changing your password.');
  if (newPassword.length < 10) throw new Error('Password must be at least 10 characters long.');
  if (!account.mustChangePassword &&
      (await hashPassword(currentPassword, account.salt)) !== account.passwordHash) {
    throw new Error('Your current password is incorrect.');
  }
  const salt = randomHex(16);
  const next = {
    ...account,
    salt,
    passwordHash: await hashPassword(newPassword, salt),
    mustChangePassword: false,
  };
  saveAccounts(readAccounts().map((item) => item.id === account.id ? next : item));
};

export const resetCurrentLocalPassword = async (newPassword) => {
  const account = readAccounts().find((item) => item.id === localStorage.getItem(SESSION_KEY));
  if (!account || account.role !== 'trainer') {
    throw new Error('Sign in to the trainer account before resetting its password.');
  }
  if (newPassword.length < 10) throw new Error('Password must be at least 10 characters long.');
  const salt = randomHex(16);
  const next = {
    ...account,
    salt,
    passwordHash: await hashPassword(newPassword, salt),
    mustChangePassword: false,
  };
  saveAccounts(readAccounts().map((item) => item.id === account.id ? next : item));
};

export const setLocalAccountTheme = (theme) => {
  const account = readAccounts().find((item) => item.id === localStorage.getItem(SESSION_KEY));
  if (!account) throw new Error('Sign in before changing your theme.');
  saveAccounts(readAccounts().map((item) => item.id === account.id ? { ...item, theme } : item));
};

export const logoutLocalAccount = () => localStorage.removeItem(SESSION_KEY);
