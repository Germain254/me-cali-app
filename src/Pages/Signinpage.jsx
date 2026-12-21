import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../Components/Icon';
import { initializeLocalData } from './localData';
import { signInLocalAccount } from './localAuth';

const Signin = () => {
  const navigate = useNavigate();
  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [showErrorAlert, setShowErrorAlert] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ email: '', password: '' });

  // Auto-dismiss alerts
  useEffect(() => {
    if (showSuccessAlert || showErrorAlert) {
      const timer = setTimeout(() => {
        setShowSuccessAlert(false);
        setShowErrorAlert(false);
      }, 3000); // 3 seconds
      return () => clearTimeout(timer);
    }
  }, [showSuccessAlert, showErrorAlert]);

  const handleInputChange = (e) => {
    const { id, value } = e.target;
    setFormData({
      ...formData,
      [id]: value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    
    if (!formData.email || !formData.password) {
      setAlertMessage('Please fill in all fields.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
      return;
    }
    if (!/\S+@\S+\.\S+/.test(formData.email)) {
      setAlertMessage('Please enter a valid email.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
      return;
    }

    setIsLoading(true);
    try {
      const account = await signInLocalAccount({
        role: 'trainer',
        email: formData.email,
        password: formData.password,
      });
      await initializeLocalData();
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('Name', account.name || formData.email);
      localStorage.setItem('Email', account.email || formData.email);
      setAlertMessage("You've signed in successfully!");
      setShowSuccessAlert(true);
      setShowErrorAlert(false);
      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
      setFormData({ email: '', password: '' });
    } catch (error) {
      console.error('Login error:', error);
      setAlertMessage(error.message || 'Unable to sign in on this device.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="signin-container">
      {showSuccessAlert && (
        <div className="signin-alert success" role="status">
          <strong>Success</strong>
          <span>{alertMessage}</span>
          <button type="button" onClick={() => setShowSuccessAlert(false)} aria-label="Dismiss success message">
            ×
          </button>
        </div>
      )}

      {showErrorAlert && (
        <div className="signin-alert error" role="alert">
          <strong>Sign in failed</strong>
          <span>{alertMessage}</span>
          <button type="button" onClick={() => setShowErrorAlert(false)} aria-label="Dismiss error message">
            ×
          </button>
        </div>
      )}

      <div className="signin-layout">
        <section className="signin-intro" aria-label="Calisthenics training studio">
          <div className="signin-brand">
            <span className="signin-brand-mark" aria-hidden="true">C</span>
            <span>
              <strong>Calisthenics</strong>
              <small>Training studio</small>
            </span>
          </div>
          <div className="signin-intro-copy">
            <p className="signin-eyebrow">YOUR STUDIO, IN ONE PLACE</p>
            <h1>Build stronger habits. Keep every client on track.</h1>
            <p>Manage training plans, attendance, progress, and payments from one focused workspace.</p>
            <ul className="signin-feature-list">
              <li><Icon name="calendarCheck" size={19} /> Weekly training schedules</li>
              <li><Icon name="activity" size={19} /> Progress and attendance insights</li>
              <li><Icon name="creditCard" size={19} /> Clear monthly payment tracking</li>
            </ul>
          </div>
          <p className="signin-footer-note">Your account and studio data stay on this device.</p>
        </section>

        <section className="signin-form-card" aria-labelledby="signin-heading">
          <p className="signin-eyebrow">WELCOME BACK</p>
          <h2 id="signin-heading">Sign in to your account</h2>
          <p className="signin-form-description">Sign in with the account saved on this device.</p>

          <form className="signin-form" onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>
            <input
              type="email"
              id="email"
              placeholder="you@example.com"
              autoComplete="email"
              value={formData.email}
              onChange={handleInputChange}
              required
            />

            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              value={formData.password}
              onChange={handleInputChange}
              required
            />

            <button type="submit" disabled={isLoading}>
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="signin-signup-prompt">
            <>Don’t have an account? <Link to="/Trainer/signup">Create an account</Link></>
          </p>
        </section>
      </div>
    </main>
  );
};

export default Signin;