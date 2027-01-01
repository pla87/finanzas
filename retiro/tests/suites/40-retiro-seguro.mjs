// El retiro seguro: la primera edad que aguanta en al menos el porcentaje pedido de los futuros.
//  1. El Worker y el hilo principal dan lo mismo, y dos cálculos seguidos también.
//  2. Que el patrimonio baje es un aviso, no un suspenso; y una edad que solo aguanta con la bolsa
//     sin altibajos ya no es segura.
//  3. Pedir más porcentaje nunca adelanta la edad; el parámetro viaja en el fichero y sin él es el 90.
//  4. Mientras calcula se dice, sin enseñar edades de los datos de antes, y solo vale el último cambio.
//  5. El informe espera al cálculo y lleva la edad con su porcentaje.
export default async function run({ open, assert, capturePdf }) {
  const { browser, page, errors } = await open();
  try {
    await capturePdf(page);
    const r = await page.evaluate(async () => {
      const $ = (id) => document.getElementById(id);
      const ver = () => ({
        edad: $('kpiSimulRetireAge').innerText, pct: $('kpiSimulSuccess').innerText,
        aplicar: !$('btnApplySafeRetire').classList.contains('hidden'),
        global: $('badgeOverallSafety').textContent, dinero: $('badgeCritSolvency').textContent, textoDinero: $('valCritSolvency').textContent,
        baja: $('badgeCritRealGrowth').textContent, icono: $('iconCritRealGrowth').textContent
      });
      const out = {};

      // 1. Worker contra hilo principal.
      runSimulation();
      out.mientras = ver();
      const enWorker = await safeAgesIdle();
      out.listo = ver();
      const enHilo = await safeAgesComputeAll(buildSafeAgesJob(), async () => {});
      out.igual = JSON.stringify(enWorker) === JSON.stringify(enHilo);
      out.simul = enWorker.simul;

      // 2. La edad segura del ejemplo gasta patrimonio: aviso, y aun así segura.
      out.crece = evaluateRetirementSafety(enWorker.simul.ageP1, enWorker.simul.ageP2).realGrowth.pass;
      $('retireAge').value = enWorker.simul.ageP1; $('retireAgeP2').value = enWorker.simul.ageP2;
      runSimulation(); await safeAgesIdle(); out.enLaSegura = ver();
      // Un año antes: ni con la bolsa quieta, o no en bastantes futuros. En los dos casos, en riesgo.
      $('retireAge').value = enWorker.simul.ageP1 - 1; $('retireAgeP2').value = enWorker.simul.ageP2 - 1;
      runSimulation(); await safeAgesIdle(); out.unAntes = ver();
      // Con la bolsa muy movida la misma edad que aguanta sin altibajos deja de ser segura.
      const j = buildSafeAgesJob({ a1: enWorker.simul.ageP1, a2: enWorker.simul.ageP2, nPaths: 60, sigma: 0.7 });
      const movida = await safeAgesComputeAll(j, async () => {});
      out.movida = { pct: movida.currentPct, edad: movida.simul?.ageP1 ?? 999, recto: evaluateRetirementSafety(j.a1, j.a2).solvency.pass };

      // 3. El porcentaje pedido.
      const edades = [];
      for (const v of ['85', '90', '95']) {
        $('safeSuccessParam').value = v;
        const x = await safeAgesComputeAll(buildSafeAgesJob({ nPaths: 60, sigma: 0.45 }), async () => {});
        edades.push(x.simul?.ageP1 ?? 999);
      }
      out.edades = edades;
      const s = JSON.parse(JSON.stringify(buildStateObject()));
      out.guardado = s.macro.safeSuccess;
      $('safeSuccessParam').value = '85'; applyStateObject(JSON.parse(JSON.stringify(s))); out.releido = $('safeSuccessParam').value;
      delete s.macro.safeSuccess; applyStateObject(JSON.parse(JSON.stringify(s))); out.sinClave = $('safeSuccessParam').value;
      s.macro.safeSuccess = 12; applyStateObject(JSON.parse(JSON.stringify(s))); out.raro = $('safeSuccessParam').value;

      // 4. Varios cambios seguidos: un solo resultado, el del último. Y el sorteo de Robustez no lo para.
      let pintadas = 0; const orig = renderSafeAges; renderSafeAges = (x) => { if (x.nonSimul !== undefined) pintadas++; return orig(x); };
      for (const v of [-30, 20, -50]) { $('expenseChangeParam').value = String(v); runSimulation(); await new Promise(f => setTimeout(f, 450)); }
      cancelMonteCarlo();
      const ultimo = await safeAgesIdle();
      renderSafeAges = orig;
      out.pintadas = pintadas;
      out.ultimoBien = JSON.stringify(ultimo) === JSON.stringify(await safeAgesComputeAll(buildSafeAgesJob(), async () => {}));
      out.gastarMenos = ultimo.simul?.ageP1;
      $('expenseChangeParam').value = '0';

      // La edad mínima de los dos por separado no la mejora ningún par con menos años sumados.
      const job = buildSafeAgesJob({ nPaths: 40 });
      const par = await safeAgesComputeAll(job, async () => {});
      const mejor = par.nonSimul || par.simul;
      const suma = mejor.ageP1 + mejor.ageP2;
      out.mejorable = null;
      for (let a1 = job.p1InitAge; a1 <= 70; a1 += 3) {
        const a2 = Math.min(70, suma - 1 - a1);
        if (a2 < job.p2InitAge) break;
        const x = await safeAgesComputeAll({ ...job, a1, a2, p1InitAge: 71 }, async () => {});
        if (x.currentPct >= job.targetPct && evaluateRetirementSafety(a1, a2).ruin.pass) { out.mejorable = `${a1}/${a2}`; break; }
      }

      // 5. El informe, pedido justo después de cambiar algo.
      runSimulation();
      await pedirInforme();
      out.pdfEdad = window.__pdf.includes($('kpiSimulRetireAge').innerText) && !window.__pdf.includes('Calculando');
      out.pdfPct = window.__pdf.includes(`El dinero no se acaba en el ${safeLastResult.simul.pct} % de los futuros`);
      // «Aguanta» se explica en el sitio, sin salir de la tarjeta.
      out.explica = /no se os acaba/.test($('kpiSimulSuccess').title) && $('kpiSimulSuccess').innerText.includes('ⓘ');
      return out;
    });

    assert(r.mientras.edad === 'Calculando…' && !r.mientras.aplicar && r.mientras.global === 'Calculando…', `mientras calcula: ${JSON.stringify(r.mientras)}`);
    assert(r.igual, 'el Worker y el hilo principal no dan la misma edad segura');
    assert(r.listo.aplicar && r.listo.edad.startsWith(String(r.simul.ageP1)) && r.listo.pct.includes(`${r.simul.pct} %`), `tarjeta: ${JSON.stringify(r.listo)}`);
    assert(!r.crece && r.enLaSegura.baja === 'Aviso' && r.enLaSegura.icono === '🟡', `gastar patrimonio debería ser un aviso: ${JSON.stringify(r.enLaSegura)}`);
    assert(r.enLaSegura.global === '✓ Seguro' && r.enLaSegura.dinero === 'Cumple', `la edad segura no sale segura en su propia caja: ${JSON.stringify(r.enLaSegura)}`);
    assert(r.unAntes.global === '✕ En Riesgo' && r.unAntes.dinero === 'No Cumple', `un año antes debería estar en riesgo: ${JSON.stringify(r.unAntes)}`);
    assert(r.movida.recto && r.movida.pct < 90 && r.movida.edad > r.simul.ageP1, `la edad segura no nota la volatilidad: ${JSON.stringify(r.movida)}`);
    assert(r.edades[0] <= r.edades[1] && r.edades[1] <= r.edades[2] && r.edades[0] < r.edades[2], `pedir más no retrasa la edad: ${r.edades}`);
    assert(r.guardado === 95 && r.releido === '95', `el porcentaje no viaja en el fichero: ${r.guardado} / ${r.releido}`);
    assert(r.sinClave === '90' && r.raro === '90', `sin la clave o con un valor raro debería ser 90: ${r.sinClave} / ${r.raro}`);
    assert(r.pintadas === 1, `tres cambios seguidos pintaron ${r.pintadas} resultados finales`);
    assert(r.ultimoBien && r.gastarMenos < r.simul.ageP1, 'el resultado que queda no es el del último cambio');
    assert(r.mejorable === null, `hay un par con menos años que también cumple: ${r.mejorable}`);
    assert(r.explica, 'la tarjeta no explica qué quiere decir «aguanta»');
    assert(r.pdfEdad && r.pdfPct, 'el informe no espera al cálculo o no lleva el porcentaje');
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return `segura ${r.simul.ageP1}/${r.simul.ageP2} (${r.simul.pct} %) · 85/90/95 → ${r.edades.join('/')} · bolsa al 70 %: ${r.movida.pct} %`;
  } finally { await browser.close(); }
}
