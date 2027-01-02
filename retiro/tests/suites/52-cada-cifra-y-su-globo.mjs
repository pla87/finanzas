// Cada cifra de Cash Flow y Evolución Balance es la que explica su globo, y las líneas del globo suman. Y cuatro
// cuentas contra la norma, con las cifras escritas a mano: la pantalla puede ser coherente y estar equivocada.
import { instalaPlanMinimo } from '../plan-minimo.mjs';
import { revisaGlobos } from '../globos.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    await page.evaluate(`window.revisaGlobos = ${revisaGlobos}`);
    const r = await page.evaluate(() => {
      const out = {}, $ = (id) => document.getElementById(id);
      const act = (category, v, o = {}) => ({ id: category, name: category, category, owner: 'joint', currency: 'EUR', value: v, acquisitionCost: v / 2, cashReturnPct: 0, useReturnPct: 0, ...o });
      const dif = () => Math.max(...evaluateRetirementSafety(Number($('retireAge').value), Number($('retireAgeP2').value), { collect: true }).series.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));

      // 1. Los globos: el plan de ejemplo y uno que vacía carteras, rescata planes y vende con déficit.
      runSimulation(); out.globos = [revisaGlobos()];
      cargaPlan(planMinimo({ partner: true, kids: [5, 2], age1: 50, age2: 48, ret1: 52, ret2: 52, s1: 40000, s2: 20000, macro: { bufferMonths: '6', deficitDest: 'bonds' },
        assets: [act('cash', 20000), act('stocks', 90000), act('bonds', 60000), act('tips', 50000), act('gold', 20000), act('pensions', 150000, { owner: 'p1' }), act('tangibles', 30000, { capitalReturnPct: -5, capitalReturnCoupled: false })] }));
      out.globos.push(revisaGlobos()); out.vende = Object.values(annualReportsData).filter(d => d.capTaxesPaid > 0).length; out.dif = [dif()];

      // 2. Amortización: 3 % de la construcción (30 %) sobre 100.000 € más el 10 % de gastos = 990 € al año, siempre.
      const piso = { id: 'p', category: 'real_estate', useType: 'rented', owner: 'p1', currency: 'EUR', value: 300000, purchasePrice: 100000 };
      out.amort = [amortizacionDelAnio(piso, 0, 1, 1), amortizacionDelAnio(piso, 0, 20, 1), amortizacionDeducida(piso, 0, 60, 1), amortizacionDelAnio(piso, 0, 0, 0.5), amortizacionDelAnio(piso, 0, 50, 1)];

      // 3. Mínimos con dos hijos de 5 y 2 años: este año, el que viene, cuando se van, y a los 65 y 75.
      hasPartner = true; childrenAges = [5, 2];
      out.min = [minimoDelHogar(0, 40, 40, 25)[0], minimoDelHogar(1, 41, 41, 25)[1], minimoDelHogar(30, 65, 75, 25)];
      hasPartner = false; out.min.push(minimoDelHogar(1, 41, 0, 25)[0]); hasPartner = true;

      // 4. Las acciones cotizan: 30.000 de sueldo más 10.000 en acciones son 40.000 de base.
      cargaPlan(planMinimo({ s1: 30000, stage: { rsus: 10000 }, macro: { inflation: '0' } }));
      const a = laborYear(newCareerState(careers[1]), careers[1], { pId: 1, i: 1, yearFrac0: 1, retireIdx: 20, age: 41, legalAge: 67, inflation: 0, infParo: 1, hijos: 0, pensions: [] });
      out.ss = a.ssWorker;

      // 5. La vista previa de vender un piso alquilado dice lo mismo que la proyección (sin más ahorro ese año).
      const casa = { ...piso, name: 'Piso', monthlyRent: 1000, opexPct: 15, cashReturnPct: 0, useReturnPct: 0 };
      const f = planMinimo({ s1: 50000, macro: { inflation: '2' }, assets: [casa, act('cash', 50000, { owner: 'p1' })] });
      cargaPlan(f);
      const y = START_YEAR + 9;
      openReEventModal(y); populateReSellSelect(y); $('reSellAssetSelect').value = 'p'; updateReSellPreviewDetails();
      const previa = Number($('lblSellTaxEst').innerText.replace(/[^\d]/g, ''));
      f.realEstateEvents = [{ id: 'v', type: 'sell', assetId: 'p', name: 'Piso', year: y }]; cargaPlan(f);
      out.venta = [previa, annualReportsData[y].capTaxesPaid]; out.dif.push(dif());
      return out;
    });
    r.globos.forEach((g, i) => assert(g.length === 0, `globos del plan ${i}: ${g.length}, p. ej. ${g.slice(0, 5).join(' | ')}`));
    assert(r.vende > 3, `el segundo plan tiene que vender con impuestos: ${r.vende} años`);
    near(r.amort[0], 990, 0.01, 'amortización del segundo año'); near(r.amort[1], 990, 0.01, 'la misma a los veinte años');
    near(r.amort[2], 33000, 0.01, 'tope: lo que costó la construcción'); near(r.amort[3], 495, 0.01, 'primer año, medio'); near(r.amort[4], 0, 0.01, 'agotada');
    near(r.min[0], 5550 + (2400 + 2700 + 2800) / 2, 0.01, 'mínimo con un hijo menor de tres'); near(r.min[1], 5550 + 5100 / 2, 0.01, 'mínimo con dos hijos');
    near(r.min[2][0], 6700, 0.01, 'a los 65, sin hijos en casa'); near(r.min[2][1], 8100, 0.01, 'a los 75'); near(r.min[3], 5550 + 5100, 0.01, 'sin pareja, los hijos enteros');
    near(r.ss, 40000 * 0.0652, 0.01, 'las acciones cotizan');
    near(r.venta[0], r.venta[1], 2, 'vista previa de la venta'); assert(r.venta[1] > 1000, `la venta tributa: ${r.venta}`);
    assert(r.dif.every(d => d < 2), `los dos motores: ${r.dif}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'globos que suman año a año, amortización fija con tope, mínimos por hijos y edad, cotización de las acciones y vista previa de la venta';
  } finally { await browser.close(); }
}
