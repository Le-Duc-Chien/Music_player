import { useEffect, useState } from 'react';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MusicProvider } from './contexts/MusicContext';
import { useMusic } from './hooks/useMusic';
import type { Album, Playlist, Song } from './types/music';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { MusicPlayer } from './components/MusicPlayer';
import { MobilePlayerScreen } from './components/MobilePlayerScreen';
import { QueueDrawer } from './components/QueueDrawer';
import { ToastContainer } from './components/ToastContainer';
import { AlbumModal } from './components/AlbumModal';
import { PlaylistModal } from './components/PlaylistModal';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { ShareModal, type ShareTarget } from './components/ShareModal';
import { EditSongModal } from './components/EditSongModal';
import { ConfirmModal } from './components/ConfirmModal';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { SongsPage } from './pages/SongsPage';
import { AlbumsPage } from './pages/AlbumsPage';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { PlaylistDetailPage } from './pages/PlaylistDetailPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HistoryPage } from './pages/HistoryPage';
import { SharedViewPage } from './pages/SharedViewPage';
import { UploadPage } from './pages/UploadPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';

function getShareTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/share\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function AppShell() {
  const { isAdmin } = useAuth();
  const {
    activePage,
    navigateTo,
    albums,
    createAlbum,
    updateAlbum,
    deleteAlbum,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    updateSong,
    deleteSong,
  } = useMusic();

  // Enforce RBAC: non-admin users are never allowed on admin or upload routes
  useEffect(() => {
    if (!isAdmin && (activePage === 'admin' || activePage === 'upload')) {
      navigateTo('home');
    }
  }, [activePage, isAdmin, navigateTo]);

  // Album Modal State
  const [isAlbumModalOpen, setIsAlbumModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<Album | null>(null);

  // Playlist & Sharing Modal State (Phase 5)
  const [isPlaylistModalOpen, setIsPlaylistModalOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [playlistInitialSong, setPlaylistInitialSong] = useState<Song | null>(null);
  const [addToPlaylistSong, setAddToPlaylistSong] = useState<Song | null>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  // Song Edit Modal State
  const [editingSong, setEditingSong] = useState<Song | null>(null);

  // Delete Confirmation State
  const [deletingAlbum, setDeletingAlbum] = useState<Album | null>(null);
  const [deletingPlaylist, setDeletingPlaylist] = useState<Playlist | null>(null);
  const [deletingSong, setDeletingSong] = useState<Song | null>(null);

  const openCreateAlbumModal = () => {
    setEditingAlbum(null);
    setIsAlbumModalOpen(true);
  };

  const openEditAlbumModal = (album: Album) => {
    setEditingAlbum(album);
    setIsAlbumModalOpen(true);
  };

  const openCreatePlaylistModal = (initialSong?: Song | null) => {
    setEditingPlaylist(null);
    setPlaylistInitialSong(initialSong ?? null);
    setIsPlaylistModalOpen(true);
  };

  const openEditPlaylistModal = (playlist: Playlist) => {
    setEditingPlaylist(playlist);
    setPlaylistInitialSong(null);
    setIsPlaylistModalOpen(true);
  };

  const openShareSong = (song: Song) => {
    setShareTarget({
      type: 'SONG',
      id: song.id,
      title: song.title,
      subtitle: song.artist,
    });
  };

  const openSharePlaylist = (playlist: Playlist) => {
    setShareTarget({
      type: 'PLAYLIST',
      id: playlist.id,
      title: playlist.name,
      subtitle: `${playlist.songCount} bài hát`,
    });
  };

  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return <HomePage />;
      case 'search':
        return <SearchPage />;
      case 'songs':
        return (
          <SongsPage
            onEditSong={(song) => setEditingSong(song)}
            onDeleteSong={(song) => setDeletingSong(song)}
            onAddToPlaylist={(song) => setAddToPlaylistSong(song)}
            onShareSong={openShareSong}
          />
        );
      case 'albums':
        return (
          <AlbumsPage
            onCreateAlbum={openCreateAlbumModal}
            onEditAlbum={openEditAlbumModal}
            onDeleteAlbum={(album) => setDeletingAlbum(album)}
          />
        );
      case 'album-detail':
        return (
          <AlbumDetailPage
            onEditAlbum={openEditAlbumModal}
            onDeleteAlbum={(album) => setDeletingAlbum(album)}
            onEditSong={(song) => setEditingSong(song)}
            onDeleteSong={(song) => setDeletingSong(song)}
            onAddToPlaylist={(song) => setAddToPlaylistSong(song)}
            onShareSong={openShareSong}
          />
        );
      case 'playlists':
        return (
          <PlaylistsPage
            onCreatePlaylist={() => openCreatePlaylistModal(null)}
            onEditPlaylist={openEditPlaylistModal}
            onDeletePlaylist={(pl) => setDeletingPlaylist(pl)}
            onSharePlaylist={openSharePlaylist}
          />
        );
      case 'playlist-detail':
        return (
          <PlaylistDetailPage
            onEditPlaylist={openEditPlaylistModal}
            onDeletePlaylist={(pl) => setDeletingPlaylist(pl)}
            onSharePlaylist={openSharePlaylist}
            onShareSong={openShareSong}
          />
        );
      case 'favorites':
        return (
          <FavoritesPage
            onAddToPlaylist={(song) => setAddToPlaylistSong(song)}
            onShareSong={openShareSong}
          />
        );
      case 'history':
        return <HistoryPage onAddToPlaylist={(song) => setAddToPlaylistSong(song)} />;
      case 'upload':
        return isAdmin ? <UploadPage onOpenCreateAlbum={openCreateAlbumModal} /> : <HomePage />;
      case 'settings':
        return <SettingsPage />;
      case 'profile':
        return <ProfilePage />;
      case 'admin':
        return isAdmin ? <AdminPage /> : <HomePage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#121212] text-white">
      {/* Upper Shell: Sidebar + Main Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar onOpenCreateAlbum={openCreateAlbumModal} />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#121212]">
          <Header />
          <main className="flex-1 overflow-x-hidden overflow-y-auto px-4 pt-5 pb-36 md:px-6 md:pb-8">
            <div className="mx-auto w-full max-w-[1440px]">{renderPage()}</div>
          </main>
        </div>
      </div>

      {/* Bottom Music Player (Desktop full bar + Mobile mini player) */}
      <MusicPlayer />

      {/* Mobile Bottom Navigation */}
      <MobileNav />

      {/* Full-screen Mobile Player */}
      <MobilePlayerScreen />

      {/* Queue Slide-over */}
      <QueueDrawer />

      {/* Toast Notifications */}
      <ToastContainer />

      {/* Create / Edit Album Modal */}
      <AlbumModal
        isOpen={isAlbumModalOpen}
        onClose={() => setIsAlbumModalOpen(false)}
        editingAlbum={editingAlbum}
        onSubmit={(data) => {
          if (editingAlbum) {
            updateAlbum(editingAlbum.id, data);
          } else {
            createAlbum(data);
          }
        }}
      />

      {/* Edit Song Modal */}
      <EditSongModal
        isOpen={Boolean(editingSong)}
        onClose={() => setEditingSong(null)}
        song={editingSong}
        albums={albums}
        onSubmit={(songId, data) => updateSong(songId, data)}
      />

      {/* Delete Album Confirmation (Business Rule #8) */}
      <ConfirmModal
        isOpen={Boolean(deletingAlbum)}
        onClose={() => setDeletingAlbum(null)}
        onConfirm={() => {
          if (deletingAlbum) deleteAlbum(deletingAlbum.id);
        }}
        title="Xóa album?"
        description={`Bạn có chắc chắn muốn xóa album "${deletingAlbum?.name ?? ''}"? Theo quy tắc hệ thống, xóa album sẽ KHÔNG xóa file nhạc — các bài hát sẽ được chuyển về trạng thái "Chưa có album".`}
        confirmLabel="Xóa album"
      />

      {/* Create / Edit Playlist Modal (Phase 5) */}
      <PlaylistModal
        isOpen={isPlaylistModalOpen}
        onClose={() => {
          setIsPlaylistModalOpen(false);
          setPlaylistInitialSong(null);
        }}
        editingPlaylist={editingPlaylist}
        initialSong={playlistInitialSong}
        onSubmit={async (data) => {
          if (editingPlaylist) {
            await updatePlaylist(editingPlaylist.id, data);
          } else {
            await createPlaylist(data);
          }
        }}
      />

      {/* Add to Playlist Modal (Phase 5) */}
      <AddToPlaylistModal
        song={addToPlaylistSong}
        onClose={() => setAddToPlaylistSong(null)}
        onCreatePlaylistFromSong={(song) => openCreatePlaylistModal(song)}
      />

      {/* Share Song / Playlist Modal (Phase 5) */}
      <ShareModal target={shareTarget} onClose={() => setShareTarget(null)} />

      {/* Delete Playlist Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deletingPlaylist)}
        onClose={() => setDeletingPlaylist(null)}
        onConfirm={() => {
          if (deletingPlaylist) void deletePlaylist(deletingPlaylist.id);
        }}
        title="Xóa playlist?"
        description={`Bạn có chắc chắn muốn xóa playlist "${deletingPlaylist?.name ?? ''}"? Các bài hát gốc trong kho nhạc sẽ KHÔNG bị xóa.`}
        confirmLabel="Xóa playlist"
      />

      {/* Delete Song Confirmation (Soft Delete for User - Business Rule #11) */}
      <ConfirmModal
        isOpen={Boolean(deletingSong)}
        onClose={() => setDeletingSong(null)}
        onConfirm={() => {
          if (deletingSong) deleteSong(deletingSong.id);
        }}
        title="Ẩn bài hát khỏi thư viện?"
        description={`Bài hát "${deletingSong?.title ?? ''}" của ${deletingSong?.artist ?? ''} sẽ bị ẩn khỏi danh sách nghe nhạc của người dùng (xóa mềm). Chỉ Admin mới có quyền khôi phục hoặc xóa hoàn toàn file nhạc gốc.`}
        confirmLabel="Ẩn bài hát"
      />
    </div>
  );
}

function AuthGate() {
  const { isAuthenticated, isAuthLoading } = useAuth();
  const shareToken = getShareTokenFromLocation();

  // Public share links (/share/:token) are accessible without logging in
  if (shareToken) {
    return (
      <>
        <SharedViewPage token={shareToken} />
        <ToastContainer />
      </>
    );
  }

  if (isAuthLoading) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#121212] text-white">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-[#1DB954]" />
        <p className="text-xs font-medium text-[#B3B3B3]">Đang xác thực phiên đăng nhập...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  return <AppShell />;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <MusicProvider>
          <AuthGate />
        </MusicProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
