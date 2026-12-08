import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Sheet, SectionTitle, Empty } from '../components/ui';
import { brl, formatDateBR, getTodayLocal, whatsappShareLink } from '../utils/finance';

const isMissing = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => ALPHA[n % ALPHA.length]).join('');
}

const localDate = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const hoursText = (a, b) => {
  const min = Math.max(0, Math.round(((b ? new Date(b) : new Date()) - new Date(a)) / 60000));
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
};

export default function EquipeView({ obras, session, say, onPending }) {
  const [workers, setWorkers] = useState([]);
  const [escalas, setEscalas] = useState([]);
  const [avisos, setAvisos] = useState([]);
  const [pontos, setPontos] = useState([]);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [wOpen, setWOpen] = useState(false);
  const [wForm, setWForm] = useState({ nome: '', valor_diaria: '' });
  const [eOpen, setEOpen] = useState(false);
  const [eForm, setEForm] = useState({ ids: [], obra: '', data: getTodayLocal(), endereco: '', instrucoes: '' });
  const [aOpen, setAOpen] = useState(false);
  const [aForm, setAForm] = useState({ titulo: '', texto: '', worker_id: '' });

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 21 * 86400000).toISOString();
    const [w, e, a, p] = await Promise.all([
      supabase.from('workers').select('*').order('nome'),
      supabase.from('escalas').select('*').gte('data', getTodayLocal().slice(0, 8) + '01').order('data').order('id'),
      supabase.from('avisos').select('*').order('id', { ascending: false }).limit(20),
      supabase.from('ponto').select('*').gte('entrada', since).order('entrada', { ascending: false }),
    ]);
    if ([w, e, a, p].some((r) => isMissing(r.error) || /convite|ver_endereco|ver_prazo|user_id/i.test(r.error?.message || ''))) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setWorkers(w.data || []);
    setEscalas(e.data || []);
    setAvisos(a.data || []);
    setPontos(p.data || []);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('renova-equipe');
    ['workers', 'escalas', 'avisos', 'ponto'].forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => load());
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const wById = useMemo(() => Object.fromEntries(workers.map((w) => [w.id, w])), [workers]);
  const ativos = workers.filter((w) => w.ativo);
  const agora = pontos.filter((p) => !p.saida);
  const pendentes = pontos.filter((p) => p.saida && !p.aprovado);

  useEffect(() => {
    onPending?.(pendentes.length);
  }, [pendentes.length, onPending]);

  const fail = (error) => {
    say('error', 'Não deu certo: ' + (error.message || error));
    setSaving(false);
  };

  const patchWorker = async (id, patch) => {
    const { error } = await supabase.from('workers').update(patch).eq('id', id);
    if (error) fail(error);
  };

  async function saveWorker(e) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('workers').insert([{ nome: wForm.nome.trim(), valor_diaria: Number(wForm.valor_diaria), created_by_email: session.user.email }]);
    if (error) return fail(error);
    setSaving(false);
    setWOpen(false);
    setWForm({ nome: '', valor_diaria: '' });
    say('ok', 'Funcionário cadastrado. Agora gere o convite dele.');
  }

  async function makeInvite(w) {
    let error;
    for (let i = 0; i < 3; i += 1) {
      ({ error } = await supabase.from('workers').update({ convite: newCode() }).eq('id', w.id));
      if (!error || error.code !== '23505') break;
    }
    if (error) fail(error);
  }

  const siteUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const inviteText = (w) =>
    `Oi, ${w.nome}! Este é o painel da Renova para você bater ponto, ver a próxima obra e mandar fotos.\n\n1) Abra: ${siteUrl}\n2) Toque em "Primeiro acesso" e crie seu usuário e senha\n3) Digite este código quando o painel pedir: *${w.convite}*`;

  async function unlink(w) {
    if (!window.confirm(`Tirar o acesso de ${w.nome} ao painel? Ele deixa de ver tudo.`)) return;
    patchWorker(w.id, { user_id: null, convite: null });
  }

  // ---------- Ponto ----------
  async function approve(p, qtd) {
    const w = wById[p.worker_id];
    if (!w) return;
    const { error } = await supabase.from('daily_logs').insert([{ worker_id: w.id, data: localDate(p.entrada), obra: p.obra, qtd, valor_diaria: w.valor_diaria, created_by_email: session.user.email }]);
    if (error && error.code !== '23505') return fail(error);
    const { error: e2 } = await supabase.from('ponto').update({ aprovado: true }).eq('id', p.id);
    if (e2) return fail(e2);
    say('ok', error ? 'Esse dia já estava nas diárias. Ponto marcado como conferido.' : 'Diária lançada.');
  }

  async function dismiss(p) {
    const { error } = await supabase.from('ponto').update({ aprovado: true }).eq('id', p.id);
    if (error) fail(error);
  }

  // ---------- Escala ----------
  async function saveEscala(e) {
    e.preventDefault();
    if (!eForm.ids.length) return say('error', 'Escolha pelo menos um funcionário.');
    setSaving(true);
    const rows = eForm.ids.map((worker_id) => ({ worker_id, obra: eForm.obra.trim(), data: eForm.data, endereco: eForm.endereco.trim() || null, instrucoes: eForm.instrucoes.trim() || null }));
    const { error } = await supabase.from('escalas').insert(rows);
    if (error) return fail(error);
    setSaving(false);
    setEOpen(false);
    say('ok', 'Escala salva. Os funcionários já enxergam a obra.');
  }

  async function delEscala(id) {
    const { error } = await supabase.from('escalas').delete().eq('id', id);
    if (error) fail(error);
  }

  // ---------- Avisos ----------
  async function saveAviso(e) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('avisos').insert([{ titulo: aForm.titulo.trim(), texto: aForm.texto.trim() || null, worker_id: aForm.worker_id ? Number(aForm.worker_id) : null }]);
    if (error) return fail(error);
    setSaving(false);
    setAOpen(false);
    setAForm({ titulo: '', texto: '', worker_id: '' });
    say('ok', 'Aviso publicado.');
  }

  async function toggleAviso(a) {
    const { error } = await supabase.from('avisos').update({ ativo: !a.ativo }).eq('id', a.id);
    if (error) fail(error);
  }

  async function delAviso(id) {
    if (!window.confirm('Excluir este aviso?')) return;
    const { error } = await supabase.from('avisos').delete().eq('id', id);
    if (error) fail(error);
  }

  if (missing) {
    return (
      <p className="mt-6 break-words border-l-4 border-sun bg-white px-4 py-3 text-sm">
        Falta rodar a atualização do banco. No Supabase, abra o SQL Editor e execute <b>migracao-9.sql</b> (depois da migracao-8), da pasta supabase do projeto. Depois recarregue esta página.
      </p>
    );
  }

  return (
    <div className="space-y-5 pt-6">
      <SectionTitle>Quem está trabalhando</SectionTitle>
      {!agora.length && <Empty>Ninguém com o ponto aberto agora.</Empty>}
      <ul>
        {agora.map((p) => (
          <li key={p.id} className="border-b border-ink/10 py-3">
            <p className="font-semibold">{wById[p.worker_id]?.nome || 'Funcionário'}</p>
            <p className="break-words text-sm text-ink/70">{p.obra} · entrou às {hhmm(p.entrada)} · {hoursText(p.entrada)} até agora</p>
          </li>
        ))}
      </ul>

      {pendentes.length > 0 && (
        <>
          <SectionTitle>Pontos para conferir ({pendentes.length})</SectionTitle>
          <p className="text-sm text-ink/70">Confira o horário e transforme em diária. A diária cai no fechamento da semana em Contas.</p>
          <ul>
            {pendentes.map((p) => (
              <li key={p.id} className="border-b border-ink/10 py-3">
                <p className="font-semibold">{wById[p.worker_id]?.nome || 'Funcionário'} · {formatDateBR(localDate(p.entrada))}</p>
                <p className="break-words text-sm text-ink/70">{p.obra} · {hhmm(p.entrada)} às {hhmm(p.saida)} ({hoursText(p.entrada, p.saida)}){wById[p.worker_id] ? ` · diária ${brl(wById[p.worker_id].valor_diaria)}` : ''}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={() => approve(p, 1)} className="btn btn-primary">1 diária</button>
                  <button onClick={() => approve(p, 0.5)} className="btn btn-line">Meia diária</button>
                  <button onClick={() => dismiss(p)} className="link px-2">Só conferir</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle aside={<button onClick={() => setWOpen(true)} className="link font-semibold">Novo funcionário</button>}>Funcionários e acesso</SectionTitle>
      {!workers.length && <Empty>Cadastre seus funcionários para liberar o acesso deles.</Empty>}
      <ul>
        {workers.map((w) => (
          <li key={w.id} className="border-b border-ink/10 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 break-words font-semibold">{w.nome}{!w.ativo && ' (inativo)'}</p>
              <p className="shrink-0 text-sm text-ink/60">{w.user_id ? 'Com acesso' : w.convite ? 'Convite pendente' : 'Sem acesso'}</p>
            </div>
            {w.ativo && (
              <div className="mt-2 space-y-1">
                <label className="flex min-h-[40px] items-center gap-3 text-sm">
                  <input type="checkbox" checked={w.ver_endereco} onChange={(e) => patchWorker(w.id, { ver_endereco: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
                  Pode ver o endereço da obra
                </label>
                <label className="flex min-h-[40px] items-center gap-3 text-sm">
                  <input type="checkbox" checked={w.ver_prazo} onChange={(e) => patchWorker(w.id, { ver_prazo: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
                  Pode ver o prazo e o atraso da obra
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {!w.user_id && !w.convite && <button onClick={() => makeInvite(w)} className="btn btn-line">Gerar convite</button>}
                  {!w.user_id && w.convite && (
                    <>
                      <span className="inline-flex min-h-[44px] items-center border border-dashed border-ink/40 px-3 font-bold tracking-widest sm:min-h-0">{w.convite}</span>
                      <button onClick={() => window.open(whatsappShareLink(inviteText(w)), '_blank', 'noopener')} className="btn btn-primary">Mandar no WhatsApp</button>
                      <button onClick={() => makeInvite(w)} className="link px-2">Novo código</button>
                    </>
                  )}
                  {w.user_id && <button onClick={() => unlink(w)} className="link px-2 text-neg">Tirar acesso</button>}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink/70">Funcionário nunca vê dinheiro, orçamentos, clientes nem os outros funcionários. Só enxerga as obras em que você o escalou.</p>

      <SectionTitle aside={<button onClick={() => { setEForm({ ids: [], obra: '', data: getTodayLocal(), endereco: '', instrucoes: '' }); setEOpen(true); }} className="link font-semibold">Escalar</button>}>Escala das obras</SectionTitle>
      {!escalas.length && <Empty>Escale quem vai em qual obra e em que dia. É isso que libera a obra no celular do funcionário.</Empty>}
      <ul>
        {escalas.map((x) => (
          <li key={x.id} className="flex items-center gap-2 border-b border-ink/10">
            <div className="min-w-0 flex-1 py-3">
              <p className="break-words font-semibold">{formatDateBR(x.data)} · {x.obra}</p>
              <p className="break-words text-sm text-ink/70">{wById[x.worker_id]?.nome || '—'}{x.endereco ? ` · ${x.endereco}` : ''}</p>
              {x.instrucoes && <p className="break-words text-sm text-ink/60">{x.instrucoes}</p>}
            </div>
            <button onClick={() => delEscala(x.id)} className="link shrink-0 px-2 text-neg">Tirar</button>
          </li>
        ))}
      </ul>

      <SectionTitle aside={<button onClick={() => setAOpen(true)} className="link font-semibold">Novo aviso</button>}>Avisos para a equipe</SectionTitle>
      {!avisos.length && <Empty>Nenhum aviso. O que você publicar aparece na tela inicial dos funcionários.</Empty>}
      <ul>
        {avisos.map((a) => (
          <li key={a.id} className="border-b border-ink/10 py-3">
            <p className={`break-words font-semibold ${a.ativo ? '' : 'text-ink/50 line-through'}`}>{a.titulo}</p>
            {a.texto && <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{a.texto}</p>}
            <p className="text-xs text-ink/50">{a.worker_id ? `Para ${wById[a.worker_id]?.nome || 'um funcionário'}` : 'Para todos'} · {formatDateBR(localDate(a.created_at))}</p>
            <div className="flex gap-3">
              <button onClick={() => toggleAviso(a)} className="link">{a.ativo ? 'Esconder' : 'Mostrar de novo'}</button>
              <button onClick={() => delAviso(a.id)} className="link text-neg">Excluir</button>
            </div>
          </li>
        ))}
      </ul>

      <Sheet open={wOpen} onClose={() => setWOpen(false)} title="Novo funcionário" footer={<button type="submit" form="w9-form" disabled={saving} className="btn btn-primary w-full sm:w-auto">{saving ? 'Salvando…' : 'Salvar'}</button>}>
        <form id="w9-form" onSubmit={saveWorker} className="space-y-4">
          <div>
            <label htmlFor="n-nome" className="label">Nome</label>
            <input id="n-nome" required value={wForm.nome} onChange={(e) => setWForm({ ...wForm, nome: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="n-diaria" className="label">Valor da diária (R$)</label>
            <input id="n-diaria" type="number" inputMode="decimal" step="0.01" min="0.01" required value={wForm.valor_diaria} onChange={(e) => setWForm({ ...wForm, valor_diaria: e.target.value })} className="field" />
          </div>
        </form>
      </Sheet>

      <Sheet open={eOpen} onClose={() => setEOpen(false)} title="Escalar na obra" footer={<button type="submit" form="e9-form" disabled={saving} className="btn btn-primary w-full sm:w-auto">{saving ? 'Salvando…' : 'Salvar escala'}</button>}>
        <form id="e9-form" onSubmit={saveEscala} className="space-y-4">
          <fieldset>
            <legend className="label">Quem vai</legend>
            {!ativos.length && <p className="text-sm text-ink/70">Cadastre um funcionário primeiro.</p>}
            {ativos.map((w) => (
              <label key={w.id} className="flex min-h-[44px] items-center gap-3 text-sm">
                <input type="checkbox" checked={eForm.ids.includes(w.id)} onChange={(e) => setEForm({ ...eForm, ids: e.target.checked ? [...eForm.ids, w.id] : eForm.ids.filter((i) => i !== w.id) })} className="h-5 w-5 accent-[#0F1E3D]" />
                {w.nome}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="s-obra" className="label">Obra</label>
            <input id="s-obra" required list="obras-lista" placeholder="Nome da obra" value={eForm.obra} onChange={(e) => setEForm({ ...eForm, obra: e.target.value })} className="field" />
            <datalist id="obras-lista">{obras.filter((o) => o !== 'Geral / Empresa').map((o) => <option key={o} value={o} />)}</datalist>
          </div>
          <div>
            <label htmlFor="s-data" className="label">Dia</label>
            <input id="s-data" type="date" required value={eForm.data} onChange={(e) => setEForm({ ...eForm, data: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="s-end" className="label">Endereço</label>
            <input id="s-end" value={eForm.endereco} onChange={(e) => setEForm({ ...eForm, endereco: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="s-ins" className="label">Instruções (opcional)</label>
            <textarea id="s-ins" rows={3} placeholder="Ex.: levar escada grande. Cor da sala: branco neve." value={eForm.instrucoes} onChange={(e) => setEForm({ ...eForm, instrucoes: e.target.value })} className="field" />
          </div>
        </form>
      </Sheet>

      <Sheet open={aOpen} onClose={() => setAOpen(false)} title="Novo aviso" footer={<button type="submit" form="a9-form" disabled={saving} className="btn btn-primary w-full sm:w-auto">{saving ? 'Publicando…' : 'Publicar aviso'}</button>}>
        <form id="a9-form" onSubmit={saveAviso} className="space-y-4">
          <div>
            <label htmlFor="a-tit" className="label">Título</label>
            <input id="a-tit" required placeholder="Ex.: Segunda começamos às 7h" value={aForm.titulo} onChange={(e) => setAForm({ ...aForm, titulo: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="a-txt" className="label">Detalhes (opcional)</label>
            <textarea id="a-txt" rows={3} value={aForm.texto} onChange={(e) => setAForm({ ...aForm, texto: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="a-para" className="label">Para quem</label>
            <select id="a-para" value={aForm.worker_id} onChange={(e) => setAForm({ ...aForm, worker_id: e.target.value })} className="field">
              <option value="">Todos os funcionários</option>
              {ativos.map((w) => <option key={w.id} value={w.id}>{w.nome}</option>)}
            </select>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
