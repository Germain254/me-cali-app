import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Settings from './Settings';
import { createAppBackup } from './backupStorage';

test('allows choosing and saving an app theme', () => {
  const onChangeTheme = jest.fn();
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={jest.fn()}
      onChangeTheme={onChangeTheme}
    />
  );

  expect(screen.getByRole('button', { name: /Dark/ })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: /Light/ }));

  expect(onChangeTheme).toHaveBeenCalledWith('light');
  expect(screen.getByRole('status')).toHaveTextContent('Light theme selected.');
});

test('saves updated profile details', () => {
  const onSaveProfile = jest.fn();
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={onSaveProfile}
      onChangeTheme={jest.fn()}
    />
  );

  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jordan Smith' } });
  fireEvent.change(screen.getByLabelText('Contact email'), {
    target: { value: 'jordan.smith@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save user details' }));

  expect(onSaveProfile).toHaveBeenCalledWith({
    name: 'Jordan Smith',
    email: 'jordan.smith@example.com',
  });
  expect(screen.getByRole('status')).toHaveTextContent('saved on this device');
});

test('rejects invalid profile email addresses', () => {
  const onSaveProfile = jest.fn();
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={onSaveProfile}
      onChangeTheme={jest.fn()}
    />
  );

  fireEvent.change(screen.getByLabelText('Contact email'), { target: { value: 'not-an-email' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save user details' }));

  expect(onSaveProfile).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address');
});

test('changes the trainer password using the current password', async () => {
  const onChangePassword = jest.fn().mockResolvedValue(undefined);
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={jest.fn()}
      onChangeTheme={jest.fn()}
      onChangePassword={onChangePassword}
    />
  );

  fireEvent.change(screen.getByLabelText('Current password'), {
    target: { value: 'current password 123' },
  });
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: 'new secure password' },
  });
  fireEvent.change(screen.getByLabelText('Confirm new password'), {
    target: { value: 'new secure password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

  await waitFor(() => expect(onChangePassword).toHaveBeenCalledWith({
    currentPassword: 'current password 123',
    newPassword: 'new secure password',
  }));
  expect(await screen.findByRole('status')).toHaveTextContent('Your password has been updated.');
  expect(screen.getByLabelText('Current password')).toHaveValue('');
  expect(screen.getByLabelText('New password')).toHaveValue('');
});

test('rejects mismatched new passwords without calling the password API', () => {
  const onChangePassword = jest.fn();
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={jest.fn()}
      onChangeTheme={jest.fn()}
      onChangePassword={onChangePassword}
    />
  );

  fireEvent.change(screen.getByLabelText('Current password'), {
    target: { value: 'current password 123' },
  });
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: 'new secure password' },
  });
  fireEvent.change(screen.getByLabelText('Confirm new password'), {
    target: { value: 'a different password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

  expect(onChangePassword).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('The new passwords do not match.');
});

test('resets the signed-in local account password after confirmation', async () => {
  const onResetPassword = jest.fn().mockResolvedValue(undefined);
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={jest.fn()}
      onChangeTheme={jest.fn()}
      onChangePassword={jest.fn()}
      onResetPassword={onResetPassword}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Reset local password on this device' }));
  fireEvent.change(screen.getByLabelText('New local password'), {
    target: { value: 'replacement password' },
  });
  fireEvent.change(screen.getByLabelText('Confirm new local password'), {
    target: { value: 'replacement password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Reset local password' }));

  await waitFor(() => expect(onResetPassword).toHaveBeenCalledWith({
    newPassword: 'replacement password',
  }));
  expect(await screen.findByRole('status')).toHaveTextContent('Your local password has been reset.');
});

test('imports a backup through Settings and merges it with local records', async () => {
  localStorage.setItem('calisthenics-client-records', JSON.stringify([
    { id: 'existing', name: 'Existing client' },
  ]));
  const backup = createAppBackup('Imported Trainer');
  backup.data['calisthenics-client-records'] = [
    { id: 'existing', name: 'Updated client' },
    { id: 'new', name: 'New client' },
  ];
  const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' });
  file.text = jest.fn().mockResolvedValue(JSON.stringify(backup));
  const onImportProfile = jest.fn();
  render(
    <Settings
      name="Jordan Lee"
      email="jordan@example.com"
      theme="dark"
      onSaveProfile={jest.fn()}
      onChangeTheme={jest.fn()}
      onImportProfile={onImportProfile}
    />
  );

  fireEvent.change(screen.getByLabelText('Import backup JSON'), { target: { files: [file] } });

  expect(await screen.findByRole('status'))
    .toHaveTextContent('Backup merged. Imported records with matching IDs replaced');
  expect(JSON.parse(localStorage.getItem('calisthenics-client-records'))).toEqual([
    { id: 'existing', name: 'Updated client' },
    { id: 'new', name: 'New client' },
  ]);
  expect(onImportProfile).toHaveBeenCalledWith('Imported Trainer');
});
