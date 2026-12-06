import React from 'react';

function Row({ title, hint, onClick }) {
  return (
    <li>
      <button onClick={onClick} className="flex min-h-[56px] w-full items-center justify-between gap-4 border-b border-ink/10 py-3 text-left">
        <span className="min-w-0">
          <span className="block font-semibold">{title}</span>
          {hint && <span className="block break-words text-sm text-ink/60">{hint}</span>}
        </span>
        <span aria-hidden="true" className="shrink-0 text-ink/40">›</span>
      </button>
    </li>
  );
}

export default function MaisView({ email, periodText, onCopy, onCsv, onSettings, onSignOut }) {
  return (
    <div className="space-y-4 pt-6">
      <h1 className="display text-2xl">Mais opções</h1>
      <ul>
        <Row title="Copiar resumo para o WhatsApp" hint={periodText} onClick={onCopy} />
        <Row title="Baixar planilha (CSV)" hint={periodText} onClick={onCsv} />
        <Row title="Configurações da empresa" hint="Nomes dos sócios, reserva e limites dos avisos" onClick={onSettings} />
        <Row title="Sair" hint={email} onClick={onSignOut} />
      </ul>
    </div>
  );
}
