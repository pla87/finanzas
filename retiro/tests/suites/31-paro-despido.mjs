// La prestación por desempleo tras una etapa de cuenta ajena, y cómo la cuenta el cronograma.
// Lo que fija esta suite, con cifras contra un cálculo hecho a mano (no contra el propio motor):
//  - un despido seguido de un hueco sin etapa (o de una etapa de paro) cobra la prestación
//    devengada: 6 meses el año del despido al 70 %, y los que queden de lo devengado los años
//    siguientes al 60 %, con el tope mensual; todo ello aparece en la columna Pensión / Paro del
//    Cash Flow y los dos motores (proyección y optimizador) dan el mismo patrimonio;
//  - un despido seguido directamente de otra etapa de trabajo NO cobra paro (no se cobra
//    trabajando) y ese año se trabaja entero; la indemnización sí se paga;
//  - una salida voluntaria no cobra paro por el tiempo sin trabajo que le sigue (hueco o etapa de
//    paro), y el devengo ya acumulado sigue ahí para un despido posterior;
//  - tras el retiro no se cobra paro por un hueco anterior;
//  - el cronograma cuenta lo mismo que los motores: «Paro (N meses de prestación)» mientras dura
//    la prestación y «sin etapa» sólo después, con el aviso del hueco diciendo cuánto cubre;
//  - «adelanta el retiro», en el aviso del hueco, es un botón que pone el retiro en el final de lo último
//    pagado (última etapa con ingresos más los meses de prestación): recalcula, se maneja con el teclado,
//    deja el foco en los avisos y no sale si no hay nada pagado o nada que adelantar;
//  - el cronograma ya no lleva leyenda: cada cosa va rotulada, con un solo eje «edad (año)» por
//    participante cuyas marcas no se pisan ni a 390 px.
export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    const r = await page.evaluate(() => {
      const out = { escenarios: {} };
      const a1 = parseInt(document.getElementById('p1_age').value);
      const a2 = parseInt(document.getElementById('p2_age').value);
      out.inflacion = numParam('inflationParam', 2.0) / 100;
      out.tope = PARO_MONTHLY_CAP_TODAY;
      out.edad = a1;
      const etapa = (o) => ({ type: 'employed', company: 'E', years: 3, salary: 18000, salaryIncCoupled: true, endType: 'layoff', layoffDays: 33, tenureBefore: 0, rsus: 0, benefits: 0, empPensionPct: 0, compPensionPct: 0, ...o });
      const celda = (year) => {
        const tr = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => t.querySelector('td')?.innerText.trim().startsWith(String(year)));
        const td = tr && tr.querySelector('td[data-col="paro-pension"]');
        return td ? parseInt(td.innerText.replace(/\D/g, '') || '0', 10) : null;
      };
      const tip = (year) => {
        const tr = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => t.querySelector('td')?.innerText.trim().startsWith(String(year)));
        return tr ? (tr.querySelectorAll('td')[2].getAttribute('title') || '') : '';
      };
      const escenario = (nombre, stages, retire, paroInit) => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        careers[1].stages = stages.map(etapa);
        careers[2].stages = [etapa({ company: 'P2', years: 60, salary: 30000, endType: 'voluntary' })];
        document.getElementById('p1_paro_init').value = paroInit;
        document.getElementById('retireAge').value = a1 + retire;
        document.getElementById('retireAgeP2').value = a2 + 30;
        runSimulation();
        const rep = Object.values(annualReportsData).filter(d => d.year <= START_YEAR + retire + 1);
        const filas = rep.map(d => ({ year: d.year, paro: d.paroP1, meses: d.paroMonthsP1, celda: celda(d.year), pub: d.publicPensionP1 }));
        const opt = {}; evaluateRetirementSafety(a1 + retire, a2 + 30, { collect: true }).series.forEach(p => { opt[p.year] = p.realNW; });
        const gap = Object.values(annualReportsData).filter(d => opt[d.year] !== undefined).reduce((m, d) => Math.max(m, Math.abs(d.endRealNW - opt[d.year])), 0);
        const cr = buildCronograma().persons[0];
        const q = (sel) => [...document.querySelectorAll('[data-person="1"] ' + sel)];
        const pos = (el) => el ? parseFloat(el.style.left) : null;
        const e = out.escenarios[nombre] = {
          filas, gap, retire,
          cron: { paroYears: cr.paroYears.map(p => p.paid), paroSeg: cr.paroSeg ? cr.paroSeg.months : null, gapMonths: cr.gapTotalMonths },
          dom: {
            paroBars: q('[data-kind="paro-gap"]').length, paroMeses: q('[data-kind="paro-gap"]')[0]?.dataset.months,
            gapBars: q('[data-kind="gap"]').length, nota: q('[data-kind="gap-label"]').map(n => n.textContent.trim()),
            paroX: pos(q('[data-kind="paro-gap"]')[0]), gapX: pos(q('[data-kind="gap"]')[0]),
            avisoGap: (document.querySelector('#cronogramaProblems [data-problem="gap"]')?.textContent || '').replace(/\s+/g, ' ').trim(),
            codes: [...document.querySelectorAll('#cronogramaProblems [data-problem]')].filter(l => /^Tú/.test(l.textContent.replace(/^\W+/, ''))).map(l => l.dataset.problem).join(',')
          }
        };
        return e;
      };
      // Todas las etapas de abajo parten de un sueldo bajo (18.000 €) para que el tope no se note, salvo la segunda.
      escenario('despidoYHueco', [{}], 10, 6);
      escenario('tope', [{ salary: 60000 }], 10, 24);
      const directo = escenario('directo', [{}, { company: 'B', years: 20, endType: 'voluntary' }], 10, 24);
      directo.layoff = { sal: (() => { const m = tip(START_YEAR + 3).match(/Tú \(P1\):[\s\S]*?Salario Base Dinerario: ([\d.]+)/); return m ? parseFloat(m[1].replace(/\./g, '')) : 0; })(), sev: (() => { const m = tip(START_YEAR + 3).match(/Indemnización por Despido: ([\d.]+)/); return m ? parseFloat(m[1].replace(/\./g, '')) : 0; })() };
      escenario('etapaParo', [{}, { type: 'unemployed', company: 'Paro', years: 2 }, { company: 'C', years: 20, endType: 'voluntary' }], 10, 24);
      escenario('voluntariaHueco', [{ endType: 'voluntary' }], 10, 24);
      escenario('voluntariaYParo', [{ endType: 'voluntary' }, { type: 'unemployed', company: 'Paro', years: 2 }, { company: 'C', years: 20, endType: 'voluntary' }], 10, 24);
      escenario('voluntariaLuegoDespido', [{ endType: 'voluntary' }, { company: 'B', years: 2 }], 10, 6);
      escenario('retiroEnElHueco', [{}], 5, 6);
      return out;
    });
    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));

    // ---- Cálculo independiente de la prestación ----
    const inf = r.inflacion, cap = r.tope;
    const base = (salHoy, i) => salHoy * Math.pow(1 + inf, i) / 12;      // sueldo mensual del año del despido (i = índice del año)
    const al70 = (meses, sal, i) => meses * Math.min(cap * Math.pow(1 + inf, i), 0.70 * sal);
    const al60 = (meses, sal, i) => meses * Math.min(cap * Math.pow(1 + inf, i), 0.60 * sal);
    const mes = (esc, year) => esc.filas.find(f => f.year === year);
    const y0 = r.escenarios.despidoYHueco.filas[0].year;
    const compara = (nombre, meses, euros) => {
      const e = r.escenarios[nombre];
      e.filas.forEach((f, i) => {
        near(f.meses, meses[i] || 0, 1e-9, `${nombre}: meses de prestación en ${f.year}`);
        near(f.paro, euros[i] || 0, 0.01, `${nombre}: prestación en ${f.year}`);
        near(f.celda, Math.round(f.paro + f.pub), 1, `${nombre}: la columna Pensión / Paro del Cash Flow en ${f.year}`);
      });
      assert(e.gap < 2, `${nombre}: los dos motores discrepan ${e.gap.toFixed(2)} €`);
    };

    // 1. Despido y hueco. 6 meses devengados al inicio + 4 por año trabajado (0,31 el primero):
    //    6 + 1,24 + 4 + 4 + 4 = 19,24 el año del despido (índice 3); 6 al 70 %, y quedan 13,24:
    //    12 al 60 % el año siguiente y 1,24 el otro.
    {
      const b = base(18000, 3);
      compara('despidoYHueco', [0, 0, 0, 6, 12, 1.24], [0, 0, 0, al70(6, b, 3), al60(12, b, 4), al60(1.24, b, 5)]);
      const c = r.escenarios.despidoYHueco.cron;
      near(c.paroSeg, 19.24, 1e-9, 'meses de prestación que enseña el cronograma (6 del despido + 13,24 del hueco)');
      near(c.gapMonths, (0.31 + 10 - 0.5 - 3) * 12, 1e-9, 'meses de hueco hasta el retiro');
    }
    // 2. El tope mensual (1.575 € de hoy, que sube con la inflación) y los 24 meses de máximo: 6 + 12 + 6.
    {
      const b = base(60000, 3);
      assert(0.70 * b > cap * Math.pow(1 + inf, 3), 'el escenario del tope tiene que topar');
      compara('tope', [0, 0, 0, 6, 12, 6], [0, 0, 0, 6 * cap * Math.pow(1 + inf, 3), 12 * cap * Math.pow(1 + inf, 4), 6 * cap * Math.pow(1 + inf, 5)]);
    }
    // 3. Despido seguido directamente de otra etapa: ni un euro de paro, el año se trabaja entero y
    //    la indemnización se cobra igual (33 días × 3 años de la etapa, con tope de 24 mensualidades).
    {
      compara('directo', [], []);
      const d = r.escenarios.directo.layoff, sal3 = 18000 * Math.pow(1 + inf, 3);
      near(d.sal, Math.round(sal3), 1, 'el año del despido con otra etapa detrás se cobra el sueldo entero');
      near(d.sev, Math.round(Math.min(2 * sal3, 33 * 3 * sal3 / 365)), 1, 'la indemnización se paga aunque haya otra etapa detrás');
      const dom = r.escenarios.directo.dom;
      assert(dom.paroBars === 0 && dom.gapBars === 0 && dom.nota.length === 0 && !/gap/.test(dom.codes), 'sin hueco, el cronograma no pinta paro ni «sin etapa»: ' + JSON.stringify(dom));
    }
    // 4. Despido y etapa de paro: 6 + 12 + 6 con 24 meses devengados (el paro se acaba en la etapa).
    {
      const b = base(18000, 3);
      compara('etapaParo', [0, 0, 0, 6, 12, 6], [0, 0, 0, al70(6, b, 3), al60(12, b, 4), al60(6, b, 5)]);
      assert(/paro/.test(r.escenarios.etapaParo.dom.codes), 'una etapa de paro de 24 meses con 18 de prestación lo avisa: ' + r.escenarios.etapaParo.dom.codes);
    }
    // 5. Salida voluntaria: nada, ni en el hueco ni en una etapa de paro, aunque haya 24 meses devengados.
    compara('voluntariaHueco', [], []);
    compara('voluntariaYParo', [], []);
    {
      const dom = r.escenarios.voluntariaHueco.dom;
      assert(dom.paroBars === 0 && dom.gapBars === 1 && dom.nota.join() === 'sin etapa', 'sin prestación el hueco entero es «sin etapa»: ' + JSON.stringify(dom));
      assert(/voluntaria.*sin ingresos/.test(dom.avisoGap) && !/cubre/.test(dom.avisoGap), 'el aviso del hueco dice que no hay prestación: ' + dom.avisoGap);
    }
    // 6. Voluntaria y luego un despido: el devengo vuelve a contar. 6 + 1,24 + 4·4 (con 4 y 3 años...) = tope 24,
    //    se pagan 6 el año del despido (índice 5) y 12 + 6 los dos siguientes.
    {
      const b = base(18000, 5);
      compara('voluntariaLuegoDespido', [0, 0, 0, 0, 0, 6, 12, 6], [0, 0, 0, 0, 0, al70(6, b, 5), al60(12, b, 6), al60(6, b, 7)]);
    }
    // 7. Retiro dentro del hueco: el año del retiro ya no se cobra paro (6 + 12 y nada más).
    {
      const b = base(18000, 3);
      compara('retiroEnElHueco', [0, 0, 0, 6, 12, 0, 0], [0, 0, 0, al70(6, b, 3), al60(12, b, 4)]);
      const dom = r.escenarios.retiroEnElHueco.dom;
      assert(dom.nota.join() === 'Paro (18 meses de prestación) · después, sin etapa', 'rótulo del paro y del resto del hueco: ' + dom.nota.join());
      assert(/cubre 18 de los 22 meses; el resto, 4 meses, sin ingresos/.test(dom.avisoGap), 'el aviso dice cuánto cubre el paro: ' + dom.avisoGap);
    }

    // 8. El hueco del primer caso en el cronograma: paro primero, «sin etapa» después, y el aviso lo dice.
    {
      const dom = r.escenarios.despidoYHueco.dom;
      assert(dom.paroBars === 1 && dom.paroMeses === '19' && dom.gapBars === 1 && dom.paroX < dom.gapX, 'primero el paro y luego «sin etapa»: ' + JSON.stringify(dom));
      assert(dom.nota.join() === 'Paro (19 meses de prestación) · después, sin etapa', 'rótulo del hueco: ' + dom.nota.join());
      assert(/cubre 19 de los 82 meses; el resto, 63 meses, sin ingresos/.test(dom.avisoGap), 'aviso del hueco: ' + dom.avisoGap);
    }

    // 9. El cronograma cuenta, año a año, lo mismo que los motores (el cronograma duplica la contabilidad
    //    del paro, y esto es lo que impide que las dos se separen).
    for (const [nombre, e] of Object.entries(r.escenarios)) {
      e.cron.paroYears.slice(0, e.retire).forEach((m, i) => near(m, e.filas[i].meses, 1e-9, `${nombre}: el cronograma y el motor cobran los mismos meses de prestación en ${e.filas[i].year}`));
    }

    // ---- Sin leyenda, y todo rotulado ----
    const c = await page.evaluate(() => {
      const out = {};
      applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
      const a1 = parseInt(document.getElementById('p1_age').value), a2 = parseInt(document.getElementById('p2_age').value);
      const e = (o) => ({ type: 'employed', company: 'E', years: 3, salary: 40000, salaryIncCoupled: true, endType: 'layoff', ...o });
      careers[1].stages = [e({ company: 'Acme', years: 4 }), e({ type: 'freelance', company: 'Consultoría', years: 2 }), e({ type: 'unemployed', company: 'Paro', years: 1 }), e({ company: 'Larga', years: 30, endType: 'voluntary' })];
      careers[2].stages = [e({ company: 'Delta', years: 5 })];
      document.getElementById('retireAge').value = a1 + 12; document.getElementById('retireAgeP2').value = a2 + 25;
      otherPensions = [normalizeOtherPension({ id: 'q1', name: 'Viudedad', type: 'viudedad', owner: 'p1', amount: 900, startYear: START_YEAR + 20, years: null })];
      runSimulation();
      const body = document.getElementById('cronogramaBody');
      out.leyenda = !!body.querySelector('.crono-legend, .crono-sw');
      out.ejes = [...body.querySelectorAll('.crono-axis')].map(ax => ({ person: ax.closest('[data-person]').dataset.person, labels: [...ax.querySelectorAll('span')].map(s => s.textContent) }));
      out.agesViejo = !!body.querySelector('.crono-ages');
      out.edades = [a1, a2];
      out.titulos = [...body.querySelectorAll('[data-kind="stage"]')].map(b => b.title.split(' · ').slice(0, 2).join(' · '));
      out.pension = body.querySelector('[data-kind="pension"]')?.title;
      out.pub = body.querySelector('[data-kind="public"] b')?.textContent;
      out.retiro = [...body.querySelectorAll('[data-kind="retire"]')].map(i => ({ t: i.textContent, title: i.title }));
      out.tras = body.querySelector('[data-kind="cut"]')?.textContent.trim();
      return out;
    });
    assert(!c.leyenda, 'el cronograma no lleva leyenda');
    assert(!c.agesViejo, 'ya no hay una fila de edades aparte');
    assert(c.ejes.length === 2, 'un eje por participante: ' + c.ejes.length);
    c.ejes.forEach((ax, k) => {
      assert(ax.labels.length >= 4, `eje de P${k + 1} con marcas: ${ax.labels.join()}`);
      ax.labels.forEach(l => {
        const m = /^(\d+) \((\d{4})\)$/.exec(l);
        assert(m, `la marca es «edad (año)»: ${l}`);
        assert(+m[2] === y0 + (+m[1] - c.edades[k]), `edad y año de la marca coinciden con la edad de P${k + 1}: ${l}`);
      });
    });
    assert(c.ejes[0].labels[0] !== c.ejes[1].labels[0], 'cada participante tiene su eje, con su edad: ' + JSON.stringify(c.ejes.map(a => a.labels[0])));
    assert(c.titulos.some(t => /Acme · Cuenta ajena/.test(t)) && c.titulos.some(t => /Consultoría · Autónomo/.test(t)) && c.titulos.some(t => /Paro · Paro/.test(t)), 'el título de cada barra dice su tipo: ' + c.titulos.join(' | '));
    assert(/Viudedad · Viudedad/i.test(c.pension || '') || /Viudedad/.test(c.pension || ''), 'título de la pensión: ' + c.pension);
    assert(c.pub === 'Pensión pública', 'la pensión pública se rotula: ' + c.pub);
    assert(c.retiro.length === 2 && c.retiro.every(x => /^Retiro \d+$/.test(x.t) && /^Retiro a los \d+ \(\d{4}\)$/.test(x.title)), 'la línea de retiro se rotula: ' + JSON.stringify(c.retiro));
    assert(c.tras === 'tras tu retiro', 'el tramo posterior al retiro se rotula: ' + c.tras);

    // Marcas del eje sin pisarse, en escritorio y en móvil
    for (const [ancho, alto] of [[1440, 900], [390, 800]]) {
      await page.setViewportSize({ width: ancho, height: alto });
      const s = await page.evaluate(() => {
        const res = [];
        document.querySelectorAll('.crono-axis').forEach(ax => {
          const rects = [...ax.querySelectorAll('span')].map(x => x.getBoundingClientRect());
          const inner = ax.getBoundingClientRect();
          rects.forEach((a, i) => {
            if (i > 0) res.push({ hueco: Math.round(a.left - rects[i - 1].right), i });
            res.push({ dentro: a.left >= inner.left - 0.5 && a.right <= inner.right + 0.5 });
          });
        });
        const card = document.getElementById('cronogramaCard');
        return { res, desborda: card.scrollWidth > card.clientWidth + 1 };
      });
      assert(s.res.filter(x => x.hueco !== undefined).length >= 6 && s.res.filter(x => x.hueco !== undefined).every(x => x.hueco >= 4), `a ${ancho} px las marcas del eje no se pisan: ${JSON.stringify(s.res.filter(x => x.hueco !== undefined))}`);
      assert(s.res.filter(x => x.dentro !== undefined).every(x => x.dentro), `a ${ancho} px ninguna marca se sale del eje`);
      assert(!s.desborda, `a ${ancho} px la tarjeta del cronograma no desborda en horizontal (el lienzo se desliza dentro)`);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    assert(errors.length === 0, 'errores de consola en el cronograma: ' + errors.join(' | '));

    // ---- «Adelanta el retiro»: un botón que lleva el retiro al final de lo último pagado ----
    // El criterio: la mayor edad cuya línea de retiro (mitad del año de retiro) no pasa de donde acaba lo
    // último que se cobra (fin de la última etapa con ingresos más los meses de prestación). Con el reloj
    // en 0,31: una etapa de 3 años acaba en t = 3, y retirarse a los a1 + 3 deja la línea en 2,81.
    {
      page.setDefaultTimeout(10000);
      const montar = (stages, retire, paroInit = 24) => page.evaluate(([stages, retire, paroInit]) => {
        applyStateObject(JSON.parse(JSON.stringify(SAMPLE_DATA)));
        const a1 = parseInt(document.getElementById('p1_age').value), a2 = parseInt(document.getElementById('p2_age').value);
        const etapa = (o) => ({ type: 'employed', company: 'E', years: 3, salary: 18000, salaryIncCoupled: true, endType: 'layoff', layoffDays: 33, tenureBefore: 0, rsus: 0, benefits: 0, empPensionPct: 0, compPensionPct: 0, ...o });
        careers[1].stages = stages.map(etapa);
        careers[2].stages = [etapa({ company: 'P2', years: 60, endType: 'voluntary' })];
        document.getElementById('p1_paro_init').value = paroInit;
        document.getElementById('retireAge').value = a1 + retire;
        document.getElementById('retireAgeP2').value = a2 + 30;
        runSimulation();
        openTab('careersTab');   // el botón hay que poder verlo para pulsarlo
        return a1;
      }, [stages, retire, paroInit]);
      const estado = () => page.evaluate(() => ({
        edad: parseInt(document.getElementById('retireAge').value),
        rotulo: document.getElementById('valRetireAge').innerText,
        codes: [...document.querySelectorAll('#cronogramaProblems [data-problem]')].map(l => l.dataset.problem).join(','),
        boton: !!document.querySelector('#cronogramaProblems [data-advance="1"]'),
        titulo: document.querySelector('#cronogramaProblems [data-advance="1"]')?.title || '',
        texto: (document.querySelector('#cronogramaProblems [data-problem="gap"]')?.textContent || '').replace(/\s+/g, ' ').trim(),
        gapMeses: buildCronograma().persons[0].gapTotalMonths,
        patrimonio: Object.values(annualReportsData).length
      }));

      // a) Salida voluntaria y hueco: lo último pagado acaba con la etapa (t = 3) -> retiro a a1 + 3.
      let a1 = await montar([{ endType: 'voluntary' }], 10);
      let e = await estado();
      assert(e.boton && /gap/.test(e.codes), 'con hueco antes del retiro sale el botón: ' + JSON.stringify(e));
      assert(/Añade una etapa o adelanta el retiro\.$/.test(e.texto), 'el texto del aviso no cambia: ' + e.texto);
      assert(new RegExp(`en ${a1 + 3} años \\(${y0 + 3}\\)`).test(e.titulo), 'el botón dice a qué edad lleva: ' + e.titulo);
      // Con el teclado: se llega con el tabulador (es un botón) y se activa con Intro.
      await page.focus('#cronogramaProblems [data-advance="1"]');
      await page.keyboard.press('Enter');
      e = await estado();
      assert(e.edad === a1 + 3, `el retiro pasa a ${a1 + 3} y queda ${e.edad}`);
      assert(e.rotulo === `${a1 + 3} (${y0 + 3})`, 'el rótulo del deslizador se actualiza: ' + e.rotulo);
      assert(!/gap/.test(e.codes) && !e.boton, 'tras adelantar no queda aviso de hueco ni botón: ' + e.codes);
      const foco = await page.evaluate(() => document.activeElement?.id);
      assert(foco === 'cronogramaProblems', 'el foco no se pierde: pasa al bloque de avisos (' + foco + ')');
      // Recalcula como al moverlo a mano: la proyección es la de ese retiro.
      const igual = await page.evaluate(() => {
        const a = JSON.stringify(Object.values(annualReportsData).map(d => Math.round(d.endRealNW)));
        runSimulation();
        return a === JSON.stringify(Object.values(annualReportsData).map(d => Math.round(d.endRealNW)));
      });
      assert(igual, 'la proyección tras pulsar es la del retiro nuevo');

      // b) Despido y hueco con 19,24 meses de prestación: lo pagado acaba en t = 4,60 -> mayor edad cuya
      //    línea (t = i + 0,31 - 0,5) no lo pasa: i = 4. Redondea hacia abajo: el motor no paga prestación en
      //    el propio año del retiro, y hacia arriba dejaría ese año entero sin cubrir.
      a1 = await montar([{}], 10, 6);
      e = await estado();
      assert(e.boton, 'con paro devengado y hueco también sale: ' + JSON.stringify(e));
      const huecoAntes = e.gapMeses;
      await page.evaluate(() => document.querySelector('#cronogramaProblems [data-advance="1"]').click());   // clic (el de arriba fue con el teclado)
      e = await estado();
      assert(e.edad === a1 + 4, `con paro hasta mitad de año: retiro a ${a1 + 4}, queda ${e.edad}`);
      assert(!e.boton, 'tras pulsar no se vuelve a proponer otro paso: ' + e.codes);
      assert(e.gapMeses < huecoAntes, `el hueco se acorta (${huecoAntes} -> ${e.gapMeses})`);
      // Y cada año pagado queda cubierto: los meses de prestación llegan hasta la línea de retiro.
      const cubre = await page.evaluate(() => { const p = buildCronograma().persons[0]; return { paro: p.paroSeg ? p.paroSeg.months : 0, hueco: p.gapTotalMonths }; });
      assert(cubre.paro > 0 && cubre.paro <= cubre.hueco + 1e-9, 'lo que queda del hueco lo cubre la prestación pagada: ' + JSON.stringify(cubre));

      // c) Sin nada pagado antes del retiro (sólo una etapa de paro): no hay botón.
      await montar([{ type: 'unemployed', company: 'Paro', years: 3 }], 10);
      e = await estado();
      assert(!e.boton, 'sin etapas con ingresos no se ofrece adelantar: ' + JSON.stringify(e));

      // d) Retiro ya en la última etapa: nada que adelantar.
      await montar([{ endType: 'voluntary', years: 20 }], 10);
      e = await estado();
      assert(!e.boton && !/gap/.test(e.codes), 'retirarse dentro de la etapa no ofrece nada: ' + JSON.stringify(e));
    }
    assert(errors.length === 0, 'errores de consola con el botón de adelantar: ' + errors.join(' | '));

    const e1 = r.escenarios.despidoYHueco.filas;
    return `paro tras despido: ${r.escenarios.despidoYHueco.cron.paroSeg.toFixed(2)} meses (${e1[3].year}: ${Math.round(e1[3].paro)} €, ${e1[4].year}: ${Math.round(e1[4].paro)} €, ${e1[5].year}: ${Math.round(e1[5].paro)} €) · sin paro con otra etapa detrás ni tras salida voluntaria · cronograma sin leyenda, un eje por persona`;
  } finally { await browser.close(); }
}
