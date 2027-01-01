// Otras pensiones (orfandad, viudedad, incapacidad, alimentos, renta vitalicia...) y cronograma de
// la vida laboral. Las pensiones son un dato de entrada de los dos motores, que comparten
// `otherPensionsAt`; esta suite fija: el ingreso año a año contra un cálculo independiente (aquí
// escrito a mano, sin llamar a la función), el IRPF con y sin `taxable`, que sin pareja las de P2
// no cuentan, que los dos motores coinciden, que el fichero (idéntico al de Balance) sale y entra
// sin cambios y recorta lo ajeno, la edad FIRE (y la línea «FIRE mientras cobras la pensión» de las temporales), y que el cronograma pinta cada etapa y señala
// huecos, excesos y paro que se agota.
export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    const r = await page.evaluate(() => {
      const out = {};
      const base = (over) => normalizeOtherPension(over);
      const inf = numParam('inflationParam', 2.0) / 100;
      const reports = () => Object.fromEntries(Object.values(annualReportsData).map(d => [d.year, d]));
      const setPensions = (list) => { otherPensions = list.map(base); runSimulation(); };

      // ---- 1. Ingreso año a año contra cálculo independiente ----
      const A = { id: 'pa', name: 'Viudedad', type: 'viudedad', owner: 'p1', amount: 1000, period: 'monthly', payments: 14, startYear: START_YEAR + 3, years: null, indexation: 'cpi', taxable: true };
      const B = { id: 'pb', name: 'Orfandad', type: 'orfandad', owner: 'p2', amount: 6000, period: 'annual', payments: 12, startYear: START_YEAR + 5, years: 4, indexation: 'fixed', indexPct: -2, taxable: true };
      const C = { id: 'pc', name: 'Renta ya empezada', type: 'renta', owner: 'p1', amount: 500, period: 'monthly', payments: 12, startYear: START_YEAR - 3, years: null, indexation: 'cpi', taxable: true };
      setPensions([A, B, C]);
      const rep = reports();
      const yf0 = getRemainingYearFraction();
      const esperado = (y) => {
        const i = y - START_YEAR; const f = i === 0 ? yf0 : 1; let t = 0;
        if (y >= A.startYear) t += 14000 * Math.pow(1 + inf, y - A.startYear) * f;
        if (y >= B.startYear && y < B.startYear + 4) t += 6000 * Math.pow(0.98, y - B.startYear) * f;
        t += 6000 * Math.pow(1 + inf, Math.max(0, y - START_YEAR)) * f;   // C: ya empezó, el importe es el de hoy
        return t;
      };
      let maxGap = 0, worst = null;
      Object.keys(rep).forEach(y => { const g = Math.abs(rep[y].otherPensions - esperado(+y)); if (g > maxGap) { maxGap = g; worst = y; } });
      out.indep = { maxGap, worst, y3: rep[START_YEAR + 3].otherPensions, y0: rep[START_YEAR].otherPensions, yB0: rep[START_YEAR + 5].otherPensions, yB4: rep[START_YEAR + 9].otherPensions };
      // La columna del cash flow aparece, con la línea propia.
      out.col = { th: !document.getElementById('cfThOtherPens').classList.contains('hidden'), tds: document.querySelectorAll('#cashflowTableBody td[data-col="otras-pensiones"]').length };
      out.pdfCols = null;

      // ---- 2. IRPF con y sin taxable, un año ya sin nómina. 30.000 €/año: una pensión pequeña no paga
      //         nada por el gasto del art. 19 y la reducción del art. 20, y no se vería la diferencia. ----
      const y = START_YEAR + 28;
      const nada = (() => { setPensions([]); return reports()[y]; })();
      const grav = (() => { setPensions([{ ...C, amount: 2500, startYear: START_YEAR, indexation: 'none' }]); return reports()[y]; })();
      const exenta = (() => { setPensions([{ ...C, amount: 2500, startYear: START_YEAR, indexation: 'none', taxable: false }]); return reports()[y]; })();
      out.irpf = { gross: grav.otherPensions, dTax: grav.otherPensions - (grav.netLabor - nada.netLabor), dExenta: exenta.netLabor - nada.netLabor, grossE: exenta.otherPensions };

      // ---- 3. Sin pareja, pensión de P2 ----
      setPensions([{ ...C, id: 'solo2', owner: 'p2', startYear: START_YEAR, indexation: 'none' }]);
      document.getElementById('exp_hasPartner').value = 'no'; togglePartnerAndRun();
      const sp = reports()[y]; const spNada = (() => { setPensions([]); return reports()[y]; })();
      setPensions([{ ...C, id: 'solo2', owner: 'p2', startYear: START_YEAR, indexation: 'none' }]);
      out.sinPareja = { otras: sp.otherPensions, dNet: sp.netLabor - spNada.netLabor, colHidden: document.getElementById('cfThOtherPens').classList.contains('hidden'),
        evalSerie: evaluateRetirementSafety(50, 50, { collect: true }).series.slice(10, 12).map(p => Math.round(p.realNW)) };
      setPensions([]);
      out.sinParejaSin = evaluateRetirementSafety(50, 50, { collect: true }).series.slice(10, 12).map(p => Math.round(p.realNW));
      document.getElementById('exp_hasPartner').value = 'yes'; togglePartnerAndRun();

      // ---- 4. Los dos motores ----
      const motores = (nombre, ajuste) => {
        setPensions([A, B, { ...C, id: 'pe', taxable: false, owner: 'p2' }]);
        if (ajuste) ajuste();
        runSimulation();
        const rA = parseInt(document.getElementById('retireAge').value), rB = parseInt(document.getElementById('retireAgeP2').value);
        const opt = {}; evaluateRetirementSafety(rA, rB, { collect: true }).series.forEach(p => { opt[p.year] = p.realNW; });
        const gap = Object.values(annualReportsData).filter(d => opt[d.year] !== undefined).reduce((m, d) => Math.max(m, Math.abs(d.endRealNW - opt[d.year])), 0);
        return { nombre, gap };
      };
      out.motores = [
        motores('con pareja', null),
        motores('retiro temprano', () => { document.getElementById('retireAge').value = 45; document.getElementById('retireAgeP2').value = 43; }),
        motores('sin pareja', () => { document.getElementById('exp_hasPartner').value = 'no'; togglePartnerAndRun(); }),
      ];
      document.getElementById('exp_hasPartner').value = 'yes'; togglePartnerAndRun();
      // Con pensiones el patrimonio cambia respecto a sin ellas: no son un no-op.
      // (el escenario de retiro temprano dejó los deslizadores en 45/43: se vuelve al ejemplo)
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      setPensions([]); const sin = reports()[START_YEAR + 20].endRealNW;
      setPensions([A]); const con = reports()[START_YEAR + 20].endRealNW;
      out.noEsNoop = con - sin;
      // El Worker de Monte Carlo lleva la función y los datos.
      out.worker = { fn: buildMcWorkerSource().includes('function otherPensionsAt'), data: MC_WORKER_DATA.includes('otherPensions') && 'otherPensions' in mcSnapshotData() };

      // ---- 5. FIRE: la vitalicia cuenta, la temporal no ----
      const fire = () => document.getElementById('kpiFireAge').innerText;
      setPensions([]); const fSin = fire();
      setPensions([{ ...A, amount: 100000, period: 'annual', startYear: START_YEAR, indexation: 'none' }]); const fVit = fire();
      setPensions([{ ...A, amount: 100000, period: 'annual', startYear: START_YEAR, years: 5, indexation: 'none' }]); const fTemp = fire();
      out.fire = { fSin, fVit, fTemp };
      // «FIRE mientras cobras la pensión»: línea aparte, solo con temporales que hacen llegar a un año
      // que sin ellas no llegaba. No toca la cifra principal.
      const tempEl = () => { const e = document.getElementById('kpiFireTemp'); return { oculta: e.classList.contains('hidden'), txt: e.innerText, title: e.title }; };
      setPensions([]); out.tempSin = tempEl();
      setPensions([{ ...A, amount: 400000, period: 'annual', startYear: START_YEAR, years: 5, indexation: 'none' }]);
      out.tempGrande = { ...tempEl(), fire: fire() };
      // Dos tramos: una temporal grande que acaba y otra que empieza más tarde.
      setPensions([
        { ...A, id: 't1', amount: 400000, period: 'annual', startYear: START_YEAR, years: 3, indexation: 'none' },
        { ...A, id: 't2', amount: 400000, period: 'annual', startYear: START_YEAR + 8, years: 3, indexation: 'none' }]);
      out.tempDos = tempEl();
      // Pequeña: no cambia ningún año, no sale nada.
      setPensions([{ ...A, amount: 50, period: 'monthly', startYear: START_YEAR, years: 5, indexation: 'none' }]); out.tempPequena = tempEl();
      // Una vitalicia que ya cubre todo: la temporal no añade ningún año nuevo.
      setPensions([{ ...A, id: 'v', amount: 400000, period: 'annual', startYear: START_YEAR, years: null, indexation: 'none' },
        { ...A, id: 't', amount: 400000, period: 'annual', startYear: START_YEAR, years: 5, indexation: 'none' }]); out.tempConVitalicia = tempEl();
      // Con y sin la temporal, la cifra principal es la misma.
      setPensions([{ ...A, amount: 400000, period: 'annual', startYear: START_YEAR, years: 5, indexation: 'none' }]); const fConT = fire();
      setPensions([{ ...A, amount: 1, period: 'annual', startYear: START_YEAR, years: 5, indexation: 'none' }]); out.tempMismaCifra = [fConT, fire()];

      // ---- 6. Fichero: ida y vuelta y claves exactas ----
      setPensions([A, B, C]);
      const st = JSON.parse(JSON.stringify(buildStateObject()));
      out.claves = Object.keys(st.otherPensions[0]).join(',');
      applyStateObject(JSON.parse(JSON.stringify(st)));
      const st2 = JSON.parse(JSON.stringify(buildStateObject()));
      out.ida = JSON.stringify(st.otherPensions) === JSON.stringify(st2.otherPensions) && st2.otherPensions.length === 3;
      out.idaAnual = JSON.stringify(Object.values(reports()).map(d => Math.round(d.otherPensions)));
      // Sin la clave no se toca lo que haya; con [] se vacía.
      const antiguo = JSON.parse(JSON.stringify(st)); delete antiguo.otherPensions;
      applyStateObject(antiguo);
      out.antiguo = otherPensions.length;
      const vacio = JSON.parse(JSON.stringify(st)); vacio.otherPensions = [];
      applyStateObject(vacio);
      out.vacio = otherPensions.length;
      applyStateObject(JSON.parse(JSON.stringify(st)));
      // Lo ajeno se recorta
      const sucio = JSON.parse(JSON.stringify(st));
      sucio.otherPensions = [
        { id: 'x<1>', name: 'N'.repeat(200), type: 'inventada', owner: 'p9', amount: -50, period: 'semanal', payments: 13, startYear: 'abc', years: 0, indexation: 'raro', indexPct: 999, taxable: 'quizá' },
        { id: 'x<1>', amount: 100, years: 2.9, payments: 14, taxable: false, indexPct: -3, indexation: 'fixed', owner: 'p2', type: 'alimentos', period: 'monthly', startYear: 2040 },
        { id: 'ok', amount: 5, years: null }
      ];
      applyStateObject(sucio);
      const [s0, s1, s2] = otherPensions;
      out.sucio = { s0, s1, s2, ids: new Set(otherPensions.map(p => p.id)).size, idsOk: otherPensions.every(p => /^[A-Za-z0-9_-]+$/.test(p.id)) };
      // Una restauración de ejemplo no arrastra las del plan anterior.
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      out.trasEjemplo = otherPensions.length;
      return out;
    });

    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    near(r.indep.maxGap, 0, 0.01, `ingreso de las pensiones contra el cálculo independiente (peor año ${r.indep.worst})`);
    assert(r.indep.y3 > 14000 && r.indep.yB0 > 0, 'la viudedad futura y la orfandad deberían estar en sus años');
    assert(r.indep.yB4 < r.indep.yB0 + 20000, 'sanidad de la temporal');
    assert(r.col.th && r.col.tds > 40, `la columna «Otras pensiones» debería pintarse (${JSON.stringify(r.col)})`);
    // IRPF
    near(r.irpf.dExenta, r.irpf.grossE, 0.01, 'una pensión exenta llega entera a caja');
    assert(r.irpf.dTax > 1 && r.irpf.dTax < r.irpf.gross, `una pensión que tributa paga IRPF pero no todo (${r.irpf.dTax} de ${r.irpf.gross})`);
    // Sin pareja
    near(r.sinPareja.otras, 0, 1e-9, 'sin pareja la pensión de P2 no cuenta en la proyección');
    near(r.sinPareja.dNet, 0, 1e-9, 'sin pareja la pensión de P2 no cambia el efectivo');
    assert(r.sinPareja.colHidden, 'sin pareja, con sólo pensiones de P2, no hay columna');
    assert(JSON.stringify(r.sinPareja.evalSerie) === JSON.stringify(r.sinParejaSin), 'sin pareja el optimizador tampoco cuenta la de P2');
    // Motores
    for (const m of r.motores) assert(m.gap < 2, `los dos motores discrepan con pensiones (${m.nombre}): ${m.gap.toFixed(2)} €`);
    assert(r.noEsNoop > 1000, `una pensión tiene que cambiar el patrimonio (${r.noEsNoop})`);
    assert(r.worker.fn && r.worker.data, 'el Worker de Monte Carlo no lleva las otras pensiones: ' + JSON.stringify(r.worker));
    // FIRE
    assert(r.fire.fVit !== r.fire.fSin, `la vitalicia debería adelantar la edad FIRE (${JSON.stringify(r.fire)})`);
    // La temporal no cuenta como renta pasiva mientras dura (si contara, daría FIRE a los 38): sólo mueve la edad por el patrimonio que acumula.
    assert(!/^3[89]|^4[0-3]/.test(r.fire.fTemp), `la temporal no cuenta para FIRE (${JSON.stringify(r.fire)})`);
    // «FIRE mientras cobras la pensión»
    assert(r.tempSin.oculta && r.tempSin.txt === '', `sin pensiones no sale la línea: ${JSON.stringify(r.tempSin)}`);
    assert(!r.tempGrande.oculta && /^FIRE mientras cobras la pensión: de \d{4} a \d{4} \(de los \d+ a los \d+/.test(r.tempGrande.txt), `una temporal grande da un tramo: ${JSON.stringify(r.tempGrande)}`);
    { // La cifra principal sigue siendo la de siempre: la temporal no la adelanta al tramo (la edad FIRE queda después de que se acabe).
      const fin = +/a los (\d+)/.exec(r.tempGrande.txt)[1], fireEdad = parseInt(r.tempGrande.fire);
      assert(!isNaN(fireEdad) && fireEdad > fin + 5, `la cifra principal no cuenta la temporal: ${JSON.stringify(r.tempGrande)}`);
    }
    assert(!r.tempDos.oculta && /^y 1 tramo más: de \d{4} a \d{4}/.test(r.tempDos.title), `dos tramos: el segundo va en el title: ${JSON.stringify(r.tempDos)}`);
    assert(r.tempPequena.oculta, `una temporal que no cambia nada no saca la línea: ${JSON.stringify(r.tempPequena)}`);
    assert(r.tempConVitalicia.oculta, `si la vitalicia ya cubre, la temporal no añade años: ${JSON.stringify(r.tempConVitalicia)}`);
    // Fichero
    assert(r.claves === 'id,name,type,owner,amount,period,payments,startYear,years,indexation,indexPct,taxable', 'claves del fichero: ' + r.claves);
    assert(r.ida, 'exportar → importar no deja la lista idéntica');
    assert(r.antiguo === 3, 'un fichero sin la clave no toca las pensiones que haya: ' + r.antiguo);
    assert(r.vacio === 0, 'un fichero con [] las vacía');
    const { s0, s1, s2 } = r.sucio;
    assert(s0.type === 'otra' && s0.owner === 'p1' && s0.amount === 0 && s0.period === 'monthly' && s0.payments === 12 && s0.years === 1 && s0.indexation === 'none' && s0.indexPct === 50 && s0.taxable === true && s0.name.length === 80, 'recorte de valores ajenos: ' + JSON.stringify(s0));
    assert(Number.isInteger(s0.startYear), 'startYear no numérico cae en un año');
    assert(s1.years === 2 && s1.payments === 14 && s1.taxable === false && s1.indexPct === -3 && s1.owner === 'p2', 'valores válidos se respetan: ' + JSON.stringify(s1));
    assert(s2.years === null, 'years null = vitalicia');
    assert(r.sucio.ids === 3 && r.sucio.idsOk, 'los identificadores se sanean y no se repiten');
    assert(r.trasEjemplo === 0, 'los datos de ejemplo no traen pensiones');

    // ---- 7. Cronograma ----
    const c = await page.evaluate(() => {
      const out = {};
      const pinta = () => { runSimulation(); return document.getElementById('cronogramaBody'); };
      const cuenta = (sel) => document.querySelectorAll('#cronogramaBody ' + sel).length;
      const codes = () => [...document.querySelectorAll('#cronogramaProblems [data-problem]')].map(e => e.dataset.problem).join(',');
      // Lo que sobra tras el retiro se cuenta en el tooltip de su barra: en la lista no sale.
      const enBarra = () => buildCronograma().problems.filter(p => p.bar && [...document.querySelectorAll('#cronogramaBody .crono-bar')].some(b => b.title === p.text)).map(p => p.code).join(',');
      const arma = (st1, retire, opts = {}) => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        careers[1].stages = st1.map(s => ({ type: 'employed', company: s.name, years: s.years, salary: 40000, salaryIncCoupled: true, endType: 'layoff', ...s }));
        careers[2].stages = [{ type: 'employed', company: 'P2', years: 50, salary: 30000, salaryIncCoupled: true, endType: 'voluntary' }];
        careers[1].paroInitMonths = opts.paro ?? 24;
        document.getElementById('retireAge').value = retire; document.getElementById('retireAgeP2').value = 40 + 100;
        document.getElementById('retireAgeP2').value = parseInt(document.getElementById('p2_age').value) + 50;
        otherPensions = (opts.pensions || []).map(normalizeOtherPension);
        pinta();
      };
      const p1age = parseInt(document.getElementById('p1_age').value);
      // Encaja: dos etapas que suman 12 años y retiro a los 12, sin problemas para P1
      arma([{ name: 'Uno', years: 5 }, { name: 'Dos', years: 7 }], p1age + 12);
      out.ok = { stages: cuenta('[data-person="1"] [data-kind="stage"]'), cut: cuenta('[data-person="1"] [data-kind="cut"]'), gap: cuenta('[data-person="1"] [data-kind="gap"]'), p1Problems: [...document.querySelectorAll('#cronogramaProblems li')].filter(l => l.textContent.includes('Tú')).length, retire: cuenta('[data-person="1"] [data-kind="retire"]') };
      // Hueco: una etapa de 3 años y retiro 10 años después
      arma([{ name: 'Solo', years: 3 }], p1age + 10);
      out.hueco = { gap: cuenta('[data-person="1"] [data-kind="gap"]'), codes: codes(), years: buildCronograma().persons[0].gapYears.join(',') };
      // Exceso: etapa de 40 años y retiro a los 10
      arma([{ name: 'Larga', years: 40 }], p1age + 10);
      out.exceso = { cut: cuenta('[data-person="1"] [data-kind="cut"]'), codes: enBarra(), lista: codes(), title: document.querySelector('[data-person="1"] [data-kind="stage"]').title };
      // Etapa que empieza tras el retiro
      arma([{ name: 'Uno', years: 4 }, { name: 'Tarde', years: 5 }], p1age + 2);
      out.tarde = enBarra();
      // Paro que excede lo devengado: 6 meses de paro inicial, 3 años en paro
      arma([{ name: 'Trabajo', years: 1 }, { name: 'Parado', years: 3, type: 'unemployed' }, { name: 'Luego', years: 20 }], p1age + 15, { paro: 6 });
      out.paro = { codes: codes(), unemployed: cuenta('[data-person="1"] [data-stage-type="unemployed"]') };
      // Pensiones en el cronograma + cada una en su participante
      arma([{ name: 'Uno', years: 12 }], p1age + 12, { pensions: [
        { id: 'q1', name: 'Viudedad', type: 'viudedad', owner: 'p1', amount: 900, startYear: START_YEAR + 20, years: null },
        { id: 'q2', name: 'Orfandad', type: 'orfandad', owner: 'p2', amount: 300, startYear: START_YEAR + 3, years: 5 },
      ] });
      out.pens = { p1: cuenta('[data-person="1"] [data-kind="pension"]'), p2: cuenta('[data-person="2"] [data-kind="pension"]'), pub: cuenta('[data-kind="public"]'), tabla: cuenta('table.crono-table tbody tr') };
      // Sin pareja: sólo un bloque
      document.getElementById('exp_hasPartner').value = 'no'; togglePartnerAndRun();
      out.sinPareja = { personas: cuenta('.crono-person'), aviso: codes() };
      // Se actualiza al cambiar una etapa
      document.getElementById('exp_hasPartner').value = 'yes'; togglePartnerAndRun();
      const antes = cuenta('[data-person="1"] [data-kind="stage"]');
      addJobStage(1);
      out.actualiza = { antes, despues: cuenta('[data-person="1"] [data-kind="stage"]') };
      // Nombres con HTML no inyectan nada
      careers[1].stages[0].company = '<img src=x onerror=window.__xss=1>'; otherPensions[0].name = '<b id=inyectado>x</b>';
      pinta();
      out.xss = { img: cuenta('img'), inyectado: !!document.getElementById('inyectado'), xss: window.__xss === 1 };
      return out;
    });
    assert(errors.length === 0, 'errores de consola en el cronograma: ' + errors.join(' | '));
    assert(c.ok.stages === 2 && c.ok.cut === 0 && c.ok.gap === 0 && c.ok.retire === 1 && c.ok.p1Problems === 0, 'cronograma sin problemas: ' + JSON.stringify(c.ok));
    assert(c.hueco.gap === 1 && c.hueco.codes.includes('gap') && c.hueco.years.split(',').length >= 5, 'el hueco se pinta y se señala: ' + JSON.stringify(c.hueco));
    assert(c.exceso.cut === 1 && c.exceso.codes.includes('exceeds') && !c.exceso.lista.includes('exceeds') && /DESPUÉS DE TU RETIRO NO CUENTAN/.test(c.exceso.title), 'el exceso se pinta y se señala: ' + JSON.stringify(c.exceso));
    assert(c.tarde.includes('afterRetire'), 'etapa posterior al retiro señalada: ' + c.tarde);
    assert(c.paro.unemployed === 1 && c.paro.codes.includes('paro'), 'paro que excede lo devengado señalado: ' + JSON.stringify(c.paro));
    assert(c.pens.p1 === 1 && c.pens.p2 === 1 && c.pens.pub === 2 && c.pens.tabla > 6, 'pensiones y tabla resumen: ' + JSON.stringify(c.pens));
    assert(c.sinPareja.personas === 1, 'sin pareja sólo hay un participante: ' + JSON.stringify(c.sinPareja));
    assert(c.actualiza.despues === c.actualiza.antes + 1, 'el cronograma sigue a las etapas: ' + JSON.stringify(c.actualiza));
    assert(c.xss.img === 0 && !c.xss.inyectado && !c.xss.xss, 'nombres con HTML sin inyección: ' + JSON.stringify(c.xss));

    return `pensiones al céntimo · IRPF con y sin taxable · motores ≤2 € en 3 escenarios · fichero ida y vuelta · cronograma con hueco, exceso y paro`;
  } finally { await browser.close(); }
}
