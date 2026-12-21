import { render, screen } from '@testing-library/react';
import App from './App';

jest.mock('react-router-dom', () => ({
  BrowserRouter: ({ children }) => children,
  Navigate: () => null,
  Route: () => null,
  Routes: ({ children }) => children[0].props.element,
  Link: ({ children, to }) => <a href={to}>{children}</a>,
  useNavigate: () => jest.fn(),
}));

test('renders the sign-in screen', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /sign in to your account/i })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /create an account/i })).toHaveAttribute('href', '/Trainer/signup');
});
