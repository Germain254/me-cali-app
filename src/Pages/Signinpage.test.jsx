import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Signin from './Signinpage';
import { signInLocalAccount } from './localAuth';

jest.mock('./localAuth', () => ({
  signInLocalAccount: jest.fn(),
}));

jest.mock('./localData', () => ({
  initializeLocalData: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
  useNavigate: () => jest.fn(),
}));

test('renders the branded sign-in form with labeled fields', () => {
  render(<Signin />);

  expect(screen.getByRole('heading', { name: 'Build stronger habits. Keep every client on track.' }))
    .toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sign in to your account' })).toBeInTheDocument();
  expect(screen.getByLabelText('Email address')).toHaveAttribute('type', 'email');
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/Trainer/signup');
  expect(screen.queryByText(/client sign in/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/create a client account/i)).not.toBeInTheDocument();
});

test('authenticates trainer sign-in against the local account store', async () => {
  global.fetch = jest.fn();
  signInLocalAccount.mockResolvedValue({
    id: 'trainer-1',
    role: 'trainer',
    name: 'Trainer',
    email: 'trainer@example.com',
  });
  render(<Signin />);

  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'trainer@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'trainer password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

  await waitFor(() => expect(signInLocalAccount).toHaveBeenCalledWith({
    role: 'trainer',
    email: 'trainer@example.com',
    password: 'trainer password',
  }));
  expect(global.fetch).not.toHaveBeenCalled();
});
