import { Home, Music, ListMusic, Heart, Upload } from 'lucide-react';
import { useMusic } from '../hooks/useMusic';
import { useAuth } from '../contexts/AuthContext';
import type { PageId } from '../types/music';

export function MobileNav() {
  const { isAdmin } = useAuth();
  const { activePage, navigateTo } = useMusic();

  const items: { id: PageId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'songs', label: 'Bài hát', icon: Music },
    { id: 'playlists', label: 'Playlist', icon: ListMusic },
    { id: 'favorites', label: 'Yêu thích', icon: Heart },
    ...(isAdmin ? [{ id: 'upload' as PageId, label: 'Tải lên', icon: Upload }] : []),
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex h-[60px] items-center justify-around border-t border-white/10 bg-black/95 px-1 backdrop-blur-md md:hidden"
      aria-label="Điều hướng di động"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active =
          activePage === item.id ||
          (item.id === 'playlists' && activePage === 'playlist-detail');
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateTo(item.id)}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors ${
              active ? 'text-[#1DB954]' : 'text-[#B3B3B3]'
            }`}
          >
            <Icon className="h-5 w-5" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
