import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, PlaybackSettings, UserPreferences, UserRole, UserStatus } from '../types/music';
import { DEFAULT_USER_PREFERENCES } from '../services/mockUsers';
import { ApiError, apiRequest, setCsrfToken } from '../services/api';
import { useToast } from './ToastContext';

interface ServerUserDto {
  id: string;
  username: string;
  email: string;
  displayName: string;
  bio: string;
  avatar: string | null;
  avatarColor: string;
  accentColor: string;
  compactMode: boolean;
  playbackSettings: Partial<PlaybackSettings> | null;
  role: 'ADMIN' | 'MEMBER';
  status: UserStatus;
}

function mapServerUser(dto: ServerUserDto): AuthUser {
  const role: UserRole = dto.role === 'ADMIN' ? 'admin' : 'user';
  return {
    id: dto.id,
    username: dto.username,
    email: dto.email,
    displayName: dto.displayName,
    bio: dto.bio ?? '',
    role,
    status: dto.status,
    avatarColor: dto.avatarColor || '#1DB954',
    avatarUrl: dto.avatar ?? undefined,
    description:
      role === 'admin' ? 'Quản trị viên hệ thống My Music.' : 'Thành viên được cấp quyền.',
    preferences: {
      accentColor: dto.accentColor || '#1DB954',
      compactMode: Boolean(dto.compactMode),
      playbackSettings: {
        ...DEFAULT_USER_PREFERENCES.playbackSettings,
        ...(dto.playbackSettings ?? {}),
      },
    },
  };
}

