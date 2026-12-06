import React from 'react';

// Três faixas nas cores da marca, como uma amostra de tinta
export default function Brand({ onDark = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-6 gap-[3px]" aria-hidden="true">
        <i className={`w-1.5 ${onDark ? 'bg-brand' : 'bg-ink'}`} />
        <i className={`w-1.5 ${onDark ? 'bg-white' : 'bg-brand'}`} />
        <i className="w-1.5 bg-sun" />
      </span>
      <span className="display text-xl leading-none">Renova</span>
    </div>
  );
}
