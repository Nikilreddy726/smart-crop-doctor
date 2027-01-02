import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import CropChatBot from './components/CropChatBot';
import Home from './pages/Home';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import DiseaseDetection from './pages/DiseaseDetection';
import Weather from './pages/Weather';
import History from './pages/History';
import MandiPrices from './pages/MandiPrices';
import GovernmentSchemes from './pages/GovernmentSchemes';
import Community from './pages/Community';
import FertilizerCalculator from './pages/FertilizerCalculator';
import ProfitTracker from './pages/ProfitTracker';
import AgriShops from './pages/AgriShops';
import Admin from './pages/Admin';
import Profile from './pages/Profile';
import { LanguageProvider } from './services/LanguageContext';
import { AuthProvider } from './services/AuthContext';
import PrivateRoute from './components/PrivateRoute';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);
  return null;
}

function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <Router>
          <ScrollToTop />
          <Routes>
            {/* Public Layout Routes */}
            <Route
              element={
                <div className="min-h-screen bg-slate-50">
                  <Navbar />
                  <main className="container mx-auto px-4 py-8 mt-24">
                    <Outlet />
                  </main>
                </div>
              }
            >
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
            </Route>

            {/* Protected Routes */}
            <Route element={<PrivateRoute />}>
              <Route
                element={
                  <div className="min-h-screen bg-slate-50">
                    <Navbar />
                    <main className="container mx-auto px-4 py-8 mt-24">
                      <Outlet />
                    </main>
                    <CropChatBot />
                  </div>
                }
              >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/detect" element={<DiseaseDetection />} />
                <Route path="/weather" element={<Weather />} />
                <Route path="/history" element={<History />} />
                <Route path="/mandi" element={<MandiPrices />} />
                <Route path="/schemes" element={<GovernmentSchemes />} />
                <Route path="/community" element={<Community />} />
                <Route path="/fertilizer" element={<FertilizerCalculator />} />
                <Route path="/profit" element={<ProfitTracker />} />
                <Route path="/shops" element={<AgriShops />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/admin" element={<Admin />} />
              </Route>
            </Route>
          </Routes>
        </Router>
      </LanguageProvider>
    </AuthProvider>
  );
}

export default App;
