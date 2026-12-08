import React, { useMemo, useState } from 'react';
import { SectionTitle, Mark, Empty } from '../components/ui';
import { LEAD_STATUS, formatDateBR, getTodayLocal, instagramDM, instagramProfile, leadDue, leadMessage, whatsappLink } from '../utils/finance';

const FILTERS = [
  ['hoje', 'Retornar hoje'],
  ['novos', 'Novos'],
  ['andamento', 'Em andamento'],
  ['fechados', 'Fecharam'],
  ['perdidos', 'Perdidos'],
  ['todos', 'Todos'],
];

function dueText(l, due) {
  if (l.status === 'fechado' || l.status === 'perdido') return null;
  if (!l.proximo_contato) return 'Sem retorno marcado';
  if (due === 'atrasado') return `Retorno atrasado, era ${formatDateBR(l.proximo_contato)}`;
  if (due === 'hoje') return 'Retornar hoje';
  return `Retornar em ${formatDateBR(l.proximo_contato)}`;
}

export default function LeadsView({ leads, quotes, onNew, onBulk, onEdit, onSent, onStatus, onQuote, onCopy, onGroup, onAgenda }) {
  const [filter, setFilter] = useState('hoje');
  const [q, setQ] = useState('');
  const [pending, setPending] = useState(null); // { id, channel }
  const today = getTodayLocal();

  const counts = useMemo(() => {
    const due = leads.filter((l) => ['hoje', 'atrasado'].includes(leadDue(l, today))).length;
    const andamento = leads.filter((l) => ['contatado', 'respondeu', 'orcamento'].includes(l.status)).length;
    return { due, andamento };
  }, [leads, today]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const f = leads.filter((l) => {
      if (term && !`${l.nome} ${l.instagram || ''} ${l.origem || ''}`.toLowerCase().includes(term)) return false;
      if (filter === 'hoje') return ['hoje', 'atrasado'].includes(leadDue(l, today));
      if (filter === 'novos') return l.status === 'novo';
      if (filter === 'andamento') return ['contatado', 'respondeu', 'orcamento'].includes(l.status);
      if (filter === 'fechados') return l.status === 'fechado';
      if (filter === 'perdidos') return l.status === 'perdido';
      return true;
    });
    return f.sort((a, b) => (a.proximo_contato || '9999').localeCompare(b.proximo_contato || '9999') || b.id - a.id);
  }, [leads, filter, q, today]);

  function send(l, msg, channel) {
    if (channel === 'instagram') {
      onCopy(msg.text, 'Mensagem copiada. Cole no direct do Instagram e envie.');
      window.open(instagramDM(l.instagram), '_blank', 'noopener');
    } else {
      window.open(whatsappLink(l.telefone, msg.text), '_blank', 'noopener');
    }
    setPending({ id: l.id, channel });
  }

  return (
    <div className="space-y-4 pt-6">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div className="min-w-0 border-l-4 border-sun pl-3">
          <p className="text-ink/70">Para retornar hoje</p>
          <p className="text-lg font-bold">{counts.due}</p>
        </div>
        <div className="min-w-0 border-l-4 border-brand pl-3">
          <p className="text-ink/70">Em conversa</p>
          <p className="text-lg font-bold">{counts.andamento}</p>
        </div>
      </div>

      <SectionTitle aside={<button onClick={onNew} className="link font-semibold">Novo contato</button>}>Clientes em potencial</SectionTitle>
      <p className="text-sm text-ink/70">
        Cadastre quem pode virar cliente. O painel diz qual mensagem mandar em cada etapa e marca o próximo retorno sozinho. Quem manda a mensagem é você, pelo seu Instagram ou WhatsApp, com um toque.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button onClick={onBulk} className="btn btn-line w-full sm:w-auto">Adicionar vários de uma vez</button>
        <button onClick={onGroup} className="btn btn-line w-full sm:w-auto">Mandar resumo do dia no grupo</button>
        <button onClick={onAgenda} className="btn btn-line w-full sm:w-auto">Colocar tudo na agenda</button>
      </div>

      <div>
        <label htmlFor="busca-lead" className="sr-only">Buscar contato</label>
        <input id="busca-lead" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou @" className="field" />
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)} className={`chip ${filter === v ? 'chip-on' : ''}`} aria-pressed={filter === v}>
            {l}
          </button>
        ))}
      </div>

      {leads.length === 0 ? (
        <div className="space-y-3 py-2">
          <p className="text-sm text-ink/70">Nenhum contato ainda. Comece com arquitetos, engenheiros, imobiliárias e lojas de tinta da região, que indicam serviço o ano todo.</p>
          <button onClick={onNew} className="btn btn-primary">Novo contato</button>
        </div>
      ) : shown.length === 0 ? (
        <Empty>{filter === 'hoje' ? 'Nenhum retorno para hoje. Veja os Novos para começar novas conversas.' : 'Nada neste filtro.'}</Empty>
      ) : (
        <ul>
          {shown.map((l) => {
            const st = LEAD_STATUS[l.status] || LEAD_STATUS.novo;
            const due = leadDue(l, today);
            const quote = l.quote_id ? quotes.find((x) => x.id === l.quote_id) : null;
            const msg = leadMessage(l, quote, today);
            const canIg = Boolean(instagramDM(l.instagram));
            const canWa = Boolean(whatsappLink(l.telefone, 'x'));
            const waiting = pending && pending.id === l.id;
            return (
              <li key={l.id} className="border-b border-ink/10 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{l.nome}</p>
                    <p className="break-words text-sm text-ink/70">
                      {l.tipo === 'parceiro' ? 'Parceiro' : 'Cliente'}
                      {l.origem ? `, ${l.origem}` : ''}
                    </p>
                    {(canIg || l.telefone) && (
                      <p className="break-words text-sm text-ink/70">
                        {canIg && <a href={instagramProfile(l.instagram)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{`@${l.instagram.replace(/^@/, '')}`}</a>}
                        {canIg && l.telefone ? ' · ' : ''}
                        {l.telefone}
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 text-right text-sm"><Mark color={st.color}>{st.label}</Mark></p>
                </div>

                {dueText(l, due) && (
                  <p className={`mt-1 text-sm ${due === 'atrasado' ? 'font-semibold text-neg' : due === 'hoje' ? 'font-semibold' : 'text-ink/70'}`}>{dueText(l, due)}</p>
                )}
                {l.observacoes && <p className="mt-1 break-words text-sm text-ink/60">{l.observacoes}</p>}

                {waiting ? (
                  <div className="mt-3 border-l-4 border-sun bg-white px-3 py-3 text-sm">
                    <p className="font-semibold">Você enviou a mensagem?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button onClick={() => { onSent(l, msg); setPending(null); }} className="btn btn-primary">Sim, enviei</button>
                      <button onClick={() => setPending(null)} className="btn btn-line">Ainda não</button>
                    </div>
                  </div>
                ) : (
                  <>
                    {msg && (
                      <div className="mt-3">
                        <p className="text-sm font-semibold">Próxima mensagem: {msg.label}</p>
                        <div className="mt-1 flex flex-wrap gap-2">
                          {canIg && <button onClick={() => send(l, msg, 'instagram')} className="btn btn-primary">Mandar pelo Instagram</button>}
                          {canWa && <button onClick={() => send(l, msg, 'whatsapp')} className={`btn ${canIg ? 'btn-line' : 'btn-primary'}`}>Mandar pelo WhatsApp</button>}
                          {!canIg && !canWa && <button onClick={() => onCopy(msg.text, 'Mensagem copiada.')} className="btn btn-primary">Copiar mensagem</button>}
                        </div>
                        <details className="mt-1 text-sm">
                          <summary className="min-h-[36px] cursor-pointer text-ink/70">Ver mensagem</summary>
                          <p className="mt-1 whitespace-pre-wrap break-words bg-white p-3">{msg.text}</p>
                          <button onClick={() => onCopy(msg.text, 'Mensagem copiada.')} className="link mt-1">Copiar</button>
                        </details>
                      </div>
                    )}
                    {l.status === 'contatado' && l.etapa >= 3 && (
                      <p className="mt-3 text-sm text-ink/70">Já foram 3 retornos sem resposta. Vale marcar como perdido e seguir em frente.</p>
                    )}
                    {l.status === 'orcamento' && l.etapa >= 3 && (
                      <p className="mt-3 text-sm text-ink/70">Já foram 3 cobranças do orçamento. Decida se fecha ou marca como perdido.</p>
                    )}
                  </>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {['novo', 'contatado', 'respondeu'].includes(l.status) && (
                    <button onClick={() => onQuote(l)} className="link font-semibold">Fazer orçamento</button>
                  )}
                  <label className="sr-only" htmlFor={`ls-${l.id}`}>Situação</label>
                  <select id={`ls-${l.id}`} value={l.status} onChange={(e) => onStatus(l, e.target.value)} className="field !w-auto !py-1.5 text-sm font-semibold">
                    {Object.entries(LEAD_STATUS).map(([v, s]) => (
                      <option key={v} value={v}>{s.label}</option>
                    ))}
                  </select>
                  <button onClick={() => onEdit(l)} className="link">Editar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
