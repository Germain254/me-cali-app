import './App.css';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';

import Signin from './Pages/Signinpage';
import Signup from './Pages/Signuppage';
import AuthenticatedDashboard from './Components/AuthenticatedDashboard';

function App() {
  return (
    <div className="App">
      <header className="App-header">
        <Router>
          <Routes>
            <Route path="/Trainer/signin" element={<Signin />} />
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
