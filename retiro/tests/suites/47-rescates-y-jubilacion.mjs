// Más cuentas hechas aparte: lo que tributa un rescate, la pensión de quien ya no trabaja, la edad FIRE con
// alquileres, los gastos de una compra del plan, el colchón en un año de caída y el plan que cambia de año.
import { ANIO } from '../harness.mjs';
import { instalaPlanMinimo } from '../plan-minimo.mjs';

const ahorro = (b) => { let c = 0, p = 0; for (const [h, r] of [[6000, .19], [50000, .21], [200000, .23], [300000, .27], [Infinity, .30]]) { if (b > p) c += (Math.min(b, h) - p) * r; p = h; } return c; };

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, Y = START_YEAR;
      const base = { inflation: '0', stockGrowth: '0', bufferMonths: '0', deficitDest: 'stocks' };
      const caja = (v) => ({ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: v });
      const act = (category, v, o = {}) => ({ id: category + (o.owner || ''), name: category, category, owner: 'p1', currency: 'EUR', value: v, acquisitionCost: v, purchasePrice: v, capitalReturnPct: 0, capitalReturnCoupled: false, cashReturnPct: 0, cashReturnCoupled: false, ...o });
      const paro = { type: 'unemployed' };
      const serie = (o = {}) => evaluateRetirementSafety(+retireAge.value, +retireAgeP2.value, { collect: true, ...o }).series;
      const dif = () => Math.max(...serie().map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));
      const irpf = (w) => calculateIRPFTax(w, 0, 'madrid', 0, 0, 0);

      // 1. Rescatar un plan tributa encima de la pensión. Con pareja, cada uno en su declaración.
      const rescate = (partner, assets) => {
        const f = planMinimo({ partner, age1: 68, ret1: 68, age2: 68, ret2: 68, s1: 0, s2: 0, stage: paro, macro: { ...base, countPublicPension: true }, assets: [caja(0), ...assets] });
        [1, 2].forEach(p => { f.careers[p].cotizados = 37; }); f.familyExpenses.food = 6000;
        cargaPlan(f);
        const a = annualReportsData[Y + 2], bruto = annualReportsData[Y + 1].endPens - a.endPens;
        return { bruto, impuesto: a.capTaxesPaid, p1: a.publicPensionP1, p2: a.publicPensionP2, dif: dif() };
      };
      const solo = rescate(false, [act('pensions', 2e6)]);
      out.solo = { ...solo, debe: irpf(solo.p1 + solo.bruto) - irpf(solo.p1) };
      const dos = rescate(true, [act('pensions', 3e6, { owner: 'p1' }), act('pensions', 1e6, { owner: 'p2' })]);
      out.dos = { ...dos, debe: irpf(dos.p1 + dos.bruto * 0.75) - irpf(dos.p1) + irpf(dos.p2 + dos.bruto * 0.25) - irpf(dos.p2) };

      // 2. Quien se jubila sin estar trabajando cobra la pensión del año entera; quien trabaja hasta ese año, media.
      const pens = (o) => { const g = planMinimo({ age1: 65, ret1: 68, cash: 900000, macro: { ...base, countPublicPension: true }, ...o }); g.careers[1].cotizados = 37; cargaPlan(g); return [...[2, 3, 4].map(k => annualReportsData[Y + k].publicPension), dif()]; };
      out.parado = pens({ s1: 0, stage: paro }); out.trabajando = pens({ s1: 40000 });

      // 3. La edad FIRE descuenta el IRPF del alquiler: con lo justo en bruto todavía no se llega.
      const piso = (renta) => ({ id: 'p', name: 'P', category: 'real_estate', useType: 'rented', owner: 'p1', currency: 'EUR', value: 400000, purchasePrice: 400000, monthlyRent: renta, opexPct: 0 });
      const fire = (renta) => { const g = planMinimo({ s1: 60000, macro: base, assets: [caja(50000), piso(renta)] }); cargaPlan(g); return { edad: document.getElementById('kpiFireAge').innerText, gasto: annualReportsData[Y + 1].livingExpenses, renta: annualReportsData[Y + 1].netRental }; };
      const gasto = fire(1000).gasto;
      out.fire = [fire(gasto / 12 * 1.03), fire(gasto / 12 * 2)];

      // 4. Una compra del plan se vende deduciendo sus gastos, no siempre el 10 %.
      const compraVenta = (expPct, vende) => {
        const g = planMinimo({ s1: 60000, cash: 900000, macro: { ...base, propertyInflation: '5', propertyInflationCoupled: false } });
        g.realEstateEvents = [{ id: 'c', type: 'buy', assetId: 're_buy_x', name: 'Casa', useType: 'vacant', owner: 'p1', year: Y + 1, priceTodayEUR: 200000, rentTodayEUR: 0, opexPct: 0, downPct: 100, expPct, hasMort: false },
          ...(vende ? [{ id: 'v', type: 'sell', assetId: 're_buy_x', year: Y + 5 }] : [])];
        cargaPlan(g); return { nw: annualReportsData[Y + 5].endNW, dif: dif() };
      };
      const p0 = 200000 * 1.05, v5 = p0 * Math.pow(1.05, 4);
      out.venta = [0, 15].map(e => { const con = compraVenta(e, true), sin = compraVenta(e, false);
        document.getElementById('modalReSellYear').value = Y + 5; populateReSellSelect(Y + 5); document.getElementById('reSellAssetSelect').value = 're_buy_x'; updateReSellPreviewDetails();
        return { quita: sin.nw - con.nw - v5 * RE_SELL_COST_PCT, gana: v5 * (1 - RE_SELL_COST_PCT) - p0 * (1 + e / 100), previa: Number(document.getElementById('lblSellTaxEst').innerText.replace(/[^\d]/g, '')), dif: con.dif }; });

      // 5. Euríbor: una hipoteca variable que empieza a mitad de año paga ese año los meses que le tocan.
      const hip = { id: 'h', name: 'H', subcategory: 'mortgages', propertyLink: '', currency: 'EUR', initialPrincipal: 120000, startDate: `${Y + 1}-09`, durationMonths: 240, interestRatePct: 3, monthlyPayment: 0, rateType: 'variable', spreadPct: 1, balanceOverride: 0 };
      cargaPlan(planMinimo({ s1: 60000, cash: 400000, macro: base })); liabilitiesData = [hip];
      const sube = []; for (let i = 1; i < 60; i++) sube[i] = { euriborDelta: 1e-9 };
      out.euribor = Math.max(...serie().map((x, i) => Math.abs(x.nominalNW - serie({ rateOverrides: sube })[i].nominalNW)));

      // 6. El colchón de la defensa se gasta antes de vender acciones en un año de caída.
      cargaPlan(planMinimo({ age1: 64, ret1: 60, s1: 0, stage: paro, macro: base, assets: [caja(60000), act('stocks', 600000)] }));
      const cae = []; cae[2] = { equityReturn: -0.5 }; cae[3] = { equityReturn: 1 };
      const fin = (defence) => serie({ rateOverrides: cae, defence })[4].nominalNW;
      out.colchon = { gasto: annualReportsData[Y + 2].livingExpenses, sin: fin(undefined), con: fin({ bufferMonths: 24 }) };

      // 7. Barrido por año de la crisis: con el año a medias, la de este año es la del que viene.
      cargaPlan(planMinimo({ s1: 60000, cash: 100000, macro: base })); renderRobustnessTab();
      out.barras = robTimingChartInstance.data.labels.slice(0, 2).map(Number);

      // 8. Un plan guardado el año pasado.
      const vida = (o, d, real, retiro) => { const c = { age: 50, cotizados: 20, paroInitMonths: 6, stages: [{ type: 'employed', years: 5, tenureBefore: 3, salary: 40000 }], ...o }; c.age += d; correrVidaLaboral(c, d, real, retiro); return c; };
      out.yaRetirado = vida({ age: 61, paroInitMonths: 24 }, 1, 1, 60);
      out.dosDias = vida({}, 1, 0.01, 65); out.acabada = vida({ stages: [{ type: 'employed', years: 0.5, salary: 40000 }] }, 1, 1, 65);
      const aviso = window.confirm; window.confirm = () => true;
      const queda = getRemainingYearFraction; getRemainingYearFraction = (cuando) => cuando ? 0.08 : 1;
      const plan = { exportDate: `${Y - 1}-12-31T12:00:00`, macro: { retireAgeP1: '65' }, careers: { 1: { age: 50, cotizados: 20, paroInitMonths: 24, stages: [{ type: 'employed', years: 5, tenureBefore: 3 }] } } };
      ponerEdadesAlDia(plan); getRemainingYearFraction = queda; window.confirm = aviso; out.plan = plan.careers[1];

      // 9. El desglose de los inmuebles suma también con revalorización propia.
      const g = planMinimo({ s1: 60000, macro: { ...base, inflation: '2' }, assets: [caja(1000), { ...piso(0), useType: 'vacant', capitalReturnPct: 5, capitalReturnCoupled: false }] });
      cargaPlan(g);
      out.re = [...document.querySelectorAll('[title*="VALORACIÓN CARTERA INMOBILIARIA"]')][2].title.split('\n').map(l => (/: ([+−-]?[\d.]+)/.exec(l) || [])[1]).filter(Boolean).map(x => Number(x.replace(/\./g, '')));
      return out;
    });
    near(r.solo.impuesto, r.solo.debe, 2, 'IRPF del rescate'); assert(r.solo.bruto > 5000 && r.solo.dif < 2, `rescate: ${JSON.stringify(r.solo)}`);
    near(r.dos.impuesto, r.dos.debe, 2, 'IRPF del rescate de los dos'); assert(r.dos.dif < 2, `rescate de los dos, motores: ${r.dos.dif}`);
    assert(r.parado[0] === 0 && r.parado[1] > 10000, `pensión sin trabajo: ${r.parado}`); near(r.parado[1], r.parado[2], 1, 'la pensión del año en que se jubila quien no trabaja');
    near(r.trabajando[1] * 2, r.trabajando[2], 1, 'la pensión del año en que deja de trabajar'); assert(r.parado[3] < 2 && r.trabajando[3] < 2, 'motores en el año de jubilación');
    assert(r.fire[0].renta > r.fire[0].gasto && !/^40/.test(r.fire[0].edad) && /^40/.test(r.fire[1].edad), `edad FIRE con alquileres: ${JSON.stringify(r.fire)}`);
    r.venta.forEach((v, i) => { near(v.quita, ahorro(v.gana), 3, `impuesto de vender lo comprado, caso ${i}`); near(v.previa, ahorro(v.gana), 3, `vista previa, caso ${i}`); assert(v.dif < 2, `motores: ${v.dif}`); });
    assert(r.euribor < 2, `hipoteca variable a mitad de año: ${r.euribor}`);
    // Lo que no se vendió a mitad de precio vale el doble al año siguiente.
    assert(r.colchon.con > r.colchon.sin + 0.25 * r.colchon.gasto, `colchón en un año de caída: ${JSON.stringify(r.colchon)}`);
    assert(r.barras[0] === ANIO + 1 && r.barras[1] === r.barras[0] + 1, `primer año del barrido: ${r.barras}`);
    assert(r.yaRetirado.stages.length === 1 && r.yaRetirado.stages[0].type === 'unemployed' && r.yaRetirado.cotizados === 20, `ya retirado: ${JSON.stringify(r.yaRetirado)}`);
    near(r.dosDias.stages[0].years, 4.99, 1e-6, 'dos días de trabajo'); assert(r.dosDias.cotizados === 21 && r.dosDias.stages[0].tenureBefore < 3.02, `dos días: ${JSON.stringify(r.dosDias)}`);
    assert(r.acabada.stages[0].type === 'unemployed', `etapa acabada: ${JSON.stringify(r.acabada)}`);
    assert(r.plan.age === 51 && r.plan.cotizados === 21 && r.plan.stages[0].years < 5 && r.plan.stages[0].years > 4.2, `plan del 31 de diciembre: ${JSON.stringify(r.plan)}`);
    near(r.re[0] + r.re[1], r.re[2], 1, 'desglose de los inmuebles'); assert(r.re[1] > 19000, `revalorización propia: ${r.re}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'rescates, pensión sin trabajo, FIRE con alquiler, gastos de compra, euríbor, colchón, barrido y cambio de año';
  } finally { await browser.close(); }
}
