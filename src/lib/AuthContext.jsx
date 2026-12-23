import React, { createContext, useState, useContext, useEffect } from 'react';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '@/api/supabaseClient';
import { getIsPremium, initRevenueCat } from '@/lib/revenueCat';
import { clearCopies, sync } from '@/lib/offline';
import { stopPush } from '@/lib/push';
import { queryClientInstance } from '@/lib/query-client';

// The signed-in account as last seen, so the app opens at once and without internet
const ACCOUNT_KEY = 'tribe_account';
const loadAccount = () => {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)); } catch { return null; }
};

// Email, weight and location are private, so your own profile has its own way in
const myProfile = () => supabase.rpc('my_profile', {}, { get: true }).single();

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [remembered] = useState(loadAccount);
  const [user, setUser] = useState(remembered?.user || null);
  const [profile, setProfile] = useState(remembered?.profile || null);
  const [profileStatus, setProfileStatus] = useState(remembered ? 'ready' : 'loading'); // loading, ready or error
  const [isAuthenticated, setIsAuthenticated] = useState(!!remembered);
  const [isLoadingAuth, setIsLoadingAuth] = useState(!remembered);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(!!remembered);
  const [appPublicSettings] = useState({});
  const [isPremium, setIsPremium] = useState(!!remembered?.isPremium);
  const [paysForPro, setPaysForPro] = useState(false); // false when Pro was given by an admin

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (session?.user) {
        setUser(session.user);
        setIsAuthenticated(true);
        fetchProfile(session.user.id);
        sync();
      } else if (!isAuthRetryableFetchError(error)) {
        forgetAccount(); // signed out, not just offline
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setUser(session.user);
        setIsAuthenticated(true);
        fetchProfile(session.user.id);
      } else if (event === 'INITIAL_SESSION') {
        return; // also sent when the sign-in can't be renewed offline; getSession above tells which
      } else {
        forgetAccount();
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Keep the copy on the phone up to date
  useEffect(() => {
    if (!user?.id || profileStatus !== 'ready' || !profile) return;
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ user: { id: user.id, email: user.email }, profile, isPremium }));
    } catch { /* storage full: the app then needs internet to open */ }
  }, [user, profile, profileStatus, isPremium]);

  const forgetAccount = () => {
    localStorage.removeItem(ACCOUNT_KEY);
    clearCopies();
    queryClientInstance.clear();
    setUser(null);
    setProfile(null);
    setProfileStatus('loading');
    setIsAuthenticated(false);
    setIsPremium(false);
    setPaysForPro(false);
  };

  const fetchProfile = async (userId) => {
    const { data, error } = await myProfile();
    if (data) setProfile(data);
    // PGRST116 means no profile yet: a new account, which goes on to onboarding.
    // A failed refresh never replaces a profile that already loaded.
    if (data || error?.code === 'PGRST116') setProfileStatus('ready');
    else setProfileStatus((status) => (status === 'ready' ? status : 'error'));
    await initRevenueCat(userId);
    const rcPremium = await getIsPremium();
    setPaysForPro(rcPremium);
    // Offline, neither source can say that Pro has ended
    if (data || rcPremium) setIsPremium(rcPremium || !!data?.is_premium);
  };

  const refreshProfile = async () => {
    if (user?.id) await fetchProfile(user.id);
  };

  const refreshPremium = async () => {
    // Check RevenueCat first, fall back to Supabase is_premium field (for admin-granted pro)
    const rcPremium = await getIsPremium();
    setPaysForPro(rcPremium);
    if (rcPremium) {
      setIsPremium(true);
      return true;
    }
    if (user?.id) {
      const { data } = await myProfile();
      const premium = !!data?.is_premium;
      setIsPremium(premium);
      return premium;
    }
    setIsPremium(false);
    return false;
  };

  const logout = async () => {
    await stopPush();
    await supabase.auth.signOut();
    forgetAccount();
  };

  const deleteAccount = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not signed in");
    const { error } = await supabase.functions.invoke('delete-account', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (error) throw error;
    await supabase.auth.signOut();
    forgetAccount();
  };

  const navigateToLogin = () => { window.location.href = '/login'; };

  const updateProfile = async (updates) => {
    if (!user) return;
    const { error } = await supabase.from('profiles').update(updates).eq('id', user.id);
    if (error) return { error };
    const { data } = await myProfile();
    setProfile((old) => data || { ...old, ...updates });
    return { data, error: null };
  };

  const checkUserAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      setUser(session.user);
      setIsAuthenticated(true);
      await fetchProfile(session.user.id);
    }
    setAuthChecked(true);
    setIsLoadingAuth(false);
  };

  const checkAppState = async () => { await checkUserAuth(); };

  const mergedUser = user ? { ...user, ...(profile || {}), email: user.email, id: user.id } : null;
  const onboardingDone = !!(profile?.onboarding_done);

  return (
    <AuthContext.Provider value={{
      user: mergedUser,
      isPremium,
      onboardingDone,
      profileStatus,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      appPublicSettings,
      authChecked,
      logout,
      deleteAccount,
      navigateToLogin,
      checkUserAuth,
      checkAppState,
      updateProfile,
      refreshProfile,
      paysForPro,
      refreshPremium,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
