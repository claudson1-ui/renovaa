import { addDays, formatDateBR, getTodayLocal } from './finance';

export const ETAPA_STATUS = {
  pendente: { label: 'Falta fazer', color: '#8FA3C7', weight: 0 },
  andamento: { label: 'Fazendo agora', color: '#F5B800', weight: 0.5 },
  feita: { label: 'Pronta', color: '#1F7A4D', weight: 1 },
};

export const ETAPAS_SUGERIDAS = ['Proteger e preparar', 'Lixar e reparos', 'Massa corrida', 'Selador', '1ª demão', '2ª demão', 'Acabamento e limpeza'];

// Percentual feito: etapa pronta vale 1, em andamento vale meia
export function obraProgress(etapas) {
  if (!etapas.length) return null;
  const total = etapas.reduce((a, e) => a + (ETAPA_STATUS[e.status]?.weight ?? 0), 0);
  return Math.round((total / etapas.length) * 100);
}

function daysBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

// Situação do prazo: quantos dias faltam, se atrasou e quanto mudou desde a previsão original
export function obraSchedule(prazo, etapas, today = getTodayLocal()) {
  const pct = obraProgress(etapas);
  const done = prazo?.concluida || (pct === 100);
  const out = { pct, done, state: 'sem-prazo', diff: null, slip: null, diasObra: null, text: '' };
  if (prazo?.inicio) out.diasObra = Math.max(0, daysBetween(prazo.inicio, today));
  if (prazo?.previsao_fim && prazo?.previsao_original) out.slip = daysBetween(prazo.previsao_original, prazo.previsao_fim);
  if (done) {
    out.state = 'concluida';
    out.text = 'Obra concluída';
    return out;
  }
  if (!prazo?.previsao_fim) {
    out.text = 'Sem previsão de término';
    return out;
  }
  out.diff = daysBetween(today, prazo.previsao_fim);
  if (out.diff < 0) {
    out.state = 'atrasada';
    out.text = `Passou ${Math.abs(out.diff)} ${Math.abs(out.diff) === 1 ? 'dia' : 'dias'} da previsão (${formatDateBR(prazo.previsao_fim)})`;
  } else {
    out.state = 'no-prazo';
    out.text = out.diff === 0 ? 'Previsão de término: hoje' : `Faltam ${out.diff} ${out.diff === 1 ? 'dia' : 'dias'}, previsão ${formatDateBR(prazo.previsao_fim)}`;
  }
  return out;
}

// Texto da atualização para mandar ao cliente
export function obraUpdateText(obra, etapas, registros, sched) {
  const feitas = etapas.filter((e) => e.status === 'feita').map((e) => e.titulo);
  const agora = etapas.filter((e) => e.status === 'andamento').map((e) => e.titulo);
  const faltam = etapas.filter((e) => e.status === 'pendente').map((e) => e.titulo);
  const ultimo = registros.find((r) => r.texto);
  const lines = [`*Atualização da obra: ${obra}*`];
  if (sched.pct != null) lines.push(`Andamento: ${sched.pct}% concluído`);
  if (feitas.length) lines.push(`✅ Pronto: ${feitas.join(', ')}`);
  if (agora.length) lines.push(`🖌️ Fazendo agora: ${agora.join(', ')}`);
  if (faltam.length) lines.push(`⏳ Falta: ${faltam.join(', ')}`);
  if (ultimo) lines.push(`\nÚltima novidade (${formatDateBR(ultimo.data)}): ${ultimo.texto}`);
  return lines.join('\n');
}

export function newPrevisao(dias) {
  return addDays(getTodayLocal(), Number(dias) || 0);
}

// Reduz a foto antes de enviar (celular tira foto de vários MB)
export function compressImage(file, maxSide = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não deu para ler a foto.'))), 'image/jpeg', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não deu para ler a foto.'));
    };
    img.src = url;
  });
}
