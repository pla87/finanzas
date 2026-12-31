// Fallos que sacó la revisión de todas las fichas: cosas que cambiaban solas al abrir, guardar o importar.
export default async function ({ open, assert, near }) {
  const { browser, page, errors } = await open();
  page.setDefaultTimeout(8000);
  try {
    await page.evaluate(() => { document.getElementById('welcomeModal').classList.add('hidden'); });
    const r = await page.evaluate(() => {
      const out = {};
      // Abrir y guardar cada activo sin tocar nada no puede cambiar la rentabilidad que se le aplica.
      const tasas = () => JSON.stringify(assetsData.map(a => [a.id, effectiveAssetRatePct(a, 'cash').pct, effectiveAssetRatePct(a, 'capital').pct]));
      const antes = tasas();
      assetsData.map(a => a.id).forEach(id => { editAssetModal(id); document.getElementById('modalAssetName').form.requestSubmit(); });
      out.intacto = tasas() === antes; out.antes = antes; out.despues = tasas();

      // Balance guarda el coste con otro nombre y manda el suyo: si se corrige aquí, se corrigen los dos.
      const piso = assetsData.find(a => a.category === 'real_estate'); piso.acquisitionCost = piso.purchasePrice;
      const guardar = (coste) => { editAssetModal(piso.id); if (coste) document.getElementById('modalAssetPurchasePrice').value = coste; document.getElementById('modalAssetName').form.requestSubmit(); return piso.acquisitionCost; };
      const costeAntes = piso.purchasePrice; out.coste = [guardar() === costeAntes, guardar(123456)]; guardar(costeAntes);

      // Un fichero de Balance (sin empleos) no toca lo que es del plan.
      const val = (id) => document.getElementById(id).value;
      const IDS = ['retireAge', 'retireAgeP2', 'eduUniversidad', 'eduColegio', 'deficitDest', 'surplusDest', 'robHorizonInput'];
      document.getElementById('deficitDest').value = 'stocks';
      runSimulation();
      const plan = IDS.map(val).join();
      const s = JSON.parse(JSON.stringify(buildStateObject()));
      applyStateObject({ assetsData: s.assetsData, liabilitiesData: s.liabilitiesData, macro: { inflation: 2, stockGrowth: 6, wealthRegion: 'cataluna' } });
      out.plan = [plan, IDS.map(val).join()]; out.ccaa = val('selCCAAParam');

      // Lo de «especie» de un fichero antiguo se junta con los beneficios.
      s.careers[1].stages[0].benefits = 100; s.careers[1].stages[0].otherKind = 300;
      // Opciones del sorteo, guardadas con el plan.
      s.macro.mcSigma = 25; s.macro.mcMeanRev = true;
      applyStateObject(s); runSimulation();
      const e = careers[1].stages[0];
      updateStage(1, 0, 'benefits', 500);
      out.especie = [e.benefits, e.otherKind];
      const m = buildStateObject().macro; out.mc = [m.mcSigma, m.mcMeanRev];
      switchTab('careersTab', document.querySelector('[onclick*="careersTab"]'));
      return out;
    });
    assert(r.intacto, `abrir y guardar cambia rentabilidades: ${r.antes} → ${r.despues}`);
    assert(r.coste[0] && r.coste[1] === 123456, `el coste corregido no llega a Balance: ${r.coste}`);
    assert(r.plan[0] === r.plan[1], `importar de Balance cambia el plan: ${r.plan.join(' → ')}`);
    assert(r.ccaa === 'catalunya', `comunidad de Balance: ${r.ccaa}`);
    assert(r.especie.join() === '500,0', `beneficios: ${r.especie}`);
    assert(r.mc.join() === '25,true', `volatilidad y reversión no se guardan: ${r.mc}`);

    // Escribir y pulsar Tab lleva al campo siguiente, no al principio de la página.
    const campo = page.locator('[data-stage-card="1-0"] [data-group="sueldo"] input[type=number]').first();
    await campo.fill('41000'); await page.keyboard.press('Tab');
    const foco = await page.evaluate(() => ({ s: careers[1].stages[0].salary, dentro: !!document.activeElement.closest('[data-stage-card="1-0"]') }));
    assert(foco.s === 41000 && foco.dentro, `tras Tab el foco se pierde: ${JSON.stringify(foco)}`);

    // La compra de un inmueble: el % de entrada recalcula al momento, el precio sube como la vivienda.
    const c = await page.evaluate(() => {
      document.getElementById('propertyInflationCoupled').checked = false; document.getElementById('propertyInflationParam').value = '5';
      runSimulation();
      const y = START_YEAR + 10; openReEventModal(y);
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input')); };
      set('reBuyPriceToday', '100000');
      const num = (id) => Number(document.getElementById(id).innerText.replace(/nominales.*/, '').replace(/\(.*/, '').replace(/[^\d]/g, ''));
      const nominal = num('lblReBuyNominalEst'), a = num('lblReBuyRequiredToday');
      set('reBuyDownPct', '50');
      return { nominal, a, b: num('lblReBuyRequiredToday') };
    });
    near(c.nominal, 100000 * 1.05 ** 10, 2, 'precio nominal de la compra');
    assert(c.b > c.a * 1.5, `cambiar la entrada no recalcula: ${JSON.stringify(c)}`);
    assert(errors.filter(e => !/ERR_FAILED/.test(e)).length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'guardar sin tocar no cambia nada · Balance no pisa el plan · foco con Tab · sorteo guardado · compra al día';
  } finally { await browser.close(); }
}
