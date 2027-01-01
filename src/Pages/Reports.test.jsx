import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Reports from './Reports';
import { downloadProgressReportPdf } from './pdfDocuments';

jest.mock('./pdfDocuments', () => ({
  downloadProgressReportPdf: jest.fn().mockResolvedValue(undefined),
}));

const localDateValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const saveSampleData = () => {
  const today = new Date();
  const currentMonth = localDateValue(today).slice(0, 7);
  localStorage.setItem('calisthenics-client-records', JSON.stringify([
    {
      id: 'client-1',
      name: 'Jamie Park',
      phone: '555-0100',
      dateJoined: '2026-01-15',
      monthlyFee: '100',
      status: 'Active',
    },
    {
      id: 'client-2',
      name: 'Alex Kim',
      phone: '',
      dateJoined: '2026-02-01',
      monthlyFee: '80',
      status: 'Active',
    },
  ]));
  localStorage.setItem('calisthenics-payment-records', JSON.stringify([
    {
      id: 'payment-1',
      clientId: 'client-1',
      clientName: 'Jamie Park',
      amount: '40',
      datePaid: `${currentMonth}-10`,
    },
  ]));
  localStorage.setItem('calisthenics-attendance-records', JSON.stringify([
    ...[1, 2, 3].map((daysAgo, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
      return {
        id: `attendance-present-${index}`,
        clientName: 'Jamie Park',
        date: localDateValue(date),
        status: 'Present',
        notes: '',
      };
    }),
    {
      id: 'attendance-absent',
      clientName: 'Jamie Park',
      date: localDateValue(today),
      status: 'Absent',
      notes: 'Missed training',
    },
  ]));
};

beforeEach(() => {
  localStorage.clear();
  downloadProgressReportPdf.mockClear();
  saveSampleData();
});

test('generates an editable payment report for a selected month and prints the edited draft', () => {
  const printSpy = jest.spyOn(window, 'print').mockImplementation(() => {});
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Billing month'), {
    target: { value: localDateValue(new Date()).slice(0, 7) },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

  const editor = screen.getByLabelText('Editable report content');
  expect(editor.value).toContain('Outstanding balance: 140');
  expect(editor.value).toContain('Jamie Park | Part-paid | Fee: 100 | Paid: 40 | Balance: 60');
  expect(editor.value).toContain('Alex Kim | Pending | Fee: 80 | Paid: 0 | Balance: 80');

  fireEvent.change(editor, { target: { value: `${editor.value}\nApproved by: Trainer` } });
  fireEvent.click(screen.getByRole('button', { name: 'Print report' }));

  expect(screen.getByLabelText('Editable report content').value).toContain('Approved by: Trainer');
  expect(printSpy).toHaveBeenCalledTimes(1);
  printSpy.mockRestore();
});

test('aggregates legacy and client-linked payments without mixing client balances', () => {
  const currentMonth = localDateValue(new Date()).slice(0, 7);
  const payments = JSON.parse(localStorage.getItem('calisthenics-payment-records'));
  payments.push(
    {
      id: 'payment-legacy',
      clientName: 'Jamie Park',
      amount: '10',
      datePaid: `${currentMonth}-12`,
    },
    {
      id: 'payment-alex',
      clientId: 'client-2',
      clientName: 'Alex Kim',
      amount: '20',
      datePaid: `${currentMonth}-13`,
    }
  );
  localStorage.setItem('calisthenics-payment-records', JSON.stringify(payments));
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Billing month'), {
    target: { value: currentMonth },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

  const report = screen.getByLabelText('Editable report content').value;
  expect(report).toContain('Jamie Park | Part-paid | Fee: 100 | Paid: 50 | Balance: 50');
  expect(report).toContain('Alex Kim | Part-paid | Fee: 80 | Paid: 20 | Balance: 60');
});

