import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, PlaybackSettings, UserPreferences, UserRole } from '../types/music';
import {
  DEFAULT_USER_PREFERENCES,
  MOCK_USER_ACCOUNTS,
  type MockUserAccount,
} from '../services/mockUsers';
import { useToast } from './ToastContext';

const SESSION_KEY = 'my_music_auth_user_id';
const ACCOUNTS_KEY = 'my_music_accounts_v2';

export interface AdminCreateUserInput {
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
  accentColor?: string;
}

export interface UpdateProfileInput {
  displayName?: string;
  bio?: string;
  avatarColor?: string;
  avatarUrl?: string | null;
}

interface AuthContextValue {
  accounts: AuthUser[];
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (username: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  updateProfile: (input: UpdateProfileInput) => void;
  updatePreferences: (partial: Partial<UserPreferences>) => void;
  updateUserPlaybackSettings: (partial: Partial<PlaybackSettings>) => void;
  // Admin-only account provisioning
  adminCreateUser: (input: AdminCreateUserInput) => { ok: boolean; error?: string };
  adminDeleteUser: (userId: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toPublicUser(account: MockUserAccount): AuthUser {
  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    bio: account.bio,
    role: account.role,
    avatarColor: account.avatarColor,
    avatarUrl: account.avatarUrl,
    description: account.description,
    preferences: account.preferences,
  };
}

function loadAccounts(): MockUserAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return MOCK_USER_ACCOUNTS;
    const parsed = JSON.parse(raw) as MockUserAccount[];
    if (!Array.isArray(parsed) || parsed.length === 0) return MOCK_USER_ACCOUNTS;
    return parsed;
  } catch {
    return MOCK_USER_ACCOUNTS;
  }
}

