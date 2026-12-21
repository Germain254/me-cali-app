import React, { useEffect, useState } from 'react';
import Icon from '../Components/Icon';
import { createAppBackup, importAppBackup } from './backupStorage';

const Settings = ({
  name,
  email,
  theme,
  onSaveProfile,
  onChangeTheme,
  onChangePassword,
  onResetPassword,
  onImportProfile,
}) => {
  const [profileName, setProfileName] = useState(name);
  const [profileEmail, setProfileEmail] = useState(email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showLocalPasswordReset, setShowLocalPasswordReset] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);
  const [backupInputKey, setBackupInputKey] = useState(0);

  useEffect(() => {
    setProfileName(name);
    setProfileEmail(email);
  }, [name, email]);

  const handleProfileSave = (event) => {
    event.preventDefault();
    const trimmedName = profileName.trim();
    const trimmedEmail = profileEmail.trim();

    if (!trimmedName) {
      setFeedback('Enter your name before saving.');
      setFeedbackIsError(true);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFeedback('Enter a valid email address for your local sign-in.');
      setFeedbackIsError(true);
      return;
    }

    try {
      const pendingSave = onSaveProfile({ name: trimmedName, email: trimmedEmail });
      if (pendingSave) {
        pendingSave.then(() => {
          setFeedback('Your profile details have been saved on this device and account.');
          setFeedbackIsError(false);
        }).catch((error) => {
          console.error('Unable to save profile settings.', error);
          setFeedback(error.message || 'Your profile could not be saved. Try again.');
          setFeedbackIsError(true);
        });
      } else {
        setFeedback('Your profile details have been saved on this device and account.');
        setFeedbackIsError(false);
      }
    } catch (error) {
      console.error('Unable to save profile settings.', error);
      setFeedback('Your profile could not be saved. Check browser storage and try again.');
      setFeedbackIsError(true);
    }
  };

  const handleThemeChange = (nextTheme) => {
    try {
      const pendingSave = onChangeTheme(nextTheme);
      if (pendingSave) {
        pendingSave.then(() => {
          setFeedback(`${nextTheme === 'light' ? 'Light' : 'Dark'} theme selected.`);
          setFeedbackIsError(false);
        }).catch((error) => {
          console.error('Unable to save theme settings.', error);
          setFeedback(error.message || 'Your theme preference could not be saved.');
          setFeedbackIsError(true);
        });
      } else {
        setFeedback(`${nextTheme === 'light' ? 'Light' : 'Dark'} theme selected.`);
        setFeedbackIsError(false);
      }
    } catch (error) {
      console.error('Unable to save theme settings.', error);
      setFeedback('Your theme preference could not be saved. Check browser storage and try again.');
      setFeedbackIsError(true);
    }
  };

  const handlePasswordChange = (event) => {
    event.preventDefault();
    setFeedback('');
    if (!currentPassword) {
      setFeedback('Enter your current password.');
      setFeedbackIsError(true);
      return;
    }
    if (newPassword.length < 10) {
      setFeedback('Your new password must be at least 10 characters long.');
      setFeedbackIsError(true);
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback('The new passwords do not match.');
      setFeedbackIsError(true);
      return;
    }

    try {
      const pendingChange = onChangePassword({ currentPassword, newPassword });
      Promise.resolve(pendingChange).then(() => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setFeedback('Your password has been updated.');
        setFeedbackIsError(false);
      }).catch((error) => {
        console.error('Unable to change account password.', error);
        setFeedback(error.message || 'Your password could not be changed. Try again.');
        setFeedbackIsError(true);
      });
    } catch (error) {
      console.error('Unable to change account password.', error);
      setFeedback(error.message || 'Your password could not be changed. Try again.');
      setFeedbackIsError(true);
    }
  };

  const handleLocalPasswordReset = (event) => {
    event.preventDefault();
    setFeedback('');
    if (resetPassword.length < 10) {
      setFeedback('Your new password must be at least 10 characters long.');
      setFeedbackIsError(true);
      return;
    }
    if (resetPassword !== confirmResetPassword) {
      setFeedback('The new passwords do not match.');
      setFeedbackIsError(true);
      return;
    }

    try {
      Promise.resolve(onResetPassword({ newPassword: resetPassword })).then(() => {
        setResetPassword('');
        setConfirmResetPassword('');
        setShowLocalPasswordReset(false);
        setFeedback('Your local password has been reset.');
        setFeedbackIsError(false);
      }).catch((error) => {
        console.error('Unable to reset the local password.', error);
        setFeedback(error.message || 'Your local password could not be reset.');
        setFeedbackIsError(true);
      });
    } catch (error) {
      console.error('Unable to reset the local password.', error);
      setFeedback(error.message || 'Your local password could not be reset.');
      setFeedbackIsError(true);
    }
  };

  const handleExport = () => {
    try {
      const backup = createAppBackup(profileName);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `calisthenics-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setFeedback('Your app data backup has been downloaded.');
      setFeedbackIsError(false);
    } catch (error) {
      console.error('Unable to export app data.', error);
      setFeedback(error.message || 'Your app data could not be exported.');
      setFeedbackIsError(true);
    }
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      const { profileName: importedName } = importAppBackup(backup);
      if (importedName) onImportProfile?.(importedName);
      setFeedback('Backup merged. Imported records with matching IDs replaced their existing versions.');
      setFeedbackIsError(false);
    } catch (error) {
      console.error('Unable to import app data.', error);
      setFeedback(error.message || 'The selected backup could not be imported.');
      setFeedbackIsError(true);
    } finally {
      setBackupInputKey((key) => key + 1);
    }
  };

  return (
    <main className="attendance-page settings-page">
      <header className="attendance-heading">
        <div>
          <p className="attendance-eyebrow">PERSONALIZE YOUR WORKSPACE</p>
          <h1>Settings</h1>
          <p>Manage your appearance and the profile details shown in your studio.</p>
        </div>
      </header>

      {feedback && (
        <p className={`attendance-alert settings-feedback${feedbackIsError ? ' error' : ' success'}`} role={feedbackIsError ? 'alert' : 'status'}>
          {feedback}
        </p>
      )}

      <section className="attendance-card settings-card" aria-labelledby="appearance-heading">
        <div className="attendance-section-heading">
          <div className="settings-section-icon"><Icon name="settings" size={20} /></div>
          <div>
            <h2 id="appearance-heading">Appearance</h2>
            <p>Choose the theme you prefer. Your choice is saved with your account.</p>
          </div>
        </div>

        <div className="settings-theme-options" role="group" aria-label="App theme">
          <button
            type="button"
            className={`settings-theme-option${theme === 'dark' ? ' selected' : ''}`}
            aria-pressed={theme === 'dark'}
            onClick={() => handleThemeChange('dark')}
          >
            <span className="settings-theme-preview dark-preview" aria-hidden="true">
              <i /><i /><i />
            </span>
            <span className="settings-theme-copy">
              <strong>Dark</strong>
              <small>Deep green, easy on the eyes</small>
            </span>
            <span className="settings-theme-radio" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`settings-theme-option${theme === 'light' ? ' selected' : ''}`}
            aria-pressed={theme === 'light'}
            onClick={() => handleThemeChange('light')}
          >
            <span className="settings-theme-preview light-preview" aria-hidden="true">
              <i /><i /><i />
            </span>
            <span className="settings-theme-copy">
              <strong>Light</strong>
              <small>Bright surfaces with green accents</small>
            </span>
            <span className="settings-theme-radio" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="attendance-card settings-card" aria-labelledby="profile-heading">
        <div className="attendance-section-heading settings-profile-heading">
          <div className="settings-section-icon"><Icon name="user" size={20} /></div>
          <div>
            <h2 id="profile-heading">User details</h2>
            <p>Update your name and the email used for local sign-in.</p>
          </div>
        </div>

        <form className="attendance-form settings-profile-form" onSubmit={handleProfileSave}>
          <label>
            Name
            <input
              type="text"
              value={profileName}
              onChange={(event) => setProfileName(event.target.value)}
              autoComplete="name"
              required
            />
          </label>
          <label>
            Contact email
            <input
              type="email"
              value={profileEmail}
              onChange={(event) => setProfileEmail(event.target.value)}
              autoComplete="email"
              placeholder="name@example.com"
              required
            />
          </label>
          <p className="settings-storage-note">
            Your email identifies this account on this device. These details do not change your password.
          </p>
          <div className="attendance-form-actions">
            <button type="submit" className="attendance-primary-button">Save user details</button>
          </div>
        </form>
      </section>

      <section className="attendance-card settings-card" aria-labelledby="backup-heading">
        <div className="attendance-section-heading settings-profile-heading">
          <div className="settings-section-icon"><Icon name="settings" size={20} /></div>
          <div>
            <h2 id="backup-heading">App data backup</h2>
            <p>Export your locally stored records or merge a backup from another copy of the app.</p>
          </div>
        </div>
        <p className="settings-storage-note">
          Imports keep existing records. A matching record ID is updated with the imported version;
          records with new IDs are added. Account emails and passwords are not included.
        </p>
        <div className="attendance-form-actions">
          <button type="button" className="attendance-primary-button" onClick={handleExport}>
            Export app data
          </button>
          <label className="settings-import-label">
            Import backup JSON
            <input
              key={backupInputKey}
              type="file"
              accept=".json,application/json"
              onChange={handleImport}
            />
          </label>
        </div>
      </section>

      <section className="attendance-card settings-card" aria-labelledby="password-heading">
        <div className="attendance-section-heading settings-profile-heading">
          <div className="settings-section-icon"><Icon name="lock" size={20} /></div>
          <div>
            <h2 id="password-heading">Change password</h2>
            <p>Enter your current password and choose a new password with at least 10 characters.</p>
          </div>
        </div>
        <form className="attendance-form settings-profile-form" onSubmit={handlePasswordChange}>
          <label>
            Current password
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength="10"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              minLength="10"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          </label>
          <div className="attendance-form-actions">
            <button type="submit" className="attendance-primary-button">Update password</button>
          </div>
        </form>
        <div className="settings-local-password-reset">
          {!showLocalPasswordReset ? (
            <button
              type="button"
              className="attendance-text-button"
              onClick={() => setShowLocalPasswordReset(true)}
            >
              Reset local password on this device
            </button>
          ) : (
            <form
              className="attendance-form settings-profile-form"
              aria-label="Reset local password"
              onSubmit={handleLocalPasswordReset}
            >
              <p className="settings-storage-note">
                This resets the signed-in trainer account on this device without its current password.
              </p>
              <label>
                New local password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength="10"
                  value={resetPassword}
                  onChange={(event) => setResetPassword(event.target.value)}
                  required
                />
              </label>
              <label>
                Confirm new local password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength="10"
                  value={confirmResetPassword}
                  onChange={(event) => setConfirmResetPassword(event.target.value)}
                  required
                />
              </label>
              <div className="attendance-form-actions">
                <button type="submit" className="attendance-primary-button">Reset local password</button>
                <button type="button" className="attendance-secondary-button" onClick={() => {
                  setShowLocalPasswordReset(false);
                  setResetPassword('');
                  setConfirmResetPassword('');
                }}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};

export default Settings;
