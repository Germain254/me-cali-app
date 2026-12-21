import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../Components/Icon';
import { initializeLocalData } from './localData';
import { createLocalAccount } from './localAuth';

const Signup = () => {
  const navigate = useNavigate();
  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [showErrorAlert, setShowErrorAlert] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', password: '' });

  useEffect(() => {
    if (showSuccessAlert || showErrorAlert) {
      const timer = setTimeout(() => {
        setShowSuccessAlert(false);
        setShowErrorAlert(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showSuccessAlert, showErrorAlert]);

  const handleInputChange = (e) => {
    const { id, value } = e.target;
    setFormData({
      ...formData,
      [id]: value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name || !formData.phone || !formData.email || !formData.password) {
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
    if (formData.password.length < 10) {
      setAlertMessage('Password must be at least 10 characters long.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
      return;
    }

    if (!/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/.test(formData.phone)) {
      setAlertMessage('Please enter a valid phone number.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
      return;
    }



    setIsLoading(true);

    try {
      const account = await createLocalAccount({
        ...formData,
      });
      await initializeLocalData();
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('Name', account.name);
      localStorage.setItem('Email', account.email);
      setAlertMessage("You've signed up successfully on this device!");
      setShowSuccessAlert(true);
      setShowErrorAlert(false);
      setFormData({ name: '', phone: '', email: '', password: '' });

      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    } catch (error) {
      console.error('Signup error:', error);
      setAlertMessage(error.message || 'Network error. Please check your connection.');
      setShowErrorAlert(true);
      setShowSuccessAlert(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="signin-container signup-container">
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
          <strong>Sign up failed</strong>
          <span>{alertMessage}</span>
          <button type="button" onClick={() => setShowErrorAlert(false)} aria-label="Dismiss error message">
            ×
          </button>
        </div>
      )}

      <div className="signin-layout signup-layout">
        <section className="signin-intro" aria-label="Calisthenics training studio">
          <div className="signin-brand">
            <span className="signin-brand-mark" aria-hidden="true">C</span>
            <span>
              <strong>Calisthenics</strong>
              <small>Training studio</small>
            </span>
          </div>
          <div className="signin-intro-copy">
            <p className="signin-eyebrow">START YOUR STUDIO</p>
            <h1>Everything you need to help your clients grow.</h1>
            <p>
              Create your trainer account and bring client plans, attendance, progress, and payments together.
            </p>
            <ul className="signin-feature-list">
              <li><Icon name="calendarCheck" size={19} /> Plan and organize weekly training</li>
              <li><Icon name="activity" size={19} /> Keep every client’s progress in view</li>
              <li><Icon name="creditCard" size={19} /> Track payments in one workspace</li>
            </ul>
          </div>
          <p className="signin-footer-note">Your account and studio data stay on this device.</p>
        </section>

        <section className="signin-form-card signup-form-card" aria-labelledby="signup-heading">
          <p className="signin-eyebrow">CREATE YOUR ACCOUNT</p>
          <h2 id="signup-heading">Set up your trainer profile</h2>
          <p className="signin-form-description">Create a local account to get started. No server is needed.</p>

          <form className="signin-form signup-form" onSubmit={handleSubmit}>
            <label htmlFor="name">Full name</label>
            <input
              type="text"
              id="name"
              placeholder="Your full name"
              autoComplete="name"
              value={formData.name}
              onChange={handleInputChange}
              required
            />

            <label htmlFor="phone">Phone number</label>
            <input
              type="tel"
              id="phone"
              placeholder="Your phone number"
              autoComplete="tel"
              value={formData.phone}
              onChange={handleInputChange}
              required
            />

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
              placeholder="Create a password"
              autoComplete="new-password"
              value={formData.password}
              onChange={handleInputChange}
              required
            />

            <button type="submit" disabled={isLoading}>
              {isLoading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="signin-signup-prompt">
            Already have an account? <Link to="/Trainer/signin">Sign in</Link>
          </p>
        </section>
      </div>
    </main>
  );
};

export default Signup;
