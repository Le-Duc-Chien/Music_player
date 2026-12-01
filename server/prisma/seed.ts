import 'dotenv/config';
import { PrismaClient, AudioFormat, UserRole, UserStatus } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main() {
  console.log('[seed] Seeding My Music PostgreSQL database...');

  // 1. Seed Users (Admin + 2 Members)
  const adminPasswordHash = await hashPassword('admin123');
  const memberPasswordHash = await hashPassword('user123');

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@mymusic.local',
      passwordHash: adminPasswordHash,
      displayName: 'Quản trị viên',
      bio: 'Quản lý hệ thống & thư viện nhạc My Music',
      avatarColor: '#1DB954',
      accentColor: '#1DB954',
      compactMode: false,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 2,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  });

  const member1 = await prisma.user.upsert({
    where: { username: 'user' },
    update: {},
    create: {
      username: 'user',
      email: 'user@mymusic.local',
      passwordHash: memberPasswordHash,
      displayName: 'Minh Anh',
      bio: 'Chill Lo-Fi & Acoustic mỗi tối',
      avatarColor: '#3B82F6',
      accentColor: '#3B82F6',
      compactMode: false,
      role: UserRole.MEMBER,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: true,
        crossfadeSeconds: 0,
        normalizeVolume: true,
        highQualityStreaming: true,
      },
    },
  });

  await prisma.user.upsert({
    where: { username: 'user2' },
    update: {},
    create: {
      username: 'user2',
      email: 'user2@mymusic.local',
      passwordHash: memberPasswordHash,
      displayName: 'Hoàng Nam',
      bio: 'Synthwave & Jazz tập trung làm việc',
      avatarColor: '#A855F7',
      accentColor: '#A855F7',
      compactMode: true,
      role: UserRole.MEMBER,
      status: UserStatus.ACTIVE,
      playbackSettings: {
        autoPlay: false,
        crossfadeSeconds: 4,
        normalizeVolume: false,
        highQualityStreaming: true,
      },
    },
  });

  // 2. Seed Albums & Songs only if DB is empty
  const existingAlbumsCount = await prisma.album.count();
  if (existingAlbumsCount === 0) {
    const albumsData = [
      {
        name: 'Midnight Drive',
        description:
          'Những giai điệu synthwave và electronic êm dịu dành cho những chuyến đi đêm và lập trình khuya.',
        accentColor: '#4338ca',
        ownerId: admin.id,
      },
      {
        name: 'Rainy Coffee',
        description:
          'Tuyển tập Lo-Fi chill và tiếng mưa nhẹ giúp tập trung cao độ khi làm việc và đọc sách.',
        accentColor: '#0f766e',
        ownerId: member1.id,
      },
      {
        name: 'Saigon Acoustic',
        description:
          'Âm thanh mộc mạc của guitar thùng, giọng hát gần gũi và những bản ballad nhẹ nhàng.',
        accentColor: '#c2410c',
        ownerId: member1.id,
      },
      {
        name: 'Late Night Jazz',
        description: 'Saxophone trầm ấm, piano ngẫu hứng và nhịp bass mượt mà cho buổi tối thư giãn.',
        accentColor: '#7e22ce',
        ownerId: admin.id,
      },
      {
        name: 'Indie Horizons',
        description: 'Không gian Dream Pop và Indie nhẹ nhàng, bay bổng với âm hưởng hiện đại.',
        accentColor: '#10b981',
        ownerId: member1.id,
      },
      {
        name: 'Piano Reflections',
        description: 'Những bản độc tấu piano tinh tế ở định dạng Lossless FLAC chất lượng cao.',
        accentColor: '#71717a',
        ownerId: admin.id,
      },
    ];

    const createdAlbums = [];
    for (const alb of albumsData) {
      createdAlbums.push(await prisma.album.create({ data: alb }));
    }

    const [alb1, alb2, alb3, alb4, alb5, alb6] = createdAlbums;

    const songsData = [
      { title: 'Neon Boulevard', artist: 'Kairo Synth', albumId: alb1.id, ownerId: admin.id, duration: 234, format: AudioFormat.FLAC, fileName: '01_Neon_Boulevard.flac', fileSize: 31457280, playCount: 28, lastPlayedAt: new Date() },
      { title: 'Afterglow Highway', artist: 'Kairo Synth', albumId: alb1.id, ownerId: admin.id, duration: 258, format: AudioFormat.MP3, fileName: '02_Afterglow_Highway.mp3', fileSize: 10380902, playCount: 19, lastPlayedAt: new Date(Date.now() - 3600_000) },
      { title: 'Chrome Reflections', artist: 'Nova Pulse', albumId: alb1.id, ownerId: admin.id, duration: 211, format: AudioFormat.MP3, fileName: '03_Chrome_Reflections.mp3', fileSize: 8493465, playCount: 11 },
      { title: 'Zero Gravity Drift', artist: 'Nova Pulse feat. Lyra', albumId: alb1.id, ownerId: admin.id, duration: 276, format: AudioFormat.FLAC, fileName: '04_Zero_Gravity_Drift.flac', fileSize: 36700160, playCount: 15 },
      { title: 'Windowpane Drizzle', artist: 'Milo Beats', albumId: alb2.id, ownerId: member1.id, duration: 168, format: AudioFormat.MP3, fileName: 'Windowpane_Drizzle.mp3', fileSize: 6710886, playCount: 34, lastPlayedAt: new Date(Date.now() - 1800_000) },
      { title: 'Warm Espresso Loop', artist: 'Milo Beats', albumId: alb2.id, ownerId: member1.id, duration: 185, format: AudioFormat.M4A, fileName: 'Warm_Espresso_Loop.m4a', fileSize: 6291456, playCount: 22 },
      { title: 'Sunday Notebook', artist: 'Sora & Kiku', albumId: alb2.id, ownerId: member1.id, duration: 194, format: AudioFormat.MP3, fileName: 'Sunday_Notebook.mp3', fileSize: 7759462, playCount: 14 },
      { title: 'Quiet Tramway', artist: 'Sora & Kiku', albumId: alb2.id, ownerId: member1.id, duration: 172, format: AudioFormat.WAV, fileName: 'Quiet_Tramway.wav', fileSize: 29360128, playCount: 9 },
      { title: 'Chiều Phố Nhỏ', artist: 'Minh Khang', albumId: alb3.id, ownerId: member1.id, duration: 245, format: AudioFormat.FLAC, fileName: 'Chieu_Pho_Nho.flac', fileSize: 28311552, playCount: 41, lastPlayedAt: new Date(Date.now() - 600_000) },
      { title: 'Mưa Tháng Mười Một', artist: 'An Nhiên', albumId: alb3.id, ownerId: member1.id, duration: 263, format: AudioFormat.MP3, fileName: 'Mua_Thang_Muoi_Mot.mp3', fileSize: 10590617, playCount: 25 },
      { title: 'Góc Quán Cũ', artist: 'Minh Khang', albumId: alb3.id, ownerId: member1.id, duration: 229, format: AudioFormat.M4A, fileName: 'Goc_Quan_Cu.m4a', fileSize: 7969177, playCount: 17 },
      { title: 'Hành Lang Gió', artist: 'An Nhiên', albumId: alb3.id, ownerId: member1.id, duration: 215, format: AudioFormat.MP3, fileName: 'Hanh_Lang_Gio.mp3', fileSize: 8600000, playCount: 12 },
      { title: 'Velvet Saxophone', artist: 'Marcus Vance Quartet', albumId: alb4.id, ownerId: admin.id, duration: 312, format: AudioFormat.FLAC, fileName: 'Velvet_Saxophone.flac', fileSize: 41943040, playCount: 21, lastPlayedAt: new Date(Date.now() - 7200_000) },
      { title: 'Blue Note Waltz', artist: 'Elena Rostova Trio', albumId: alb4.id, ownerId: admin.id, duration: 288, format: AudioFormat.WAV, fileName: 'Blue_Note_Waltz.wav', fileSize: 48234496, playCount: 13 },
      { title: 'Candlelight Improvisation', artist: 'Marcus Vance Quartet', albumId: alb4.id, ownerId: admin.id, duration: 267, format: AudioFormat.MP3, fileName: 'Candlelight_Improvisation.mp3', fileSize: 10695475, playCount: 10 },
      { title: 'Paper Planes at Dawn', artist: 'The Glass Coast', albumId: alb5.id, ownerId: member1.id, duration: 238, format: AudioFormat.MP3, fileName: 'Paper_Planes_at_Dawn.mp3', fileSize: 9542041, playCount: 18 },
      { title: 'Emerald Tide', artist: 'Hana & The Echoes', albumId: alb5.id, ownerId: member1.id, duration: 252, format: AudioFormat.M4A, fileName: 'Emerald_Tide.m4a', fileSize: 8808038, playCount: 16 },
      { title: 'Polaroid Summer', artist: 'The Glass Coast', albumId: alb5.id, ownerId: member1.id, duration: 204, format: AudioFormat.MP3, fileName: 'Polaroid_Summer.mp3', fileSize: 8178892, playCount: 8 },
      { title: 'Nocturne in Silver', artist: 'Claire Moreau', albumId: alb6.id, ownerId: admin.id, duration: 295, format: AudioFormat.FLAC, fileName: 'Nocturne_in_Silver.flac', fileSize: 34603008, playCount: 20 },
      { title: 'Still Water Etude', artist: 'Claire Moreau', albumId: alb6.id, ownerId: admin.id, duration: 221, format: AudioFormat.FLAC, fileName: 'Still_Water_Etude.flac', fileSize: 26214400, playCount: 14 },
      { title: 'Untitled Voice Memo (Acoustic Demo)', artist: 'Personal Recording', albumId: null, ownerId: member1.id, duration: 154, format: AudioFormat.M4A, fileName: 'Untitled_Acoustic_Demo.m4a', fileSize: 5242880, playCount: 6, lastPlayedAt: new Date(Date.now() - 2400_000) },
      { title: 'Midnight Rain (Live Bootleg)', artist: 'Minh Khang', albumId: null, ownerId: member1.id, duration: 241, format: AudioFormat.MP3, fileName: 'Midnight_Rain_Live.mp3', fileSize: 9646899, playCount: 5 },
      { title: 'Old Demo Recording (Draft 01)', artist: 'Personal Recording', albumId: null, ownerId: member1.id, duration: 132, format: AudioFormat.WAV, fileName: 'Old_Demo_Draft_01.wav', fileSize: 23068672, playCount: 2, isDeleted: true, deletedAt: new Date(Date.now() - 86400_000) },
    ];

    await prisma.song.createMany({ data: songsData });
    console.log(`[seed] Created ${createdAlbums.length} albums and ${songsData.length} songs.`);
  }

  console.log('[seed] Done.');
}

main()
  .catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
