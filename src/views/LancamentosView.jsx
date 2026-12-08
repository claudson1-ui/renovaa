import React, { useMemo, useState } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import { brl, formatDateBR } from '../utils/finance';

export default function LancamentosView({ transactions, typeMeta, periodText, onEdit, onDelete }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return transactions.filter((t) => {
      if (cat !== 'todas' && t.tipo !== cat) return false;
      if (!term) return true;
      return `${t.descricao} ${t.obra}`.toLowerCase().includes(term);
    });
  }, [transactions, q, cat]);

  const entradas = list.filter((t) => t.tipo === 'receita').reduce((a, t) => a + Number(t.valor), 0);
  const saidas = list.filter((t) => t.tipo !== 'receita').reduce((a, t) => a + Number(t.valor), 0);

  return (
    <div className="space-y-4 pt-6">
      <h1 className="sr-only">Lançamentos</h1>
      <p className="text-sm text-ink/70">{periodText}</p>

      <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
        <div>
          <label htmlFor="busca" className="sr-only">Buscar</label>
          <input id="busca" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por descrição ou obra" className="field" />
        </div>
        <div>
          <label htmlFor="cat" className="sr-only">Categoria</label>
          <select id="cat" value={cat} onChange={(e) => setCat(e.target.value)} className="field">
            <option value="todas">Todas as categorias</option>
            {Object.entries(typeMeta).map(([k, m]) => (
              <option key={k} value={k}>{m.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-pos pl-3">
          <p className="text-ink/70">Entradas</p>
          <p className="break-words text-lg font-bold">{brl(entradas)}</p>
        </div>
        <div className="min-w-0 border-l-4 border-ink pl-3">
          <p className="text-ink/70">Saídas</p>
          <p className="break-words text-lg font-bold">{brl(saidas)}</p>
        </div>
      </div>

      <SectionTitle aside={<span className="text-sm text-ink/60">{list.length} lançamentos</span>}>Lançamentos</SectionTitle>

      {list.length === 0 ? (
        <Empty>Nada encontrado neste período. Toque em Novo lançamento para começar.</Empty>
      ) : (
        <ul>
          {list.map((t) => {
            const meta = typeMeta[t.tipo] || { label: t.tipo, color: '#0F1E3D' };
            const isPos = t.tipo === 'receita';
            return (
              <li key={t.id} className="flex justify-between gap-4 border-b border-ink/10 py-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{t.descricao}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink/70">
                    <Mark color={meta.color}>{meta.label}</Mark>
                    <span className="break-words">{t.obra}</span>
                    <span>{formatDateBR(t.data)}</span>
                    {t.contestado && <span className="font-semibold text-neg">Contestado</span>}
                  </div>
                  {t.created_by_email && <p className="mt-0.5 break-all text-xs text-ink/50">{t.created_by_email}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className={`font-bold ${isPos ? 'text-pos' : ''}`}>
                    {isPos ? '+' : '−'} {brl(t.valor)}
                  </p>
                  <div className="flex justify-end gap-4">
                    <button onClick={() => onEdit(t)} className="link">Editar</button>
                    <button onClick={() => onDelete(t.id)} className="link">Excluir</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
