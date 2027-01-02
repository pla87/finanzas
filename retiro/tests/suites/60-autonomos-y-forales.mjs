// La cuota de autónomos y su pensión salen de la misma base, y Navarra y País Vasco pagan con sus reglas: escala,
// ahorro, rebaja por trabajar y deducciones en cuota. Las cuentas de abajo están hechas a mano con las tablas de 2027.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert }) {
  const { browser, page, errors } = await open();
  const cerca = (a, b, tol, que) => assert(Math.abs(a - b) <= tol, `${que}: ${a} en vez de ${b}`);
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(async () => {
      const out = {};
      const abre = (o) => {
        const p = cargaPlan(planMinimo(o));
        const opt = {}; evaluateRetirementSafety(Number(o.ret1 ?? 65), Number(o.ret2 ?? 65), { collect: true }).series.forEach(q => { opt[q.year] = q.realNW; });
        return { p, gap: Math.max(...p.proj.filter(d => opt[d.y] !== undefined).map(d => Math.abs(d.endRealNW - opt[d.y]))) };
      };
      // Autónomo con 5.000 € de gastos, 47 años trabajados a los 65: cobra el 100 % de su base.
      out.autonomo = [20000, 45000, 95000].map(s1 => {
        const { p, gap } = abre({ s1, age1: 47, ret1: 65, stage: { type: 'freelance', freelanceExpenses: 5000, years: 40 }, macro: { inflation: '0.5' } });
        const d = pensionBaseDetails(1, 67, 67);
        return { neto: p.proj[1].netLabor, base: d.base, gap };
      });
      out.irpf = {
        navarra: calculateIRPFTax(40000, 0, 'navarra'), vasco: calculateIRPFTax(40000, 0, 'pais_vasco'), vascoBajo: calculateIRPFTax(21900, 0, 'pais_vasco'),
        navarraRenta: calculateIRPFTax(0, 24750, 'navarra'), vascoOtras: calculateIRPFTax(18000, 0, 'pais_vasco', 0, 8000)
      };
      out.ahorro = ['navarra', 'pais_vasco', 'madrid'].map(c => calculateSavingsTax(20000, 0, 1, c));
      // Pareja con dos hijos, uno de 1 año: la mitad de sus deducciones para cada uno.
      const min = (c, ninos, e1 = 40) => { cargaPlan(planMinimo({ partner: true, kids: ninos, ccaa: c })); return minimoDelHogar(0, e1, 40, 25, 1, c).map(x => Math.round(x * 100) / 100); };
      out.hogar = [min('navarra', [1, 8]), min('pais_vasco', [1, 8]), min('navarra', [], 76)];
      out.planes = ['navarra', 'pais_vasco', 'valencia'].map(ccaa => abre({ ccaa, partner: true, kids: [1, 8], ret1: 60, ret2: 62, s1: 52000, s2: 19000, cash: 20000,
        assets: [{ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 60000, cashReturnPct: 2, useReturnPct: 0, capitalReturnPct: 0 },
          { id: 'f1', name: 'Fondo', category: 'stocks', owner: 'p2', currency: 'EUR', value: 400000, costBasis: 150000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 5 }] }).gap);
      cargaPlan(planMinimo({ ccaa: 'navarra', stage: { type: 'freelance', freelanceExpenses: 3000 } }));
openRobustnessTab();
      await runMonteCarlo({ paths: 40, defencePaths: 20, matrixPaths: 10 });
      out.motor = mcLastResult?.engine;
      return out;
    });
    // (ingresos − 5.000) × 0,93 / 12 = 1.162,50, 3.100 y 6.975 € al mes, que la inflación deja en el mismo tramo.
    [[849.67, 15000], [1437.91, 40000], [1928.10, 90000]].forEach(([base, neto], i) => {
      const a = r.autonomo[i];
      cerca(a.base, base * 12, 1, `base de la pensión del autónomo ${i}`);
      assert(a.gap < 2, `los dos motores coinciden con el autónomo ${i}: ${a.gap}`);
      assert(a.neto < neto - base * 12 * 0.316, `el autónomo ${i} paga su cuota antes que el IRPF: ${a.neto}`);
    });
    // Navarra, 40.000 €: 10.012,82 de escala − 1.138 − 600 por trabajar. Vasco: 37.000 tras los 3.000 € de bonificación.
    cerca(r.irpf.navarra, 608.53 + 1287.22 + 2925.5 + 4259.36 + 932.21 - 1138 - 600, 0.02, 'Navarra, sueldo de 40.000 €');
    cerca(r.irpf.vasco, 4284.9 + 18370 * 0.28 - 1664, 0.02, 'País Vasco, sueldo de 40.000 €');
    cerca(r.irpf.vascoBajo, 16400 * 0.23 - 1664, 0.02, 'País Vasco, 21.900 €: a mitad de camino, 5.500 € de bonificación');
    cerca(r.irpf.navarraRenta, 608.53 + 1287.22 + 2925.5 + 2516 * 0.28 - 1138 - 672, 0.02, 'Navarra, 24.750 € de alquileres: la mitad de los 1.344 €');
    cerca(r.irpf.vascoOtras, 15000 * 0.23 - 1664, 0.02, 'País Vasco con más de 7.500 € de otras rentas: 3.000 € de bonificación');
    cerca(r.ahorro[0], 1200 + 880 + 1200 + 1300, 0.01, 'ahorro en Navarra');
    cerca(r.ahorro[1], 1425 + 1500 + 1100, 0.01, 'ahorro en País Vasco');
    cerca(r.ahorro[2], 1140 + 2940, 0.01, 'ahorro en el régimen común');
    const hogar = [[1138 + (507 + 538 + 676) / 2, 2], [1664 + (703 + 870 + 406) / 2, 2]];
    hogar.forEach(([v], i) => r.hogar[i].forEach(x => cerca(x, v, 0.01, `deducciones del hogar ${i}`)));
    cerca(r.hogar[2][0], 1138 + 614, 0.01, 'Navarra, 76 años');
    assert(r.planes.every(g => g < 2), `los dos motores coinciden en las forales: ${r.planes}`);
    assert(r.motor === 'worker', `el sorteo de un autónomo navarro corre en el Worker: ${r.motor}`);
    assert(errors.length === 0, `errores: ${errors}`);
    return 'cuota y pensión de autónomos con la misma base · Navarra y País Vasco con su IRPF';
  } finally { await browser.close(); }
}
