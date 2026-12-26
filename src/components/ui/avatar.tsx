import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/formatters';
import { Role } from '@/types/auth';

export interface AvatarProps {
  name?: string | null;
  src?: string | null;
  role?: Role;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showBorder?: boolean;
}

const SIZES = {
  xs: 'h-6 w-6 text-2xs',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl font-bold',
};

const ROLE_COLORS: Record<Role | 'default', string> = {
  admin: 'bg-indigo-600 text-white',
  worker: 'bg-amber-700 text-white',
  citizen: 'bg-teal-700 text-white',
  default: 'bg-ink-600 text-white',
};

/** Photo or initials. Always shown next to the name, so it is not read out. */
export const Avatar: React.FC<AvatarProps> = ({ name, src, role, size = 'md', className, showBorder = false }) => {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold',
        SIZES[size],
        showBorder && 'shadow-sm ring-2 ring-white',
        !showImage && ROLE_COLORS[role ?? 'default'],
        className
      )}
    >
      {showImage ? (
        <img src={src!} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        initials(name)
      )}
    </span>
  );
};
