import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AtSign } from 'lucide-react';
import { cn, normalizeText } from '@/lib/format';
import type { Paciente } from '@/types';

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  pacientes: Paciente[];
  rows?: number;
  placeholder?: string;
  invalid?: boolean;
}

const TRIGGER = /(^|\s)@([^\n@]{0,40})$/;

/** Textarea que sugiere pacientes al escribir "@" e inserta "@Nombre Apellido". */
export function MentionTextarea({ id, value, onChange, pacientes, rows = 6, placeholder, invalid }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<{ text: string; start: number } | null>(null);
  const [active, setActive] = useState(0);

  const sugerencias = useMemo(() => {
    if (!query) return [];
    const q = normalizeText(query.text.trim());
    return pacientes
      .filter((p) => !q || normalizeText(p.nombre).includes(q) || normalizeText(p.nombre).split(' ').some((w) => w.startsWith(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .slice(0, 6);
  }, [query, pacientes]);

  const detect = (text: string, caret: number) => {
    const m = TRIGGER.exec(text.slice(0, caret));
    if (!m) return setQuery(null);
    setQuery({ text: m[2], start: caret - m[2].length - 1 });
    setActive(0);
  };

  const insert = (p: Paciente) => {
    const el = ref.current;
    if (!el || !query) return;
    const caret = el.selectionStart;
    const mention = `@${p.nombre} `;
    const next = value.slice(0, query.start) + mention + value.slice(caret);
    onChange(next);
    setQuery(null);
    const pos = query.start + mention.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const startMention = () => {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const prefix = before && !/\s$/.test(before) ? ' @' : '@';
    const next = before + prefix + value.slice(caret);
    onChange(next);
    const pos = caret + prefix.length;
    setQuery({ text: '', start: pos - 1 });
    setActive(0);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!query || sugerencias.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % sugerencias.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i - 1 + sugerencias.length) % sugerencias.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      insert(sugerencias[active]);
    } else if (e.key === 'Escape') {
      // Cerrar solo la lista, no el formulario.
      e.preventDefault();
      e.stopPropagation();
      setQuery(null);
    }
  };

  return (
    <div className="relative">
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        value={value}
        className="field-control min-h-24 resize-y"
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          detect(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={onKeyDown}
        onClick={(e) => detect(value, e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      {query && sugerencias.length > 0 && (
        <ul role="listbox" className="absolute inset-x-0 z-20 mt-1 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {sugerencias.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(p)}
                className={cn('flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm', i === active ? 'bg-brand-50 text-brand-900' : 'text-slate-700 hover:bg-slate-50')}
              >
                <span className="font-medium">{p.nombre}</span>
                <span className="text-xs text-slate-400">{p.id}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={startMention}
        className="mt-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-sm font-medium text-brand-700 hover:bg-brand-50"
      >
        <AtSign className="size-4" />Mencionar paciente
      </button>
    </div>
  );
}