export interface AdminCreateUserInput {
  username: string;
  email: string;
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
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  mfaRequired: boolean;
  login: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; mfaRequired?: boolean; error?: string }>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshUsers: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  updatePreferences: (partial: Partial<UserPreferences>) => Promise<void>;
  updateUserPlaybackSettings: (partial: Partial<PlaybackSettings>) => Promise<void>;
  // Admin-only account management
  adminCreateUser: (input: AdminCreateUserInput) => Promise<{ ok: boolean; error?: string }>;
  adminUpdateUserRole: (userId: string, role: UserRole) => Promise<void>;
  adminUpdateUserStatus: (userId: string, status: UserStatus) => Promise<void>;
  adminDeleteUser: (userId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [accounts, setAccounts] = useState<AuthUser[]>([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  // Apply the logged-in user's personalized accent color dynamically
  useEffect(() => {
    const accent = currentUser?.preferences.accentColor ?? '#1DB954';
    document.documentElement.style.setProperty('--user-accent', accent);
  }, [currentUser?.preferences.accentColor]);

  const refreshUsers = useCallback(async () => {
    try {
      const list = await apiRequest<ServerUserDto[]>('/users');
      setAccounts(list.map(mapServerUser));
    } catch {
      // Ignore for non-admin users
    }
  }, []);

  // Restore active HttpOnly Cookie session on boot
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{
          user: ServerUserDto | null;
          mfaRequired?: boolean;
          csrfToken: string;
        }>('/auth/me', {
          skipAuthExpiredEvent: true,
        });
        if (!active) return;
        setCsrfToken(res.csrfToken);
        if (res.mfaRequired || !res.user) {
          setMfaRequired(Boolean(res.mfaRequired));
          setCurrentUser(null);
        } else {
          setMfaRequired(false);
          setCurrentUser(mapServerUser(res.user));
        }
      } catch {
        if (!active) return;
        setCsrfToken(null);
        setMfaRequired(false);
        setCurrentUser(null);
      } finally {
        if (active) setIsAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Load admin user list when admin logs in
  useEffect(() => {
    if (isAdmin) {
      void refreshUsers();
    } else {
      setAccounts([]);
    }
  }, [isAdmin, refreshUsers]);

  // Handle expired sessions globally
  useEffect(() => {
    const onExpired = () => {
      setCsrfToken(null);
      setCurrentUser(null);
      setAccounts([]);
      showToast({
        type: 'warning',
        title: 'Phiên đăng nhập đã hết hạn',
        message: 'Vui lòng đăng nhập lại để tiếp tục.',
      });
    };
    window.addEventListener('mymusic:session-expired', onExpired);
    return () => window.removeEventListener('mymusic:session-expired', onExpired);
  }, [showToast]);

  const login = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ ok: boolean; mfaRequired?: boolean; error?: string }> => {
      try {
        const res = await apiRequest<{
          user: ServerUserDto | null;
          mfaRequired?: boolean;
          csrfToken: string;
        }>('/auth/login', {
          method: 'POST',
          body: { username, password },
          skipAuthExpiredEvent: true,
        });
        setCsrfToken(res.csrfToken);
        if (res.mfaRequired || !res.user) {
          setMfaRequired(true);
          setCurrentUser(null);
          return { ok: true, mfaRequired: true };
        }
        setMfaRequired(false);
        const mapped = mapServerUser(res.user);
        setCurrentUser(mapped);

        showToast({
          type: 'success',
          title: `Xin chào, ${mapped.displayName}!`,
          message:
            mapped.role === 'admin'
              ? 'Đã đăng nhập với quyền Quản trị viên (Admin).'
              : 'Đã kết nối không gian nghe nhạc cá nhân.',
        });
        return { ok: true, mfaRequired: false };
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Không thể kết nối đến máy chủ.';
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const verifyMfa = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await apiRequest<{ user: ServerUserDto; csrfToken: string }>(
          '/auth/mfa/verify',
          {
            method: 'POST',
            body: { code },
            skipAuthExpiredEvent: true,
          }
        );
        setCsrfToken(res.csrfToken);
        setMfaRequired(false);
        const mapped = mapServerUser(res.user);
        setCurrentUser(mapped);
        showToast({
          type: 'success',
          title: `Xin chào, ${mapped.displayName}!`,
          message: 'Đã xác thực hai lớp (MFA) thành công.',
        });
        return { ok: true };
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Mã MFA không chính xác.';
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthExpiredEvent: true });
    } catch {
      // Clear local state regardless
    } finally {
      setCsrfToken(null);
      setMfaRequired(false);
      setCurrentUser(null);
      setAccounts([]);
      showToast({
        type: 'info',
        title: 'Đã đăng xuất',
        message: 'Phiên đăng nhập đã được hủy an toàn trên máy chủ.',
      });
    }
  }, [showToast]);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      try {
        const updated = await apiRequest<ServerUserDto>('/users/me', {
          method: 'PATCH',
          body: {
            ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
            ...(input.bio !== undefined ? { bio: input.bio } : {}),
            ...(input.avatarColor !== undefined ? { avatarColor: input.avatarColor } : {}),
            ...(input.avatarUrl !== undefined ? { avatar: input.avatarUrl } : {}),
          },
        });
        setCurrentUser(mapServerUser(updated));
        showToast({
          type: 'success',
          title: 'Đã lưu hồ sơ cá nhân',
          message: 'Thông tin đã được lưu vào PostgreSQL.',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Lỗi cập nhật hồ sơ',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      try {
        const updated = await apiRequest<ServerUserDto>('/users/me', {
          method: 'PATCH',
          body: {
            ...(partial.accentColor !== undefined ? { accentColor: partial.accentColor } : {}),
            ...(partial.compactMode !== undefined ? { compactMode: partial.compactMode } : {}),
            ...(partial.playbackSettings !== undefined
              ? { playbackSettings: partial.playbackSettings }
              : {}),
          },
        });
        setCurrentUser(mapServerUser(updated));
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể lưu tùy chỉnh',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  const updateUserPlaybackSettings = useCallback(
    async (partial: Partial<PlaybackSettings>) => {
      await updatePreferences({
        playbackSettings: {
          ...(currentUser?.preferences.playbackSettings ??
            DEFAULT_USER_PREFERENCES.playbackSettings),
          ...partial,
        },
      });
    },
    [currentUser?.preferences.playbackSettings, updatePreferences]
  );

  const adminCreateUser = useCallback(
    async (input: AdminCreateUserInput): Promise<{ ok: boolean; error?: string }> => {
      try {
        const created = await apiRequest<ServerUserDto>('/users', {
          method: 'POST',
          body: {
            username: input.username,
            email: input.email,
            password: input.password,
            displayName: input.displayName,
            role: input.role === 'admin' ? 'ADMIN' : 'MEMBER',
            avatarColor: input.accentColor ?? '#1DB954',
            accentColor: input.accentColor ?? '#1DB954',
          },
        });
        const mapped = mapServerUser(created);
        setAccounts((prev) => [mapped, ...prev]);
        showToast({
          type: 'success',
          title: `Đã cấp tài khoản "@${mapped.username}"`,
          message: 'Tài khoản đã được lưu vào PostgreSQL với mật khẩu Argon2id.',
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof ApiError ? err.message : 'Không thể cấp tài khoản.',
        };
      }
    },
    [showToast]
  );

  const adminUpdateUserRole = useCallback(
    async (userId: string, role: UserRole) => {
      try {
        const updated = await apiRequest<ServerUserDto>(`/users/${userId}/role`, {
          method: 'PATCH',
          body: { role: role === 'admin' ? 'ADMIN' : 'MEMBER' },
        });
        const mapped = mapServerUser(updated);
        setAccounts((prev) => prev.map((a) => (a.id === userId ? mapped : a)));
        showToast({
          type: 'success',
          title: `Đã đổi vai trò @${mapped.username}`,
          message: mapped.role === 'admin' ? 'Vai trò mới: Admin' : 'Vai trò mới: Member',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể đổi vai trò',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  const adminUpdateUserStatus = useCallback(
    async (userId: string, status: UserStatus) => {
      try {
        const updated = await apiRequest<ServerUserDto>(`/users/${userId}/status`, {
          method: 'PATCH',
          body: { status },
        });
        const mapped = mapServerUser(updated);
        setAccounts((prev) => prev.map((a) => (a.id === userId ? mapped : a)));
        showToast({
          type: 'info',
          title:
            status === 'DISABLED'
              ? `Đã khóa tài khoản @${mapped.username}`
              : `Đã mở khóa @${mapped.username}`,
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể cập nhật trạng thái',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  const adminDeleteUser = useCallback(
    async (userId: string) => {
      try {
        await apiRequest(`/users/${userId}`, { method: 'DELETE' });
        setAccounts((prev) => prev.filter((a) => a.id !== userId));
        showToast({
          type: 'info',
          title: 'Đã thu hồi tài khoản',
        });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Không thể xóa tài khoản',
          message: err instanceof ApiError ? err.message : 'Vui lòng thử lại.',
        });
      }
    },
    [showToast]
  );

  return (
    <AuthContext.Provider
      value={{
        accounts,
        currentUser,
        isAuthLoading,
        isAuthenticated: Boolean(currentUser),
        isAdmin,
        mfaRequired,
        login,
        verifyMfa,
        logout,
        refreshUsers,
        updateProfile,
        updatePreferences,
        updateUserPlaybackSettings,
        adminCreateUser,
        adminUpdateUserRole,
        adminUpdateUserStatus,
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
