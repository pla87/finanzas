// Lo que se escribe en las fichas llega a la proyección tal como se escribió, también en otra divisa.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, $ = (id) => document.getElementById(id);
      const base = { inflation: '0', stockGrowth: '6', bufferMonths: '0', deficitDest: 'stocks' };
      const piso = (currency, k) => ({ id: 'piso', name: 'Piso', category: 'real_estate', owner: 'p1', currency, value: 200000 * k, purchasePrice: 150000, purchaseDate: '2015-05', useType: 'rented', monthlyRent: 1000 * k, opexPct: 15, cashReturnPct: 0, useReturnPct: 0 });
      const act = (category, v) => ({ id: category, name: category, category, owner: 'p1', currency: 'EUR', value: v, acquisitionCost: v, cashReturnPct: 0, useReturnPct: 0 });
      const dif = () => Math.max(...evaluateRetirementSafety(Number($('retireAge').value), Number($('retireAgeP2').value), { collect: true }).series.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));

      // 1. El alquiler va en la divisa del inmueble, como su valor (y como lo entiende Balance).
      const final = (currency, k) => { cargaPlan(planMinimo({ s1: 50000, macro: base, assets: [piso(currency, k)] })); return [Object.values(annualReportsData).at(-1).endNW, dif()]; };
      out.divisa = [final('EUR', 1)];
      out.divisa.push(final('PHP', exchangeRates.PHP)); // el cambio, el del plan ya cargado
      editAssetModal('piso');
      out.ficha = [$('modalAssetRentCur')?.innerText, $('modalAssetCashNote').innerText, Number($('modalAssetCashReturn').value)];

      // 2. En la ficha del año, aportación, venta y rentabilidad explican lo que cambian las acciones.
      cargaPlan(planMinimo({ age1: 60, ret1: 60, s1: 0, stage: { type: 'unemployed' }, macro: base, assets: [{ id: 's', name: 'Fondo', category: 'stocks', owner: 'p1', currency: 'EUR', value: 900000, acquisitionCost: 900000, cashReturnPct: 0, useReturnPct: 0 }] }));
      openYearReport(START_YEAR + 2);
      const num = (s) => { const m = /([−-]?)\s*([\d.]+)/.exec(s.replace('+', '')); return (m[1] ? -1 : 1) * Number(m[2].replace(/\./g, '')); };
      const linea = [...document.querySelectorAll('[data-rep-tabla] > div')].find(d => d.innerText.includes('Acciones Crecimiento'));
      out.linea = [linea.innerText, linea.innerText.match(/(Aport\.|Venta|Rentab\.) [^|)]+/g).reduce((s, x) => s + num(x.replace(/^\S+ /, '')), 0), num(linea.nextElementSibling.innerText)];

      // 3. De dividendo a crecimiento en la ficha: no se queda cobrando un dividendo que ya no se ve.
      const fondo = (o) => ({ id: 'd', name: 'Fondo', category: 'divStocks', owner: 'p1', currency: 'EUR', value: 100000, acquisitionCost: 100000, cashReturnPct: 3, useReturnPct: 0, capitalReturnPct: 3, ...o });
      const guarda = (form) => $(form).querySelector('form').requestSubmit();
      cargaPlan(planMinimo({ macro: base, assets: [fondo({ cashReturnCoupled: false })] }));
      editAssetModal('d'); $('modalAssetCategory').value = 'stocks'; $('modalAssetCategory').dispatchEvent(new Event('change')); guarda('assetModal');
      const d = assetsData.find(a => a.id === 'd'); out.dividendo = [d.category, d.cashReturnPct];
      cargaPlan(planMinimo({ macro: base, assets: [fondo({ category: 'stocks', cashReturnPct: 2 })] }));
      editAssetModal('d'); guarda('assetModal'); out.respeta = assetsData.find(a => a.id === 'd').cashReturnPct;

      // 4. La cuota que traía el fichero sobrevive a abrir y guardar; si cambia el tipo, se recalcula.
      const hip = { id: 'h', name: 'Hipoteca', subcategory: 'mortgages', propertyLink: '', currency: 'EUR', initialPrincipal: 200000, startDate: '2020-01', durationMonths: 300, interestRatePct: 3, monthlyPayment: 1500, noMonthlyPayment: false, rateType: 'fixed', spreadPct: 0, balanceOverride: 0 };
      cargaPlan(planMinimo({ macro: base, liabs: [hip] }));
      const cuota = () => liabilitiesData.find(l => l.id === 'h').monthlyPayment;
      editDebtModal('h'); guarda('debtModal'); out.cuota = [cuota()];
      editDebtModal('h'); $('modalDebtRate').value = 4; guarda('debtModal'); out.cuota.push(cuota());

      // 5. Vender un piso alquilado devuelve la amortización que ha deducido el alquiler.
      const venta = (compra) => {
        const f = planMinimo({ s1: 50000, cash: 300000, macro: { ...base, inflation: '0', deficitDest: 'cash' }, assets: compra ? [] : [{ ...piso('EUR', 1), value: 250000, purchasePrice: 200000, capitalReturnPct: 2, capitalReturnCoupled: false }] });
        f.realEstateEvents = [{ id: 'v', type: 'sell', assetId: compra ? 're_buy_x' : 'piso', name: 'Piso', year: START_YEAR + 10 }];
        if (compra) f.realEstateEvents.unshift({ id: 'c', type: 'buy', assetId: 're_buy_x', name: 'Piso', useType: 'rented', owner: 'p1', year: START_YEAR + 2, priceTodayEUR: 250000, rentTodayEUR: 1000, opexPct: 15, downPct: 100, expPct: 10, hasMort: false, ownRates: { capitalReturnPct: 2, capitalReturnCoupled: false } });
        cargaPlan(f);
        return { imp: annualReportsData[START_YEAR + 10].capTaxesPaid, dif: dif() };
      };
      const frac = getRemainingYearFraction(), ahorro = (b) => calculateSavingsTax(b);
