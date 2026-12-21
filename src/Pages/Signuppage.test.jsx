import { render, screen } from '@testing-library/react';
import Signup from './Signuppage';

jest.mock('react-router-dom', () => ({
  Link: ({ children, to }) => <a href={to}>{children}</a>,
  useNavigate: () => jest.fn(),
}));

test('renders the branded signup form with labeled profile fields', () => {
  render(<Signup />);

  expect(screen.getByRole('heading', { name: 'Everything you need to help your clients grow.' }))
    .toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Set up your trainer profile' })).toBeInTheDocument();
  expect(screen.getByLabelText('Full name')).toHaveAttribute('autocomplete', 'name');
  expect(screen.getByLabelText('Phone number')).toHaveAttribute('type', 'tel');
  expect(screen.getByLabelText('Email address')).toHaveAttribute('type', 'email');
  expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
  expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/Trainer/signin');
});
