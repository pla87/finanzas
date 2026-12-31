// Un plan real que sacó el fuzzer (semilla 21978) y que rompe la monotonía que parecería razonable en
// la edad de retiro segura: cumple jubilándose pronto y NO cumple jubilándose más tarde. La causa es
// el reloj que desbloquea los planes de pensiones (dos años seguidos sin trabajar, o los 67):
// retrasar el retiro lo retrasa más de lo que alarga el dinero líquido, y queda una ventana sin nada
// que rescatar. La caja de retiro seguro tiene que avisar, y la búsqueda no puede ser una bisección.
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const plan = (f) => JSON.parse(readFileSync(path.join(DIR, '..', f), 'utf8'));
const NO_MONOTONO = plan('fixtures-plan-no-monotono.json');
// Segundo plan del fuzzer (semilla 20038), sin planes de pensiones: aquí el calendario de la carrera
// movía la edad segura de sitio y una bisección anunciaba dos años de trabajo de más.
const CARRERA = plan('fixtures-plan-biseccion-falla.json');

export default async function run({ open, assert }) {
  const { browser, page, errors } = await open();
  try {
    const r = await page.evaluate(async ({ noMonotono, carrera }) => {
      const base = JSON.parse(JSON.stringify(buildStateObject()));
      const carga = (f) => {
        const s = JSON.parse(JSON.stringify(base));
        // Los planes de las muestras son de antes de `familyMembers`: el del estado base no cuadra con su hogar.
        if (f) { Object.assign(s, f); delete s.familyMembers; }
        applyStateObject(s);
        runSimulation();
      };
      // El mapa COMPLETO contado a mano desde la edad de hoy, para saber cuál es de verdad la mínima.
      const mapa = (job) => {
        const { p1InitAge, p2InitAge, params, nPaths, nYears, seed, sigma, targetPct } = job;
        const s = mcStandardShocks(nPaths, nYears, seed), pr = mcPropertyShocks(s, nYears, seed + 7919), g = mcStandardShocks(nPaths, nYears, seed + 104729);
        const out = [];
        for (let a = p1InitAge; a <= 70; a++) {
          const a2 = hasPartner ? a - p1InitAge + p2InitAge : 0;
          let ok = 0;
          for (let k = 0; k < nPaths; k++) if (evaluateRetirementSafety(a, a2, { params, rateOverrides: mcPathOverrides(s[k], sigma, nYears, pr[k], g[k]) }).ruin.pass) ok++;
          const recto = evaluateRetirementSafety(a, a2, { params }).ruin.pass;
          out.push({ a, recto, cumple: recto && 100 * ok / nPaths >= targetPct });
        }
        return out;
      };
      const examina = async (extra) => {
        const job = buildSafeAgesJob({ nPaths: 40, ...extra });
        const res = await safeAgesComputeAll(job, async () => {});
        const m = mapa(job);
        const minima = m.find(x => x.cumple)?.a ?? null;
        return {
          anunciada: res.simul?.ageP1 ?? null, minima,
          laterFails: res.laterFails?.ageP1 ?? null,
          primeraQueFalla: minima === null ? null : m.find(x => x.a > minima && !x.recto)?.a ?? null
        };
      };

      carga(null);
      const ejemplo = await examina();
      carga(carrera);
      const segundo = await examina();
      // Con la bolsa casi quieta, para que mande el reloj de los planes y no el sorteo.
      carga(noMonotono);
      const roto = await examina({ sigma: 0.02 });

      // Y la tarjeta lo dice.
      const el = document.getElementById('kpiLaterWarning');
      renderSafeAges({ currentPct: 95, simul: { ageP1: 40, ageP2: 0, year: 2036, pct: 95 }, laterFails: { ageP1: 51, ageP2: 0 }, nonSimul: null });
      const aviso = { visible: !el.classList.contains('hidden'), texto: el.innerText, titulo: el.title };
      renderSafeAges({ currentPct: 95, simul: { ageP1: 40, ageP2: 0, year: 2036, pct: 95 }, laterFails: null, nonSimul: null });
      aviso.seQuita = el.classList.contains('hidden');
      carga(null);
      return { ejemplo, segundo, roto, aviso };
    }, { noMonotono: NO_MONOTONO, carrera: CARRERA });

    for (const [nombre, x] of Object.entries({ ejemplo: r.ejemplo, segundo: r.segundo, roto: r.roto })) {
      assert(x.minima !== null, `${nombre}: ninguna edad cumple, la prueba no ejercita nada`);
      assert(x.anunciada === x.minima, `${nombre}: anuncia ${x.anunciada} y la mínima que cumple es ${x.minima}`);
      assert(x.laterFails === x.primeraQueFalla, `${nombre}: el aviso señala ${x.laterFails} y la primera que falla es ${x.primeraQueFalla}`);
    }
    assert(r.ejemplo.laterFails === null, 'con los datos de ejemplo no debería avisar');
    assert(r.roto.laterFails !== null, 'el plan de la semilla 21978 ya no rompe la monotonía: la prueba dejó de ejercitar el caso');
    assert(r.aviso.visible && r.aviso.seQuita, `el aviso no aparece o no se quita: ${JSON.stringify(r.aviso)}`);
    assert(/no siempre es más seguro/.test(r.aviso.texto) && /planes y seguros/.test(r.aviso.titulo), `el aviso no explica el motivo: ${JSON.stringify(r.aviso)}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return `edad segura ${r.roto.anunciada}, pero falla a los ${r.roto.laterFails}: la caja lo avisa · segundo plan: ${r.segundo.anunciada}, la mínima del mapa entero`;
  } finally { await browser.close(); }
}
