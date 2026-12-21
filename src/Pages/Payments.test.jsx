import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Payments from './Payments';
import { downloadPaymentReceiptPdf } from './pdfDocuments';

jest.mock('./pdfDocuments', () => ({
  downloadPaymentReceiptPdf: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  localStorage.clear();
  downloadPaymentReceiptPdf.mockClear();
  localStorage.setItem(
    'calisthenics-client-records',
    JSON.stringify([
      { id: 'morgan', name: 'Morgan Reed', monthlyFee: '800', status: 'Active' },
      { id: 'jordan', name: 'Jordan Lee', monthlyFee: '1200', status: 'Active' },
      { id: 'taylor', name: 'Taylor Kim', monthlyFee: '500', status: 'Inactive' },
      { id: 'alex', name: 'Alex Kim', monthlyFee: '600', status: 'Active' },
    ])
  );
});

const savePayment = ({ clientName, amount, datePaid }) => {
  const client = JSON.parse(localStorage.getItem('calisthenics-client-records'))
    .find((record) => record.name === clientName);
  fireEvent.change(screen.getByLabelText('Client name'), {
    target: { value: client.id },
  });
  fireEvent.change(screen.getByLabelText('Amount paid'), {
    target: { value: amount },
  });
  fireEvent.change(screen.getByLabelText('Date paid'), {
    target: { value: datePaid },
  });
  fireEvent.click(screen.getByRole('button', { name: /save payment/i }));
};

test('uses saved clients for the payment client dropdown', () => {
  render(<Payments />);

  const clientSelect = screen.getByLabelText('Client name');
  expect(within(clientSelect).getByRole('option', { name: 'Jordan Lee' })).toBeInTheDocument();
  expect(within(clientSelect).getByRole('option', { name: 'Morgan Reed' })).toBeInTheDocument();
});

test('records payments, shows the total, and sorts and searches transactions', () => {
  render(<Payments />);

  savePayment({ clientName: 'Morgan Reed', amount: '1200', datePaid: '2026-04-12' });
  fireEvent.click(screen.getByRole('tab', { name: /add payment/i }));
  savePayment({ clientName: 'Jordan Lee', amount: '800.50', datePaid: '2026-05-03' });
  fireEvent.click(screen.getByRole('tab', { name: /all payments/i }));

  expect(screen.getAllByText('2')).toHaveLength(2);
  expect(screen.getByText('2,000.5')).toBeInTheDocument();
  const paymentPanel = screen.getByRole('tabpanel', { name: /All payments/ });
  const table = within(paymentPanel).getAllByRole('table')[1];
  let rows = within(table).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Jordan Lee');
  expect(rows[2]).toHaveTextContent('Morgan Reed');

  fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name-desc' } });
  rows = within(table).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Morgan Reed');
  expect(rows[2]).toHaveTextContent('Jordan Lee');

  fireEvent.change(screen.getByLabelText('Search client'), { target: { value: 'morgan' } });
  expect(within(table).getByText('Morgan Reed')).toBeInTheDocument();
  expect(within(table).queryByText('Jordan Lee')).not.toBeInTheDocument();
});

test('edits and deletes a payment and persists the updated record', () => {
  render(<Payments />);

  savePayment({ clientName: 'Jordan Lee', amount: '800', datePaid: '2026-05-03' });
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Amount paid'), { target: { value: '950' } });
  fireEvent.click(screen.getByRole('button', { name: /update payment/i }));

  const paymentPanel = screen.getByRole('tabpanel', { name: /All payments/ });
  let table = within(paymentPanel).getAllByRole('table')[1];
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(within(table).getByText('950')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('calisthenics-payment-records'))[0].amount).toBe('950');

  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.getByText('No payments recorded yet')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('calisthenics-payment-records'))).toHaveLength(0);
});

test('calculates monthly balances and payment statuses for active clients only', () => {
  localStorage.setItem(
    'calisthenics-payment-records',
    JSON.stringify([
      {
        id: 'jordan-oct-1',
        clientId: 'jordan',
        clientName: 'Jordan Lee',
        amount: '700',
        datePaid: '2026-10-03',
      },
      {
        id: 'jordan-oct-2',
        clientId: 'jordan',
        clientName: 'Jordan Lee',
        amount: '500',
        datePaid: '2026-10-20',
      },
      {
        id: 'morgan-oct',
        clientId: 'morgan',
        clientName: 'Morgan Reed',
        amount: '300',
        datePaid: '2026-10-10',
      },
      {
        id: 'taylor-oct',
        clientId: 'taylor',
        clientName: 'Taylor Kim',
        amount: '500',
        datePaid: '2026-10-10',
      },
      {
        id: 'jordan-sep',
        clientId: 'jordan',
        clientName: 'Jordan Lee',
        amount: '1200',
        datePaid: '2026-09-10',
      },
    ])
  );
  render(<Payments />);

  fireEvent.click(screen.getByRole('tab', { name: /all payments/i }));
  fireEvent.change(screen.getByLabelText('Billing month'), {
    target: { value: '2026-10' },
  });

  const billing = screen.getByRole('region', { name: 'Monthly payment status' });
  expect(within(billing).getByText('2,600')).toBeInTheDocument();
  expect(within(billing).getByText('1,500')).toBeInTheDocument();
  expect(within(billing).getByText('1,100')).toBeInTheDocument();
  const billingTable = within(billing).getByRole('table');
  expect(within(billingTable).getByText('Cleared')).toBeInTheDocument();
  expect(within(billingTable).getByText('Paid')).toBeInTheDocument();
  expect(within(billingTable).getByText('Pending')).toBeInTheDocument();
  expect(within(billing).getByText('Alex Kim')).toBeInTheDocument();
  expect(within(billing).queryByText('Taylor Kim')).not.toBeInTheDocument();
});

test('lets the trainer edit a client note before downloading a payment receipt PDF', async () => {
  const payment = {
    id: 'payment-2026-10',
    clientId: 'jordan',
    clientName: 'Jordan Lee',
    amount: '950',
    datePaid: '2026-10-20',
    paymentMethod: 'M-Pesa',
  };
  localStorage.setItem('calisthenics-payment-records', JSON.stringify([payment]));
  render(<Payments />);

  fireEvent.click(screen.getByRole('tab', { name: /all payments/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Download receipt PDF' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Prepare a PDF for Jordan Lee');
  fireEvent.change(screen.getByLabelText('Comment for client'), {
    target: { value: 'Thank you for your payment, Jordan.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

  await waitFor(() => expect(downloadPaymentReceiptPdf).toHaveBeenCalledWith({
    payment,
    clientName: 'Jordan Lee',
    remainingBalance: 250,
    comment: 'Thank you for your payment, Jordan.',
  }));
});
