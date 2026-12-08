import React from 'react';
import OrcamentosView from './OrcamentosView';
import LeadsView from './LeadsView';

export default function VendasView({ side, setSide, leadsDue, orcamentos, leads }) {
  return (
    <div className="pt-6">
      <div className="flex gap-2" role="group" aria-label="Escolher lista">
        <button onClick={() => setSide('orcamentos')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'orcamentos' ? 'chip-on' : ''}`} aria-pressed={side === 'orcamentos'}>
          Orçamentos
        </button>
        <button
          onClick={() => setSide('clientes')}
          className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'clientes' ? 'chip-on' : ''}`}
          aria-pressed={side === 'clientes'}
          aria-label={leadsDue > 0 ? `Clientes, ${leadsDue} para retornar` : 'Clientes'}
        >
          Clientes{leadsDue > 0 ? ` (${leadsDue})` : ''}
        </button>
      </div>
      <div className="-mt-6">
        {side === 'clientes' ? <LeadsView {...leads} /> : <OrcamentosView {...orcamentos} />}
      </div>
    </div>
  );
}