// 3 % al año de la construcción (30 %) sobre lo que costó, con sus gastos: fija, no crece con el mercado.
      const suma = (coste, anios) => coste * 1.1 * 0.3 * 0.03 * anios;
      const v1 = 250000 * Math.pow(1.02, 10 + frac), v2 = 250000 * Math.pow(1.02, 8);
      out.venta = [[venta(false), ahorro(v1 * 0.97 - 200000 * 1.1 + suma(200000, 10 + frac))], [venta(true), ahorro(Math.max(0, v2 * 0.97 - 275000 + suma(250000, 8)))]];

      // 6. El paro paga su cotización: 4,7 % de la base reguladora, no de la prestación.
      out.paro = [unemploymentBenefitFor(1500, 12, 0, 1, 0), 1500 * (6 * 0.65 + 6 * 0.55) + 1500 * 12 * 0.003, unemploymentBenefitFor(5000, 1, 0, 1, 0), PARO_MONTHLY_CAPS_TODAY[0] - 235];

      // 7. Un seguro que cambia de titular deja de recibir el ahorro del otro.
      const seg = (id, owner) => ({ id, name: id, category: 'pensionIns', owner, currency: 'EUR', value: 1000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 });
      const ahorroEn = (duenyo) => {
        cargaPlan(planMinimo({ partner: true, s1: 50000, s2: 20000, macro: base, stage: { compPensionPct: 10, targetAssetId: 'mio' }, assets: [act('cash', 50000), seg('mio', duenyo), seg('otro', 'p1')] }));
        return splitRetirementSaving(careers[1].stages[0], 50000, 1, 50000, assetsData, 1).insId;
      };
      out.seguro = [ahorroEn('p1'), ahorroEn('p2'), dif()];
      return out;
    });
    near(r.divisa[1][0] / r.divisa[0][0], 1, 0.0001, `alquiler en pesos: ${r.divisa}`);
    assert(r.divisa.every(x => x[1] < 2), `los dos motores: ${r.divisa}`);
    assert(r.ficha[0] === 'PHP' && /12\.000\s€/.test(r.ficha[1]), `ficha: ${r.ficha}`); near(r.ficha[2], 5.1, 0.02, '% efectivo de la ficha');
    assert(/Venta/.test(r.linea[0]), `ficha del año: ${r.linea[0]}`); near(r.linea[1], r.linea[2], 3, `las partes de las acciones: ${r.linea}`);
    assert(r.dividendo.join() === 'stocks,0', `dividendo oculto: ${r.dividendo}`); assert(r.respeta === 2, `el del fichero se respeta: ${r.respeta}`);
    assert(r.cuota.join() === '1500,0', `cuota de la hipoteca al guardar: ${r.cuota}`);
    r.venta.forEach(([v, debe], i) => { near(v.imp, debe, 30, `impuesto de la venta, caso ${i}`); assert(v.dif < 2, `motores en la venta ${i}: ${v.dif}`); });
    near(r.paro[0], r.paro[1], 1, 'paro con su cotización'); near(r.paro[2], r.paro[3], 1, 'paro con tope');
    assert(r.seguro[0] === 'mio' && r.seguro[1] === '' && r.seguro[2] < 2, `seguro que cambia de titular: ${r.seguro}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'alquiler en otra divisa, ficha del año, dividendo oculto, cuota del fichero, venta con amortización, cotización del paro y titular del seguro';
  } finally { await browser.close(); }
}
