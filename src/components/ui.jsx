import React, { useEffect } from 'react';
import { brl } from '../utils/finance';

const PATHS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  doc: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6',
  obra: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M9 11h6',
  cal: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',
};

export function Icon({ name, className = 'h-6 w-6' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {name === 'more' ? (
        <>
          <circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" />
        </>
      ) : (
        <path d={PATHS[name]} />
      )}
    </svg>
  );
}

// Janela que sobe de baixo no celular e fica centralizada no computador
export function Sheet({ open, onClose, title, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxHeight: '94dvh' }}
        className={`flex w-full flex-col rounded-t-xl bg-white sm:rounded-lg ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-5 py-3">
          <h3 className="display min-w-0 break-words text-xl">{title}</h3>
          <button onClick={onClose} className="link -mr-2 px-2">
            Fechar
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && (
          <div className="border-t border-ink/10 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
        )}
      </div>
    </div>
  );
}

export function SectionTitle({ children, aside }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-ink/25 pt-3">
      <h2 className="display text-xl">{children}</h2>
      {aside}
    </div>
  );
}

export function LedgerRow({ label, value, sign = '', strong = false, tone = '' }) {
  return (
    <div className={`flex items-baseline gap-2 py-2 ${strong ? 'border-t border-ink font-bold' : ''} ${tone === 'neg' ? 'text-neg' : ''}`}>
      <span className="min-w-0">{label}</span>
      <span aria-hidden="true" className="min-w-[1rem] flex-1 -translate-y-1 border-b border-dotted border-ink/30" />
      <span className="whitespace-nowrap">
        {sign}
        {brl(value)}
      </span>
    </div>
  );
}

export function Mark({ color, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 shrink-0" style={{ background: color }} />
      {children}
    </span>
  );
}

export function Empty({ children }) {
  return <p className="py-6 text-sm text-ink/60">{children}</p>;
}
