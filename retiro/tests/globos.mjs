// Lee TODOS los globos de Cash Flow y de Evolución Balance y comprueba, año a año, que sus líneas suman
// el total que anuncian y que ese total es la cifra de la celda. Corre dentro de la página, así que no
// puede usar nada de fuera. Devuelve la lista de descuadres (vacía si todo cuadra).
export function revisaGlobos() {
  const mal = [];
  const num = (t) => { const m = [...t.replace(/−/g, '-').replace(/\s/g, ' ').matchAll(/([+-]?)\s?(\d[\d.]*)(?:,\d+)? €/g)]; return m.map(x => (x[1] === '-' ? -1 : 1) * Number(x[2].replace(/\./g, ''))); };
  const suma = (a) => a.reduce((s, v) => s + v, 0);
  // Con el signo del rótulo: «(-) x: -5 €» y «(-) x: 5 €» restan las dos.
  const mov = (l) => { const s = l.trim().slice(0, 3), v = num(l.slice(l.indexOf(':') + 1))[0] ?? num(l).at(-1) ?? 0; return s === '(-)' ? -Math.abs(v) : v; };
  const filas = (id) => [...document.getElementById(id).rows];
  const titulo = (c) => c.title ? c.title.split('\n').map(l => l.replace(/\u00a0|\u202f/g, ' ')) : [];
  const linea = (L, re) => L.find(l => re.test(l));
  const val = (L, re) => { const l = linea(L, re); return l ? num(l).at(-1) : NaN; };
  const cmp = (y, que, a, b, n = 1) => { if (!(Math.abs(a - b) <= 1 + n * 0.6)) mal.push(`${y} ${que}: ${a} ≠ ${b}`); };
  const otras = !document.getElementById('cfThOtherPens').classList.contains('hidden');

  filas('cashflowTableBody').forEach(r => {
    const y = parseInt(r.cells[0].innerText), C = [...r.cells];
    if (otras) C.splice(4, 1);
    const cel = (i) => num(C[i].innerText)[0] ?? 0;
    let L = titulo(C[2]);
    cmp(y, 'bruto laboral', val(L, /^Total Bruto/), cel(2));
    cmp(y, 'bruto laboral, personas', suma(L.filter(l => /\(=\)/.test(l)).map(mov)), cel(2), 2);
    cmp(y, 'bruto laboral, conceptos', suma(L.filter(l => /\(\+\)/.test(l)).map(mov)), cel(2), 8);
    L = titulo(C[3]);
    cmp(y, 'pensión y paro', val(L, /^Total/), cel(3));
    cmp(y, 'pensión y paro, personas', suma(L.filter(l => l.startsWith('•')).map(l => num(l)[0])), cel(3), 2);
    L = titulo(C[4]);
    cmp(y, 'alquileres', val(L, /^Renta Neta/), cel(4));
    cmp(y, 'alquileres, suma', suma(L.filter(l => /^\([+-]\)/.test(l)).map(mov)), cel(4), 2);
    const det = L.filter(l => l.startsWith('  •') && / €/.test(l));
    cmp(y, 'alquileres, pisos', suma(det.map(l => num(l.slice(l.lastIndexOf(': ')))[0])), val(L, /^\(\+\) Renta Bruta/), det.length);
    L = titulo(C[5]);
    cmp(y, 'dividendos', val(L, /^Total Bruto/), cel(5));
    cmp(y, 'dividendos, bruto', suma(L.filter(l => l.startsWith('•')).map(mov)), val(L, /^Total Bruto/), 3);
    cmp(y, 'dividendos, neto', cel(5) - Math.abs(val(L, /^IRPF/)), val(L, /^Total Neto/), 2);
    L = titulo(C[6]);
    cmp(y, 'IRPF', val(L, /^IRPF DE LAS RENTAS/), Math.abs(cel(6)));
    cmp(y, 'IRPF, suma', suma(L.filter(l => /Cuota IRPF general|Cuota base del ahorro/.test(l)).map(l => num(l).at(-1))), Math.abs(cel(6)), 5);
    if (linea(L, /^TOTAL IRPF/)) cmp(y, 'IRPF con ventas', Math.abs(cel(6)) + suma(L.filter(l => /\(\+\) Plusvalía|\(\+\) Rescate/.test(l)).map(l => num(l).at(-1))), val(L, /^TOTAL IRPF/), 5);
    // Sin nómina no hay cotizaciones ni acciones por medio: las columnas de la fila suman a la vista.
    const otrasCelda = otras ? num(r.cells[4].innerText)[0] ?? 0 : 0;
    if (cel(2) === 0 && cel(7) > 0) cmp(y, 'fila', cel(3) + otrasCelda + cel(4) + cel(5) - Math.abs(cel(6)), cel(7), 5);
    for (const [i, que, total] of [[7, 'entradas', /^Total Entradas/], [8, 'salidas', /^Total Salidas/], [9, 'excedente', /^Excedente Neto/], [10, 'disponible', /^Total Neto/]]) {
      L = titulo(C[i]);
      cmp(y, que, val(L, total), cel(i));
      const partes = L.filter(l => /^\([+-]\)/.test(l)).map(mov), s = suma(partes);
      if (!(que === 'entradas' && cel(i) === 0 && s < 0)) cmp(y, que + ', suma', s, cel(i), partes.length);
    }
  });

  filas('projectionTableBody').slice(1).forEach(r => {
    const y = parseInt(r.cells[0].innerText), d = annualReportsData[y], C = r.cells;
    cmp(y, 'caja', val(titulo(C[2]), /Saldo/), d.endCash);
    for (const [i, que, re, fin] of [[3, 'crecimiento', /^Saldo Final/, d.endGrowth], [4, 'dividendo', /^Saldo Final/, d.endDiv], [5, 'renta fija', /^Saldo Final/, d.endBonds]]) {
      const todo = titulo(C[i]), corte = todo.findIndex(l => /^RENTA FIJA LIGADA/.test(l)), L = corte > 0 ? todo.slice(0, corte) : todo;
      cmp(y, que, val(L, re), fin);
      const m = L.filter(l => /^\([+-]\)/.test(l)).map(mov);
      cmp(y, que + ', suma', val(L, /^• Saldo/) + suma(m), fin, m.length + 50);
    }
    let L = titulo(C[6]);
    const pl = L.filter(l => l.startsWith('•')), res = linea(L, /^\(-\) Rescatado/);
    cmp(y, 'pensiones', val(L, /^Total/), d.endPens);
    cmp(y, 'pensiones, suma', suma(pl.map(l => num(l.slice(l.search(/: [\d.]+ € \(/)))[0])) - (res ? Math.abs(num(res)[0]) : 0), d.endPens, pl.length + 1);
    L = titulo(C[7]);
    cmp(y, 'inmuebles', val(L, /^Valor de/), d.endRE);
    cmp(y, 'inmuebles, suma', val(L, /^• Val/) + suma(L.filter(l => /^\([+-]\)/.test(l)).map(mov)), d.endRE, 4);
    L = titulo(C[8]);
    cmp(y, 'bienes muebles', val(L, /^Total/), d.endTangibles + d.endGold);
    L = titulo(C[9]);
    const dl = L.filter(l => l.startsWith('•') && / €/.test(l));
    cmp(y, 'deuda', val(L, /^Total/), d.endDebt);
    cmp(y, 'deuda, suma', suma(dl.map(l => num(l.replace(/ \(Cuota.*/, '')).at(-1))), d.endDebt, dl.length);
    L = titulo(C[10]);
    cmp(y, 'patrimonio', val(L, /^Patrimonio Neto al/), d.endNW);
    cmp(y, 'patrimonio, variación', suma(L.filter(l => l.startsWith('  - ')).map(l => num(l)[0])), d.endNW - d.prevNW, 11);
  });
  return mal;
}
