// Impuesto sobre el patrimonio, grandes fortunas y tramos que suben con el IPC, contra cifras hechas a mano con la
// ley: la pantalla puede ser coherente consigo misma y estar equivocada.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = {}, $ = (id) => document.getElementById(id);
      const act = (category, v, o = {}) => ({ id: category, name: category, category, owner: 'p1', currency: 'EUR', value: v, acquisitionCost: v, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0, capitalReturnCoupled: false, cashReturnCoupled: false, ...o });
      const dif = () => Math.max(...evaluateRetirementSafety(Number($('retireAge').value), Number($('retireAgeP2').value), { collect: true }).series.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));
      const rica = { base: 1e6, cuota: 4e5 }, nada = { base: 0, cuota: 0 };
      const imp = (ccaa, bolsa, o = {}) => impuestoPatrimonio({ ccaa, inc: 1, saldos: { stocks: bolsa }, partes: {}, inmuebles: [], deudas: [], rentas: [rica, rica], ...o });

      hasPartner = false;
      out.madrid = imp('madrid', 5e6)[0];
      out.limite = imp('madrid', 5e6, { rentas: [nada, nada] })[0];
      out.medio = imp('madrid', 5e6, { rentas: [{ base: 100000, cuota: 45000 }, nada] })[0];
      out.cat = imp('catalunya', 1e6)[0];
      const casa = { inmuebles: [{ valor: 1e6, owner: 'p1', habitual: true }], deudas: [{ saldo: 5e5, owner: 'p1', habitual: true }] };
      out.casa = imp('catalunya', 1e6, casa)[0];
      out.doble = imp('catalunya', 2e6, { inc: 2, inmuebles: [{ valor: 2e6, owner: 'p1', habitual: true }], deudas: [{ saldo: 1e6, owner: 'p1', habitual: true }], rentas: [{ base: 2e6, cuota: 8e5 }, nada] })[0];
      hasPartner = true;
      out.pareja = imp('madrid', 7e6); out.uno = imp('madrid', 7e6, { partes: { stocks: 1 } });

      // Tramos: con todo un 50 % más caro, un 50 % más de sueldo paga un 50 % más, ni un euro de propina.
      out.tramo = [calculateIRPFTax(60000, 0, 'madrid', 0, 0, 0, 5550 * 1.5, 1.5), 1.5 * calculateIRPFTax(40000, 0, 'madrid', 0, 0, 0, 5550, 1)];
      out.ahorro = [calculateSavingsTax(90000, 0, 1.5), 1.5 * calculateSavingsTax(60000, 0, 1)];

      // En la proyección: se paga al año siguiente, y solo entonces.
      const quieto = { inflation: '0', stockGrowth: '0', taxesIndexed: true };
      const rico = { age1: 40, s1: 50000, macro: quieto, assets: [act('stocks', 6e6)] };
      cargaPlan(planMinimo(rico));
      out.paga = [0, 1, 2].map(k => annualReportsData[START_YEAR + k].wealthTax || 0); out.dif = [dif()];
      cargaPlan(planMinimo({ ...rico, partner: true, age2: 40, assets: [act('stocks', 6e6, { owner: 'joint' })] }));
      out.pagaPareja = annualReportsData[START_YEAR + 1].wealthTax || 0; out.dif.push(dif());
      cargaPlan(planMinimo({ ...rico, assets: [act('pensions', 6e6)] }));
      out.pagaPlan = annualReportsData[START_YEAR + 1].wealthTax || 0;
      cargaPlan(planMinimo({ ...rico, assets: [act('cash', 10000), act('real_estate', 9e6, { useType: 'vacant', purchasePrice: 1e6, acquisitionCost: undefined })] }));
      out.pagaPiso = annualReportsData[START_YEAR + 1].wealthTax || 0;

      // La casilla: guardada, releída y con efecto. Sin ella, la inflación sube el sueldo de tramo.
      const sube = (v) => { cargaPlan(planMinimo({ s1: 50000, stage: { salaryIncCoupled: true }, macro: { taxesIndexed: v } })); out.dif.push(dif()); return [$('taxesIndexedParam').checked, annualReportsData[START_YEAR + 20].endNW]; };
      out.con = sube(true); out.sin = sube(false); out.vacio = sube(undefined);
      // La cartera que crece con lo que ahorran los dos deja de ser de uno.
      cargaPlan(planMinimo({ partner: true, macro: { surplusDest: 'stocks' }, assets: [act('stocks', 1000, { owner: 'p1' })] })); out.dif.push(dif());
      return out;
    });
    const M = 1300000 * 0.017; // 5.000.000 − 700.000 = 4.300.000; los tres primeros millones, al 0 %.
    near(r.madrid, M, 0.01, 'grandes fortunas en Madrid');
    near(r.limite, M * 0.2, 0.01, 'sin renta se paga el 20 % de la cuota');
    near(r.medio, 60000 - 45000, 0.01, 'límite: IRPF más patrimonio, el 60 % de la base');
    const c1 = 167129.45 * 0.002, c2 = 167123.43 * 0.003;
    near(r.cat, c1 + c2 + 165747.12 * 0.005, 0.05, 'Cataluña, un millón con 500.000 de mínimo');
    // 2.000.000 − 500.000 de hipoteca − 300.000 exentos + 150.000 de hipoteca que no resta − 500.000 = 850.000.
    near(r.casa, c1 + c2 + 334246.87 * 0.005 + 181500.25 * 0.009, 0.05, 'vivienda habitual con hipoteca');
    near(r.doble, 2 * r.casa, 0.05, 'con los tramos al doble y todo al doble, el doble');
    assert(r.pareja[0] === 0 && r.pareja[1] === 0, `3,5 millones cada uno no pagan en Madrid: ${r.pareja}`);
    assert(r.uno[0] > 50000 && r.uno[1] === 0, `todo a nombre de uno sí: ${r.uno}`);
    near(r.tramo[0], r.tramo[1], 0.5, 'tramos de la base general'); near(r.ahorro[0], r.ahorro[1], 0.5, 'tramos del ahorro');
    assert(r.paga[0] === 0, `el primer año no hay cuota: ${r.paga}`);
    assert(r.paga[1] >= 2300000 * 0.017 * 0.2 && r.paga[1] < 2400000 * 0.017 * 0.2, `seis millones y sueldo de 50.000: el 20 % de la cuota, ${r.paga}`);
    assert(r.pagaPareja === 0 && r.pagaPlan === 0 && r.pagaPiso === 0, `a medias, en planes, o en un piso que costó un millón, nada: ${r.pagaPareja}, ${r.pagaPlan}, ${r.pagaPiso}`);
    assert(r.con[0] && !r.sin[0] && r.vacio[0], `la casilla se guarda y viene marcada: ${r.con[0]}, ${r.sin[0]}, ${r.vacio[0]}`);
    assert(r.con[1] > r.sin[1] + 5000, `sin actualizar los tramos se paga más: ${r.con[1]} y ${r.sin[1]}`);
    assert(r.dif.every(d => d < 2), `los dos motores: ${r.dif}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'cuotas a mano en Madrid y Cataluña, límite del 60 %, vivienda con hipoteca, reparto en pareja y tramos con el IPC';
  } finally { await browser.close(); }
}
