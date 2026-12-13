import React, { createContext, useContext, useState, useEffect } from "react";
import api from "../api/axios";
import { getStored, setStored, STORAGE_KEYS } from "../utils/mockStorage";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = getStored(STORAGE_KEYS.USER, null);
    const storedProfile = getStored(STORAGE_KEYS.PROFILE, null);
    const storedWallet = getStored(STORAGE_KEYS.WALLET, null);
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);

    if (token && !token.startsWith("mock-jwt-token-")) {
      if (storedUser) setUser(storedUser);
      if (storedProfile) setProfile(storedProfile);
      if (storedWallet) setWallet(storedWallet);

      api
        .get("/auth/me")
        .then((res) => {
          const payload = res?.data;
          if (payload?.user) {
            setStored(STORAGE_KEYS.USER, payload.user);
            setUser(payload.user);
          }
          if (payload?.profile) {
            setStored(STORAGE_KEYS.PROFILE, payload.profile);
            setProfile(payload.profile);
          }
          if (payload?.wallet) {
            setStored(STORAGE_KEYS.WALLET, payload.wallet);
            setWallet(payload.wallet);
          }
        })
        .catch(() => {
          // If token is invalid/expired, keep or clear cleanly
        })
        .finally(() => setLoading(false));
    } else {
      // Do NOT auto-login fake demo data
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.PROFILE);
      localStorage.removeItem(STORAGE_KEYS.WALLET);
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      setLoading(false);
    }
  }, []);

  const persistAuthSession = (payload) => {
    if (payload?.user) {
      setStored(STORAGE_KEYS.USER, payload.user);
      setUser(payload.user);
    }
    if (payload?.profile) {
      setStored(STORAGE_KEYS.PROFILE, payload.profile);
      setProfile(payload.profile);
    }
    if (payload?.wallet) {
      setStored(STORAGE_KEYS.WALLET, payload.wallet);
      setWallet(payload.wallet);
    }
    if (payload?.accessToken) {
      localStorage.setItem(STORAGE_KEYS.TOKEN, payload.accessToken);
    }
  };

  const login = async (loginId, password) => {
    const res = await api.post("/auth/login", {
      email: loginId,
      identifier: loginId,
      password
    });
    const payload = res?.data;
    persistAuthSession(payload);
    return { user: payload.user, profile: payload.profile };
  };

  const register = async (formData) => {
    const res = await api.post("/auth/register", {
      email: formData.email,
      username: formData.username,
      password: formData.password,
      role: formData.role || "CLIENT",
      firstName: formData.firstName,
      lastName: formData.lastName,
      phone: formData.phone,
      age: Number(formData.age) || 24,
      dob: formData.dob || "",
      gender: formData.gender || "FEMALE",
      state: formData.state || "",
      city: formData.city || "Delhi NCR",
      area: formData.area || "Connaught Place",
      bio: formData.bio,
      occupation: formData.occupation,
      hourlyRate: formData.hourlyRate ? Number(formData.hourlyRate) : 0,
      interests: formData.interests,
      photos: formData.photos,
      isAdultConfirmed: formData.isAdultConfirmed ?? true
    });
    const payload = res?.data;
    persistAuthSession(payload);
    return { user: payload.user, profile: payload.profile };
  };

  const logout = () => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      api.post("/auth/logout").catch(() => {});
    }
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.PROFILE);
    localStorage.removeItem(STORAGE_KEYS.WALLET);
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    setUser(null);
    setProfile(null);
    setWallet(null);
  };

  const updateProfileState = async (updatedProfile) => {
    const merged = { ...profile, ...updatedProfile };
    setStored(STORAGE_KEYS.PROFILE, merged);
    setProfile(merged);

    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      const res = await api.patch("/auth/me", updatedProfile);
      const payload = res?.data;
      if (payload?.profile) {
        setStored(STORAGE_KEYS.PROFILE, payload.profile);
        setProfile(payload.profile);
      }
      if (payload?.user) {
        setStored(STORAGE_KEYS.USER, payload.user);
        setUser(payload.user);
      }
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      wallet,
      loading,
      login,
      register,
      logout,
      updateProfileState,
      isAuthenticated: !!user
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
