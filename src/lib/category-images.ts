import { ReportCategory } from '@/types/report';

// One photo per category, kept in public/images so nothing depends on another
// website. Sources and licences: docs/PHOTO_CREDITS.md.
export const CATEGORY_IMAGES: Record<ReportCategory, string> = {
  road_damage: '/images/categories/road_damage.webp',
  streetlight: '/images/categories/streetlight.webp',
  garbage_waste: '/images/categories/garbage_waste.webp',
  water_leak: '/images/categories/water_leak.webp',
  drainage: '/images/categories/drainage.webp',
  public_property: '/images/categories/public_property.webp',
  other: '/images/categories/other.webp',
};

const DEPARTMENT_IMAGES = {
  electrical: '/images/departments/electrical.webp',
  plumbing: '/images/departments/plumbing.webp',
  generalWorks: '/images/departments/general_works.webp',
};

export function getCategoryCoverImage(category?: string | null): string {
  if (category && category in CATEGORY_IMAGES) {
    return CATEGORY_IMAGES[category as ReportCategory];
  }
  return CATEGORY_IMAGES.other;
}

/** A department's photo, picked by the words in its name. Anything else gets the general one. */
export function getDepartmentCoverImage(name?: string | null): string {
  const lower = (name ?? '').toLowerCase();
  if (/elect|light/.test(lower)) return DEPARTMENT_IMAGES.electrical;
  if (/plumb|water|sewer|drain/.test(lower)) return DEPARTMENT_IMAGES.plumbing;
  return DEPARTMENT_IMAGES.generalWorks;
}

function getCategorySvgDataUri(category?: string | null): string {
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
