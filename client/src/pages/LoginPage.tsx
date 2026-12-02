import React, { useState } from 'react';
import {
  Music,
  User,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Headphones,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MOCK_USER_ACCOUNTS } from '../services/mockUsers';

export function LoginPage() {
  const { login, verifyMfa, mfaRequired, logout } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }
    setIsSubmitting(true);
    const result = await login(username, password);
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Đăng nhập thất bại.');
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaCode.trim()) {
      setError('Vui lòng nhập mã OTP 6 chữ số hoặc mã khôi phục.');
      return;
    }
    setIsSubmitting(true);
    const result = await verifyMfa(mfaCode.trim());
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Xác thực MFA thất bại.');
    }
  };

  const handleQuickFill = (accUsername: string, accPassword: string) => {
    setUsername(accUsername);
    setPassword(accPassword);
    setError('');
  };

  return (
    <div className="relative h-full w-full overflow-y-auto bg-[#121212] px-4 py-8 text-white">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#1DB954]/15 blur-[120px]" />
      </div>

      <div className="relative z-10 flex min-h-full w-full items-center justify-center">
        <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center">
          <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1DB954] text-black shadow-lg shadow-[#1DB954]/20">
            <Music className="h-7 w-7 stroke-[2.5]" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            My Music
          </h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Đăng nhập bằng tài khoản được Quản trị viên cấp
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-2xl border border-white/10 bg-[#181818] p-6 shadow-2xl">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {mfaRequired ? (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-mfa-code"
                  className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase"
                >
                  Mã xác thực hai lớp (TOTP / Recovery Code)
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1DB954]" />
                  <input
                    id="login-mfa-code"
                    type="text"
                    autoComplete="one-time-code"
                    value={mfaCode}
                    onChange={(e) => {
                      setMfaCode(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Nhập mã 6 số hoặc XXXX-XXXX-XXXX"
                    className="w-full rounded-xl border border-white/10 bg-[#242424] py-2.5 pr-4 pl-10 font-mono text-sm text-white placeholder-[#727272] outline-none transition-colors focus:border-[#1DB954]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#1DB954] py-3 text-sm font-bold text-black shadow-lg transition-colors hover:bg-[#1ed760] disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Đang xác minh...' : 'Xác minh MFA'}</span>
                <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                className="w-full rounded-full border border-white/10 py-2 text-xs font-semibold text-[#B3B3B3] hover:bg-white/5 hover:text-white"
              >
                Hủy và quay lại đăng nhập
              </button>
            </form>
          ) : (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase"
              >
                Tên đăng nhập
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#727272]" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Nhập tên đăng nhập hoặc email"
                  className="w-full rounded-xl border border-white/10 bg-[#242424] py-2.5 pr-4 pl-10 text-sm text-white placeholder-[#727272] outline-none transition-colors focus:border-[#1DB954]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-[#B3B3B3] uppercase"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#727272]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu..."
                  className="w-full rounded-xl border border-white/10 bg-[#242424] py-2.5 pr-11 pl-10 text-sm text-white placeholder-[#727272] outline-none transition-colors focus:border-[#1DB954]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#1DB954] py-3 text-sm font-bold text-black shadow-lg transition-colors hover:bg-[#1ed760] disabled:opacity-50"
            >
              <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng nhập'}</span>
              <ArrowRight className="h-4 w-4 stroke-[2.5]" />
            </button>
          </form>
          )}

          <p className="mt-4 text-center text-[11px] text-[#727272]">
            Chưa có tài khoản? Liên hệ <span className="text-[#B3B3B3]">Quản trị viên (Admin)</span> để được cấp tài khoản.
          </p>
        </div>

        {/* Demo Accounts Box — strictly hidden in production builds */}
        {import.meta.env.DEV && (
        <div className="rounded-2xl border border-white/10 bg-[#181818]/90 p-4">
          <p className="mb-2.5 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase">
            Tài khoản mẫu (Chỉ hiển thị ở môi trường Development)
          </p>
          <div className="space-y-2">
            {MOCK_USER_ACCOUNTS.map((acc) => {
              const isRoleAdmin = acc.role === 'admin';
              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#121212] p-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-black"
                      style={{ backgroundColor: acc.avatarColor }}
                    >
                      {acc.displayName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isRoleAdmin
                              ? 'bg-[#1DB954]/15 text-[#1DB954]'
                              : 'bg-sky-500/15 text-sky-300'
                          }`}
                        >
                          {isRoleAdmin ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <Headphones className="h-3 w-3" />
                          )}
                          {isRoleAdmin ? 'Admin' : 'User'}
                        </span>
                        <span className="truncate text-xs font-semibold text-white">
                          {acc.displayName}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[#B3B3B3]">
                        {acc.username} / {acc.password}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleQuickFill(acc.username, acc.password)}
                    className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-[#1DB954] hover:text-[#1DB954]"
                  >
                    Điền nhanh
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        )}
        </div>
      </div>
    </div>
  );
}
