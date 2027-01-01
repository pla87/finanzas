// Cuentas hechas aparte, a mano o con un cuadro mes a mes, contra lo que dan los motores. Compararlos entre
// sí no veía ninguno de estos fallos: estaban copiados en los dos.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

// Escala del ahorro, escrita otra vez aquí a propósito.
const ahorro = (b) => { let c = 0, p = 0; for (const [h, r] of [[6000, .19], [50000, .21], [200000, .23], [300000, .27], [Infinity, .30]]) { if (b > p) c += (Math.min(b, h) - p) * r; p = h; } return c; };
// Pagos del año de un préstamo, mes a mes. `desde` y `hasta` son meses contados desde hoy.
const cuadro = (P, tipo, n, primerMes, meses) => {
  const r = tipo / 1200, q = r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; let s = P, pagado = 0;
  for (let m = 0; m < meses; m++) { if (m < primerMes || s <= 0.005) continue; const c = Math.min(q, s * (1 + r)); s = s * (1 + r) - c; pagado += c; }
  return { pagado, saldo: s };
};

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      const out = {}, Y = START_YEAR, mesHoy = Number(CURRENT_START_DATE.slice(5));
      const base = { inflation: '0', stockGrowth: '0', bufferMonths: '0', deficitDest: 'stocks' };
      const caja = (v) => ({ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: v });
      const fondo = (category, v, coste, owner = 'p1', o = {}) => ({ id: category + owner, name: 'F', category, owner, currency: 'EUR', value: v, acquisitionCost: coste, purchasePrice: coste, capitalReturnPct: 0, capitalReturnCoupled: false, cashReturnPct: 0, cashReturnCoupled: false, ...o });
      const deuda = (o) => ({ id: 'h', name: 'H', subcategory: 'personal_loans', propertyLink: '', currency: 'EUR', initialPrincipal: 120000, startDate: CURRENT_START_DATE, durationMonths: 120, interestRatePct: 0, monthlyPayment: 0, rateType: 'fixed', spreadPct: 0, balanceOverride: 0, ...o });
      const dif = () => { const s = evaluateRetirementSafety(+retireAge.value, +retireAgeP2.value, { collect: true }).series; return Math.max(...s.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW))); };

      // 1. Cuotas que vencen de verdad. Vía baja de nivel: se carga la hipoteca tal cual, sin normalizar.
      const pagos = (o) => { const c = cargaPlan(planMinimo({ s1: 60000, cash: 400000, macro: base })); liabilitiesData = [deuda(o)]; runSimulation(); return { p: Object.values(annualReportsData).slice(0, 12).map(d => [d.debtService, d.endDebt]), dif: dif() }; };
      out.septiembre = pagos({ subcategory: 'mortgages', startDate: `${Y + 1}-09`, interestRatePct: 3 });
      out.corto = pagos({ initialPrincipal: 15000, durationMonths: 17, interestRatePct: 20 });
      out.sinPlazo = pagos({ initialPrincipal: 120000, durationMonths: 0, interestRatePct: 3 });
      out.mesHoy = mesHoy;

      // 2. Art. 20: los tramos miran el rendimiento antes de los 2.000 €.
      out.art20 = [14000, 16000, 18000, 20000].map(w => getGeneralBaseBreakdown(w).workReduction);
      // 3. Mínimo personal sobrante al ahorro.
      out.dividendos = (() => { const c = cargaPlan(planMinimo({ s1: 0, ret1: 40, assets: [caja(500000), fondo('divStocks', 750000, 750000, 'p1', { cashReturnPct: 4 })], stage: { type: 'unemployed' }, macro: { ...base, divYield: '4' } })); const d = c.proj[1]; return { neto: d.netDivInterests, dif: dif() }; })();
      // 4. Con el euríbor subiendo, una hipoteca con el plazo acortado no puede pagar menos.
      out.euribor = (() => {
        const f = planMinimo({ s1: 60000, cash: 100000, macro: { ...base }, liabs: [deuda({ subcategory: 'mortgages', initialPrincipal: 150000, startDate: CURRENT_START_DATE, durationMonths: 300, interestRatePct: 2.5, rateType: 'variable', spreadPct: 0.5 })] });
        cargaPlan(f); customYearlyRouting[Y + 1] = 'debt'; runSimulation();
        const sube = []; for (let i = 3; i < 60; i++) sube[i] = { euriborDelta: 2 };
        const deudaEn = (o) => evaluateRetirementSafety(65, 65, { collect: true, ...o }).series.map(x => x.debt ?? x.endDebt);
        return { campos: Object.keys(evaluateRetirementSafety(65, 65, { collect: true }).series[0]), sin: deudaEn({}), con: deudaEn({ rateOverrides: sube }), nw: [{}, { rateOverrides: sube }].map(o => evaluateRetirementSafety(65, 65, { collect: true, ...o }).series[12].nominalNW) };
      })();
      // 6. Tope del paro por hijos, y 9. tope de la indemnización.
      out.paro = [[], [10], [10, 12], [10, 24], [27, 28]].map(h => { childrenAges = h; return unemploymentBenefitFor(5000, 12, 0, 1, hijosParaElParo(0, 30)); });
      const despido = (dias) => { const c = cargaPlan(planMinimo({ s1: 50000, macro: base, stage: { years: 1, endType: 'dismissal', layoffDays: dias, tenureBefore: 40 } })); return Math.max(...c.proj.map(d => d.netLabor)); };
      out.indemnizacion = [despido(20), despido(33)];

      // 7 y 8. Vender fondos: el conjunto va a medias, y la segunda venta se apila sobre la primera.
      const venta = (assets, partner, gasto) => { const f = planMinimo({ partner, s1: 0, s2: 0, ret1: 40, ret2: 40, assets, stage: { type: 'unemployed' }, macro: base }); f.familyExpenses = Object.fromEntries(Object.entries(f.familyExpenses).map(([k, v]) => [k, typeof v === 'number' ? 0 : v])); f.familyExpenses.otherFixed = gasto; const c = cargaPlan(f); return { imp: c.proj[1].capTaxesPaid, dif: dif() }; };
      const gasto = 100000;
      out.gasto = gasto;
      out.conjunto = venta([fondo('stocks', 2000000, 1, 'joint')], true, gasto);
      out.solo = venta([fondo('stocks', 2000000, 1, 'p1')], true, gasto);
      const primero = 100000 * getRemainingYearFraction();
      out.dos = venta([fondo('stocks', 90000, 1), fondo('divStocks', 2000000, 1)], false, gasto);

      // 10. La crisis no se diluye en un año a medias. 11. Base reguladora con subida propia.
      const pico = STRESS_SCENARIOS.find(s => s.years.some(y => y.ret < 0));
      out.crisis = Object.keys(buildStressPath(pico, 0))[0];
      const baseReg = (o) => { cargaPlan(planMinimo({ s1: 30000, ret1: 67, stage: o, macro: { inflation: '2' } })); return pensionBaseDetails(1, 67, 67).base; };
      out.reg = [baseReg({ salaryIncCoupled: true }), baseReg({ salaryInc: 2, salaryIncCoupled: false }), baseReg({ salaryInc: 0, salaryIncCoupled: false }), baseReg({ salaryInc: 4, salaryIncCoupled: false })];
      // El patrimonio real del cierre descuenta también lo que queda del primer año: una caja al 0 % que nadie toca.
      out.real = (() => { const f = planMinimo({ s1: 0, ret1: 40, assets: [caja(500000)], stage: { type: 'unemployed' }, macro: { ...base, inflation: '3' } }); cargaPlan(f); const s = evaluateRetirementSafety(+retireAge.value, 65, { collect: true }).series; return [0, 5].map(k => { const d = annualReportsData[Y + k]; return [d.endNW / d.endRealNW, Math.pow(1.03, k + getRemainingYearFraction()), d.endRealNW - s[k].realNW]; }); })();
      return out;
    });

    // 1
    const hasta = (k) => 12 * k + 13 - r.mesHoy;           // meses desde hoy hasta el cierre del año k
    const compara = (nombre, x, P, tipo, n, primero, anios) => anios.forEach(k => {
      const a = k ? cuadro(P, tipo, n, primero, hasta(k - 1)) : { pagado: 0 }, b = cuadro(P, tipo, n, primero, hasta(k));
      near(x.p[k][0], b.pagado - a.pagado, 2, `${nombre}: pagado el año ${k}`); near(x.p[k][1], b.saldo, 2, `${nombre}: saldo del año ${k}`);
    });
    compara('hipoteca que empieza en septiembre', r.septiembre, 120000, 3, 120, hasta(0) + 8, [0, 1, 2, 10, 11]);
    compara('préstamo corto y caro', r.corto, 15000, 20, 17, 0, [0, 1, 2]);
    assert(r.sinPlazo.p[0][0] === 0 && r.sinPlazo.p[1][1] > 123000, `una deuda sin plazo ni cuota se paga sola: ${r.sinPlazo.p.slice(0, 2)}`);
    for (const k of ['septiembre', 'corto', 'sinPlazo']) near(r[k].dif, 0, 2, `${k}: los dos motores`);
    // 2: 7.302 € hasta 14.852 €; 7.302 − 1,75 × exceso; 2.364,34 − 1,14 × exceso; nada desde 19.747,50 €.
    [7302, 7302 - 1.75 * 1148, 2364.34 - 1.14 * 326.48, 0].forEach((v, i) => near(r.art20[i], v, 0.01, `reducción del art. 20, caso ${i}`));
    // 3: 30.000 € de dividendos y nada más: se restan los 5.550 € al 19 %.
    near(r.dividendos.neto, 30000 - (ahorro(30000) - ahorro(5550)), 30, 'dividendos sin otra renta'); near(r.dividendos.dif, 0, 2, 'dividendos: los dos motores');
    // 4
    assert(r.euribor.nw[1] < r.euribor.nw[0] - 1000, `subir el euríbor no encarece una hipoteca con el plazo acortado: ${r.euribor.nw}`);
    // 6: 12 meses con sueldo de 5.000 €: siempre el tope.
    // Menos la cotización del trabajador: el 4,7 % de los 5.000 € de base reguladora, 235 € al mes.
    assert(JSON.stringify(r.paro.map(Math.round)) === JSON.stringify([1225, 1400, 1575, 1575, 1225].map(v => (v - 235) * 12)), `tope del paro por hijos: ${r.paro}`);
    assert(r.indemnizacion[0] < r.indemnizacion[1] - 20000, `con 20 días el tope son 12 mensualidades, no 24: ${r.indemnizacion}`);
    // 7: para sacar 100.000 € netos con todo ganancia, B − impuesto(B) = 100.000, cada uno con su escala y su mínimo.
    const bruto = (partes, neto) => { let a = neto, b = neto * 2; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; const imp = partes * (ahorro(m / partes) - ahorro(5550)); if (m - imp < neto) a = m; else b = m; } return a; };
    near(r.conjunto.imp, bruto(2, r.gasto) - r.gasto, 60, 'fondo conjunto: mitad de la ganancia cada uno'); near(r.solo.imp, bruto(1, r.gasto) - r.gasto, 60, 'fondo de uno');
    // 8: que haya que tocar dos fondos no abarata el impuesto.
    near(r.dos.imp, bruto(1, r.gasto) - r.gasto, 60, 'dos fondos vendidos el mismo año');
    for (const k of ['conjunto', 'solo', 'dos']) near(r[k].dif, 0, 2, `${k}: los dos motores`);
    // 10 y 11
    assert(r.crisis === '1', `con el año a medias la crisis empieza en el índice ${r.crisis}`);
    near(r.reg[0], 30000, 1, 'base con subida ligada al IPC'); near(r.reg[1], 30000, 1, 'base con un 2 % propio e IPC del 2 %');
    assert(r.reg[2] < 25500 && r.reg[2] > 21000, `base con el sueldo congelado: ${r.reg[2]}`); assert(r.reg[3] > 36000, `base con un 4 %: ${r.reg[3]}`);
    r.real.forEach(([hay, debe, dif]) => { near(hay, debe, 1e-6, 'inflación hasta el cierre'); near(dif, 0, 2, 'patrimonio real: los dos motores'); });
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'cuotas, art. 20, mínimo al ahorro, euríbor, paro por hijos, indemnización, fondos por titular, crisis y base reguladora';
  } finally { await browser.close(); }
}
