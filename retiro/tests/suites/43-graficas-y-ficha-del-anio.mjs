// Las gráficas anuales se pueden pulsar: abren la ficha del año que hay debajo. Y esa ficha tiene que
// sumar: le faltaban filas, y su «disponible para invertir» no era el de la tabla.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  page.setDefaultTimeout(8000);
  try {
    await page.evaluate(() => document.getElementById('welcomeModal').classList.add('hidden'));
    await page.setViewportSize({ width: 1400, height: 900 });
    // Un plan con de todo: oro, renta fija, compra, venta y bien mueble.
    const y0 = await page.evaluate(() => {
      const casa = assetsData.find(a => a.category === 'real_estate' && a.useType === 'rented');
      realEstateEvents = [{ id: 'v', type: 'sell', assetId: casa.id, year: START_YEAR + 5 },
        { id: 'c', assetId: 're_x', type: 'buy', year: START_YEAR + 6, name: 'Casa', useType: 'habitual', owner: 'joint', priceTodayEUR: 60000, rentTodayEUR: 0, opexPct: 15, downPct: 100, expPct: 10, hasMort: false, mortRate: 0, mortYears: 0 }];
      chattelEvents = [{ id: 'ch', year: START_YEAR + 7, name: 'Coche', priceTodayEUR: 15000, lifeYears: 10, maintPct: 3 }];
      runSimulation(); return START_YEAR;
    });
    const punto = await page.evaluate((y) => { const c = nwChartInstance; return { x: c.scales.x.getPixelForValue(c.data.labels.indexOf(String(y))), y: c.chartArea.top + 20 }; }, y0 + 6);
    await page.locator('#nwChart').click({ position: punto });
    // Chart.js atiende el clic en el fotograma siguiente: mirar en el acto fallaba uno de cada tres intentos.
    await page.waitForFunction(() => !document.getElementById('yearReportModal').classList.contains('hidden'), null, { timeout: 3000 }).catch(() => {});
    const titulo = () => page.evaluate(() => [document.getElementById('yearReportModal').classList.contains('hidden'), document.getElementById('repYearTitle').innerText]);
    let t = await titulo();
    assert(!t[0] && t[1].startsWith(String(y0 + 6)), `el clic en la gráfica no abre su año: ${t}`);
    await page.click('#repYearNext'); t = await titulo();
    assert(t[1].startsWith(String(y0 + 7)), `«siguiente» lleva a ${t[1]}`);

    const mal = await page.evaluate(() => {
      const num = (el) => Number(el.innerText.replace(/[^\d-]/g, ''));
      const out = [];
      for (const d of Object.values(annualReportsData)) {
        openYearReport(d.year);
        const [pyg, bal] = [...document.querySelectorAll('#yearReportContent [data-rep-tabla]')].map(g => {
          const c = [...g.children]; return c.filter((_, i) => i % 2 === 0).map((el, i) => [el.innerText, num(c[i * 2 + 1])]);
        });
        const v = (g, re) => g.filter(([n]) => re.test(n)).reduce((s, x) => s + x[1], 0);
        const total = v(pyg, /Total Entradas/), partes = v(pyg, /^\(\+\) (Salarios|Rentas|Dividendos)|IRPF de/);
        if (Math.abs(total - partes) > 3) out.push(`${d.year} entradas ${partes} ≠ ${total}`);
        const disp = v(pyg, /DISPONIBLE/), hasta = v(pyg, /EXCEDENTE|Rebalanceo|Reposición|Venta de|Compras de/);
        if (Math.abs(disp - hasta) > 3 || Math.abs(disp - d.investableAvailable) > 1) out.push(`${d.year} disponible ${disp}, sus filas ${hasta}, la tabla ${Math.round(d.investableAvailable)}`);
        const varT = v(bal, /Variación Patrimonial Total/), varP = v(bal, /^•/);
        if (Math.abs(varT - varP) > 6) out.push(`${d.year} variación ${varT}, sus filas ${varP}`);
      }
      return out;
    });
    assert(mal.length === 0, `la ficha del año no suma (${mal.length}): ${mal.slice(0, 4).join(' · ')}`);
    assert(await page.evaluate(() => document.getElementById('repYearNext').disabled), 'en el último año «siguiente» sigue activo');
    // El cambio de gastos se dice también en euros al mes, y es lo que se mueven los tres subtotales.
    const gasto = await page.evaluate(() => {
      const num = (id) => Number(document.getElementById(id).innerText.replace(/[^\d]/g, ''));
      const suma = () => { runSimulation(); return ['boxTotalPersonCost', 'boxTotalHomeCost', 'boxTotalFixedMonthly'].reduce((s, id) => s + num(id), 0); };
      const antes = suma(); document.getElementById('expenseChangeParam').value = -20; const despues = suma();
      return { dif: despues - antes, texto: document.getElementById('valExpenseChange').innerText };
    });
    const euros = Number((gasto.texto.match(/\((-[\d.]+)/) || [])[1]?.replace(/\./g, ''));
    assert(gasto.texto.startsWith('-20%'), `cambio de gastos: ${gasto.texto}`);
    near(euros, gasto.dif, 3, 'los euros al mes del cambio de gastos');
    // Amortizar con el excedente no baja la cuota: acorta el plazo, y la tabla lo dice con sus meses.
    await instalaPlanMinimo(page);
    const deuda = await page.evaluate(() => {
      const Y = START_YEAR + 1;
      const f = planMinimo({ s1: 60000, cash: 100000, macro: { inflation: '0' }, liabs: [{ id: 'h', name: 'Hipoteca', subcategory: 'mortgages', propertyLink: '', currency: 'EUR', initialPrincipal: 150000, startDate: CURRENT_START_DATE, durationMonths: 240, interestRatePct: 3, monthlyPayment: 0, rateType: 'fixed', spreadPct: 0, balanceOverride: 0 }] });
      const pagos = () => Object.values(annualReportsData).map(d => Math.round(d.debtService));
      cargaPlan(f); const antes = pagos();
      customYearlyRouting[Y] = 'debt'; runSimulation(); const despues = pagos();
      const celda = [...document.querySelectorAll('#cashflowTableBody tr')].find(tr => tr.innerText.trim().startsWith(String(Y)));
      return { antes, despues, texto: celda.innerText.match(/misma cuota, acaba (.*) antes/)?.[1] };
    });
    const suma = (a) => a.reduce((s, v) => s + v, 0), cuota = deuda.antes[2] / 12;
    near(deuda.despues[2], deuda.antes[2], 1, 'la cuota del año siguiente a amortizar');
    // Los pagos que desaparecen son justo los meses que se ahorran.
    const mesesDe = (x) => Number(x.match(/(\d+) año/)?.[1] || 0) * 12 + Number(x.match(/(\d+) mes/)?.[1] || 0);
    near(mesesDe(deuda.texto), (suma(deuda.antes) - suma(deuda.despues)) / cuota, 1.01, 'meses que se adelanta el final de la deuda');

    // Bajar la cuota: mismo final, cuota menor en la misma proporción que el saldo, y los dos motores iguales.
    const baja = await page.evaluate(() => {
      const Y = START_YEAR + 1, dif = () => { const s = evaluateRetirementSafety(+retireAge.value, +retireAgeP2.value, { collect: true }).series; return Math.max(...s.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW))); };
      const filas = () => Object.values(annualReportsData).map(d => ({ pago: d.debtService, deuda: d.endDebt }));
      const out = {};
      for (const moneda of ['EUR', 'USD']) {
        const f = planMinimo({ s1: 60000, cash: 100000, macro: { inflation: '0' }, liabs: [{ id: 'h', name: 'Hipoteca', subcategory: 'mortgages', propertyLink: '', currency: moneda, initialPrincipal: 150000, startDate: CURRENT_START_DATE, durationMonths: 240, interestRatePct: 3, monthlyPayment: 0, rateType: 'fixed', spreadPct: 0, balanceOverride: 0 }] });
        cargaPlan(f); const a = filas();
        customYearlyRouting[Y] = 'debtQuota'; runSimulation(); const b = filas(), d1 = dif();
        // Y mezclando las dos maneras en años distintos.
        customYearlyRouting[Y + 2] = 'debt'; customYearlyRouting[Y + 3] = 'debtQuota'; runSimulation();
        out[moneda] = { a, b, d1, d2: dif() };
      }
      return out;
    });
    for (const [moneda, x] of Object.entries(baja)) {
      const proporcion = x.b[1].deuda / x.a[1].deuda;
      assert(proporcion < 0.95, `${moneda}: el excedente no ha amortizado nada`);
      near(x.b[2].pago / x.a[2].pago, proporcion, 1e-3, `${moneda}: la cuota no baja como el saldo`);
      assert(x.b.findIndex(f => f.deuda < 1) === x.a.findIndex(f => f.deuda < 1), `${moneda}: bajar la cuota cambia el final de la deuda`);
      near(x.d1, 0, 2, `${moneda}: bajar la cuota, los dos motores`); near(x.d2, 0, 2, `${moneda}: mezclar bajar cuota y acortar plazo, los dos motores`);
    }

    // «Aplicar de nuevo»: quita lo elegido a mano, y cada botón solo lo suyo.
    const boton = await page.evaluate(() => {
      const id = (x) => document.getElementById(x);
      applyStateObject(SAMPLE_DATA); customYearlyRouting = {}; runSimulation();
      const de = (sup) => Object.values(annualReportsData).filter(d => (d.investableAvailable >= 0) === sup).map(d => d.year)[1];
      const out = { apagados: id('reaplicar_surplusDest').disabled && id('reaplicar_deficitDest').disabled };
      const s = de(true), n = de(false);
      customYearlyRouting = { [n]: 'cash', [s]: 'gold' }; runSimulation();
      out.textos = [id('reaplicar_surplusDest').innerText, id('reaplicar_deficitDest').innerText];
      id('reaplicar_surplusDest').click(); out.tras1 = JSON.stringify(customYearlyRouting) === JSON.stringify({ [n]: 'cash' });
      id('reaplicar_deficitDest').click(); out.tras2 = Object.keys(customYearlyRouting).length;
      return out;
    });
    assert(boton.apagados, '«Aplicar de nuevo» está activo sin años cambiados a mano');
    assert(boton.textos.every(x => x === 'Aplicar de nuevo (1 año)'), `botones: ${boton.textos}`);
    assert(boton.tras1 && boton.tras2 === 0, `«Aplicar de nuevo» no quita justo lo suyo: ${JSON.stringify(boton)}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'clic en la gráfica → ficha de su año · entradas, disponible y variación suman todos los años';
  } finally { await browser.close(); }
}
