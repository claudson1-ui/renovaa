import React from 'react';

export default function Brand({ onDark = false }) {
  return (
    <div className={onDark ? 'rounded bg-white px-2 py-1' : ''}>
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Renova" className="h-8 w-auto" />
    </div>
  );
}