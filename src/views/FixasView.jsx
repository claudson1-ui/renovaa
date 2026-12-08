import React, { useMemo } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import { brl, fixedStatus, formatDateBR, nextDueDate } from '../utils/finance';
import { downloadICS } from '../utils/ics';

const STATE = {
  paga: { color: '#1F7A4D' },
  vencida: { color: '#B42318' },
  proxima: { color: '#F5B800' },
  'a-vencer': { color: '#8FA3C7' },
  pausada: { color: '#8FA3C7' },
};

function stateText(f) {
  if (f.state === 'paga') return `Paga em ${formatDateBR(f.payment.data)}`;
  if (f.state === 'vencida') return `Venceu há ${Math.abs(f.diff)} ${Math.abs(f.diff) === 1 ? 'dia' : 'dias'}`;
  if (f.state === 'proxima') return f.diff === 0 ? 'Vence hoje' : `Vence em ${f.diff} ${f.diff === 1 ? 'dia' : 'dias'}`;
  if (f.state === 'pausada') return 'Pausada';
  return `Vence dia ${f.due.slice(8, 10)}`;
}

function fixedEvent(f) {
  const dia = Number(f.dia_vencimento);
  return {
    uid: `fixa-${f.id}`,
    title: `Vence: ${f.nome} (${brl(f.valor)})`,
    date: nextDueDate(dia),
    desc: 'Despesa fixa da Renova. Marque como paga no painel.',
    rrule: dia > 28 ? 'FREQ=MONTHLY;BYMONTHDAY=-1' : `FREQ=MONTHLY;BYMONTHDAY=${dia}`,
  };
}

export default function FixasView({ fixed, transactions, onNew, onEdit, onPay, onUndo }) {
  const list = useMemo(() => fixedStatus(fixed, transactions), [fixed, transactions]);
  const ativas = list.filter((f) => f.ativa);
  const totalMes = ativas.reduce((a, f) => a + Number(f.valor), 0);
  const porSemana = (totalMes * 12) / 52;
  const pagas = ativas.filter((f) => f.state === 'paga');
  const falta = ativas.filter((f) => f.state !== 'paga').reduce((a, f) => a + Number(f.valor), 0);

  const order = { vencida: 0, proxima: 1, 'a-vencer': 2, paga: 3, pausada: 4 };
  const sorted = [...list].sort((a, b) => order[a.state] - order[b.state] || a.diff - b.diff);

  return (
    <div className="space-y-4">

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-ink pl-3">
          <p className="text-ink/70">Total por mês</p>
          <p className="break-words text-lg font-bold">{brl(totalMes)}</p>
        </div>
        <div className="min-w-0 border-l-4 border-sun pl-3">
          <p className="text-ink/70">Por semana</p>
          <p className="break-words text-lg font-bold">{brl(porSemana)}</p>
        </div>
        <div className="min-w-0 border-l-4 border-pos pl-3">
          <p className="text-ink/70">Pagas neste mês</p>
          <p className="text-lg font-bold">{pagas.length} de {ativas.length}</p>
        </div>
        <div className="min-w-0 border-l-4 border-neg pl-3">
          <p className="text-ink/70">Falta pagar</p>
          <p className="break-words text-lg font-bold">{brl(falta)}</p>
        </div>
      </div>
      <p className="text-sm text-ink/70">
        O valor por semana mostra quanto cada semana precisa render só pra cobrir as fixas. Ao marcar como paga, o valor entra nos lançamentos e abate o lucro.
      </p>

      <SectionTitle aside={<button onClick={onNew} className="link font-semibold">Nova despesa fixa</button>}>Despesas fixas</SectionTitle>
      {ativas.length > 0 && (
        <button
          onClick={() => downloadICS('renova-despesas-fixas.ics', ativas.map(fixedEvent))}
          className="btn btn-line w-full sm:w-auto"
        >
          Criar lembretes de vencimento no calendário do celular
        </button>
      )}

      {list.length === 0 ? (
        <div className="space-y-3 py-4">
          <p className="text-sm text-ink/70">Cadastre o que a Renova paga todo mês, como aluguel, internet, contador e imposto.</p>
          <button onClick={onNew} className="btn btn-primary">Nova despesa fixa</button>
        </div>
      ) : (
        <ul>
          {sorted.map((f) => (
            <li key={f.id} className="border-b border-ink/10 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{f.nome}</p>
                  <p className="mt-1 text-sm text-ink/70">
                    <Mark color={STATE[f.state].color}>{stateText(f)}</Mark>
                  </p>
                </div>
                <p className="shrink-0 text-right font-bold">{brl(f.valor)}</p>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                {f.state === 'paga' ? (
                  <button onClick={() => onUndo(f)} className="link">Desfazer pagamento</button>
                ) : f.ativa ? (
                  <button onClick={() => onPay(f)} className="btn btn-primary">Marcar como paga</button>
                ) : null}
                <button onClick={() => onEdit(f)} className="link">Editar</button>
                {f.ativa && (
                  <button onClick={() => downloadICS(`renova-${f.nome.slice(0, 20)}.ics`, [fixedEvent(f)])} className="link">
                    Lembrete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
