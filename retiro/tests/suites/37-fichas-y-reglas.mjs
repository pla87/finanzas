// Lo que cambió con la revisión de las fichas: adónde va el ahorro de cada empleo (plan primero, seguro
// después), los rendimientos propios de un inmueble, el selector de mes, arrastrar para reordenar, el
// nombre junto a P1/P2, el impuesto de la indemnización y la base de la pensión de quien se retira joven.
export default async function ({ open, assert, near }) {
  const { browser, page, errors } = await open();
  page.setDefaultTimeout(8000); // aquí se pulsa y se escribe: si algo no está, que falle ya
  try {
    await page.evaluate(() => { document.getElementById('welcomeModal').classList.add('hidden'); }); // la bienvenida taparía las fichas
    const r = await page.evaluate(() => {
      const out = {};
      const pens = [
        { id: 'plan', category: 'pensions', owner: 'p1' }, { id: 'seg', category: 'pensionIns', owner: 'p1' }
      ];
      const st = { compPensionPct: 6, empPensionPct: 12, pensionPlanEnabled: true, planTargetAssetId: 'plan', targetAssetId: 'plan' };
      out.reparto = splitRetirementSaving(st, 100000, 1, 150000, pens, 1);
      out.sinEmpresa = splitRetirementSaving({ ...st, compPensionPct: 0 }, 100000, 1, 150000, pens, 1);
      // Con poca aportación de la empresa y sueldo bajo, el empleado puede poner 2,5 veces más.
      out.pequeno = splitRetirementSaving({ ...st, compPensionPct: 1, empPensionPct: 20 }, 30000, 1, 30000, pens, 1);

      // Indemnización: 14 años, 40 días pactados. Exento lo que marca la ley (33 días), y 30 % de reducción.
      out.exenta = taxableSeverance(33 * 10 * 100, 100, 10, 2028);
      out.demas = taxableSeverance(40 * 10 * 100, 100, 10, 2028);
      out.grande = taxableSeverance(340000, 1000, 14, 2028);
      out.enorme = taxableSeverance(1200000, 5000, 14, 2028);
      out.antigua = taxableSeverance(45 * 10 * 100, 100, 20, 2015);

      // Pensión: el mismo empleo, retirándose a los 45 o a los 67.
      const edad = careers[1].age;
      careers[1].cotizados = Math.max(0, edad - 24);
      careers[1].stages = [{ type: 'employed', company: 'E', years: 40, salary: 40000, endType: 'voluntary', salaryIncCoupled: true }];
      out.joven = pensionBaseDetails(1, 45, 67); out.mayor = pensionBaseDetails(1, 67, 67);
      out.min = BASE_MIN_COTIZACION_ANUAL; out.edad = edad;
      careers[1].stages[0].type = 'freelance';
      out.autonomo = pensionBaseDetails(1, 45, 67).base;
      out.escala = [15, 16, 36, 37].map(y => calculatePublicPensionDetails(y, 30000).coveragePct);
      careers[1].stages[0].type = 'employed';

      // El plan se marca solo con el primero que tenga, y sin empresa la casilla desaparece.
      assetsData.push({ id: 'pl1', name: 'Plan de empleo X', category: 'pensions', owner: 'p1', currency: 'EUR', value: 0, capitalReturnPct: 4 });
      document.getElementById('p1_name').value = 'Ana <b>'; careers[1].stages[0].compPensionPct = 5;
      runSimulation();
      const col = () => document.querySelector('[data-stage-card="1-0"]'), ahorro = () => col().querySelector('[data-group="ahorro"]'), destino = (q) => col().querySelector('[data-group="destino"] ' + q);
      out.casilla = !!destino('input[type=checkbox]');
      out.primero = [...ahorro().querySelectorAll('label')].slice(0, 2).map(l => l.innerText.trim());
      updateStage(1, 0, 'pensionPlanEnabled', true);
      out.planPuesto = assetsData.some(a => a.id === careers[1].stages[0].planTargetAssetId && a.category === 'pensions');
      out.resumen = destino('[data-saving=resumen]').innerText;
      updateStage(1, 0, 'compPensionPct', 0);
      out.casillaSinEmpresa = !!destino('input[type=checkbox]');
      out.etiqueta = document.querySelector('[data-ages-tag]').innerText;

      // Totales de deudas y gastos en el desglose.
      const tip = [...document.querySelectorAll('#cashflowTableBody td')].map(td => td.title).find(t => /RESUMEN TOTAL DE SALIDAS/.test(t));
      const n = (re) => Number((tip.match(re) || [])[1]?.replace(/\./g, ''));
      out.salidas = [n(/Total deudas: -([\d.]+)/), n(/Total gastos: -([\d.]+)/), n(/Total Salidas del Ejercicio: -([\d.]+)/)];

      // Un coste en pesos que llegó como si fueran euros.
      const s = JSON.parse(JSON.stringify(buildStateObject()));
      s.assetsData.push({ id: 'php1', name: 'Suelo', category: 'real_estate', owner: 'p1', currency: 'PHP', value: 6800000, purchasePrice: 5100000, useType: 'land' });
      s.assetsData.push({ id: 'php2', name: 'Suelo 2', category: 'real_estate', owner: 'p1', currency: 'PHP', value: 6800000, purchasePrice: 3400000, acquisitionCost: 3400000, useType: 'land' });
      applyStateObject(s); runSimulation();
      const coste = (id) => realEstateAcquisitionCost(assetsData.find(a => a.id === id));
      out.php = [coste('php1') / toEUR(5100000, 'PHP'), coste('php2') / toEUR(3400000, 'PHP')];
      return out;
    });
    const p = r.reparto;
    near(p.companyPlan, 6000, 1e-6, 'la empresa llena primero el plan');
    near(p.workerPlan, 2500, 1e-6, 'el empleado completa hasta 8.500 €');
    near(p.workerIns, 9500, 1e-6, 'el resto, al seguro');
    assert(p.insId === '', 'un plan no vale como seguro de destino');
    assert(r.sinEmpresa.planId === '' && r.sinEmpresa.workerIns === 12000, 'sin aportación de la empresa no hay plan de empleo');
    near(r.pequeno.workerPlan, 750, 1e-6, 'con 300 € de la empresa, el empleado pone 750 € en el plan (×2,5)');
    near(r.exenta, 0, 1e-6, 'lo que marca la ley está exento');
    near(r.demas, 7 * 10 * 100 * 0.7, 1e-6, 'los días pactados de más tributan, reducidos un 30 %');
    near(r.grande, 160000 * 0.7, 1e-6, 'por encima de 180.000 € tributa el 70 %');
    near(r.enorme, 1020000, 1e-6, 'por encima de un millón no hay reducción');
    near(r.antigua, 0, 1e-6, 'antes de febrero de 2012 son 45 días por año');
    near(r.mayor.base, 40000, 1e-6, 'quien trabaja hasta el final cotiza toda la ventana');
    near(r.mayor.gapYears, 0, 1e-9, 'sin lagunas');
    // 29 años hasta los 67: de los 38 a los 45 trabajados, 4 a la mínima y el resto a la mitad; quedan 27.
    near(r.joven.base, (7 * 40000 + 4 * r.min + 16 * r.min / 2) / 27, 1, 'base de quien se retira a los 45');
    assert(r.joven.recentYears === 0, `cotizados en los 15 últimos: ${r.joven.recentYears}`);
    near(r.autonomo, 7 * 1437.91 * 12 / 27, 1, 'las lagunas de un autónomo cuentan cero');
    near(r.escala[0], 50, 1e-9, '15 años, 50 %'); near(r.escala[1], 52.28, 1e-9, '16 años');
    assert(r.escala[2] < 100 && Math.abs(r.escala[3] - 100) < 1e-9, `100 % con 37 años: ${r.escala}`);
    assert(r.casilla && !r.casillaSinEmpresa, 'la casilla del plan solo existe si la empresa aporta');
    assert(/^Empresa/.test(r.primero[0]) && /^Empleado/.test(r.primero[1]), `primero la empresa: ${r.primero}`);
    assert(r.planPuesto, 'al marcar la casilla se elige un plan');
    assert(/2\.000\s€.*al plan/.test(r.resumen), `resumen en euros: ${r.resumen}`);
    assert(/^P1 \(Ana <b>\)/.test(r.etiqueta), `P1 con su nombre, escapado: ${r.etiqueta}`);
    assert(r.salidas.every(Number.isFinite), `faltan los totales: ${r.salidas}`);
    near(r.salidas[0] + r.salidas[1], r.salidas[2], 2, 'deudas + gastos = salidas');
    near(r.php[0], 1, 1e-3, 'el 75 % propuesto pasa a euros'); near(r.php[1], 1, 1e-3, 'el coste de un Balance antiguo pasa a euros');

    // La ficha del inmueble, con el teclado como la usa una persona.
    const id = await page.evaluate(() => {
      assetsData.push({ id: 'viv', name: 'Garaje', category: 'real_estate', owner: 'p1', currency: 'EUR', value: 50000, purchasePrice: 40000, useType: 'vacant', monthlyRent: 0, cashReturnPct: 0, capitalReturnPct: 2 });
      runSimulation(); editAssetModal('viv'); return 'viv';
    });
    const est = page.locator('#modalAssetCashReturnCoupled');
    if (await est.isChecked()) await est.uncheck();
    await page.fill('#modalAssetCashReturn', '4');
    await page.evaluate(() => document.getElementById("modalAssetCashReturn").form?.requestSubmit());
    const guardado = await page.evaluate((x) => assetsData.find(a => a.id === x).cashReturnPct, id);
    assert(guardado === 4, `el rendimiento propio del inmueble no se guarda: ${guardado}`);
    await page.evaluate(() => editAssetModal('viv'));
    assert(await page.inputValue('#modalAssetCashReturn') === '4', 'al reabrir la ficha se pierde el rendimiento');
    await page.selectOption('#modalAssetUseType', 'rented');
    await page.fill('#modalAssetRent', '500'); await page.fill('#modalAssetOpexPct', '20');
    const calc = await page.evaluate(() => ({ v: document.getElementById("modalAssetCashReturn").value, c: document.getElementById('modalAssetCashReturnCoupled').checked }));
    near(Number(calc.v), 500 * 12 * 0.8 / 50000 * 100, 0.01, 'renta y gastos calculan el rendimiento');
    assert(calc.c === false, 'el automático se quita');
    await page.evaluate(() => document.querySelectorAll('[id$="Modal"]').forEach(m => m.classList.add('hidden')));

    // Selector de mes: en castellano, y Escape cierra el panel sin cerrar la ficha.
    const deuda = await page.evaluate(() => { const l = liabilitiesData.find(x => x.subcategory === 'mortgages'); l.startDate = '2021-05'; editDebtModal(l.id); return l.id; });
    assert(/^mayo de 2021/.test(await page.innerText('#modalDebtStartBtn')), 'la fecha no sale en castellano');
    await page.click('#modalDebtStartBtn'); await page.keyboard.press('Escape');
    assert(await page.isHidden('.mes-panel') && await page.isVisible('#modalDebtStartBtn'), 'Escape cierra el panel y no la ficha');
    await page.click('#modalDebtStartBtn'); await page.click('.mes-panel [data-paso="-1"]'); await page.click('.mes-panel [data-elige="3"]');
    assert(await page.inputValue('#modalDebtStart') === '2020-03', 'elegir mes y año');
    await page.evaluate(() => document.querySelectorAll('[id$="Modal"]').forEach(m => m.classList.add('hidden')));
    assert(deuda, 'sin hipoteca de ejemplo');

    // Reordenar: arrastrando, con el teclado y cancelando con Escape.
    await page.evaluate(() => { switchTab('balanceInitTab', document.querySelector('[onclick*="balanceInitTab"]')); });
    const orden = () => page.evaluate(() => assetsData.filter(a => a.category === 'real_estate').map(a => a.id).join());
    const antes = (await orden()).split(',');
    const asa = page.locator('[data-lista="assets:real_estate"] [data-asa]');
    await asa.first().scrollIntoViewIfNeeded();
    const tirar = async () => {
      const a = await asa.nth(0).boundingBox(), b = await asa.nth(1).boundingBox();
      await page.mouse.move(a.x + 5, a.y + 5); await page.mouse.down(); await page.mouse.move(a.x + 5, b.y + b.height + 2, { steps: 5 });
    };
    await tirar(); await page.keyboard.press('Escape'); await page.mouse.up();
    assert(await orden() === antes.join(), 'Escape no cancela el arrastre');
    await tirar(); await page.mouse.up();
    const movido = (await orden()).split(',');
    assert(movido[1] === antes[0] && movido[0] === antes[1], `arrastrar no reordena: ${antes} → ${movido}`);
    await asa.nth(1).focus(); await page.keyboard.press('ArrowUp');
    assert(await orden() === antes.join(), 'la flecha arriba no sube la fila');
    assert(errors.filter(e => !/ERR_FAILED/.test(e)).length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'plan 8.500 € y resto al seguro · inmueble con rendimiento propio · mes en castellano · arrastrar y flechas · indemnización y pensión según ley';
  } finally { await browser.close(); }
}
