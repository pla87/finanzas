// Plan mínimo para las suites 33-36, que miden una sola cosa cada vez y necesitan que nada más se
// mueva: sin deudas ni inmuebles, una caja al 0 %, inflación y rentabilidades en cifras redondas y
// el excedente a caja. Parte de SAMPLE_DATA para que el fichero tenga la forma completa (todos los
// campos que luego lee applyStateObject) y sólo cambia lo que importa.
//
// Se instala en la página como `planMinimo(opciones)` y `cargaPlan(fichero)` (que lo aplica por la
// vía real de importación, simula y devuelve el aviso y la proyección año a año).
export async function instalaPlanMinimo(page) {
  await page.evaluate(() => {
    window.planMinimo = (o = {}) => {
      const f = JSON.parse(JSON.stringify(SAMPLE_DATA));
      f.hasPartner = !!o.partner;
      f.childrenAges = o.kids || [];
      f.familyMembers = (f.hasPartner ? 2 : 1) + f.childrenAges.length;
      f.assetsData = o.assets || [{ id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: o.cash ?? 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 }];
      f.liabilitiesData = o.liabs || [];
      f.realEstateEvents = o.ree || [];
      f.chattelEvents = [];
      f.otherPensions = o.otherPensions || [];
      f.customYearlyRouting = {};
      const etapa = (s) => ({ type: 'employed', company: 'X', years: 40, salary: s, rsus: 0, salaryInc: 0, salaryIncCoupled: false, benefits: 0, otherKind: 0, tenureBefore: 3, layoffDays: 20, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'voluntary', ...(o.stage || {}) });
      f.careers['1'].age = o.age1 ?? 40; f.careers['1'].cotizados = 15; f.careers['1'].paroInitMonths = 0; f.careers['1'].stages = [etapa(o.s1 ?? 40000)];
      f.careers['2'].age = o.age2 ?? 40; f.careers['2'].cotizados = 15; f.careers['2'].paroInitMonths = 0; f.careers['2'].stages = [etapa(o.s2 ?? 30000)];
      Object.assign(f.macro, {
        inflation: '2', stockGrowth: '6', cashYield: '0', divYield: '0', ccaa: o.ccaa || 'madrid', surplusDest: 'cash', deficitDest: 'cash',
        retireAgeP1: String(o.ret1 ?? 65), retireAgeP2: String(o.ret2 ?? 65), ppContribution: '0', bufferMonths: '0',
        propertyInflationCoupled: true, rentInflationCoupled: true, pensionGrowthCoupled: true, expenseChange: 0
      }, o.macro || {});
      return f;
    };
    window.cargaPlan = (f) => {
      const aviso = applyStateObject(JSON.parse(JSON.stringify(f)));
      runSimulation();
      const anios = Object.keys(annualReportsData).map(Number).sort((a, b) => a - b);
      return { aviso, anios, proj: anios.map(y => ({ y, ...annualReportsData[y] })) };
    };
  });
}
