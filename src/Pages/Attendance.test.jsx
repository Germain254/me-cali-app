import { fireEvent, render, screen, within } from '@testing-library/react';
import Attendance from './Attendance';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'calisthenics-client-records',
    JSON.stringify([
      { id: 'jordan', name: 'Jordan Lee' },
      { id: 'morgan', name: 'Morgan Reed' },
    ])
  );
});

const saveAttendance = (name, date, status) => {
  fireEvent.change(screen.getByLabelText('Client name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: date } });
  fireEvent.change(screen.getByLabelText('Attendance'), { target: { value: status } });
  const actionName = ['Present', 'Late'].includes(status) ? 'Confirm check-in' : 'Save attendance';
  fireEvent.click(screen.getByRole('button', { name: actionName }));
};

test('loads available client names from saved client records', () => {
  render(<Attendance />);

  const clientSelect = screen.getByLabelText('Client name');
  expect(within(clientSelect).getByRole('option', { name: 'Jordan Lee' })).toBeInTheDocument();
  expect(within(clientSelect).getByRole('option', { name: 'Morgan Reed' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirm check-in' })).toBeInTheDocument();
});

test('confirms a client check-in and records the attendance', () => {
  render(<Attendance />);

  fireEvent.change(screen.getByLabelText('Client name'), { target: { value: 'Jordan Lee' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm check-in' }));

  expect(JSON.parse(localStorage.getItem('calisthenics-attendance-records'))).toEqual([
    expect.objectContaining({
      clientName: 'Jordan Lee',
      status: 'Present',
    }),
  ]);
  expect(screen.getByRole('tab', { name: /everyone’s attendance/i })).toHaveAttribute('aria-selected', 'true');
});

test('updates a client’s attendance for the same date instead of creating a duplicate', () => {
  render(<Attendance />);

  saveAttendance('Jordan Lee', '2026-04-12', 'Present');
  fireEvent.click(screen.getByRole('tab', { name: /everyone’s attendance/i }));
  expect(screen.getAllByRole('row')).toHaveLength(2);
  expect(within(screen.getByRole('table')).getByText('Present')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: /log attendance/i }));
  saveAttendance('Jordan Lee', '2026-04-12', 'Absent');
  fireEvent.click(screen.getByRole('tab', { name: /everyone’s attendance/i }));

  expect(screen.getAllByRole('row')).toHaveLength(2);
  expect(within(screen.getByRole('table')).getByText('Absent')).toBeInTheDocument();
  expect(within(screen.getByRole('table')).queryByText('Present')).not.toBeInTheDocument();
});

test('filters attendance by client name and month', () => {
  render(<Attendance />);

  saveAttendance('Jordan Lee', '2026-04-12', 'Present');
  fireEvent.click(screen.getByRole('tab', { name: /log attendance/i }));
  saveAttendance('Morgan Reed', '2026-05-03', 'Late');
  fireEvent.click(screen.getByRole('tab', { name: /everyone’s attendance/i }));

  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'month-asc' } });
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Jordan Lee');
  expect(rows[2]).toHaveTextContent('Morgan Reed');

  fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-05' } });
  fireEvent.change(screen.getByLabelText('Search name'), { target: { value: 'morgan' } });

  const table = screen.getByRole('table');
  expect(within(table).getByText('Morgan Reed')).toBeInTheDocument();
  expect(within(table).queryByText('Jordan Lee')).not.toBeInTheDocument();
});
