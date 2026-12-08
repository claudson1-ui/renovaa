import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Brand from './Brand';
import { Icon, SectionTitle, Empty } from './ui';
import ObrasView from '../views/ObrasView';
import { formatDateBR, getTodayLocal } from '../utils/finance';

const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const localDate = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hoursText = (a, b) => {
  const min = Math.max(0, Math.round(((b ? new Date(b) : new Date()) - new Date(a)) / 60000));
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
};

// Tela para quem criou conta mas ainda não está ligado a um funcionário
export function ConviteScreen({ email, onDone, onSignOut }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const { data, error } = await supabase.rpc('aceitar_convite', { p_codigo: code });
    setBusy(false);
    if (error || !data) {
      setMsg('Código não encontrado ou já usado. Confira com o dono da Renova.');
      return;
    }
    onDone();
  }

  return (
    <div className="flex min-h-screen flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-sm">
        <Brand />
        <h1 className="display mt-10 text-3xl leading-tight">Digite seu código</h1>
        <p className="mt-2 text-sm text-ink/70">O dono da Renova mandou um código de 8 letras e números. Ele liga esta conta ao seu cadastro.</p>
        <form onSubmit={submit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="codigo" className="label">Código de convite</label>
            <input id="codigo" required autoCapitalize="characters" autoComplete="off" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="field text-center text-xl font-bold tracking-widest" />
          </div>
          {msg && <p role="alert" className="border-l-4 border-neg bg-white px-3 py-2 text-sm text-neg">{msg}</p>}
          <button type="submit" disabled={busy || code.length < 8} className="btn btn-primary w-full py-2.5">{busy ? 'Conferindo…' : 'Entrar'}</button>
        </form>
        <p className="mt-6 break-words text-xs text-ink/50">Conta: {email}</p>
        <button onClick={onSignOut} className="link mt-2">Sair</button>
      </div>
    </div>
  );
}

