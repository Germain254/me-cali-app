import { fireEvent, render, screen, within } from '@testing-library/react';
import Dashboard from './Dashboard';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('isLoggedIn', 'true');
  localStorage.setItem('calisthenics-local-account', 'trainer-1');
  localStorage.setItem('calisthenics-local-accounts', JSON.stringify([{
    id: 'trainer-1',
    role: 'trainer',
    name: 'User',
    email: 'user@example.com',
    salt: '',
    passwordHash: '',
  }]));
  localStorage.setItem('calisthenics-client-records', '[]');
  localStorage.setItem('calisthenics-attendance-records', '[]');
});

test('shows the progress page when selecting Progress from the dashboard', async () => {
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  fireEvent.click(within(navigation).getByRole('button', { name: 'Progress' }));

  expect(await screen.findByRole('heading', { name: 'Client Progress' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Motivation notifications' })).toBeInTheDocument();
});

test('opens the client coaching call workspace from navigation', async () => {
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  fireEvent.click(within(navigation).getByRole('button', { name: 'Calls' }));

  expect(await screen.findByRole('heading', { name: 'Client sessions' })).toBeInTheDocument();
  expect(within(navigation).getByRole('button', { name: 'Calls' }))
    .toHaveAttribute('aria-current', 'page');
});

test('opens the call booking section from navigation', async () => {
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  fireEvent.click(within(navigation).getByRole('button', { name: 'Book calls' }));

  expect(await screen.findByRole('heading', { name: 'Call bookings' })).toBeInTheDocument();
  expect(within(navigation).getByRole('button', { name: 'Book calls' }))
    .toHaveAttribute('aria-current', 'page');
});

test('does not expose client portal navigation', () => {
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  expect(within(navigation).queryByRole('button', { name: 'Client portal' })).not.toBeInTheDocument();
});

test('renders page content without adding a duplicate dashboard heading', async () => {
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  fireEvent.click(within(navigation).getByRole('button', { name: 'Clients' }));

  expect(await screen.findAllByRole('heading', { name: 'Clients' })).toHaveLength(1);
  expect(within(navigation).getByRole('button', { name: 'Clients' }))
    .toHaveAttribute('aria-current', 'page');
});

test('opens settings with the current profile and applies a saved theme', async () => {
  localStorage.setItem('Name', 'Jordan Lee');
  localStorage.setItem('Email', 'jordan@example.com');
  render(<Dashboard />);

  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
  fireEvent.click(within(navigation).getByRole('button', { name: 'User Settings' }));

  expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toHaveValue('Jordan Lee');
  expect(screen.getByLabelText('Contact email')).toHaveValue('jordan@example.com');

  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jordan Smith' } });
  fireEvent.change(screen.getByLabelText('Contact email'), {
    target: { value: 'jordan.smith@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save user details' }));
  expect(localStorage.getItem('Name')).toBe('Jordan Smith');
  expect(localStorage.getItem('Email')).toBe('jordan.smith@example.com');
  expect(within(screen.getByRole('complementary')).getByText('Jordan Smith')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Light/ }));
  expect(document.getElementById('dashboard')).toHaveClass('theme-light');
  expect(localStorage.getItem('calisthenics-app-theme')).toBe('light');
});

test('shows the studio overview, calendar, and quick-access shortcuts', () => {
  render(<Dashboard />);

  expect(screen.getByRole('heading', { name: 'Welcome back, User' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next month' })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Clients' }).some(
    (button) => button.classList.contains('dashboard-shortcut')
  )).toBe(true);
});

test('summarizes payment, attendance, and routine reminders from saved records', () => {
  const today = new Date();
  const dateValue = (date) => {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  };
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const dayOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][
    (today.getDay() + 6) % 7
  ];
  const todayValue = dateValue(today);
  const weekStart = dateValue(monday);
  const monthPaymentDate = `${todayValue.slice(0, 7)}-10`;
  localStorage.setItem('calisthenics-client-records', JSON.stringify([
    { id: 'client-1', name: 'Jamie Park', monthlyFee: '100', status: 'Active' },
  ]));
  localStorage.setItem('calisthenics-payment-records', JSON.stringify([
    {
      id: 'payment-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      amount: '40',
      datePaid: monthPaymentDate,
    },
  ]));
  localStorage.setItem('calisthenics-attendance-records', JSON.stringify(
    [0, 1, 2, 3].map((daysAgo) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
      return {
        id: `attendance-${daysAgo}`,
        clientName: 'Jamie Park',
        date: dateValue(date),
        status: 'Absent',
      };
    })
  ));
  localStorage.setItem('calisthenics-routines', JSON.stringify([
    {
      id: 'routine-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      title: 'Strength session',
      weekStart,
      dayOfWeek,
      exercises: [{ exerciseId: 'exercise-1', name: 'Push-ups', videoId: '' }],
    },
  ]));
  localStorage.setItem('calisthenics-exercises', JSON.stringify([
    { id: 'exercise-1', name: 'Push-ups', videoId: '' },
  ]));

  render(<Dashboard />);

  expect(screen.getByText('Part payment · Jamie Park')).toBeInTheDocument();
  expect(screen.getByText('Jamie Park may need a check-in')).toBeInTheDocument();
  expect(screen.getByText('Some routine exercises need videos')).toBeInTheDocument();
  expect(screen.getByText('Sessions this week').closest('button')).toHaveTextContent('1');
  fireEvent.click(screen.getByRole('button', {
    name: new RegExp(`${today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`),
  }));
  expect(screen.getByText('Strength session')).toBeInTheDocument();
});

test('shows a booked call in the dashboard calendar and call reminders', async () => {
  const date = new Date();
  const todayValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'call-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date: todayValue,
      time: '14:30',
      notes: '',
      status: 'booked',
    },
  ]));
  render(<Dashboard />);

  expect(screen.getByText('Call today · Jamie Park')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {
    name: new RegExp(`${date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`),
  }));
  expect(screen.getByText('Client call · Jamie Park')).toBeInTheDocument();
  expect(screen.getByText('14:30 · Booked')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'View call bookings' }));
  expect(await screen.findByRole('heading', { name: 'Call bookings' })).toBeInTheDocument();
});

test('notifies the dashboard when a finished call still needs attendance', async () => {
  const date = new Date();
  const todayValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  localStorage.setItem('calisthenics-call-bookings', JSON.stringify([
    {
      id: 'call-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      date: todayValue,
      time: '14:30',
      notes: '',
      status: 'awaiting-attendance',
    },
  ]));
  render(<Dashboard />);

  expect(screen.getByText('Log call attendance · Jamie Park')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Log attendance' }));
  expect(await screen.findByRole('heading', { name: 'Attendance to log' })).toBeInTheDocument();
  expect(screen.getByText('Jamie Park')).toBeInTheDocument();
});
