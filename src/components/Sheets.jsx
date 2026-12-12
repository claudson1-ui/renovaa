import React from 'react';
import { Sheet } from './ui';
import { addMonths, getTodayLocal, socioAusente } from '../utils/finance';

export const TYPE_OPTIONS = [
  ['receita', 'Entrada (pagamento de obra)'],
  ['contratado', 'Contratados (diária ou empreita)'],
  ['ferramenta', 'Ferramentas e consumíveis'],
  ['operacional', 'Operacional (gasolina, almoço)'],
  ['fixa', 'Despesa fixa (aluguel, internet, imposto)'],
];

export function TxSheet({ open, onClose, form, setForm, onSubmit, saving, settings, existingObras }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar lançamento' : 'Novo lançamento'}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">
            Cancelar
          </button>
          <button type="submit" form="tx-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Salvar lançamento'}
          </button>
        </div>
      }
    >
      <form id="tx-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="f-valor" className="label">Valor (R$)</label>
          <input
            id="f-valor"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            placeholder="0,00"
            value={form.valor}
            onChange={(e) => setForm({ ...form, valor: e.target.value })}
            className="field"
          />
        </div>

        <div>
          <label htmlFor="f-tipo" className="label">Categoria</label>
          <select
            id="f-tipo"
            value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value })}
            className="field"
          >
            {TYPE_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
            <option value="retirada_s1" disabled={socioAusente(settings, 1) && form.tipo !== 'retirada_s1'}>
              Retirada de {settings.socio1_nome}{socioAusente(settings, 1) ? ' (ausente)' : ''}
            </option>
            <option value="retirada_s2" disabled={socioAusente(settings, 2) && form.tipo !== 'retirada_s2'}>
              Retirada de {settings.socio2_nome}{socioAusente(settings, 2) ? ' (ausente)' : ''}
            </option>
          </select>
        </div>

        <div>
          <label htmlFor="f-obra" className="label">Obra ou cliente</label>
          <input
            id="f-obra"
            type="text"
            list="obras-datalist"
            required
            placeholder="Apto Centro"
            value={form.obra}
            onChange={(e) => setForm({ ...form, obra: e.target.value })}
            className="field"
          />
          <datalist id="obras-datalist">
            {existingObras.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="f-desc" className="label">Descrição</label>
          <input
            id="f-desc"
            type="text"
            required
            placeholder="2 diárias de pintor"
            value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })}
            className="field"
          />
        </div>

        <div>
          <label htmlFor="f-data" className="label">Data</label>
          <input
            id="f-data"
            type="date"
            required
            value={form.data}
            onChange={(e) => setForm({ ...form, data: e.target.value })}
            className="field"
          />
        </div>
      </form>
    </Sheet>
  );
}