test('excludes inactive clients from activity report options and generated reports', () => {
  const today = localDateValue(new Date());
  const currentMonth = today.slice(0, 7);
  const clients = JSON.parse(localStorage.getItem('calisthenics-client-records'));
  clients.push({
    id: 'client-inactive',
    name: 'Morgan Reed',
    monthlyFee: '60',
    status: 'Inactive',
  });
  localStorage.setItem('calisthenics-client-records', JSON.stringify(clients));

  const payments = JSON.parse(localStorage.getItem('calisthenics-payment-records'));
  payments.push({
    id: 'payment-inactive',
    clientId: 'client-inactive',
    clientName: 'Morgan Reed',
    amount: '60',
    datePaid: `${currentMonth}-12`,
  });
  localStorage.setItem('calisthenics-payment-records', JSON.stringify(payments));

  const attendance = JSON.parse(localStorage.getItem('calisthenics-attendance-records'));
  attendance.push({
    id: 'attendance-inactive',
    clientName: 'Morgan Reed',
    date: today,
    status: 'Present',
  });
  localStorage.setItem('calisthenics-attendance-records', JSON.stringify(attendance));

  render(<Reports />);

  const clientSelect = screen.getByLabelText('Client');
  expect(within(clientSelect).queryByRole('option', { name: 'Morgan Reed' }))
    .not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Billing month'), {
    target: { value: currentMonth },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
  expect(screen.getByLabelText('Editable report content').value).not.toContain('Morgan Reed');

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'clients' } });
  expect(within(clientSelect).queryByRole('option', { name: 'Morgan Reed' }))
    .not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
  expect(screen.getByLabelText('Editable report content').value).not.toContain('Morgan Reed');

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'progress' } });
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: today } });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: today } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
  expect(screen.getByLabelText('Editable report content').value).not.toContain('Morgan Reed');
});

test('generates a progress report for the chosen date range and client', () => {
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'progress' } });
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
  fireEvent.change(screen.getByLabelText('Start date'), {
    target: { value: localDateValue(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 7)) },
  });
  fireEvent.change(screen.getByLabelText('End date'), {
    target: { value: localDateValue(new Date()) },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

  expect(screen.getByLabelText('Editable report content').value)
    .toContain('Jamie Park | 75% attendance | 3 of 4 sessions attended | 4 records');
  expect(screen.getByLabelText('Editable report content').value).not.toContain('Alex Kim');
});

test('includes incomplete session exercises in the progress report', () => {
  const attendance = JSON.parse(localStorage.getItem('calisthenics-attendance-records'));
  attendance.push({
    id: 'attendance-session',
    clientName: 'Jamie Park',
    date: localDateValue(new Date()),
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
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'progress' } });
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
  fireEvent.change(screen.getByLabelText('Start date'), {
    target: { value: localDateValue(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 7)) },
  });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: localDateValue(new Date()) } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

  const report = screen.getByLabelText('Editable report content').value;
  expect(report).toContain('50% exercise completion (1/2)');
  expect(report).toContain('Strength day | 1/2 exercises completed | Not completed: Squats');
});

test('creates a branded progress PDF from selected client data and editable notes', async () => {
  const endDate = localDateValue(new Date());
  const startDate = localDateValue(
    new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 7)
  );
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'progress' } });
  fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: startDate } });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: endDate } });
  fireEvent.change(screen.getByLabelText('Training focus'), {
    target: { value: 'Core strength and mobility' },
  });
  fireEvent.change(screen.getByLabelText('Areas of growth'), {
    target: { value: 'Muscular endurance' },
  });
  fireEvent.change(screen.getByLabelText('Skills & movement quality'), {
    target: { value: 'Improved control during pushing movements.' },
  });
  fireEvent.change(screen.getByLabelText('Recommendations for next phase'), {
    target: { value: 'Progressively increase repetitions.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));
  fireEvent.click(screen.getByRole('button', { name: 'Download branded client PDF' }));
  fireEvent.change(screen.getByLabelText('Comment for client'), {
    target: { value: 'Keep up the consistent work.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

  await waitFor(() => expect(downloadProgressReportPdf).toHaveBeenCalledWith({
    clientName: 'Jamie Park',
    startDate,
    endDate,
    trainingFocus: 'Core strength and mobility',
    sessionsCompleted: 3,
    areasOfGrowth: 'Muscular endurance',
    skillsAndMovementQuality: 'Improved control during pushing movements.',
    recommendations: 'Progressively increase repetitions.',
    attendanceRate: 75,
    comment: 'Keep up the consistent work.',
  }));
});

test('validates an inverted report date range', () => {
  render(<Reports />);

  fireEvent.change(screen.getByLabelText('Report type'), { target: { value: 'attendance' } });
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-25' } });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-10-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate report' }));

  expect(screen.getByRole('alert')).toHaveTextContent(
    'The start date must be on or before the end date.'
  );
  expect(screen.queryByLabelText('Editable report content')).not.toBeInTheDocument();
});
