// Vender un piso: la ficha enseña todo lo que resta, da el mismo valor y la misma hipoteca que la proyección, y no
// ofrece pisos que no están en el plan. Y Robustez dice el año de retiro de cada uno.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      const num = (t) => parseInt(t.replace(/−/g, '-').match(/-?[\d.]+/)[0].replace(/\./g, ''), 10);
      const piso = (id, owner) => ({ id, name: id, category: 'real_estate', owner, currency: 'EUR', value: 300000, purchasePrice: 150000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 2, capitalReturnCoupled: true, useType: 'vacant', monthlyRent: 0, hasMaint: false });
      const caja = { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0 };
      const hipoteca = { id: 'h', name: 'H', subcategory: 'mortgages', propertyLink: 'mio', currency: 'EUR', initialPrincipal: 100000, startDate: CURRENT_START_DATE, durationMonths: 240, interestRatePct: 2, monthlyPayment: 0 };
      cargaPlan(planMinimo({ assets: [caja, piso('mio', 'p1'), piso('ajeno', 'p2')], liabs: [hipoteca] }));
      const y = START_YEAR + 5;
      openReEventModal(y); populateReSellSelect(y);
      const sel = document.getElementById('reSellAssetSelect'), out = { lista: [...sel.options].map(o => o.value).filter(Boolean) };
      sel.value = 'mio'; updateReSellPreviewDetails();
      out.ficha = ['lblSellValEst', 'lblSellMortCancelEst', 'lblSellCostEst', 'lblSellTaxEst', 'lblSellNetLiquidityEst'].map(i => num(document.getElementById(i).innerText));
      saveReSellEvent({ preventDefault() {} });
      const fila = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => parseInt(t.cells[0].innerText, 10) === y);
      out.globo = fila.querySelector('span[title^="Venta: "]').title.split('\n').map(l => num(l.split(':')[1]));
      cargaPlan(planMinimo({ partner: true, age1: 40, age2: 37, ret1: 50, ret2: 50 })); switchTab('robustnessTab'); renderRobustnessTab();
      out.rob = document.getElementById('robPlanLabel').innerText; out.Y = START_YEAR;
      return out;
    });
    assert(r.lista.join() === 'mio', `solo se ofrecen pisos del plan: ${r.lista}`);
    near(r.ficha[0] + r.ficha[1] + r.ficha[2] + r.ficha[3], r.ficha[4], 3, 'la ficha suma');
    near(r.ficha[2], -0.03 * r.ficha[0], 1, 'los gastos de venta son el 3 %');
    near(r.globo[0] + r.globo[1] + r.globo[2] + r.globo[3], r.globo[4], 3, 'el globo de la venta suma');
    near(r.globo[0], r.ficha[0], 1, 'mismo valor que la proyección'); near(r.globo[2], r.ficha[1], 1, 'misma hipoteca cancelada');
    assert(r.rob.includes(`50 (${r.Y + 10})`) && r.rob.includes(`50 (${r.Y + 13})`), 'Robustez dice el año de cada uno: ' + r.rob);
    assert(errors.length === 0, 'errores de página: ' + errors.join(' | '));
    return 'la ficha de venta suma y coincide con la proyección; Robustez dice el retiro de cada uno';
  } finally { await browser.close(); }
}
