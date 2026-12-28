import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UpdatePrompt from './UpdatePrompt';

test('offers a waiting service-worker update and accepts it on request', async () => {
  const worker = { postMessage: jest.fn() };
  const registration = {
    waiting: worker,
    update: jest.fn().mockResolvedValue(undefined),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  };
  const previousDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      controller: {},
      register: jest.fn().mockResolvedValue(registration),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    },
  });

  try {
    render(<UpdatePrompt />);
    const updateButton = await screen.findByRole('button', { name: 'Update now' });
    fireEvent.click(updateButton);

    await waitFor(() => {
      expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    });
  } finally {
    if (previousDescriptor) {
      Object.defineProperty(navigator, 'serviceWorker', previousDescriptor);
    } else {
      delete navigator.serviceWorker;
    }
  }
});
