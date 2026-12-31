// Cosas que solo se ven usándolo: el botón «Aplicar», la compra al contado, lo escrito justo antes de
// recargar, la venta de un inmueble que ya no está y las fichas nuevas que heredaban lo de la anterior.
export default async function run({ open, assert, near, capturePdf }) {
  const { browser, page, errors } = await open();
  page.setDefaultTimeout(8000);
  page.on('dialog', d => d.accept().catch(() => {}));
  try {
    await page.evaluate(() => document.getElementById('welcomeModal').classList.add('hidden'));
    await page.evaluate(async () => { runSimulation(); await safeAgesIdle(); });
    const propuesta = await page.evaluate(() => optimalSafeRetireAges);
    assert(propuesta, 'el ejemplo no propone edad segura');
    await page.evaluate(({ p1, p2 }) => { document.getElementById('retireAge').value = p1 + 4; document.getElementById('retireAgeP2').value = p2 + 7; runSimulation(); }, propuesta);
    await page.evaluate(() => safeAgesIdle());
    await page.click('#btnApplySafeRetire');
    const edades = () => page.evaluate(() => [retireAge.value, retireAgeP2.value].map(Number));
    assert((await edades()).join() === [propuesta.p1, propuesta.p2].join(), `Aplicar deja ${await edades()} y proponía ${propuesta.p1},${propuesta.p2}`);
    assert(errors.length === 0, `errores de consola al aplicar: ${errors.join(' | ')}`);

    const r = await page.evaluate(() => {
      const out = {};
      // Una edad mal tecleada y corregida no cambia el retiro elegido.
      retireAge.value = 55; runSimulation();
      const edad = (v) => { careers[1].age = v; const el = document.getElementById('p1_age'); if (el) el.value = v; runSimulation(); };
      const suya = careers[1].age; edad(75); out.mal = Number(retireAge.value); edad(suya); out.bien = Number(retireAge.value);

      // Una compra sin hipoteca se paga entera, en los dos motores, traiga la entrada que traiga.
      const y = START_YEAR + 4;
      const compra = (o) => { realEstateEvents = o ? [{ id: 'ev', assetId: 're_x', type: 'buy', year: y, name: 'Casa', useType: 'habitual', owner: 'p1', priceTodayEUR: 50000, rentTodayEUR: 0, opexPct: 15, expPct: 0, mortRate: 0, mortYears: 0, ...o }] : [];
        runSimulation(); return [realEstateEvents.length ? annualReportsData[y].investableAvailable : null, evaluateRetirementSafety(55, 52, { collect: true }).series.map(x => Math.round(x.realNW)).join()]; };
      out.contado = compra({ downPct: 20, hasMort: false }); out.entero = compra({ downPct: 100, hasMort: false }); compra(null);

      // La ficha de un inmueble nuevo no hereda el uso ni la renta del anterior; una cuenta no lleva revalorización.
      editAssetModal(assetsData.find(a => a.category === 'real_estate' && a.monthlyRent > 0).id); closeAssetModal();
      openAddAssetModal('real_estate'); out.nuevo = [modalAssetUseType.value, Number(modalAssetRent.value)]; closeAssetModal();
      openAddAssetModal('cash'); modalAssetName.value = 'Cuenta nueva'; modalAssetValue.value = 100; modalAssetName.form.requestSubmit();
      out.cuenta = assetsData.find(a => a.name === 'Cuenta nueva').capitalReturnPct;

      // Restaurar el ejemplo conserva el oro del día.
      restoreSampleData(); out.oro = [Number(goldPricePerGramParam.value), DEFAULT_GOLD_EUR_PER_GRAM];

      // Venta programada de un inmueble que se borra.
      const casa = assetsData.find(a => a.category === 'real_estate'); casa.name = 'Piso <i>A</i>';
      realEstateEvents.push({ id: 'v', type: 'sell', assetId: casa.id, year: START_YEAR + 9 }); runSimulation();
      return out;
    });
    assert(r.mal === 74 && r.bien === 55, `edad mal tecleada: el retiro pasa por ${r.mal} y acaba en ${r.bien}`);
    assert(r.contado.join() === r.entero.join(), 'una compra al contado con el 20 % de entrada no cuesta lo mismo que con el 100 %');
    assert(r.nuevo.join() === 'habitual,0' && r.cuenta === 0, `fichas nuevas: ${r.nuevo} · cuenta al ${r.cuenta} %`);
    near(r.oro[0], r.oro[1], 0.01, 'el oro tras restaurar el ejemplo');
    await page.evaluate(() => safeAgesIdle());
    await capturePdf(page);
    const pdf = async () => { await page.evaluate(() => pedirInforme()); return page.evaluate(() => window.__pdf); };
    assert((await pdf()).includes('(Venta):</b> Piso &lt;i&gt;A'), 'el nombre del inmueble entra sin escapar en el informe');
    const huerfanas = await page.evaluate(async () => { deleteRealEstateItem(assetsData.find(a => a.category === 'real_estate').id); await safeAgesIdle(); return realEstateEvents.length; });
    assert(huerfanas === 0 && !/undefined|HITOS INMOB/.test(await pdf()), 'la venta de un inmueble borrado sigue ahí');

    // Un cambio justo antes de recargar no se pierde.
    await page.evaluate(() => { const el = document.getElementById('inflationParam'); el.value = 3.3; runSimulationDebounced(); });
    await page.reload(); await page.waitForFunction(() => typeof runSimulation === 'function' && document.getElementById('inflationParam'));
    const inf = await page.evaluate(() => Number(document.getElementById('inflationParam').value));
    assert(inf === 3.3, `lo escrito justo antes de recargar se pierde: ${inf}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return `aplica ${propuesta.p1}/${propuesta.p2} · al contado se paga entera · guarda al salir`;
  } finally { await browser.close(); }
}
