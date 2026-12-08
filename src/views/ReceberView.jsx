import React, { useMemo, useState } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import { brl, formatDateBR, receivableProgress, cobrancaText, whatsappLink } from '../utils/finance';

const STATE = {
  recebida: '#1F7A4D',
  atrasada: '#B42318',
  proxima: '#F5B800',
  aberta: '#8FA3C7',
};

function stateText(r) {
  if (r.state === 'recebida') return 'Recebida';
  if (r.state === 'atrasada') return `Atrasada há ${Math.abs(r.diff)} ${Math.abs(r.diff) === 1 ? 'dia' : 'dias'}`;
  if (r.state === 'proxima') return r.diff === 0 ? 'Vence hoje' : `Vence em ${r.diff} ${r.diff === 1 ? 'dia' : 'dias'}`;
  if (r.vencimento) return `Vence em ${formatDateBR(r.vencimento)}`;
  return 'Sem data combinada';
}

const FILTERS = [['abertas', 'Em aberto'], ['recebidas', 'Recebidas'], ['todas', 'Todas']];

export default function ReceberView({ receivables, transactions, hasApprovedQuotes, onNew, onEdit, onReceive, onGenerate, onCopy }) {
  const [filter, setFilter] = useState('abertas');

  const list = useMemo(() => receivables.map((r) => receivableProgress(r, transactions)), [receivables, transactions]);
  const abertas = list.filter((r) => r.state !== 'recebida');
  const faltaTotal = abertas.reduce((a, r) => a + r.falta, 0);
  const atrasadoTotal = abertas.filter((r) => r.state === 'atrasada').reduce((a, r) => a + r.falta, 0);

  const shown = useMemo(() => {
    const f = list.filter((r) => (filter === 'todas' ? true : filter === 'abertas' ? r.state !== 'recebida' : r.state === 'recebida'));
    const order = { atrasada: 0, proxima: 1, aberta: 2, recebida: 3 };
    return f.sort((a, b) => order[a.state] - order[b.state] || (a.vencimento || '9999').localeCompare(b.vencimento || '9999'));
  }, [list, filter]);

  function cobrar(r) {
    const text = cobrancaText(r);
    const link = whatsappLink(r.telefone, text);
    if (link) window.open(link, '_blank', 'noopener');
    else onCopy(text, 'Sem telefone cadastrado. Mensagem copiada, é só colar no WhatsApp.');
  }

  return (
    <div className="space-y-4 pt-6">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-pos pl-3">
          <p className="text-ink/70">Falta receber</p>
          <p className="break-words text-lg font-bold">{brl(faltaTotal)}</p>
        </div>
        <div className="min-w-0 border-l-4 border-neg pl-3">
          <p className="text-ink/70">Em atraso</p>
          <p className="break-words text-lg font-bold">{brl(atrasadoTotal)}</p>
        </div>
      </div>

      <SectionTitle aside={<button onClick={onNew} className="link font-semibold">Nova parcela</button>}>
        Parcelas a receber
      </SectionTitle>
      <p className="text-sm text-ink/70">
        O que os clientes ainda vão pagar. Cada recebimento entra como entrada de obra nos lançamentos, e o botão de cobrança abre o WhatsApp do cliente com a mensagem pronta.
      </p>

      {hasApprovedQuotes && (
        <button onClick={onGenerate} className="btn btn-line w-full sm:w-auto">
          Gerar parcelas de um orçamento aprovado
        </button>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)} className={`chip ${filter === v ? 'chip-on' : ''}`} aria-pressed={filter === v}>
            {l}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="space-y-3 py-2">
          <p className="text-sm text-ink/70">
            Nenhuma parcela ainda. Aprove um orçamento e gere as parcelas, ou cadastre uma à mão, por exemplo R$ 1.500 que o cliente vai pagar na sexta.
          </p>
          <button onClick={onNew} className="btn btn-primary">Nova parcela</button>
        </div>
      ) : shown.length === 0 ? (
        <Empty>Nada neste filtro.</Empty>
      ) : (
        <ul>
          {shown.map((r) => (
            <li key={r.id} className="border-b border-ink/10 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{r.cliente}</p>
                  <p className="break-words text-sm text-ink/70">
                    {r.descricao}
                    {r.obra && r.obra !== 'Geral / Empresa' ? `, ${r.obra}` : ''}
                  </p>
                </div>
                <p className="shrink-0 text-right font-bold">{brl(r.total)}</p>
              </div>

              <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r.pct)} aria-label={`Recebido ${Math.round(r.pct)}%`}>
                <div className="h-2.5 w-full bg-ink/10">
                  <div className={`h-full ${r.state === 'recebida' ? 'bg-pos' : 'bg-ink'}`} style={{ width: `${r.pct}%` }} />
                </div>
                <p className="mt-1.5 text-sm">
                  Recebido <strong>{brl(r.recebido)}</strong> de {brl(r.total)}
                  {r.falta > 0 && <span>, falta <strong>{brl(r.falta)}</strong></span>}
                </p>
              </div>

              <p className="mt-1 text-sm text-ink/70">
                <Mark color={STATE[r.state]}>{stateText(r)}</Mark>
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                {r.falta > 0 && (
                  <>
                    <button onClick={() => onReceive(r)} className="btn btn-primary">Registrar recebimento</button>
                    <button onClick={() => cobrar(r)} className="btn btn-line">
                      {r.state === 'atrasada' ? 'Cobrar no WhatsApp' : 'Lembrar no WhatsApp'}
                    </button>
                  </>
                )}
                <button onClick={() => onEdit(r)} className="link">Editar</button>
              </div>
              {r.falta > 0 && !whatsappLink(r.telefone, 'x') && (
                <p className="mt-1 text-sm text-ink/60">Sem telefone: a mensagem será copiada. Cadastre o número em Editar.</p>
              )}

              {r.recebimentos.length > 0 && (
                <details className="mt-2 text-sm">
                  <summary className="min-h-[36px] cursor-pointer text-ink/70">Ver recebimentos ({r.recebimentos.length})</summary>
                  <ul className="mt-1 space-y-1">
                    {r.recebimentos.map((t) => (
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
    </div>
  );
}
