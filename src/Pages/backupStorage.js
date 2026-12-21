import { APP_DATA_KEYS, APP_RECORD_KEYS } from './localData';

const BACKUP_FORMAT = 'calisthenics-app-backup';
const BACKUP_VERSION = 1;
const THEME_KEY = 'calisthenics-app-theme';

const readStoredValue = (key) => {
  const saved = localStorage.getItem(key);
  if (saved === null) return key === THEME_KEY ? 'dark' : [];
  return key === THEME_KEY ? saved : JSON.parse(saved);
};

const validateRecords = (key, records) => {
  if (!Array.isArray(records)) throw new Error(`Backup data for ${key} must be a list.`);
  const ids = new Set();
  for (const record of records) {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id) {
      throw new Error(`Backup data for ${key} contains a record without a valid ID.`);
    }
    if (ids.has(record.id)) throw new Error(`Backup data for ${key} contains duplicate IDs.`);
    ids.add(record.id);
  }
};

const validateBackup = (backup) => {
  if (!backup || typeof backup !== 'object' ||
      backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION ||
      !backup.data || typeof backup.data !== 'object') {
    throw new Error('This file is not a supported Calisthenics app backup.');
  }

  for (const key of APP_RECORD_KEYS) validateRecords(key, backup.data[key]);
  if (!['dark', 'light'].includes(backup.data[THEME_KEY])) {
    throw new Error('The backup contains an invalid app theme.');
  }
  if (backup.profile !== undefined &&
      (!backup.profile || typeof backup.profile.name !== 'string' || !backup.profile.name.trim())) {
    throw new Error('The backup contains an invalid trainer profile.');
  }
};

const writeDataTransaction = (entries) => {
  const previous = APP_DATA_KEYS.map((key) => [key, localStorage.getItem(key)]);
  try {
    for (const [key, value] of Object.entries(entries)) {
      localStorage.setItem(key, key === THEME_KEY ? value : JSON.stringify(value));
    }
  } catch (writeError) {
    const rollbackErrors = [];
    for (const [key, value] of previous) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    const rollbackMessage = rollbackErrors.length
      ? ' Some previous values could not be restored.'
      : ' Previous app data was restored.';
    throw new Error(`The backup could not be imported: ${writeError.message}.${rollbackMessage}`);
  }
};

export const createAppBackup = (profileName) => {
  const data = Object.fromEntries(APP_DATA_KEYS.map((key) => [key, readStoredValue(key)]));
  for (const key of APP_RECORD_KEYS) validateRecords(key, data[key]);
  if (!['dark', 'light'].includes(data[THEME_KEY])) {
    throw new Error('The saved app theme is invalid and could not be exported.');
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ...(typeof profileName === 'string' && profileName.trim()
      ? { profile: { name: profileName } }
      : {}),
    data,
  };
};

export const importAppBackup = (backup) => {
  validateBackup(backup);
  const mergedData = {};
  for (const key of APP_DATA_KEYS) {
    if (key === THEME_KEY) {
      mergedData[key] = backup.data[key];
      continue;
    }
    const currentRecords = readStoredValue(key);
    validateRecords(key, currentRecords);
    const recordsById = new Map(currentRecords.map((record) => [record.id, record]));
    for (const record of backup.data[key]) recordsById.set(record.id, record);
    mergedData[key] = Array.from(recordsById.values());
  }

  writeDataTransaction(mergedData);
  return { profileName: backup.profile?.name };
};
