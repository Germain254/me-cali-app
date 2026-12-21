import React, { useEffect, useMemo, useState } from 'react';
import Icon from '../Components/Icon';
import { saveAppData } from './localData';
import {
  CALL_BOOKINGS_STORAGE_KEY,
  formatCallTimeLabel,
  getCallReminders,
  getLocalDateValue,
  isValidCallBooking,
} from './callBookingUtils';

const CLIENT_STORAGE_KEY = 'calisthenics-client-records';

const readStoredArray = (key, label, isValid) => {
  try {
    const stored = localStorage.getItem(key);
    const value = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(value) || !value.every(isValid)) {
      throw new Error(`Saved ${label} have an invalid format.`);
    }
    return { value, error: '' };
  } catch (error) {
    console.error(`Unable to load ${label} for call bookings.`, error);
    return { value: [], error: `Saved ${label} could not be loaded. Check the ${label} page first.` };
  }
};

const getInitialData = () => {
  const clients = readStoredArray(
    CLIENT_STORAGE_KEY,
    'clients',
    (item) => item && typeof item.id === 'string' && typeof item.name === 'string'
  );
  const bookings = readStoredArray(
    CALL_BOOKINGS_STORAGE_KEY,
    'call bookings',
    isValidCallBooking
  );
  return { clients, bookings };
};

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const formatBookingDate = (date) => new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
}).format(new Date(`${date}T00:00:00`));

