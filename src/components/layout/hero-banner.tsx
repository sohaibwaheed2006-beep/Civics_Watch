/**
 * The wide greeting over a photo at the top of the citizen, worker and
 * hospital dashboards.
 */
import React from 'react';
import { cn } from '@/lib/utils';
import { ParallaxImage } from '@/components/motion/reveal';

const TONES = {
  teal: {
    box: 'border-teal-900 bg-[#042f2e]',
    scrim: 'from-teal-950 via-teal-950/85 to-teal-950/50 sm:to-teal-900/10',
    pill: 'border-teal-400/40 bg-teal-950/60 text-[#99f6e4]',
    text: 'text-[#ccfbf1]',
  },
  amber: {
    box: 'border-amber-900 bg-[#451a03]',
    scrim: 'from-amber-950 via-amber-950/85 to-amber-950/50 sm:to-amber-900/10',
    pill: 'border-amber-400/40 bg-amber-950/60 text-[#fde68a]',
    text: 'text-[#fef3c7]',
  },
};

/** Buttons that sit on the photo. The photo is dark in both themes, so are these. */
export const HERO_PRIMARY =
  'border-transparent bg-[#fff] text-[#002018] hover:border-transparent hover:bg-[#f0fdfa] hover:text-[#002018] active:bg-[#ccfbf1] shadow-md';
export const HERO_SECONDARY =
  'border-white/40 bg-black/25 text-white hover:border-white/60 hover:bg-black/40 hover:text-white active:bg-black/50';

export interface HeroBannerProps {
  tone: keyof typeof TONES;
  image: string;
  eyebrow: string;
  title: string;
  text: string;
  actions: React.ReactNode;
}

/** Greeting over a photo that drifts slightly as the page scrolls. */
export const HeroBanner: React.FC<HeroBannerProps> = ({ tone, image, eyebrow, title, text, actions }) => {
  const colours = TONES[tone];
  return (
    <section className={cn('relative isolate overflow-hidden rounded-2xl border p-6 text-white shadow-lg sm:p-8', colours.box)}>
      <ParallaxImage src={image} className="-z-10 opacity-70" />
      <div aria-hidden="true" className={cn('absolute inset-0 -z-10 bg-gradient-to-r', colours.scrim)} />
      <div className="max-w-2xl space-y-3">
        <p className={cn('inline-block rounded-full border px-3 py-1 text-xs font-semibold', colours.pill)}>{eyebrow}</p>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        <p className={cn('max-w-xl text-sm leading-relaxed', colours.text)}>{text}</p>
        <div className="flex flex-wrap gap-3 pt-2">{actions}</div>
      </div>
    </section>
  );
};
