import { fireEvent, render, screen, within } from '@testing-library/react';
import Clients from './Clients';

beforeEach(() => {
  localStorage.clear();
});

const saveClient = ({
  name,
  age = '',
  phone = '',
  gender = '',
  medicalConditions = '',
  dateJoined = '2026-04-12',
  monthlyFee = '',
  status = 'Active',
}) => {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(/Age/), { target: { value: age } });
  fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: phone } });
  fireEvent.change(screen.getByLabelText(/Gender/), { target: { value: gender } });
  fireEvent.change(screen.getByLabelText(/Medical conditions/), { target: { value: medicalConditions } });
  fireEvent.change(screen.getByLabelText('Date joined'), { target: { value: dateJoined } });
  fireEvent.change(screen.getByLabelText(/Agreed monthly amount/), {
    target: { value: monthlyFee },
  });
  fireEvent.change(screen.getByLabelText('Client status'), { target: { value: status } });
  fireEvent.click(screen.getByRole('button', { name: /save client/i }));
};

test('adds clients, sorts them by name, and searches by name or phone', () => {
  render(<Clients />);

  saveClient({ name: 'Morgan Reed', age: '31', phone: '555-0182', monthlyFee: '1200' });
  fireEvent.click(screen.getByRole('tab', { name: /add client/i }));
  saveClient({
    name: 'Jordan Lee',
    age: '27',
    phone: '555-0134',
    monthlyFee: '900',
    status: 'Inactive',
  });
  fireEvent.click(screen.getByRole('tab', { name: /all clients/i }));

  const table = screen.getByRole('table');
  let rows = within(table).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Jordan Lee');
  expect(rows[2]).toHaveTextContent('Morgan Reed');

  fireEvent.change(screen.getByLabelText('Sort by name'), { target: { value: 'name-desc' } });
  rows = within(table).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Morgan Reed');
  expect(rows[2]).toHaveTextContent('Jordan Lee');

  fireEvent.change(screen.getByLabelText('Search clients'), { target: { value: '555-0134' } });
  expect(within(table).getByText('Jordan Lee')).toBeInTheDocument();
  expect(within(table).queryByText('Morgan Reed')).not.toBeInTheDocument();
  expect(within(table).getByText('Inactive')).toBeInTheDocument();
  expect(within(table).getByText('900')).toBeInTheDocument();
});

test('updates client details without creating a duplicate and saves them in the browser', () => {
  render(<Clients />);

  saveClient({
    name: 'Jordan Lee',
    age: '27',
    phone: '555-0134',
    gender: 'Female',
    medicalConditions: 'Previous shoulder injury',
    monthlyFee: '700',
  });
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jordan Smith' } });
  fireEvent.change(screen.getByLabelText(/Age/), { target: { value: '28' } });
  fireEvent.change(screen.getByLabelText(/Medical conditions/), {
    target: { value: 'Shoulder injury cleared' },
  });
  fireEvent.click(screen.getByRole('button', { name: /update client/i }));

  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(within(table).getByText('Jordan Smith')).toBeInTheDocument();
  expect(within(table).getByText('28')).toBeInTheDocument();
  const [updatedClient] = JSON.parse(localStorage.getItem('calisthenics-client-records'));
  expect(updatedClient.monthlyFee).toBe('700');
  expect(updatedClient.status).toBe('Active');
  expect(updatedClient.gender).toBe('Female');
  expect(updatedClient.medicalConditions).toBe('Shoulder injury cleared');
  expect(within(table).getByText('Female')).toBeInTheDocument();
  expect(within(table).getByText('Shoulder injury cleared')).toBeInTheDocument();
});

test('offers only female and male as gender choices', () => {
  render(<Clients />);

  const gender = screen.getByLabelText(/Gender/);
  expect(gender.tagName).toBe('SELECT');
  expect(within(gender).getAllByRole('option').map((option) => option.textContent))
    .toEqual(['Select gender', 'Female', 'Male']);
});

test('defaults existing clients without billing settings to Active with no monthly amount', () => {
  localStorage.setItem(
    'calisthenics-client-records',
    JSON.stringify([
      { id: 'legacy-client', name: 'Legacy Client', dateJoined: '2025-01-01' },
    ])
  );
  render(<Clients />);

  fireEvent.click(screen.getByRole('tab', { name: /all clients/i }));
  const table = screen.getByRole('table');
  expect(within(table).getByText('Active')).toBeInTheDocument();
  expect(within(table).getByText('Not set')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('calisthenics-client-records'))[0].status).toBe('Active');
});

test('preserves client contact details without exposing portal account controls', () => {
  localStorage.setItem('calisthenics-client-records', JSON.stringify([{
    id: 'trainer-managed-client',
    name: 'Jamie Park',
    email: 'jamie@example.com',
    dateJoined: '2026-04-12',
    status: 'Active',
  }]));
  render(<Clients />);

  fireEvent.click(screen.getByRole('tab', { name: /all clients/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jamie Parker' } });
  fireEvent.click(screen.getByRole('button', { name: /update client/i }));

  const [client] = JSON.parse(localStorage.getItem('calisthenics-client-records'));
  expect(client.email).toBe('jamie@example.com');
  expect(screen.queryByRole('columnheader', { name: 'Account access' })).not.toBeInTheDocument();
});