const CallBookings = () => {
  const [initialData] = useState(getInitialData);
  const [clients] = useState(initialData.clients.value);
  const [bookings, setBookings] = useState(initialData.bookings.value);
  const [storageError, setStorageError] = useState('');
  const [editingId, setEditingId] = useState('');
  const [clientId, setClientId] = useState('');
  const [date, setDate] = useState(getLocalDateValue);
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const today = useMemo(getLocalDateValue, []);

  const activeClients = useMemo(
    () => clients
      .filter((client) => (client.status || 'Active') === 'Active')
      .sort((a, b) => a.name.localeCompare(b.name)),
    [clients]
  );
  const sortedBookings = useMemo(
    () => [...bookings].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [bookings]
  );
  const reminders = useMemo(() => getCallReminders(bookings, today), [bookings, today]);
  const upcomingCount = bookings.filter((booking) => booking.status === 'booked').length;
  const pendingAttendanceCount = bookings.filter((booking) => booking.status === 'awaiting-attendance').length;

  useEffect(() => {
    if (initialData.bookings.error) return;
    try {
      Promise.resolve(saveAppData(CALL_BOOKINGS_STORAGE_KEY, bookings)).catch((error) => {
        console.error('Unable to save call bookings to the database.', error);
        setStorageError('Call bookings could not be saved to the database. Please try again.');
      });
      setStorageError('');
    } catch (error) {
      console.error('Unable to save call bookings.', error);
      setStorageError('Call bookings could not be saved in this browser.');
    }
  }, [bookings, initialData.bookings.error]);

  const resetForm = () => {
    setEditingId('');
    setClientId('');
    setDate(getLocalDateValue());
    setTime('');
    setNotes('');
    setFormError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const client = activeClients.find((item) => item.id === clientId);
    if (!client || !date || !time) return;

    const booking = {
      id: editingId || makeId(),
      clientId: client.id,
      clientName: client.name,
      date,
      time,
      notes: notes.trim(),
      status: 'booked',
    };
    setBookings((current) => editingId
      ? current.map((item) => (item.id === editingId ? booking : item))
      : [...current, booking]);
    resetForm();
  };

  const handleEdit = (booking) => {
    setEditingId(booking.id);
    setClientId(booking.clientId);
    setDate(booking.date);
    setTime(booking.time);
    setNotes(booking.notes);
    document.getElementById('call-booking-form-heading')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  };

  const updateBookingStatus = (bookingId, status) => {
    setBookings((current) => current.map((booking) =>
      booking.id === bookingId ? { ...booking, status } : booking
    ));
  };

  return (
    <main className="attendance-page call-bookings-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">CLIENT SCHEDULE</p>
          <h1>Call bookings</h1>
          <p>Schedule client calls and keep track of reminders. End calls and log attendance in the Calls section.</p>
        </div>
        <div className="attendance-summary" aria-label="Call booking summary">
          <div><strong>{upcomingCount}</strong><span>Booked calls</span></div>
          <div><strong>{pendingAttendanceCount}</strong><span>To finish in Calls</span></div>
          <div><strong>{reminders.length}</strong><span>Reminders</span></div>
        </div>
      </header>

      {initialData.clients.error && <p className="attendance-alert" role="alert">{initialData.clients.error}</p>}
      {initialData.bookings.error && <p className="attendance-alert" role="alert">{initialData.bookings.error}</p>}
      {storageError && <p className="attendance-alert" role="alert">{storageError}</p>}

      <section className="attendance-card call-booking-form-card" aria-labelledby="call-booking-form-heading">
        <div className="attendance-section-heading">
          <div>
            <h2 id="call-booking-form-heading">{editingId ? 'Update session' : 'Schedule a session'}</h2>
            <p>Choose a client and set the date and time for their coaching session.</p>
            <p className="call-booking-provider-note">Bookings are saved locally on this device. Live video calling is not included.</p>
          </div>
          {editingId && (
            <button type="button" className="attendance-text-button" onClick={resetForm}>Cancel edit</button>
          )}
        </div>
        {formError && <p className="attendance-alert" role="alert">{formError}</p>}
        <form className="attendance-form" onSubmit={handleSubmit}>
          <label>
            Client
            <select
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              required
              disabled={!activeClients.length || Boolean(initialData.clients.error)}
            >
              <option value="" disabled>{activeClients.length ? 'Select a client' : 'Add an active client first'}</option>
              {activeClients.map((client) => <option value={client.id} key={client.id}>{client.name}</option>)}
            </select>
          </label>
          <label>
            Date
            <input type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <label>
            Time
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} required />
          </label>
          <label className="attendance-notes-field">
            Notes <span>(optional)</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add a call link or anything to prepare"
              rows="3"
            />
          </label>
          <div className="attendance-form-actions">
            <button
              type="submit"
              className="attendance-primary-button"
              disabled={!activeClients.length || Boolean(initialData.bookings.error)}
            >
              {editingId ? 'Save changes' : 'Book call'}
            </button>
          </div>
        </form>
      </section>

      <section className="attendance-card call-reminders-card" aria-labelledby="call-reminders-heading">
        <div className="attendance-section-heading">
          <div>
            <p className="attendance-eyebrow">UPCOMING</p>
            <h2 id="call-reminders-heading">Call reminders</h2>
            <p>Reminders appear during the week before, the day before, and on the day of a call.</p>
          </div>
        </div>
        {reminders.length ? (
          <ul className="call-reminder-list">
            {reminders.map((reminder) => (
              <li key={reminder.id}>
                <span className="call-reminder-indicator"><Icon name="calendarCheck" size={18} /></span>
                <div><strong>{reminder.title}</strong><p>{reminder.message}</p></div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="call-bookings-empty-reminders">No calls are due in the next seven days.</p>
        )}
      </section>

      <section className="attendance-card call-bookings-list-card" aria-labelledby="call-bookings-list-heading">
        <div className="attendance-section-heading">
          <div>
            <p className="attendance-eyebrow">SCHEDULE</p>
            <h2 id="call-bookings-list-heading">All calls</h2>
            <p>Booked calls appear on the dashboard calendar. Open the Calls section to run a call and record attendance.</p>
          </div>
        </div>
        {sortedBookings.length ? (
          <ul className="call-booking-list">
            {sortedBookings.map((booking) => (
              <li className={`call-booking-item booking-${booking.status}`} key={booking.id}>
                <div className="call-booking-date">
                  <Icon name="calendar" size={20} />
                  <span>{formatBookingDate(booking.date)} · {formatCallTimeLabel(booking.time)}</span>
                </div>
                <div className="call-booking-details">
                  <strong>{booking.clientName}</strong>
                  {booking.notes && <p>{booking.notes}</p>}
                </div>
                <span className={`call-booking-status status-${booking.status}`}>
                  {booking.status === 'booked'
                    ? 'Booked'
                    : booking.status === 'awaiting-attendance'
                      ? 'Attendance needed'
                      : booking.status === 'completed'
                        ? 'Completed'
                        : 'Cancelled'}
                </span>
                <div className="call-booking-actions">
                  {booking.status === 'booked' && (
                    <>
                      <button type="button" onClick={() => handleEdit(booking)}>Edit</button>
                      <button type="button" onClick={() => updateBookingStatus(booking.id, 'cancelled')}>Cancel</button>
                    </>
                  )}
                  {booking.status === 'awaiting-attendance' && (
                    <span className="call-booking-follow-up">Open Calls to finish attendance</span>
                  )}
                  {['completed', 'cancelled'].includes(booking.status) && (
                    <button type="button" onClick={() => setBookings((current) => current.filter((item) => item.id !== booking.id))}>
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="attendance-empty-state">
            <span className="attendance-empty-icon"><Icon name="calendarCheck" size={30} /></span>
            <h3>No calls booked yet</h3>
            <p>Book a call above and its reminders will appear here and on your dashboard.</p>
          </div>
        )}
      </section>
    </main>
  );
};

export default CallBookings;
