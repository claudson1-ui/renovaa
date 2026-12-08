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

export default function MaisView({ email, periodText, onCopy, onCsv, onSettings, onReminder, onSignOut, onGroupDay, onGroupWeek, onAgenda, onContest }) {
  return (
    <div className="space-y-4 pt-6">
      <h1 className="display text-2xl">Mais opções</h1>
      <ul>
        <Row title="Contestar o caixa" hint="A carteira tem valor diferente do painel? Descubra onde está a diferença" onClick={onContest} />
        <Row title="Resumo do dia no grupo do WhatsApp" hint="Retornos, cobranças e orçamentos parados. Você escolhe o grupo e envia." onClick={onGroupDay} />
        <Row title="Fechamento da semana no grupo" hint={periodText} onClick={onGroupWeek} />
        <Row title="Colocar tudo na agenda do celular" hint="Retornos, recebimentos, pagamentos e vencimentos (arquivo .ics)" onClick={onAgenda} />
        <Row title="Copiar resumo para o WhatsApp" hint={periodText} onClick={onCopy} />
        <Row title="Baixar planilha (CSV)" hint={periodText} onClick={onCsv} />
        <Row title="Lembrete semanal no celular" hint="Toda sexta, 18h: fechar a semana no painel" onClick={onReminder} />
        <Row title="Configurações da empresa" hint="Nomes dos sócios, reserva e limites dos avisos" onClick={onSettings} />
        <Row title="Sair" hint={email} onClick={onSignOut} />
      </ul>
    </div>
  );
}
