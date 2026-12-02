import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Power,
  Share2,
  Trash2,
} from 'lucide-react';
import { Modal } from './Modal';
import { useAuth } from '../contexts/AuthContext';
import { useMusic } from '../hooks/useMusic';
import type { ShareTargetType } from '../types/music';
import { formatDateShort } from '../utils/format';

export interface ShareTarget {
  type: ShareTargetType;
  id: string;
  title: string;
  subtitle: string;
}

interface ShareModalProps {
  target: ShareTarget | null;
  onClose: () => void;
}

const EXPIRY_OPTIONS: { label: string; hours: number | null }[] = [
  { label: 'Không giới hạn', hours: null },
  { label: '24 giờ', hours: 24 },
  { label: '7 ngày', hours: 24 * 7 },
  { label: '30 ngày', hours: 24 * 30 },
];

export function ShareModal({ target, onClose }: ShareModalProps) {
  const { isAdmin } = useAuth();
  const { shareLinks, createShareLink, toggleShareLink, revokeShareLink } = useMusic();
  const [selectedHours, setSelectedHours] = useState<number | null>(24 * 7);
  const [isCreating, setIsCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!target) return null;

  const availableExpiryOptions = isAdmin
    ? EXPIRY_OPTIONS
    : EXPIRY_OPTIONS.filter((opt) => opt.hours !== null);

  const targetLinks = shareLinks.filter((link) =>
    target.type === 'SONG' ? link.songId === target.id : link.playlistId === target.id
  );

  const buildShareUrl = (token: string) => `${window.location.origin}/share/${token}`;

  const handleCopy = async (id: string, token: string) => {
    const url = buildShareUrl(token);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback for non-secure clipboard context
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const created = await createShareLink({
        targetType: target.type,
        songId: target.type === 'SONG' ? target.id : undefined,
        playlistId: target.type === 'PLAYLIST' ? target.id : undefined,
        expiresInHours: selectedHours,
      });
      if (created && created.token) {
        void handleCopy(created.id, created.token);
      }
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal isOpen={Boolean(target)} onClose={onClose} title="Chia sẻ nhạc">
      <div className="space-y-4">
        {/* Target Banner */}
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#121212] p-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1DB954]/15 text-[#1DB954]">
            <Share2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[#1DB954] uppercase">
              {target.type === 'SONG' ? 'Chia sẻ bài hát' : 'Chia sẻ Playlist'}
            </p>
            <p className="truncate text-sm font-bold text-white">{target.title}</p>
            <p className="truncate text-xs text-[#B3B3B3]">{target.subtitle}</p>
          </div>
        </div>

        {/* Create New Link Controls */}
        <div className="space-y-3 rounded-xl border border-white/10 bg-[#121212] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B3B3B3]">
              <Clock className="h-3.5 w-3.5" /> Thời hạn hiệu lực
            </span>
            <select
              value={selectedHours === null ? 'never' : String(selectedHours)}
              onChange={(e) =>
                setSelectedHours(e.target.value === 'never' ? null : Number(e.target.value))
              }
              aria-label="Thời hạn hiệu lực"
              className="rounded-lg border border-white/10 bg-[#242424] px-2.5 py-1.5 text-xs font-medium text-white outline-none focus:border-[#1DB954]"
            >
              {availableExpiryOptions.map((opt) => (
                <option key={opt.label} value={opt.hours === null ? 'never' : String(opt.hours)}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleCreate}
            disabled={isCreating}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1DB954] py-2.5 text-xs font-bold text-black transition-colors hover:bg-[#1ed760] disabled:opacity-50"
          >
            <Link2 className="h-4 w-4" />
            <span>{isCreating ? 'Đang tạo liên kết...' : 'Tạo liên kết chia sẻ mới'}</span>
          </button>

          <p className="text-[11px] leading-relaxed text-[#727272]">
            Chỉ những người có liên kết này mới có thể nghe đúng nội dung được chia sẻ (chỉ đọc).
            Không làm lộ dữ liệu cá nhân hay kho nhạc nội bộ.
          </p>
        </div>

        {/* Existing Links */}
        {targetLinks.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold tracking-wider text-[#B3B3B3] uppercase">
              Liên kết đã tạo ({targetLinks.length})
            </p>
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {targetLinks.map((link) => {
                const isRevoked = Boolean(link.revokedAt);
                const statusLabel = isRevoked
                  ? 'Đã thu hồi'
                  : link.isExpired
                    ? 'Hết hạn'
                    : link.isActive
                      ? 'Đang hoạt động'
                      : 'Tạm tắt';
                const statusClass =
                  isRevoked || link.isExpired
                    ? 'bg-rose-500/15 text-rose-300'
                    : link.isActive
                      ? 'bg-[#1DB954]/15 text-[#1DB954]'
                      : 'bg-amber-500/15 text-amber-300';

                return (
                  <div
                    key={link.id}
                    className="rounded-xl border border-white/10 bg-[#121212] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="text-[11px] text-[#727272]">
                        {link.accessCount} lượt mở
                        {link.expiresAt ? ` · Hết hạn ${formatDateShort(link.expiresAt)}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={
                          link.token
                            ? buildShareUrl(link.token)
                            : `${window.location.origin}/share/${link.tokenPrefix ?? '••••••••'}•••••••• (đã mã hóa)`
                        }
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#1d1d1d] px-2.5 py-1.5 font-mono text-[11px] text-[#B3B3B3] outline-none"
                      />
                      {!isRevoked && (
                        <>
                          {link.token && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopy(link.id, link.token!)}
                                title="Sao chép liên kết"
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20"
                              >
                                {copiedId === link.id ? (
                                  <Check className="h-3.5 w-3.5 text-[#1DB954]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <a
                                href={buildShareUrl(link.token)}
                                target="_blank"
                                rel="noreferrer"
                                title="Mở trang chia sẻ"
                                className="inline-flex h-8 items-center rounded-lg bg-white/10 px-2 text-white hover:bg-white/20"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void toggleShareLink(link.id, !link.isActive)}
                            title={link.isActive ? 'Tạm tắt chia sẻ' : 'Bật lại chia sẻ'}
                            className={`inline-flex h-8 items-center rounded-lg px-2 transition-colors ${
                              link.isActive
                                ? 'bg-[#1DB954]/15 text-[#1DB954] hover:bg-[#1DB954]/25'
                                : 'bg-white/10 text-[#B3B3B3] hover:text-white'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void revokeShareLink(link.id)}
                            title="Thu hồi vĩnh viễn"
                            className="inline-flex h-8 items-center rounded-lg bg-rose-500/15 px-2 text-rose-300 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
