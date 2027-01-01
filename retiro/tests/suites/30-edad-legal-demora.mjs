// Edad de jubilación legal, jubilación demorada, texto del cronograma, ficha de etapa y pensiones
// que no son de jubilación por persona. Lo que fija esta suite:
//  - la pensión pública empieza cuando se cumplen las dos cosas, edad legal Y retiro: retirarse
//    antes no la adelanta (como siempre), retirarse después la cobra al retirarse, no a los 67
//    mientras se sigue trabajando;
//  - cada año completo trabajado después de la edad legal suma un 4% (art. 210.2 LGSS) y el
//    resultado respeta la pensión máxima;
//  - la edad legal es un parámetro (63-70, 67 por defecto) que viaja en `macro.legalPensionAge`;
//    un fichero sin la clave es 67;
//  - los dos motores (proyección y optimizador) coinciden con todo ello, y el Worker lleva las
//    funciones nuevas;
//  - la edad legal no mueve el rescate de los planes de pensiones (`LEGAL_PENSION_AGE`, 67);
//  - «tras tu retiro» y empieza la pensión donde empieza de verdad.
export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    const r = await page.evaluate(() => {
      const out = {};
      const reports = () => Object.fromEntries(Object.values(annualReportsData).map(d => [d.year, d]));
      const inf = () => numParam('pensionGrowthParam', 2.0) / 100;
      const reset = () => applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      const plan = (retire1, retire2, legal) => {
        reset();
        // Carreras largas: nadie se queda sin etapa antes de retirarse, y con tantos años cotizados
        // la pensión existe en cualquier edad de retiro.
        careers[1].stages = [{ type: 'employed', company: 'Larga', years: 40, salary: 45000, salaryIncCoupled: true, endType: 'voluntary' }];
        careers[2].stages = [{ type: 'employed', company: 'Larga2', years: 40, salary: 30000, salaryIncCoupled: true, endType: 'voluntary' }];
        if (legal !== undefined) document.getElementById('legalPensionAgeParam').value = legal;
        document.getElementById('retireAge').value = retire1;
        document.getElementById('retireAgeP2').value = retire2;
        runSimulation();
      };
      // Edad de cada persona el primer año con pensión: ageStr es «P1 / P2» (o sólo P1 sin pareja).
      const firstAge = (key) => {
        const f = Object.values(annualReportsData).find(d => d[key] > 0);
        return f ? { year: f.year, age: parseInt(f.ageStr), age2: parseInt(String(f.ageStr).split('/').pop()) } : null;
      };
      const p1age = parseInt(document.getElementById('p1_age').value);
      const p2age = parseInt(document.getElementById('p2_age').value);
      out.edades = [p1age, p2age];

      // ---- 1. Por defecto, 67 ----
      out.defecto = document.getElementById('legalPensionAgeParam').value;
      // Retiro ANTES de la edad legal: la pensión empieza a la legal, como siempre.
      plan(60, 60);
      out.antes = { p1: firstAge('publicPensionP1'), p2: firstAge('publicPensionP2') };
      // Retiro DESPUÉS de la edad legal: empieza al retirarse (no a los 67 mientras se trabaja).
      plan(69, 69);
      out.despues = { p1: firstAge('publicPensionP1'), p2: firstAge('publicPensionP2') };
      // Y no hay pensión el año anterior al retiro, aunque ya haya cumplido la edad legal.
      const rep69 = reports();
      out.trabajando = Object.values(rep69).filter(d => parseInt(d.ageStr) >= 67 && parseInt(d.ageStr) < 69).map(d => d.publicPensionP1);

      // ---- 1b. El año del retiro la pensión va a medias (sueldo a medias + pensión a medias = un año) ----
      const ratio = (r1, r2) => {
        plan(r1, r2, 67);
        const rep = reports(); const y0 = START_YEAR + (r1 - p1age);
        return { ini: rep[y0].publicPensionP1, sig: rep[y0 + 1].publicPensionP1, ant: rep[y0 - 1].publicPensionP1, g: 1 + inf() };
      };
      out.mitad = ratio(68, 66);
      out.mitadIgual = ratio(67, 66);
      out.antesLegal = ratio(60, 66);
      // El optimizador ve la misma pensión a medias (coinciden los patrimonios: ver los motores de abajo)

      // ---- 2. Demora: 4% por año completo, contra un cálculo independiente ----
      plan(69, 69);
      const y1 = rep69;
      const yearAt69 = START_YEAR + (69 - p1age);
      const yrs = getParticipantContributedYears(1, 69), avg = getParticipantAvgSalary(1, 69);
      const base = calculatePublicPensionDetails(yrs, avg, 0);
      const con = calculatePublicPensionDetails(yrs, avg, 2);
      out.demora = {
        base: base.grossAnnual, con: con.grossAnnual, ratio: con.computedWithDelay / base.computed, pct: con.delayPct, delayYears: con.delayYears,
        capped: con.capped,
        motor: y1[yearAt69].publicPensionP1,
        esperado: calculatePublicPensionDetails(yrs, avg, 2).grossAnnual * Math.pow(1 + inf(), yearAt69 - START_YEAR) * (yearAt69 === START_YEAR ? getRemainingYearFraction() : 1) * 0.5,  // año del retiro: a medias
        // Un año suelto de demora no cuenta si no está completo: 67 -> retiro a 68 son 1 año.
        dias: [publicPensionDelayYears(67, 67), publicPensionDelayYears(67, 68), publicPensionDelayYears(67, 66), publicPensionDelayYears(65, 70), publicPensionDelayYears(67, 67.9)]
      };
      // Con la pensión máxima: el 4% no la supera.
      const alta = calculatePublicPensionDetails(40, 200000, 3);
      out.tope = { gross: alta.grossAnnual, max: PENSION_MAXIMA_INICIAL, capped: alta.capped };
      // Sin derecho (menos de 15 años): no hay pensión que mejorar.
      out.sinDerecho = calculatePublicPensionDetails(10, 40000, 3).grossAnnual;
      // Sin demora es bit a bit lo de siempre
      out.sinDemoraIgual = calculatePublicPensionDetails(31, 40000).grossAnnual === calculatePublicPensionDetails(31, 40000, 0).grossAnnual;

      // ---- 3. Edad legal 65 por parámetro ----
      plan(63, 63, 65);
      out.legal65antes = { p1: firstAge('publicPensionP1') };
      plan(66, 66, 65);   // retiro 66, legal 65: demora de 1 año, empieza a los 66
      const rep66 = reports();
      out.legal65despues = { p1: firstAge('publicPensionP1'), pct: calculatePublicPensionDetails(getParticipantContributedYears(1, 66), getParticipantAvgSalary(1, 66), publicPensionDelayYears(65, 66)).delayPct };
      // El rescate de planes de pensiones sigue en 67 (no se mezclan los dos conceptos).
      out.rescate = { constante: LEGAL_PENSION_AGE, desbloqueo66: pensionUnlockedByOwner(66, 66, true, { 1: 0, 2: 0 }).any, desbloqueo67: pensionUnlockedByOwner(67, 67, true, { 1: 0, 2: 0 }).any };
      // Fuera de rango o con basura: se recorta
      out.norm = [normalizeLegalPensionAge(50), normalizeLegalPensionAge(99), normalizeLegalPensionAge('65.4'), normalizeLegalPensionAge(''), normalizeLegalPensionAge(null), normalizeLegalPensionAge('abc'), normalizeLegalPensionAge(undefined), normalizeLegalPensionAge(true)];

      // ---- 4. Los dos motores coinciden ----
      const motores = (nombre, r1, r2, legal, ajuste) => {
        plan(r1, r2, legal);
        if (ajuste) { ajuste(); runSimulation(); }
        const a = parseInt(document.getElementById('retireAge').value), b = parseInt(document.getElementById('retireAgeP2').value);
        const opt = {}; evaluateRetirementSafety(a, b, { collect: true }).series.forEach(p => { opt[p.year] = p.realNW; });
        const gap = Object.values(annualReportsData).filter(d => opt[d.year] !== undefined).reduce((m, d) => Math.max(m, Math.abs(d.endRealNW - opt[d.year])), 0);
        return { nombre, gap, n: Object.keys(opt).length };
      };
      out.motores = [
        motores('retiro tras la edad legal', 69, 68, 67),
        motores('edad legal 65 y retiro a los 64/66', 64, 66, 65),
        motores('retiro antes (sin demora)', 55, 52, 67),
        motores('edad legal 70', 66, 66, 70),
        motores('sin pareja', 69, 69, 67, () => { document.getElementById('exp_hasPartner').value = 'no'; togglePartnerAndRun(); }),
      ];
      document.getElementById('exp_hasPartner').value = 'yes'; togglePartnerAndRun();
      out.worker = { fn: ['normalizeLegalPensionAge', 'publicPensionStartAge', 'publicPensionDelayYears'].every(n => buildMcWorkerSource().includes('function ' + n)), consts: buildMcWorkerSource().includes('DELAYED_RETIREMENT_BONUS_PER_YEAR') };
      // El Worker pasa por los mismos parámetros: readSimParams lleva la edad legal.
      document.getElementById('legalPensionAgeParam').value = 65;
      out.params = readSimParams().legalPensionAge;

      // ---- 5. Retiro seguro y patrimonio al retiro responden a la edad legal ----
      plan(69, 69, 67);
      const nw67 = document.getElementById('kpiRetireRealNW').innerText;
      plan(69, 69, 70);
      const nw70 = document.getElementById('kpiRetireRealNW').innerText;
      out.nwRetiro = [nw67, nw70];
      plan(69, 69, 63);
      const d63 = reports(); plan(69, 69, 70); const d70 = reports();
      const yy = START_YEAR + 40;
      out.legal63vs70 = [d63[yy] && d63[yy].endRealNW, d70[yy] && d70[yy].endRealNW];
      out.demoraEnMotor = [d63[START_YEAR + (69 - p1age)].publicPensionP1, d70[START_YEAR + (69 - p1age)].publicPensionP1];

      // ---- 6. Fichero ----
      plan(60, 60, 65);
      const st = JSON.parse(JSON.stringify(buildStateObject()));
      out.fichero = { clave: st.macro.legalPensionAge };
      reset();
      document.getElementById('legalPensionAgeParam').value = 70;
      applyStateObject(JSON.parse(JSON.stringify(st)));
      out.ficheroVuelta = document.getElementById('legalPensionAgeParam').value;
      // Sin la clave: 67 (un fichero de Balance o antiguo no trae la edad legal)
      const sin = JSON.parse(JSON.stringify(st)); delete sin.macro.legalPensionAge;
      document.getElementById('legalPensionAgeParam').value = 65;
      applyStateObject(sin);
      out.ficheroSinClave = document.getElementById('legalPensionAgeParam').value;
      // Valor ajeno: se recorta
      const raro = JSON.parse(JSON.stringify(st)); raro.macro.legalPensionAge = 99;
      applyStateObject(raro);
      out.ficheroRaro = document.getElementById('legalPensionAgeParam').value;
      // Ida y vuelta: la proyección sale idéntica
      plan(69, 66, 65);
      const antes = JSON.stringify(Object.values(annualReportsData).map(d => [Math.round(d.endRealNW), Math.round(d.publicPension)]));
      applyStateObject(JSON.parse(JSON.stringify(buildStateObject())));
      const despues = JSON.stringify(Object.values(annualReportsData).map(d => [Math.round(d.endRealNW), Math.round(d.publicPension)]));
      out.ida = antes === despues;
      return out;
    });
    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));

    // 1. Inicio de la pensión
    assert(r.defecto === '67', 'la edad legal por defecto es 67: ' + r.defecto);
    assert(r.antes.p1 && r.antes.p1.age === 67 && r.antes.p2.age2 === 67, 'retirándose antes de la edad legal la pensión empieza a la legal: ' + JSON.stringify(r.antes));
    assert(r.despues.p1 && r.despues.p1.age === 69 && r.despues.p2.age2 === 69, 'retirándose después de la edad legal la pensión empieza al retirarse: ' + JSON.stringify(r.despues));
    assert(r.trabajando.length >= 2 && r.trabajando.every(v => v === 0), 'mientras sigues trabajando no cobras la pública: ' + JSON.stringify(r.trabajando));
    near(r.mitad.ini / r.mitad.sig, 0.5 / r.mitad.g, 1e-9, 'el año del retiro (retiro > edad legal) la pensión es la mitad: sueldo a medias + pensión a medias suman un año');
    assert(r.mitad.ant === 0, 'el año anterior al retiro no hay pensión');
    near(r.mitadIgual.ini / r.mitadIgual.sig, 0.5 / r.mitadIgual.g, 1e-9, 'retiro justo a la edad legal: también a medias');
    near(r.antesLegal.ini / r.antesLegal.sig, 1 / r.antesLegal.g, 1e-9, 'retirándose antes de la edad legal el primer año de pensión va entero (sin cambios)');
    // 2. Demora
    near(r.demora.ratio, 1.08, 1e-9, 'dos años de demora son un +8% sobre la pensión calculada');
    near(r.demora.pct, 8, 1e-9, 'el porcentaje de demora que se enseña');
    assert(r.demora.delayYears === 2, 'años de demora');
    assert(r.demora.con >= r.demora.base * 1.0 - 1e-6, 'la demora no baja la pensión');
    near(r.demora.motor, r.demora.esperado, 0.01, 'la proyección cobra la pensión con demora (contra el cálculo independiente)');
    assert(r.demora.dias.join() === '0,1,0,5,0', 'años completos de demora: ' + r.demora.dias.join());
    near(r.tope.gross, r.tope.max, 1e-6, 'con la demora la pensión no supera la máxima');
    assert(r.tope.capped, 'se marca como topada');
    assert(r.sinDerecho === 0, 'sin 15 años cotizados no hay pensión que mejorar');
    assert(r.sinDemoraIgual, 'sin demora el cálculo no cambia');
    // 3. Edad legal 65
    assert(r.legal65antes.p1.age === 65, 'con edad legal 65 y retiro a los 63 la pensión empieza a los 65: ' + JSON.stringify(r.legal65antes));
    assert(r.legal65despues.p1.age === 66 && r.legal65despues.pct === 4, 'con edad legal 65 y retiro a los 66: empieza a los 66 con +4%: ' + JSON.stringify(r.legal65despues));
    assert(r.rescate.constante === 67 && !r.rescate.desbloqueo66 && r.rescate.desbloqueo67, 'el rescate de los planes sigue en 67 con edad legal 65: ' + JSON.stringify(r.rescate));
    assert(r.norm.join() === '63,70,65,67,67,67,67,67', 'normalización de la edad legal: ' + r.norm.join());
    assert(r.params === 65, 'readSimParams lleva la edad legal: ' + r.params);
    // 4. Motores
    for (const m of r.motores) assert(m.n > 20 && m.gap < 2, `los dos motores discrepan (${m.nombre}): ${m.gap.toFixed(2)} €`);
    assert(r.worker.fn && r.worker.consts, 'el Worker de Monte Carlo no lleva las funciones nuevas: ' + JSON.stringify(r.worker));
    // 5. Efecto
    assert(r.nwRetiro[0] !== undefined && r.legal63vs70[0] !== r.legal63vs70[1], `la edad legal tiene que mover la proyección: ${JSON.stringify(r.legal63vs70)}`);
    assert(r.demoraEnMotor[0] > 0 && r.demoraEnMotor[1] === 0, `con edad legal 63 y retiro a los 69 la pensión ya corre a los 69; con edad legal 70 todavía no: ${JSON.stringify(r.demoraEnMotor)}`);
    // 6. Fichero
    assert(r.fichero.clave === 65, 'el fichero guarda macro.legalPensionAge: ' + JSON.stringify(r.fichero));
    assert(r.ficheroVuelta === '65', 'el fichero restituye la edad legal: ' + r.ficheroVuelta);
    assert(r.ficheroSinClave === '67', 'un fichero sin la clave deja 67: ' + r.ficheroSinClave);
    assert(r.ficheroRaro === '70', 'un valor fuera de rango se recorta: ' + r.ficheroRaro);
    assert(r.ida, 'exportar → importar no cambia la proyección con edad legal y demora');


    // ---- 7. Cronograma: texto claro y pensión donde empieza de verdad ----
    const c = await page.evaluate(() => {
      const out = {};
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      const age1 = parseInt(document.getElementById('p1_age').value);
      const p2 = parseInt(document.getElementById('p2_age').value);
      careers[1].stages = [{ type: 'employed', company: 'Larga', years: 40, salary: 40000, salaryIncCoupled: true, endType: 'voluntary' }];
      careers[2].stages = [{ type: 'employed', company: 'P2', years: 50, salary: 30000, salaryIncCoupled: true, endType: 'voluntary' }];
      const retire = (a) => { document.getElementById('retireAge').value = a; document.getElementById('retireAgeP2').value = p2 + 50; runSimulation(); };
      const pub = () => document.querySelector('[data-person="1"] [data-kind="public"]');
      // Retiro a los 68: la etapa llega hasta 2066 y los años siguientes al retiro no cuentan.
      retire(68);
      const problema = [...document.querySelectorAll('#cronogramaProblems [data-problem="exceeds"]')].map(e => e.textContent.trim());
      out.texto = {
        problema: problema[0],
        barra: document.querySelector('[data-person="1"] [data-kind="cut"] small')?.textContent,
        leyenda: !!document.querySelector('.crono-legend') || /Después de tu retiro \(no cuenta\)/.test(document.getElementById('cronogramaBody').textContent),
        tituloCorte: document.querySelector('[data-person="1"] [data-kind="cut"]')?.title,
        recortada: /ecortada/.test(document.getElementById('cronogramaBody').textContent) || /motor la corta/i.test(document.getElementById('cronogramaBody').innerHTML),
        retireYear: START_YEAR + (68 - age1)
      };
      // La pensión empieza al retirarse (68), con demora de 1 año, y lo dice el título.
      out.pub68 = { title: pub().title, x0: buildCronograma().persons[0].pub.x0, retireX: buildCronograma().persons[0].retireX, esperado: START_YEAR + (68 - age1) };
      // Retiro antes de la edad legal: desde los 67, sin demora.
      retire(60);
      out.pub60 = { title: pub().title, x0: buildCronograma().persons[0].pub.x0, esperado: START_YEAR + (67 - age1) };
      // Con edad legal 65 y retiro a los 70: 5 años de demora, +20%.
      document.getElementById('legalPensionAgeParam').value = 65;
      retire(70);
      out.pub70 = { title: pub().title };
      return out;
    });
    assert(errors.length === 0, 'errores de consola en el cronograma: ' + errors.join(' | '));
    assert(/^Tú: la etapa «Larga» llega hasta \d{4}, pero te retiras a los 68 \(\d{4}\): los años siguientes no cuentan\.$/.test(c.texto.problema) || /la etapa «Larga» llega hasta \d{4}, pero te retiras a los 68 \(\d{4}\): los años siguientes no cuentan\.$/.test(c.texto.problema), 'aviso de la etapa que sigue tras el retiro: ' + c.texto.problema);
    assert(c.texto.barra === 'tras tu retiro', 'texto de la barra rayada: ' + c.texto.barra);
    // Sin leyenda: lo que explicaba va rotulado en las propias barras (la 31 repasa el resto).
    assert(!c.texto.leyenda, 'el cronograma ya no lleva leyenda');
    assert(/DESPUÉS DE TU RETIRO NO CUENTAN/.test(c.texto.tituloCorte), 'el tramo tras el retiro lo explica su título: ' + c.texto.tituloCorte);
    assert(!c.texto.recortada, 'no queda «recortada» ni «el motor la corta» en el cronograma');
    near(c.pub68.x0, c.pub68.retireX, 1e-9, 'la barra de la pensión pública empieza en la línea de retiro (68), ni antes ni a los 67');
    assert(c.pub68.x0 >= c.pub68.esperado, 'y no antes del año del retiro');
    assert(/desde los 68, \+4 % por demora/.test(c.pub68.title), 'el título dice la edad real y la demora: ' + c.pub68.title);
    near(c.pub60.x0, c.pub60.esperado, 1e-9, 'retirándose antes de la edad legal empieza a los 67');
    assert(/desde los 67 \(/.test(c.pub60.title) && !/demora/.test(c.pub60.title), 'sin demora el título no la menciona: ' + c.pub60.title);
    assert(/desde los 70, \+20 % por demora/.test(c.pub70.title), 'edad legal 65 y retiro a los 70: +20%: ' + c.pub70.title);

    // ---- 8. Pensiones que no son de jubilación, por persona ----
    const q = await page.evaluate(() => {
      const out = {};
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      otherPensions = []; runSimulation();
      out.global = !!document.getElementById('otherPensionsCard');
      out.sinCampoTitular = null;
      // Botón de cada apartado, dentro de la tarjeta de su persona
      const sec = (o) => document.getElementById('otherPensionsSection_' + o);
      out.dentro = { p1: document.getElementById('p1_stages_container').parentElement.contains(sec('p1')), p2: document.getElementById('p2_career_card').contains(sec('p2')) };
      sec('p2').querySelector('button').click();
      out.trasP2 = otherPensions.map(p => p.owner).join();
      sec('p1').querySelector('button').click();
      sec('p1').querySelector('button').click();
      out.trasP1 = otherPensions.map(p => p.owner).join();
      out.listas = { p1: document.querySelectorAll('#otherPensionsContainer_p1 [data-other-pension]').length, p2: document.querySelectorAll('#otherPensionsContainer_p2 [data-other-pension]').length };
      out.titular = [...document.querySelectorAll('[data-other-pension]')].some(e => /Titular/.test(e.textContent));
      // Un cambio en una pensión de P2 la deja en P2
      const idP2 = otherPensions.find(p => p.owner === 'p2').id;
      updateOtherPension(idP2, 'amount', 1234);
      out.p2sigue = otherPensions.find(p => p.id === idP2).owner;
      // El fichero conserva owner
      const st = JSON.parse(JSON.stringify(buildStateObject()));
      out.fichero = st.otherPensions.map(p => p.owner).join();
      out.claves = Object.keys(st.otherPensions[0]).join(',');
      // Sin pareja, el apartado de P2 no se ve y su pensión no cuenta
      document.getElementById('exp_hasPartner').value = 'no'; togglePartnerAndRun();
      out.sinPareja = { oculto: document.getElementById('p2_career_card').classList.contains('hidden'), cuenta: otherPensionsAt(otherPensions.filter(enPlan), START_YEAR + 3, 1, 0.02).p2 };
      return out;
    });
    assert(errors.length === 0, 'errores de consola con las pensiones por persona: ' + errors.join(' | '));
    assert(!q.global, 'la tarjeta global de pensiones ya no existe');
    assert(q.dentro.p1 && q.dentro.p2, 'cada lista vive en la carrera de su persona: ' + JSON.stringify(q.dentro));
    assert(q.trasP2 === 'p2', 'añadir en el apartado de P2 crea owner:p2: ' + q.trasP2);
    assert(q.trasP1 === 'p2,p1,p1', 'añadir en el apartado de P1 crea owner:p1: ' + q.trasP1);
    assert(q.listas.p1 === 2 && q.listas.p2 === 1, 'cada persona ve sólo las suyas: ' + JSON.stringify(q.listas));
    assert(!q.titular, 'la ficha ya no pregunta «Titular»');
    assert(q.p2sigue === 'p2', 'editar una pensión no cambia su titular');
    assert(q.fichero === 'p2,p1,p1' && q.claves === 'id,name,type,owner,amount,period,payments,startYear,years,indexation,indexPct,taxable', 'el fichero no cambia de formato: ' + q.fichero + ' ' + q.claves);
    assert(q.sinPareja.oculto && q.sinPareja.cuenta === 0, 'sin pareja el apartado de P2 se oculta y su pensión no cuenta: ' + JSON.stringify(q.sinPareja));

    // ---- 9. Ficha de etapa: grupos, y lo que no aplica no se ve ----
    const f = await page.evaluate(() => {
      const out = {};
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      const card = () => document.querySelector('[data-stage-card="1-0"]');
      const campos = () => [...card().querySelectorAll('[onchange*="updateStage(1, 0"]')].map(e => /'(\w+)'/.exec(e.getAttribute('onchange'))[1]);
      const grupos = () => [...card().querySelectorAll('[data-group]')].map(e => e.dataset.group);
      const set = (patch) => { Object.assign(careers[1].stages[0], patch); runSimulation(); };
      set({ type: 'employed', endType: 'layoff', empPensionPct: 0, compPensionPct: 0, pensionPlanEnabled: false });
      out.empleado = { grupos: grupos(), campos: campos() };
      // Voluntaria: no hay despido que calcular
      set({ endType: 'voluntary' }); out.voluntaria = campos();
      // Sin aportaciones no salen ni seguro de destino ni casilla de plan
      out.sinAportar = campos();
      set({ endType: 'layoff', empPensionPct: 5 }); out.conEmpleado = campos();
      set({ compPensionPct: 3 }); out.conEmpresa = campos();
      set({ pensionPlanEnabled: true }); out.conPlan = campos();
      // El valor oculto se conserva
      set({ endType: 'voluntary', layoffDays: 41, tenureBefore: 7 });
      out.conservado = [careers[1].stages[0].layoffDays, careers[1].stages[0].tenureBefore];
      set({ type: 'freelance' }); out.autonomo = { grupos: grupos(), campos: campos() };
      set({ type: 'unemployed' }); out.paro = { grupos: grupos(), campos: campos() };
      // Tres columnas lado a lado en escritorio, apiladas en móvil (≤ 640 px); sólo las que aplican.
      set({ type: 'employed', endType: 'layoff', empPensionPct: 5, compPensionPct: 3, pensionPlanEnabled: true });
      const cajas = () => ['sueldo', 'despido', 'ahorro'].map(g => { const r = card().querySelector(`[data-group="${g}"]`).getBoundingClientRect(); return { g, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }; });
      const cab = () => { const r = card().querySelector('[data-group="cabecera"]').getBoundingClientRect(); return Math.round(r.height); };
      out.cajasEscritorio = cajas();
      out.cabeceraEscritorio = cab();
      out.titulos = ['sueldo', 'despido', 'ahorro'].map(g => card().querySelector(`[data-group="${g}"] > div`).textContent.trim());
      out.columnasAutonomo = (set({ type: 'freelance' }), card().querySelector('.etapa-cols').dataset.columnas);
      out.columnasParo = (set({ type: 'unemployed' }), card().querySelectorAll('.etapa-cols').length);
      set({ type: 'employed' });
      return out;
    });
    assert(errors.length === 0, 'errores de consola en la ficha de etapa: ' + errors.join(' | '));
    assert(f.empleado.grupos.join() === 'cabecera,sueldo,despido,ahorro', 'grupos de la ficha: ' + f.empleado.grupos.join());
    const tiene = (arr, ...k) => k.every(x => arr.includes(x));
    assert(tiene(f.empleado.campos, 'type', 'company', 'years', 'salary', 'salaryInc', 'salaryIncCoupled', 'rsus', 'benefits', 'endType', 'layoffDays', 'tenureBefore', 'empPensionPct', 'compPensionPct'), 'la ficha conserva todos los campos: ' + f.empleado.campos.join());
    assert(!f.empleado.campos.includes('targetAssetId') && !f.empleado.campos.includes('pensionPlanEnabled'), 'sin aportaciones no hay seguro de destino ni casilla de plan: ' + f.empleado.campos.join());
    assert(!f.voluntaria.includes('layoffDays') && !f.voluntaria.includes('tenureBefore') && f.voluntaria.includes('endType'), 'una salida voluntaria no pide días de despido ni antigüedad: ' + f.voluntaria.join());
    assert(f.conEmpleado.includes('targetAssetId') && !f.conEmpleado.includes('pensionPlanEnabled'), 'con aportación del empleado sale el seguro de destino: ' + f.conEmpleado.join());
    assert(f.conEmpresa.includes('pensionPlanEnabled') && !f.conEmpresa.includes('planTargetAssetId'), 'con aportación de empresa sale la casilla del plan de empleo: ' + f.conEmpresa.join());
    assert(f.conPlan.includes('planTargetAssetId'), 'con el plan marcado sale el plan de destino: ' + f.conPlan.join());
    assert(f.conservado.join() === '41,7', 'ocultar un campo no borra su valor: ' + f.conservado.join());
    assert(f.autonomo.grupos.join() === 'cabecera,sueldo' && f.autonomo.campos.includes('freelanceExpenses') && !f.autonomo.campos.includes('rsus'), 'autónomo: sin despido, aportaciones ni RSUs: ' + JSON.stringify(f.autonomo));
    assert(f.paro.grupos.join() === 'cabecera,paro' && !f.paro.campos.includes('salary'), 'paro: sólo cabecera y prestación: ' + JSON.stringify(f.paro));

    // Tres columnas a lado a lado en escritorio: misma fila, de izquierda a derecha, y un solo título pequeño por columna.
    const ye = f.cajasEscritorio;
    assert(ye.every(b => b.y === ye[0].y) && ye[0].x < ye[1].x && ye[1].x < ye[2].x, 'en escritorio Sueldo, Despido y Ahorro van lado a lado: ' + JSON.stringify(ye));
    assert(f.titulos.join() === 'Sueldo,Despido,Ahorro para la jubilación', 'títulos de las columnas: ' + f.titulos.join());
    assert(f.columnasAutonomo === '1' && f.columnasParo === 0, `autónomo tiene una columna y paro, solo la cabecera: ${f.columnasAutonomo} ${f.columnasParo}`);
    // En móvil (≤ 640 px) se apilan.
    await page.setViewportSize({ width: 390, height: 800 });
    const m = await page.evaluate(() => {
      careers[1].stages[0].type = 'employed'; runSimulation();
      const card = document.querySelector('[data-stage-card="1-0"]');
      const cajas = ['sueldo', 'despido', 'ahorro'].map(g => { const r = card.querySelector(`[data-group="${g}"]`).getBoundingClientRect(); return { y: Math.round(r.top), x: Math.round(r.left) }; });
      return { cajas, desborda: document.documentElement.scrollWidth > window.innerWidth + 1 };
    });
    assert(m.cajas[0].y < m.cajas[1].y && m.cajas[1].y < m.cajas[2].y && m.cajas.every(b => b.x === m.cajas[0].x), 'a 390 px las columnas se apilan: ' + JSON.stringify(m.cajas));
    assert(!m.desborda, 'a 390 px la página no desborda en horizontal');
    await page.setViewportSize({ width: 1280, height: 720 });

    return `pensión desde edad legal Y retiro · demora 4%/año con tope · edad legal 63-70 por parámetro · fichero con y sin clave · motores ≤2 € en 5 escenarios`;
  } finally { await browser.close(); }
}
