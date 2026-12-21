import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Dashboard from './Dashboard';
import { initializeLocalData } from '../Pages/localData';
import { getCurrentLocalAccount } from '../Pages/localAuth';

const AuthenticatedDashboard = () => {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const account = getCurrentLocalAccount('trainer');
    if (!account) {
      navigate('/', { replace: true });
      return;
    }

    try {
      initializeLocalData();
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('Name', account.name);
      localStorage.setItem('Email', account.email);
      setReady(true);
    } catch (loadError) {
      console.error('Unable to load local account data.', loadError);
      setError(loadError.message || 'Your local account data could not be loaded.');
    }
  }, [navigate]);

  if (error) return <p className="attendance-alert" role="alert">{error}</p>;
  if (!ready) return <p className="attendance-alert" role="status">Loading your saved studio data…</p>;
  return <Dashboard />;
};

export default AuthenticatedDashboard;
