// Personas de más de 70 años y el horizonte de la proyección. Lo que fija esta suite:
//  - con 75 años (el participante 1, el 2, los dos, o 100) importar un plan NO lanza ni deja la
//    carga a medias: antes renderRobustnessTab reventaba (`rows[rows.length-1]` de una lista vacía)
//    desde runSimulation, applyStateObject se abandonaba a mitad y el plan quedaba mezcla del nuevo
//    y el viejo. Aquí se comprueba con un gasto del fichero (777) que SÍ llega al campo;
//  - el deslizador de la edad de retiro de esa persona queda fijado en «ya jubilado/a» (antes
//    min = max = 70 con valor 75: incoherente) y la pestaña Robustez dice qué pasa en vez de romper;
//  - la proyección dura hasta que el MÁS JOVEN cumple 100 (antes, hasta que el más viejo: una pareja
//    de 40 y 75 años perdía 35 años de la vida del joven), el mayor sigue cobrando su pensión y
//    gastando después de los 100, y las dos tablas y el optimizador sin DOM cuentan los mismos años.
import { ANIO } from '../harness.mjs';
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const casos = [[75, 40], [40, 75], [75, 75], [100, 30], [40, 35]];
    const out = [];
    for (const [a1, a2] of casos) {
      const r = await page.evaluate(([a1, a2]) => {
        const f = planMinimo({ partner: true, age1: a1, age2: a2, ret1: 65, ret2: 65 });
        f.familyExpenses.food = 777;
        let ex = null, plan = null;
        try { plan = cargaPlan(f); } catch (e) { ex = String(e && e.message || e); }
        openTab('robustnessTab');
        const rob = document.getElementById('robustnessTab');
        const s1 = document.getElementById('retireAge'), s2 = document.getElementById('retireAgeP2');
        const joven = Math.min(a1, a2);
        const ultima = plan ? plan.anios[plan.anios.length - 1] : null;
        const primera = plan ? plan.anios[0] : null;
        // El mayor sigue cobrando pensión y viviendo tras los 100: la última fila lleva pensión.
        const tr = [...document.querySelectorAll('#cashflowTableBody tr')].pop();
        const pensionUltima = tr ? parseInt((tr.querySelector('td[data-col="paro-pension"]')?.innerText || '0').replace(/\D/g, '') || '0', 10) : null;
        return {
          ex, comida: document.getElementById('exp_food').value, edad1: document.getElementById('p1_age').value, edad2: document.getElementById('p2_age').value,
          filas: plan && plan.anios.length, primera, ultima, esperada: START_YEAR + (100 - joven),
          simYears: simulationYears(a1, a2, true),
          s1: { dis: s1.disabled, val: s1.value, min: s1.min, max: s1.max }, s2: { dis: s2.disabled, val: s2.value, min: s2.min, max: s2.max },
          lectura1: document.getElementById('valRetireAge')?.innerText || '',
          tablaCF: document.querySelectorAll('#cashflowTableBody tr').length,
          robustez: (rob?.innerText || '').length, pensionUltima,
          kpiRetiro: document.getElementById('kpiRetireAgeText')?.innerText || ''
        };
      }, [a1, a2]);
      out.push({ a1, a2, ...r });
      assert(r.ex === null, `importar P1=${a1}/P2=${a2} lanzó: ${r.ex}`);
      assert(r.comida === '777', `P1=${a1}/P2=${a2}: la carga se quedó a medias (el gasto del fichero no llegó al campo: «${r.comida}»)`);
      assert(r.edad1 === String(a1) && r.edad2 === String(a2), `edades aplicadas ${r.edad1}/${r.edad2}`);
      assert(r.ultima === r.esperada, `P1=${a1}/P2=${a2}: la proyección debe acabar el año ${r.esperada} (el más joven cumple 100), acaba ${r.ultima}`);
      assert(r.filas === 100 - Math.min(a1, a2) + 1, `P1=${a1}/P2=${a2}: ${r.filas} filas, esperadas ${100 - Math.min(a1, a2) + 1}`);
      assert(r.simYears === r.filas, `simulationYears (${r.simYears}) y la tabla (${r.filas}) cuentan distinto`);
      assert(r.tablaCF === r.filas, `el cash flow pinta ${r.tablaCF} filas de ${r.filas}`);
      assert(r.robustez > 100, 'la pestaña Robustez se queda vacía');
      if (a1 > 70) {
        assert(r.s1.dis, `P1=${a1}: el deslizador de retiro debería estar fijado (ya jubilado)`);
        assert(Number(r.s1.min) === Number(r.s1.max) && Number(r.s1.val) === Number(r.s1.max), `P1=${a1}: min/max/valor incoherentes ${JSON.stringify(r.s1)}`);
        assert(/jubilad/i.test(r.lectura1), `P1=${a1}: la lectura del retiro debe decir que ya está jubilado: «${r.lectura1}»`);
        assert(Number(r.s1.val) < a1, `P1=${a1}: el retiro (${r.s1.val}) debe ser anterior a la edad actual`);
      }
      if (a2 > 70) assert(r.s2.dis && Number(r.s2.val) < a2, `P2=${a2}: deslizador de retiro ${JSON.stringify(r.s2)}`);
      // El mayor de la pareja sigue cobrando pensión pública pasados los 100 años.
      if (Math.max(a1, a2) > 70 && Math.min(a1, a2) < 100) assert(r.pensionUltima > 0, `P1=${a1}/P2=${a2}: en el último año nadie cobra pensión (${r.pensionUltima})`);
    }

    // Sin pareja: una persona de 75 años, proyección hasta los 100 (26 filas), y el motor sin DOM
    // cuenta los mismos años que la tabla.
    const solo = await page.evaluate(() => {
      const p = cargaPlan(planMinimo({ partner: false, age1: 75, ret1: 65, cash: 900000, s1: 0 }));
      return { filas: p.anios.length, ultima: p.anios[p.anios.length - 1], sim: simulationYears(75, 0, false) };
    });
    assert(solo.filas === 26 && solo.sim === 26, `una persona de 75 años: 26 filas, hay ${solo.filas} / ${solo.sim}`);

    // Dos edades que antes daban 26 filas (el mayor, 75) y ahora dan 61: lo que lee el optimizador
    // sin DOM (evaluateRetirementSafety) también debe llegar más allá del año en el que el mayor
    // cumple 100, o el veredicto de solvencia ignoraría 35 años de la vida del joven.
    const veredicto = await page.evaluate(() => {
      const f = planMinimo({ partner: true, age1: 40, age2: 75, cash: 1, s1: 0, s2: 0, ret1: 40, ret2: 70 });
      f.familyExpenses.food = 3000;
      const p = cargaPlan(f);
      const quiebra = p.proj.find(r => r.endRealNW <= 0);
      return { ultima: p.anios[p.anios.length - 1], quiebra: quiebra ? quiebra.y : null };
    });
    assert(veredicto.ultima === ANIO + 60, `40/75: acaba el año ${veredicto.ultima}`);

    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return `75/40, 40/75, 75/75, 100/30: carga completa y sin excepciones · horizonte = el más joven cumple 100 (${out.map(o => o.filas).join('/')} filas)`;
  } finally { await browser.close(); }
}
