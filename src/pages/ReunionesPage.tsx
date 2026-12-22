import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessagesSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card, Button, EmptyState, IconButton, PageHeader, SearchInput } from '@/components/ui';
import { useFeedback } from '@/components/feedback';
import { ReunionFormModal } from '@/features/reuniones/ReunionForm';
import { cn, formatDateLong, normalizeText } from '@/lib/format';
import { segmentarMenciones } from '@/services/mentions';
import { useData } from '@/store/DataContext';
import type { Paciente, Reunion } from '@/types';

function TextoConMenciones({ texto, pacientes }: { texto: string; pacientes: Paciente[] }) {
  return (
    <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">
      {segmentarMenciones(texto, pacientes).map((s, i) =>
        s.paciente ? (
          <Link key={i} to={`/pacientes/${s.paciente.id}`} className="rounded bg-brand-50 px-0.5 font-medium text-brand-800 hover:underline">
            {s.text}
          </Link>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </p>
  );
}

export default function ReunionesPage() {
  const { db, pacienteById, deleteReunion } = useData();
  const { toast, toastError, confirm } = useFeedback();
  const [params] = useSearchParams();
  const destacada = params.get('ver') ?? undefined;
  const [q, setQ] = useState('');
  const [nueva, setNueva] = useState(false);
  const [edit, setEdit] = useState<Reunion | undefined>();

  const list = useMemo(() => {
    const query = normalizeText(q.trim());
    return [...db.reuniones]
      .filter((r) => {
        if (!query) return true;
        return [r.id, r.titulo, r.participantes, r.registradoPor, r.contenido, r.acuerdos].some((x) => normalizeText(x).includes(query));
      })
      .sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`));
  }, [db.reuniones, q]);

  useEffect(() => {
    if (!destacada) return;
    document.getElementById(destacada)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [destacada]);

  const remove = async (r: Reunion) => {
    const ok = await confirm({
      title: 'Eliminar reunión',
      message: (
        <>
          ¿Eliminar el acta de la reunión del <strong>{formatDateLong(r.fecha)}</strong>? Lo que ya se copió a las historias clínicas se conserva.
        </>
      ),
      confirmLabel: 'Eliminar reunión',
    });
    if (!ok) return;
    try {
      await deleteReunion(r.id);
      toast('Reunión eliminada.');
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <>
      <PageHeader
        title="Reuniones clínicas"
        description="Actas de las reuniones de equipo. Si nombrás a un paciente con @, lo que se dice de él se copia solo a su historia clínica."
        actions={<Button onClick={() => setNueva(true)}><Plus className="size-4" />Nueva reunión</Button>}
      />

      <Card className="mb-4 p-3 sm:p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar por tema, participante, paciente o texto..." />
      </Card>

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessagesSquare className="size-6" />}
            title="Sin reuniones"
            description={db.reuniones.length === 0 ? 'Registrá la primera reunión clínica del equipo.' : 'No hay reuniones que coincidan con la búsqueda.'}
            action={<Button onClick={() => setNueva(true)}><Plus className="size-4" />Nueva reunión</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((r) => (
            <Card key={r.id} className={cn('scroll-mt-20', r.id === destacada && 'ring-2 ring-brand-400')}>
              <div id={r.id} className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{r.titulo || 'Reunión clínica'}</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {formatDateLong(r.fecha)} · {r.hora} hs · {r.id}
                  </p>
                  {r.participantes && <p className="mt-1 text-sm text-slate-600">Participantes: {r.participantes}</p>}
                  <p className="text-sm text-slate-500">Registró: {r.registradoPor || 'Sin dato'}</p>
                </div>
                <div className="flex gap-0.5">
                  <IconButton label="Editar reunión" onClick={() => setEdit(r)}><Pencil className="size-4" /></IconButton>
                  <IconButton label="Eliminar reunión" onClick={() => remove(r)} className="hover:text-red-600"><Trash2 className="size-4" /></IconButton>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <TextoConMenciones texto={r.contenido} pacientes={db.pacientes} />
                {r.acuerdos && (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Acuerdos</p>
                    <div className="mt-1"><TextoConMenciones texto={r.acuerdos} pacientes={db.pacientes} /></div>
                  </div>
                )}
                {r.copias.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Copiado a la historia clínica de</p>
                    <ul className="mt-1.5 flex flex-wrap gap-2">
                      {r.copias.map((c) => (
                        <li key={c.pacienteId}>
                          <Link
                            to={`/pacientes/${c.pacienteId}?tab=evoluciones`}
                            className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100"
                          >
                            {pacienteById(c.pacienteId)?.nombre ?? c.pacienteId}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ReunionFormModal open={nueva} onClose={() => setNueva(false)} />
      <ReunionFormModal open={!!edit} onClose={() => setEdit(undefined)} reunion={edit} />
    </>
  );
}
