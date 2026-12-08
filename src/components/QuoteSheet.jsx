import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from './ui';
import { brl, fmtQtd, formatDateBR, quoteTotals, QUOTE_STATUS } from '../utils/finance';

function DocLogo() {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="display text-2xl leading-none">Renova</p>;
  return <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Renova" onError={() => setFailed(true)} className="h-14 w-auto" />;
}

// Documento do orçamento: aparece na tela e é o que sai na impressão/PDF
export function QuoteDoc({ q }) {
  const { subtotal, desconto, total } = quoteTotals(q);
  const itens = Array.isArray(q.itens) ? q.itens : [];
  const created = q.created_at ? formatDateBR(q.created_at.slice(0, 10)) : '';
  return (
    <article className="break-words bg-white p-1 text-[15px] leading-relaxed text-black">
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div>
          <DocLogo />
          <p className="mt-1 text-sm text-black/70">Pinturas e acabamentos</p>
          <p className="text-sm text-black/70">@renova.sjt</p>
        </div>
        <div className="text-right">
          <p className="display whitespace-nowrap text-lg">Orçamento nº {q.id}</p>
          {created && <p className="text-sm text-black/70">{created}</p>}
        </div>
      </header>

      <section className="mt-4 text-sm">
        <p><strong>Cliente:</strong> {q.cliente}</p>
        {q.telefone && <p><strong>Telefone:</strong> {q.telefone}</p>}
        {q.obra && <p><strong>Obra:</strong> {q.obra}</p>}
        {q.endereco && <p><strong>Endereço:</strong> {q.endereco}</p>}
      </section>

      <ul className="mt-4 border-t border-black/30">
        {itens.map((i, idx) => (
          <li key={idx} className="flex items-baseline justify-between gap-4 border-b border-black/15 py-2">
            <div className="min-w-0">
              <p className="font-semibold">{i.descricao}</p>
              <p className="text-sm text-black/70">
                {fmtQtd(i.qtd)} {i.unidade} × {brl(i.preco)}
              </p>
            </div>
            <p className="shrink-0 font-semibold">{brl((Number(i.qtd) || 0) * (Number(i.preco) || 0))}</p>
          </li>
        ))}
      </ul>

      <section className="mt-3 ml-auto max-w-xs text-sm">
        {desconto > 0 && (
          <>
            <div className="flex justify-between gap-4"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
            <div className="flex justify-between gap-4"><span>Desconto</span><span>− {brl(desconto)}</span></div>
          </>
        )}
        <div className="mt-1 flex justify-between gap-4 border-t-2 border-black pt-2 text-lg font-bold">
          <span>Total</span>
          <span>{brl(total)}</span>
        </div>
      </section>

      <section className="mt-5 space-y-1 text-sm">
        {q.prazo && <p><strong>Prazo de execução:</strong> {q.prazo}</p>}
        {q.pagamento && <p><strong>Pagamento:</strong> {q.pagamento}</p>}
        {q.validade && <p><strong>Válido até:</strong> {formatDateBR(q.validade)}</p>}
        {q.observacoes && <p className="whitespace-pre-line pt-2">{q.observacoes}</p>}
      </section>

      <footer className="mt-12 grid grid-cols-2 gap-8 text-center text-xs text-black/70">
        <p className="border-t border-black pt-1">Renova</p>
        <p className="border-t border-black pt-1">{q.cliente}</p>
      </footer>
    </article>
  );
}

export default function QuoteSheet({ open, onClose, quote, onEdit, onCopy }) {
  if (!open || !quote) return null;
  const st = QUOTE_STATUS[quote.status];
  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        wide
        title={`Orçamento nº ${quote.id}`}
        footer={
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button onClick={() => window.print()} className="btn btn-primary">
              Imprimir ou salvar PDF
            </button>
            <button onClick={() => onCopy(quote)} className="btn btn-line">
              Copiar para WhatsApp
            </button>
            <button onClick={() => onEdit(quote)} className="btn btn-line">
              Editar
            </button>
          </div>
        }
      >
        {st && (
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <span className="h-2.5 w-2.5" style={{ background: st.color }} />
            {st.label}
          </p>
        )}
        <div className="border border-ink/15 p-4">
          <QuoteDoc q={quote} />
        </div>
      </Sheet>
      {createPortal(
        <div id="print-root">
          <QuoteDoc q={quote} />
        </div>,
        document.body
      )}
    </>
  );
}
