export const CALL_BOOKINGS_STORAGE_KEY = 'calisthenics-call-bookings';

export const getLocalDateValue = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getUtcDayNumber = (dateValue) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue || '')) return null;
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return Math.floor(date.getTime() / 86_400_000);
};

export const isValidCallBooking = (booking) =>
  booking &&
  typeof booking.id === 'string' &&
  typeof booking.clientId === 'string' &&
  typeof booking.clientName === 'string' &&
  getUtcDayNumber(booking.date) !== null &&
  /^\d{2}:\d{2}$/.test(booking.time || '') &&
  Number(booking.time.slice(0, 2)) < 24 &&
  Number(booking.time.slice(3, 5)) < 60 &&
  typeof booking.notes === 'string' &&
  ['booked', 'awaiting-attendance', 'completed', 'cancelled'].includes(booking.status);

const formatCallTime = (time) => {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return time || 'Time not set';
  const [hours, minutes] = time.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(2000, 0, 1, hours, minutes));
};

export const getCallReminders = (bookings, today = getLocalDateValue()) => {
  const todayNumber = getUtcDayNumber(today);
  if (todayNumber === null) return [];

  return bookings.flatMap((booking) => {
    if (booking.status !== 'booked') return [];
    const callDay = getUtcDayNumber(booking.date);
    if (callDay === null) return [];
    const daysUntil = callDay - todayNumber;
    if (daysUntil < 0 || daysUntil > 7) return [];

    const reminder = daysUntil === 0
      ? { title: `Call today · ${booking.clientName}`, message: 'Your client call is scheduled for today.' }
      : daysUntil === 1
        ? { title: `Call tomorrow · ${booking.clientName}`, message: 'Your client call is scheduled for tomorrow.' }
        : { title: `Call this week · ${booking.clientName}`, message: 'Your client call is coming up within the next week.' };

    const date = new Date(`${booking.date}T00:00:00`);
    return [{
      id: `call-reminder-${booking.id}-${daysUntil}`,
      kind: 'call-reminder',
      title: reminder.title,
      message: `${reminder.message} ${new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(date)} at ${formatCallTime(booking.time)}.`,
      action: 'View call bookings',
      destination: 'CallBookings',
    }];
  });
};

export const formatCallTimeLabel = formatCallTime;
