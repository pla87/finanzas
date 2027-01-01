// Cada crisis contra su cuenta a mano. Un plan con un solo activo y sin entradas ni gastos: lo que queda al final es el
// producto de las rentabilidades, y la crisis lo cambia en una proporción que se puede escribir.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {};
      getRemainingYearFraction = () => 1;
      const solo = (category, rate, o = {}) => {
        const f = planMinimo({ age1: 40, ret1: 41, s1: 0, macro: { bondYield: '3', countPublicPension: false },
          assets: [{ id: 'x', name: 'x', category, owner: 'p1', currency: 'EUR', value: 100000, acquisitionCost: 100000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: rate, capitalReturnCoupled: false, cashReturnCoupled: false, ...o }] });
        Object.keys(f.familyExpenses).forEach(k => { f.familyExpenses[k] = 0; });
        cargaPlan(f);
      };
      const fin = (ov) => { const s = evaluateRetirementSafety(41, 0, { rateOverrides: ov, collect: true }).series; return s.find(p => p.ageP1 === 60).realNW; };
      const veces = (id) => fin(buildStressPath(stressScenarioById(id), 3)) / fin(undefined);
      solo('stocks', 6);
      for (const id of ['crash35', 'gfc2008', 'dotcom', 'stagflation', 'lostdecade']) out[id] = veces(id);
      // El sorteo, sin flujos de por medio, tiene que dar la dispersión de libro.
      const z = mcStandardShocks(1500, 20, 5), base = fin(undefined);
      const q = z.map(s => fin(mcPathOverrides(s, 0.18, 20)) / base).sort((a, b) => a - b);
      out.mc = [0.1, 0.5, 0.9].map(p => q[Math.floor(p * q.length)]);
      solo('pensions', 6); out.planBolsa = veces('crash35');
      solo('pensions', 5); out.planMixto = veces('crash35');
      solo('pensionIns', 3); out.seguro = veces('crash35');
      solo('gold', 2); out.oro = veces('crash35');
      solo('real_estate', 2, { useType: 'vacant', isLand: false }); out.piso = veces('gfc2008');
      return out;
    });
    const t = 2e-4, dos = 1.02, seis = 1.06;
    near(r.crash35, 0.65 / seis, t, 'desplome del 35 %');
    near(r.gfc2008, 0.6 * 1.27 * 1.12 / seis ** 3, t, '2008');
    near(r.dotcom, 0.93 * 0.87 * 0.7 * 1.11 * 1.07 / seis ** 5, t, 'puntocom');
    near(r.stagflation, (1.02 * 0.8 * 1.18 * 1.02 * 1.04 / seis ** 5) / (1.08 * 1.12 * 1.09 * 1.07 * 1.06 / dos ** 5), t, 'estanflación, en euros de hoy');
    near(r.lostdecade, (dos / seis) ** 10, t, 'década perdida');
    near(r.planBolsa, 0.65 / seis, t, 'un plan que rinde como la bolsa cae como la bolsa');
    near(r.planMixto, (1.05 - 0.41 * 2 / 3) / 1.05, t, 'un plan mixto, en su parte');
    near(r.seguro, 1, t, 'un seguro que rinde como la renta fija no se mueve');
    near(r.oro, 1.05 / dos, t, 'oro');
    near(r.piso, 0.92 * 0.9 * 0.92 * 0.94 * 0.97 / dos ** 5, t, 'la vivienda en 2008');
    const ancho = Math.exp(1.2816 * 0.18 * Math.sqrt(20));
    near(r.mc[1], 1, 0.08, 'mediana del sorteo'); near(r.mc[2] / ancho, 1, 0.1, 'percentil 90'); near(r.mc[0] * ancho, 1, 0.1, 'percentil 10');
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'las crisis y el sorteo contra la cuenta a mano, también en planes, oro y vivienda';
  } finally { await browser.close(); }
}
