/**
 * The frame around every page of a signed-in person: menu on the left (a
 * drawer on phones), header on top, the page itself, and the short messages
 * in the corner.
 */
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { X } from 'lucide-react';
import { Header } from './header';
import { Sidebar } from './sidebar';
import { CallRing } from '@/components/emergency/call-ring';
import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { ToastContainer } from '@/components/ui/toast';
import { CardGridSkeleton, Skeleton } from '@/components/ui/skeleton';
import { scrollToTop } from '@/lib/scroll-engine';
import { cn } from '@/lib/utils';

const COLLAPSED_KEY = 'sidebar-collapsed';

/**
 * Whether this browser had the menu folded to icons. Some browsers forbid
 * storing it.
 */
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Shown for the moment in which a page is still being downloaded. */
const PageFallback: React.FC = () => (
  <div aria-hidden="true">
    <Skeleton className="mb-6 h-8 w-56" />
    <CardGridSkeleton count={3} />
  </div>
);

export const AppLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const toggleCollapsed = () =>
    setCollapsed((prev) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, prev ? '0' : '1');
      } catch {
        // Not remembered between visits; nothing else to do.
      }
      return !prev;
    });

  useEffect(() => {
    setDrawerOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // Back and forward keep the browser's own scroll position.
    if (navigationType !== 'POP') scrollToTop();
    // Tell screen readers the page changed by moving focus to it.
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, navigationType]);

  useEffect(() => {
    // While the drawer is open, Escape closes it and the page behind it
    // stands still.
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  return (
    <div className="flex min-h-screen w-full">
      <SmoothScroll />
      <a
        href="#main"
        className="sr-only z-[80] rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <Sidebar isCollapsed={collapsed} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div
            className="fade-in animate-in fixed inset-0 bg-ink-900/50 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="slide-in-from-left-4 fade-in animate-in relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              autoFocus
              className="absolute right-2 top-2.5 flex h-11 w-11 items-center justify-center rounded-lg text-ink-200 hover:text-white focus-visible:ring-teal-300 focus-visible:ring-offset-0"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onToggleSidebar={toggleCollapsed} onOpenMobileMenu={() => setDrawerOpen(true)} />
        <CallRing />
        <main
          ref={mainRef}
          id="main"
          tabIndex={-1}
          className="flex-1 p-4 outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:p-6 lg:p-8"
        >
          {/* Keyed by route so each page eases in on navigation. */}
          <div key={pathname} className="page-enter mx-auto max-w-7xl">
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
