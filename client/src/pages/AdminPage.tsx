import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  LogOut,
  RotateCcw,
  Trash2,
  EyeOff,
  Eye,
  HardDrive,
  Search,
  AlertTriangle,
  FileAudio,
  Users,
  UserPlus,
  Check,
  Headphones,
} from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import { ACCENT_PRESETS } from '../services/mockUsers';
import type { AuthUser, Song, UserRole } from '../types/music';
import { ConfirmModal } from '../components/ConfirmModal';
import { Modal } from '../components/Modal';
import { formatDateShort, formatDuration, formatFileSize } from '../utils/format';

type AdminTab = 'trash' | 'all-files' | 'users';

export function AdminPage() {
  const {
    accounts,
    currentUser,
    isAdmin,
    logout,
    adminCreateUser,
    adminUpdateUserRole,
    adminUpdateUserStatus,
    adminDeleteUser,
  } = useAuth();
  const {
    allSongs,
    songs,
    deletedSongs,
    getAlbumById,
    deleteSong,
    restoreSong,
    restoreAllDeletedSongs,
    permanentlyDeleteSong,
    emptyTrash,
  } = useMusic();

  const [activeTab, setActiveTab] = useState<AdminTab>('trash');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmPermanentSong, setConfirmPermanentSong] = useState<Song | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Admin Account Provisioning Modal State
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newAccent, setNewAccent] = useState(ACCENT_PRESETS[0].hex);
  const [createUserError, setCreateUserError] = useState('');
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState<AuthUser | null>(null);

  const trashSizeBytes = useMemo(
    () => deletedSongs.reduce((sum, s) => sum + s.fileSize, 0),
    [deletedSongs]
  );
  const totalSizeBytes = useMemo(
    () => allSongs.reduce((sum, s) => sum + s.fileSize, 0),
    [allSongs]
  );

  const filteredList = useMemo(() => {
    const source = activeTab === 'trash' ? deletedSongs : allSongs;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return source;
    return source.filter((s) => {
      const alb = getAlbumById(s.albumId);
      return (
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.fileName.toLowerCase().includes(q) ||
        (alb?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeTab, allSongs, deletedSongs, getAlbumById, searchQuery]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

  // Defensive RBAC guard — Admin page is strictly restricted to admin accounts
  if (!isAdmin) return null;

  const openCreateUserModal = () => {
    setNewDisplayName('');
    setNewUsername('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('user');
    setNewAccent(ACCENT_PRESETS[0].hex);
    setCreateUserError('');
    setIsCreateUserOpen(true);
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminCreateUser({
      displayName: newDisplayName,
      username: newUsername,
      email: newEmail.trim() || `${newUsername.trim().toLowerCase()}@mymusic.local`,
      password: newPassword,
      role: newRole,
      accentColor: newAccent,
    });
    if (!res.ok) {
      setCreateUserError(res.error ?? 'Không thể cấp tài khoản.');
      return;
    }
    setIsCreateUserOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#1DB954]/15 px-3 py-0.5 text-xs font-bold text-[#1DB954]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Admin · {currentUser?.displayName}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-white">Trang Quản trị Hệ thống</h1>
          <p className="mt-1 text-sm text-[#B3B3B3]">
            Quản lý file nhạc đã ẩn, xóa hoàn toàn file gốc và cấp phát tài khoản người dùng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateUserModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#1DB954] px-4 py-2 text-xs font-bold text-black transition-colors hover:bg-[#1ed760]"
          >
            <UserPlus className="h-4 w-4 stroke-[2.5]" />
            <span>Cấp tài khoản mới</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#181818] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#242424]"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/5 bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#B3B3B3]">
            <span>Đang hiển thị</span>
            <Eye className="h-4 w-4 text-[#1DB954]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{songs.length} bài hát</p>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span>Đã ẩn / Chờ xóa</span>
            <EyeOff className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{deletedSongs.length} bài hát</p>
          <p className="mt-0.5 text-xs text-[#B3B3B3]">
            Giải phóng {formatFileSize(trashSizeBytes)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/5 bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#B3B3B3]">
            <span>Tổng file hệ thống</span>
            <HardDrive className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{allSongs.length} file</p>
          <p className="mt-0.5 text-xs text-[#B3B3B3]">{formatFileSize(totalSizeBytes)}</p>
        </div>

        <div className="rounded-2xl border border-white/5 bg-[#181818] p-4">
          <div className="flex items-center justify-between text-xs text-[#B3B3B3]">
            <span>Tài khoản đã cấp</span>
            <Users className="h-4 w-4 text-purple-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{accounts.length} tài khoản</p>
          <p className="mt-0.5 text-xs text-[#B3B3B3]">
            {accounts.filter((a) => a.role === 'admin').length} Admin ·{' '}
            {accounts.filter((a) => a.role === 'user').length} User
          </p>
        </div>
      </div>

      {/* Tabs + Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-[#181818] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('trash')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'trash'
                ? 'bg-[#1DB954] text-black'
                : 'bg-[#242424] text-[#B3B3B3] hover:text-white'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Bài hát đã ẩn ({deletedSongs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('all-files')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'all-files'
                ? 'bg-[#1DB954] text-black'
                : 'bg-[#242424] text-[#B3B3B3] hover:text-white'
            }`}
          >
            <FileAudio className="h-3.5 w-3.5" />
            <span>Tất cả file ({allSongs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === 'users'
                ? 'bg-[#1DB954] text-black'
                : 'bg-[#242424] text-[#B3B3B3] hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Quản lý Tài khoản ({accounts.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#B3B3B3]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'users'
                  ? 'Tìm tên hiển thị, username...'
                  : 'Tìm tên bài, nghệ sĩ, tên file...'
              }
              className="w-full rounded-lg border border-white/10 bg-[#242424] py-2 pr-3 pl-9 text-xs text-white placeholder-[#727272] outline-none focus:border-[#1DB954]"
            />
          </div>

          {activeTab === 'trash' && deletedSongs.length > 0 && (
            <>
              <button
                type="button"
                onClick={restoreAllDeletedSongs}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Khôi phục tất cả</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmptyTrash(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa vĩnh viễn tất cả</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tab Content: Account Management */}
      {activeTab === 'users' ? (
        <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
          {filteredAccounts.map((acc) => {
            const isSelf = acc.id === currentUser?.id;
            const isRoleAdmin = acc.role === 'admin';
            return (
              <div
                key={acc.id}
                className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#242424] sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-black"
                    style={{ backgroundColor: acc.avatarColor }}
                  >
                    {acc.displayName.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-white">{acc.displayName}</p>
                      <span className="font-mono text-xs text-[#B3B3B3]">@{acc.username}</span>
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
                      {isSelf && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Đang đăng nhập
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#B3B3B3]">{acc.bio}</p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: acc.preferences.accentColor }}
                    title={`Màu chủ đạo: ${acc.preferences.accentColor}`}
                  />
                  {!isSelf && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdateUserRole(acc.id, isRoleAdmin ? 'user' : 'admin')
                        }
                        className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-[#B3B3B3] hover:bg-white/10 hover:text-white"
                      >
                        {isRoleAdmin ? 'Hạ xuống User' : 'Nâng lên Admin'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdateUserStatus(
                            acc.id,
                            acc.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED'
                          )
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                          acc.status === 'DISABLED'
                            ? 'border-[#1DB954]/40 bg-[#1DB954]/10 text-[#1DB954]'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {acc.status === 'DISABLED' ? 'Mở khóa' : 'Khóa'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAccount(acc)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Thu hồi</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {/* Warning Notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <p className="leading-relaxed">
              <strong className="text-white">Lưu ý quyền Admin:</strong> Hành động{' '}
              <strong className="text-rose-300">Xóa vĩnh viễn</strong> sẽ xóa hoàn toàn bản ghi và
              file nhạc khỏi máy chủ (không thể khôi phục). Ở Phase 1, thao tác này được mô phỏng
              trên dữ liệu phiên hiện tại.
            </p>
          </div>

          {/* File List */}
          {filteredList.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#181818] py-16 text-center">
              <ShieldCheck className="mb-3 h-10 w-10 text-[#727272]" />
              <p className="text-base font-bold text-white">
                {activeTab === 'trash' ? 'Thùng rác đang trống' : 'Không tìm thấy file nhạc nào'}
              </p>
              <p className="mt-1 max-w-sm text-sm text-[#B3B3B3]">
                {activeTab === 'trash'
                  ? 'Khi người dùng xóa bài hát ở thư viện, bài hát sẽ được ẩn và xuất hiện tại đây.'
                  : 'Thử thay đổi từ khóa tìm kiếm.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-[#181818]">
              {filteredList.map((song) => {
                const album = getAlbumById(song.albumId);
                const isHidden = Boolean(song.isDeleted);

                return (
                  <div
                    key={song.id}
                    className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-[#242424] sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <img
                        src={song.coverUrl}
                        alt={song.title}
                        className={`h-12 w-12 shrink-0 rounded-lg object-cover ${
                          isHidden ? 'opacity-60 grayscale-[35%]' : ''
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-white">{song.title}</p>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[#B3B3B3]">
                            {song.format}
                          </span>
                          {isHidden ? (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              Đã ẩn
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#1DB954]/15 px-2 py-0.5 text-[10px] font-bold text-[#1DB954]">
                              Đang hiển thị
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-[#B3B3B3]">
                          {song.artist} · {album?.name ?? 'Chưa có album'}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-[#727272]">
                          {song.fileName} · {formatFileSize(song.fileSize)} ·{' '}
                          {formatDuration(song.duration)}
                          {isHidden && song.deletedAt
                            ? ` · Ẩn ${formatDateShort(song.deletedAt)}`
                            : ` · Thêm ${formatDateShort(song.addedAt)}`}
                        </p>
                      </div>
                    </div>

                    {/* Admin Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {isHidden ? (
                        <button
                          type="button"
                          onClick={() => restoreSong(song.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#1DB954]/40 bg-[#1DB954]/10 px-3 py-1.5 text-xs font-semibold text-[#1DB954] transition-colors hover:bg-[#1DB954]/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Khôi phục</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => deleteSong(song.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#B3B3B3] transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>Ẩn bài</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setConfirmPermanentSong(song)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/90 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa vĩnh viễn</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Admin Provision New Account Modal */}
      <Modal
        isOpen={isCreateUserOpen}
        onClose={() => setIsCreateUserOpen(false)}
        title="Cấp tài khoản mới"
        subtitle="Chỉ Quản trị viên (Admin) mới có quyền tạo và cấp tài khoản."
      >
        <form onSubmit={handleCreateUserSubmit} className="space-y-4">
          {createUserError && (
            <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {createUserError}
            </p>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
              Tên hiển thị *
            </label>
            <input
              type="text"
              value={newDisplayName}
              onChange={(e) => {
                setNewDisplayName(e.target.value);
                if (createUserError) setCreateUserError('');
              }}
              placeholder="Ví dụ: Bảo Ngọc"
              className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1DB954]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
                Tên đăng nhập *
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value);
                  if (createUserError) setCreateUserError('');
                }}
                placeholder="vd: baongoc"
                className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1DB954]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
                Mật khẩu * (tối thiểu 6 ký tự)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (createUserError) setCreateUserError('');
                }}
                placeholder="Tối thiểu 6 ký tự"
                className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1DB954]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
              Email *
            </label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                if (createUserError) setCreateUserError('');
              }}
              placeholder="vd: baongoc@mymusic.local"
              className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1DB954]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#B3B3B3]">
              Vai trò phân quyền
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-white/10 bg-[#242424] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#1DB954]"
            >
              <option value="user">Người dùng (Không thấy trang Admin, xóa bài chỉ ẩn)</option>
              <option value="admin">Admin (Toàn quyền quản trị & xóa vĩnh viễn)</option>
            </select>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#B3B3B3]">Màu chủ đạo mặc định</p>
            <div className="flex flex-wrap gap-2.5">
              {ACCENT_PRESETS.map((preset) => {
                const selected = newAccent === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setNewAccent(preset.hex)}
                    title={preset.label}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                      selected ? 'border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-black stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => setIsCreateUserOpen(false)}
              className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#1DB954] px-5 py-2 text-sm font-bold text-black hover:bg-[#1ed760]"
            >
              Cấp tài khoản
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Permanent Delete Single Song */}
      <ConfirmModal
        isOpen={Boolean(confirmPermanentSong)}
        onClose={() => setConfirmPermanentSong(null)}
        onConfirm={() => {
          if (confirmPermanentSong) permanentlyDeleteSong(confirmPermanentSong.id);
        }}
        title="Xóa hoàn toàn file nhạc?"
        description={`Bạn đang sử dụng quyền Admin để XÓA VĨNH VIỄN bài hát "${confirmPermanentSong?.title ?? ''}" (${confirmPermanentSong?.fileName ?? ''}). File nhạc sẽ bị xóa hoàn toàn và không thể khôi phục!`}
        confirmLabel="Xóa vĩnh viễn"
      />

      {/* Confirm Empty Trash */}
      <ConfirmModal
        isOpen={confirmEmptyTrash}
        onClose={() => setConfirmEmptyTrash(false)}
        onConfirm={emptyTrash}
        title="Xóa vĩnh viễn toàn bộ thùng rác?"
        description={`Tất cả ${deletedSongs.length} bài hát đã ẩn (${formatFileSize(trashSizeBytes)}) sẽ bị xóa hoàn toàn khỏi hệ thống và không thể khôi phục.`}
        confirmLabel="Xóa tất cả vĩnh viễn"
      />

      {/* Confirm Revoke User Account */}
      <ConfirmModal
        isOpen={Boolean(confirmDeleteAccount)}
        onClose={() => setConfirmDeleteAccount(null)}
        onConfirm={() => {
          if (confirmDeleteAccount) adminDeleteUser(confirmDeleteAccount.id);
        }}
        title="Thu hồi tài khoản?"
        description={`Bạn có chắc chắn muốn xóa tài khoản "${confirmDeleteAccount?.displayName ?? ''}" (@${confirmDeleteAccount?.username ?? ''})? Người dùng này sẽ không thể đăng nhập được nữa.`}
        confirmLabel="Thu hồi tài khoản"
      />
    </div>
  );
}
