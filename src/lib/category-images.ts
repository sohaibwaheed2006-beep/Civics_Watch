import { ReportCategory } from '@/types/report';

// One photo per category, kept in public/images so nothing depends on another
// website. Sources and licences: docs/PHOTO_CREDITS.md.
export const CATEGORY_IMAGES: Record<ReportCategory, { url: string; alt: string }> = {
  road_damage: { url: '/images/categories/road_damage.webp', alt: 'A pothole at the edge of a cracked road' },
  streetlight: { url: '/images/categories/streetlight.webp', alt: 'Streetlights that are not lit' },
  garbage_waste: { url: '/images/categories/garbage_waste.webp', alt: 'Rubbish bags piled around a full street bin' },
  water_leak: { url: '/images/categories/water_leak.webp', alt: 'Water spraying from a broken pipe joint' },
  drainage: { url: '/images/categories/drainage.webp', alt: 'Water standing around a roadside storm drain' },
  public_property: { url: '/images/categories/public_property.webp', alt: 'A public walkway with missing boards' },
  other: { url: '/images/categories/other.webp', alt: 'A fallen tree that has torn up the sidewalk' },
};

/** Keyed by the demo ids; real departments are matched by name below. */
export const DEPARTMENT_IMAGES: Record<string, string> = {
  'dept-1': '/images/departments/electrical.webp',
  'dept-2': '/images/departments/plumbing.webp',
  'dept-3': '/images/departments/general_works.webp',
};

export const USER_AVATARS: Record<string, string> = {};

export function getCategoryCoverImage(category?: string | null): string {
  if (category && category in CATEGORY_IMAGES) {
    return CATEGORY_IMAGES[category as ReportCategory].url;
  }
  return CATEGORY_IMAGES.other.url;
}

export function getDepartmentCoverImage(departmentId?: string | null, name?: string | null): string {
  if (departmentId && DEPARTMENT_IMAGES[departmentId]) {
    return DEPARTMENT_IMAGES[departmentId];
  }
  if (name) {
    const lower = name.toLowerCase();
    if (lower.includes('elect') || lower.includes('light')) return DEPARTMENT_IMAGES['dept-1'];
    if (
      lower.includes('plumb') ||
      lower.includes('water') ||
      lower.includes('sewer') ||
      lower.includes('drain')
    ) {
      return DEPARTMENT_IMAGES['dept-2'];
    }
  }
  // General Works / Roads / Waste / Parks and anything else fall back to the
  // general-works banner.
  return DEPARTMENT_IMAGES['dept-3'];
}

export function getCategorySvgDataUri(category?: string | null): string {
  const cat = category || 'other';
  const label =
    cat === 'road_damage'
      ? 'Roads & Potholes'
      : cat === 'streetlight'
      ? 'Lighting & Power'
      : cat === 'garbage_waste'
      ? 'Waste & Sanitation'
      : cat === 'water_leak'
      ? 'Water Main Leaks'
      : cat === 'drainage'
      ? 'Blocked Drainage'
      : cat === 'public_property'
      ? 'Parks & Property'
      : 'Civic Infrastructure';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0f766e" />
        <stop offset="100%" stop-color="#0f172a" />
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)" />
    <circle cx="200" cy="120" r="48" fill="#14b8a6" fill-opacity="0.25" />
    <path d="M180 120 L200 95 L220 120 L210 120 L210 145 L190 145 L190 120 Z" fill="#5eead4" />
    <text x="200" y="210" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700" fill="#ffffff" text-anchor="middle">${label}</text>
    <text x="200" y="235" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" fill="#99f6e4" text-anchor="middle">Community Service</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function handleImageFallback(e: React.SyntheticEvent<HTMLImageElement>, category?: string | null) {
  const target = e.currentTarget;
  const svgUri = getCategorySvgDataUri(category);
  if (target.src !== svgUri) {
    target.src = svgUri;
  }
}

export function getUserAvatar(_userId?: string | null, _role?: string | null): undefined {
  return undefined;
}
