import { create } from 'zustand';
import { authApi, profileApi } from '../services/api';

interface User {
  id: string;
  email: string;
  fullName: string;
  notificationEmail?: string;
  settings: any;
}

interface AppState {
  user: User | null;
  profile: any | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  setUser: (user: User | null) => void;
  setProfile: (profile: any) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
  loadProfile: () => Promise<void>;
}

export const useStore = create<AppState>((set, get) => ({
  user: null,
  profile: null,
  isAuthenticated: !!localStorage.getItem('token'),
  isLoading: false,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setProfile: (profile) => set({ profile }),

  login: async (email, password) => {
    const { data } = await authApi.login({ email, password });
    localStorage.setItem('token', data.token);
    set({ user: data.user, isAuthenticated: true });
  },

  register: async (email, password, fullName) => {
    const { data } = await authApi.register({ email, password, fullName });
    localStorage.setItem('token', data.token);
    set({ user: data.user, isAuthenticated: true });
  },

  logout: () => {
    localStorage.removeItem('token');
    set({ user: null, profile: null, isAuthenticated: false });
  },

  loadUser: async () => {
    try {
      set({ isLoading: true });
      const { data } = await authApi.getMe();
      set({ user: data.user, isAuthenticated: true });
    } catch {
      set({ user: null, isAuthenticated: false });
      localStorage.removeItem('token');
    } finally {
      set({ isLoading: false });
    }
  },

  loadProfile: async () => {
    try {
      const { data } = await profileApi.get();
      set({ profile: data.profile });
    } catch {
      // No profile yet
    }
  },
}));
