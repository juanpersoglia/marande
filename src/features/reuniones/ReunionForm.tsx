import { useMemo, useState, type FormEvent } from 'react';
import { FileText } from 'lucide-react';
import { Button, Field, Input, Modal } from '@/components/ui';
import { MentionTextarea } from '@/components/MentionTextarea';
import { useFeedback } from '@/components/feedback';
import { nowTime, pluralize, todayISO } from '@/lib/format';
import { pacientesMencionados } from '@/services/mentions';
import { listarProfesionales } from '@/services/queries';
import { useData } from '@/store/DataContext';
import type { Reunion } from '@/types';

type FormState = Omit<Reunion, 'id' | 'copias'>;

interface Props {
  open: boolean;
  onClose: () => void;
  reunion?: Reunion;
  onSaved?: (r: Reunion) => void;
}

export function ReunionFormModal(props: Props) {
  return props.open ? <ReunionFormInner {...props} /> : null;
}

function ReunionFormInner({ onClose, reunion, onSaved }: Props) {
  const { db, saveReunion } = useData();
  const { toast, toastError } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>(() =>
    reunion
      ? { fecha: reunion.fecha, hora: reunion.hora, titulo: reunion.titulo, participantes: reunion.participantes, registradoPor: reunion.registradoPor, contenido: reunion.contenido, acuerdos: reunion.acuerdos }
      : { fecha: todayISO(), hora: nowTime(), titulo: '', participantes: '', registradoPor: '', contenido: '', acuerdos: '' },
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const profesionales = useMemo(() => listarProfesionales(db), [db]);
  const pacientes = useMemo(() => [...db.pacientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [db.pacientes]);
  const mencionados = useMemo(
    () => pacientesMencionados(`${form.contenido}\n${form.acuerdos}`, db.pacientes),
    [form.contenido, form.acuerdos, db.pacientes],
  );
  const yaCopiados = new Set(reunion?.copias.map((c) => c.pacienteId));

  const toggle = (id: string) =>
    setExcluidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const validate = () => {
    const e: typeof errors = {};
    if (!form.fecha) e.fecha = 'Indicá la fecha de la reunión.';
    if (!form.contenido.trim()) e.contenido = 'Escribí lo que se conversó.';
    if (!form.registradoPor.trim()) e.registradoPor = 'Indicá quién registra el acta.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const copiarA = mencionados.filter((p) => !excluidos.has(p.id)).map((p) => p.id);
      const { reunion: saved, creadas, actualizadas } = await saveReunion(
        {
          ...form,
          id: reunion?.id,
          titulo: form.titulo.trim(),
          participantes: form.participantes.trim(),
          registradoPor: form.registradoPor.trim(),
          contenido: form.contenido.trim(),
          acuerdos: form.acuerdos.trim(),
        },
        copiarA,
      );
      const partes = [reunion ? 'Reunión actualizada.' : `Reunión guardada: ${saved.id}.`];
      if (creadas) partes.push(`Se copió a ${pluralize(creadas, 'historia clínica', 'historias clínicas')}.`);
      if (actualizadas) partes.push(`Se agregó una adenda en ${pluralize(actualizadas, 'historia', 'historias')}.`);
      toast(partes.join(' '));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={reunion ? `Editar reunión · ${reunion.id}` : 'Nueva reunión clínica'}
      description="Para nombrar a un paciente escribí @ y elegilo de la lista. Lo que se diga de él se copia solo a su historia clínica."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="reunion-form" disabled={saving}>{saving ? 'Guardando...' : 'Guardar reunión'}</Button>
        </>
      }
    >
      <form id="reunion-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Fecha de la reunión" required error={errors.fecha}>
          {(id) => <Input id={id} type="date" value={form.fecha} onChange={(e) => set('fecha', e.target.value)} invalid={!!errors.fecha} />}
        </Field>
        <Field label="Hora">
          {(id) => <Input id={id} type="time" value={form.hora} onChange={(e) => set('hora', e.target.value)} />}
        </Field>
        <Field label="Tema o título" className="sm:col-span-2">
          {(id) => <Input id={id} value={form.titulo} onChange={(e) => set('titulo', e.target.value)} placeholder="Ej.: Reunión de equipo semanal" />}
        </Field>
        <Field label="Participantes" className="sm:col-span-2">
          {(id) => <Input id={id} value={form.participantes} onChange={(e) => set('participantes', e.target.value)} placeholder="Ej.: Lic. Pérez, Lic. Gómez, coordinación" />}
        </Field>
        <Field label="Registrado por" required error={errors.registradoPor} className="sm:col-span-2" hint="Figura como profesional en las copias que se guardan en cada historia clínica.">
          {(id) => (
            <>
              <Input id={id} list="reunion-profesionales" value={form.registradoPor} onChange={(e) => set('registradoPor', e.target.value)} invalid={!!errors.registradoPor} />
              <datalist id="reunion-profesionales">{profesionales.map((p) => <option key={p} value={p} />)}</datalist>
            </>
          )}
        </Field>
        <Field
          label="Lo que se conversó"
          required
          error={errors.contenido}
          className="sm:col-span-2"
          hint="Conviene escribir un párrafo por paciente: a cada historia se copian solo los párrafos donde se lo nombra."
        >
          {(id) => (
            <MentionTextarea
              id={id}
              rows={8}
              value={form.contenido}
              onChange={(v) => set('contenido', v)}
              pacientes={pacientes}
              invalid={!!errors.contenido}
              placeholder="Ej.: @Mateo Gómez: el equipo observa avances en..."
            />
          )}
        </Field>
        <Field label="Acuerdos y próximos pasos" className="sm:col-span-2">
          {(id) => (
            <MentionTextarea id={id} rows={3} value={form.acuerdos} onChange={(v) => set('acuerdos', v)} pacientes={pacientes} placeholder="Un acuerdo por línea." />
          )}
        </Field>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
            <FileText className="size-4 text-brand-700" />Se copiará a la historia clínica de:
          </p>
          {mencionados.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">Ningún paciente mencionado todavía.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {mencionados.map((p) => (
                <li key={p.id}>
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={!excluidos.has(p.id)} onChange={() => toggle(p.id)} />
                    <span>
                      <span className="font-medium">{p.nombre}</span> <span className="text-xs text-slate-400">({p.id})</span>
                      {yaCopiados.has(p.id) && (
                        <span className="block text-xs text-slate-500">Ya copiado antes. Si cambió lo que se dice de este paciente, se agrega como adenda.</span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </Modal>
  );
}
