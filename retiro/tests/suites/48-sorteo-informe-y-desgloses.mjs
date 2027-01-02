// Lo que cuentan Robustez, el informe y los globos tiene que ser del plan que hay en pantalla, y sumar.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near, capturePdf }) {
  const { browser, page, errors } = await open();
  try {
    await capturePdf(page);
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      const out = {}, Y = START_YEAR, $ = (id) => document.getElementById(id);
      const eur = (s) => Number(s.replace(/[−-]/g, '-').replace(/[^\d,-]/g, '').replace(',', '.'));
      const base = { inflation: '0', stockGrowth: '6', bufferMonths: '0', deficitDest: 'stocks' };
      const act = (category, v, o = {}) => ({ id: category + (o.id || ''), name: category, category, owner: 'p1', currency: 'EUR', value: v, acquisitionCost: v, purchasePrice: v, cashReturnPct: 0, useReturnPct: 0, ...o });
      const paro = { type: 'unemployed' };
      const tip = (txt) => [...document.querySelectorAll(`[title*="${txt}"]`)].map(e => e.title);
      const informe = () => { window.__pdf = null; generatePDFReport(); const d = document.createElement('div'); d.innerHTML = window.__pdf; return d; };
      const celda = (d, txt) => { const tr = [...d.querySelectorAll('tr')].find(x => x.innerText.includes(txt) || x.textContent.includes(txt)); return tr ? eur(tr.lastElementChild.textContent) : null; };

      // 1. Cambiar un dato o la edad de medida con el primer sorteo en marcha lo cancela.
      cargaPlan(planMinimo({ age1: 60, ret1: 60, s1: 0, stage: paro, macro: base, assets: [act('cash', 20000), act('stocks', 600000)] }));
      openRobustnessTab();
      const aMedias = async (cambia) => { mcLastResult = null; const t = runMonteCarlo({ mainThread: true, nPaths: 200, defencePaths: 50, matrixPaths: 20 }); await new Promise(f => setTimeout(f, 20)); const corria = mcRunning; cambia(); await t; return [corria, mcLastResult === null]; };
      out.sorteo = [await aMedias(() => runSimulation()), await aMedias(() => { $('robHorizonInput').value = 85; onRobHorizonInput(); })];

      // 2. Una defensa que no cambia nada da cero de diferencia: se compara con las mismas trayectorias.
      const m = await (async () => { const f = MC_DEFENCES.slice(); MC_DEFENCES.length = 0; MC_DEFENCES.push({ id: 'nada', name: 'Nada', detail: '', def: {} }); await runMonteCarlo({ mainThread: true, nPaths: 200, defencePaths: 50, matrixPaths: 20 }); MC_DEFENCES.length = 0; MC_DEFENCES.push(...f); return mcLastResult; })();
      out.defensa = [...$('mcDefenceBody').rows].map(x => [...x.cells].map(c => c.innerText));
      out.malo = [m.successRate, $('mcDefenceNote').innerText];

      // 3. La fila «tu plan» de la matriz es tu plan aunque ya pases de los 70.
      cargaPlan(planMinimo({ partner: true, age1: 72, ret1: 72, age2: 58, ret2: 62, s1: 0, s2: 40000, macro: base, assets: [act('cash', 20000), act('stocks', 900000)] }));
      await runMonteCarlo({ mainThread: true, nPaths: 60, defencePaths: 30, matrixPaths: 20 });
      out.matriz = mcLastResult.matrix[0].partnerAge;

      // 4. Una edad de retiro posterior a la de medida no «compensa» una crisis que aún no ha pasado.
      $('robHorizonInput').value = 65;
      cargaPlan(planMinimo({ age1: 50, ret1: 63, s1: 60000, macro: base, assets: [act('cash', 50000), act('stocks', 600000)] }));
      $('robHorizonInput').value = 65; renderRobustnessTab();
      out.compensa = robLastAnalysis.breakEvenAge; out.titular = $('robDelayHeadline').innerText;

      // 5. Informe: la posición es la de hoy y los gastos, los que gasta el plan.
      const f = planMinimo({ s1: 60000, kids: [27], macro: base, assets: [act('cash', 100000, { cashReturnPct: 3, cashReturnCoupled: false })] });
      f.familyExpenses.rent_imputed = 1200;
      f.realEstateEvents = [{ id: 'c', type: 'buy', assetId: 're_buy_x', name: 'Casa', useType: 'rented', owner: 'p1', year: Y + 8, priceTodayEUR: 200000, rentTodayEUR: 800, opexPct: 15, downPct: 20, expPct: 10, hasMort: true, mortRate: 2.5, mortYears: 25 }];
      cargaPlan(f);
      const d = informe();
      out.gasto = [celda(d, 'Total Gastos de Vida Mensuales'), annualReportsData[Y].livingExpenses / getRemainingYearFraction() / 12, celda(d, '(1 miembro)')];
      out.compraEnInforme = [...d.querySelectorAll('td')].some(x => /Vivienda|Inmueble/.test(x.textContent) && /Casa/.test(x.textContent));
      out.caja = [...d.querySelectorAll('tr')].find(x => x.textContent.includes('Cuentas Bancarias y Depósitos')).children[3].textContent;
      // 6. Sin deudas hoy pero con una hipoteca por venir, el año sin deuda es el de después.
      const conDeuda = Object.values(annualReportsData).filter(x => x.endDebt > 1).at(-1).year;
      out.libre = [$('kpiDebtFreeYear').innerText, conDeuda + 1];

      // 6 bis. Sin deuda ni hoy ni prevista no hay un año en que se termine, y sin pareja no se enseña su pensión.
      const visible = id => !document.getElementById(id).parentElement.classList.contains('hidden');
      cargaPlan(planMinimo({ age1: 40, ret1: 55, macro: base }));
      out.solo = [$('kpiDebtFreeAge').innerText, visible('penExplainP1Title'), visible('penExplainP2Title')];

      // 7. Cargar un plan no hereda la edad de retiro que se había movido en el anterior.
      cargaPlan(planMinimo({ age1: 40, ret1: 55, macro: base }));
      $('p1_age').value = 60; careers[1].age = 60; syncRetireSliderBounds();
      const movida = $('retireAge').value;
      cargaPlan(planMinimo({ age1: 50, ret1: 60, macro: base }));
      out.retiro = [movida, $('retireAge').value];

      // 8. La base liquidable del globo es la que paga la cuota.
      cargaPlan(planMinimo({ s1: 40000, macro: base }));
      const t = tip('BASE IMPONIBLE GENERAL')[1];
      out.irpf = [eur(/Base liquidable general: (.*)/.exec(t)[1]), getGeneralBaseBreakdown(40000 - calculateWorkerSocialSecurity(40000, 1, 1)).base];

      // 9. Globos que suman: patrimonio con un coche y entradas con alquiler sin nómina.
      const g = planMinimo({ age1: 60, ret1: 60, s1: 0, stage: paro, macro: { ...base, inflation: '2' }, assets: [act('cash', 300000), act('real_estate', 500000, { useType: 'rented', monthlyRent: 5000, opexPct: 10 })] });
      g.chattelEvents = [{ id: 'q', name: 'Coche', year: Y + 1, priceTodayEUR: 40000, lifeYears: 10, maintPct: 0 }];
      cargaPlan(g);
      const suma = (t, desde, hasta) => t.split('\n').slice(t.split('\n').findIndex(l => l.includes(desde)) + 1).filter((l, i, a) => i < a.findIndex(x => x.startsWith('---'))).reduce((s, l) => { const x = /: ([+−-]*)([\d.]+)/.exec(l); return x ? s + (/[−-]/.test(x[1]) ? -1 : 1) * Number(x[2].replace(/\./g, '')) : s; }, 0);
      const nw = tip('RECONCILIACIÓN PATRIMONIO NETO')[1];
      out.nw = [suma(nw, 'Desglose de Variaciones'), annualReportsData[Y + 1].endNW - annualReportsData[Y].endNW];
      const en = tip('RESUMEN DE ENTRADAS LÍQUIDAS')[2];
      out.entradas = [suma(en, 'RESUMEN DE ENTRADAS'), annualReportsData[Y + 2].totalInflows, annualReportsData[Y + 2].unpaidGeneralTax];

      // 10. Un año fijado como «Amortizar» que acaba en déficit usa el origen por defecto.
      const h = planMinimo({ age1: 60, ret1: 60, s1: 0, stage: paro, macro: base, assets: [act('cash', 0), act('stocks', 500000), act('divStocks', 500000)] });
      h.customYearlyRouting = { [Y + 1]: 'debt' };
      cargaPlan(h);
      const o = evaluateRetirementSafety(60, 60, { collect: true }).series;
      out.deficit = [annualReportsData[Y + 1].growthWithdrawn, annualReportsData[Y + 1].divWithdrawn, Math.max(...o.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)))];

      // 11. El rango de volatilidad gira alrededor de la rentabilidad típica, y su fracción es la del sorteo.
      cargaPlan(planMinimo({ macro: base })); $('mcSigma').value = 18; onMcSigmaInput();
      out.rango = $('mcSigmaHelp').innerText;
      const z = mcStandardShocks(2000, 30, 5).flatMap(x => [...x]); out.dentro = z.filter(x => Math.abs(x) < 1).length / z.length;
      return out;
    });
    r.sorteo.forEach(([corria, nulo], i) => assert(corria && nulo, `el sorteo de los datos viejos se pinta, caso ${i}: ${corria} ${nulo}`));
    assert(/\+0,0$/.test(r.defensa[1][1]) && r.defensa[0][2] === r.defensa[1][2] && r.defensa[1][3].startsWith(r.defensa[0][3]), `una defensa que no hace nada: ${JSON.stringify(r.defensa)}`);
    assert(r.malo[0] < 0.9 && !/no necesita/.test(r.malo[1]), `titular de las defensas: ${r.malo}`);
    assert(r.matriz === 62, `la fila «tu plan» retira a la pareja a los ${r.matriz}`);
    assert(r.compensa === null && !/compensa entera/.test(r.titular), `compensación tras la edad de medida: ${r.compensa} · ${r.titular}`);
    near(r.gasto[0], -r.gasto[1], 1, 'gasto mensual del informe'); assert(r.gasto[2] !== null, 'el hijo emancipado cuenta en el informe');
    assert(!r.compraEnInforme, 'el informe da por comprado un inmueble futuro'); assert(/^3,0/.test(r.caja), `rentabilidad de la caja en el informe: ${r.caja}`);
    assert(r.libre[0].includes(String(r.libre[1])), `año sin deuda bancaria: ${r.libre}`);
    assert(r.solo.join() === 'Sin deuda,true,false', `sin deuda y sin pareja: ${r.solo}`);
    assert(r.retiro[0] === '60' && r.retiro[1] === '60', `edad de retiro tras cargar: ${r.retiro}`);
    near(r.irpf[0], r.irpf[1], 1, 'base liquidable del globo');
    near(r.nw[0], r.nw[1], 4, 'desglose del patrimonio'); assert(r.entradas[2] > 100, 'el caso tiene IRPF sin nómina'); near(r.entradas[0], r.entradas[1], 3, 'desglose de las entradas');
    assert(r.deficit[0] > 1000 && r.deficit[1] === 0 && r.deficit[2] < 2, `origen del déficit: ${r.deficit}`);
    assert(/tres de cada cuatro/.test(r.rango) && /-11%/.test(r.rango) && /\+27%/.test(r.rango), `rango: ${r.rango}`); near(r.dentro, 0.75, 0.03, 'años dentro del rango');
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'sorteo cancelado al cambiar, defensas con la misma base, informe a fecha de hoy, globos que suman y origen del déficit';
  } finally { await browser.close(); }
}