function Home({ profile, session, say }) {
  const [escalas, setEscalas] = useState([]);
  const [avisos, setAvisos] = useState([]);
  const [pontos, setPontos] = useState([]);
  const [obra, setObra] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [e, a, p] = await Promise.all([supabase.rpc('minhas_escalas'), supabase.rpc('meus_avisos'), supabase.rpc('meu_ponto')]);
    if (!e.error) setEscalas(e.data || []);
    if (!a.error) setAvisos(a.data || []);
    if (!p.error) setPontos(p.data || []);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('renova-func-home');
    ['escalas', 'avisos', 'ponto'].forEach((table) => channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => load()));
    channel.subscribe();
    const t = setInterval(load, 60000);
    return () => {
      clearInterval(t);
      supabase.removeChannel(channel);
    };
  }, [load]);

  const today = getTodayLocal();
  const hoje = escalas.filter((x) => x.data === today);
  const proximas = escalas.filter((x) => x.data > today);
  const aberto = pontos.find((p) => !p.saida);
  const opcoes = useMemo(() => [...new Set([...hoje, ...proximas, ...escalas].map((x) => x.obra))], [escalas]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!obra && opcoes.length) setObra(hoje[0]?.obra || opcoes[0]);
  }, [opcoes]); // eslint-disable-line react-hooks/exhaustive-deps

  async function entrada() {
    if (!obra) return say('error', 'Você ainda não foi escalado em nenhuma obra. Fale com o dono.');
    setBusy(true);
    const { data, error } = await supabase.rpc('bater_entrada', { p_obra: obra });
    setBusy(false);
    if (error || !data) return say('error', 'Não deu para bater a entrada. Veja se o ponto anterior já foi fechado.');
    say('ok', 'Entrada registrada.');
    load();
  }

  async function saida() {
    setBusy(true);
    const { data, error } = await supabase.rpc('bater_saida');
    setBusy(false);
    if (error || !data) return say('error', 'Não deu para bater a saída. Tente de novo.');
    say('ok', 'Saída registrada. Bom descanso!');
    load();
  }

  const semana = pontos.filter((p) => p.saida).slice(0, 7);
  const next = proximas[0];

  return (
    <div className="space-y-5 pt-6">
      <h1 className="display text-2xl">Olá, {profile.nome.split(' ')[0]}</h1>

      {avisos.length > 0 && (
        <>
          <SectionTitle>Avisos</SectionTitle>
          <ul className="space-y-3">
            {avisos.map((a) => (
              <li key={a.id} className="border-l-4 border-sun bg-white px-4 py-3">
                <p className="break-words font-semibold">{a.titulo}</p>
                {a.texto && <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{a.texto}</p>}
                <p className="mt-1 text-xs text-ink/50">{formatDateBR(localDate(a.created_at))}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>Ponto</SectionTitle>
      {aberto ? (
        <div className="space-y-3 bg-white px-4 py-4">
          <p className="break-words font-semibold">Trabalhando em {aberto.obra}</p>
          <p className="text-sm text-ink/70">Entrou às {hhmm(aberto.entrada)} · {hoursText(aberto.entrada)} até agora</p>
          <button onClick={saida} disabled={busy} className="btn btn-primary min-h-[56px] w-full text-base">Bater saída</button>
        </div>
      ) : (
        <div className="space-y-3 bg-white px-4 py-4">
          {opcoes.length > 1 && (
            <div>
              <label htmlFor="ponto-obra" className="label">Obra de hoje</label>
              <select id="ponto-obra" value={obra} onChange={(e) => setObra(e.target.value)} className="field">
                {opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          )}
          {opcoes.length === 1 && <p className="break-words text-sm">Obra: <b>{opcoes[0]}</b></p>}
          {!opcoes.length && <p className="text-sm text-ink/70">Você ainda não foi escalado em nenhuma obra.</p>}
          <button onClick={entrada} disabled={busy || !opcoes.length} className="btn btn-primary min-h-[56px] w-full text-base">Bater entrada</button>
        </div>
      )}
      <p className="text-xs text-ink/50">O horário é registrado pelo sistema, na hora em que você toca.</p>

      <SectionTitle>{hoje.length ? 'Hoje' : 'Próxima obra'}</SectionTitle>
      {!hoje.length && !next && <Empty>Nenhuma obra marcada para você por enquanto.</Empty>}
      <ul className="space-y-3">
        {(hoje.length ? hoje : next ? [next] : []).map((x) => (
          <li key={x.id} className="bg-white px-4 py-3">
            <p className="break-words font-semibold">{x.obra}</p>
            <p className="text-sm text-ink/70">{x.data === today ? 'Hoje' : formatDateBR(x.data)}</p>
            {x.endereco && <p className="break-words text-sm">{x.endereco}</p>}
            {x.endereco && <a className="link" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.endereco)}`}>Abrir no mapa</a>}
            {x.instrucoes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink/70">{x.instrucoes}</p>}
          </li>
        ))}
      </ul>

      {hoje.length > 0 && proximas.length > 0 && (
        <>
          <SectionTitle>Depois</SectionTitle>
          <ul>
            {proximas.slice(0, 4).map((x) => (
              <li key={x.id} className="border-b border-ink/10 py-3">
                <p className="break-words font-semibold">{formatDateBR(x.data)} · {x.obra}</p>
                {x.endereco && <p className="break-words text-sm text-ink/70">{x.endereco}</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      {semana.length > 0 && (
        <>
          <SectionTitle>Meus últimos pontos</SectionTitle>
          <ul>
            {semana.map((p) => (
              <li key={p.id} className="border-b border-ink/10 py-3 text-sm">
                <p className="font-semibold">{formatDateBR(localDate(p.entrada))} · {p.obra}</p>
                <p className="text-ink/70">{hhmm(p.entrada)} às {hhmm(p.saida)} ({hoursText(p.entrada, p.saida)})</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function WorkerApp({ session, profile }) {
  const [tab, setTab] = useState('hoje');
  const [notice, setNotice] = useState(null);
  const [obras, setObras] = useState([]);
  const say = useCallback((type, text) => setNotice({ type, text }), []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    supabase.rpc('minhas_escalas').then(({ data }) => setObras([...new Set((data || []).map((x) => x.obra))]));
  }, [tab]);

  const TABS = [
    { id: 'hoje', label: 'Hoje', icon: 'home' },
    { id: 'obra', label: 'Obra', icon: 'obra' },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 bg-ink text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Brand onDark />
          <button onClick={() => supabase.auth.signOut()} className="ml-auto text-sm font-semibold text-white/80 underline underline-offset-4">Sair</button>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 pb-32">
        {tab === 'hoje' && <Home profile={profile} session={session} say={say} />}
        {tab === 'obra' && <ObrasView obras={obras} session={session} say={say} copy={() => {}} limited verPrazo={Boolean(profile.ver_prazo)} />}
      </main>

      {notice && (
        <p role="status" className={`fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md break-words border-l-4 bg-white px-4 py-3 text-sm font-semibold shadow-lg ${notice.type === 'error' ? 'border-neg text-neg' : 'border-pos text-ink'}`}>
          {notice.text}
        </p>
      )}

      <nav aria-label="Seções" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-ink/15 bg-white pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }} aria-current={tab === t.id ? 'page' : undefined} className={`relative flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-xs font-semibold ${tab === t.id ? 'text-ink' : 'text-ink/55'}`}>
            {tab === t.id && <span className="absolute inset-x-6 top-0 h-[3px] bg-sun" />}
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
