import { useEffect, useRef } from 'react';

// Hace que el botón "atrás" del celular/navegador cierre la capa abierta (formulario,
// menú, confirmación) en lugar de salir de la app. Cada capa abierta agrega una entrada
// al historial; al apretar "atrás" se cierra solo la capa de más arriba.

interface Layer {
  id: number;
  guardUnload: boolean;
  close: () => void;
}

const layers: Layer[] = [];
let pendingSelfPops = 0;
let seq = 0;
let listening = false;

let waiters: (() => void)[] = [];

/** Espera a que terminen los "atrás" internos (al cerrar una capa) antes de navegar a otra página. */
export async function waitForLayersClosed(): Promise<void> {
  // Dar tiempo a que React desmonte la capa que se acaba de cerrar.
  await new Promise((r) => window.setTimeout(r, 0));
  if (pendingSelfPops === 0) return;
  return new Promise((resolve) => {
    waiters.push(resolve);
    // Por si el navegador no emite el evento.
    window.setTimeout(resolve, 500);
  });
}

function onPopState() {
  if (pendingSelfPops > 0) {
    pendingSelfPops--;
    if (pendingSelfPops === 0) {
      const done = waiters;
      waiters = [];
      done.forEach((fn) => fn());
    }
    return;
  }
  const top = layers.pop();
  if (top) {
    top.close();
    return;
  }
  // Entrada huérfana (la capa se cerró navegando a otra página): saltearla.
  if ((window.history.state as { hcdLayer?: number } | null)?.hcdLayer) window.history.back();
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (layers.some((l) => l.guardUnload)) {
    e.preventDefault();
    e.returnValue = '';
  }
}

function ensureListeners() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', onPopState);
  window.addEventListener('beforeunload', onBeforeUnload);
}

export function useBackClose(open: boolean, onClose: () => void, { guardUnload = true } = {}) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    ensureListeners();
    const id = ++seq;
    let pushed = false;
    let closedByBack = false;

    // Diferido para que el doble montaje de StrictMode no deje entradas sueltas.
    const timer = window.setTimeout(() => {
      window.history.pushState({ ...(window.history.state ?? {}), hcdLayer: id }, '');
      pushed = true;
      layers.push({
        id,
        guardUnload,
        close: () => {
          closedByBack = true;
          closeRef.current();
        },
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (!pushed || closedByBack) return;
      const index = layers.findIndex((l) => l.id === id);
      if (index >= 0) layers.splice(index, 1);
      // Solo retroceder si seguimos parados en la entrada de esta capa
      // (si se navegó a otra página, la entrada queda huérfana y se saltea luego).
      if ((window.history.state as { hcdLayer?: number } | null)?.hcdLayer === id) {
        pendingSelfPops++;
        window.history.back();
      }
    };
  }, [open, guardUnload]);
}
