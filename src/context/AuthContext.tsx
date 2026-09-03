import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  UserProfile,
  UserPrivacySettings,
  UserAccountSettings,
  DeviceSession,
  AuthTokens,
  RegisterDto,
  LoginDto,
  UpdateProfileDto,
  UpdatePrivacySettingsDto,
  UpdateAccountSettingsDto,
  ChangePasswordDto,
  DeactivateAccountDto,
  DeleteAccountRequestDto,
  DevicePlatform,
  AuthResponse,
} from '../../packages/shared-types/src/index.ts';
import { AuthController } from '../../apps/api/src/modules/auth/auth.controller.ts';
import { UsersController } from '../../apps/api/src/modules/users/users.controller.ts';

export interface AuthContextType {
  user: UserProfile | null;
  session: DeviceSession | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  activeSessions: DeviceSession[];
  login: (dto: LoginDto) => Promise<{ success: boolean; error?: string; data?: AuthResponse }>;
  register: (dto: RegisterDto) => Promise<{ success: boolean; error?: string; data?: AuthResponse }>;
  logout: (allDevices?: boolean) => Promise<void>;
  updateProfile: (dto: UpdateProfileDto) => Promise<{ success: boolean; error?: string; data?: UserProfile }>;
  updatePrivacy: (dto: UpdatePrivacySettingsDto) => Promise<{ success: boolean; error?: string; data?: UserPrivacySettings }>;
  updateAccountSettings: (dto: UpdateAccountSettingsDto) => Promise<{ success: boolean; error?: string; data?: UserAccountSettings }>;
  changePassword: (dto: ChangePasswordDto) => Promise<{ success: boolean; error?: string; revokedSessionsCount?: number }>;
  deactivateAccount: (dto: DeactivateAccountDto) => Promise<{ success: boolean; error?: string }>;
  deleteAccount: (dto: DeleteAccountRequestDto) => Promise<{ success: boolean; error?: string }>;
  revokeSession: (sessionId: string) => Promise<boolean>;
  revokeAllOtherSessions: () => Promise<{ success: boolean; count: number }>;
  refreshActiveSessions: () => Promise<void>;
  switchDemoAccount: (role: 'user' | 'admin' | 'moderator') => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEYS = {
  USER: 'arewalink_auth_user',
  TOKENS: 'arewalink_auth_tokens',
  SESSION: 'arewalink_auth_session',
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [session, setSession] = useState<DeviceSession | null>(null);
  const [activeSessions, setActiveSessions] = useState<DeviceSession[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const authController = new AuthController();
  const usersController = new UsersController();

  // Load initial credentials from local storage or initialize demo default
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
      const savedTokens = localStorage.getItem(STORAGE_KEYS.TOKENS);
      const savedSession = localStorage.getItem(STORAGE_KEYS.SESSION);

      if (savedUser && savedTokens && savedSession) {
        setUser(JSON.parse(savedUser));
        setTokens(JSON.parse(savedTokens));
        setSession(JSON.parse(savedSession));
      } else {
        // Default initialize with seeded user for seamless interactive experience
        switchDemoAccount('user');
      }
    } catch {
      switchDemoAccount('user');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sync active sessions whenever authenticated user changes
  useEffect(() => {
    if (tokens?.accessToken) {
      refreshActiveSessions();
    } else {
      setActiveSessions([]);
    }
  }, [tokens?.accessToken]);

  const clearError = () => setError(null);

  const saveAuthState = (userProfile: UserProfile, authTokens: AuthTokens, deviceSession: DeviceSession) => {
    setUser(userProfile);
    setTokens(authTokens);
    setSession(deviceSession);
    setError(null);

    try {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userProfile));
      localStorage.setItem(STORAGE_KEYS.TOKENS, JSON.stringify(authTokens));
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(deviceSession));
    } catch {
      // Ignore storage errors in sandboxed contexts
    }
  };

  const clearAuthState = () => {
    setUser(null);
    setTokens(null);
    setSession(null);
    setActiveSessions([]);

    try {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.TOKENS);
      localStorage.removeItem(STORAGE_KEYS.SESSION);
    } catch {
      // Ignore
    }
  };

  const login = async (dto: LoginDto): Promise<{ success: boolean; error?: string; data?: AuthResponse }> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authController.login(dto, '197.210.28.12', navigator.userAgent);
      if (res.success && 'data' in res && res.data) {
        saveAuthState(res.data.user, res.data.tokens, res.data.session);
        return { success: true, data: res.data };
      } else if (!res.success && 'error' in res) {
        const errorMsg = res.error?.message || 'Login failed. Please check your credentials.';
        setError(errorMsg);
        return { success: false, error: errorMsg };
      }
      return { success: false, error: 'Unexpected login response' };
    } catch (err: any) {
      const msg = err.message || 'A network error occurred during login.';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (dto: RegisterDto): Promise<{ success: boolean; error?: string; data?: AuthResponse }> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await authController.register(dto, '197.210.28.12', navigator.userAgent);
      if (res.success && 'data' in res && res.data) {
        saveAuthState(res.data.user, res.data.tokens, res.data.session);
        return { success: true, data: res.data };
      } else if (!res.success && 'error' in res) {
        const errorMsg = res.error?.message || 'Registration failed.';
        setError(errorMsg);
        return { success: false, error: errorMsg };
      }
      return { success: false, error: 'Unexpected registration response' };
    } catch (err: any) {
      const msg = err.message || 'A network error occurred during registration.';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (allDevices: boolean = false) => {
    setIsLoading(true);
    try {
      if (tokens?.accessToken) {
        await authController.logout(`Bearer ${tokens.accessToken}`, {
          allDevices,
          refreshToken: tokens.refreshToken,
        });
      }
    } finally {
      clearAuthState();
      setIsLoading(false);
    }
  };

  const updateProfile = async (dto: UpdateProfileDto): Promise<{ success: boolean; error?: string; data?: UserProfile }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.updateMe(`Bearer ${tokens.accessToken}`, dto);
      if (res.success && 'data' in res && res.data) {
        setUser(res.data);
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.data));
        return { success: true, data: res.data };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to update profile' };
      }
      return { success: false, error: 'Unknown update error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error updating profile' };
    }
  };

  const updatePrivacy = async (dto: UpdatePrivacySettingsDto): Promise<{ success: boolean; error?: string; data?: UserPrivacySettings }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.updatePrivacy(`Bearer ${tokens.accessToken}`, dto);
      if (res.success && 'data' in res && res.data) {
        if (user) {
          const updatedUser: UserProfile = {
            ...user,
            privacy: res.data,
          };
          setUser(updatedUser);
          localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedUser));
        }
        return { success: true, data: res.data };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to update privacy settings' };
      }
      return { success: false, error: 'Unknown update error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error updating privacy' };
    }
  };

  const updateAccountSettings = async (dto: UpdateAccountSettingsDto): Promise<{ success: boolean; error?: string; data?: UserAccountSettings }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.updateSettings(`Bearer ${tokens.accessToken}`, dto);
      if (res.success && 'data' in res && res.data) {
        if (user) {
          const updatedUser: UserProfile = {
            ...user,
            settings: res.data,
          };
          setUser(updatedUser);
          localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedUser));
        }
        return { success: true, data: res.data };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to update settings' };
      }
      return { success: false, error: 'Unknown update error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error updating settings' };
    }
  };

  const changePassword = async (dto: ChangePasswordDto): Promise<{ success: boolean; error?: string; revokedSessionsCount?: number }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.changePassword(`Bearer ${tokens.accessToken}`, dto);
      if (res.success && 'data' in res && res.data) {
        await refreshActiveSessions();
        return { success: true, revokedSessionsCount: res.data.revokedSessionsCount };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to change password' };
      }
      return { success: false, error: 'Unknown password update error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error updating password' };
    }
  };

  const deactivateAccount = async (dto: DeactivateAccountDto): Promise<{ success: boolean; error?: string }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.deactivate(`Bearer ${tokens.accessToken}`, dto);
      if (res.success) {
        clearAuthState();
        return { success: true };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to deactivate account' };
      }
      return { success: false, error: 'Unknown deactivation error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error during deactivation' };
    }
  };

  const deleteAccount = async (dto: DeleteAccountRequestDto): Promise<{ success: boolean; error?: string }> => {
    if (!tokens?.accessToken) {
      return { success: false, error: 'Unauthenticated' };
    }

    try {
      const res = await usersController.deleteRequest(`Bearer ${tokens.accessToken}`, dto);
      if (res.success) {
        clearAuthState();
        return { success: true };
      } else if (!res.success && 'error' in res) {
        return { success: false, error: res.error?.message || 'Failed to request account deletion' };
      }
      return { success: false, error: 'Unknown deletion request error' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error during deletion request' };
    }
  };

  const refreshActiveSessions = async () => {
    if (!tokens?.accessToken) return;
    try {
      const res = await authController.getSessions(`Bearer ${tokens.accessToken}`);
      if (res.success && res.data) {
        setActiveSessions(res.data);
      }
    } catch {
      // Ignore background session fetch errors
    }
  };

  const revokeSession = async (sessionIdToRevoke: string): Promise<boolean> => {
    if (!tokens?.accessToken) return false;
    try {
      const res = await authController.revokeSession(`Bearer ${tokens.accessToken}`, sessionIdToRevoke);
      if (res.success) {
        if (session?.id === sessionIdToRevoke) {
          clearAuthState();
        } else {
          await refreshActiveSessions();
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const revokeAllOtherSessions = async (): Promise<{ success: boolean; count: number }> => {
    if (!tokens?.accessToken || !session) return { success: false, count: 0 };
    try {
      let count = 0;
      for (const s of activeSessions) {
        if (s.id !== session.id) {
          const ok = await revokeSession(s.id);
          if (ok) count++;
        }
      }
      await refreshActiveSessions();
      return { success: true, count };
    } catch {
      return { success: false, count: 0 };
    }
  };

  const switchDemoAccount = async (role: 'user' | 'admin' | 'moderator') => {
    setIsLoading(true);
    try {
      let identifier = '+2348012345678';
      let password = 'ArewaPass2026!';
      let deviceName = 'Chrome on macOS (Web)';
      let platform = DevicePlatform.WEB;

      if (role === 'admin') {
        identifier = '+2348023456789';
        password = 'AdminSecure2026#';
        deviceName = 'Admin Workstation (Kano NOC)';
        platform = DevicePlatform.DESKTOP;
      } else if (role === 'moderator') {
        identifier = '+2348034567890';
        password = 'ModSafe2026!';
        deviceName = 'Tecno Camon 20 (Mobile)';
        platform = DevicePlatform.ANDROID;
      }

      const res = await authController.login(
        {
          identifier,
          password,
          deviceName,
          platform,
        },
        '197.210.28.12',
        navigator.userAgent
      );

      if (res.success && res.data) {
        saveAuthState(res.data.user, res.data.tokens, res.data.session);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        tokens,
        isAuthenticated: !!user && !!tokens,
        isLoading,
        error,
        activeSessions,
        login,
        register,
        logout,
        updateProfile,
        updatePrivacy,
        updateAccountSettings,
        changePassword,
        deactivateAccount,
        deleteAccount,
        revokeSession,
        revokeAllOtherSessions,
        refreshActiveSessions,
        switchDemoAccount,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