export function SettingsSheet({ open, onClose, settings, setSettings, onSubmit, saving }) {
  const num = (k, v) => setSettings({ ...settings, [k]: v });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Configurações"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">
            Cancelar
          </button>
          <button type="submit" form="cfg-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Salvar configurações'}
          </button>
        </div>
      }
    >
      <form id="cfg-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="c-s1" className="label">Nome do sócio 1</label>
          <input id="c-s1" type="text" required value={settings.socio1_nome} onChange={(e) => num('socio1_nome', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-s2" className="label">Nome do sócio 2</label>
          <input id="c-s2" type="text" required value={settings.socio2_nome} onChange={(e) => num('socio2_nome', e.target.value)} className="field" />
        </div>
        {settings.ausente_modo === undefined ? (
          <p className="text-sm text-ink/60">Para marcar um sócio como ausente, rode a atualização migracao-11.sql no Supabase.</p>
        ) : (
          <fieldset className="space-y-3 border-t border-ink/15 pt-4">
            <legend className="label">Sócio ausente</legend>
            {[1, 2].map((n) => {
              const desde = settings[`socio${n}_ausente_desde`];
              const volta = settings[`socio${n}_volta`];
              const hoje = getTodayLocal();
              return (
                <div key={n}>
                  <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(desde)}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          [`socio${n}_ausente_desde`]: e.target.checked ? hoje : null,
                          [`socio${n}_volta`]: e.target.checked ? addMonths(hoje, 6) : null,
                        })
                      }
                      className="h-5 w-5 accent-[#0F1E3D]"
                    />
                    {settings[`socio${n}_nome`] || `Sócio ${n}`} está ausente (desativado)
                  </label>
                  {desde && (
                    <div className="mt-1 grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`aus-d${n}`} className="label">Ausente desde</label>
                        <input id={`aus-d${n}`} type="date" required value={desde} onChange={(e) => num(`socio${n}_ausente_desde`, e.target.value || hoje)} className="field" />
                      </div>
                      <div>
                        <label htmlFor={`aus-v${n}`} className="label">Volta em</label>
                        <input id={`aus-v${n}`} type="date" value={volta || ''} onChange={(e) => num(`socio${n}_volta`, e.target.value || null)} className="field" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {(settings.socio1_ausente_desde || settings.socio2_ausente_desde) && (
              <>
                <div>
                  <label htmlFor="c-modo" className="label">Enquanto estiver ausente, a parte dele</label>
                  <select id="c-modo" value={settings.ausente_modo || 'guardar'} onChange={(e) => num('ausente_modo', e.target.value)} className="field">
                    <option value="guardar">Fica guardada na empresa até ele voltar</option>
                    <option value="repassar">Vai toda para o sócio que ficou</option>
                  </select>
                </div>
                <p className="text-xs text-ink/60">
                  O sócio ausente não entra nas retiradas. Na data de volta ele reativa sozinho. Semanas anteriores à ausência não mudam.
                </p>
              </>
            )}
          </fieldset>
        )}
        <div>
          <label htmlFor="c-res" className="label">Reserva da empresa (%)</label>
          <input id="c-res" type="number" inputMode="decimal" min="0" max="50" required value={settings.reserva_pct} onChange={(e) => num('reserva_pct', e.target.value)} className="field" />
        </div>
        {settings.saldo_inicial !== undefined && (
          <>
            <div>
              <label htmlFor="c-si" className="label">Saldo da empresa quando começou a usar o painel (R$)</label>
              <input id="c-si" type="number" inputMode="decimal" step="0.01" required value={settings.saldo_inicial} onChange={(e) => num('saldo_inicial', e.target.value)} className="field" />
              <p className="mt-1 text-xs text-ink/60">Se o caixa do painel não bater com a conta da empresa, ajuste aqui.</p>
            </div>
            <div>
              <label htmlFor="c-rm" className="label">Reserva mínima de caixa (meses de despesas fixas)</label>
              <input id="c-rm" type="number" inputMode="decimal" step="0.5" min="0" max="12" required value={settings.reserva_meses} onChange={(e) => num('reserva_meses', e.target.value)} className="field" />
            </div>
          </>
        )}
        <div>
          <label htmlFor="c-ac" className="label">Avisar se contratados passar de (%)</label>
          <input id="c-ac" type="number" inputMode="decimal" min="5" max="95" required value={settings.alerta_contratados_pct} onChange={(e) => num('alerta_contratados_pct', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-af" className="label">Avisar se ferramentas passar de (%)</label>
          <input id="c-af" type="number" inputMode="decimal" min="1" max="95" required value={settings.alerta_ferramentas_pct} onChange={(e) => num('alerta_ferramentas_pct', e.target.value)} className="field" />
        </div>
      </form>
    </Sheet>
  );
}

export function FixedSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar despesa fixa' : 'Nova despesa fixa'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="submit" form="fixed-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="fixed-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="x-nome" className="label">Nome</label>
          <input id="x-nome" type="text" required placeholder="Aluguel do depósito" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="x-valor" className="label">Valor por mês (R$)</label>
          <input id="x-valor" type="number" inputMode="decimal" step="0.01" min="0.01" required placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="x-dia" className="label">Vence todo dia</label>
          <input id="x-dia" type="number" inputMode="numeric" min="1" max="31" required value={form.dia_vencimento} onChange={(e) => setForm({ ...form, dia_vencimento: e.target.value })} className="field" />
        </div>
        <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={form.ativa} onChange={(e) => setForm({ ...form, ativa: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
          Despesa ativa (desmarque para pausar)
        </label>
      </form>
    </Sheet>
  );
}

const PAYABLE_TYPES = [
  ['contratado', 'Contratados (funcionário, diária, empreita)'],
  ['ferramenta', 'Ferramentas e consumíveis'],
  ['operacional', 'Operacional'],
];

export function PayableSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving, existingObras }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar conta a pagar' : 'Nova conta a pagar'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">Excluir</button>
          ) : (
            <span />
          )}
          <button type="submit" form="payable-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="payable-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="p-quem" className="label">Quem vai receber</label>
          <input id="p-quem" required placeholder="Nome do funcionário ou fornecedor" value={form.beneficiario} onChange={(e) => setForm({ ...form, beneficiario: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="p-desc" className="label">Pelo quê</label>
          <input id="p-desc" required placeholder="Diárias da semana passada" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="p-total" className="label">Valor total devido (R$)</label>
          <input id="p-total" type="number" inputMode="decimal" step="0.01" min="0.01" required placeholder="200,00" value={form.valor_total} onChange={(e) => setForm({ ...form, valor_total: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="p-venc" className="label">Combinado pagar até (opcional)</label>
          <input id="p-venc" type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="p-tipo" className="label">Categoria</label>
          <select id="p-tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="field">
            {PAYABLE_TYPES.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="p-obra" className="label">Obra</label>
          <input id="p-obra" list="obras-datalist-p" placeholder="Geral / Empresa" value={form.obra} onChange={(e) => setForm({ ...form, obra: e.target.value })} className="field" />
          <datalist id="obras-datalist-p">
            {existingObras.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </div>
      </form>
    </Sheet>
  );
}

export function PaySheet({ open, onClose, payable, form, setForm, onSubmit, saving }) {
  if (!payable) return null;
  const brl2 = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar pagamento"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">Cancelar</button>
          <button type="submit" form="pay-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Registrar pagamento'}
          </button>
        </div>
      }
    >
      <p className="break-words font-semibold">{payable.beneficiario}</p>
      <p className="break-words text-sm text-ink/70">{payable.descricao}</p>
      <p className="mt-2 text-sm">
        Já pago {brl2(payable.pago)} de {brl2(payable.total)}. <strong>Falta {brl2(payable.falta)}.</strong>
      </p>
      <form id="pay-form" onSubmit={onSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="pay-valor" className="label">Quanto você está pagando agora (R$)</label>
          <input id="pay-valor" type="number" inputMode="decimal" step="0.01" min="0.01" max={payable.falta} required value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="field" />
          <button type="button" onClick={() => setForm({ ...form, valor: String(payable.falta) })} className="link mt-1">
            Pagar tudo o que falta ({brl2(payable.falta)})
          </button>
        </div>
        <div>
          <label htmlFor="pay-data" className="label">Data do pagamento</label>
          <input id="pay-data" type="date" required value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="field" />
        </div>
      </form>
    </Sheet>
  );
}

export function ReceivableSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving, existingObras }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar parcela a receber' : 'Nova parcela a receber'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">Excluir</button>
          ) : (
            <span />
          )}
          <button type="submit" form="receivable-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="receivable-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="r-cli" className="label">Cliente</label>
          <input id="r-cli" required placeholder="Nome do cliente" value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="r-tel" className="label">WhatsApp do cliente</label>
          <input id="r-tel" type="tel" inputMode="tel" placeholder="(82) 99999-9999" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="r-desc" className="label">Referente a</label>
          <input id="r-desc" required placeholder="Parcela 2/3, entrada, medição..." value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="r-valor" className="label">Valor (R$)</label>
          <input id="r-valor" type="number" inputMode="decimal" step="0.01" min="0.01" required placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="r-venc" className="label">Vence em (opcional)</label>
          <input id="r-venc" type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="r-obra" className="label">Obra</label>
          <input id="r-obra" list="obras-datalist-r" placeholder="Geral / Empresa" value={form.obra} onChange={(e) => setForm({ ...form, obra: e.target.value })} className="field" />
          <datalist id="obras-datalist-r">
            {existingObras.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </div>
      </form>
    </Sheet>
  );
}

export function ReceiveSheet({ open, onClose, receivable, form, setForm, onSubmit, saving }) {
  if (!receivable) return null;
  const f = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar recebimento"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">Cancelar</button>
          <button type="submit" form="receive-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Registrar recebimento'}
          </button>
        </div>
      }
    >
      <p className="break-words font-semibold">{receivable.cliente}</p>
      <p className="break-words text-sm text-ink/70">{receivable.descricao}</p>
      <p className="mt-2 text-sm">
        Já recebido {f(receivable.recebido)} de {f(receivable.total)}. <strong>Falta {f(receivable.falta)}.</strong>
      </p>
      <form id="receive-form" onSubmit={onSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="rc-valor" className="label">Quanto o cliente pagou agora (R$)</label>
          <input id="rc-valor" type="number" inputMode="decimal" step="0.01" min="0.01" max={receivable.falta} required value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="field" />
          <button type="button" onClick={() => setForm({ ...form, valor: String(receivable.falta) })} className="link mt-1">
            Recebeu tudo o que falta ({f(receivable.falta)})
          </button>
        </div>
        <div>
          <label htmlFor="rc-data" className="label">Data do recebimento</label>
          <input id="rc-data" type="date" required value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="field" />
        </div>
      </form>
    </Sheet>
  );
}

export function InstallmentsSheet({ open, onClose, quotes, form, setForm, preview, onSubmit, saving, alreadyHas }) {
  const f = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  const d = (s) => s.split('-').reverse().join('/');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Gerar parcelas do orçamento"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">Cancelar</button>
          <button type="submit" form="inst-form" disabled={saving || preview.length === 0} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : `Criar ${preview.length} ${preview.length === 1 ? 'parcela' : 'parcelas'}`}
          </button>
        </div>
      }
    >
      <form id="inst-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="i-q" className="label">Orçamento aprovado</label>
          <select id="i-q" required value={form.quote_id} onChange={(e) => setForm({ ...form, quote_id: e.target.value })} className="field">
            <option value="">Escolha um orçamento</option>
            {quotes.map((q) => (
              <option key={q.id} value={q.id}>{`Nº ${q.id}, ${q.cliente}, ${f(q.total)}`}</option>
            ))}
          </select>
          {alreadyHas && (
            <p className="mt-1 text-sm text-neg">Este orçamento já tem parcelas cadastradas. Criar de novo vai duplicar.</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="i-ent" className="label">Entrada (%)</label>
            <input id="i-ent" type="number" inputMode="decimal" min="0" max="100" required value={form.entradaPct} onChange={(e) => setForm({ ...form, entradaPct: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="i-n" className="label">Parcelas</label>
            <input id="i-n" type="number" inputMode="numeric" min="1" max="24" required value={form.n} onChange={(e) => setForm({ ...form, n: e.target.value })} className="field" />
          </div>
        </div>
        <div>
          <label htmlFor="i-first" className="label">Primeiro vencimento</label>
          <input id="i-first" type="date" required value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="i-int" className="label">Intervalo entre parcelas</label>
          <select id="i-int" value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })} className="field">
            <option value="7">A cada semana</option>
            <option value="15">A cada 15 dias</option>
            <option value="30">A cada 30 dias</option>
          </select>
        </div>

        {preview.length > 0 && (
          <div>
            <p className="label">Como vai ficar</p>
            <ul className="text-sm">
              {preview.map((p, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-ink/10 py-1.5">
                  <span className="min-w-0 break-words">{p.descricao}, {d(p.vencimento)}</span>
                  <span className="shrink-0 font-semibold">{f(p.valor)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </Sheet>
  );
}

export function WorkerSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar funcionário' : 'Novo funcionário'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">Excluir</button>
          ) : (
            <span />
          )}
          <button type="submit" form="worker-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="worker-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="w-nome" className="label">Nome</label>
          <input id="w-nome" required placeholder="Nome do funcionário" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="w-valor" className="label">Valor da diária (R$)</label>
          <input id="w-valor" type="number" inputMode="decimal" step="0.01" min="0.01" required placeholder="150,00" value={form.valor_diaria} onChange={(e) => setForm({ ...form, valor_diaria: e.target.value })} className="field" />
          <p className="mt-1 text-sm text-ink/70">Mudar o valor vale só para os próximos dias marcados. O que já foi marcado fica como estava.</p>
        </div>
        <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
          Funcionário ativo (desmarque se parou de trabalhar)
        </label>
      </form>
    </Sheet>
  );
}

export function CloseWeekSheet({ open, onClose, data, onConfirm, saving }) {
  if (!data) return null;
  const f = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
  const d = (s) => s.split('-').reverse().join('/');
  const total = data.groups.reduce((a, g) => a + g.valor, 0);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Fechar a semana"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">Cancelar</button>
          <button type="button" onClick={onConfirm} disabled={saving || data.groups.length === 0} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Criando…' : `Criar ${data.groups.length} ${data.groups.length === 1 ? 'conta' : 'contas'} a pagar`}
          </button>
        </div>
      }
    >
      <p className="text-sm text-ink/70">
        Cada funcionário vira uma conta a pagar (uma por obra). Depois você paga aos poucos na aba Contas. Os dias fechados ficam travados.
      </p>
      <ul className="mt-3 text-sm">
        {data.groups.map((g) => (
          <li key={`${g.workerId}-${g.obra}`} className="flex items-start justify-between gap-3 border-b border-ink/10 py-2">
            <span className="min-w-0 break-words">
              <strong>{g.nome}</strong>
              <span className="block text-ink/70">{g.obra}, {g.dias.toString().replace('.', ',')} {g.dias <= 1 ? 'dia' : 'dias'}, paga até {d(g.vencimento)}</span>
            </span>
            <span className="shrink-0 font-semibold">{f(g.valor)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between gap-3 border-t border-ink pt-2 font-bold">
        <span>Total</span>
        <span>{f(total)}</span>
      </p>
    </Sheet>
  );
}

export function LeadSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving, origens, statusList }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar contato' : 'Novo contato'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">Excluir</button>
          ) : (
            <span />
          )}
          <button type="submit" form="lead-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="lead-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="l-nome" className="label">Nome</label>
          <input id="l-nome" required placeholder="Pessoa ou empresa" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="l-tipo" className="label">Tipo</label>
          <select id="l-tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="field">
            <option value="cliente">Cliente (quer pintar)</option>
            <option value="parceiro">Parceiro (pode indicar serviço)</option>
          </select>
        </div>
        <div>
          <label htmlFor="l-ig" className="label">Instagram</label>
          <input id="l-ig" placeholder="@usuario" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="l-tel" className="label">WhatsApp</label>
          <input id="l-tel" type="tel" inputMode="tel" placeholder="(82) 99999-9999" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="l-orig" className="label">De onde veio</label>
          <select id="l-orig" value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} className="field">
            <option value="">Não informado</option>
            {origens.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="l-prox" className="label">Próximo retorno</label>
          <input id="l-prox" type="date" value={form.proximo_contato} onChange={(e) => setForm({ ...form, proximo_contato: e.target.value })} className="field" />
        </div>
        {form.id && (
          <div>
            <label htmlFor="l-st" className="label">Situação</label>
            <select id="l-st" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="field">
              {statusList.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="l-obs" className="label">Anotações</label>
          <textarea id="l-obs" rows={3} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} className="field" placeholder="Apto de 70 m², quer pintar em janeiro..." />
        </div>
      </form>
    </Sheet>
  );
}

export function BulkLeadSheet({ open, onClose, form, setForm, count, onSubmit, saving, origens }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Adicionar vários contatos"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">Cancelar</button>
          <button type="submit" form="bulk-form" disabled={saving || count === 0} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : `Adicionar ${count} ${count === 1 ? 'contato' : 'contatos'}`}
          </button>
        </div>
      }
    >
      <form id="bulk-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="b-txt" className="label">Um contato por linha</label>
          <textarea id="b-txt" rows={7} value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value })} className="field" placeholder={'Studio Lima Arquitetura, @studiolima, (82) 99999-1111\nLoja Tintas Sertão, @tintassertao'} />
          <p className="mt-1 text-sm text-ink/70">Nome, @ do Instagram e telefone separados por vírgula, em qualquer ordem. Só o nome é obrigatório.</p>
        </div>
        <div>
          <label htmlFor="b-tipo" className="label">Tipo</label>
          <select id="b-tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="field">
            <option value="parceiro">Parceiro (pode indicar serviço)</option>
            <option value="cliente">Cliente (quer pintar)</option>
          </select>
        </div>
        <div>
          <label htmlFor="b-orig" className="label">De onde vieram</label>
          <select id="b-orig" value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} className="field">
            <option value="">Não informado</option>
            {origens.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </div>
      </form>
    </Sheet>
  );
}
