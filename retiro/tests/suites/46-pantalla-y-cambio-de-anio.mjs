// Lo que se ve tiene que ser lo que calcula el plan, y un plan del año pasado tiene que seguir siendo el
// mismo plan al abrirlo este.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, Y = START_YEAR, num = (t) => Number(t.replace(/[^\d,-]/g, '').replace(',', '.')) * (/^[−-]/.test(t.trim()) ? (t.includes('-') ? 1 : -1) : 1);
      const base = { inflation: '2', stockGrowth: '0', bufferMonths: '0' };
      const caja = (v) => ({ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: v });
      const deuda = { id: 'h', name: 'H', subcategory: 'personal_loans', propertyLink: '', currency: 'EUR', initialPrincipal: 120000, startDate: CURRENT_START_DATE, durationMonths: 240, interestRatePct: 3, monthlyPayment: 0, rateType: 'fixed', spreadPct: 0, balanceOverride: 0 };
      const tip = (y) => [...document.querySelectorAll('td[title*="Total Saldo Deuda"]')].map(td => td.title)[y - Y];

      // Detalle de la deuda y año libre de deuda, amortizando con el excedente.
      cargaPlan(planMinimo({ s1: 90000, cash: 1000, macro: { ...base, surplusDest: 'debtQuota' }, liabs: [deuda] }));
      const libre = Object.values(annualReportsData).find(d => Math.round(d.endDebt) === 0).year;
      out.detalle = [1, 2, libre - Y].map(k => ({ t: tip(Y + k), deuda: annualReportsData[Y + k].endDebt }));
      out.cuotas = [1, 2].map(k => num(/Cuota: ([^/]+)/.exec(tip(Y + k))?.[1] || '0'));
      out.libre = [String(libre), document.getElementById('kpiDebtFreeYear').innerText];

      // Decisiones y operaciones de años que ya no están.
      customYearlyRouting = { [Y - 1]: 'debt' };
      out.deAntes = [manualRoutingYears('surplusDest', null), manualRoutingYears('deficitDest', null)];
      const piso = { id: 'p', name: 'Piso', category: 'real_estate', useType: 'vacant', owner: 'p1', currency: 'EUR', value: 200000, purchasePrice: 150000 };
      const hipo = { ...deuda, id: 'hp', subcategory: 'mortgages', propertyLink: 'p', initialPrincipal: 90000 };
      const f = planMinimo({ s1: 60000, cash: 400000, macro: { ...base, propertyInflation: '4', propertyInflationCoupled: false, rentInflation: '1', rentInflationCoupled: false }, assets: [caja(400000), piso], liabs: [hipo] });
      f.realEstateEvents = [{ id: 'v0', type: 'sell', assetId: 'p', year: Y - 1 }];
      cargaPlan(f);
      document.getElementById('modalReSellYear').value = Y + 3; populateReSellSelect(Y + 3);
      out.vendible = [...document.getElementById('reSellAssetSelect').options].some(o => o.value === 'p');

      // Vista previa de la venta contra lo que hace el plan.
      const previa = (id, y) => { document.getElementById('modalReSellYear').value = y; populateReSellSelect(y); document.getElementById('reSellAssetSelect').value = id; updateReSellPreviewDetails(); return ['lblSellValEst', 'lblSellMortCancelEst', 'lblSellNetLiquidityEst'].map(i => num(document.getElementById(i).innerText)); };
      const hecha = () => { const y = annualReportsData; return y; };
      realEstateEvents = []; runSimulation();
      out.previa = previa('p', Y + 3);
      const sinVenta = annualReportsData[Y + 3];
      realEstateEvents = [{ id: 'v1', type: 'sell', assetId: 'p', year: Y + 3 }]; runSimulation();
      const conVenta = annualReportsData[Y + 3];
      out.motor = { hipoteca: sinVenta.endDebt - conVenta.endDebt, valor: 200000 * Math.pow(1.04, 3 + getRemainingYearFraction()), caja: conVenta.endNW - sinVenta.endNW };
      // Un piso que vale menos que su hipoteca: hay que poner dinero y la vista previa lo dice.
      realEstateEvents = []; assetsData.find(a => a.id === 'p').value = 50000; runSimulation();
      out.negativa = previa('p', Y + 1)[2];

      // Compra futura: abrir y guardar no cambia el precio; las cabeceras son de hoy; la hipoteca no se edita.
      realEstateEvents = [{ id: 'c', type: 'buy', assetId: 're_buy_x', name: 'Casa', useType: 'rented', owner: 'p1', year: Y + 6, priceTodayEUR: 100000, rentTodayEUR: 500, opexPct: 15, downPct: 30, expPct: 10, hasMort: true, mortRate: 2.5, mortYears: 20 }];
      assetsData.find(a => a.id === 'p').value = 200000; runSimulation(); renderCategorizedAssetsAndDebts();
      for (let i = 0; i < 2; i++) { editAssetModal('re_buy_x'); document.getElementById('assetModal').querySelector('form').requestSubmit(); }
      out.precio = realEstateEvents[0].priceTodayEUR; out.renta = realEstateEvents[0].rentTodayEUR;
      const cab = (id, txt) => num(/\(([^)]*€)/.exec([...document.querySelectorAll(`#${id} strong`)].find(s => s.innerText.includes(txt)).innerText)[1]);
      out.cabeceras = [cab('assetsCategorizedTables', 'Inmuebles'), cab('liabilitiesCategorizedTables', 'Hipotecaria')];
      const fila = document.querySelector('[data-fila="mort_re_buy_x"]');
      out.fila = fila && [fila.querySelectorAll('button').length, /Compra prevista/.test(fila.innerText)];
      out.ficha = previa('re_buy_x', Y + 10)[0];

      // Gráfica de crecimiento: el porcentaje no son euros.
      switchTab('tab-charts', document.querySelector('.tab-btn')); runSimulation();
      const cb = realGrowthRateChartInstance?.options.plugins.tooltip.callbacks.label;
      out.pct = cb ? cb({ dataset: { label: 'C', yAxisID: 'y' }, parsed: { y: 2.5 } }) : 'sin gráfica';

      // Con más de 70 años la edad de retiro no está fuera de rango.
      const viejo = planMinimo({ age1: 75, s1: 0, cash: 100000, macro: base }); viejo.careers[1].age = 75; viejo.macro.retireAgeP1 = '74';
      out.viejo = applyStateObject(viejo) || '';

      // El plan de un año antes, puesto al día, acaba igual: mismos años de trabajo y misma cotización.
      const c = { age: 40, cotizados: 14, paroInitMonths: 10, stages: [{ type: 'employed', years: 5, tenureBefore: 3 }, { type: 'freelance', years: 4 }] };
      const cot = (x) => { careers[1] = JSON.parse(JSON.stringify(x)); careers[1].stages.forEach(s => { s.salary = 30000; s.salaryIncCoupled = true; }); return getParticipantContributedYears(1, 49); };
      const antes = cot(c), k = JSON.parse(JSON.stringify(c)); k.age++; correrVidaLaboral(k, 1);
      const z = JSON.parse(JSON.stringify(c)); z.age += 6; correrVidaLaboral(z, 6);
      out.vida = { antes, uno: cot(k), k, seis: cot(z), z };
      return out;
    });
    r.detalle.forEach((d, i) => near(Number(/Pendiente: ([\d.]+)/.exec(d.t)[1].replace(/\./g, '')), d.deuda, 1, `detalle de la deuda, caso ${i}`));
    assert(Math.abs(r.cuotas[1]) < Math.abs(r.cuotas[0]) - 5, `la cuota del detalle no baja al amortizar: ${r.cuotas}`);
    assert(r.libre[1].includes(r.libre[0]), `la tarjeta dice «${r.libre[1]}» y la deuda acaba en ${r.libre[0]}`);
    assert(r.deAntes.flat().length === 0, `cuentan decisiones de un año pasado: ${JSON.stringify(r.deAntes)}`);
    assert(r.vendible, 'una venta del año pasado bloquea el inmueble');
    near(r.previa[0], r.motor.valor, 1, 'vista previa: valor'); near(Math.abs(r.previa[1]), r.motor.hipoteca, 2, 'vista previa: hipoteca');
    assert(r.negativa < -20000, `vista previa de una venta en negativo: ${r.negativa}`);
    near(r.precio, 100000, 1, 'precio tras guardar sin tocar'); near(r.renta, 500, 0.1, 'renta tras guardar sin tocar');
    near(r.cabeceras[0], 200000, 1, 'cabecera de inmuebles'); assert(r.cabeceras[1] > 85000 && r.cabeceras[1] < 91000, `cabecera de hipotecas: ${r.cabeceras[1]}`);
    assert(r.fila && r.fila[0] === 0 && r.fila[1], `la hipoteca de una compra futura lleva botones: ${r.fila}`);
    near(r.ficha, 100000 * Math.pow(1.04, 10), 2, 'vista previa de vender una compra futura');
    assert(r.pct.trim() === 'C: 2,50 %', `rótulo del porcentaje: ${r.pct}`);
    assert(!/edad de retiro/.test(r.viejo), `aviso falso con 75 años: ${r.viejo}`);
    near(r.vida.uno, r.vida.antes, 0.05, 'años cotizados un año después'); near(r.vida.seis, r.vida.antes, 0.05, 'seis años después');
    assert(r.vida.k.stages[0].years === 4 && r.vida.k.stages[0].tenureBefore === 4 && r.vida.k.cotizados === 15 && r.vida.k.paroInitMonths === 14, `vida laboral al año: ${JSON.stringify(r.vida.k)}`);
    assert(r.vida.z.stages.length === 1 && r.vida.z.stages[0].type === 'freelance' && r.vida.z.stages[0].years === 3, `vida laboral a los seis años: ${JSON.stringify(r.vida.z)}`);

    // Un gasto recién escrito no se pierde al recargar.
    await page.evaluate(() => { const i = document.getElementById('exp_food'); i.value = '777'; i.dispatchEvent(new Event('input', { bubbles: true })); window.dispatchEvent(new Event('pagehide')); });
    const g = await page.evaluate(() => JSON.parse(localStorage.getItem('fire_v26_autosave')).familyExpenses.food);
    assert(Number(g) === 777, `gasto recién escrito: ${g}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'detalle de deuda · decisiones y ventas del año pasado · vista previa de venta · compras futuras · edades y vida laboral';
  } finally { await browser.close(); }
}
