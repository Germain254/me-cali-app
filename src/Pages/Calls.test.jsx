import { fireEvent, render, screen, within } from '@testing-library/react';
import Calls from './Calls';

const getTodayValues = () => {
  const date = new Date();
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekdayIndex = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - weekdayIndex);
  const dateValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return {
    dateValue,
    day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][weekdayIndex],
    weekStart: `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`,
  };
};

const saveClientAndRoutine = () => {
  const today = getTodayValues();
  localStorage.setItem('calisthenics-client-records', JSON.stringify([
    { id: 'client-1', name: 'Jamie Park', status: 'Active' },
  ]));
  localStorage.setItem('calisthenics-routines', JSON.stringify([
    {
      id: 'routine-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      title: 'Strength day',
      weekStart: today.weekStart,
      dayOfWeek: today.day,
      exercises: [
        {
          exerciseId: 'exercise-1',
          name: 'Push-ups',
          section: 'main',
          sets: '3',
          reps: '10',
          weight: '',
          videoId: 'abc123',
        },
        {
          exerciseId: 'exercise-2',
          name: 'Shoulder mobility',
          section: 'warmup',
          sets: '2',
          reps: '30 sec',
          weight: '',
          videoId: '',
        },
      ],
    },
  ]));
};

beforeEach(() => {
  localStorage.clear();
  saveClientAndRoutine();
});

test('opens an offline coaching session with the client routine', async () => {
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'booking-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date: getTodayValues().dateValue,
      time: '14:30',
      notes: '',
      status: 'booked',
    },
  ]));
  render(<Calls />);

  fireEvent.click(screen.getByRole('button', { name: 'Open session' }));

  const liveSession = screen.getByRole('region', { name: 'Live session with Jamie Park' });
  const sessionLayout = liveSession.closest('.calls-session-layout');
  expect(within(sessionLayout).getByText(/Offline session workspace/)).toBeInTheDocument();
  expect(within(sessionLayout).getByRole('heading', { name: 'Daily routine' })).toBeInTheDocument();
  expect(within(sessionLayout).getByText('Warm-up')).toBeInTheDocument();
  expect(within(sessionLayout).getByText('Main routine')).toBeInTheDocument();
  expect(within(sessionLayout).getByText('Shoulder mobility')).toBeInTheDocument();
  expect(within(sessionLayout).getByText('Push-ups')).toBeInTheDocument();
  expect(within(sessionLayout).getByText('3 sets × 10 reps · Bodyweight')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Coaching preview' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Turn camera on' })).not.toBeInTheDocument();
  expect(screen.getByText('Offline sessions')).toBeInTheDocument();
  expect(screen.getByText(/Live video calling is not included in offline mode/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Push-ups complete' }));
  expect(screen.getByText('1/2')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Leave call' }));
});

test('ends a call and records attendance in the Calls section', async () => {
  const date = getTodayValues().dateValue;
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'booking-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date,
      time: '14:30',
      notes: '',
      status: 'booked',
    },
  ]));
  render(<Calls />);

  fireEvent.click(screen.getByRole('button', { name: 'Open session' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mark Push-ups complete' }));
  fireEvent.click(screen.getByRole('button', { name: 'End call & log attendance' }));

  expect(JSON.parse(localStorage.getItem('calisthenics-call-bookings'))[0]).toMatchObject({
    status: 'awaiting-attendance',
    sessionProgress: {
      routineTitle: 'Strength day',
      exercises: [
        { name: 'Push-ups', completed: true },
        { name: 'Shoulder mobility', completed: false },
      ],
    },
  });
  expect(screen.getByRole('heading', { name: 'Attendance to log' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Attendance'), { target: { value: 'Late' } });
  fireEvent.change(screen.getByLabelText(/Notes/), { target: { value: 'Joined a few minutes late' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save attendance & finish call' }));

  expect(JSON.parse(localStorage.getItem('calisthenics-attendance-records'))).toEqual([
    expect.objectContaining({
      clientName: 'Jamie Park',
      date,
      status: 'Late',
      notes: 'Joined a few minutes late',
      callBookingId: 'booking-1',
      sessionProgress: expect.objectContaining({
        routineTitle: 'Strength day',
        exercises: expect.arrayContaining([
          expect.objectContaining({ name: 'Shoulder mobility', completed: false }),
        ]),
      }),
    }),
  ]);
  expect(JSON.parse(localStorage.getItem('calisthenics-call-bookings'))[0].status).toBe('completed');
});

test('keeps past calls awaiting attendance visible until they are logged', () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const date = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'booking-past',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date,
      time: '14:30',
      notes: '',
      status: 'awaiting-attendance',
    },
  ]));
  render(<Calls />);

  const pendingAttendance = screen.getByRole('region', { name: 'Attendance to log' });
  expect(within(pendingAttendance).getByText('Jamie Park')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save attendance & finish call' })).toBeInTheDocument();
});

test('copies the local coaching session details', async () => {
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'booking-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date: getTodayValues().dateValue,
      time: '14:30',
      notes: '',
      status: 'booked',
    },
  ]));
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: jest.fn().mockResolvedValue(undefined) },
  });
  render(<Calls />);

  fireEvent.click(screen.getByRole('button', { name: 'Copy session details' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Session details copied for Jamie Park.');
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
    expect.stringContaining('Jamie Park coaching session')
  );
});
