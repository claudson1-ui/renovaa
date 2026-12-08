import React, { useMemo, useState } from 'react';
import { Sheet } from './ui';
import { addDays, brl, getTodayLocal, quoteTotals, quoteMargin } from '../utils/finance';

const UNITS = ['m²', 'm', 'un', 'dia', 'verba'];
const QUICK = [
  ['Massa corrida', 'm²'],
  ['Pintura interna', 'm²'],
  ['Pintura externa', 'm²'],
  ['Textura', 'm²'],
  ['Grafiato', 'm²'],
  ['Selador e fundo', 'm²'],
  ['Mão de obra', 'dia'],
  ['Material', 'verba'],
];

let uid = 0;
const newItem = (descricao = '', unidade = 'm²') => ({ key: `i${Date.now()}${uid++}`, descricao, unidade, qtd: '', preco: '' });

export function emptyQuote() {
  return {
    id: null,
    cliente: '',
    telefone: '',
    endereco: '',
    obra: '',
    status: 'rascunho',
    validade: addDays(getTodayLocal(), 15),
    desconto: '',
    custo_estimado: '',
    prazo: '',
    pagamento: '',
    observacoes: '',
    itens: [newItem()],
  };
}

export function quoteToDraft(q) {
  return {
    ...emptyQuote(),
    ...q,
    telefone: q.telefone || '',
    endereco: q.endereco || '',
    validade: q.validade || '',
    desconto: q.desconto ? String(q.desconto) : '',
    custo_estimado: q.custo_estimado === null || q.custo_estimado === undefined ? '' : String(q.custo_estimado),
    prazo: q.prazo || '',
    pagamento: q.pagamento || '',
    observacoes: q.observacoes || '',
    itens: (q.itens || []).length
      ? q.itens.map((i) => ({ ...newItem(), ...i, qtd: String(i.qtd ?? ''), preco: String(i.preco ?? '') }))
      : [newItem()],
  };
}

