import { useEffect, useRef, useState } from "react";

export const LOGIN_TRANSITION_EVENT = "atende-css:login-success";
const TRANSITION_DURATION = 1400;

interface LoginTransitionProps {
  platformName: string;
  logoUrl?: string;
  footer: string;
}

const LoginTransition = ({ platformName, logoUrl, footer }: LoginTransitionProps) => {
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    const startTransition = () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      setVisible(true);
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      hideTimer.current = window.setTimeout(
        () => setVisible(false),
        reducedMotion ? 180 : TRANSITION_DURATION,
      );
    };

    window.addEventListener(LOGIN_TRANSITION_EVENT, startTransition);
    return () => {
      window.removeEventListener(LOGIN_TRANSITION_EVENT, startTransition);
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className="auth-entry-overlay fixed inset-0 z-[100] flex items-center justify-center px-6"
      role="status"
      aria-live="polite"
      aria-label="Entrando no sistema"
    >
      <div className="auth-entry-brand text-center">
        <img
          src={logoUrl || "/css-logo.png"}
          alt={`${platformName} Logo`}
          className="mx-auto mb-4 h-14 max-w-[240px] w-auto object-contain"
        />
        <p className="text-[26px] font-semibold tracking-tight text-[hsl(var(--auth-foreground))]">{platformName}</p>
        <p className="mt-3 text-sm text-[hsl(var(--auth-subtitle))]">Preparando o sistema...</p>
        <span className="auth-entry-spinner mx-auto mt-5 block h-5 w-5 rounded-full border-2 border-[hsl(var(--auth-subtitle))]/30 border-t-[hsl(var(--auth-accent))]" />
      </div>
      <p className="absolute inset-x-0 bottom-5 px-6 text-center text-[11px] text-[hsl(var(--auth-footer))]">
        {footer}
      </p>
    </div>
  );
};

export default LoginTransition;
