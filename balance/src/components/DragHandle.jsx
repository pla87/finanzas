// Asa para reordenar las filas de una tabla arrastrando, o con las flechas del teclado. Mientras se
// arrastra solo se desplazan las filas con `transform`: el orden de verdad se cambia una vez, al
// soltar. Así React no se entera a medias y no se recalcula el balance entero en cada movimiento.
export function DragHandle({ index, onMove, label }) {
  const arrastrar = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus();
    const row = e.currentTarget.closest('tr');
    const rows = Array.from(row.parentElement.children);
    const cajas = rows.map(r => ({ top: r.getBoundingClientRect().top + window.scrollY, h: r.offsetHeight }));
    const inicio = e.clientY + window.scrollY;
    let y = e.clientY;
    let destino = index;
    row.classList.add('arrastrando');
    document.body.classList.add('hay-arrastre');

    const pintar = () => {
      const dy = y + window.scrollY - inicio;
      const centro = cajas[index].top + cajas[index].h / 2 + dy;
      destino = index;
      cajas.forEach((c, i) => {
        if (i < index && centro < c.top + c.h / 2) destino = Math.min(destino, i);
        if (i > index && centro > c.top + c.h / 2) destino = Math.max(destino, i);
      });
      rows.forEach((r, i) => {
        const salto = i === index ? dy
          : i > index && i <= destino ? -cajas[index].h
          : i < index && i >= destino ? cajas[index].h : 0;
        r.style.transform = salto ? `translateY(${salto}px)` : '';
      });
    };
    const mover = (ev) => { y = ev.clientY; pintar(); };
    // Cerca del borde la página se desplaza sola: una lista larga no cabe en la pantalla.
    const auto = setInterval(() => {
      const d = y < 70 ? -14 : (y > window.innerHeight - 70 ? 14 : 0);
      if (d) { window.scrollBy(0, d); pintar(); }
    }, 16);
    const fin = (cancelado) => {
      clearInterval(auto);
      document.removeEventListener('pointermove', mover);
      document.removeEventListener('pointerup', soltar);
      document.removeEventListener('pointercancel', cancelar);
      document.removeEventListener('keydown', tecla, true);
      rows.forEach(r => { r.style.transform = ''; });
      row.classList.remove('arrastrando');
      document.body.classList.remove('hay-arrastre');
      if (!cancelado && destino !== index) onMove(index, destino);
    };
    const soltar = () => fin(false);
    const cancelar = () => fin(true);
    const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fin(true); } };
    document.addEventListener('pointermove', mover);
    document.addEventListener('pointerup', soltar);
    document.addEventListener('pointercancel', cancelar);
    document.addEventListener('keydown', tecla, true);
  };

  return (
    <button
      type="button" className="asa" title={label} aria-label={label} onPointerDown={arrastrar}
      onKeyDown={(e) => {
        const paso = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        if (!paso) return;
        e.preventDefault();
        // Las filas llevan su `key`: React mueve el nodo entero y con él el foco, salvo cuando es el
        // propio nodo el que recoloca. Se devuelve por si acaso.
        const asa = e.currentTarget;
        onMove(index, index + paso);
        requestAnimationFrame(() => asa.focus());
      }}
    >
      ⠿
    </button>
  );
}
