import { fireEvent, render, screen, within } from '@testing-library/react';
import Progress from './Progress';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'calisthenics-client-records',
    JSON.stringify([
      { id: 'jordan', name: 'Jordan Lee' },
      { id: 'morgan', name: 'Morgan Reed' },
      { id: 'taylor', name: 'Taylor Kim' },
    ])
  );
  localStorage.setItem(
    'calisthenics-attendance-records',
    JSON.stringify([
      { id: 'j-old', clientName: 'Jordan Lee', date: '2026-01-01', status: 'Present' },
      { id: 'j-1', clientName: 'Jordan Lee', date: '2026-01-02', status: 'Absent' },
      { id: 'j-2', clientName: 'Jordan Lee', date: '2026-01-03', status: 'Absent' },
      { id: 'j-3', clientName: 'Jordan Lee', date: '2026-01-04', status: 'Present' },
      { id: 'j-4', clientName: 'Jordan Lee', date: '2026-01-05', status: 'Present' },
      { id: 'm-1', clientName: 'Morgan Reed', date: '2026-01-02', status: 'Present' },
      { id: 'm-2', clientName: 'Morgan Reed', date: '2026-01-03', status: 'Late' },
      { id: 'm-3', clientName: 'Morgan Reed', date: '2026-01-04', status: 'Excused' },
    ])
  );
});

test('flags clients below 75% across their four latest trackable sessions', () => {
  render(<Progress />);

  const notifications = screen.getByRole('region', { name: 'Motivation notifications' });
  expect(within(notifications).getByText('Jordan Lee')).toBeInTheDocument();
  expect(within(notifications).getByText(/50% attendance \(2 of 4 sessions counted\)/)).toBeInTheDocument();
  expect(within(notifications).queryByText('Morgan Reed')).not.toBeInTheDocument();

  const table = screen.getByRole('table');
  expect(within(table).getByText('Jordan Lee')).toBeInTheDocument();
  expect(within(table).getByText('50%')).toBeInTheDocument();
  expect(within(table).getByText('Morgan Reed')).toBeInTheDocument();
  expect(within(table).getByText('100%')).toBeInTheDocument();
  expect(within(table).getByText('Taylor Kim')).toBeInTheDocument();
  expect(within(table).getByText('No data')).toBeInTheDocument();

  const chart = screen.getByRole('region', { name: 'Client attendance chart' });
  expect(within(chart).getByRole('progressbar', { name: 'Jordan Lee attendance rate' }))
    .toHaveAttribute('aria-valuenow', '50');
  expect(within(chart).getByRole('progressbar', { name: 'Morgan Reed attendance rate' }))
    .toHaveAttribute('aria-valuenow', '100');
  expect(within(chart).getByRole('progressbar', { name: 'Taylor Kim attendance rate' }))
    .toHaveAttribute('aria-valuetext', 'No attendance data');
});

test('searching and filtering the client list does not hide motivation notifications', () => {
  render(<Progress />);

  fireEvent.change(screen.getByLabelText('Search clients'), { target: { value: 'Morgan' } });
  fireEvent.change(screen.getByLabelText('Filter by progress'), {
    target: { value: 'on-track' },
  });

  const table = screen.getByRole('table');
  expect(within(table).getByText('Morgan Reed')).toBeInTheDocument();
  expect(within(table).queryByText('Jordan Lee')).not.toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Motivation notifications' }))
    .getByText('Jordan Lee')).toBeInTheDocument();
});

test('includes incomplete session exercises in the client progress rating', () => {
  const attendance = JSON.parse(localStorage.getItem('calisthenics-attendance-records'));
  attendance.push({
    id: 'j-session',
    clientName: 'Jordan Lee',
    date: '2099-01-01',
    status: 'Present',
    sessionProgress: {
      routineTitle: 'Strength day',
      exercises: [
        { name: 'Push-ups', completed: true },
        { name: 'Squats', completed: false },
      ],
    },
  });
  localStorage.setItem('calisthenics-attendance-records', JSON.stringify(attendance));

  render(<Progress />);

  const table = screen.getByRole('table');
  const jordanRow = within(table).getByText('Jordan Lee').closest('tr');
  expect(within(jordanRow).getByText('50% (1/2)')).toBeInTheDocument();
  expect(within(jordanRow).getByText('Needs motivation')).toBeInTheDocument();
});
