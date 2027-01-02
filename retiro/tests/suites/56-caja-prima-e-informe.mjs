// La caja de quién es, el desglose del sueldo bruto con una prima grande y lo que dice la página de balance del informe.
import { capturePdf } from '../harness.mjs';
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    await capturePdf(page);
    const r = await page.evaluate(() => {
      const out = {}, $ = (id) => document.getElementById(id);

      // 1. Todo el excedente va a caja, al 4 %. Que los primeros 100 € fueran de uno o de los dos no puede pesar en lo
      // que pagan treinta años después: el dinero nuevo es de los dos.
      const final = (owner) => {
        cargaPlan(planMinimo({ partner: true, s1: 90000, s2: 90000, macro: { cashYield: '4' }, assets: [{ id: 'c', name: 'Caja', category: 'cash', owner, currency: 'EUR', value: 100, cashReturnPct: 4, useReturnPct: 0, capitalReturnPct: 0 }] }));
        const s = evaluateRetirementSafety(Number($('retireAge').value), Number($('retireAgeP2').value), { collect: true }).series;
        out.dif = Math.max(out.dif || 0, ...s.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));
        return annualReportsData[START_YEAR + 24].endNW;
      };
      out.caja = [final('p1'), final('joint')];

      // 2. Una prima de empresa por encima de 100.000 € tributa sin cobrarse: el globo del bruto tiene que nombrarla.
      cargaPlan(planMinimo({ s1: 1000000, macro: { inflation: '0' }, stage: { compPensionPct: 30, targetAssetId: 's' }, assets: [
        { id: 'c', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 },
        { id: 's', name: 'Seguro', category: 'pensionIns', owner: 'p1', currency: 'EUR', value: 1000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 }] }));
      const t = [...$('cashflowTableBody').rows[2].querySelectorAll('[title]')].map(e => e.title.replace(/\u00a0/g, ' ')).find(x => /Total Devengado/.test(x)) || '';
      const euros = (linea) => Number(linea.split(':').pop().replace(/[^\d]/g, ''));
      const lineas = t.split('\n');
      out.globo = t;
      out.prima = lineas.filter(l => /Prima del seguro/.test(l)).map(euros)[0];
      out.suma = lineas.filter(l => /^\s*\(\+\)/.test(l)).map(euros).reduce((a, b) => a + b, 0);
      out.total = euros(lineas.find(l => /Total Devengado/.test(l)) || ':0');

      // 3. El informe, con porcentajes que llevan decimales.
      const f = planMinimo({ macro: { reMaint: '0.6', reOpex: 12.5 } });
      f.chattelEvents = [{ id: 'm', year: START_YEAR + 1, name: 'Coche', priceTodayEUR: 1000, lifeYears: 8, maintPct: 2.5 }];
      f.realEstateEvents = [{ id: 'b', type: 'buy', assetId: 'n', name: 'Otra', year: START_YEAR + 2, useType: 'vacant', owner: 'p1', priceTodayEUR: 1000, rentTodayEUR: 0, opexPct: 0, downPct: 22.5, expPct: 10, hasMort: true, mortRate: 3.25, mortYears: 10 }];
      cargaPlan(f);
      const colores = () => [nwChartInstance, cfChartInstance].flatMap(g => Object.values(g.options.scales).flatMap(e => [e.grid.color, e.ticks.color])).join();
      out.colores = [colores()]; pedirInforme(); window.__colores = colores;
      return out;
    });
    await page.waitForFunction(() => window.__pdf && window.__pdf.length > 20000, null, { timeout: 60000 });
    const pdf = await page.evaluate(() => new DOMParser().parseFromString(window.__pdf, 'text/html').body.textContent);

    assert(await page.evaluate(() => window.__colores()) === r.colores[0], 'el informe deja los gráficos de la pantalla con los colores del papel');
    near(r.caja[0] / r.caja[1], 1, 0.0005, `de quién eran los primeros 100 €: ${r.caja}`);
    assert(r.dif < 2, `los dos motores: ${r.dif}`);
    assert(r.prima > 0, `el globo del bruto no nombra la prima: ${r.globo}`);
    near(r.suma, r.total, 3, `el globo del bruto no suma: ${r.globo}`);
    assert(!/Paso \d\/7/.test(pdf), 'el informe dice un paso que no calcula');
    for (const t of ['0,6%', '12,5%', '2,5%/año', '22,5%', '3,25%']) assert(pdf.includes(t), `falta ${t} en el informe`);
    const punto = pdf.match(/.{0,30}\d\.\d{1,2}%.{0,10}/);
    assert(!punto, `porcentaje con punto decimal: ${punto}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'la caja es de quien la ahorra, la prima sale en el bruto y el informe no inventa el paso';
  } finally { await browser.close(); }
}
