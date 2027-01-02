// Las columnas del Cash Flow dicen lo que contienen. Lo que fija esta suite:
//  - «Div. e Intereses» lleva el importe BRUTO, como las demás entradas: el neto al lado de un IRPF que
//    incluía el del ahorro hacía que la fila no sumase, porque ese impuesto se restaba dos veces a la vista;
//  - «IRPF» suma la base general y la del ahorro. El de las ventas se paga con lo vendido y va en el detalle;
//  - sin nómina de por medio, las columnas de la fila suman el «Total Efectivo» (lo mira globos.mjs);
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
        total: cuota(/IRPF DE LAS RENTAS DEL AÑO: ([\d.]+)/), ahorro: cuota(/Cuota base del ahorro: ([\d.]+)/), bruto: cuota(/Dividendos e intereses brutos: ([\d.]+)/),
        ayuda: thEls[iIrpf].getAttribute('title')
      };
    });
    assert(r.ths.some(t => /^Div\. e Intereses ⓘ/.test(t)), 'cabecera «Div. e Intereses»: ' + r.ths.join(' | '));
    assert(r.ths.some(t => /^IRPF ⓘ/.test(t)), 'la columna del IRPF se llama «IRPF»: ' + r.ths.join(' | '));
    assert(/ahorro/i.test(r.ayuda) && /vender/i.test(r.ayuda), 'la ayuda del IRPF nombra el ahorro y dice dónde está el de las ventas: ' + r.ayuda);
    // La caja de 300.000 € al 3 % da más de 9.000 € brutos (el excedente también va a caja): la cuota
    // es la de la escala del ahorro, y la columna muestra el bruto.
    assert(r.bruto > 8000 && Math.abs(r.ahorro - Math.round(ahorro(r.bruto))) <= 1, `detalle del ahorro: bruto ${r.bruto}, cuota ${r.ahorro}, esperada ${Math.round(ahorro(r.bruto))}`);
    assert(Math.abs(r.div - r.bruto) <= 1, `la columna debe mostrar el bruto (${r.bruto}), muestra ${r.div}`);
    near(r.div - r.ahorro, Math.round(r.rep.netDivInterests), 1, 'menos su cuota, es el neto del motor');
    assert(Math.abs(r.irpf - r.total) <= 1, `«IRPF» (${r.irpf}) coincide con el total de su detalle (${r.total})`);
    assert(r.irpf > r.ahorro, 'el IRPF incluye algo más que el ahorro (la base general del sueldo)');

    // Una partida a cero todos los años no ocupa columna, y vuelve con el primer saldo. Cabecera y celdas, a la vez.
    const col = await page.evaluate(() => {
      const caja = { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 300000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 };
      const ve = (assets) => {
        cargaPlan(planMinimo({ assets })); switchTab('projectionTab');
        const t = document.querySelector('#projectionTab table'), i = [...t.tHead.rows[0].cells].findIndex(x => /Renta Fija/.test(x.textContent));
        const ocultas = [t.tHead.rows[0].cells[i], ...[...t.tBodies[0].rows].map(f => f.cells[i])].map(x => getComputedStyle(x).display === 'none');
        return ocultas.every(Boolean) ? 'oculta' : ocultas.some(Boolean) ? 'a medias' : 'visible';
      };
      return [ve([caja]), ve([caja, { ...caja, id: 'b', name: 'Bonos', category: 'bonds', value: 10000 }]), ve([caja])];
    });
    assert(col.join() === 'oculta,visible,oculta', 'columna de renta fija sin saldo, con saldo y otra vez sin él: ' + col);

    // PDF: mismas cabeceras.
    await capturePdf(page);
    await page.evaluate(() => generatePDFReport());
    const pdf = await page.evaluate(() => window.__pdf);
    if (pdf) {
      assert(/<th>Div\. e Intereses<\/th>/.test(pdf) && /<th>IRPF<\/th>/.test(pdf), 'el PDF rotula «Div. e Intereses» e «IRPF»');
      assert(!/Hasta los 100 años/.test(pdf), 'el PDF ya no promete «Hasta los 100 años» a todos');
    }
    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return `bruto del ahorro en su columna (${r.div} €), IRPF = ${r.irpf} €${pdf ? ', PDF con las mismas cabeceras' : ''}`;
  } finally { await browser.close(); }
}
