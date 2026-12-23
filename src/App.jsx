import { MotionConfig } from 'framer-motion';
import { Toaster } from "@/components/ui/sonner"
import { UploadProvider } from "@/lib/uploadContext"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import Onboarding from '@/components/Onboarding';
import { InviteCatcher } from '@/components/InviteDialog';
import Sky from '@/components/Sky';
import { TribeLogo } from '@/components/TribeLogo';
import { Button } from '@/components/ui/button';
import TourOverlay from "@/components/TourOverlay";
import { useEffect, Component, useState } from 'react';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Layout from './components/Layout';
import Today from './pages/Today';
import Workouts from './pages/Workouts';
import Nutrition from './pages/Nutrition';
import Learn from './pages/Learn';
import Tribe from './pages/Tribe';
import Profile from './pages/Profile';

// Full-screen message, or the plain sunrise while the app starts
function Splash({ title, text, action, onAction }) {
  return (
    <div className="fixed inset-0 flex flex-col bg-sea text-bone">
      <div className="relative h-[60dvh] flex-shrink-0 overflow-hidden bg-primary">
        <Sky progress={0.35} sunX={0.5} horizon={0.3} className="absolute inset-0" />
        <TribeLogo className="absolute inset-x-0 top-[22%] justify-center text-[72px]" boltClassName="text-sun" />
      </div>
      {title && (
        <div className="mx-auto max-w-sm px-6 pt-4 text-center">
          <h1 className="font-title text-[26px] leading-tight">{title}</h1>
          <p className="mt-1.5 text-base text-bone/80">{text}</p>
          <Button variant="sun" size="lg" className="mt-6" onClick={onAction}>{action}</Button>
        </div>
      )}
    </div>
  );
}

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) { console.error('App error:', error, info); }
  render() {
    if (this.state.hasError) {
      return <Splash title="Something broke" text="Your saved workouts and meals are safe." action="Reload the app" onAction={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, authChecked, isAuthenticated, onboardingDone, profileStatus } = useAuth();
  const [showTour, setShowTour] = useState(false);
  const { pathname } = useLocation();

  // The tour points at things on Today, so it waits until that is on screen
  const onToday = isAuthenticated && onboardingDone && pathname === "/";
  useEffect(() => {
    if (onToday && !localStorage.getItem("tribe_tour_done")) setShowTour(true);
  }, [onToday]);

  if (isLoadingAuth || !authChecked) return <Splash />;
  if (isAuthenticated && profileStatus === "loading") return <Splash />;
  if (isAuthenticated && profileStatus === "error") {
    return <Splash title="Can't connect" text="Check your internet and try again." action="Try again" onAction={() => window.location.reload()} />;
  }

  if (isAuthenticated && !onboardingDone) {
    return <Onboarding />;
  }

  // Someone who just signed up is still on the sign-up address, so send them into the app
  const signedOutOnly = (page) => (isAuthenticated ? <Navigate to="/" replace /> : page);

  return (
    <>
      <Routes>
        <Route path="/login" element={signedOutOnly(<Login />)} />
        <Route path="/register" element={signedOutOnly(<Register />)} />
        <Route path="/forgot-password" element={signedOutOnly(<ForgotPassword />)} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Today />} />
            <Route path="/workouts" element={<Workouts />} />
            <Route path="/nutrition" element={<Nutrition />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/tribe" element={<Tribe />} />
            <Route path="/discover" element={<Navigate to="/tribe" replace />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
        </Route>
        <Route path="*" element={<PageNotFound />} />
      </Routes>
      {showTour && <TourOverlay onDone={() => setShowTour(false)} />}
    </>
  );
};

function App() {
  // OAuth deep link callbacks (Apple/Google) are handled directly inside
  // signInWithApple/signInWithGoogle (src/lib/appleAuth.js), which await
  // the appUrlOpen event themselves while the in-app browser is open.

  return (
    <MotionConfig reducedMotion="user">
    <ErrorBoundary>
        <AuthProvider>
          <QueryClientProvider client={queryClientInstance}>
            <Router>
              <ErrorBoundary>
                <UploadProvider>
                  <AuthenticatedApp />
                  <InviteCatcher />
                  <Toaster />
                </UploadProvider>
              </ErrorBoundary>
            </Router>
          </QueryClientProvider>
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
