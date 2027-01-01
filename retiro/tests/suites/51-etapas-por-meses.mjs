// El trabajo y el paro se cuentan por meses, no por años enteros. Nace de un plan en el que dos años de
// empleo pagaban tres, y seis meses de paro entre dos trabajos no existían. Los dos motores y el cronograma
// comparten la cuenta (`careerSegments`, `careerStep`, `laborYear`), así que compararlos entre sí no basta:
// las cifras esperadas se escriben aquí a mano. Hoy quedan 0,31 años del año en curso (ver el arnés).
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, Y = START_YEAR;
      const E = (years, salary, mas = {}) => ({ type: 'employed', company: 'E' + salary, years, salary, rsus: 0, salaryInc: 0, salaryIncCoupled: false, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', pensionPlanEnabled: false, planTargetAssetId: '', endType: 'layoff', ...mas });
      const P = (years) => E(years, 0, { type: 'unemployed', company: 'Paro' });
      const A = (years, salary) => E(years, salary, { type: 'freelance' });
      const plan = (stages, o = {}) => {
        const f = planMinimo({ age1: 40, ret1: 60, cash: 900000, ...o, macro: { inflation: '0', stockGrowth: '0', ...(o.macro || {}) } });
        f.careers['1'].stages = stages; f.careers['1'].paroInitMonths = o.paro ?? 0;
        return cargaPlan(f);
      };
      // El bruto y el paro de cada año, por la función que usan los dos motores.
      const anios = (stages, ret, n, o = {}) => {
        const st = newCareerState({ paroInitMonths: o.paro ?? 0 }), filas = [];
        for (let i = 0; i < n; i++) {
          const x = laborYear(st, { stages }, { pId: 1, i, yearFrac0: 0.31, retireIdx: ret, age: 40 + i, legalAge: 67, inflation: 0, infParo: 1, hijos: 0, pensions: [] });
          filas.push({ bruto: x.grossLabor, paro: x.paroMonths, sev: x.sevAmount, idle: st.idle });
        }
        return filas;
      };

      // 1. Dos años de empleo son 24 meses, el paro de medio año cuenta y el empleo siguiente empieza después.
      const carrera = [E(2, 60000, { tenureBefore: 10 }), P(0.5), E(20, 40000)];
      out.carrera = anios(carrera, 20, 5);
      // Y así llega a los dos motores y al Cash Flow.
      plan(carrera);
      out.cashflow = [0, 1, 2, 3, 4].map(i => annualReportsData[Y + i].paroMonthsP1);
      out.cronoAnios = buildCronograma().persons[0].paroYears.slice(0, 5).map(p => p.paid);
      const fin = (v) => v.reduce((a, b) => a + b, 0);
      const serie = evaluateRetirementSafety(60, 0, { collect: true }).series;
      out.motores = Math.max(...serie.map(s => Math.abs(s.nominalNW - annualReportsData[s.year].endNW)));
      out.avisos = buildCronograma().problems.map(p => p.code);

      // 2. Dos empleos seguidos sin hueco: el año del cambio se cobra de los dos, cada uno sus meses.
      out.seguidos = anios([E(1, 60000), E(10, 30000)], 20, 3);

      // 3. Tras el último trabajo se cobra el paro, y el cronograma lo pinta entero, también después del retiro.
      plan([E(30, 40000)], { ret1: 45, paro: 24 });
      const pp = buildCronograma().persons[0];
      out.trasRetiro = { meses: pp.paroSeg?.months, desde: pp.paroSeg?.x0 - pp.retireX, pagado: fin(pp.paroYears.map(p => p.paid)), cash: [5, 6, 7, 8].map(i => annualReportsData[Y + i].paroMonthsP1) };
      const bar = document.querySelector('#cronogramaBody [data-person="1"] [data-kind="paro-gap"]'), cut = document.querySelector('#cronogramaBody [data-person="1"] [data-kind="cut"]');
      out.barra = bar && { meses: bar.dataset.months, tapada: parseFloat(cut.style.left) < parseFloat(bar.style.left) + parseFloat(bar.style.width) - 0.01 };
      plan([E(30, 40000, { endType: 'voluntary' })], { ret1: 45, paro: 24 });
      out.voluntaria = buildCronograma().persons[0].paroSeg;
      out.autonomo = fin(anios([A(30, 40000)], 5, 9, { paro: 24 }).map(x => x.paro));

      // 4. Retirado con la etapa sin acabar: el tiempo sin trabajar corre sin parar (es lo que abre los planes).
      out.sinTrabajar = anios([E(30, 40000)], 5, 9).slice(5).map(x => x.idle);

      // Y al abrir el plan un año después del retiro, le queda el paro que no ha cobrado, si tenía derecho.
      const reabre = (st) => { const c = { age: 46, cotizados: 20, paroInitMonths: 24, stages: [st] }; correrVidaLaboral(c, 2, 2, 45); return c.paroInitMonths; };
      out.reabierto = [reabre(E(30, 40000)), reabre(E(30, 40000, { endType: 'voluntary' })), reabre(A(30, 40000))];

      // 5. Los tramos de cada año suman el año, sin huecos ni solapes, caiga donde caiga cada etapa.
      const rng = makeRng(51); out.malos = [];
      for (let n = 0; n < 400; n++) {
        const ets = Array.from({ length: Math.floor(rng() * 5) }, () => [E, A, P][Math.floor(rng() * 3)](0.25 + Math.floor(rng() * 24) / 4, 30000));
        const yf = 0.02 + rng() * 0.98, ret = Math.floor(rng() * 12);
        let trabajado = 0;
        for (let i = 0; i < 15; i++) {
          const segs = careerSegments(ets, i, yf, ret); let t = i === 0 ? 0 : yf + i - 1;
          for (const s of segs) { if (Math.abs(s.from - t) > 1e-9 || !(s.len > 0)) out.malos.push([n, i, 'hueco']); t += s.len; if (s.work) trabajado += s.len; }
          if (Math.abs(t - yf - i) > 1e-9) out.malos.push([n, i, 'suma']);
        }
        const corte = ret === 0 ? yf / 2 : yf + ret - 0.5; let a = 0, esperado = 0;
        ets.forEach(e => { if (e.type !== 'unemployed') esperado += Math.max(0, Math.min(a + e.years, corte) - a); a += e.years; });
        if (Math.abs(trabajado - esperado) > 1e-6) out.malos.push([n, 'trabajado', trabajado, esperado]);
      }

      // 6. Las fichas: bajas, con la empresa en una casilla normal, las fechas a la vista y el paro de medio en medio año.
      plan([E(2, 60000, { empPensionPct: 10, compPensionPct: 5 }), P(0.5), E(20, 40000)]);
      switchTab('careersTab', [...document.querySelectorAll('.tab-btn')].find(b => b.textContent.includes('Empleos')));
      const ficha = (k) => document.querySelector(`[data-stage-card="1-${k}"]`), campo = (k, c) => ficha(k).querySelector(`[onchange*="'${c}'"]`);
      const sube = campo(1, 'years'); sube.stepUp(); const arriba = sube.value; sube.stepDown(); sube.stepDown();
      out.ficha = { altos: [0, 1, 2].map(k => ficha(k).offsetHeight), empresa: campo(0, 'company').offsetWidth, paso: [arriba, sube.value], fechas: ficha(0).querySelector('[data-etapa-fechas]').textContent, colores: [0, 1].map(k => getComputedStyle(ficha(k)).borderLeftColor) };
      // 7. El recuadro del foco de la primera pestaña cabe dentro de la barra, que recorta lo que sobresale.
      const barra = document.getElementById('tabBar').getBoundingClientRect(), tab = document.querySelector('.tab-btn').getBoundingClientRect();
      out.aire = tab.left - barra.left;
      return out;
    });

    const lista = (xs, k) => xs.map(x => Math.round(x[k] * 100) / 100).join();
    assert(lista(r.carrera, 'bruto') === '18600,60000,41400,32400,40000', 'dos años de empleo pagan 24 meses, ni uno más: ' + lista(r.carrera, 'bruto'));
    assert(lista(r.carrera, 'paro') === '0,0,3.72,2.28,0', 'seis meses de paro entre dos empleos son seis: ' + lista(r.carrera, 'paro'));
    near(r.carrera[2].sev, 33 * 12 * 60000 / 365, 0.5, 'la indemnización va por los 12 años de antigüedad');
    for (const [q, xs] of [['el Cash Flow', r.cashflow], ['el cronograma', r.cronoAnios]]) [0, 0, 3.72, 2.28, 0].forEach((v, i) => near(xs[i] || 0, v, 0.01, `meses de paro en ${q}, año ${i}`));
    assert(r.motores < 2, 'los dos motores coinciden: ' + r.motores);
    assert(!r.avisos.includes('corta') && !r.avisos.includes('paro'), 'contado el paro, no hay nada que avisar: ' + r.avisos);
    assert(lista(r.seguidos, 'bruto') === '18600,50700,30000' && lista(r.seguidos, 'paro') === '0,0,0', 'dos empleos seguidos: ' + JSON.stringify(r.seguidos));
    near(r.trasRetiro.meses, 24, 0.01, 'el paro tras el retiro'); near(r.trasRetiro.desde, 0, 1e-6, 'empieza en la línea de retiro'); near(r.trasRetiro.pagado, 24, 0.01, 'y es lo que se cobra');
    assert(r.trasRetiro.cash.map(x => Math.round(x || 0)).join() === '6,12,6,0', 'en el Cash Flow, los mismos meses: ' + r.trasRetiro.cash);
    assert(r.barra && r.barra.meses === '24' && !r.barra.tapada, 'la barra de paro se ve, sin lo recortado encima: ' + JSON.stringify(r.barra));
    assert(r.voluntaria === null && r.autonomo === 0, 'sin paro tras una salida voluntaria ni para el autónomo que se retira');
    assert(r.sinTrabajar.join() === '6,18,30,42', 'meses sin trabajar tras el retiro: ' + r.sinTrabajar);
    assert(r.reabierto.join() === '10,0,0', 'paro pendiente al reabrir el plan tras el retiro: ' + r.reabierto);
    assert(r.malos.length === 0, 'los tramos cuadran con el calendario: ' + JSON.stringify(r.malos.slice(0, 3)));
    assert(r.ficha.altos[0] <= 200 && r.ficha.altos[1] <= 60 && r.ficha.altos[2] <= 165, 'las fichas son bajas: ' + r.ficha.altos);
    assert(r.ficha.empresa <= 220, 'la casilla de la empresa no ocupa la fila: ' + r.ficha.empresa);
    assert(r.ficha.paso.join() === '1,0.5', 'las flechas del paro van de medio en medio año: ' + r.ficha.paso);
    assert(/20\d\d → .*20\d\d/.test(r.ficha.fechas) && r.ficha.colores[0] !== r.ficha.colores[1], 'fechas y color por tipo: ' + JSON.stringify(r.ficha));
    assert(r.aire >= 4, 'el recuadro de la pestaña cabe entero: ' + r.aire);
    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return 'meses exactos de sueldo y paro · paro tras el retiro pintado · 400 carreras cuadran con el calendario · fichas bajas';
  } finally { await browser.close(); }
}
