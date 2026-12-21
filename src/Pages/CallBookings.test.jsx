import { fireEvent, render, screen, within } from '@testing-library/react';
import CallBookings from './CallBookings';
import { CALL_BOOKINGS_STORAGE_KEY, getLocalDateValue } from './callBookingUtils';

const dateOffset = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return getLocalDateValue(date);
};

const makeBooking = (id, date, status = 'booked') => ({
  id,
  clientId: 'client-1',
  clientName: 'Jamie Park',
  date,
  time: '14:30',
  notes: '',
  status,
});

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'crypto', {
    configurable: true,
    value: { getRandomValues: (bytes) => { bytes.fill(7); return bytes; } },
  });
  localStorage.setItem('calisthenics-client-records', JSON.stringify([
    { id: 'client-1', name: 'Jamie Park', status: 'Active' },
  ]));
});

test('shows call reminders for the week, the day before, and the scheduled day', () => {
  localStorage.setItem(CALL_BOOKINGS_STORAGE_KEY, JSON.stringify([
    makeBooking('today', dateOffset(0)),
    makeBooking('tomorrow', dateOffset(1)),
    makeBooking('this-week', dateOffset(5)),
    makeBooking('cancelled', dateOffset(0), 'cancelled'),
  ]));
  render(<CallBookings />);

  const reminders = screen.getByRole('region', { name: 'Call reminders' });
  expect(within(reminders).getByText('Call today · Jamie Park')).toBeInTheDocument();
  expect(within(reminders).getByText('Call tomorrow · Jamie Park')).toBeInTheDocument();
  expect(within(reminders).getByText('Call this week · Jamie Park')).toBeInTheDocument();
  expect(within(reminders).getAllByText(/14:30|2:30 PM/i)).toHaveLength(3);
  expect(within(reminders).queryByText(/cancelled/i)).not.toBeInTheDocument();
});

test('books a client call with its selected date and time', () => {
  render(<CallBookings />);

  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: dateOffset(2) } });
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '15:45' } });
  fireEvent.change(screen.getByLabelText(/Notes/), { target: { value: 'Use the usual video link' } });
  fireEvent.click(screen.getByRole('button', { name: 'Book call' }));

  const [booking] = JSON.parse(localStorage.getItem(CALL_BOOKINGS_STORAGE_KEY));
  expect(booking).toMatchObject({
    clientId: 'client-1',
    clientName: 'Jamie Park',
    date: dateOffset(2),
    time: '15:45',
    notes: 'Use the usual video link',
    status: 'booked',
  });
  const callsList = screen.getByRole('heading', { name: 'All calls' }).closest('section');
  expect(within(callsList).getByText('Jamie Park')).toBeInTheDocument();
});

test('keeps call booking management separate from call attendance', () => {
  localStorage.setItem(CALL_BOOKINGS_STORAGE_KEY, JSON.stringify([
    makeBooking('booking-1', dateOffset(0)),
  ]));
  render(<CallBookings />);

  expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'End call & log attendance' })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Attendance')).not.toBeInTheDocument();
});

test('directs pending attendance to the Calls section', () => {
  localStorage.setItem(CALL_BOOKINGS_STORAGE_KEY, JSON.stringify([
    makeBooking('booking-1', dateOffset(0), 'awaiting-attendance'),
  ]));
  render(<CallBookings />);

  expect(screen.queryByLabelText('Attendance')).not.toBeInTheDocument();
  expect(screen.getByText('Open Calls to finish attendance')).toBeInTheDocument();
  expect(screen.getByText('Attendance needed')).toBeInTheDocument();
});
