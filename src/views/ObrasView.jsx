import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Sheet, SectionTitle, Empty } from '../components/ui';
import { formatDateBR, getTodayLocal, whatsappShareLink } from '../utils/finance';
import { ETAPA_STATUS, ETAPAS_SUGERIDAS, compressImage, obraProgress, obraSchedule, obraUpdateText } from '../utils/obra';

const BUCKET = 'obra-fotos';
const NEXT = { pendente: 'andamento', andamento: 'feita', feita: 'pendente' };
const isMissing = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'obra';

function Bar({ pct, color = '#2457C5' }) {
  return (
    <div className="h-3 w-full bg-ink/10" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full" style={{ width: `${pct ?? 0}%`, background: color }} />
    </div>
  );
}

const SCHED_COLOR = { concluida: '#1F7A4D', atrasada: '#B42318', 'no-prazo': '#2457C5', 'sem-prazo': '#8FA3C7' };

export default function ObrasView({ obras, session, say, copy, limited = false, verPrazo = true }) {
  const [prazos, setPrazos] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [registros, setRegistros] = useState([]);
  const [urls, setUrls] = useState({});
  const [missing, setMissing] = useState(false);
  const [sel, setSel] = useState(null);
  const [saving, setSaving] = useState(false);

  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({ data: getTodayLocal(), texto: '', etapa_id: '' });
  const [files, setFiles] = useState([]);
  const [etapaOpen, setEtapaOpen] = useState(false);
  const [etapaForm, setEtapaForm] = useState({ id: null, titulo: '' });
  const [prazoOpen, setPrazoOpen] = useState(false);
  const [prazoForm, setPrazoForm] = useState({ inicio: '', previsao_fim: '', concluida: false });
  const [photo, setPhoto] = useState(null);
  const urlsRef = useRef({});

  const load = useCallback(async () => {
    const [p, e, r] = await Promise.all([
      supabase.from('obra_prazos').select('*'),
      supabase.from('obra_etapas').select('*').order('ordem').order('id'),
      supabase.from('obra_registros').select('*').order('data', { ascending: false }).order('id', { ascending: false }),
    ]);
    if (isMissing(p.error) || isMissing(e.error) || isMissing(r.error)) {
      setMissing(true);
      return;
    }
    setMissing(false);
    setPrazos(p.data || []);
    setEtapas(e.data || []);
    setRegistros(r.data || []);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase.channel('renova-obras');
    ['obra_prazos', 'obra_etapas', 'obra_registros'].forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => load());
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  // Links temporários das fotos (a pasta é privada)
  useEffect(() => {
    const need = [...new Set(registros.flatMap((r) => r.fotos || []))].filter((p) => !urlsRef.current[p]);
    if (!need.length) return;
    supabase.storage
      .from(BUCKET)
      .createSignedUrls(need, 60 * 60 * 6)
      .then(({ data }) => {
        if (!data) return;
        const next = { ...urlsRef.current };
        data.forEach((d) => d.signedUrl && (next[d.path] = d.signedUrl));
        urlsRef.current = next;
        setUrls(next);
      });
  }, [registros]);

  const names = useMemo(() => {
    const set = new Set(obras.filter((o) => o && o !== 'Geral / Empresa'));
    prazos.forEach((p) => set.add(p.obra));
    etapas.forEach((x) => set.add(x.obra));
    registros.forEach((x) => set.add(x.obra));
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [obras, prazos, etapas, registros]);

  const info = useCallback(
    (obra) => {
      const et = etapas.filter((x) => x.obra === obra);
      const pz = prazos.find((x) => x.obra === obra);
      const rg = registros.filter((x) => x.obra === obra);
      return { et, pz, rg, sched: obraSchedule(pz, et) };
    },
    [etapas, prazos, registros]
  );

  // Funcionário só vê prazo se o dono liberou; as ações de gestão ficam só com o dono
  const showSched = !limited || verPrazo;
  const barColor = (state) => (showSched ? SCHED_COLOR[state] : '#2457C5');

  const fail = (error) => {
    say('error', 'Não deu certo: ' + (error.message || error));
    setSaving(false);
  };

  // ---------- Etapas ----------
  async function addEtapas(obra, titulos) {
    const base = etapas.filter((x) => x.obra === obra).length;
    const rows = titulos.map((titulo, i) => ({ obra, titulo, ordem: base + i, created_by_email: session.user.email }));
    const { error } = await supabase.from('obra_etapas').insert(rows);
    if (error) return fail(error);
    say('ok', titulos.length > 1 ? 'Etapas criadas.' : 'Etapa criada.');
  }

  async function saveEtapa(e) {
    e.preventDefault();
    const titulo = etapaForm.titulo.trim();
    if (!titulo) return;
    setSaving(true);
    if (etapaForm.id) {
      const { error } = await supabase.from('obra_etapas').update({ titulo }).eq('id', etapaForm.id);
      if (error) return fail(error);
    } else {
      await addEtapas(sel, [titulo]);
    }
    setSaving(false);
    setEtapaOpen(false);
  }

  async function deleteEtapa(id) {
    if (!window.confirm('Excluir esta etapa? Os registros do diário continuam.')) return;
    const { error } = await supabase.from('obra_etapas').delete().eq('id', id);
    if (error) return fail(error);
    setEtapaOpen(false);
    say('ok', 'Etapa excluída.');
  }

  async function cycleEtapa(x) {
    const status = NEXT[x.status];
    const { error } = await supabase
      .from('obra_etapas')
      .update({ status, concluida_em: status === 'feita' ? getTodayLocal() : null })
      .eq('id', x.id);
    if (error) fail(error);
  }

  // ---------- Prazo ----------
  function openPrazo() {
    const pz = prazos.find((x) => x.obra === sel);
    setPrazoForm({ inicio: pz?.inicio || '', previsao_fim: pz?.previsao_fim || '', concluida: Boolean(pz?.concluida) });
    setPrazoOpen(true);
  }

  async function savePrazo(e) {
    e.preventDefault();
    setSaving(true);
    const old = prazos.find((x) => x.obra === sel);
    const payload = {
      obra: sel,
      inicio: prazoForm.inicio || null,
      previsao_fim: prazoForm.previsao_fim || null,
      // a previsão original fica guardada para mostrar o quanto o prazo mudou
      previsao_original: old?.previsao_original || prazoForm.previsao_fim || null,
      concluida: prazoForm.concluida,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('obra_prazos').upsert(payload, { onConflict: 'obra' });
    if (error) return fail(error);
    setSaving(false);
    setPrazoOpen(false);
    say('ok', 'Prazo salvo.');
  }

  // ---------- Diário com fotos ----------
  function openReg() {
    setRegForm({ data: getTodayLocal(), texto: '', etapa_id: '' });
    setFiles([]);
    setRegOpen(true);
  }

  function pickFiles(e) {
    const picked = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    setFiles((prev) => [...prev, ...picked.map((f) => ({ file: f, preview: URL.createObjectURL(f) }))].slice(0, 8));
  }

  function dropFile(i) {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[i].preview);
      return prev.filter((_, k) => k !== i);
    });
  }

  async function saveReg(e) {
    e.preventDefault();
    if (!regForm.texto.trim() && !files.length) {
      say('error', 'Escreva o que foi feito ou coloque pelo menos uma foto.');
      return;
    }
    setSaving(true);
    const paths = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        const blob = await compressImage(files[i].file);
        const path = `${slug(sel)}/${Date.now()}-${i}.jpg`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        paths.push(path);
      }
    } catch (err) {
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      return fail(err);
    }
    const { error } = await supabase.from('obra_registros').insert([
      {
        obra: sel,
        data: regForm.data,
        texto: regForm.texto.trim() || null,
        fotos: paths,
        etapa_id: regForm.etapa_id ? Number(regForm.etapa_id) : null,
        created_by_email: session.user.email,
      },
    ]);
    if (error) {
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      return fail(error);
    }
    files.forEach((f) => URL.revokeObjectURL(f.preview));
    setFiles([]);
    setSaving(false);
    setRegOpen(false);
    say('ok', 'Registro salvo.');
  }

  async function deleteReg(r) {
    if (!window.confirm('Excluir este registro e as fotos dele?')) return;
    const { error } = await supabase.from('obra_registros').delete().eq('id', r.id);
    if (error) return fail(error);
    if (r.fotos?.length) await supabase.storage.from(BUCKET).remove(r.fotos);
    say('ok', 'Registro excluído.');
  }

  // ---------- Telas ----------
  if (missing) {
    return (
      <div className="pt-6">
        <p className="break-words border-l-4 border-sun bg-white px-4 py-3 text-sm">
          Falta rodar a atualização do banco. No Supabase, abra o SQL Editor e execute o arquivo <b>migracao-8.sql</b>, da pasta supabase do projeto. Depois é só recarregar esta página.
        </p>
      </div>
    );
  }

  if (!sel) {
    return (
      <div className="space-y-4 pt-6">
        <SectionTitle>Andamento das obras</SectionTitle>
        <p className="text-sm text-ink/70">
          {limited ? 'Marque as etapas que você fez e registre o que foi feito, com fotos.' : 'Marque as etapas, anote o que foi feito e tire fotos. O painel mostra quanto já foi feito e se o prazo combinado está apertando.'}
        </p>
        {!names.length && <Empty>{limited ? 'Você ainda não foi escalado em nenhuma obra. Quando o dono escalar, ela aparece aqui.' : 'Ainda não tem obra. Lance um orçamento ou um gasto com o nome da obra e ela aparece aqui.'}</Empty>}
        <ul>
          {names.map((o) => {
            const { sched, rg } = info(o);
            return (
              <li key={o}>
                <button onClick={() => setSel(o)} className="block w-full border-b border-ink/10 py-4 text-left">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words font-semibold">{o}</span>
                    <span className="shrink-0 font-bold">{sched.pct != null ? `${sched.pct}%` : '—'}</span>
                  </span>
                  <span className="mt-2 block">
                    <Bar pct={sched.pct} color={barColor(sched.state)} />
                  </span>
                  <span className="mt-1 block break-words text-sm text-ink/70">
                    {sched.pct == null ? 'Sem etapas ainda. ' : ''}
                    {showSched ? sched.text : ''}
                    {rg[0] ? ` · último registro ${formatDateBR(rg[0].data)}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const { et, pz, rg, sched } = info(sel);
  const feitas = et.filter((x) => x.status === 'feita').length;
  const updateText = obraUpdateText(sel, et, rg, sched);

  return (
    <div className="space-y-5 pt-6">
      <button onClick={() => setSel(null)} className="link font-semibold">‹ Todas as obras</button>

      <div>
        <h1 className="display break-words text-2xl">{sel}</h1>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-sm text-ink/70">{et.length ? `${feitas} de ${et.length} etapas prontas` : 'Sem etapas ainda'}</p>
          <p className="text-2xl font-bold">{sched.pct != null ? `${sched.pct}%` : '—'}</p>
        </div>
        <div className="mt-1"><Bar pct={sched.pct} color={barColor(sched.state)} /></div>
        {showSched && <p className={`mt-2 break-words text-sm font-semibold ${sched.state === 'atrasada' ? 'text-neg' : ''}`}>{sched.text}</p>}
        {!limited && (
          <p className="break-words text-sm text-ink/70">
            {sched.diasObra != null && `Obra começou há ${sched.diasObra} ${sched.diasObra === 1 ? 'dia' : 'dias'}. `}
            {sched.slip > 0 && `Previsão já foi empurrada em ${sched.slip} ${sched.slip === 1 ? 'dia' : 'dias'}.`}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button onClick={openReg} className="btn btn-primary w-full sm:w-auto">Registrar andamento (foto ou texto)</button>
        {!limited && <button onClick={openPrazo} className="btn btn-line w-full sm:w-auto">Prazo da obra</button>}
        {!limited && <button onClick={() => copy(updateText, 'Atualização copiada. É só colar no WhatsApp do cliente.')} className="btn btn-line w-full sm:w-auto">Copiar atualização para o cliente</button>}
        {!limited && <button onClick={() => window.open(whatsappShareLink(updateText), '_blank', 'noopener')} className="btn btn-line w-full sm:w-auto">Mandar no WhatsApp</button>}
      </div>

      <SectionTitle aside={!limited && <button onClick={() => { setEtapaForm({ id: null, titulo: '' }); setEtapaOpen(true); }} className="link font-semibold">Nova etapa</button>}>Etapas</SectionTitle>
      {!et.length && limited && <Empty>O dono ainda não montou as etapas desta obra. Você já pode registrar o andamento com fotos.</Empty>}
      {!et.length && !limited && (
        <div className="space-y-2">
          <p className="text-sm text-ink/70">Divida a obra em partes. Toque na etapa para mudar: falta fazer, fazendo agora, pronta.</p>
          <button onClick={() => addEtapas(sel, ETAPAS_SUGERIDAS)} className="btn btn-line w-full sm:w-auto">Usar etapas de pintura prontas</button>
        </div>
      )}
      <ul>
        {et.map((x) => (
          <li key={x.id} className="flex items-center gap-2 border-b border-ink/10">
            <button onClick={() => cycleEtapa(x)} className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2 text-left" aria-label={`${x.titulo}: ${ETAPA_STATUS[x.status].label}. Toque para mudar.`}>
              <span className="h-4 w-4 shrink-0" style={{ background: ETAPA_STATUS[x.status].color }} />
              <span className="min-w-0">
                <span className={`block break-words font-semibold ${x.status === 'feita' ? 'text-ink/60 line-through' : ''}`}>{x.titulo}</span>
                <span className="block text-sm text-ink/60">
                  {ETAPA_STATUS[x.status].label}
                  {x.status === 'feita' && x.concluida_em ? `, ${formatDateBR(x.concluida_em)}` : ''}
                </span>
              </span>
            </button>
            {!limited && <button onClick={() => { setEtapaForm({ id: x.id, titulo: x.titulo }); setEtapaOpen(true); }} className="link shrink-0 px-2">Editar</button>}
          </li>
        ))}
      </ul>

      <SectionTitle>Diário da obra</SectionTitle>
      {!rg.length && <Empty>Nada registrado ainda. Toque em “Registrar andamento” e conte o que foi feito hoje.</Empty>}
      <ul className="space-y-5">
        {rg.map((r) => {
          const etapa = et.find((x) => x.id === r.etapa_id);
          return (
            <li key={r.id} className="border-b border-ink/10 pb-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">{formatDateBR(r.data)}</p>
                {!limited && <button onClick={() => deleteReg(r)} className="link text-neg">Excluir</button>}
              </div>
              {etapa && <p className="text-sm text-ink/60">Etapa: {etapa.titulo}</p>}
              {r.texto && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.texto}</p>}
              {r.fotos?.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {r.fotos.map((p) => (
                    <button key={p} onClick={() => urls[p] && setPhoto(urls[p])} className="aspect-square min-w-0 overflow-hidden bg-ink/10" aria-label="Ver foto grande">
                      {urls[p] && <img src={urls[p]} alt="Foto da obra" loading="lazy" className="h-full w-full object-cover" />}
                    </button>
                  ))}
                </div>
              )}
              {r.created_by_email && <p className="mt-1 text-xs text-ink/50">{r.created_by_email}</p>}
            </li>
          );
        })}
      </ul>

      <Sheet
        open={regOpen}
        onClose={() => setRegOpen(false)}
        title="Registrar andamento"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRegOpen(false)} className="btn btn-line">Cancelar</button>
            <button type="submit" form="reg-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">{saving ? 'Enviando…' : 'Salvar registro'}</button>
          </div>
        }
      >
        <form id="reg-form" onSubmit={saveReg} className="space-y-4">
          <div>
            <label htmlFor="r-texto" className="label">O que foi feito</label>
            <textarea id="r-texto" rows={4} placeholder="Ex.: terminamos a massa corrida da sala. Amanhã lixa e começa o selador." value={regForm.texto} onChange={(e) => setRegForm({ ...regForm, texto: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="r-fotos" className="label">Fotos (até 8)</label>
            <input id="r-fotos" type="file" accept="image/*" multiple onChange={pickFiles} className="field" />
            {files.length > 0 && (
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {files.map((f, i) => (
                  <div key={f.preview} className="relative aspect-square min-w-0 overflow-hidden bg-ink/10">
                    <img src={f.preview} alt="" className="h-full w-full object-cover" />
                    <button type="button" onClick={() => dropFile(i)} aria-label="Tirar foto" className="absolute right-0 top-0 min-h-[28px] min-w-[28px] bg-ink/80 text-sm font-bold text-white">×</button>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-1 text-sm text-ink/70">No celular, toque no campo para tirar a foto na hora ou escolher da galeria. A foto é reduzida antes de enviar.</p>
          </div>
          <div>
            <label htmlFor="r-etapa" className="label">Ligar a uma etapa (opcional)</label>
            <select id="r-etapa" value={regForm.etapa_id} onChange={(e) => setRegForm({ ...regForm, etapa_id: e.target.value })} className="field">
              <option value="">Nenhuma</option>
              {et.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="r-data" className="label">Data</label>
            <input id="r-data" type="date" required value={regForm.data} onChange={(e) => setRegForm({ ...regForm, data: e.target.value })} className="field" />
          </div>
        </form>
      </Sheet>

      <Sheet
        open={etapaOpen}
        onClose={() => setEtapaOpen(false)}
        title={etapaForm.id ? 'Editar etapa' : 'Nova etapa'}
        footer={
          <div className="flex items-center justify-between gap-2">
            {etapaForm.id ? <button type="button" onClick={() => deleteEtapa(etapaForm.id)} className="link text-neg">Excluir</button> : <span />}
            <button type="submit" form="etapa-form" disabled={saving} className="btn btn-primary">{saving ? 'Salvando…' : 'Salvar'}</button>
          </div>
        }
      >
        <form id="etapa-form" onSubmit={saveEtapa} className="space-y-4">
          <div>
            <label htmlFor="e-titulo" className="label">Nome da etapa</label>
            <input id="e-titulo" required placeholder="Ex.: Massa corrida da sala" value={etapaForm.titulo} onChange={(e) => setEtapaForm({ ...etapaForm, titulo: e.target.value })} className="field" />
          </div>
        </form>
      </Sheet>

      <Sheet
        open={prazoOpen}
        onClose={() => setPrazoOpen(false)}
        title="Prazo da obra"
        footer={<button type="submit" form="prazo-form" disabled={saving} className="btn btn-primary w-full sm:w-auto">{saving ? 'Salvando…' : 'Salvar prazo'}</button>}
      >
        <form id="prazo-form" onSubmit={savePrazo} className="space-y-4">
          <div>
            <label htmlFor="p-ini" className="label">Começou em</label>
            <input id="p-ini" type="date" value={prazoForm.inicio} onChange={(e) => setPrazoForm({ ...prazoForm, inicio: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="p-fim" className="label">Previsão de término</label>
            <input id="p-fim" type="date" value={prazoForm.previsao_fim} onChange={(e) => setPrazoForm({ ...prazoForm, previsao_fim: e.target.value })} className="field" />
            <p className="mt-1 text-sm text-ink/70">
              Se a obra demorar mais, é só mudar a data aqui. O painel guarda a primeira previsão{pz?.previsao_original ? ` (${formatDateBR(pz.previsao_original)})` : ''} e mostra quanto o prazo foi empurrado.
            </p>
          </div>
          <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold">
            <input type="checkbox" checked={prazoForm.concluida} onChange={(e) => setPrazoForm({ ...prazoForm, concluida: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
            Obra concluída e entregue
          </label>
        </form>
      </Sheet>

      <Sheet open={Boolean(photo)} onClose={() => setPhoto(null)} title="Foto da obra" wide>
        {photo && <img src={photo} alt="Foto da obra em tamanho grande" className="mx-auto max-h-[70dvh] w-full object-contain" />}
      </Sheet>
    </div>
  );
}