function saveAccounts(accounts: MockUserAccount[]) {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState<MockUserAccount[]>(loadAccounts);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });

  const currentAccount = accounts.find((a) => a.id === currentUserId) ?? null;
  const currentUser = currentAccount ? toPublicUser(currentAccount) : null;
  const isAdmin = currentUser?.role === 'admin';

  // Apply the logged-in user's personalized accent color dynamically
  useEffect(() => {
    const accent = currentUser?.preferences.accentColor ?? '#1DB954';
    document.documentElement.style.setProperty('--user-accent', accent);
  }, [currentUser?.preferences.accentColor]);

  const login = useCallback(
    (username: string, password: string): { ok: boolean; error?: string } => {
      const normalized = username.trim().toLowerCase();
      const found = accounts.find(
        (u) => u.username.toLowerCase() === normalized && u.password === password
      );

      if (!found) {
        return {
          ok: false,
          error: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
        };
      }

      setCurrentUserId(found.id);
      try {
        window.localStorage.setItem(SESSION_KEY, found.id);
      } catch {
        // Ignore storage errors
      }

      showToast({
        type: 'success',
        title: `Xin chào, ${found.displayName}!`,
        message:
          found.role === 'admin'
            ? 'Đã nạp không gian cá nhân & quyền Quản trị viên (Admin).'
            : 'Đã nạp không gian nghe nhạc cá nhân của bạn.',
      });

      return { ok: true };
    },
    [accounts, showToast]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    showToast({
      type: 'info',
      title: 'Đã đăng xuất',
      message: 'Dữ liệu cá nhân của bạn đã được lưu riêng cho lần đăng nhập sau.',
    });
  }, [showToast]);

  const adminCreateUser = useCallback(
    (input: AdminCreateUserInput): { ok: boolean; error?: string } => {
      if (!isAdmin) {
        return { ok: false, error: 'Chỉ Admin mới có quyền cấp tài khoản.' };
      }

      const username = input.username.trim().toLowerCase();
      const displayName = input.displayName.trim();
      const password = input.password;

      if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
        return {
          ok: false,
          error: 'Tên đăng nhập gồm 3–24 ký tự (chữ thường, số, _, ., -).',
        };
      }
      if (!displayName) {
        return { ok: false, error: 'Vui lòng nhập tên hiển thị.' };
      }
      if (password.length < 4) {
        return { ok: false, error: 'Mật khẩu tối thiểu 4 ký tự.' };
      }
      if (accounts.some((a) => a.username.toLowerCase() === username)) {
        return { ok: false, error: 'Tên đăng nhập này đã tồn tại.' };
      }

      const accent = input.accentColor ?? '#1DB954';
      const newAccount: MockUserAccount = {
        id: `user-${Date.now()}`,
        username,
        password,
        displayName,
        bio:
          input.role === 'admin'
            ? 'Quản trị viên hệ thống My Music'
            : 'Không gian nghe nhạc cá nhân',
        role: input.role,
        avatarColor: accent,
        description:
          input.role === 'admin'
            ? 'Tài khoản Quản trị viên do Admin cấp.'
            : 'Tài khoản người dùng độc lập do Admin cấp.',
        preferences: {
          ...DEFAULT_USER_PREFERENCES,
          accentColor: accent,
          playbackSettings: { ...DEFAULT_USER_PREFERENCES.playbackSettings },
        },
      };

      const nextAccounts = [...accounts, newAccount];
      setAccounts(nextAccounts);
      saveAccounts(nextAccounts);

      showToast({
        type: 'success',
        title: `Đã cấp tài khoản "@${username}"`,
        message: `${displayName} (${input.role === 'admin' ? 'Admin' : 'Người dùng'}) đã sẵn sàng đăng nhập.`,
      });

      return { ok: true };
    },
    [accounts, isAdmin, showToast]
  );

  const adminDeleteUser = useCallback(
    (userId: string) => {
      if (!isAdmin) return;
      if (userId === currentUserId) {
        showToast({
          type: 'warning',
          title: 'Không thể tự xóa tài khoản đang đăng nhập',
        });
        return;
      }
      const target = accounts.find((a) => a.id === userId);
      const next = accounts.filter((a) => a.id !== userId);
      setAccounts(next);
      saveAccounts(next);
      showToast({
        type: 'info',
        title: `Đã xóa tài khoản "@${target?.username ?? ''}"`,
        message: 'Tài khoản đã bị thu hồi quyền truy cập.',
      });
    },
    [accounts, currentUserId, isAdmin, showToast]
  );

  const updateProfile = useCallback(
    (input: UpdateProfileInput) => {
      if (!currentUserId) return;
      setAccounts((prev) => {
        const next = prev.map((acc) =>
          acc.id === currentUserId
            ? {
                ...acc,
                displayName:
                  input.displayName !== undefined
                    ? input.displayName.trim() || acc.displayName
                    : acc.displayName,
                bio: input.bio !== undefined ? input.bio.trim() : acc.bio,
                avatarColor: input.avatarColor ?? acc.avatarColor,
                avatarUrl:
                  input.avatarUrl === null
                    ? undefined
                    : input.avatarUrl !== undefined
                      ? input.avatarUrl
                      : acc.avatarUrl,
              }
            : acc
        );
        saveAccounts(next);
        return next;
      });
      showToast({
        type: 'success',
        title: 'Đã lưu hồ sơ cá nhân',
        message: 'Tùy chỉnh chỉ áp dụng riêng cho tài khoản của bạn.',
      });
    },
    [currentUserId, showToast]
  );

  const updatePreferences = useCallback(
    (partial: Partial<UserPreferences>) => {
      if (!currentUserId) return;
      setAccounts((prev) => {
        const next = prev.map((acc) =>
          acc.id === currentUserId
            ? {
                ...acc,
                preferences: {
                  ...acc.preferences,
                  ...partial,
                },
              }
            : acc
        );
        saveAccounts(next);
        return next;
      });
    },
    [currentUserId]
  );

  const updateUserPlaybackSettings = useCallback(
    (partial: Partial<PlaybackSettings>) => {
      if (!currentUserId) return;
      setAccounts((prev) => {
        const next = prev.map((acc) =>
          acc.id === currentUserId
            ? {
                ...acc,
                preferences: {
                  ...acc.preferences,
                  playbackSettings: {
                    ...acc.preferences.playbackSettings,
                    ...partial,
                  },
                },
              }
            : acc
        );
        saveAccounts(next);
        return next;
      });
    },
    [currentUserId]
  );

  return (
    <AuthContext.Provider
      value={{
        accounts: accounts.map(toPublicUser),
        currentUser,
        isAuthenticated: Boolean(currentUser),
        isAdmin,
        login,
        logout,
        updateProfile,
        updatePreferences,
        updateUserPlaybackSettings,
        adminCreateUser,
        adminDeleteUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
