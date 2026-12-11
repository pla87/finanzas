// Valores imposibles. Misma regla que Balance: los importes no admiten negativos, los porcentajes
// sí donde tiene sentido, y cada parámetro tiene su rango. Lo que fija esta suite:
//  - al IMPORTAR (fichero o autoguardado) cada valor fuera de rango se corrige antes de aplicarlo y
//    el usuario recibe UN solo aviso en castellano que dice qué se ha cambiado; un fichero sano no
//    avisa de nada;
//  - al TECLEAR, el campo se corrige al salir de él (y los negativos de un campo con mínimo 0 se
//    cortan al instante): un -500 en «Comida» SUMABA 500 € al mes al patrimonio;
//  - lo que Balance puede producir y antes se recortaba en silencio (inflación 10 -> 5, bolsa 15 ->
//    11, dividendo 12 -> 6) ahora cabe: los deslizadores son más anchos, y lo que aún se recorta se
//    avisa;
//  - la aportación a planes de pensiones se limita al máximo legal (1.500 €) también en el campo,
//    que antes enseñaba 3000 mientras el motor usaba 1500;
//  - una fecha de deuda «basura» ya no da NaN en todo el cuadro de amortización.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near, esperaDialogo }) {
  const dialogos = [];
  const { browser, page, errors } = await open({ onDialog: async (d) => { dialogos.push(d.message()); await d.accept(); } });
  try {
    await instalaPlanMinimo(page);

    // ---- Un fichero sano no avisa de nada ----
    const sano = await page.evaluate(() => cargaPlan(planMinimo({ partner: false, macro: { bufferMonths: '6' } })).aviso);
    assert(sano === '', 'un fichero sano no debe llevar aviso de correcciones: «' + sano + '»');
    const ejemplo = await page.evaluate(() => applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA))));
    assert(!/fuera de rango/.test(ejemplo), 'los datos de ejemplo no se corrigen: «' + ejemplo + '»');

    // ---- Importación: cada caso se aplica y se mide lo que queda en el estado exportado ----
    const casos = [
      ['gasto de comida -500', f => { f.familyExpenses.food = -500; }, s => s.familyExpenses.food === 0],
      ['vacaciones -9999', f => { f.familyExpenses.vacations = -9999; }, s => s.familyExpenses.vacations === 0],
      ['activo con valor -50000', f => { f.assetsData[0].value = -50000; }, s => s.assetsData[0].value === 0],
      ['rentabilidad -200 %', f => { f.assetsData[0].capitalReturnPct = -200; }, s => s.assetsData[0].capitalReturnPct === -100],
      ['sueldo negativo', f => { f.careers['1'].stages[0].salary = -30000; }, s => s.careers['1'].stages[0].salary === 0],
      ['años de etapa -3', f => { f.careers['1'].stages[0].years = -3; }, s => s.careers['1'].stages[0].years === 0.25],
      ['cotizados -4', f => { f.careers['1'].cotizados = -4; }, s => s.careers['1'].cotizados === 0],
      ['cotizados 999', f => { f.careers['1'].cotizados = 999; }, s => s.careers['1'].cotizados <= 24],
      ['edad 5', f => { f.careers['1'].age = 5; }, s => s.careers['1'].age === 16],
      ['edad 150', f => { f.careers['1'].age = 150; }, s => s.careers['1'].age === 100],
      ['meses de paro 99', f => { f.careers['1'].paroInitMonths = 99; }, s => s.careers['1'].paroInitMonths === 24],
      ['meses de paro -5', f => { f.careers['1'].paroInitMonths = -5; }, s => s.careers['1'].paroInitMonths === 0],
      ['deuda con capital negativo', f => { f.liabilitiesData = [{ id: 'l1', name: 'D', propertyLink: '', currency: 'EUR', subcategory: 'personal_loans', initialPrincipal: -1000, startDate: '2026-12', durationMonths: 60, interestRatePct: 5, monthlyPayment: 0 }]; }, s => s.liabilitiesData[0].initialPrincipal === 0],
      ['deuda al -5 %', f => { f.liabilitiesData = [{ id: 'l1', name: 'D', propertyLink: '', currency: 'EUR', subcategory: 'personal_loans', initialPrincipal: 10000, startDate: '2026-12', durationMonths: 60, interestRatePct: -5, monthlyPayment: 0 }]; }, s => s.liabilitiesData[0].interestRatePct === 0],
      ['deuda al 400 %', f => { f.liabilitiesData = [{ id: 'l1', name: 'D', propertyLink: '', currency: 'EUR', subcategory: 'personal_loans', initialPrincipal: 10000, startDate: '2026-12', durationMonths: 60, interestRatePct: 400, monthlyPayment: 0 }]; }, s => s.liabilitiesData[0].interestRatePct === 100],
      ['deuda con fecha «basura»', f => { f.liabilitiesData = [{ id: 'l1', name: 'D', propertyLink: '', currency: 'EUR', subcategory: 'mortgages', initialPrincipal: 10000, startDate: 'basura', durationMonths: 60, interestRatePct: 3, monthlyPayment: 0 }]; }, s => /^\d{4}-\d{2}$/.test(s.liabilitiesData[0].startDate)],
      ['hijos de -3 y 99 años', f => { f.hasPartner = true; f.childrenAges = [-3, 99]; f.familyMembers = 4; }, s => s.childrenAges[0] === 0 && s.childrenAges[1] <= 35],
      ['aportación a planes de pensiones 3000', f => { f.macro.ppContribution = '3000'; }, s => Number(s.macro.ppContribution) === 1500],
      ['otro: cuidados de mayores -100', f => { f.macro.elderCareMonthly = '-100'; }, s => Number(s.macro.elderCareMonthly) === 0],
      ['gasto del hogar -50 en la renta imputada', f => { f.familyExpenses.rent_imputed = -50; }, s => s.familyExpenses.rent_imputed === 0],
      ['bolsa -5 %', f => { f.macro.stockGrowth = '-5'; }, s => Number(s.macro.stockGrowth) === 0],
      ['inflación 25 %', f => { f.macro.inflation = '25'; }, s => Number(s.macro.inflation) === 15],
      ['cambio de gastos +80 %', f => { f.macro.expenseChange = 80; }, s => Number(s.macro.expenseChange) === 50],
      ['edad legal de jubilación 60', f => { f.macro.legalPensionAge = 60; }, s => Number(s.macro.legalPensionAge) === 63],
      ['emancipación a los 5 años', f => { f.macro.childrenEmancipationAge = '5'; }, s => Number(s.macro.childrenEmancipationAge) === 16],
      ['colchón de 40 meses', f => { f.macro.bufferMonths = '40'; }, s => Number(s.macro.bufferMonths) === 6],
    ];
    for (const [nombre, muta, ok] of casos) {
      const r = await page.evaluate(([muta]) => {
        const f = planMinimo({ partner: false, macro: { bufferMonths: '6' } });
        new Function('f', muta)(f);
        let ex = null, aviso = '';
        try { aviso = cargaPlan(f).aviso; } catch (e) { ex = String(e.message || e); }
        const s = buildStateObject();
        const txt = document.body.innerText;
        const ys = Object.keys(annualReportsData);
        let noFinitos = 0; Object.values(annualReportsData).forEach(r => Object.values(r).forEach(x => { if (typeof x === 'number' && !Number.isFinite(x)) noFinitos++; }));
        return { ex, aviso, s, nan: /NaN|Infinity/.test(txt), filas: ys.length, noFinitos };
      }, [muta.toString().replace(/^f => \{?|\}?$/g, '').replace(/^\{|\}$/g, '')]);
      assert(r.ex === null, `${nombre}: lanzó ${r.ex}`);
      assert(r.aviso.includes('fuera de rango'), `${nombre}: no hay aviso de corrección («${r.aviso.slice(0, 60)}»)`);
      assert(ok(r.s), `${nombre}: el valor no quedó corregido`);
      assert(r.filas > 0 && r.noFinitos === 0 && !r.nan, `${nombre}: la proyección tiene NaN/Infinity (${r.noFinitos} números, texto NaN ${r.nan})`);
    }

    // ---- El aviso es UNO solo y lista todo lo que se tocó ----
    const aviso = await page.evaluate(() => {
      const f = planMinimo({ partner: false, macro: { bufferMonths: '6' } });
      f.familyExpenses.food = -500; f.careers['1'].age = 5; f.macro.ppContribution = '3000';
      return cargaPlan(f).aviso;
    });
    assert((aviso.match(/fuera de rango/g) || []).length === 1, 'un solo aviso de correcciones');
    assert(/comida/.test(aviso) && /edad/.test(aviso) && /pensiones/.test(aviso) && /3000 → 1500|3000 → 1500/.test(aviso), 'el aviso nombra cada valor corregido: ' + aviso);

    // ---- Por la vía real de importación (botón de cargar fichero) el aviso llega al usuario ----
    {
      const f = await page.evaluate(() => { const f = planMinimo({ partner: false, macro: { bufferMonths: '6' } }); f.familyExpenses.food = -500; return f; });
      dialogos.length = 0;
      await page.setInputFiles('#fullBackupInput', { name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(f)) });
      await esperaDialogo(page, dialogos);
      assert(/cargado correctamente/.test(dialogos[0]) && /fuera de rango/.test(dialogos[0]) && /comida/i.test(dialogos[0]), 'el diálogo de importación lleva el aviso: ' + dialogos[0]);
    }

    // ---- Lo que Balance puede producir ya no se recorta en silencio ----
    {
      const r = await page.evaluate(() => {
        const out = {};
        const probar = (k, v) => {
          const f = planMinimo({ partner: false, macro: { bufferMonths: '6', [k]: v } });
          const aviso = cargaPlan(f).aviso;
          out[k + '=' + v] = { vuelve: buildStateObject().macro[k], avisa: /fuera de rango/.test(aviso) };
        };
        probar('inflation', '10'); probar('stockGrowth', '15'); probar('divYield', '12');
        probar('stockGrowth', '25'); probar('inflation', '40'); probar('cashYield', '-2');
        return out;
      });
      for (const [k, v] of [['inflation=10', '10'], ['stockGrowth=15', '15']]) assert(String(r[k].vuelve) === v && !r[k].avisa, `${k} debe entrar tal cual y sin aviso: ${JSON.stringify(r[k])}`);
      // dividendo 12 > crecimiento 6 (el del plan mínimo): se recorta y se avisa; con crecimiento 25 > 20 se recorta y se avisa
      assert(r['divYield=12'].avisa && Number(r['divYield=12'].vuelve) === 6, 'dividendo mayor que el crecimiento: ' + JSON.stringify(r['divYield=12']));
      assert(r['stockGrowth=25'].avisa && Number(r['stockGrowth=25'].vuelve) === 20, 'bolsa 25 % se recorta a 20 y se avisa');
      assert(r['inflation=40'].avisa && Number(r['inflation=40'].vuelve) === 15, 'inflación 40 % se recorta a 15 y se avisa');
      assert(r['cashYield=-2'].avisa && Number(r['cashYield=-2'].vuelve) === 0, 'liquidez al -2 % se recorta a 0 y se avisa');
    }

    // ---- Deslizadores: el rango del control contiene lo que se importa ----
    {
      const r = await page.evaluate(() => {
        const rango = (id) => { const e = document.getElementById(id); return [parseFloat(e.min), parseFloat(e.max)]; };
        return Object.fromEntries(['stockGrowthParam', 'divYieldParam', 'inflationParam', 'cashYieldParam', 'bondYieldParam', 'propertyInflationParam', 'pensionGrowthParam'].map(id => [id, rango(id)]));
      });
      assert(r.inflationParam[1] >= 15 && r.inflationParam[0] <= -2, 'inflación -2..15: ' + r.inflationParam);
      assert(r.stockGrowthParam[1] >= 20 && r.stockGrowthParam[0] <= 0, 'bolsa 0..20: ' + r.stockGrowthParam);
      assert(r.cashYieldParam[1] >= 10 && r.bondYieldParam[1] >= 20, 'liquidez y renta fija ensanchadas');
    }

    // ---- Teclear: el campo se corrige ----
    {
      const tecleos = [
        ['exp_food', '-500', 0], ['exp_vacations', '-9999', 0], ['exp_rent_imputed', '-3000', 0], ['exp_elderCareMonthly', '-1000', 0],
        ['param_reMaint', '-5', 0], ['param_reOpex', '-50', 0], ['param_reDeduction', '250', 100],
        ['param_ppContribution', '-300', 0], ['param_ppContribution', '99999', 1500],
        ['p1_age', '5', 16], ['p1_age', '150', 100], ['p1_paro_init', '99', 24],
        ['exp_childrenEmancipationAge', '3', 16], ['exp_elderCareAge', '10', 60], ['goldPricePerGramParam', '-50', 0],
        ['legalPensionAgeParam', '20', 63], ['robHorizonInput', '500', 100]
      ];
      for (const [id, valor, esperado] of tecleos) {
        const r = await page.evaluate(([id, valor]) => {
          const el = document.getElementById(id); const orig = el.value;
          el.value = valor; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
          const quedo = el.value; el.value = orig; el.dispatchEvent(new Event('change', { bubbles: true })); return quedo;
        }, [id, valor]);
        assert(Number(r) === esperado, `teclear ${valor} en ${id}: quedó «${r}», esperado ${esperado}`);
      }
      // Años cotizados: no más de los que van desde los 16.
      const cot = await page.evaluate(() => { const a = document.getElementById('p1_age').value; const el = document.getElementById('p1_cotizados'); const o = el.value; el.value = '999'; el.dispatchEvent(new Event('change', { bubbles: true })); const v = Number(el.value); el.value = o; el.dispatchEvent(new Event('change', { bubbles: true })); return { v, a: Number(a) }; });
      assert(cot.v <= cot.a - 16, `cotizados ${cot.v} con ${cot.a} años`);
      // Un negativo no llega a sumarse al patrimonio: el motor ve exactamente lo mismo que con 0.
      const efecto = await page.evaluate(() => {
        const el = document.getElementById('exp_food'); const o = el.value;
        const fijar = (v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); runSimulation(); return Object.values(annualReportsData)[3].livingExpenses; };
        const cero = fijar('0'), negativo = fijar('-500'), normal = fijar('500');
        fijar(o);
        return { cero, negativo, normal };
      });
      near(efecto.negativo, efecto.cero, 0.01, 'un gasto de comida de -500 debe valer lo mismo que 0');
      assert(efecto.normal > efecto.cero + 1000, `500 € al mes de comida sí cuentan: ${JSON.stringify(efecto)}`);
    }

    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return `${casos.length} valores imposibles importados y corregidos con un solo aviso · ${17} campos corregidos al teclear · deslizadores más anchos`;
  } finally { await browser.close(); }
}
