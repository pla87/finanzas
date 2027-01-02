// Quien ya estaba jubilado al empezar: ni se le inventa un año de retiro, ni se le pinta un empleo que los
// motores no cuentan, ni Robustez mide su patrimonio a un año vista.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      const $ = (id) => document.getElementById(id);
      cargaPlan(planMinimo({ partner: true, age1: 78, ret1: 78, age2: 81, ret2: 81, cash: 100000 }));
      const out = { rotulos: ['retLineP1', 'retLineP2'].map(k => nwChartInstance.options.plugins.annotation.annotations[k].label.content) };
      out.horizonte = [$('chartHorizonLabel').innerText, careers[1].age + nwChartInstance.data.labels.length - 1];
      out.crono = [...document.querySelectorAll('.crono-name')].map(e => e.innerText);
      out.segura = (await safeAgesIdle(), $('kpiSimulRetireAge').innerText);
      openRobustnessTab();
      out.plan = $('robPlanLabel').innerText;
      out.medida = robustnessHorizonAge();

      // Con los 65 de partida, quien se retira a los 67 se mide diez años después del retiro; una edad elegida, no se toca.
      cargaPlan(planMinimo({ age1: 50, ret1: 67, cash: 100000 })); openRobustnessTab();
      out.medida67 = [robustnessHorizonAge(), $('robHorizonWarning').innerText];
      $('robHorizonInput').value = 60; out.elegida = robustnessHorizonAge(); $('robHorizonInput').value = 65;
      // A quien no tiene empleos puestos, trabajar más años no le suma.
      const rentista = planMinimo({ age1: 50, ret1: 50, cash: 50000, assets: [{ id: 'f', name: 'F', category: 'stocks', owner: 'p1', currency: 'EUR', value: 3000000, costBasis: 2000000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 6 }] });
      rentista.careers['1'].stages = []; cargaPlan(rentista); openRobustnessTab();
      out.rentista = $('robDelayHeadline').innerText;

      // Una hipoteca más larga que la proyección no es «permanente».
      cargaPlan(planMinimo({ age1: 90, ret1: 90, cash: 900000, liabs: [{ id: 'h', name: 'Hipoteca', category: 'mortgages', subcategory: 'mortgages', currency: 'EUR', value: 100000, initialPrincipal: 100000, startDate: `${START_YEAR}-01`, durationMonths: 360, interestRate: 3, rateType: 'fixed' }] }));
      out.deuda = [$('kpiDebtFreeAge').innerText, $('kpiDebtFreeYear').innerText, Object.values(annualReportsData).at(-1).endDebt > 0];
      return out;
    });
    assert(r.rotulos.every(t => /ya jubilado/.test(t)), `rótulos de las gráficas: ${r.rotulos}`);
    assert(String(r.horizonte[0]) === String(r.horizonte[1]), `el título dice hasta los ${r.horizonte[0]} y la línea llega a los ${r.horizonte[1]}`);
    assert(r.crono.length >= 2 && r.crono.every(t => /ya jubilado/.test(t)), `cronograma: ${r.crono}`);
    assert(/No aguanta/.test(r.segura), `edad segura de quien pasa de los 70: ${r.segura}`);
    assert(/retiro a los 78 .* y a los 81 /.test(r.plan), `plan de Robustez: ${r.plan}`);
    assert(r.medida === 88, `edad a la que se mide: ${r.medida}`);
    assert(r.medida67[0] === 77 && /se mide a los 77/.test(r.medida67[1]) && r.elegida === 60, `medida de quien se retira a los 67: ${r.medida67} y ${r.elegida}`);
    assert(/retrasar el retiro no suma/.test(r.rentista), `titular de un rentista: ${r.rentista}`);
    assert(r.deuda[2] && /Después de \d{4}/.test(r.deuda[0]) && /Fuera/.test(r.deuda[1]), `deuda más larga que la proyección: ${r.deuda}`);
    assert(errors.length === 0, `errores: ${errors}`);
    return 'gráficas, cronograma, edad segura, Robustez y deuda de quien ya no trabaja';
  } finally { await browser.close(); }
}
