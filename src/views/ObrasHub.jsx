import React, { useState } from 'react';
import ObrasView from './ObrasView';
import EquipeView from './EquipeView';

export default function ObrasHub({ obras, session, say, copy }) {
  const [side, setSide] = useState('andamento');
  const [pending, setPending] = useState(0);
  return (
    <div className="pt-6">
      <div className="flex gap-2" role="group" aria-label="Escolher lista">
        <button onClick={() => setSide('andamento')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'andamento' ? 'chip-on' : ''}`} aria-pressed={side === 'andamento'}>Andamento</button>
        <button onClick={() => setSide('equipe')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'equipe' ? 'chip-on' : ''}`} aria-pressed={side === 'equipe'}>
          Equipe{pending > 0 ? ` (${pending})` : ''}
        </button>
      </div>
      <div className="-mt-6">
        {side === 'andamento' ? <ObrasView obras={obras} session={session} say={say} copy={copy} /> : null}
        <div className={side === 'equipe' ? '' : 'hidden'}>
          <EquipeView obras={obras} session={session} say={say} onPending={setPending} />
        </div>
      </div>
    </div>
  );
}
