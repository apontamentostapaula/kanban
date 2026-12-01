export type Row = Record<string, string | number | boolean | null>;
export type RecordSource = { source: string; id: string; data: Row };
export type Card = { id: string; sofa: Row; controls: Row[] };
export const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
export const isActive = (row: Row) => ['true', 'sim', '1'].includes(normalize(row.ATIVO));
export const dayInFactory = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(date);
export const dateOnly = (value: unknown) => String(value ?? '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
export function groupCards(records: RecordSource[]): Card[] {
  const controls = new Map<string, Row[]>();
  for (const {source, data} of records) {
    if (source !== 'CONTROLE_OPERACOES') continue;
    const serial = String(data.N_SERIE);
    const rows = controls.get(serial) ?? [];
    rows.push(data);
    controls.set(serial, rows);
  }
  return records.filter(r => r.source === 'SOFAS').map(({id, data}) => ({
    id, sofa: data, controls: controls.get(id) ?? [],
  }));
}
export function currentControls(card: Card) {
  const open = card.controls.filter(row => normalize(row.SITUACAO) !== 'concluido');
  if (open.length) return open;
  const last = [...card.controls].sort((a,b) => String(b.DATA_HORA_ULTIMA_ACAO ?? '').localeCompare(String(a.DATA_HORA_ULTIMA_ACAO ?? '')))[0];
  return last ? [last] : [];
}
export function overdue(card: Card, today = dayInFactory()) {
  const due = dateOnly(card.sofa.DATA_ENTREGA);
  return isActive(card.sofa) && !!due && due < today;
}
export function comparePriority(a: Card, b: Card) {
  return Number(isActive(b.sofa)) - Number(isActive(a.sofa)) ||
    (dateOnly(a.sofa.DATA_ENTREGA) || '9999').localeCompare(dateOnly(b.sofa.DATA_ENTREGA) || '9999') ||
    a.id.localeCompare(b.id, 'pt-BR', {numeric:true});
}
export const statusLabel = (value: unknown) => ({
  em_execucao: 'Em execução', pausado: 'Pausado', concluido: 'Concluído',
  parcial: 'Parcial', pendente: 'Pendente',
}[normalize(value)] ?? String(value || 'Aguardando'));
export function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
