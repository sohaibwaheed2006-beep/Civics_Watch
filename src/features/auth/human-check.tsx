/**
 * The "verify you are human" box (Cloudflare Turnstile) of the sign-in,
 * register and forgotten password forms. Most people only see it tick itself.
 *
 * The box gives an answer that works once, for five minutes. It is sent along
 * with the form and the server asks Cloudflare whether it is real. Without
 * VITE_TURNSTILE_SITE_KEY there is no box and the forms work as if it did not
 * exist.
 */
import React, { useRef, useState } from 'react';
import { Turnstile, TurnstileInstance } from '@marsidev/react-turnstile';
import { useTheme } from '@/components/theme/theme-toggle';

const ASKS = 'Please tick the "Verify you are human" box, then try again.';
const FAILED =
  'The human check could not load. Switch off any ad blocker for this site, reload the page and try again.';

/** How long a form waits for a box that is still checking by itself. */
const PATIENCE_MS = 10_000;
const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export interface HumanCheck {
  /** Put this in the form, above the button. */
  box: React.ReactNode;
  /**
   * The answer to send with the form, or undefined when there is no box. Throws
   * an error with a sentence for the person when there is no answer yet.
   */
  take: () => Promise<string | undefined>;
  /** Get a new answer. Needed after every request, as each one works once. */
  renew: () => void;
}

export function useHumanCheck(): HumanCheck {
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  const [theme] = useTheme();
  const [blocked, setBlocked] = useState(false);
  // The box is 300px wide at least; the smallest phones get the narrow one.
  const [size] = useState<'compact' | 'flexible'>(() => (window.innerWidth < 360 ? 'compact' : 'flexible'));
  const widget = useRef<TurnstileInstance | null>(null);
  const answer = useRef<string | null>(null);
  const stage = useRef<'checking' | 'asking' | 'failed'>('checking');

  const take = async () => {
    if (!siteKey) return undefined;
    const end = Date.now() + PATIENCE_MS;
    while (!answer.current && stage.current === 'checking' && Date.now() < end) await pause(100);
    if (answer.current) return answer.current;
    throw new Error(stage.current === 'asking' ? ASKS : FAILED);
  };

  const renew = () => {
    // Without an answer nothing was used up, and a reset would take away the
    // box somebody is just about to tick.
    if (!answer.current) return;
    answer.current = null;
    stage.current = 'checking';
    widget.current?.reset();
  };

  const fail = () => {
    stage.current = 'failed';
  };

  const box = !siteKey ? null : blocked ? (
    <p role="alert" className="text-xs font-medium text-rose-600">{FAILED}</p>
  ) : (
    <div className="-mx-3 flex justify-center sm:mx-0">
      <Turnstile
        ref={widget}
        siteKey={siteKey}
        options={{ theme, size, responseField: false }}
        scriptOptions={{
          onError: () => {
            fail();
            setBlocked(true);
          },
        }}
        onSuccess={(token) => {
          answer.current = token;
        }}
        onExpire={() => {
          answer.current = null;
          stage.current = 'checking';
        }}
        onBeforeInteractive={() => {
          stage.current = 'asking';
        }}
        onAfterInteractive={() => {
          stage.current = 'checking';
        }}
        onError={fail}
        onUnsupported={fail}
      />
    </div>
  );

  return { box, take, renew };
}
