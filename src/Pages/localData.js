const LOCAL_SESSION_KEY = 'calisthenics-local-data-session';

export const APP_RECORD_KEYS = [
  'calisthenics-client-records',
  'calisthenics-attendance-records',
  'calisthenics-payment-records',
  'calisthenics-routines',
  'calisthenics-exercises',
  'calisthenics-video-library',
  'calisthenics-call-bookings',
];

export const APP_DATA_KEYS = [...APP_RECORD_KEYS, 'calisthenics-app-theme'];

export const initializeLocalData = () => {
  localStorage.setItem(LOCAL_SESSION_KEY, 'true');
};

export const saveAppData = (key, value) => {
  const serializedValue = key === 'calisthenics-app-theme' ? value : JSON.stringify(value);
  localStorage.setItem(key, serializedValue);
};

export const saveAppDataBatch = (entries) => {
  for (const [key, value] of Object.entries(entries)) {
    localStorage.setItem(
      key,
      key === 'calisthenics-app-theme' ? value : JSON.stringify(value)
    );
  }
};

export const clearLocalDataSession = () => {
  localStorage.removeItem(LOCAL_SESSION_KEY);
};

export const isLocalDataSession = () => localStorage.getItem(LOCAL_SESSION_KEY) === 'true';
