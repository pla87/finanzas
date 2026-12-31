import { useEffect, useRef, useState } from 'react';

// Selector de mes propio. El del navegador (`type="month"`) sale en el idioma del sistema y no en el
// de la herramienta, y en modo oscuro su icono no se veía. Es el mismo que en pacolucena.com/retiro:
// el valor es siempre «AAAA-MM», que es lo que viaja en el fichero.
const ANIO_MIN = 1950;
const ANIO_MAX = 2100;

// «jun 2028», para las tablas.
export const mesCorto = (ym, lang) => {
  const [y, m] = String(ym).split('-').map(Number);
  return `${new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', { month: 'short' }).format(new Date(2024, m - 1, 1))} ${y}`;
};

// El primer mes que se puede elegir para algo que está por venir.
export const mesQueViene = (now = new Date()) => {
  const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Con `min` («AAAA-MM») los meses anteriores no se pueden elegir; `empty` es el texto sin fecha.
export function MonthPicker({ id, value, onChange, lang, labels, labelledBy, min, empty = '—' }) {
  const [open, setOpen] = useState(false);
  const [y, m] = String(value || '').split('-').map(Number);
  const anioInicial = y || Number(String(min || '').slice(0, 4)) || new Date().getFullYear();
  const [year, setYear] = useState(anioInicial);
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const fuera = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    // Escape cierra el panel, no la ficha entera. Se escucha arriba del todo porque al pulsar un hueco o
    // un mes apagado el foco se va del panel, y la tecla ya no pasaba por aquí.
    const escape = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopImmediatePropagation();
      setOpen(false); button.current?.focus();
    };
    document.addEventListener('pointerdown', fuera);
    window.addEventListener('keydown', escape, true);
    // La ficha se desplaza por dentro: abierto abajo del todo, el panel quedaba cortado.
    box.current?.querySelector('.mes-panel')?.scrollIntoView({ block: 'nearest' });
    (box.current?.querySelector('[aria-pressed="true"]') || box.current?.querySelector('.mes-anio input'))?.focus();
    return () => { document.removeEventListener('pointerdown', fuera); window.removeEventListener('keydown', escape, true); };
  }, [open]);

  const nombre = (i, month) => new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', { month }).format(new Date(2024, i, 1));
  const texto = m ? (lang === 'es' ? `${nombre(m - 1, 'long')} de ${y}` : `${nombre(m - 1, 'long')} ${y}`) : empty;
  const cerrar = () => { setOpen(false); button.current?.focus(); };
  const mover = (d) => setYear(a => Math.min(ANIO_MAX, Math.max(ANIO_MIN, (Number(a) || anioInicial) + d)));

  return (
    <div
      className="mes"
      ref={box}
      onKeyDown={(e) => {
        if (!open) return;
        // Enter en el año no guarda la ficha.
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
      }}
    >
      <button
        type="button" id={id} ref={button} className="mes-boton" aria-haspopup="dialog" aria-expanded={open}
        aria-labelledby={`${labelledBy} ${id}`} onClick={() => { setYear(anioInicial); setOpen(!open); }}
      >
        <span>{texto}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div className="mes-panel" role="dialog" aria-label={labels.pick}>
          <div className="mes-anio">
            <button type="button" aria-label={labels.prev} onClick={() => mover(-1)}>‹</button>
            <input type="number" min={ANIO_MIN} max={ANIO_MAX} value={year} aria-label={labels.year} onChange={e => setYear(e.target.value)} />
            <button type="button" aria-label={labels.next} onClick={() => mover(1)}>›</button>
          </div>
          <div className="mes-rejilla">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i} type="button" aria-label={nombre(i, 'long')} aria-pressed={Number(year) === y && i + 1 === m}
                disabled={!!min && `${year}-${String(i + 1).padStart(2, '0')}` < min}
                onClick={() => {
                  const a = Number(year);
                  if (!(a >= ANIO_MIN && a <= ANIO_MAX)) return;
                  onChange(`${a}-${String(i + 1).padStart(2, '0')}`);
                  cerrar();
                }}
              >
                {nombre(i, 'short')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
