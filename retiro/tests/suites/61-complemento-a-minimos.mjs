// A una pensión pública por debajo de la mínima se le suma el complemento, si las otras rentas lo permiten, y
// los dos motores lo cuentan igual. Y la deducción de quien cobra cerca del salario mínimo. Cifras de 2027: mínima de 14.266 € (solo), límite de 9.773 €, tope de 10.045 €.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert }) {
  const { browser, page, errors } = await open();
  const cerca = (a, b, tol, que) => assert(Math.abs(a - b) <= tol, `${que}: ${a} en vez de ${b}`);
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const c = (...a) => complementoMinimos(...a);
      const out = {
        solo: c([10000, 0], [0, 0], 1, false), justo: c([10000, 0], [9773, 0], 1, false), enParte: c([10000, 0], [11000, 0], 1, false),
        nada: c([10000, 0], [20000, 0], 1, false), tope: c([2000, 0], [0, 0], 1, false), sube: c([20000, 0], [0, 0], 2, false),
        pareja: c([10000, 12000], [0, 0], 1, true), aCargo: c([10000, 0], [0, 3000], 1, true), noACargo: c([10000, 0], [0, 30000], 1, true), sinDerecho: c([0, 0], [0, 0], 1, false),
        viuda: c([8000, 0], [0, 0], 1, false, [7000, 0]), viudaCorta: c([5000, 0], [9773, 0], 1, false, [4000, 0]), conyugePensionista: c([10000, 0], [0, 0], 1, true, [0, 5000])
      };
      const abre = (o) => {
        const p = cargaPlan(planMinimo({ s1: 12000, age1: 60, ret1: 67, stage: { type: 'freelance' }, ...o }));
        const gap = Math.max(...evaluateRetirementSafety(67, 65, { collect: true }).series.filter(s => annualReportsData[s.year]).map(s => Math.abs(annualReportsData[s.year].endRealNW - s.realNW)));
        const d = p.proj.find(a => a.y === START_YEAR + 8), g = Math.pow(1.02, 8);
        return { gap, pension: d.publicPensionP1 / g, complemento: d.complementoP1 / g, texto: document.getElementById('penExplainP1Body').innerText };
      };
      const piso = (renta) => [{ id: 'p', name: 'Piso', category: 'real_estate', owner: 'p1', currency: 'EUR', value: 200000, costBasis: 200000, useType: 'rented', monthlyRent: renta, capitalReturnPct: 2 },
        { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 }];
      // Sueldos bajos: el IRPF de un año con y sin la deducción (empleo es el bruto; work, sin la Seguridad Social).
      const irpf = (bruto, mas = {}, ccaa = 'madrid') => [0, bruto].map(empleo => irpfAnioFraccionado(1, { work: bruto * 0.9352 + (mas.otroTrabajo || 0), empleo, inc: 1, ...mas }, ccaa)).reduce((a, b) => a - b);
      out.sueldos = [irpf(18004), irpf(20000), irpf(24000), irpf(18004, { otras: 7000 }), irpf(20000, { otroTrabajo: 7000 }), irpf(18004, {}, 'navarra'), irpf(16000)];
      out.pagaSmi = irpfAnioFraccionado(1, { work: 18004 * 0.9352, empleo: 18004, inc: 1 }, 'madrid');
      out.pobre = abre({}); out.casero = abre({ assets: piso(3500) });
      const otra = (type, amount) => [{ id: 'o', name: 'O', type, owner: 'p1', amount, period: 'monthly', payments: 14, startYear: START_YEAR, years: null, indexation: 'cpi', taxable: true }];
      out.conViudedad = abre({ otherPensions: otra('viudedad', 500) }); out.conRenta = abre({ otherPensions: otra('renta', 500) });
      const sueldazo = { s1: 90000, stage: { type: 'employed', salaryIncCoupled: true } };
      out.maxima = [abre(sueldazo), abre({ ...sueldazo, otherPensions: otra('viudedad', 1000) }), abre({ ...sueldazo, otherPensions: otra('renta', 1000) })];
      return out;
    });
    cerca(r.solo[0], 4266, 0.01, 'sin otras rentas, hasta la mínima');
    cerca(r.justo[0], 4266, 0.01, 'con rentas justo en el límite, entero');
    cerca(r.enParte[0], 9773 + 14266 - 21000, 0.01, 'con 11.000 €, lo que falta hasta el límite más la mínima');
    cerca(r.nada[0], 0, 0, 'con 20.000 €, nada');
    cerca(r.tope[0], 10045, 0.01, 'no pasa de la pensión no contributiva');
    cerca(r.sube[0], 8532, 0.01, 'la mínima sube con las pensiones');
    cerca(r.pareja[0], 3542.2, 0.01, 'pareja con pensión los dos'); cerca(r.pareja[1], 1542.2, 0.01, 'el segundo de la pareja');
    cerca(r.aCargo[0], 10088.6, 0.01, 'cónyuge a cargo'); cerca(r.noACargo[0], 3542.2, 0.01, 'el cónyuge con rentas propias no está a cargo');
    cerca(r.sinDerecho[0], 0, 0, 'sin derecho a pensión no hay complemento');
    cerca(r.viuda[0], 0, 0, 'jubilación y viudedad se suman: 15.000 € ya pasan de la mínima');
    cerca(r.viudaCorta[0], 5266, 0.01, 'si la suma no llega, lo que falta');
    cerca(r.conyugePensionista[0], 3542.2, 0.01, 'un cónyuge con otra pensión pública no está a cargo');
    cerca(r.conViudedad.pension + 7000, Math.max(14266, r.pobre.pension - r.pobre.complemento + 7000), 1, 'en el plan, entre la jubilación y la viudedad');
    const [sola, conV, conR] = r.maxima;
    assert(sola.pension > 36000, `hace falta una pensión alta: ${sola.pension}`);
    cerca(conV.pension, Math.min(sola.pension, 48734 - 14000), 1, 'jubilación y viudedad, juntas, no pasan de la máxima');
    cerca(conR.pension, sola.pension, 1, 'una renta privada no gasta ese tope');
    assert(/pasas de la máxima/.test(conV.texto) && !/pasas de la máxima/.test(conR.texto), 'y la ficha de la pensión lo cuenta: ' + conV.texto.slice(-200));
    assert(conV.gap < 2, `los dos motores, con el tope: ${conV.gap}`);
    cerca(r.conRenta.pension, 14266, 1, 'una renta privada de 7.000 € no quita complemento');
    assert(r.conViudedad.gap < 2 && r.conRenta.gap < 2, `los dos motores, con otra pensión: ${r.conViudedad.gap} y ${r.conRenta.gap}`);
    cerca(r.pobre.pension, 14266, 1, 'un autónomo con poca base cobra la mínima');
    assert(/complemento a mínimos.*todos los años/.test(r.pobre.texto), 'y Parámetros lo cuenta: ' + r.pobre.texto.slice(-200));
    cerca(r.casero.complemento, 0, 0.01, 'con 3.500 € al mes de alquiler no hay complemento');
    assert(r.pobre.gap < 2 && r.casero.gap < 2, `los dos motores coinciden: ${r.pobre.gap} y ${r.casero.gap}`);
    cerca(r.sueldos[1], 1033.58 - 0.2 * 1996, 0.01, 'deducción con 20.000 €');
    assert([2, 3, 4, 5].every(i => r.sueldos[i] === 0), `sin deducción por encima del tope, con otras rentas o en Navarra: ${r.sueldos}`);
    assert(r.pagaSmi < 30 && r.pagaSmi >= 0 && r.sueldos[0] > 900, `el salario mínimo casi no paga: ${r.pagaSmi}`);
    assert(errors.length === 0, `errores: ${errors}`);
    return 'mínima, límite de rentas, tope, cónyuge a cargo, los dos motores y la deducción por sueldo bajo';
  } finally { await browser.close(); }
}
