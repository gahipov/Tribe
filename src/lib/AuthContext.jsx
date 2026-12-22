import React, { createContext, useState, useContext, useEffect } from 'react';
import { supabase } from '@/api/supabaseClient';
import { getIsPremium, initRevenueCat } from '@/lib/revenueCat';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState('loading'); // loading, ready or error
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [appPublicSettings] = useState({});
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user);
        setIsAuthenticated(true);
        fetchProfile(session.user.id);
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(session.user);
        setIsAuthenticated(true);
        fetchProfile(session.user.id);
      } else {
        setUser(null);
        setProfile(null);
        setProfileStatus('loading');
        setIsAuthenticated(false);
      }
      setIsLoadingAuth(false);
      setAuthChecked(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async (userId) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) setProfile(data);
    // PGRST116 means no profile yet: a new account, which goes on to onboarding.
    // A failed refresh never replaces a profile that already loaded.
    if (data || error?.code === 'PGRST116') setProfileStatus('ready');
    else setProfileStatus((status) => (status === 'ready' ? status : 'error'));
    await initRevenueCat(userId);
    const rcPremium = await getIsPremium();
    setIsPremium(rcPremium || !!data?.is_premium);
  };

  const refreshProfile = async () => {
    if (user?.id) await fetchProfile(user.id);
  };

  const refreshPremium = async () => {
    // Check RevenueCat first, fall back to Supabase is_premium field (for admin-granted pro)
    const rcPremium = await getIsPremium();
    if (rcPremium) {
      setIsPremium(true);
      return true;
    }
    if (user?.id) {
      const { data } = await supabase.from("profiles").select("is_premium").eq("id", user.id).single();
      const premium = !!data?.is_premium;
      setIsPremium(premium);
      return premium;
    }
    setIsPremium(false);
    return false;
  };

  // RC-only check — used after restorePurchases so DB is_premium can't cause false positives
  const refreshPremiumRC = async () => {
    const rcPremium = await getIsPremium();
    setIsPremium(rcPremium);
    return rcPremium;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setIsAuthenticated(false);
  };

  const deleteAccount = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not signed in");
    const { error } = await supabase.functions.invoke('delete-account', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (error) throw error;
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setIsAuthenticated(false);
  };

  const navigateToLogin = () => { window.location.href = '/login'; };

  const updateProfile = async (updates) => {
    if (!user) return;
    const { data, error } = await supabase.from('profiles').update(updates).eq('id', user.id).select().single();
    if (!error && data) setProfile(data);
    return { data, error };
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
      refreshPremium,
      refreshPremiumRC,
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
