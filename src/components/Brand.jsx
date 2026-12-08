import React, { useState } from 'react';

// Usa public/logo.png. Se a imagem não existir, mostra o nome da marca no lugar.
export default function Brand({ onDark = false }) {
  const [failed, setFailed] = useState(false);

  if (!failed) {
    return (
      <div className={onDark ? 'rounded bg-white px-2 py-1' : ''}>
        <img
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt="Renova"
          onError={() => setFailed(true)}
          className="h-8 w-auto"
        />
      </div>
    );
  }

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
