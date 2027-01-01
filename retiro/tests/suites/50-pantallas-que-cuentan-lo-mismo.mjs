// Pantallas que contaban algo distinto del plan: la cartera de inmuebles, el origen del déficit con
// «Optimizar impuestos», los hijos ya emancipados y las etapas de menos de un año.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, Y = START_YEAR, $ = (id) => document.getElementById(id);
      const base = { inflation: '0', stockGrowth: '6', bufferMonths: '0', deficitDest: 'stocks' };
      const eur = (s) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'));
      const piso = (id, owner) => ({ id, name: id, category: 'real_estate', owner, currency: 'EUR', value: 200000, purchasePrice: 150000, purchaseDate: '2015-05', useType: 'rented', monthlyRent: 1000, opexPct: 15, cashReturnPct: 0, useReturnPct: 0 });
      const act = (category, v, coste = v) => ({ id: category, name: category, category, owner: 'p1', currency: 'EUR', value: v, acquisitionCost: coste, purchasePrice: coste, cashReturnPct: 0, useReturnPct: 0 });
      const hip = { id: 'h', name: 'Hipoteca', subcategory: 'mortgages', propertyLink: 'comun', currency: 'EUR', initialPrincipal: 100000, startDate: CURRENT_START_DATE, durationMonths: 300, interestRatePct: 3, monthlyPayment: 0, noMonthlyPayment: false, rateType: 'fixed', spreadPct: 0, balanceOverride: 0 };

      // 1. Inmobiliario: la cartera de hoy, con la parte que cuenta en el plan.
      const totales = () => ['reTotalVal', 'reTotalGrossRent', 'reTotalMortgage'].map(id => eur($(id).innerText));
      const cartera = (partner, compra) => {
        const f = planMinimo({ partner, s1: 60000, s2: 30000, cash: 400000, macro: base, liabs: [hip], assets: [act('cash', 400000), piso('mio', 'p1'), piso('comun', 'joint'), piso('suyo', 'p2')] });
        if (compra) f.realEstateEvents = [{ id: 'c', type: 'buy', assetId: 're_buy_x', name: 'Casa nueva', useType: 'rented', owner: 'p1', year: Y + 3, priceTodayEUR: 150000, rentTodayEUR: 800, opexPct: 15, downPct: 20, expPct: 10, hasMort: true, mortRate: 3, mortYears: 25 }];
        cargaPlan(f); return totales();
      };
      out.pareja = cartera(true); out.sola = cartera(false); out.compra = cartera(true, true);
      out.fila = [...$('realEstateTableBody').rows].find(x => x.innerText.includes('Casa nueva'))?.textContent.replace(/\s+/g, ' ');

      // 2. «Optimizar impuestos»: el desplegable del año lo dice, y la nota, de dónde salió.
      cargaPlan(planMinimo({ age1: 60, ret1: 60, s1: 0, stage: { type: 'unemployed' }, macro: { ...base, deficitDest: 'taxOptimized' }, assets: [act('divStocks', 500000, 50000), act('stocks', 300000)] }));
      const sel = [...document.querySelectorAll('select')].filter(s => s.title.startsWith('De dónde sale el dinero para cubrir el déficit'))[1];
      out.destino = [sel.value, sel.selectedOptions[0].innerText, sel.parentElement.textContent.replace(/\s+/g, ' ').split('➜')[1], annualReportsData[Y + 1].growthWithdrawn > 0, annualReportsData[Y + 1].divWithdrawn];
      out.avisoFalso = sel.parentElement.innerHTML.includes('Tu elección no tenía saldo');

      // 3. Los hijos emancipados no cuentan en los totales de gastos, como en la proyección.
      const conHijos = (kids, pct) => { const f = planMinimo({ kids, macro: { ...base, childrenEmancipationAge: '25' } }); f.familyExpenses.food = 300; cargaPlan(f); $('expenseChangeParam').value = pct; runSimulation(); return [$('lblExpMembersCount').innerText, $('valExpenseChange').innerText]; };
      out.hijos = [conHijos([27, 26], 10), conHijos([], 10), conHijos([3], 10)];

      // 4. Una etapa de meses que el plan no cuenta, o cuenta como un año, avisa.
      const etapas = (a, b) => {
        const f = planMinimo({ age1: 40, ret1: 55, s1: 34000, macro: base });
        const e = f.careers[1].stages[0];
        f.careers[1].stages = [{ ...e, years: a }, { ...e, company: 'Breve', years: b, salary: 120000 }, { ...e, years: 20 }];
        cargaPlan(f); return buildCronograma().problems.filter(p => p.code === 'corta').map(p => p.text);
      };
      out.etapas = [etapas(3.5, 0.5), etapas(3, 0.5), etapas(3, 1)];

      // 5. Tras pulsar «adelanta el retiro», el aviso del paro del año del retiro se va.
      const conParo = planMinimo({ age1: 40, ret1: 44, s1: 34000, macro: base }), e0 = conParo.careers[1].stages[0];
      conParo.careers[1].stages = [{ ...e0, type: 'unemployed', company: 'Espera', years: 2 }];
      conParo.careers[1].stages.push({ ...e0, years: 1 });
      cargaPlan(conParo);
      const paro = () => buildCronograma().problems.filter(p => p.code === 'paro').length;
      out.paro = [paro()]; advanceRetireTo(1, 40); out.paro.push(paro());

      // 6. Un préstamo familiar cuyo mes de devolución ya pasó lo pregunta en la tabla.
      const fam = (repayDate) => { cargaPlan(planMinimo({ liabs: [{ id: 'f', name: 'Familiar', subcategory: 'family_loans', currency: 'EUR', initialPrincipal: 9000, startDate: '2024-01', durationMonths: 12, interestRatePct: 0, monthlyPayment: 0, noMonthlyPayment: true, repayDate }] })); return [...document.querySelectorAll('td')].some(x => x.textContent.includes('¿devuelta?')); };
      out.fam = [fam(`${Y - 1}-05`), fam(CURRENT_START_DATE), fam(`${Y + 1}-05`)];
      return out;
    });
    assert(r.pareja.join() === '600000,36000,100000', `cartera de los dos: ${r.pareja}`);
    assert(r.sola.join() === '300000,18000,50000', `sin pareja, la mitad de lo conjunto y nada del otro: ${r.sola}`);
    assert(r.compra.join() === r.pareja.join() && r.fila.includes('Compra prevista en'), `una compra futura no suma hoy: ${r.compra} · ${r.fila}`);
    assert(r.destino[0] === 'taxOptimized' && r.destino[1] === 'Optimizar impuestos' && /Crecimiento/.test(r.destino[2] || '') && r.destino[3] && r.destino[4] === 0 && !r.avisoFalso, `origen del déficit: ${r.destino} ${r.avisoFalso}`);
    assert(r.hijos[0].join() === r.hijos[1].join() && r.hijos[2][0] === '2', `hijos emancipados: ${JSON.stringify(r.hijos)}`);
    assert(/no la cuenta/.test(r.etapas[0][0] || ''), `etapa que no se cuenta: ${r.etapas[0]}`); assert(/como 12 meses/.test(r.etapas[1][0] || ''), `etapa que pesa un año: ${r.etapas[1]}`); assert(r.etapas[2].length === 0, 'una de un año no avisa');
    assert(r.paro.join() === '1,0', `aviso del paro antes y después de adelantar: ${r.paro}`);
    assert(r.fam.join() === 'true,false,false', `devolución pasada: ${r.fam}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'inmuebles de hoy y del plan, origen del déficit, hijos emancipados y etapas cortas';
  } finally { await browser.close(); }
}
