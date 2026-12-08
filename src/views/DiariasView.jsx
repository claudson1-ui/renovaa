import React, { useMemo, useState } from 'react';
import { SectionTitle, Empty } from '../components/ui';
import { addDays, brl, dowLabel, fmtDias, formatWeekLabel, getTodayLocal, getWeekStart, groupForClosing, weekByWorker, weekDays, weekSummaryText } from '../utils/finance';

function cellStyle(total, locked) {
  if (total <= 0) return 'border border-ink/25 bg-white text-ink/40';
  const base = total >= 1 ? 'bg-ink text-white' : 'bg-sun text-ink';
  return `${base} ${locked ? 'opacity-60' : ''}`;
}

const cellText = (total) => (total <= 0 ? '+' : total === 0.5 ? '½' : String(total).replace('.', ','));

export default function DiariasView({ workers, logs, existingObras, onToggle, onNewWorker, onEditWorker, onCloseWeek, onCopy }) {
  const thisMonday = getWeekStart(getTodayLocal());
  const [week, setWeek] = useState(thisMonday);
  const [obra, setObra] = useState('');
  const days = weekDays(week);
  const today = getTodayLocal();

  const ativos = workers.filter((w) => w.ativo);
  const rows = useMemo(() => weekByWorker(ativos, logs, week), [workers, logs, week]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalSemana = rows.reduce((a, r) => a + r.valor, 0);
  const totalDias = rows.reduce((a, r) => a + r.dias, 0);
  const groups = useMemo(() => groupForClosing(workers, logs, week), [workers, logs, week]);
  const aFechar = groups.reduce((a, g) => a + g.valor, 0);

  return (
    <div className="space-y-4 pt-6">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-ink pl-3">
          <p className="text-ink/70">Diárias da semana</p>
          <p className="break-words text-lg font-bold">{brl(totalSemana)}</p>
          <p className="text-ink/60">{fmtDias(totalDias)}</p>
        </div>
        <div className="min-w-0 border-l-4 border-sun pl-3">
          <p className="text-ink/70">Ainda sem fechar</p>
          <p className="break-words text-lg font-bold">{brl(aFechar)}</p>
        </div>
      </div>

      <SectionTitle aside={<button onClick={onNewWorker} className="link font-semibold">Novo funcionário</button>}>
        Diárias por semana
      </SectionTitle>

      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setWeek(addDays(week, -7))} className="chip" aria-label="Semana anterior">‹</button>
        <p className="min-w-0 break-words text-center text-sm font-semibold">{formatWeekLabel(week)}</p>
        <button onClick={() => setWeek(addDays(week, 7))} className="chip" aria-label="Próxima semana">›</button>
      </div>
      {week !== thisMonday && (
        <button onClick={() => setWeek(thisMonday)} className="link">Voltar para a semana atual</button>
      )}

      {ativos.length === 0 ? (
        <div className="space-y-3 py-2">
          <p className="text-sm text-ink/70">Nenhum funcionário ainda. Cadastre cada pessoa com o valor da diária e depois é só tocar nos dias trabalhados.</p>
          <button onClick={onNewWorker} className="btn btn-primary">Novo funcionário</button>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="dia-obra" className="label">Obra dos próximos toques</label>
            <input id="dia-obra" list="obras-datalist-d" value={obra} onChange={(e) => setObra(e.target.value)} placeholder="Geral / Empresa" className="field" />
            <datalist id="obras-datalist-d">
              {existingObras.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
            <p className="mt-1 text-sm text-ink/60">Toque no dia: 1 diária, toque de novo: meia, de novo: apaga.</p>
          </div>

          <ul>
            {rows.map((r) => (
              <li key={r.worker.id} className="border-b border-ink/10 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{r.worker.nome}</p>
                    <p className="text-sm text-ink/70">Diária de {brl(r.worker.valor_diaria)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold">{brl(r.valor)}</p>
                    <p className="text-sm text-ink/60">{fmtDias(r.dias)}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1">
                  {days.map((d, i) => {
                    const mine = r.logs.filter((l) => l.data === d);
                    const total = mine.reduce((a, l) => a + Number(l.qtd), 0);
                    const locked = mine.length > 0 && mine.every((l) => l.payable_id);
                    return (
                      <div key={d} className="min-w-0 text-center">
                        <p className={`text-[11px] ${d === today ? 'font-bold text-ink' : 'text-ink/60'}`}>{dowLabel(i)}</p>
                        <button
                          type="button"
                          onClick={() => onToggle(r.worker, d, obra)}
                          aria-label={`${r.worker.nome}, ${dowLabel(i)} ${d.slice(8, 10)}/${d.slice(5, 7)}: ${total > 0 ? fmtDias(total) : 'sem diária'}${locked ? ', já fechado' : ''}`}
                          className={`mt-0.5 flex min-h-[44px] w-full items-center justify-center rounded text-base font-bold ${cellStyle(total, locked)} ${d === today ? 'ring-2 ring-brand ring-offset-1' : ''}`}
                        >
                          {cellText(total)}
                        </button>
                        <p className="text-[11px] text-ink/50">{d.slice(8, 10)}</p>
                      </div>
                    );
                  })}
                </div>

                {Object.keys(r.obras).length > 0 && (
                  <p className="mt-2 break-words text-sm text-ink/70">
                    {Object.entries(r.obras).map(([o, q]) => `${o}: ${fmtDias(q)}`).join(' · ')}
                  </p>
                )}
                {r.logs.some((l) => l.payable_id) && (
                  <p className="mt-1 text-sm text-ink/60">
                    {r.abertos.length === 0 ? 'Semana fechada: conta criada em Contas, A pagar.' : 'Parte dos dias já foi fechada (cinza).'}
                  </p>
                )}
                <button onClick={() => onEditWorker(r.worker)} className="link mt-1">Editar</button>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button onClick={() => onCloseWeek(week, groups)} disabled={groups.length === 0} className="btn btn-primary w-full sm:w-auto">
              {groups.length === 0 ? 'Nada para fechar nesta semana' : 'Fechar a semana e gerar contas a pagar'}
            </button>
            <button onClick={() => onCopy(weekSummaryText(rows, week), 'Resumo das diárias copiado. É só colar no WhatsApp.')} disabled={totalDias === 0} className="btn btn-line w-full sm:w-auto">
              Copiar resumo para o WhatsApp
            </button>
          </div>
        </>
      )}

      {workers.some((w) => !w.ativo) && (
        <details className="text-sm">
          <summary className="min-h-[36px] cursor-pointer text-ink/70">Funcionários inativos ({workers.filter((w) => !w.ativo).length})</summary>
          <ul className="mt-1">
            {workers.filter((w) => !w.ativo).map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-1">
                <span className="min-w-0 break-words">{w.nome}</span>
                <button onClick={() => onEditWorker(w)} className="link">Editar</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {ativos.length === 0 && workers.length > 0 && <Empty>Todos os funcionários estão inativos.</Empty>}
    </div>
  );
}
