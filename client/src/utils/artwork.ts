export type ArtworkStyle = 'vinyl' | 'waves' | 'prism' | 'eclipse' | 'grid' | 'aurora' | 'minimal';

interface ArtworkOptions {
  title: string;
  subtitle?: string;
  from: string;
  via: string;
  to: string;
  style?: ArtworkStyle;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getMotif(style: ArtworkStyle): string {
  switch (style) {
    case 'vinyl':
      return `
        <circle cx="200" cy="180" r="108" fill="#0d0d0d" fill-opacity="0.72" />
        <circle cx="200" cy="180" r="88" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" />
        <circle cx="200" cy="180" r="68" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1.5" />
        <circle cx="200" cy="180" r="46" fill="rgba(255,255,255,0.15)" />
        <circle cx="200" cy="180" r="14" fill="#121212" />
      `;
    case 'waves':
      return `
        <path d="M0 220 Q 100 150 200 210 T 400 190 L 400 400 L 0 400 Z" fill="rgba(0,0,0,0.28)" />
        <path d="M0 260 Q 120 190 240 250 T 400 230 L 400 400 L 0 400 Z" fill="rgba(0,0,0,0.35)" />
        <circle cx="295" cy="105" r="56" fill="rgba(255,255,255,0.16)" />
      `;
    case 'prism':
      return `
        <polygon points="200,56 320,255 80,255" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.28)" stroke-width="2" />
        <polygon points="200,98 282,235 118,235" fill="rgba(0,0,0,0.25)" />
        <line x1="40" y1="180" x2="200" y2="155" stroke="rgba(255,255,255,0.55)" stroke-width="3" />
        <line x1="200" y1="155" x2="365" y2="130" stroke="rgba(255,255,255,0.35)" stroke-width="4" />
      `;
    case 'eclipse':
      return `
        <circle cx="200" cy="175" r="95" fill="rgba(255,255,255,0.18)" />
        <circle cx="222" cy="162" r="82" fill="#0f1117" fill-opacity="0.72" />
        <circle cx="115" cy="100" r="6" fill="rgba(255,255,255,0.5)" />
        <circle cx="315" cy="90" r="4" fill="rgba(255,255,255,0.45)" />
      `;
    case 'grid':
      return `
        <g stroke="rgba(255,255,255,0.12)" stroke-width="1.5">
          <line x1="0" y1="80" x2="400" y2="80" />
          <line x1="0" y1="160" x2="400" y2="160" />
          <line x1="0" y1="240" x2="400" y2="240" />
          <line x1="100" y1="0" x2="100" y2="400" />
          <line x1="200" y1="0" x2="200" y2="400" />
          <line x1="300" y1="0" x2="300" y2="400" />
        </g>
        <rect x="118" y="88" width="164" height="164" rx="28" fill="rgba(255,255,255,0.14)" transform="rotate(14 200 170)" />
      `;
    case 'aurora':
      return `
        <ellipse cx="130" cy="130" rx="140" ry="70" fill="rgba(255,255,255,0.16)" transform="rotate(-18 130 130)" />
        <ellipse cx="280" cy="215" rx="145" ry="65" fill="rgba(0,0,0,0.28)" transform="rotate(15 280 215)" />
      `;
    case 'minimal':
    default:
      return `
        <circle cx="200" cy="165" r="78" fill="rgba(255,255,255,0.12)" />
        <path d="M184 196V138L230 128V184" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="174" cy="198" r="12" fill="rgba(255,255,255,0.9)" />
        <circle cx="220" cy="188" r="12" fill="rgba(255,255,255,0.9)" />
      `;
  }
}

export function createAlbumCoverSvg({
  title,
  subtitle = 'MY MUSIC',
  from,
  via,
  to,
  style = 'vinyl',
}: ArtworkOptions): string {
  const safeTitle = escapeXml(title.slice(0, 22));
  const safeSub = escapeXml(subtitle.slice(0, 26).toUpperCase());

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${from}" />
      <stop offset="52%" stop-color="${via}" />
      <stop offset="100%" stop-color="${to}" />
    </linearGradient>
    <linearGradient id="vignette" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="rgba(0,0,0,0.05)" />
      <stop offset="60%" stop-color="rgba(0,0,0,0.15)" />
      <stop offset="100%" stop-color="rgba(0,0,0,0.72)" />
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#bg)" />
  ${getMotif(style)}
  <rect width="400" height="400" fill="url(#vignette)" />
  <text x="28" y="336" fill="rgba(255,255,255,0.72)" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="2.4">${safeSub}</text>
  <text x="28" y="370" fill="#FFFFFF" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="800">${safeTitle}</text>
</svg>`.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export const PRESET_COVERS: { label: string; color: string; url: string }[] = [
  {
    label: 'Emerald Pulse',
    color: '#1DB954',
    url: createAlbumCoverSvg({
      title: 'New Collection',
      subtitle: 'PERSONAL MIX',
      from: '#0f5132',
      via: '#1DB954',
      to: '#0a1f16',
      style: 'vinyl',
    }),
  },
  {
    label: 'Midnight Neon',
    color: '#6366F1',
    url: createAlbumCoverSvg({
      title: 'Midnight',
      subtitle: 'SYNTHWAVE',
      from: '#1e1b4b',
      via: '#4f46e5',
      to: '#09090b',
      style: 'prism',
    }),
  },
  {
    label: 'Sunset Amber',
    color: '#F59E0B',
    url: createAlbumCoverSvg({
      title: 'Golden Hour',
      subtitle: 'ACOUSTIC',
      from: '#7c2d12',
      via: '#ea580c',
      to: '#1c1917',
      style: 'waves',
    }),
  },
  {
    label: 'Crimson Velvet',
    color: '#E11D48',
    url: createAlbumCoverSvg({
      title: 'Velvet Room',
      subtitle: 'SOUL & JAZZ',
      from: '#4c0519',
      via: '#be123c',
      to: '#12080c',
      style: 'eclipse',
    }),
  },
  {
    label: 'Oceanic Lo-Fi',
    color: '#06B6D4',
    url: createAlbumCoverSvg({
      title: 'Deep Focus',
      subtitle: 'AMBIENT',
      from: '#083344',
      via: '#0891b2',
      to: '#09121a',
      style: 'aurora',
    }),
  },
  {
    label: 'Monochrome Studio',
    color: '#71717A',
    url: createAlbumCoverSvg({
      title: 'Studio Tape',
      subtitle: 'UNRELEASED',
      from: '#27272a',
      via: '#52525b',
      to: '#09090b',
      style: 'grid',
    }),
  },
];

export const DEFAULT_SINGLE_COVER = createAlbumCoverSvg({
  title: 'Single Track',
  subtitle: 'NO ALBUM',
  from: '#1f2937',
  via: '#374151',
  to: '#111827',
  style: 'minimal',
});
