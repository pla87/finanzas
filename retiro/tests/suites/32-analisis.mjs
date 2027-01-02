// Segunda ronda de análisis (revisión de los analistas): trece puntos, cada uno con su prueba.
//  1. «adelanta el retiro» no ofrece edades que dejen meses sin ingresos.
//  2. El +4 % por demora cuenta sólo años TRABAJADOS después de la edad legal (art. 210.2 LGSS).
//  3. El tope de la cuota del trabajador se prorratea por lo trabajado e indexa con la inflación.
//  4. El autónomo cobra los meses que trabaja el año en que acaba su etapa o se retira, como el empleado.
//  5. El cronograma paga el paro del año de un retiro anticipado desde un empleo con despido (6 meses).
//  6. «1 mes», no «1 meses», en los avisos del cronograma.
//  7. `rent_imputed` vale lo mismo en el campo y en el motor tras importar un fichero sin la clave.
//  8. Un fichero sin `chattelEvents` conserva las compras de bienes muebles.
//  9. Lo que Balance guarda y Retiro no conoce (macro, gastos, claves de nivel superior) se reexporta.
// 10. `propertyInflation` distinta de `inflation` y sin `propertyInflationCoupled` = desacoplada.
// 11. Un hogar recortado (más de 7) se reexporta con su tamaño original mientras no se toque.
// 12. Más de 50 otras pensiones se recortan a 50, con aviso.
// 13. Escalas autonómicas contrastadas con la AEAT (Manual de Renta 2025) y art. 20 LIRPF con todas las
//     rentas distintas del trabajo (dividendos, intereses, ganancias).
export default async function run({ open, assert, near, esperaDialogo }) {
  const dialogos = [];
  const { browser, page, errors } = await open({ onDialog: async (d) => { dialogos.push(d.message()); await d.accept(); } });
  const resumen = [];
  try {
    // ---------------------------------------------------------------- 1 y 5, 6: cronograma
    const crono = await page.evaluate(() => {
      const out = {};
      const etapa = (o) => ({ type: 'employed', company: 'E', years: 4, salary: 24000, salaryInc: 2, salaryIncCoupled: true, rsus: 0, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'layoff', ...o });
      const monta = (stages, paroInit, retire) => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        careers[1].stages = stages.map(etapa);
        careers[2].stages = [etapa({ years: 60, endType: 'voluntary' })];
        document.getElementById('p1_paro_init').value = paroInit;
        document.getElementById('retireAgeP2').value = parseInt(document.getElementById('p2_age').value) + 30;
        document.getElementById('retireAge').value = retire;
        runSimulation();
      };
      const a1 = parseInt(document.getElementById('p1_age').value);
      out.a1 = a1;
      // a) Barrido: una etapa de 4 años y retiros desde 5 hasta 22 años después. Con el reloj en 0,31 la línea
      //    de retiro de a1 + d cae a los d - 0,19 años. Despedido, con 8 meses iniciales más los 16 de la
      //    etapa se cobra hasta los 6 años: a1 + 6 es la mayor edad sin meses en blanco. Si se va por su
      //    voluntad no cobra nada, y es a1 + 4.
      out.barrido = [];
      for (const [nombre, st, paro] of [['despido8', [{}], 8], ['despido24', [{}], 24], ['voluntaria', [{ endType: 'voluntary' }], 24], ['conParoAlFinal', [{}, { type: 'unemployed', company: 'Paro', years: 2 }], 24]]) {
        // Dos carreras se recorren entera (18 retiros) y las otras dos en cuatro puntos: cada pulsación son dos proyecciones.
        for (let d = 5; d <= 22; d++) {
          if ((nombre === 'despido24' || nombre === 'voluntaria') && ![5, 8, 13, 22].includes(d)) continue;
          monta(st, paro, a1 + d);
          const p = buildCronograma().persons[0];
          const adv = p.problems.find(q => q.advance);
          const fila = { nombre, d, hayAviso: p.problems.some(q => q.code === 'gap' || q.code === 'paro'), adv: adv ? adv.advance.age - a1 : null };
          if (adv) {
            document.getElementById('retireAge').value = adv.advance.age;
            runSimulation();
            const q = buildCronograma().persons[0];
            fila.hueco = q.gapTotalMonths - (q.paroSeg ? q.paroSeg.months : 0);
          }
          out.barrido.push(fila);
        }
      }
      // b) Paro del año del retiro anticipado (punto 5): empleo de 20 años con despido, retiro 5 años después.
      const retiroAnticipado = (endType, retireOffset, paro = 24) => {
        monta([{ years: 20, endType }], paro, a1 + retireOffset);
        const p = buildCronograma().persons[0];
        const y = Object.values(annualReportsData)[retireOffset];
        return { cron: p.paroYears[retireOffset].paid, motor: y.paroMonthsP1, celda: y.paroP1 };
      };
      out.anticipado = retiroAnticipado('layoff', 5);
      out.anticipadoVol = retiroAnticipado('voluntary', 5);
      out.anticipadoPoco = retiroAnticipado('layoff', 0, 0);   // devengado solo lo trabajado hasta la mitad de lo que queda de año: no llega al año que pide la ley
      // c) Singular (punto 6): etapa de 2,795 años: 11,18 meses de prestación para un hueco de 12,18.
      monta([{ years: 2.795 }], 0, a1 + 4);
      openTab('careersTab');
      out.singular = (document.querySelector('#cronogramaProblems [data-problem="gap"]')?.textContent || '').replace(/\s+/g, ' ');
      out.mesesTxt = [mesesTxt(1), mesesTxt(0.6), mesesTxt(5), mesesTxt(1.4), mesesTxt(0)];
      return out;
    });
    {
      const filas = crono.barrido;
      const malas = filas.filter(f => f.hayAviso && (f.adv === null || f.adv !== (f.nombre === 'voluntaria' ? 4 : 6) || f.hueco > 0.5));
      assert(malas.length === 0, `«adelanta el retiro» debe llevar a la mayor edad sin meses sin ingresos: ${JSON.stringify(malas.slice(0, 4))} (${malas.length} de ${filas.filter(f => f.hayAviso).length})`);
      assert(filas.filter(f => f.hayAviso).length >= 35 && !filas.some(f => f.d <= 6 && f.nombre !== 'voluntaria' && f.hayAviso), 'el barrido tiene que ejercitar el enlace muchas veces');
      resumen.push(`adelanta: ${filas.filter(f => f.adv !== null).length} pulsaciones sin hueco`);
    }
    {
      const a = crono.anticipado;
      near(a.motor, 6, 1e-9, 'el motor paga 6 meses de prestación el año de un retiro anticipado desde un despido');
      near(a.cron, 6, 1e-9, 'el cronograma cuenta esos 6 meses (antes 0)');
      assert(a.celda > 0, 'y hay importe en la columna de paro del Cash Flow');
      near(crono.anticipadoVol.cron, 0, 1e-9, 'una salida voluntaria no cobra en el retiro anticipado (cronograma)');
      near(crono.anticipadoVol.motor, 0, 1e-9, 'ni en el motor');
      near(crono.anticipadoPoco.cron, 0, 1e-9, 'con 0,155 años cotizados y nada de antes no hay derecho: hace falta un año (art. 269.1 LGSS)');
      near(crono.anticipadoPoco.cron, crono.anticipadoPoco.motor, 1e-9, 'cronograma y motor pagan lo mismo con poco devengo');
    }
    assert(/el resto, 1 mes, sin ingresos/.test(crono.singular) && !/1 meses/.test(crono.singular), 'el aviso dice «1 mes»: ' + crono.singular);
    assert(JSON.stringify(crono.mesesTxt) === JSON.stringify(['1 mes', '1 mes', '5 meses', '1 mes', '0 meses']), 'mesesTxt: ' + JSON.stringify(crono.mesesTxt));

    // ---------------------------------------------------------------- 2: demora
    const dem = await page.evaluate(() => {
      const out = {};
      const base = () => JSON.parse(JSON.stringify(SAMPLE_DATA));
      const etapa = (o) => ({ type: 'employed', company: 'E', years: 5, salary: 30000, salaryInc: 2, salaryIncCoupled: true, rsus: 0, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'voluntary', ...o });
      const escenario = (stages, retire, legal = 63) => {
        const s = base();
        s.careers[1].age = 55; s.careers[1].cotizados = 30; s.careers[1].stages = stages.map(etapa); s.careers[1].paroInitMonths = 0;
        s.macro.retireAgeP1 = String(retire); s.macro.legalPensionAge = legal; s.macro.inflation = '2'; s.macro.pensionGrowth = '2'; s.macro.pensionGrowthCoupled = true;
        s.macro.retireAgeP2 = '52';
        applyStateObject(s); runSimulation();
        const det = calculatePublicPensionDetails(getParticipantContributedYears(1, retire), getParticipantAvgSalary(1, retire), publicPensionDelayYears(legal, retire, careers[1], 0.31));
        const p = buildCronograma().persons[0];
        const rep = Object.values(annualReportsData);
        const fila = rep.find((d, i) => 55 + i === retire + 1);
        const opt = {}; evaluateRetirementSafety(retire, 52, { collect: true }).series.forEach(q => { opt[q.year] = q.realNW; });
        const gap = rep.filter(d => opt[d.year] !== undefined).reduce((m, d) => Math.max(m, Math.abs(d.endRealNW - opt[d.year])), 0);
        return { dias: publicPensionDelayYears(legal, retire, careers[1], 0.31), det: det.delayYears, pct: det.delayPct, cron: p.pub.delayYears, cronPct: p.pub.delayPct, pub: fila.publicPensionP1, esperada: det.grossAnnual * Math.pow(1.02, retire + 1 - 55), gap };
      };
      // Tramos por edad (reloj 0,31): empleo 8,31 años (edades 55-63), paro 3 (64-66), empleo 20 (67 en adelante).
      const huecos = [{ years: 8.31 }, { type: 'unemployed', years: 3, company: 'Paro' }, { years: 20 }];
      out.conHueco = escenario(huecos, 70);                 // edades 63..69: 63 trabajado, 64-66 paro, 67-69 trabajado = 4 años
      out.sinHueco = escenario([{ years: 40 }], 70);        // 7 años trabajados seguidos
      out.autonomo = escenario([{ years: 8.31 }, { type: 'freelance', years: 20, salary: 30000 }], 70);
      out.suelto = [publicPensionDelayYears(67, 67), publicPensionDelayYears(67, 70), publicPensionDelayYears(67, 66)];
      return out;
    });
    {
      assert(dem.conHueco.dias === 4 && dem.conHueco.det === 4 && dem.conHueco.cron === 4, `con tres años de paro tras la legal el bono es de 4 años, no 7: ${JSON.stringify(dem.conHueco)}`);
      near(dem.conHueco.pct, 16, 1e-9, '4 años x 4 % = 16 %');
      near(dem.conHueco.cronPct, 16, 1e-9, 'el cronograma enseña lo mismo');
      near(dem.conHueco.pub, dem.conHueco.esperada, 1, 'el motor paga la pensión con el 16 %');
      assert(dem.conHueco.gap < 2, `los dos motores coinciden con la demora recortada (${dem.conHueco.gap})`);
      assert(dem.sinHueco.dias === 7 && dem.sinHueco.det === 7, `sin hueco, 7 años: ${JSON.stringify(dem.sinHueco)}`);
      assert(dem.autonomo.dias === 7, `el autónomo cotiza: cuenta ${JSON.stringify(dem.autonomo)}`);
      assert(JSON.stringify(dem.suelto) === '[0,3,0]', 'llamada suelta sin carrera: el tope de siempre');
      resumen.push('demora 4 % por años trabajados');
    }

    // ---------------------------------------------------------------- 3: cuota del trabajador
    const ss = await page.evaluate(() => {
      const s = JSON.parse(JSON.stringify(SAMPLE_DATA)); s.hasPartner = false; s.familyMembers = 1; s.childrenAges = []; s.otherPensions = [];
      s.careers[1].age = 40; s.careers[1].paroInitMonths = 0;
      s.careers[1].stages = [{ type: 'employed', company: 'X', years: 25, salary: 120000, rsus: 0, salaryInc: 2, salaryIncCoupled: true, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'layoff' }];
      s.macro.retireAgeP1 = '70'; s.macro.inflation = '2';
      applyStateObject(s);
      const log = []; const o = calculateWorkerSocialSecurity;
      calculateWorkerSocialSecurity = (...a) => { const t = o(...a); log.push([a[0], t]); return t; };
      runSimulation(); calculateWorkerSocialSecurity = o;
      return { log: log.slice(0, 26), f0: getRemainingYearFraction() };
    });
    {
      const f0 = ss.f0, tope = 5340.96 * 12;
      // Esperado sin mirar el motor: año i, sueldo de hoy x 1,02^i x fracción trabajada; el tope es la base máxima
      // anual por esa misma fracción y por la inflación. Año 0: 0,31; años 1..24: entero; año 25: los 0,69 que faltan
      // para cumplir los 25 años de la etapa.
      ss.log.forEach(([g, t], i) => {
        const frac = i === 0 ? f0 : (i === 25 ? 1 - f0 : 1);
        const bruto = 120000 * Math.pow(1.02, i) * frac;
        near(g, bruto, 0.01, `base de cotización del año ${i}`);
        // Lo que pasa del tope paga la cotización de solidaridad: 0,23 % el primer 10 %, 0,25 % hasta el 50 % y 0,29 % el resto.
        const T = tope * Math.pow(1.02, i) * frac;
        const solidaridad = T * 0.1 * 0.0023 + T * 0.4 * 0.0025 + (bruto - 1.5 * T) * 0.0029;
        near(t, T * 0.0652 + solidaridad, 0.01, `cuota del trabajador del año ${i}`);
      });
      assert(ss.log.length === 26, 'hay 26 años con nómina: ' + ss.log.length);
      resumen.push('cuota con tope prorrateado e indexado');
    }

    // ---------------------------------------------------------------- 4: autónomo, los meses que trabaja
    const frl = await page.evaluate(() => {
      const mk = (stages, retire) => {
        const s = JSON.parse(JSON.stringify(SAMPLE_DATA)); s.hasPartner = false; s.familyMembers = 1; s.childrenAges = []; s.otherPensions = [];
        s.careers[1].age = 40; s.careers[1].paroInitMonths = 0;
        s.careers[1].stages = stages.map(o => ({ type: 'freelance', company: 'X', years: 30, salary: 60000, rsus: 0, salaryInc: 2, salaryIncCoupled: true, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 5000, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'voluntary', ...o }));
        s.macro.retireAgeP1 = String(retire); s.macro.inflation = '2';
        applyStateObject(s);
        const vistos = []; const o = calculateIRPFTax;
        // El autónomo es rendimiento de actividad (sexto argumento), no de trabajo: se suma a lo que ve la escala.
        calculateIRPFTax = (...a) => { vistos.push(a[0] + (a[5] || 0)); return o(...a); };
        runSimulation(); calculateIRPFTax = o;
        const opt = {}; evaluateRetirementSafety(retire, 52, { collect: true }).series.forEach(q => { opt[q.year] = q.realNW; });
        const gap = Object.values(annualReportsData).filter(d => opt[d.year] !== undefined).reduce((m, d) => Math.max(m, Math.abs(d.endRealNW - opt[d.year])), 0);
        // Los primeros 4 x 61 años de llamadas son los del bucle de la proyección; después vienen los del barrido de edades seguras.
        return { vistos: vistos.slice(0, 4 * 61), gap };
      };
      return {
        retiro: mk([{}], 50),                                            // retiro en el año 10, dentro de la etapa
        finSinNada: mk([{ years: 5 }], 60),                              // la etapa acaba en el año 5 y sigue un hueco
        finConOtra: mk([{ years: 5 }, { years: 20, salary: 60000 }], 60) // la etapa acaba y otra de trabajo sigue: año entero
      };
    });
    {
      const inc = (i) => Math.pow(1.02, i);
      // 55.000 € netos son 4.262,50 € al mes tras el 7 %: base de 1.732,03 € y cuota del 31,6 %.
      const neto = (i, f) => Math.max(0, 60000 * inc(i) - 5000 * inc(i) - 6567.86 * inc(i)) * f;
      const tiene = (v, x) => v.some(y => Math.abs(y - x) < 0.01);
      assert(tiene(frl.retiro.vistos, neto(10, 0.5)) && !tiene(frl.retiro.vistos, neto(10, 1)), 'el año del retiro, el autónomo cobra medio año (gastos y cuota incluidos)');
      assert(tiene(frl.finSinNada.vistos, neto(5, 0.69)) && !tiene(frl.finSinNada.vistos, neto(5, 1)), 'el año en que acaba su etapa y sigue un hueco, los meses trabajados');
      assert(tiene(frl.finConOtra.vistos, neto(5, 1)) && !tiene(frl.finConOtra.vistos, neto(5, 0.5)), 'si sigue otra etapa de trabajo sin hueco, el año entero');
      for (const k of Object.keys(frl)) assert(frl[k].gap < 2, `los dos motores coinciden con el autónomo (${k}: ${frl[k].gap.toFixed(2)} €)`);
      resumen.push('autónomo, por meses');
    }

    // ---------------------------------------------------------------- 7 a 12: fichero
    const fic = await page.evaluate(() => {
      const out = {};
      const base = () => JSON.parse(JSON.stringify(SAMPLE_DATA));
      const campoRenta = () => document.getElementById('exp_rent_imputed').value;
      const sinVivienda = (s) => { s.assetsData = s.assetsData.filter(a => a.useType !== 'habitual'); return s; };

      // 7. alquiler
      applyStateObject(base());
      familyExpenses.rent_imputed = 777;
      const f1 = sinVivienda(base()); delete f1.familyExpenses.rent_imputed;
      const aviso1 = applyStateObject(f1);
      out.alquiler = { estado: familyExpenses.rent_imputed, campo: campoRenta(), aviso: aviso1 };
      // el motor lee el mismo valor: sin vivienda habitual, el gasto del año sube justo con el alquiler
      runSimulation(); const g777 = Object.values(annualReportsData)[1].livingExpenses;
      familyExpenses.rent_imputed = 0; runSimulation(); const g0 = Object.values(annualReportsData)[1].livingExpenses;
      out.alquiler.efectoAnual = g777 - g0;
      // sin la clave y sin familyExpenses de ningún tipo, con el de ejemplo
      applyStateObject(base());
      const f2 = sinVivienda(base()); delete f2.familyExpenses;
      const aviso2 = applyStateObject(f2);
      out.alquilerSinBloque = { estado: familyExpenses.rent_imputed, campo: campoRenta(), aviso: aviso2 };
      // con vivienda habitual no hace falta avisar; con la clave presente tampoco
      applyStateObject(base());
      const f3 = base(); delete f3.familyExpenses.rent_imputed;
      out.alquilerConCasa = { aviso: applyStateObject(f3), estado: familyExpenses.rent_imputed };
      const f4 = sinVivienda(base()); f4.familyExpenses.rent_imputed = 950;
      out.alquilerConClave = { aviso: applyStateObject(f4), estado: familyExpenses.rent_imputed, campo: campoRenta() };
      out.rotulo = [...document.querySelectorAll('label')].map(l => l.textContent.replace(/\s+/g, ' ').trim()).find(t => /Alquiler de tu vivienda/.test(t)) || '';

      // 8. bienes muebles
      applyStateObject(base());
      chattelEvents = [{ id: 'ch_a', year: 2030, name: 'Coche', priceTodayEUR: 20000, lifeYears: 10, maintPct: 5 }];
      const f5 = base(); delete f5.chattelEvents;
      applyStateObject(f5);
      out.muebleSinClave = chattelEvents.map(e => e.id);
      const f6 = base(); f6.chattelEvents = [];
      applyStateObject(f6);
      out.muebleVacio = chattelEvents.length;

      // 9. lo ajeno
      applyStateObject(base());
      const f7 = base();
      f7.macro = { ...f7.macro, wealthRegion: 'madrid', wealthPayers: 2, wealthExemption: 700000, wealthBonification: 100, marginalTax: 0.3, savingsTax: 0.21, fireMultiple: 25, pensionWithdrawalTax: 0.2, propertySellingCosts: 0.03, tangiblesHaircut: 0.3, earlyRepaymentFee: 0.01, assumedUnrealizedGain: 0.2, reAppreciation: 0.02, inflation: 3 };
      f7.familyExpenses = { ...f7.familyExpenses, education: 55 };
      f7.balanceMeta = { origen: 'balance', n: [1, 2, 3] };
      applyStateObject(f7);
      const ex = JSON.parse(JSON.stringify(buildStateObject()));
      out.ajeno = {
        macro: ['wealthRegion', 'wealthPayers', 'wealthExemption', 'wealthBonification', 'marginalTax', 'savingsTax', 'fireMultiple', 'pensionWithdrawalTax', 'propertySellingCosts', 'tangiblesHaircut', 'earlyRepaymentFee', 'assumedUnrealizedGain', 'reAppreciation'].every(k => JSON.stringify(ex.macro[k]) === JSON.stringify(f7.macro[k])),
        inflacionPropia: String(ex.macro.inflation), educacion: ex.familyExpenses.education, top: JSON.stringify(ex.balanceMeta)
      };
      autosaveDebounced();   // el guardado real se lee fuera, tras el retardo de 500 ms
      // un fichero siguiente sin esas claves no las hereda
      applyStateObject(base());
      const ex2 = buildStateObject();
      out.ajeno.sinHerencia = ex2.macro.wealthRegion === undefined && ex2.balanceMeta === undefined;
      // claves que tocarían el prototipo
      const f8 = JSON.parse('{"macro":{"__proto__":{"x":1},"constructor":"c","wealthRegion":"cat"},"__proto__":{"y":2},"assetsData":[]}');
      applyStateObject({ ...base(), macro: f8.macro });
      out.proto = ({}).x === undefined && Object.keys(buildStateObject().macro).includes('wealthRegion');

      // 10. propertyInflationCoupled
      const inf = (macro) => { applyStateObject(base()); const s = base(); s.macro = { ...s.macro, ...macro }; delete s.macro.propertyInflationCoupled; applyStateObject(s); return { caja: document.getElementById('propertyInflationCoupled').checked, valor: document.getElementById('propertyInflationParam').value, exp: buildStateObject().macro.propertyInflationCoupled }; };
      out.propDistinta = inf({ inflation: 2, propertyInflation: 3.5 });
      out.propIgual = inf({ inflation: 2, propertyInflation: 2 });
      out.propSinNada = inf({ inflation: 2, propertyInflation: undefined });
      { applyStateObject(base()); const s = base(); s.macro = { ...s.macro, inflation: 2, propertyInflation: 3.5, propertyInflationCoupled: true }; applyStateObject(s); out.propClaveManda = document.getElementById('propertyInflationCoupled').checked; }

      // 11. hogar > 7
      applyStateObject(base());
      const f9 = base(); delete f9.hasPartner; delete f9.childrenAges; f9.familyMembers = 16;
      const aviso9 = applyStateObject(f9);
      out.hogar = { n: (hasPartner ? 2 : 1) + childrenAges.length, exp: buildStateObject().familyMembers, aviso: aviso9 };
      childrenAges.pop();
      out.hogarTocado = buildStateObject().familyMembers;
      const f10 = base(); delete f10.hasPartner; delete f10.childrenAges; f10.familyMembers = 3;
      applyStateObject(f10);
      out.hogarNormal = buildStateObject().familyMembers;

      // 12. otras pensiones
      applyStateObject(base());
      const pen = (n) => Array.from({ length: n }, (_, i) => ({ id: 'op' + i, name: 'P' + i, type: 'renta', owner: 'p1', amount: 100, period: 'monthly', payments: 12, startYear: 2030, years: 5, indexation: 'none', indexPct: 0, taxable: true }));
      const f11 = base(); f11.otherPensions = pen(80);
      const aviso11 = applyStateObject(f11);
      out.pen80 = { n: otherPensions.length, aviso: aviso11 };
      const f12 = base(); f12.otherPensions = pen(50);
      const aviso12 = applyStateObject(f12);
      out.pen50 = { n: otherPensions.length, aviso: aviso12 };
      return out;
    });
    {
      assert(fic.alquiler.estado === 777 && fic.alquiler.campo === '777', `sin la clave se conserva el alquiler de Retiro en el estado y en el campo: ${JSON.stringify(fic.alquiler)}`);
      near(fic.alquiler.efectoAnual, 777 * 12 * 1.02, 777 * 12 * 0.1, 'el motor cuenta ese alquiler (sin vivienda habitual)');
      assert(fic.alquiler.efectoAnual > 777 * 11, 'el motor lee el mismo alquiler que el campo: ' + fic.alquiler.efectoAnual);
      assert(/Revisa el alquiler de tu vivienda en Familia y Gastos/.test(fic.alquiler.aviso), 'avisa de revisar el alquiler: ' + fic.alquiler.aviso);
      assert(fic.alquilerSinBloque.estado === 1200 && fic.alquilerSinBloque.campo === '1200' && /Revisa el alquiler/.test(fic.alquilerSinBloque.aviso), 'sin bloque de gastos, el de ejemplo escrito en el estado: ' + JSON.stringify(fic.alquilerSinBloque));
      assert(!/Revisa el alquiler/.test(fic.alquilerConCasa.aviso) && fic.alquilerConCasa.estado === 1200, 'con vivienda habitual no se avisa');
      assert(!/Revisa el alquiler/.test(fic.alquilerConClave.aviso) && fic.alquilerConClave.estado === 950 && fic.alquilerConClave.campo === '950', 'con la clave en el fichero manda el fichero y no se avisa');
      assert(fic.rotulo.startsWith('Alquiler de tu vivienda (si no tienes una en propiedad)'), 'el rótulo nuevo: ' + fic.rotulo);
      assert(JSON.stringify(fic.muebleSinClave) === '["ch_a"]' && fic.muebleVacio === 0, `chattelEvents: sin clave se conservan, con [] se vacían: ${JSON.stringify([fic.muebleSinClave, fic.muebleVacio])}`);
      assert(fic.ajeno.macro && fic.ajeno.educacion === 55 && fic.ajeno.top === '{"origen":"balance","n":[1,2,3]}', 'lo ajeno se reexporta tal cual: ' + JSON.stringify(fic.ajeno));
      assert(fic.ajeno.inflacionPropia === '3', 'lo propio sigue mandando sobre lo ajeno: ' + fic.ajeno.inflacionPropia);
      assert(fic.ajeno.sinHerencia && fic.proto, 'un fichero posterior no hereda lo ajeno y el prototipo queda intacto: ' + JSON.stringify([fic.ajeno, fic.proto]));
      assert(fic.propDistinta.caja === false && fic.propDistinta.valor === '3.5' && fic.propDistinta.exp === false, 'una inflación de vivienda distinta sin clave se trata como desacoplada: ' + JSON.stringify(fic.propDistinta));
      assert(fic.propIgual.caja === true && fic.propSinNada.caja === true, 'iguales o sin valor, acopladas');
      assert(fic.propClaveManda === true, 'con la clave presente manda la clave');
      assert(fic.hogar.n === 7 && fic.hogar.exp === 16 && /recortado/.test(fic.hogar.aviso), `un hogar de 16 entra recortado a 7 y sale como 16: ${JSON.stringify(fic.hogar)}`);
      assert(fic.hogarTocado === 6, 'si el usuario cambia el hogar, sale el nuevo: ' + fic.hogarTocado);
      assert(fic.hogarNormal === 3, 'sin recorte no hay memoria del hogar');
      assert(fic.pen80.n === 50 && /80 otras pensiones/.test(fic.pen80.aviso) && /50/.test(fic.pen80.aviso), 'más de 50 pensiones se recortan con aviso: ' + JSON.stringify(fic.pen80));
      assert(fic.pen50.n === 50 && !/otras pensiones/.test(fic.pen50.aviso), 'con 50 no se avisa');
      resumen.push('fichero: alquiler, bienes muebles, claves ajenas, vivienda, hogar, pensiones');
    }
    assert(errors.length === 0, 'errores de página: ' + errors.join(' | '));
    // El autoguardado real (con retardo) lleva lo ajeno de la última carga; las otras cargas son posteriores a la
    // llamada, así que se vuelve a cargar el fichero y se espera.
    {
      await page.evaluate(() => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        const f = JSON.parse(JSON.stringify(SAMPLE_DATA)); f.macro.wealthRegion = 'madrid'; f.familyExpenses.education = 55; f.balanceMeta = { origen: 'balance' };
        applyStateObject(f);
        try { localStorage.removeItem('fire_v26_autosave'); } catch (e) {}
        autosaveDebounced();
      });
      // Con el equipo cargado, 0,9 s fijos no bastaban: se espera a que se guarde.
      await page.waitForFunction(() => localStorage.getItem('fire_v26_autosave'), null, { timeout: 15000 }).catch(() => {});
      const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('fire_v26_autosave') || 'null'));
      assert(guardado && guardado.macro.wealthRegion === 'madrid' && guardado.balanceMeta.origen === 'balance' && guardado.familyExpenses.education === 55, 'el autoguardado lleva lo ajeno: ' + JSON.stringify(guardado && guardado.macro.wealthRegion));
    }

    // El aviso del alquiler llega por el botón real de cargar.
    {
      const fichero = await page.evaluate(() => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        const s = JSON.parse(JSON.stringify(buildStateObject()));
        s.assetsData = s.assetsData.filter(a => a.useType !== 'habitual'); delete s.familyExpenses.rent_imputed;
        return JSON.stringify(s);
      });
      dialogos.length = 0;
      await page.setInputFiles('#fullBackupInput', { name: 'balance.txt', mimeType: 'text/plain', buffer: Buffer.from(fichero) });
      await esperaDialogo(page, dialogos);
      assert(dialogos.some(m => /Revisa el alquiler de tu vivienda en Familia y Gastos/.test(m)), 'el aviso sale en el mensaje de importación: ' + JSON.stringify(dialogos));
    }

    // ---------------------------------------------------------------- 13: legales
    const ley = await page.evaluate(() => {
      const out = {};
      // Cuota íntegra autonómica (AEAT, Manual de Renta 2025, cap. 15, y lo que cada comunidad ha cambiado para 2026 y 2027) en límites de tramo, despejada de la cuota
      // total: cuota(B) = E(B) + A(B) - E(5550) - A(5550). E es la escala estatal (art. 63 LIRPF).
      const E = (b) => { const t = [[12450, .095], [20200, .12], [35200, .15], [60000, .185], [300000, .225], [Infinity, .245]]; let c = 0, p = 0; for (const [cap, r] of t) { if (b > p) { c += (Math.min(b, cap) - p) * r; p = cap; } } return c; };
      const casos = {
        // [base, cuota íntegra autonómica de la AEAT, tipo del primer tramo]
        catalunya: [[12500, 1187.5], [22000, 2375], [33000, 4135], [53000, 7935], [90000, 15890], [175000, 36415]],
        aragon: [[13073, 1209.25], [21210, 2165.35], [36960, 4488.48], [52500, 7324.52], [130000, 25862.02]],
        asturias: [[17707.2, 1751.36], [33007.2, 3893.36], [53407.2, 7810.16], [175000, 37127.62]],
        baleares: [[10000, 900], [30000, 3510], [70000, 10840], [175000, 35077.5]],
        canarias: [[14064, 1265.76], [36750, 4296.68], [95413, 16975.48]],
        cantabria: [[13000, 1105], [35200, 4044], [90000, 15258]],
        cyl: [[20200, 2019.38], [35200, 4119.38], [53407.2, 7487.71]],
        extremadura: [[20200, 1670], [35200, 4235], [120200, 23895]],
        galicia: [[12985.35, 1136.22], [35200, 4127.96], [60000, 8629.16]],
        rioja: [[20200, 1817.5], [40000, 4711.9], [120000, 23141.9]],
        murcia: [[20200, 2050.75], [34000, 3886.15], [60000, 8540.15]],
        valencia: [[12000, 1044.0], [32000, 3654.0], [72000, 11884.0], [200000, 46914.0]],
        madrid: [[13362.22, 1135.79], [35425.68, 3841.42], [57320.4, 7651.1]],
        andalucia: [[13000, 1202.5], [35200, 4234.0], [60000, 8760.0]],
        clm: [[12450, 1182.75], [35200, 4362.75], [60000, 8950.75]]
      };
      const primerTipo = { catalunya: .095, aragon: .0925, asturias: .09, baleares: .09, canarias: .09, cantabria: .085, cyl: .0875, extremadura: .075, galicia: .0875, rioja: .08, murcia: .095, valencia: .087, madrid: .085, andalucia: .0925, clm: .095 };
      out.escalas = [];
      for (const [c, filas] of Object.entries(casos)) {
        const A5550 = 5550 * primerTipo[c];
        for (const [b, esperado] of filas) {
          const cuota = calculateIRPFTax(0, b, c);          // sólo base general de `other`, sin reducciones
          const aut = cuota - E(b) + E(5550) + A5550;
          out.escalas.push({ c, b, aut: Math.round(aut * 100) / 100, esperado });
        }
      }
      // Art. 20: la reducción de 7.302 € se pierde con rentas distintas del trabajo > 6.500 € (alquiler + dividendos + ganancias).
      out.art20 = {
        sola: getGeneralBaseBreakdown(14000, 0, 0, 0).workReduction,
        conDividendos: getGeneralBaseBreakdown(14000, 0, 0, 7000).workReduction,
        enElLimite: getGeneralBaseBreakdown(14000, 0, 0, 6500).workReduction,
        alquilerMasDividendos: getGeneralBaseBreakdown(14000, 3000, 0, 3600).workReduction,
        alquilerSolo: getGeneralBaseBreakdown(14000, 3000, 0, 0).workReduction
      };
      // En el motor: un sueldo de 17.000 € (neto 15.000) sin otras rentas lleva el art. 20 en la mini declaración;
      // con una cartera de dividendos grande, no.
      const mk = (div) => {
        const s = JSON.parse(JSON.stringify(SAMPLE_DATA)); s.hasPartner = false; s.familyMembers = 1; s.childrenAges = []; s.otherPensions = [];
        s.assetsData = s.assetsData.filter(a => a.category === 'cash').map(a => ({ ...a, value: 1000, cashReturnPct: 0 }));
        if (div) s.assetsData.push({ id: 'div_x', name: 'Fondo', category: 'divStocks', owner: 'p1', value: div, currency: 'EUR' });
        s.liabilitiesData = [];
        s.careers[1].stages = [{ type: 'employed', company: 'X', years: 30, salary: 17000, rsus: 0, salaryInc: 2, salaryIncCoupled: true, benefits: 0, otherKind: 0, tenureBefore: 0, layoffDays: 33, freelanceExpenses: 0, empPensionPct: 0, compPensionPct: 0, targetAssetId: '', endType: 'voluntary' }];
        s.macro.retireAgeP1 = '60'; s.macro.divYield = '3'; s.macro.stockGrowth = '6';
        applyStateObject(s); runSimulation();
        const tr = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => t.querySelector('td')?.innerText.trim().startsWith(String(START_YEAR + 1)));
        return tr ? [...tr.querySelectorAll('td')].map(td => td.getAttribute('title') || '').join('\n') : '';
      };
      const sin = mk(0), con = mk(1000000);
      out.motor = { sinDividendos: /art\. 20 /.test(sin), conDividendos: /art\. 20 /.test(con) };
      return out;
    });
    {
      const malas = ley.escalas.filter(e => Math.abs(e.aut - e.esperado) > 0.02);
      assert(malas.length === 0, 'escalas autonómicas contra la cuota íntegra de la AEAT (2025): ' + JSON.stringify(malas.slice(0, 5)) + ` (${malas.length} de ${ley.escalas.length})`);
      assert(ley.art20.sola === 7302 && ley.art20.conDividendos === 0 && ley.art20.enElLimite === 7302 && ley.art20.alquilerMasDividendos === 0 && ley.art20.alquilerSolo === 7302,
        'art. 20: los dividendos, intereses y ganancias cuentan como rentas distintas del trabajo: ' + JSON.stringify(ley.art20));
      assert(ley.motor.sinDividendos && !ley.motor.conDividendos, 'el motor aplica el art. 20 con las rentas del ahorro que conoce: ' + JSON.stringify(ley.motor));
      resumen.push(`${ley.escalas.length} puntos de escala AEAT, art. 20 con rentas del ahorro`);
    }
    assert(errors.length === 0, 'errores de página: ' + errors.join(' | '));
  } finally {
    await browser.close();
  }
  return resumen.join(' · ');
}
