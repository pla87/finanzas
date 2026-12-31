// Dos cosas que el fichero ya decía y la proyección no usaba: lo que se paga en educación (Balance lo
// escribe en `familyExpenses.education`) y cuándo se devuelve un préstamo familiar sin cuota.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function ({ open, assert, near }) {
  const { browser, page, errors } = await open();
  page.setDefaultTimeout(8000);
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      document.getElementById('welcomeModal').classList.add('hidden');
      const Y = START_YEAR, out = { Y };
      const fam = (o) => ({ id: 'f1', name: 'Familiar', subcategory: 'family_loans', propertyLink: '', currency: 'EUR', initialPrincipal: 9000,
        startDate: CURRENT_START_DATE, durationMonths: 12, interestRatePct: 0, monthlyPayment: 0, noMonthlyPayment: true, rateType: 'fixed', spreadPct: 0, balanceOverride: 0, ...o });
      // Los dos motores, año a año, con las edades del plan.
      const desvio = (c) => {
        const s = evaluateRetirementSafety(Number(document.getElementById('retireAge').value), Number(document.getElementById('retireAgeP2').value), { collect: true }).series;
        return Math.max(...s.map((x, i) => Math.abs(x.nominalNW - c.proj[i].endNW)));
      };
      const prestamo = (o, extra) => {
        const c = cargaPlan(planMinimo({ cash: 80000, liabs: [fam(o)], macro: { bufferMonths: '3' }, ...extra }));
        return { cuotas: c.proj.slice(0, 5).map(p => p.debtService), deuda: c.proj.slice(0, 5).map(p => p.endDebt), desvio: desvio(c), aviso: c.aviso };
      };
      out.sin = prestamo({});
      out.cero = prestamo({ repayDate: `${Y + 2}-06` });
      out.interes = prestamo({ repayDate: `${Y + 2}-06`, interestRatePct: 6 });
      out.meses = (2 * 12 + 6) - Number(CURRENT_START_DATE.slice(5));
      out.pasado = prestamo({ repayDate: `${Y - 1}-03` });
      out.malo = prestamo({ repayDate: 'pronto' });
      out.conCuota = prestamo({ repayDate: `${Y + 2}-06`, noMonthlyPayment: false, monthlyPayment: 100 });
      out.guardado = (cargaPlan(planMinimo({ liabs: [fam({ repayDate: `${Y + 2}-06` })] })), buildStateObject().liabilitiesData[0].repayDate);
      // El colchón cubre meses corrientes: devolver un préstamo no lo agranda.
      const caja = (o) => cargaPlan(planMinimo({ cash: 300000, liabs: [fam({ initialPrincipal: 60000, ...o })], macro: { bufferMonths: '6', surplusDest: 'growthStocks', deficitDest: 'stocks' } })).proj.slice(0, 4).map(p => p.endCash);
      out.colchon = [caja({})[2], caja({ repayDate: `${Y + 2}-06` })[2]];

      // Educación: dos hijos de 1 y 20 años y 10.000 € al año entre los dos.
      const edu = (education, eduMode, kids = [1, 20], macro = {}) => {
        const f = planMinimo({ kids, cash: 900000, macro: { bufferMonths: '3', inflation: '0', childrenEmancipationAge: '25', ...macro } });
        f.familyExpenses.education = education;
        if (eduMode) f.macro.eduMode = eduMode; else delete f.macro.eduMode;
        const c = cargaPlan(f);
        const base = JSON.parse(JSON.stringify(f)); base.familyExpenses.education = 0; base.macro.eduMode = 'propio';
        const modo = document.getElementById('eduMode').value, g = buildStateObject();
        const d = desvio(c);
        const cero = cargaPlan(base);
        return { modo, aviso: c.aviso, desvio: d, guardado: [g.macro.eduMode, g.familyExpenses.education], por: c.proj.slice(0, 26).map((p, i) => Math.round(p.totalOutflows - cero.proj[i].totalOutflows)) };
      };
      out.propio = edu(10000, null);
      out.etapas = edu(0, null);
      out.elegido = edu(10000, 'etapas');
      out.emancipa = edu(10000, 'propio', [1, 20], { childrenEmancipationAge: '21' });
      out.nadie = edu(10000, null, []);
      out.mayores = edu(10000, null, [30]);

      // El sorteo en segundo plano ve lo mismo.
      const f = planMinimo({ kids: [3], liabs: [fam({ repayDate: `${Y + 3}-02` })], assets: [{ id: 's', name: 'Acc', category: 'stocks', owner: 'p1', currency: 'EUR', value: 200000, capitalReturnPct: 6 }], ret1: 50 });
      f.familyExpenses.education = 6000; delete f.macro.eduMode;
      cargaPlan(f); openRobustnessTab();
      const limpio = (x) => { const c = JSON.parse(JSON.stringify(x)); delete c.ranAt; delete c.engine; return JSON.stringify(c); };
      await runMonteCarlo({ paths: 60, defencePaths: 25, matrixPaths: 25 });
      const w = [mcLastResult.engine, limpio(mcLastResult)];
      await runMonteCarlo({ paths: 60, defencePaths: 25, matrixPaths: 25, mainThread: true });
      out.worker = [w[0], w[1] === limpio(mcLastResult)];

      cargaPlan(planMinimo({ kids: [4], liabs: [fam({})] }));
      return out;
    });
    const seq = (a) => a.map(v => Math.round(v)).join();
    assert(seq(r.sin.cuotas) === '0,0,0,0,0' && seq(r.sin.deuda) === '9000,9000,9000,9000,9000', `sin fecha se debe siempre: ${JSON.stringify(r.sin)}`);
    assert(seq(r.cero.cuotas) === '0,0,9000,0,0' && seq(r.cero.deuda) === '9000,9000,0,0,0', `con fecha se devuelve ese año: ${JSON.stringify(r.cero)}`);
    near(r.interes.cuotas[2], 9000 * Math.pow(1.005, r.meses), 1.5, 'con interés se devuelve lo acumulado hasta ese mes');
    assert(r.interes.deuda[3] === 0 && r.interes.deuda[1] > 9000, `deuda con interés: ${r.interes.deuda}`);
    near(r.pasado.cuotas[0] + r.pasado.cuotas[1], 9000, 1, 'una fecha ya pasada se paga el mes que viene, no desaparece');
    assert(/mes de devolución/.test(r.malo.aviso) && seq(r.malo.deuda) === seq(r.sin.deuda), `fecha ilegible: ${r.malo.aviso}`);
    assert(r.conCuota.cuotas[2] <= 1200.5, `con cuota mensual, la fecha no cuenta: ${r.conCuota.cuotas}`);
    assert(r.guardado === `${r.Y + 2}-06`, `la fecha no se guarda: ${r.guardado}`);
    near(r.colchon[1], r.colchon[0], 2, 'el colchón del año de la devolución');
    for (const [k, v] of Object.entries({ sin: r.sin, cero: r.cero, interes: r.interes, pasado: r.pasado, propio: r.propio, etapas: r.etapas, emancipa: r.emancipa })) assert(v.desvio <= 2, `los dos motores se separan ${v.desvio} € en «${k}»`);

    // La mitad cada uno; el de 20 termina a los 23 y el de 1 sigue hasta los suyos.
    assert(r.propio.modo === 'propio' && r.propio.aviso === '', `un fichero con gasto lo usa: ${r.propio.modo} «${r.propio.aviso}»`);
    assert(seq(r.propio.por.slice(1, 24)) === [10000, 10000, 10000, ...Array(19).fill(5000), 0].join(), `gasto propio por año: ${r.propio.por}`);
    near(r.propio.por[0], 3100, 1, 'el primer año va prorrateado');
    assert(r.etapas.modo === 'etapas' && r.etapas.por[1] > 0, `sin gasto en el fichero, por etapas: ${r.etapas.modo} ${r.etapas.por[1]}`);
    assert(r.elegido.modo === 'etapas' && /por etapas/.test(r.elegido.aviso) && seq(r.elegido.por) === seq(r.etapas.por), `las etapas elegidas mandan y se avisa: ${r.elegido.aviso}`);
    assert(r.elegido.guardado.join() === 'etapas,10000' && r.propio.guardado.join() === 'propio,10000', `lo elegido viaja: ${r.elegido.guardado} / ${r.propio.guardado}`);
    assert(r.emancipa.por[1] === 5000 && r.emancipa.por[19] === 5000 && r.emancipa.por[20] === 0, `la emancipación corta antes: ${r.emancipa.por}`);
    assert(/no hay hijos/.test(r.nadie.aviso) && r.nadie.por.every(v => v === 0) && r.mayores.por.every(v => v === 0), 'sin nadie en edad de estudiar no se cuenta');
    assert(r.worker[0] === 'worker' && r.worker[1], `el sorteo en segundo plano no coincide: ${r.worker[0]}`);

    // Las fichas, a mano.
    await page.evaluate(() => { switchTab('balanceInitTab', document.querySelector('[onclick*="balanceInitTab"]')); editDebtModal('f1'); });
    assert(/Sin fecha/.test(await page.innerText('#modalDebtRepayBtn')), 'sin fecha se dice');
    await page.click('#modalDebtRepayBtn');
    const panel = '[data-mes="modalDebtRepay"] .mes-panel';
    await page.click(`${panel} [data-paso="1"]`); await page.click(`${panel} [data-paso="1"]`);
    assert(await page.locator(`${panel} [data-elige]:not([disabled])`).count() === 12, 'los meses de dentro de dos años se pueden elegir');
    await page.click(`${panel} [data-elige="9"]`);
    assert(/9\.000,00 € de una vez en septiembre/.test(await page.innerText('#modalDebtCalc')), `aviso de la ficha: ${await page.innerText('#modalDebtCalc')}`);
    await page.click('#modalDebtRepayBtn'); await page.click(`${panel} [data-paso="-1"]`); await page.click(`${panel} [data-paso="-1"]`); await page.click(`${panel} [data-paso="-1"]`);
    assert(await page.locator(`${panel} [data-elige]:not([disabled])`).count() === 0, 'un mes pasado no se puede elegir');
    await page.keyboard.press('Escape');
    await page.click('#debtForm button[type=submit]');
    const fila = '[data-fila="f1"]';
    assert(/Se devuelve en sep/.test(await page.innerText(fila)), `la tabla dice cuándo: ${await page.innerText(fila)}`);
    await page.evaluate(() => editDebtModal('f1'));
    await page.click('#modalDebtRepayClear'); await page.click('#debtForm button[type=submit]');
    assert(!/Se devuelve/.test(await page.innerText(fila)), 'Quitar deja la deuda sin fecha');

    await page.evaluate(() => switchTab('expensesTab', document.querySelector('[onclick*="expensesTab"]')));
    assert(await page.isVisible('#eduColegio') && await page.isHidden('#exp_education'), 'por etapas se ven las etapas');
    await page.selectOption('#eduMode', 'propio');
    assert(await page.isHidden('#eduColegio') && await page.isVisible('#exp_education'), 'con gasto propio se ve su importe');
    await page.fill('#exp_education', '4200');
    await page.waitForFunction(() => /4\.200/.test(document.getElementById('eduPropioNota').innerText));
    assert(await page.evaluate(() => familyExpenses.education === 4200), 'el importe se guarda');
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return `préstamo ${Math.round(r.interes.cuotas[2])} € en ${r.meses} meses · educación ${r.propio.por[1]} → ${r.propio.por[4]} €`;
  } finally { await browser.close(); }
}
