import { formatDate, normalizeText } from '@/lib/format';
import type { Paciente, Reunion } from '@/types';

// Las menciones se escriben como texto legible "@Nombre Apellido" (sin códigos ocultos),
// así el acta se puede leer, copiar o imprimir tal cual.

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Pacientes mencionados con @Nombre en el texto (los nombres más largos tienen prioridad). */
export function pacientesMencionados(texto: string, pacientes: Paciente[]): Paciente[] {
  const norm = normalizeText(texto);
  const ordenados = [...pacientes].sort((a, b) => b.nombre.length - a.nombre.length);
  const encontrados: Paciente[] = [];
  let resto = norm;
  for (const p of ordenados) {
    const token = `@${normalizeText(p.nombre)}`;
    if (!p.nombre.trim() || !resto.includes(token)) continue;
    encontrados.push(p);
    resto = resto.split(token).join(' ');
  }
  return encontrados.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Párrafos del texto donde aparece la mención del paciente. */
export function parrafosDelPaciente(texto: string, paciente: Paciente): string[] {
  const token = `@${normalizeText(paciente.nombre)}`;
  return texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p && normalizeText(p).includes(token));
}

/** Texto que se copia a la historia clínica de un paciente mencionado. */
export function extractoParaPaciente(reunion: Pick<Reunion, 'contenido' | 'acuerdos'>, paciente: Paciente): string {
  const charla = parrafosDelPaciente(reunion.contenido, paciente);
  const acuerdos = parrafosDelPaciente(reunion.acuerdos, paciente);
  const partes: string[] = [];
  if (charla.length) partes.push(charla.join('\n\n'));
  if (acuerdos.length) partes.push(`Acuerdos:\n${acuerdos.join('\n')}`);
  return partes.join('\n\n');
}

export function notaDesdeReunion(reunion: Pick<Reunion, 'id' | 'fecha' | 'titulo' | 'participantes'>, extracto: string): string {
  const encabezado = `Reunión clínica del ${formatDate(reunion.fecha)}${reunion.titulo ? ` · ${reunion.titulo}` : ''} (${reunion.id})`;
  const participantes = reunion.participantes ? `\nParticipantes: ${reunion.participantes}` : '';
  return `${encabezado}${participantes}\n\n${extracto}`;
}

/** Parte un texto en segmentos normales y menciones, para resaltarlas al mostrarlo. */
export function segmentarMenciones(texto: string, pacientes: Paciente[]): { text: string; paciente?: Paciente }[] {
  const mencionados = pacientesMencionados(texto, pacientes);
  if (!mencionados.length) return [{ text: texto }];
  const porNombre = new Map(mencionados.map((p) => [normalizeText(p.nombre), p]));
  const pattern = new RegExp(
    `@(${mencionados.map((p) => escapeRegex(p.nombre)).sort((a, b) => b.length - a.length).join('|')})`,
    'giu',
  );
  const out: { text: string; paciente?: Paciente }[] = [];
  let last = 0;
  for (const m of texto.matchAll(pattern)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ text: texto.slice(last, start) });
    out.push({ text: m[0], paciente: porNombre.get(normalizeText(m[1])) });
    last = start + m[0].length;
  }
  if (last < texto.length) out.push({ text: texto.slice(last) });
  return out;
}
