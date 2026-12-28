import './App.css';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';

import Signin from './Pages/Signinpage';
import Signup from './Pages/Signuppage';
import AuthenticatedDashboard from './Components/AuthenticatedDashboard';
import UpdatePrompt from './Components/UpdatePrompt';

function App() {
  return (
    <div className="App">
      <UpdatePrompt enabled={process.env.NODE_ENV === 'production'} />
      <header className="App-header">
        <Router>
          <Routes>
            <Route path="/" element={<Signin />} />
            <Route path="/Trainer/signup" element={<Signup />} />
            <Route path="/client/*" element={<Navigate to="/" replace />} />
            <Route path="/dashboard" element={<AuthenticatedDashboard />} />
          </Routes>
        </Router>
      </header>
    </div>
  );
}

export default App;
