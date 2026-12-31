// La antigüedad previa solo existe en el primer empleo: a los demás aún no has llegado. Ni se pregunta
// ni cuenta, aunque un fichero antiguo la traiga puesta. Y la caja no rinde nada mientras no se diga:
// ni de fábrica, ni al abrir un fichero sin el dato; el 1,5 % que alguien guardó se respeta.
export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    const r = await page.evaluate(() => {
      const out = {};
      const campos = (p) => [...document.querySelectorAll(`#p${p}_stages_container label`)].filter(l => /Antigüedad previa/.test(l.textContent)).length;
      const etapa = (o) => ({ type: 'employed', company: 'E', years: 3, salary: 36500, salaryIncCoupled: false, salaryInc: 0, endType: 'layoff', layoffDays: 20, tenureBefore: 0, rsus: 0, benefits: 0, otherKind: 0, empPensionPct: 0, compPensionPct: 0, freelanceExpenses: 0, ...o });
      const indemn = () => [...document.querySelectorAll('#cashflowTableBody tr')].map(tr => (tr.querySelectorAll('td')[2]?.getAttribute('title') || '').split('P2 (Pareja)')[0])
        .map(t => t.match(/Indemnización por Despido: ([\d.]+)/)).filter(Boolean).map(m => Number(m[1].replace(/\./g, '')));
      const motor = () => evaluateRetirementSafety(60, 57, { collect: true }).series.map(x => x.realNW);
      document.getElementById('retireAge').value = 60; document.getElementById('retireAgeP2').value = 57;
      careers[1].stages = [etapa({ tenureBefore: 10 }), etapa({ years: 4 })];
      runSimulation(); out.campos = campos(1); out.sin = indemn(); const a = motor();
      careers[1].stages[1].tenureBefore = 12;
      runSimulation(); out.con = indemn(); out.motorIgual = JSON.stringify(a) === JSON.stringify(motor());

      out.caja = [document.getElementById('cashYieldParam').value, document.getElementById('valCashYieldParam').innerText];
      const s = JSON.parse(JSON.stringify(buildStateObject()));
      s.macro.cashYield = 1.5; applyStateObject(JSON.parse(JSON.stringify(s))); out.guardado = document.getElementById('cashYieldParam').value;
      delete s.macro.cashYield; applyStateObject(JSON.parse(JSON.stringify(s))); out.sinClave = document.getElementById('cashYieldParam').value;
      s.macro.cashYield = 0; applyStateObject(JSON.parse(JSON.stringify(s))); out.cero = readSimParams().cashYield;
      return out;
    });
    assert(r.campos === 1, `la antigüedad previa se pregunta en ${r.campos} empleos, no solo en el primero`);
    assert(r.sin.length === 2, `deberían salir dos indemnizaciones: ${r.sin}`);
    near(r.sin[0], 20 * 13 * 100, 30, 'la del primer empleo cuenta los 10 años de antes más 3');
    near(r.sin[1], 20 * 4 * 100, 30, 'la del segundo, solo los suyos');
    assert(JSON.stringify(r.sin) === JSON.stringify(r.con) && r.motorIgual, `la antigüedad previa del segundo empleo cambia la cuenta: ${r.sin} → ${r.con}`);
    assert(Number(r.caja[0]) === 0 && /^0/.test(r.caja[1]), `la caja no arranca al 0 %: ${r.caja}`);
    assert(Number(r.guardado) === 1.5 && Number(r.sinClave) === 0 && r.cero === 0, `rendimiento de la caja al importar: ${JSON.stringify(r)}`);
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return `indemnizaciones ${r.sin.join(' y ')} € · caja al ${r.caja[1]}`;
  } finally { await browser.close(); }
}
