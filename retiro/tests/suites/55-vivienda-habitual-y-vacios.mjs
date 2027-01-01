// Vender la vivienda habitual y tener un piso vacío, contra la ley y con las cifras a mano.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const out = { dif: [] }, $ = (id) => document.getElementById(id);
      const dif = () => out.dif.push(Math.max(...evaluateRetirementSafety(Number($('retireAge').value), Number($('retireAgeP2').value), { collect: true }).series.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW))));

      // 1. Escala de 2027 sobre la mitad de lo que costaron todos los vacíos de cada uno.
      const v = (coste, owner) => ({ owner, purchasePrice: coste, value: coste, currency: 'EUR' });
      out.imp = [rentaImputada([v(200000, 'p1')], true), rentaImputada([v(200000, 'p1'), v(200000, 'p1')], true), rentaImputada([v(400000, 'joint')], true), rentaImputada([v(3000000, 'p1')], false)];

      // 2. En la proyección: un sueldo de 50.000 € y un piso vacío que costó 200.000 €. Un solar, nada.
      const casa = (o) => ({ id: 'p', name: 'Piso', category: 'real_estate', useType: 'habitual', owner: 'p1', currency: 'EUR', value: 300000, purchasePrice: 200000, monthlyRent: 0, hasMaint: false, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0, ...o });
      const caja = { id: 'c', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 };
      const irpf = (useType) => { cargaPlan(planMinimo({ s1: 50000, macro: { inflation: '0' }, assets: [caja, casa({ useType })] })); dif(); const c = document.getElementById('cashflowTableBody').rows[2].cells[6]; return [Number(c.innerText.replace(/[^\d]/g, '')), c.title]; };
      const vacio = irpf('vacant'), suelo = irpf('land');
      out.irpf = [vacio[0] - suelo[0], /Renta imputada por pisos vacíos: 1\.100/.test(vacio[1].replace(/\u00a0/g, ' ')), /Renta imputada/.test(suelo[1])];

      // 3. Ventas: el impuesto según la edad, la compra de otra y el uso.
      const y = START_YEAR + 5;
      const venta = (o = {}) => {
        const f = planMinimo({ partner: !!o.partner, age1: o.age1 || 40, age2: 40, assets: [{ ...caja, value: 400000 }, casa({ useType: o.uso || 'habitual', owner: o.owner || 'p1' })], macro: { inflation: '0' } });
        f.realEstateEvents = [{ id: 'v', type: 'sell', assetId: 'p', name: 'Piso', year: y }];
        if (o.compra) f.realEstateEvents.push({ id: 'b', type: 'buy', assetId: 'n', name: 'Otra', year: y + (o.cuando ?? 1), useType: o.usoCompra || 'habitual', owner: 'p1', priceTodayEUR: o.compra, rentTodayEUR: 0, opexPct: 0, downPct: 100, expPct: 0, hasMort: false, mortRate: 0, mortYears: 0 });
        cargaPlan({ ...f, realEstateEvents: f.realEstateEvents.slice(1) });
        openReEventModal(y); populateReSellSelect(y); $('reSellAssetSelect').value = 'p'; updateReSellPreviewDetails();
        const previa = Number($('lblSellTaxEst').innerText.replace(/[^\d]/g, ''));
        cargaPlan(f); dif();
        const cuota = annualReportsData[y].capTaxesPaid;
        out.previa = Math.max(out.previa || 0, Math.abs(previa - cuota));
        return cuota;
      };
      out.v = { normal: venta(), otroUso: venta({ uso: 'vacant', age1: 70 }), mayor: venta({ age1: 60 }), casi: venta({ age1: 59 }), entera: venta({ compra: 400000 }), media: venta({ compra: 145500 }), tarde: venta({ compra: 400000, cuando: 3 }), paraAlquilar: venta({ compra: 400000, usoCompra: 'vacant' }), pareja: venta({ partner: true, owner: 'joint', age1: 60 }) };
      return out;
    });
    near(r.imp[0][0], 1100, 0.01, 'un vacío que costó 200.000: 1,1 % de 100.000'); assert(r.imp[0][1] === 0, 'el de P1 no le suma a P2');
    near(r.imp[1][0], 1100 + 1500, 0.01, 'dos: el segundo entra en el tramo del 1,5 %');
    near(r.imp[2][0], 1100, 0.01, 'conjunto: cada uno, su mitad'); near(r.imp[2][1], 1100, 0.01, 'conjunto: cada uno, su mitad');
    near(r.imp[3][0], 1100 + 6000 + 10000 + 15000, 0.01, 'millón y medio de catastral: los cuatro tramos');
    // 50.000 de sueldo: los últimos 1.100 € tributan en Madrid al 18,5 % estatal más 17,4 % autonómico.
    near(r.irpf[0], 1100 * 0.359, 3, 'IRPF de la renta imputada'); assert(r.irpf[1] && !r.irpf[2], `el globo la nombra y el solar no imputa: ${r.irpf}`);
    // 300.000 − 9.000 de gastos − 200.000 − 20.000 de gastos de compra = 71.000 € de ganancia.
    const ahorro = (x) => Math.min(x, 6000) * 0.19 + Math.max(0, Math.min(x, 50000) - 6000) * 0.21 + Math.max(0, x - 50000) * 0.23;
    near(r.v.normal, ahorro(71000), 1, 'sin exención'); near(r.v.otroUso, ahorro(71000), 1, 'un piso vacío no se libra por la edad');
    near(r.v.mayor, 0, 0.01, 'con 65 cumplidos no tributa'); near(r.v.casi, ahorro(71000), 1, 'con 64 sí');
    near(r.v.entera, 0, 0.01, 'reinvertida entera'); near(r.v.media, ahorro(35500), 1, 'reinvertida la mitad de los 291.000 que se cobran');
    near(r.v.tarde, ahorro(71000), 1, 'a los tres años ya no'); near(r.v.paraAlquilar, ahorro(71000), 1, 'otra que no es la habitual, no');
    near(r.v.pareja, ahorro(35500), 1, 'conjunta: solo se libra quien tiene 65');
    assert(r.previa <= 1, `la vista previa dice lo mismo: ${r.previa}`);
    assert(r.dif.every(d => d < 2), `los dos motores: ${r.dif}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'renta imputada con la escala de 2027 y exención de la vivienda habitual por edad y por reinversión';
  } finally { await browser.close(); }
}
