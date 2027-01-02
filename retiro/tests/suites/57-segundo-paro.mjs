// El segundo paro de una carrera (art. 269.3 LGSS): lo que sobró del primero no se suma a lo que se gana después.
import { instalaPlanMinimo } from '../plan-minimo.mjs';

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const r = await page.evaluate(() => {
      // [trabajo, meses en la calle, trabajo, meses en la calle...] → lo que se cobra cada vez y por qué mes va.
      const vida = (hoy, pasos) => {
        const p = nuevaCuentaDeParo({ paroInitMonths: hoy });
        return pasos.flatMap((x, i) => { if (i % 2 === 0) { ganaParo(p, x); return []; } const c = cobraParo(p, x); return [[c, p.cobrados]]; });
      };
      const out = {
        reabre: vida(24, [2, 6, 3.25, 60]), estrena: vida(0, [1, 3, 3, 60]), corto: vida(0, [2, 3, 0.5, 60]),
        nada: vida(0, [0.5, 60]), resto: vida(3, [0.5, 60]), poco: vida(3, [0.1, 60]), dosVeces: vida(0, [6, 6, 2, 6, 2, 60])
      };
      // Lo mismo en la proyección: dos años de empleo, medio de paro, 3 y pico de empleo y el retiro. Sin inflación y
      // con un sueldo de tope, los 18 meses que quedan van todos al 60 %, que los 6 al 70 % ya se cobraron.
      const f = planMinimo({ age1: 40, ret1: 46, s1: 90000, cash: 900000, macro: { inflation: '0' } }), e = f.careers['1'].stages[0];
      f.careers['1'].paroInitMonths = 24;
      f.careers['1'].stages = [{ ...e, years: 2, endType: 'layoff' }, { ...e, type: 'unemployed', years: 0.5 }, { ...e, years: 20, endType: 'layoff' }];
      const { proj } = cargaPlan(f);
      out.meses = proj.map(x => x.paroMonthsP1).filter(m => m > 0);
      out.total = out.meses.reduce((a, b) => a + b, 0);
      const s = evaluateRetirementSafety(46, 65, { collect: true }).series;
      out.dif = Math.max(...s.map(x => Math.abs(x.nominalNW - annualReportsData[x.year].endNW)));
      const ult = proj.filter(x => x.paroMonthsP1 > 0).at(-1), pri = proj.find(x => x.paroMonthsP1 > 0);
      out.porMes = [pri.paroP1 / pri.paroMonthsP1, ult.paroP1 / ult.paroMonthsP1];
      out.tope = [unemploymentBenefitFor(90000 / 12, 1, 0, 1, 0), unemploymentBenefitFor(2000, 1, 0, 1, 0), unemploymentBenefitFor(2000, 1, 7, 1, 0)];
      return out;
    });
    const igual = (a, b, msg) => { a.forEach((x, i) => { near(x[0], b[i][0], 1e-6, msg); near(x[1], b[i][1], 1e-6, `${msg} (meses cobrados)`); }); };
    igual(r.reabre, [[6, 6], [18, 24]], 'quedaban 18 y el nuevo da 13: se reabre el viejo, donde iba');
    igual(r.estrena, [[3, 3], [12, 12]], 'quedaba 1 y el nuevo da 12: se estrena, desde el 70 %');
    igual(r.corto, [[3, 3], [5, 8]], 'con medio año de trabajo solo se reabre el viejo');
    igual(r.nada, [[0, 0]], 'medio año cotizado no da derecho');
    igual(r.resto, [[5, 5]], 'sin haber cobrado nada, lo de antes y lo de después es el mismo derecho');
    igual(r.poco, [[3, 3]], 'si no llega al año, queda lo que hubiera');
    igual(r.dosVeces, [[6, 6], [6, 12], [12, 24]], 'lo que no se eligió no vuelve');
    near(r.total, 24, 0.01, `6 del primero y 18 al retirarse: ${r.meses}`);
    assert(r.dif < 2, `los dos motores: ${r.dif}`);
    assert(r.tope[1] > r.tope[2], 'el 70 % y el 60 %');
    assert(errors.length === 0, `errores de consola: ${errors.join(' | ')}`);
    return 'el paro que sobra no se suma al siguiente: se elige el que da más meses';
  } finally { await browser.close(); }
}
