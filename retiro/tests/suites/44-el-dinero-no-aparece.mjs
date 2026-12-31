// Ley de conservación: sin rentabilidades ni inflación, el patrimonio sólo puede cambiar por lo que entra
// menos lo que sale. Los dos motores coincidían entre sí y aun así creaban dinero: compararlos no basta.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      const Y = START_YEAR, out = {};
      const caja = (v) => ({ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: v });
      const acc = (v) => ({ id: 'g', name: 'G', category: 'stocks', owner: 'p1', currency: 'EUR', value: v, purchasePrice: v, capitalReturnPct: 0, capitalReturnCoupled: false });
      const piso = (v, uso = 'vacant') => ({ id: 'r1', name: 'Piso', category: 'real_estate', useType: uso, owner: 'p1', currency: 'EUR', value: v, purchasePrice: v, monthlyRent: 0, hasMaint: false });
      const fam = (o) => ({ id: 'f1', name: 'F', subcategory: 'family_loans', propertyLink: '', currency: 'EUR', initialPrincipal: 120000, startDate: CURRENT_START_DATE, durationMonths: 12, interestRatePct: 0, monthlyPayment: 0, noMonthlyPayment: true, rateType: 'fixed', spreadPct: 0, balanceOverride: 0, ...o });
      const compra = (o) => ({ id: 'e', type: 'buy', assetId: 're_buy_1', year: Y + 2, name: 'P', useType: 'habitual', owner: 'p1', priceTodayEUR: 100000, rentTodayEUR: 0, opexPct: 0, downPct: 100, expPct: 0, hasMort: false, mortRate: 0, mortYears: 0, ...o });
      const macro = { inflation: '0', stockGrowth: '0', bufferMonths: '3', deficitDest: 'stocks', propertyInflation: '0', propertyInflationCoupled: false, reMaint: '0' };
      const plan = (o) => { const f = planMinimo({ s1: 0, ...o, macro: { ...macro, ...(o.macro || {}) } }); f.familyExpenses.rent_imputed = o.alquiler || 0; return cargaPlan(f); };
      // lo que el patrimonio se separa cada año de «entradas − salidas + capital de la deuda amortizado»
      const descuadre = (c) => { let peor = 0; for (let i = 1; i < Math.min(5, c.proj.length); i++) { const d = c.proj[i], p = c.proj[i - 1]; const e = (d.endNW - p.endNW) - (d.totalInflows - d.totalOutflows + d.debtService); if (Math.abs(e) > Math.abs(peor)) peor = e; } return Math.round(peor); };
      const motores = (c) => { const s = evaluateRetirementSafety(+retireAge.value, +retireAgeP2.value, { collect: true }).series; return Math.max(...s.map((x, i) => Math.abs(x.nominalNW - c.proj[i].endNW))); };
      let c;
      c = plan({ assets: [caja(100000), acc(200000)], liabs: [fam({ repayDate: `${Y + 1}-06` })] }); out.devolucion = [descuadre(c), motores(c)];
      c = plan({ assets: [caja(150000), acc(400000)], ree: [compra({ priceTodayEUR: 250000, useType: 'vacant' })] }); out.compra = [descuadre(c), motores(c)];
      c = plan({ assets: [caja(0), acc(400000), piso(100000)], ree: [{ id: 'v', type: 'sell', assetId: 'r1', year: Y + 2 }, compra({ priceTodayEUR: 200000, useType: 'vacant' })] }); out.ventaYcompra = [descuadre(c), motores(c)];
      // Piso que vale menos que su hipoteca: venderlo no puede mejorar el patrimonio.
      const hip = fam({ subcategory: 'mortgages', noMonthlyPayment: false, propertyLink: 'r1', initialPrincipal: 180000, durationMonths: 300, interestRatePct: 0 });
      const base = { s1: 40000, assets: [caja(200000), piso(100000)], liabs: [hip] };
      const nw = (x) => Math.round(x.proj[2].endNW);
      const sin = nw(plan(base)); c = plan({ ...base, ree: [{ id: 'v', type: 'sell', assetId: 'r1', year: Y + 1 }] });
      out.vender = [nw(c) - sin, motores(c)];
      // Se vende por lo que valdría en el balance de ese cierre: lo único que se pierde es el gasto de vender.
      const sube = { assets: [caja(200000), { ...piso(100000), purchasePrice: 400000 }], s1: 40000, macro: { propertyInflation: '10' } };
      const quieto = plan(sube); c = plan({ ...sube, ree: [{ id: 'v', type: 'sell', assetId: 'r1', year: Y + 2 }] });
      out.precio = [Math.round(c.proj[2].endNW - quieto.proj[2].endNW), Math.round(-0.03 * quieto.proj[2].endRE), motores(c)];
      // Aportación voluntaria sin plan propio que la reciba: no se paga.
      const pp = (v) => nw(plan({ s1: 45000, assets: [caja(50000)], macro: { ppContribution: String(v) } }));
      out.aportacion = pp(1500) - pp(0);
      // Alquiler de la vivienda: comprar y vender son cosas de diciembre.
      const gasto = (x) => x.proj.slice(1, 5).map(p => Math.round(p.totalOutflows));
      out.alqCompra = gasto(plan({ s1: 90000, alquiler: 1500, assets: [caja(400000)], ree: [compra({})] }));
      out.alqVenta = gasto(plan({ s1: 90000, alquiler: 1500, assets: [caja(400000), piso(100000, 'habitual')], ree: [{ id: 'v', type: 'sell', assetId: 'r1', year: Y + 2 }] }));
      // Una cuota por mes, sea cual sea el día en que se abre la página.
      const dias = (y) => (new Date(y + 1, 0, 1) - new Date(y, 0, 1)) / 864e5;
      out.meses = [[1, 1], [1, 20], [1, 31], [2, 15], [6, 30], [12, 5], [12, 31]].map(([m, d]) => {
        const hoy = Math.round((new Date(Y, m - 1, d) - new Date(Y, 0, 1)) / 864e5) + 0.6;
        const frac = Math.max(0.0833, 1 - hoy / dias(Y)); return [m, firstSimMonth(frac)];
      }).filter(([a, b]) => a !== b);

      // Al Worker las funciones viajan como texto: una función flecha llega sin nombre, el Worker falla y el
      // cálculo vuelve callado al hilo principal, que se queda congelado. Se comprueba de verdad, corriéndolo.
      out.sinNombre = MC_WORKER_FUNCTIONS().filter(f => !/^(async )?function /.test(f.toString())).map(f => f.name);
      cargaPlan(planMinimo({ partner: true, age1: 60, age2: 58 }));
      out.worker = await mcRunInWorker(buildSafeAgesJob(), () => {}, () => {}).then(x => x && x.currentPct >= 0 ? 'ok' : JSON.stringify(x), e => String(e).slice(0, 200));

      // Edad segura con diferencia de edad: la que propone tiene que poderse elegir y aguantar.
      out.edades = [];
      for (const [age1, age2, s1, s2, cash, ret2] of [[75, 55, 0, 60000, 300000, 67], [40, 75, 45000, 60000, 300000, 70], [69, 50, 0, 60000, 400000, 65]]) {
        plan({ partner: true, age1, age2, s1, s2, ret1: 70, ret2, assets: [caja(cash)], macro: { countPublicPension: true } });
        const q = await safeAgesIdle(), antes = q.currentPct;
        if (!q.simul) { out.edades.push([age1, age2, 'ninguna', antes]); continue; }
        applySafeRetirement(); const z = await safeAgesIdle();
        out.edades.push([age1, age2, q.simul.ageP1 === +retireAge.value && q.simul.ageP2 === +retireAgeP2.value ? 'elegible' : `propone ${q.simul.ageP1}/${q.simul.ageP2}, queda ${retireAge.value}/${retireAgeP2.value}`, z.currentPct >= z.targetPct ? 'aguanta' : z.currentPct]);
      }
      return out;
    });
    for (const k of ['devolucion', 'compra', 'ventaYcompra']) {
      // Vender cuesta un 3 % del precio, que tampoco es dinero perdido por el camino.
      near(r[k][0], k === 'ventaYcompra' ? -3000 : 0, 60, `${k}: patrimonio que aparece o desaparece`);
      near(r[k][1], 0, 2, `${k}: los dos motores`);
    }
    assert(r.vender[0] <= 0 && r.vender[0] > -8000, `vender un piso que vale menos que su hipoteca cambia el patrimonio en ${r.vender[0]} €`);
    near(r.vender[1], 0, 2, 'venta con pérdida: los dos motores');
    near(r.precio[0], r.precio[1], 5, 'vender cuesta algo más que los gastos de venta');
    near(r.precio[2], 0, 2, 'precio de venta: los dos motores');
    near(r.aportacion, 0, 2, 'aportación voluntaria sin plan que la reciba');
    const paso = (a) => a.map(v => v - Math.min(...a));
    assert(JSON.stringify(paso(r.alqCompra).map(v => Math.round(v / 1000))) === '[18,18,0,0]', `alquiler al comprar en el año 2: ${r.alqCompra}`);
    assert(JSON.stringify(paso(r.alqVenta).map(v => Math.round(v / 1000))) === '[0,0,18,18]', `alquiler al vender en el año 2: ${r.alqVenta}`);
    assert(r.meses.length === 0, `mes por el que empieza el año [real, calculado]: ${JSON.stringify(r.meses)}`);
    assert(r.sinNombre.length === 0 && r.worker === 'ok', `el Worker no puede calcular: ${r.sinNombre} ${r.worker}`);
    for (const e of r.edades) assert(e[2] === 'elegible' && e[3] === 'aguanta', `edad segura con ${e[0]} y ${e[1]} años: ${e[2]}, ${e[3]}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'deudas, compras y ventas cuadran · venta con pérdida · alquiler y cuotas en su mes · edades seguras elegibles';
  } finally { await browser.close(); }
}
