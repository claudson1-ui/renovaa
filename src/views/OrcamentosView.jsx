import React, { useMemo, useState } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import { brl, formatDateBR, quoteTotals, quoteMargin, QUOTE_STATUS } from '../utils/finance';

const FILTERS = [['todos', 'Todos'], ['rascunho', 'Rascunho'], ['enviado', 'Enviados'], ['aprovado', 'Aprovados'], ['recusado', 'Recusados']];

export default function OrcamentosView({ quotes, onNew, onView, onEdit, onDuplicate, onDelete, onStatus, onEntrada }) {
  const [filter, setFilter] = useState('todos');
  const [q, setQ] = useState('');

  const sum = (st) => quotes.filter((x) => x.status === st).reduce((a, x) => a + quoteTotals(x).total, 0);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return quotes.filter((x) => {
      if (filter !== 'todos' && x.status !== filter) return false;
      if (!term) return true;
      return `${x.cliente} ${x.obra}`.toLowerCase().includes(term);
    });
  }, [quotes, filter, q]);

  return (
    <div className="space-y-4 pt-6">
      <h1 className="sr-only">Orçamentos</h1>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-brand pl-3">
          <p className="text-ink/70">Esperando resposta</p>
          <p className="break-words text-lg font-bold">{brl(sum('enviado'))}</p>
        </div>
        <div className="min-w-0 border-l-4 border-pos pl-3">
          <p className="text-ink/70">Aprovados</p>
          <p className="break-words text-lg font-bold">{brl(sum('aprovado'))}</p>
        </div>
      </div>

      <div>
        <label htmlFor="busca-orc" className="sr-only">Buscar orçamento</label>
        <input id="busca-orc" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por cliente ou obra" className="field" />
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)} className={`chip ${filter === v ? 'chip-on' : ''}`} aria-pressed={filter === v}>
            {l}
          </button>
        ))}
      </div>

      <SectionTitle aside={<span className="text-sm text-ink/60">{list.length} orçamentos</span>}>Orçamentos</SectionTitle>

      {quotes.length === 0 ? (
        <div className="space-y-3 py-4">
          <p className="text-sm text-ink/70">Nenhum orçamento ainda. Monte o primeiro com os serviços e valores da Renova.</p>
          <button onClick={onNew} className="btn btn-primary">Novo orçamento</button>
        </div>
      ) : list.length === 0 ? (
        <Empty>Nenhum orçamento nesse filtro.</Empty>
      ) : (
        <ul>
          {list.map((x) => {
            const { total } = quoteTotals(x);
            const st = QUOTE_STATUS[x.status] || QUOTE_STATUS.rascunho;
            const mg = quoteMargin(x);
            return (
              <li key={x.id} className="border-b border-ink/10 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{x.cliente}</p>
                    <p className="break-words text-sm text-ink/70">{x.obra}</p>
                    <p className="mt-1 text-sm text-ink/60">
                      Nº {x.id}, criado em {formatDateBR(x.created_at.slice(0, 10))}
                    </p>
                    {x.validade && <p className="text-sm text-ink/60">Válido até {formatDateBR(x.validade)}</p>}
                    {mg && (
                      <p className={`text-sm ${mg.lucro < 0 ? 'font-semibold text-neg' : 'text-ink/60'}`}>
                        Margem prevista {mg.pct.toFixed(0)}% ({brl(mg.lucro)})
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 text-right text-lg font-bold">{brl(total)}</p>
                </div>

                <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                  <label className="sr-only" htmlFor={`st-${x.id}`}>Situação</label>
                  <span className="flex items-center gap-2">
                    <Mark color={st.color}> </Mark>
                    <select id={`st-${x.id}`} value={x.status} onChange={(e) => onStatus(x, e.target.value)} className="field !w-auto !py-1.5 font-semibold">
                      <option value="rascunho">Rascunho</option>
                      <option value="enviado">Enviado</option>
                      <option value="aprovado">Aprovado</option>
                      <option value="recusado">Recusado</option>
                    </select>
                  </span>
                  <div className="flex justify-between sm:justify-start sm:gap-4">
                    <button onClick={() => onView(x)} className="link font-semibold">Abrir</button>
                    <button onClick={() => onEdit(x)} className="link">Editar</button>
                    <button onClick={() => onDuplicate(x)} className="link">Duplicar</button>
                    <button onClick={() => onDelete(x.id)} className="link">Excluir</button>
                  </div>
                </div>

                {x.status === 'aprovado' && (
                  <button onClick={() => onEntrada(x)} className="btn btn-line mt-2 w-full sm:w-auto">
                    Lançar entrada deste orçamento
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
