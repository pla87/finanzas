// Las columnas del Cash Flow dicen lo que contienen. Lo que fija esta suite:
//  - «Div. e Intereses (Neto)» lleva el importe NETO del IRPF del ahorro (antes pintaba el bruto con
//    una cabecera que decía «Neto»), y es el mismo que usa el motor (netDivInterests);
//  - «IRPF Total» (antes «IRPF General», con la ayuda «Trabajo + Pensiones + Alquileres») suma de
//    verdad base general + base del ahorro + plusvalías, y coincide con el pie de su propio detalle;
//  - el informe PDF rotula las mismas columnas.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

const ahorro = (x) => { let t = 0, previo = 0; for (const [tope, tipo] of [[6000, .19], [50000, .21], [200000, .23], [300000, .27], [1e18, .30]]) { if (x > previo) { t += (Math.min(x, tope) - previo) * tipo; previo = tope; } } return t; };

export default async function run({ open, assert, near, capturePdf }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const caja = { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 300000, cashReturnPct: 3, useReturnPct: 0, capitalReturnPct: 0 };
      const f = planMinimo({ assets: [caja], macro: { inflation: '0', cashYield: '3' } });
      cargaPlan(f);
      const y = new Date().getFullYear() + 3;
      const thEls = [...document.querySelectorAll('#cashflowTab thead th')].filter(t => !t.classList.contains('hidden'));
      const ths = thEls.map(t => t.innerText.replace(/\s+/g, ' ').trim());
      const tr = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => t.querySelector('td')?.innerText.trim().startsWith(String(y)));
      const tds = [...tr.querySelectorAll('td')];
      const iDiv = ths.findIndex(t => /Div\. e Intereses/.test(t)), iIrpf = ths.findIndex(t => /^IRPF/.test(t));
      const num = (td) => parseInt(td.innerText.replace(/[^\d]/g, '') || '0', 10);
      const tip = tds[iIrpf].getAttribute('title') || '';
      const cuota = (re) => { const m = tip.match(re); return m ? parseInt(m[1].replace(/\./g, ''), 10) : null; };
      return {
        ths, div: num(tds[iDiv]), irpf: num(tds[iIrpf]), rep: annualReportsData[y], tip,
        total: cuota(/TOTAL CUOTA IRPF: ([\d.]+)/), ahorro: cuota(/Cuota base del ahorro: ([\d.]+)/), bruto: cuota(/Dividendos e intereses brutos: ([\d.]+)/),
        ayuda: thEls[iIrpf].getAttribute('title')
      };
    });
    assert(r.ths.some(t => /Div\. e Intereses \(Neto\)/.test(t)), 'cabecera «Div. e Intereses (Neto)»: ' + r.ths.join(' | '));
    assert(r.ths.some(t => /^IRPF Total/.test(t)) && !r.ths.some(t => /IRPF General/.test(t)), 'la columna del IRPF se llama «IRPF Total»: ' + r.ths.join(' | '));
    assert(/ahorro/i.test(r.ayuda) && /plusval/i.test(r.ayuda), 'la ayuda de IRPF Total nombra el ahorro y las plusvalías: ' + r.ayuda);
    // La caja de 300.000 € al 3 % da más de 9.000 € brutos (el excedente también va a caja): la cuota
    // es la de la escala del ahorro, y la columna muestra el bruto MENOS esa cuota.
    assert(r.bruto > 8000 && Math.abs(r.ahorro - Math.round(ahorro(r.bruto))) <= 1, `detalle del ahorro: bruto ${r.bruto}, cuota ${r.ahorro}, esperada ${Math.round(ahorro(r.bruto))}`);
    assert(Math.abs(r.div - (r.bruto - r.ahorro)) <= 1, `la columna debe mostrar el neto (${r.bruto - r.ahorro}), muestra ${r.div}`);
    near(r.div, Math.round(r.rep.netDivInterests), 1, 'la columna coincide con el neto del motor');
    assert(Math.abs(r.irpf - r.total) <= 1, `«IRPF Total» (${r.irpf}) coincide con el total de su detalle (${r.total})`);
    assert(r.irpf > r.ahorro, 'el IRPF total incluye algo más que el ahorro (la base general del sueldo)');

    // PDF: mismas cabeceras.
    await capturePdf(page);
    await page.evaluate(() => generatePDFReport());
    const pdf = await page.evaluate(() => window.__pdf);
    if (pdf) {
      assert(/Div\. e Intereses \(Neto\)/.test(pdf) && /IRPF Total/.test(pdf), 'el PDF rotula «Div. e Intereses (Neto)» e «IRPF Total»');
      assert(!/Hasta los 100 años/.test(pdf), 'el PDF ya no promete «Hasta los 100 años» a todos');
    }
    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return `neto del ahorro en su columna (${r.div} €), IRPF Total = ${r.irpf} €${pdf ? ', PDF con las mismas cabeceras' : ''}`;
  } finally { await browser.close(); }
}
