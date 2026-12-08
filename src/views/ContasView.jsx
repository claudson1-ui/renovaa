import React, { useMemo, useState } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import FixasView from './FixasView';
import ReceberView from './ReceberView';
import DiariasView from './DiariasView';
import { brl, formatDateBR, payableProgress, getTodayLocal, addDays } from '../utils/finance';
import { downloadICS } from '../utils/ics';

const STATE = {
  quitada: '#1F7A4D',
  vencida: '#B42318',
  proxima: '#F5B800',
  aberta: '#8FA3C7',
};

function stateText(p) {
  if (p.state === 'quitada') return 'Quitada';
  if (p.state === 'vencida') return `Atrasada há ${Math.abs(p.diff)} ${Math.abs(p.diff) === 1 ? 'dia' : 'dias'}`;
  if (p.state === 'proxima') return p.diff === 0 ? 'Vence hoje' : `Vence em ${p.diff} ${p.diff === 1 ? 'dia' : 'dias'}`;
  if (p.vencimento) return `Combinado até ${formatDateBR(p.vencimento)}`;
  return 'Em aberto';
}

const FILTERS = [['abertas', 'Em aberto'], ['quitadas', 'Quitadas'], ['todas', 'Todas']];

export default function ContasView({ payables, fixed, transactions, receber, diarias, onNewPayable, onEditPayable, onPay, onNewFixed, onEditFixed, onPayFixed, onUndoFixed }) {
  const [filter, setFilter] = useState('abertas');
  const [side, setSide] = useState(() => (window.location.hash === '#receber' ? 'receber' : 'pagar'));

  const list = useMemo(() => payables.map((p) => payableProgress(p, transactions)), [payables, transactions]);
  const abertas = list.filter((p) => p.state !== 'quitada');
  const faltaTotal = abertas.reduce((a, p) => a + p.falta, 0);
  const pagoTotal = abertas.reduce((a, p) => a + p.pago, 0);

  const shown = useMemo(() => {
    const f = list.filter((p) => (filter === 'todas' ? true : filter === 'abertas' ? p.state !== 'quitada' : p.state === 'quitada'));
    const order = { vencida: 0, proxima: 1, aberta: 2, quitada: 3 };
    return f.sort((a, b) => order[a.state] - order[b.state] || (a.diff ?? 9999) - (b.diff ?? 9999));
  }, [list, filter]);

  const reminder = (p) =>
    downloadICS(`renova-pagar-${p.id}.ics`, [
      {
        uid: `conta-${p.id}`,
        title: `Pagar ${p.beneficiario}: falta ${brl(p.falta)}`,
        date: p.vencimento || addDays(getTodayLocal(), 1),
        desc: p.descricao,
      },
    ]);

  return (
    <div className="space-y-10 pt-6">
      <h1 className="sr-only">Contas a pagar, a receber e despesas fixas</h1>

      <div className="flex gap-2" role="group" aria-label="Escolher lista">
        <button onClick={() => setSide('pagar')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'pagar' ? 'chip-on' : ''}`} aria-pressed={side === 'pagar'}>
          A pagar
        </button>
        <button onClick={() => setSide('receber')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'receber' ? 'chip-on' : ''}`} aria-pressed={side === 'receber'} aria-label={receber.atrasadas > 0 ? `A receber, ${receber.atrasadas} atrasadas` : 'A receber'}>
          A receber{receber.atrasadas > 0 ? ` (${receber.atrasadas})` : ''}
        </button>
        <button onClick={() => setSide('diarias')} className={`chip min-w-0 flex-1 justify-center px-2 sm:flex-none sm:px-3 ${side === 'diarias' ? 'chip-on' : ''}`} aria-pressed={side === 'diarias'}>
          Diárias
        </button>
      </div>

      {side === 'diarias' ? (
        <div className="-mt-6">
          <DiariasView
            workers={diarias.workers}
            logs={diarias.logs}
            existingObras={diarias.existingObras}
            onToggle={diarias.onToggle}
            onNewWorker={diarias.onNewWorker}
            onEditWorker={diarias.onEditWorker}
            onCloseWeek={diarias.onCloseWeek}
            onCopy={diarias.onCopy}
          />
        </div>
      ) : side === 'receber' ? (
        <div className="-mt-6">
          <ReceberView
            receivables={receber.list}
            transactions={transactions}
            hasApprovedQuotes={receber.hasApprovedQuotes}
            onNew={receber.onNew}
            onEdit={receber.onEdit}
            onReceive={receber.onReceive}
            onGenerate={receber.onGenerate}
            onCopy={receber.onCopy}
          />
        </div>
      ) : (
      <>
      <section className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="min-w-0 border-l-4 border-neg pl-3">
            <p className="text-ink/70">Falta pagar</p>
            <p className="break-words text-lg font-bold">{brl(faltaTotal)}</p>
          </div>
          <div className="min-w-0 border-l-4 border-pos pl-3">
            <p className="text-ink/70">Já pago dessas contas</p>
            <p className="break-words text-lg font-bold">{brl(pagoTotal)}</p>
          </div>
        </div>

        <SectionTitle aside={<button onClick={onNewPayable} className="link font-semibold">Nova conta a pagar</button>}>
          Contas a pagar
        </SectionTitle>
        <p className="text-sm text-ink/70">
          Para o que você deve a funcionários e fornecedores. Pague aos poucos: cada pagamento entra nos lançamentos e a barra mostra quanto falta.
        </p>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)} className={`chip ${filter === v ? 'chip-on' : ''}`} aria-pressed={filter === v}>
              {l}
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-sm text-ink/70">Nenhuma conta ainda. Cadastre, por exemplo, R$ 200 que você deve a um pintor.</p>
            <button onClick={onNewPayable} className="btn btn-primary">Nova conta a pagar</button>
          </div>
        ) : shown.length === 0 ? (
          <Empty>Nada neste filtro.</Empty>
        ) : (
          <ul>
            {shown.map((p) => (
              <li key={p.id} className="border-b border-ink/10 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{p.beneficiario}</p>
                    <p className="break-words text-sm text-ink/70">{p.descricao}</p>
                  </div>
                  <p className="shrink-0 text-right font-bold">{brl(p.total)}</p>
                </div>

                <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.pct)} aria-label={`Pago ${Math.round(p.pct)}%`}>
                  <div className="h-2.5 w-full bg-ink/10">
                    <div className={`h-full ${p.state === 'quitada' ? 'bg-pos' : 'bg-ink'}`} style={{ width: `${p.pct}%` }} />
                  </div>
                  <p className="mt-1.5 text-sm">
                    Pago <strong>{brl(p.pago)}</strong> de {brl(p.total)}
                    {p.falta > 0 && <span>, falta <strong>{brl(p.falta)}</strong></span>}
                  </p>
                </div>

                <p className="mt-1 text-sm text-ink/70">
                  <Mark color={STATE[p.state]}>{stateText(p)}</Mark>
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {p.falta > 0 && (
                    <button onClick={() => onPay(p)} className="btn btn-primary">Registrar pagamento</button>
                  )}
                  <button onClick={() => onEditPayable(p)} className="link">Editar</button>
                  {p.falta > 0 && <button onClick={() => reminder(p)} className="link">Lembrete</button>}
                </div>

                {p.pagamentos.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="min-h-[36px] cursor-pointer text-ink/70">
                      Ver pagamentos ({p.pagamentos.length})
                    </summary>
                    <ul className="mt-1 space-y-1">
                      {p.pagamentos.map((t) => (
                        <li key={t.id} className="flex justify-between gap-3">
                          <span>{formatDateBR(t.data)}</span>
                          <span className="font-semibold">{brl(t.valor)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <FixasView fixed={fixed} transactions={transactions} onNew={onNewFixed} onEdit={onEditFixed} onPay={onPayFixed} onUndo={onUndoFixed} />
      </>
      )}
    </div>
  );
}