export default function QuoteEditor({ open, onClose, draft, setDraft, onSave, saving, pastDescriptions }) {
  const [error, setError] = useState('');
  const totals = useMemo(() => quoteTotals(draft), [draft]);
  const margin = useMemo(() => quoteMargin({ ...draft, itens: draft.itens.map((i) => ({ qtd: parseFloat(String(i.qtd).replace(',', '.')) || 0, preco: parseFloat(String(i.preco).replace(',', '.')) || 0 })), custo_estimado: String(draft.custo_estimado).replace(',', '.') }), [draft]);

  const setItem = (key, patch) =>
    setDraft({ ...draft, itens: draft.itens.map((i) => (i.key === key ? { ...i, ...patch } : i)) });
  const removeItem = (key) => {
    const rest = draft.itens.filter((i) => i.key !== key);
    setDraft({ ...draft, itens: rest.length ? rest : [newItem()] });
  };
  const addItem = (descricao = '', unidade = 'm²') => {
    // reaproveita a primeira linha se ela ainda está vazia
    const first = draft.itens[0];
    if (draft.itens.length === 1 && !first.descricao && !first.qtd && !first.preco) {
      setDraft({ ...draft, itens: [{ ...first, descricao, unidade }] });
    } else {
      setDraft({ ...draft, itens: [...draft.itens, newItem(descricao, unidade)] });
    }
  };

  function submit(e) {
    e.preventDefault();
    const itens = draft.itens
      .filter((i) => i.descricao.trim())
      .map(({ key, ...i }) => ({
        descricao: i.descricao.trim(),
        unidade: i.unidade,
        qtd: parseFloat(String(i.qtd).replace(',', '.')) || 0,
        preco: parseFloat(String(i.preco).replace(',', '.')) || 0,
      }));
    if (itens.length === 0) {
      setError('Adicione pelo menos um item com descrição.');
      return;
    }
    if (itens.some((i) => i.qtd <= 0 || i.preco <= 0)) {
      setError('Preencha quantidade e preço de todos os itens.');
      return;
    }
    setError('');
    onSave({ ...draft, itens });
  }

  const field = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title={draft.id ? `Editar orçamento nº ${draft.id}` : 'Novo orçamento'}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-ink/60">Total</p>
            <p className="display break-words text-xl">{brl(totals.total)}</p>
          </div>
          <button type="submit" form="quote-form" disabled={saving} className="btn btn-primary shrink-0">
            {saving ? 'Salvando…' : 'Salvar orçamento'}
          </button>
        </div>
      }
    >
      <form id="quote-form" onSubmit={submit} className="space-y-6">
        <div className="space-y-4">
          <div>
            <label htmlFor="q-cliente" className="label">Cliente</label>
            <input id="q-cliente" required value={draft.cliente} onChange={field('cliente')} className="field" placeholder="Nome do cliente" />
          </div>
          <div>
            <label htmlFor="q-tel" className="label">Telefone</label>
            <input id="q-tel" type="tel" inputMode="tel" value={draft.telefone} onChange={field('telefone')} className="field" placeholder="(82) 90000-0000" />
          </div>
          <div>
            <label htmlFor="q-obra" className="label">Nome da obra</label>
            <input id="q-obra" value={draft.obra} onChange={field('obra')} className="field" placeholder="Apto Centro (se vazio, usa o nome do cliente)" />
          </div>
          <div>
            <label htmlFor="q-end" className="label">Endereço da obra</label>
            <input id="q-end" value={draft.endereco} onChange={field('endereco')} className="field" />
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="display text-lg">Itens</h4>
          <div className="flex flex-wrap gap-2" aria-label="Adicionar serviço comum">
            {QUICK.map(([nome, un]) => (
              <button key={nome} type="button" onClick={() => addItem(nome, un)} className="chip">
                {nome}
              </button>
            ))}
          </div>

          <ul className="space-y-3">
            {draft.itens.map((i) => {
              const sub = (parseFloat(String(i.qtd).replace(',', '.')) || 0) * (parseFloat(String(i.preco).replace(',', '.')) || 0);
              return (
                <li key={i.key} className="border border-ink/20 p-3">
                  <input
                    aria-label="Descrição do item"
                    list="quote-descs"
                    value={i.descricao}
                    onChange={(e) => setItem(i.key, { descricao: e.target.value })}
                    placeholder="Ex.: Pintura interna, 2 demãos"
                    className="field"
                  />
                  <div className="mt-2 grid grid-cols-[1fr_5.5rem_1fr] gap-2">
                    <div className="min-w-0">
                      <label className="text-xs text-ink/70">Quantidade</label>
                      <input type="number" inputMode="decimal" step="any" min="0" value={i.qtd} onChange={(e) => setItem(i.key, { qtd: e.target.value })} className="field" />
                    </div>
                    <div className="min-w-0">
                      <label className="text-xs text-ink/70">Unidade</label>
                      <select value={i.unidade} onChange={(e) => setItem(i.key, { unidade: e.target.value })} className="field px-2">
                        {UNITS.map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="text-xs text-ink/70">Preço (R$)</label>
                      <input type="number" inputMode="decimal" step="0.01" min="0" value={i.preco} onChange={(e) => setItem(i.key, { preco: e.target.value })} className="field" />
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words text-sm text-ink/70">
                      Subtotal <strong className="text-ink">{brl(sub)}</strong>
                    </span>
                    <button type="button" onClick={() => removeItem(i.key)} className="link shrink-0">
                      Remover
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <datalist id="quote-descs">
            {pastDescriptions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <button type="button" onClick={() => addItem()} className="btn btn-line w-full">
            Adicionar item
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="q-desc" className="label">Desconto (R$)</label>
            <input id="q-desc" type="number" inputMode="decimal" step="0.01" min="0" value={draft.desconto} onChange={field('desconto')} className="field" placeholder="0,00" />
          </div>
          <div className="border-l-4 border-sun bg-paper px-3 py-3">
            <label htmlFor="q-custo" className="label">Custo estimado da obra (R$), só para vocês</label>
            <input id="q-custo" type="number" inputMode="decimal" step="0.01" min="0" value={draft.custo_estimado} onChange={field('custo_estimado')} className="field" placeholder="Material + mão de obra que você espera gastar" />
            <p className="mt-1 text-sm text-ink/70">Não aparece no orçamento do cliente. O painel compara com o que for gasto na obra.</p>
            {margin && (
              <p className={`mt-1 text-sm font-semibold ${margin.lucro < 0 ? 'text-neg' : ''}`}>
                Margem prevista: {margin.pct.toFixed(0)}% ({brl(margin.lucro)} de lucro)
              </p>
            )}
          </div>
          <div>
            <label htmlFor="q-prazo" className="label">Prazo de execução</label>
            <input id="q-prazo" value={draft.prazo} onChange={field('prazo')} className="field" placeholder="7 dias úteis" />
          </div>
          <div>
            <label htmlFor="q-pag" className="label">Forma de pagamento</label>
            <input id="q-pag" value={draft.pagamento} onChange={field('pagamento')} className="field" placeholder="50% na entrada e 50% na entrega" />
          </div>
          <div>
            <label htmlFor="q-val" className="label">Válido até</label>
            <input id="q-val" type="date" value={draft.validade} onChange={field('validade')} className="field" />
          </div>
          <div>
            <label htmlFor="q-obs" className="label">Observações</label>
            <textarea id="q-obs" rows={3} value={draft.observacoes} onChange={field('observacoes')} className="field" placeholder="Material incluso, limpeza ao final, etc." />
          </div>
          <div>
            <label htmlFor="q-status" className="label">Situação</label>
            <select id="q-status" value={draft.status} onChange={field('status')} className="field">
              <option value="rascunho">Rascunho</option>
              <option value="enviado">Enviado ao cliente</option>
              <option value="aprovado">Aprovado</option>
              <option value="recusado">Recusado</option>
            </select>
          </div>
        </div>

        {error && (
          <p role="alert" className="border-l-4 border-neg bg-paper px-3 py-2 text-sm text-neg">
            {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}
