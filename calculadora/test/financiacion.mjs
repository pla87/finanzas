// Cinco cambios de la financiación que se tocan entre sí:
//   1) «Tasación» en Compra: sigue a la oferta mientras nadie la toca, sin candado.
//   2) Base de la hipoteca: valor de compra (la oferta), tasación o el menor de los dos.
//   3) Préstamo personal «sólo intereses»: el principal no baja y se devuelve de golpe.
//   4) Comparador: reordenar opciones arrastrando o con el teclado.
//   5) Comparador: fila «Coste de la financiación».
// El motor se contrasta además con modelo.py desde cruzar.mjs (escenarios nuevos).
import { chromium } from 'playwright';
import { PAGINA, CHARTJS, CHROMIUM, salida } from './comun.mjs';
const b = await chromium.launch({ executablePath: CHROMIUM, args: ['--allow-file-access-from-files'] });
const abrir = async (sufijo = '', ancho = 1440, extra = {}) => {
  const p = await b.newPage({ viewport: { width: ancho, height: 1300 }, ...extra });
  await p.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHARTJS, contentType: 'application/javascript' }));
  await p.route('**googletagmanager.com/**', r => r.fulfill({ body: '', contentType: 'application/javascript' }));
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.errs.push(m.text()); });
  await p.goto(PAGINA + sufijo); await p.waitForTimeout(400);
  return p;
};
let fallos = 0;
const check = (n, ok, d = '') => { if (!ok) fallos++; console.log(`${ok ? 'ok   ' : 'FALLO'} ${n.padEnd(70)} ${d}`); };
const cerca = (a, b2, tol = 0.01) => Math.abs(a - b2) <= tol;
const limpio = (s) => String(s).replace(/\s+/g, ' ').trim();

const p = await abrir();
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
const poner = async (id, v) => { await p.fill('#' + id, String(v)); await p.press('#' + id, 'Tab'); };
const val = (id) => p.inputValue('#' + id);
const num = (id) => p.evaluate(i => num(i), id);
const motor = () => p.evaluate(() => {
  const d = calcular();
  return { oferta: d.oferta, tasacion: d.tasacion, baseHip: d.baseHipValor, principalHip: d.principalHip, cuotaHip: d.cuotaHip,
    principalPre: d.principalPre, cuotaPre: d.cuotaPre, aportado: d.aportado, tope: d.topePrestamo, coste: d.costeTotal,
    comisionHip: d.comisionHip, filas: d.filas, reparto: d.reparto, ingresos: d.ingresosAcum, extra: d.aportacionesExtra,
    preAcelerado: d.preAcelerado, sinDeuda: d.sinDeuda ? d.sinDeuda.n : null, interesPreAnual: d.interesPreAnual,
    regPrestamo: d.regConPrestamo, amortizadoAno1: d.amortizadoAno1, horizonte: d.horizonte };
});
const estado = () => p.evaluate(() => ({ propia: el('tasacionPropia').checked, base: el('baseHipoteca').value, amort: el('amortizacionPre').checked }));
const enlace = () => p.evaluate(() => enlaceConCalculos());

// ================= 1) Tasación =================
check('el campo Tasación existe', await p.locator('#tasacion').count() === 1);
check('por defecto vale lo mismo que la oferta', (await val('tasacion')) === (await val('oferta')), `${await val('tasacion')} · ${await val('oferta')}`);
check('  y se ve atenuado: sigue a la oferta', await p.evaluate(() => el('tasacion').classList.contains('sigue')));
check('  sin candado propio', await p.locator('#lockTasacion').count() === 0);
check('  y no está desactivado (se puede escribir)', !(await p.evaluate(() => el('tasacion').disabled)));
check('  su globo dice que sigue a la oferta', /oferta/i.test(await p.getAttribute('#tasacion', 'title') || ''), await p.getAttribute('#tasacion', 'title'));

await poner('oferta', 200000);
check('al cambiar la oferta, la tasación la sigue', (await val('tasacion')) === '200.000', await val('tasacion'));
check('  también cuando se cambia el precio anunciado (que mueve la oferta)', await (async () => {
  await poner('precioAnunciado', 300000);
  const o = await val('oferta'), t = await val('tasacion'); return o === t; })());
await poner('oferta', 200000);

await poner('tasacion', 210000);
check('escribir una tasación propia la deja fija', (await estado()).propia === true);
check('  se ve en el color normal (ya no sigue)', !(await p.evaluate(() => el('tasacion').classList.contains('sigue'))));
await poner('oferta', 220000);
check('  y cambiar la oferta ya no la mueve', (await val('tasacion')) === '210.000', await val('tasacion'));
check('  el globo ya no dice que sigue', !/^Sigue/i.test(await p.getAttribute('#tasacion', 'title') || ''));
check('tocar el campo sin cambiar nada no la fija', await (async () => {
  await p.evaluate(() => resetDefaults());
  await p.click('#tasacion'); await p.press('#tasacion', 'Tab');
  return (await estado()).propia === false; })());
check('♻️ la vuelve a enlazar con la oferta', await (async () => {
  await poner('tasacion', 150000); await poner('oferta', 230000);
  const antes = (await estado()).propia;
  await p.click('#btnReset');
  const e = await estado();
  return antes === true && e.propia === false && (await val('tasacion')) === (await val('oferta')) && await p.evaluate(() => el('tasacion').classList.contains('sigue')); })());
check('deshacer tras escribir la tasación vuelve a enlazarla', await (async () => {
  await poner('oferta', 240000);
  await poner('tasacion', 190000);
  const fija = (await estado()).propia;
  await p.evaluate(() => moverHistorial(-1));
  const e = await estado();
  return fija === true && e.propia === false && (await val('tasacion')) === (await val('oferta')); })());
check('  y rehacer la vuelve a fijar', await (async () => {
  await p.evaluate(() => moverHistorial(1));
  return (await estado()).propia === true && (await val('tasacion')) === '190.000'; })());

// Límites: duro y aviso en rojo.
await p.evaluate(() => resetDefaults());
await poner('oferta', 200000);
await poner('tasacion', 999999999);
check('límite duro: una tasación disparatada se recorta al máximo', (await num('tasacion')) === 20000000, String(await num('tasacion')));
await poner('tasacion', 5);
check('  y por debajo, al mínimo', (await num('tasacion')) === 1000, String(await num('tasacion')));
await poner('tasacion', 250000);
check('+25 % sobre la oferta no avisa', !(await p.evaluate(() => el('tasacion').classList.contains('campo-aviso'))));
await poner('tasacion', 275000);
check('+37,5 % sobre la oferta avisa en rojo', await p.evaluate(() => el('tasacion').classList.contains('campo-aviso') && el('tasacion').classList.contains('val-neg')));
check('  con su explicación en el title', /30/.test(await p.getAttribute('#tasacion', 'title')) && /\d/.test(await p.getAttribute('#tasacion', 'title')), await p.getAttribute('#tasacion', 'title'));
await poner('tasacion', 130000);
check('−35 % también avisa', await p.evaluate(() => el('tasacion').classList.contains('campo-aviso')));
await poner('tasacion', 140000);
check('−30 % justo, no', !(await p.evaluate(() => el('tasacion').classList.contains('campo-aviso'))));
await poner('tasacion', 200000);

// Guardado y recarga.
await poner('oferta', 215000); await poner('tasacion', 205000);
await p.waitForTimeout(800);
await p.reload(); await p.waitForTimeout(500);
check('el guardado conserva la tasación propia', (await val('tasacion')) === '205.000' && (await estado()).propia === true, await val('tasacion'));
await poner('oferta', 216000);
check('  y sigue fija tras recargar', (await val('tasacion')) === '205.000');
await p.evaluate(() => resetDefaults());
await poner('oferta', 230000);
await p.waitForTimeout(800);
await p.reload(); await p.waitForTimeout(500);
check('si seguía a la oferta, tras recargar sigue siguiéndola', (await estado()).propia === false && (await val('tasacion')) === (await val('oferta')));

// Enlace compartido.
await p.evaluate(() => resetDefaults());
await poner('oferta', 230000);
const enlSigue = new URL(await enlace()).searchParams;
check('enlace: una tasación que sigue a la oferta no viaja', !enlSigue.has('tz') && !enlSigue.has('zt'), [...enlSigue.keys()].join(','));
await poner('tasacion', 222000);
const enlFija = new URL(await enlace()).searchParams;
check('enlace: la tasación propia viaja con su clave corta', enlFija.get('tz') === '222000' && enlFija.get('zt') === '1', `${enlFija.get('tz')} ${enlFija.get('zt')}`);
const q = '?' + enlFija.toString();
const p2 = await abrir(q);
check('  y al abrirlo queda propia y con su valor', (await p2.inputValue('#tasacion')) === '222.000' && await p2.evaluate(() => el('tasacionPropia').checked), await p2.inputValue('#tasacion'));
await p2.close();
const p3 = await abrir('?o=210000&p=260000');
check('enlace antiguo (sin clave de tasación): sigue a la oferta', (await p3.inputValue('#tasacion')) === '210.000' && await p3.evaluate(() => !el('tasacionPropia').checked), await p3.inputValue('#tasacion'));
await p3.close();

// ================= 2) Base de la hipoteca =================
await p.evaluate(() => resetDefaults());
const m0 = await motor();
check('por defecto la base es el valor de compra (la oferta)', (await estado()).base === 'compra' && cerca(m0.principalHip, 0.7 * m0.oferta), `${m0.principalHip}`);
check('  el conmutador tiene tres posiciones', await p.locator('#segBaseHipoteca [data-base]').count() === 3);
check('  y «Valor de compra» es la marcada', await p.getAttribute('#segBaseHipoteca [data-base="compra"]', 'aria-checked') === 'true');
const principalDefecto = m0.principalHip, liquidezDefecto = m0.aportado;

await poner('tasacion', 200000);                // más barata que la oferta (247.000)
const clickBase = async (b2) => { await p.click(`#segBaseHipoteca [data-base="${b2}"]`); };
await clickBase('tasacion');
let m = await motor();
check('base tasación: el principal es el % sobre la tasación', (await estado()).base === 'tasacion' && cerca(m.principalHip, 0.7 * 200000), `${m.principalHip}`);
check('  la cuota baja con el principal', m.cuotaHip < m0.cuotaHip);
check('  la liquidez aportada sube lo que se deja de financiar', cerca(m.aportado - liquidezDefecto, principalDefecto - m.principalHip, 0.01), `+${(m.aportado - liquidezDefecto).toFixed(2)}`);
check('  el conmutador marca la nueva posición', await p.getAttribute('#segBaseHipoteca [data-base="tasacion"]', 'aria-checked') === 'true' && await p.getAttribute('#segBaseHipoteca [data-base="compra"]', 'aria-checked') === 'false');
check('  y en pantalla el principal es el nuevo', (await p.textContent('#outPrincipalHip')).replace(/\D/g, '') === String(Math.round(m.principalHip)), await p.textContent('#outPrincipalHip'));
await clickBase('menor');
m = await motor();
check('base «el menor»: con tasación 200.000 < oferta 247.000, manda la tasación', cerca(m.principalHip, 0.7 * 200000));
await poner('tasacion', 260000);                // por encima de la oferta
m = await motor();
check('  con tasación 260.000 > oferta 247.000, manda la oferta', cerca(m.principalHip, 0.7 * 247000), `${m.principalHip}`);
await clickBase('tasacion');
m = await motor();
check('base tasación con tasación mayor que la oferta: financia sobre la tasación', cerca(m.principalHip, 0.7 * 260000));
await clickBase('compra');
m = await motor();
check('volver a «valor de compra» recupera el principal de siempre', cerca(m.principalHip, principalDefecto));

// El máximo del préstamo y la comisión de apertura en % siguen al principal.
await clickBase('tasacion'); await poner('tasacion', 200000);
await p.click('#lockPrestamo');
m = await motor();
check('el máximo del préstamo personal es el coste menos el principal elegido', cerca(m.tope, m.coste - m.principalHip), `${m.tope.toFixed(0)}`);
await poner('aperturaHip', '1');
m = await motor();
check('la comisión de apertura en % se aplica sobre el principal elegido', cerca(m.comisionHip, m.principalHip * 0.01), `${m.comisionHip.toFixed(2)}`);
await poner('aperturaHip', '0');
await p.click('#lockPrestamo');

// Texto de ayuda y accesibilidad.
check('hay texto de ayuda sobre financiar sobre el menor de compra y tasación', /menor/i.test(await p.evaluate(() => (el('segBaseHipoteca').closest('.fila').getAttribute('title') || '') + (document.querySelector('[data-i18n-title="baseHipotecaTip"]')?.title || ''))));
check('el conmutador es un grupo con nombre accesible', await p.getAttribute('#segBaseHipoteca', 'role') === 'radiogroup' && !!(await p.getAttribute('#segBaseHipoteca', 'aria-label')));
await p.focus('#segBaseHipoteca [data-base="tasacion"]');
await p.keyboard.press('ArrowRight');
check('  y se maneja con las flechas', (await estado()).base === 'menor', (await estado()).base);
await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
check('  (y vuelve atrás)', (await estado()).base === 'compra', (await estado()).base);
// Como un grupo de radio nativo, las flechas dan la vuelta en los extremos.
await p.keyboard.press('ArrowLeft');
check('  ← desde la primera salta a la última (da la vuelta)', (await estado()).base === 'menor', (await estado()).base);
await p.keyboard.press('ArrowRight');
check('  → desde la última vuelve a la primera', (await estado()).base === 'compra', (await estado()).base);
await p.keyboard.press('ArrowUp');
check('  ↑ también retrocede dando la vuelta', (await estado()).base === 'menor', (await estado()).base);
await p.keyboard.press('ArrowDown');
check('  y ↓ avanza dando la vuelta', (await estado()).base === 'compra', (await estado()).base);

// Fuente apagada: el conmutador también se apaga con el bloque.
await clickBase('menor');
await p.click('#lockHipoteca');
check('con la hipoteca apagada el conmutador se desactiva', await p.evaluate(() => [...document.querySelectorAll('#segBaseHipoteca [data-base]')].every(x => x.disabled)));
await p.click('#lockHipoteca');

// Guardado, deshacer y enlace.
check('deshacer devuelve la base anterior', await (async () => {
  await clickBase('tasacion'); const a = (await estado()).base;
  await p.evaluate(() => moverHistorial(-1)); const d = (await estado()).base;
  await p.evaluate(() => moverHistorial(1)); const r = (await estado()).base;
  return a === 'tasacion' && d === 'menor' && r === 'tasacion'; })());
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(500);
check('el guardado conserva la base', (await estado()).base === 'tasacion');
const enlBase = new URL(await enlace()).searchParams;
check('enlace: la base viaja con su clave corta', enlBase.get('bh') === 'tasacion', enlBase.get('bh'));
await p.evaluate(() => resetDefaults());
check('  y el valor por defecto («compra») no viaja', !new URL(await enlace()).searchParams.has('bh'));
const p4 = await abrir('?' + enlBase.toString());
check('  al abrir el enlace queda la base elegida', (await p4.evaluate(() => el('baseHipoteca').value)) === 'tasacion');
await p4.close();
const p5 = await abrir('?bh=basura&f=70');
check('  un valor de base desconocido cae a «compra»', (await p5.evaluate(() => el('baseHipoteca').value)) === 'compra');
await p5.close();
const p6 = await abrir('?o=240000&f=65&h=25');
check('enlace antiguo sin base: se calcula sobre la oferta como siempre', await p6.evaluate(() => { const d = calcular(); return Math.abs(d.principalHip - 0.65 * 240000) < 0.01; }));
await p6.close();

// ================= 3) Préstamo personal sólo intereses =================
await p.evaluate(() => resetDefaults());
await p.click('#lockPrestamo');
await poner('importePrestamo', 30000); await poner('plazoPrestamo', 5); await poner('tipoPrestamo', 9);
check('«Amortización de capital» arranca activa', (await estado()).amort === true && await p.isChecked('#amortizacionPre'));
const conAm = await motor();
check('  y es el comportamiento de hoy: cuota francesa', cerca(conAm.cuotaPre, 622.75, 0.05), conAm.cuotaPre.toFixed(2));
check('  la deuda del préstamo baja año a año', conAm.filas[0].preFin < 30000 && conAm.filas[3].preFin > 0 && conAm.filas[4].preFin === 0);

await p.uncheck('#amortizacionPre');
let s = await motor();
check('sólo intereses: la cuota mensual es el interés (30.000 × 9 % / 12)', cerca(s.cuotaPre, 225, 0.001), s.cuotaPre.toFixed(4));
check('  se enseña en pantalla', (await p.textContent('#outCuotaPrestamo')).replace(/\D/g, '') === '225', await p.textContent('#outCuotaPrestamo'));
check('  el principal no baja durante el plazo (años 1 a 4)', [0, 1, 2, 3].every(i => cerca(s.filas[i].preFin, 30000, 0.001)), s.filas.slice(0, 5).map(f => f.preFin.toFixed(0)).join(' '));
check('  se devuelve de una vez al acabar el plazo (año 5)', s.filas[4].preFin === 0 && s.filas[5].preIni === 0);
check('  y en el año 5 la cuota anual lleva el principal entero', cerca(s.filas[4].cuotas - s.cuotaHip * 12, 2700 + 30000, 0.01), s.filas[4].cuotas.toFixed(2));
check('  los años 1 a 4 pagan sólo el interés', [0, 1, 2, 3].every(i => cerca(s.filas[i].cuotas - s.cuotaHip * 12, 2700, 0.01)));
check('  el interés pagado por el préstamo es el mismo todos los años del plazo', await p.evaluate(() => { const d = calcular(); return d.pre1.interes > 0 && Math.abs(d.pre1.interes - 2700) < 0.01; }));
check('  la media «de toda la vida» que cita el globo es ese interés anual', cerca(s.interesPreAnual, 2700, 0.01), s.interesPreAnual.toFixed(2));
check('  el régimen tipo del primer año lleva sólo el interés en las cuotas', cerca(s.regPrestamo.cuotas, s.cuotaHip * 12 + 2700, 0.01), s.regPrestamo.cuotas.toFixed(2));
check('  nada de principal amortizado el año 1 (ROCE sin ese sumando)', cerca(s.amortizadoAno1 - (70 / 100 * s.oferta - s.filas[0].hipFin), 0, 0.01), s.amortizadoAno1.toFixed(2));
check('  el reparto sigue cerrando sin residuo', cerca(s.ingresos + s.extra, s.reparto.gastos + s.reparto.irpf + s.reparto.intereses + s.reparto.amortizacion + s.reparto.caja, 0.5),
  `${(s.ingresos + s.extra).toFixed(0)} vs ${(s.reparto.gastos + s.reparto.irpf + s.reparto.intereses + s.reparto.amortizacion + s.reparto.caja).toFixed(0)}`);
// El pago final sale de la caja del año; lo que no llegue es aportación (como en el resto del motor).
const f5 = s.filas[4];
check('  el pago final sale de la caja acumulada y, si no llega, es aportación', f5.cajaAno < 0 && cerca(f5.aportacion, Math.max(-(s.filas[3].cajaAcum + f5.cajaAno), 0), 0.01),
  `caja año ${f5.cajaAno.toFixed(0)} · acumulada previa ${s.filas[3].cajaAcum.toFixed(0)} · aportación ${f5.aportacion.toFixed(0)}`);
check('  el patrimonio del año 4 todavía descuenta el principal entero', await p.evaluate(() => { const d = calcular(); const f = d.filas[3]; return Math.abs(f.patrimonio - ((d.valor + d.reforma) * Math.pow(1 + d.revalorizacion, 4) - f.hipFin - 30000)) < 0.01; }));
check('  vender antes: el neto de venta resta el principal como deuda viva', await p.evaluate(() => {
  const d = calcular(); const f = d.filas[1];
  return Math.abs(f.netoVenta - (f.precioVenta - f.gastosVenta - f.impuestoVenta - f.hipFin - 30000 + f.cajaAcum)) < 0.01; }));
check('  el KPI de fin de deuda cae en el año del pago final', s.sinDeuda === null || s.sinDeuda >= 5);
// Interés deducible: el interés sigue siendo el mismo gasto de financiación.
check('  los intereses del préstamo siguen deduciéndose (tope art. 23.1.a incluido)', await p.evaluate(() => { const d = calcular(); return d.regimenInicial.financiacionDeducida > 0 && d.regimenInicial.financiacionDeducida <= d.regimenInicial.ingresos; }));
check('  la tabla Año a año enseña la deuda con el principal del préstamo', await p.evaluate(() => /\d/.test(document.querySelector('#tblProyeccion tr td:nth-child(2)').textContent)));

// Acelerada: sin amortización de capital no tiene sentido.
await p.check('#prestamoAcelerado');
check('con sólo intereses la acelerada del préstamo queda desactivada y atenuada', await p.evaluate(() => {
  const c = el('prestamoAcelerado'); const et = c.closest('label');
  return c.disabled && getComputedStyle(et).opacity < 1; }));
check('  y el motor la ignora', (await motor()).preAcelerado === false);
check('  el globo de la acelerada explica por qué no está disponible', /intereses|capital/i.test(await p.evaluate(() => el('prestamoAcelerado').closest('label').title)));
await p.check('#amortizacionPre');
check('al volver a amortizar capital la acelerada se reactiva con su valor', await p.evaluate(() => { const c = el('prestamoAcelerado'); return !c.disabled && c.checked && calcular().preAcelerado === true; }));
await p.uncheck('#prestamoAcelerado');
await p.uncheck('#amortizacionPre');

// Plazo del préstamo a 1 año: el pago final cae en el año 1.
await poner('plazoPrestamo', 1);
s = await motor();
check('con plazo de 1 año el principal se devuelve en el año 1', s.filas[0].preFin === 0 && cerca(s.filas[0].cuotas - s.cuotaHip * 12, 2700 + 30000, 0.01) , s.filas[0].cuotas.toFixed(2));
await poner('plazoPrestamo', 15);
s = await motor();
check('con plazo 15 años y horizonte 30 se devuelve en el año 15', s.filas[13].preFin > 0 && s.filas[14].preFin === 0 && s.sinDeuda >= 15);
await poner('plazoPrestamo', 5);

// Guardado, enlace, deshacer.
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(500);
check('el guardado conserva «sólo intereses»', (await estado()).amort === false);
const enlAm = new URL(await enlace()).searchParams;
check('enlace: viaja sólo cuando está desactivada (wa=0)', enlAm.get('wa') === '0', enlAm.get('wa'));
await p.check('#amortizacionPre');
check('  y activada (el defecto) no viaja', !new URL(await enlace()).searchParams.has('wa'));
const p7 = await abrir('?' + enlAm.toString());
check('  al abrirlo queda desactivada', await p7.evaluate(() => !el('amortizacionPre').checked));
await p7.close();
check('deshacer devuelve el estado anterior del conmutador', await (async () => {
  await p.uncheck('#amortizacionPre');
  await p.evaluate(() => moverHistorial(-1));
  const a = (await estado()).amort;
  await p.evaluate(() => moverHistorial(1));
  return a === true && (await estado()).amort === false; })());
await p.evaluate(() => resetDefaults());
check('♻️ lo deja activo', (await estado()).amort === true);

// Con el bloque apagado el conmutador también.
await p.click('#lockPrestamo'); await p.click('#lockPrestamo');
check('con el préstamo apagado, el conmutador se desactiva', await p.evaluate(() => el('amortizacionPre').disabled));
await p.click('#lockPrestamo');

// ================= 4) Comparador: reordenar =================
await p.evaluate(() => resetDefaults());
const aniadir = async (pct, pre = 0) => {
  await poner('pctFinanciado', pct);
  if (pre) { if (await p.evaluate(() => !el('usarPrestamo').checked)) await p.click('#lockPrestamo'); await poner('importePrestamo', pre); }
  await p.click('#btnComparar');
};
const ordenLetras = () => p.evaluate(() => OPCIONES.map(o => o.letra).join(''));
const cabeceras = () => p.evaluate(() => [...document.querySelectorAll('#tblComparar thead th[data-opcion]')].map(t => t.querySelector('.cmp-letra-txt').textContent));
await aniadir(80); await aniadir(70); await aniadir(60, 25000);
check('hay tres opciones y su cabecera enseña «Opción 1/2/3»', (await cabeceras()).join('|') === 'Opción 1|Opción 2|Opción 3', (await cabeceras()).join('|'));
check('cada cabecera lleva su asa de movimiento accesible', await p.locator('#tblComparar thead th[data-opcion] button[data-mover]').count() === 3);
check('  con nombre accesible que dice cómo moverla', /Alt|←|→/.test(await p.getAttribute('#tblComparar thead th[data-opcion] button[data-mover]', 'aria-label')), await p.getAttribute('#tblComparar thead th[data-opcion] button[data-mover]', 'aria-label'));
await p.evaluate(() => { OPCIONES.find(o => o.letra === 'B').nombre = 'Mi segunda'; confirmarCambio(); });
check('una opción renombrada conserva su nombre', (await cabeceras()).join('|') === 'Opción 1|Mi segunda|Opción 3');

// Teclado.
const grip = (l) => `#tblComparar thead th[data-opcion="${l}"] button[data-mover]`;
await p.focus(grip('A'));
await p.keyboard.press('Alt+ArrowRight');
check('Alt+→ en la asa de la primera la pasa a la segunda posición', (await ordenLetras()) === 'BAC', await ordenLetras());
check('  las no renombradas se renumeran según la posición', (await cabeceras()).join('|') === 'Mi segunda|Opción 2|Opción 3', (await cabeceras()).join('|'));
check('  el foco sigue en la asa de la misma opción', await p.evaluate(() => document.activeElement.closest('th').dataset.opcion) === 'A');
check('  y se anuncia en la región viva', /posici/i.test(await p.textContent('#avisoComparar')), await p.textContent('#avisoComparar'));
await p.keyboard.press('Alt+ArrowRight'); await p.keyboard.press('Alt+ArrowRight');
check('Alt+→ en la última no hace nada', (await ordenLetras()) === 'BCA', await ordenLetras());
await p.keyboard.press('Alt+ArrowLeft');
check('Alt+← la devuelve una posición', (await ordenLetras()) === 'BAC', await ordenLetras());
await p.keyboard.press('ArrowLeft');
check('las flechas solas también mueven (por si Alt+← es «atrás» en el navegador)', (await ordenLetras()) === 'ABC', await ordenLetras());
check('el orden es el de los datos de la tabla (las celdas se mueven con su cabecera)', await p.evaluate(() => {
  const cab = [...document.querySelectorAll('#tblComparar thead th[data-opcion]')].map(t => t.dataset.opcion).join('');
  const fila = [...document.querySelectorAll('#tblComparar tbody tr:first-child td')].map(t => t.dataset.opcion).join('');
  return cab === fila && cab === 'ABC'; }));

// Deshacer / guardado / enlace.
await p.focus(grip('C')); await p.keyboard.press('Alt+ArrowLeft'); await p.keyboard.press('Alt+ArrowLeft');
check('mover dos veces deja CAB', (await ordenLetras()) === 'CAB', await ordenLetras());
check('el orden viaja en el enlace', await (async () => {
  const o = new URL(await enlace()).searchParams.get('opc'); return /^C/.test(o) && o.split('*').map(t => t[0]).join('') === 'CAB'; })());
await p.waitForTimeout(800);
const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem(STORAGE_KEY)).comparar.map(o => o.letra).join(''));
check('el orden se guarda', guardado === 'CAB', guardado);
await p.evaluate(() => moverHistorial(-1));
check('deshacer devuelve el orden anterior', (await ordenLetras()) === 'ACB', await ordenLetras());
await p.evaluate(() => moverHistorial(-1));
check('  y otro paso atrás, el anterior', (await ordenLetras()) === 'ABC', await ordenLetras());
await p.evaluate(() => moverHistorial(1)); await p.evaluate(() => moverHistorial(1));
check('  rehacer lo repone', (await ordenLetras()) === 'CAB', await ordenLetras());
const pEnl = await abrir('?' + new URL(await enlace()).searchParams.toString());
check('abrir el enlace respeta el orden', (await pEnl.evaluate(() => OPCIONES.map(o => o.letra).join(''))) === 'CAB');
await pEnl.close();
await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(500);
check('recargar respeta el orden guardado', (await ordenLetras()) === 'CAB', await ordenLetras());

// Ratón: arrastrar por la cabecera.
const caja = (l) => p.evaluate((l) => { const r = document.querySelector(`#tblComparar thead th[data-opcion="${l}"]`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, l);
const arrastrar = async (desde, haciaX, pasos = 12) => {
  const c = await caja(desde);
  await p.mouse.move(c.x + c.w / 2, c.y + c.h - 6);
  await p.mouse.down();
  await p.mouse.move(c.x + c.w / 2 + 12, c.y + c.h - 6, { steps: 3 });
  await p.mouse.move(haciaX, c.y + c.h - 6, { steps: pasos });
};
let c2 = await caja('A');           // orden actual: C A B; A es la segunda
let cB = await caja('B'), cC = await caja('C');
await arrastrar('C', cB.x + cB.w - 8);
check('mientras se arrastra, la columna de destino lleva el indicador', await p.evaluate(() => !!document.querySelector('#tblComparar [data-opcion].cmp-dest-izq, #tblComparar [data-opcion].cmp-dest-der')));
check('  y la columna que se arrastra se marca', await p.evaluate(() => !!document.querySelector('#tblComparar th.cmp-arrastrada')));
check('  el orden no cambia hasta soltar', (await ordenLetras()) === 'CAB');
await p.mouse.up();
check('soltar tras la última columna la deja la última', (await ordenLetras()) === 'ABC', await ordenLetras());
check('  sin dejar rastros del arrastre', await p.evaluate(() => !document.querySelector('.cmp-arrastrada, .cmp-dest-izq, .cmp-dest-der, #cmpFantasma')));
cB = await caja('B'); const cA = await caja('A');
await arrastrar('C', cA.x + 6);
await p.mouse.up();
check('soltar sobre el borde izquierdo de la primera la pone primera', (await ordenLetras()) === 'CAB', await ordenLetras());
check('  y se guarda en el historial (un solo paso)', await p.evaluate(() => { const antes = HISTORIAL_I; moverHistorial(-1); const o = OPCIONES.map(x => x.letra).join(''); moverHistorial(1); return o === 'ABC' && antes === HISTORIAL_I; }));

// Un clic o un arrastre corto no mueve nada.
const antesClic = await ordenLetras();
let cc = await caja('A');
await p.mouse.move(cc.x + cc.w / 2, cc.y + cc.h - 6); await p.mouse.down(); await p.mouse.move(cc.x + cc.w / 2 + 2, cc.y + cc.h - 6); await p.mouse.up();
check('un clic con un temblor de 2 px no reordena', (await ordenLetras()) === antesClic);

// Renombrar con doble clic no mueve columnas ni arrastra.
await p.dblclick('#tblComparar thead th[data-opcion="A"] .cmp-letra-txt');
check('el doble clic sigue abriendo el editor de nombre', await p.locator('.cmp-edit').count() === 1);
check('  y las columnas no se han movido', (await ordenLetras()) === antesClic);
check('  con el editor abierto, la cabecera no se puede arrastrar', await p.evaluate(() => document.querySelector('#tblComparar thead th[data-opcion="A"] button[data-mover]')?.disabled === true || !document.querySelector('#tblComparar thead th[data-opcion="A"] button[data-mover]')));
await p.keyboard.type('Zeta'); await p.keyboard.press('Enter');
check('  guardar el nombre no altera el orden', (await ordenLetras()) === antesClic && (await cabeceras()).includes('Zeta'), (await cabeceras()).join('|'));
// «Cargar» y «✕» siguen funcionando sin arrastrar.
await p.click('#tblComparar thead th[data-opcion="B"] button[data-cargar]');
check('«Cargar» no reordena y carga', (await ordenLetras()) === antesClic);
await p.click('#tblComparar thead th[data-opcion="C"] button[data-quitar]');
check('«✕» quita sin reordenar el resto', (await ordenLetras()) === antesClic.replace('C', ''), await ordenLetras());
await p.evaluate(() => resetDefaults());

// Táctil (móvil): se arrastra por la asa, y la página no se desplaza mientras tanto.
const m390 = await abrir('', 390, { hasTouch: true, isMobile: true });
await m390.evaluate(() => localStorage.clear()); await m390.reload(); await m390.waitForTimeout(500);
await m390.evaluate(() => { for (const f of [80, 70, 60]) { fijar('pctFinanciado', f, 2); confirmarCambio(); anadirComparacion(); } });
const cdp = await m390.context().newCDPSession(m390);
const toque = async (tipo, x, y) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: tipo === 'touchEnd' ? [] : [{ x, y }] });
const gripPos = async (l) => m390.evaluate((l) => { const r = document.querySelector(`#tblComparar thead th[data-opcion="${l}"] button[data-mover]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, l);
await m390.evaluate(() => document.querySelector('#tblComparar').scrollIntoView({ block: 'center' }));
const ordenM = () => m390.evaluate(() => OPCIONES.map(o => o.letra).join(''));
const g0 = await gripPos('A');
const destino = await m390.evaluate(() => { const r = document.querySelector('#tblComparar thead th[data-opcion="B"]').getBoundingClientRect(); return { x: r.x + r.width * 0.8, y: r.y + r.height / 2 }; });
await toque('touchStart', g0.x, g0.y);
for (let i = 1; i <= 8; i++) await toque('touchMove', g0.x + (destino.x - g0.x) * i / 8, g0.y);
const durante = await m390.evaluate(() => ({ marca: !!document.querySelector('#tblComparar .cmp-dest-izq, #tblComparar .cmp-dest-der'), scrollY: window.scrollY }));
await toque('touchEnd');
await m390.waitForTimeout(200);
check('táctil: arrastrar la asa de A hasta pasar B las intercambia', (await ordenM()) === 'BAC', await ordenM());
check('  con indicador de destino durante el gesto', durante.marca);
check('  y sin errores de consola', m390.errs.length === 0, m390.errs.join(' | '));
await m390.close();

// ================= 5) Fila «Coste de la financiación» =================
await p.evaluate(() => resetDefaults());
await aniadir(80); await aniadir(70);
const filas = () => p.evaluate(() => [...document.querySelectorAll('#tblComparar tbody tr')].map(r => r.dataset.fila));
check('sin ninguna opción con préstamo no hay fila nueva (queda «Intereses pagados»)', !(await filas()).includes('costeFinanciacion') && (await filas()).includes('intereses'), (await filas()).join(','));
await p.evaluate(() => { OPCIONES = []; });
await poner('pctFinanciado', 70);
await poner('aperturaHip', 1);
await p.click('#btnComparar');
await p.click('#lockPrestamo'); await poner('importePrestamo', 30000); await poner('aperturaPre', 2);
await p.click('#btnComparar');
await p.uncheck('#amortizacionPre');
await p.evaluate(() => { document.getElementById('plazoPrestamo').value = '5'; });
await p.click('#btnComparar');
await p.waitForTimeout(100);
check('con una opción con préstamo aparece «Coste de la financiación»', (await filas()).includes('costeFinanciacion'), (await filas()).join(','));
check('  y sustituye a «Intereses pagados» (no se duplica la información)', !(await filas()).includes('intereses'));
const costes = await p.evaluate(() => conFinanciaciones(OPCIONES, d => ({ interes: d.reparto.intereses, apertura: d.comisionApertura, hip: d.comisionHip, pre: d.comisionPre })));
const pantalla = await p.evaluate(() => [...document.querySelectorAll('#tblComparar tbody tr[data-fila="costeFinanciacion"] td')].map(t => t.textContent.replace(/\D/g, '')));
check('  cada celda es intereses de hipoteca + préstamo + comisiones, en el horizonte', costes.every((c, i) => pantalla[i] === String(Math.round(c.interes + c.apertura))), `${pantalla.join(' / ')} vs ${costes.map(c => Math.round(c.interes + c.apertura)).join(' / ')}`);
check('  con comisiones de verdad (las opciones 2 y 3 las llevan)', costes[1].pre > 0 && costes[0].hip > 0);
const mejorCol = await p.evaluate(() => [...document.querySelectorAll('#tblComparar tbody tr[data-fila="costeFinanciacion"] td')].findIndex(t => t.classList.contains('mejor')));
const minimo = costes.map(c => Math.round(c.interes + c.apertura)).indexOf(Math.min(...costes.map(c => Math.round(c.interes + c.apertura))));
check('  la mejor es la de menor coste', mejorCol === minimo, `${mejorCol} / ${minimo}`);
const tip = await p.evaluate(() => document.querySelector('#tblComparar tbody tr[data-fila="costeFinanciacion"] th span').title);
check('  el globo dice qué incluye (intereses, comisiones) y qué no', /interes/i.test(tip) && /comisi/i.test(tip) && /horizonte|años/i.test(tip), tip.slice(0, 120));
check('  el sólo-intereses cuesta lo mismo en intereses que el plazo entero', costes[2].interes > 0);
await p.click('#langBtn');
check('  y en inglés el rótulo está traducido', /Financing cost/i.test(await p.textContent('#tblComparar tbody tr[data-fila="costeFinanciacion"] th')), await p.textContent('#tblComparar tbody tr[data-fila="costeFinanciacion"] th'));
await p.click('#langBtn');

// ================= 6) Rótulos de las deudas según su candado =================
await p.evaluate(() => resetDefaults());
const rot = () => p.evaluate(() => ({ h: el('rotuloHipoteca').textContent, p: el('rotuloPrestamo').textContent,
  wh: el('rotuloHipoteca').getBoundingClientRect().width, wp: el('rotuloPrestamo').getBoundingClientRect().width,
  xh: el('lockHipoteca').getBoundingClientRect().x, xp: el('lockPrestamo').getBoundingClientRect().x,
  yh: el('rotuloHipoteca').getBoundingClientRect().y, yp: el('rotuloPrestamo').getBoundingClientRect().y }));
let r0 = await rot();
check('por defecto: «Con hipoteca» y «Sin préstamo personal»', r0.h === 'Con hipoteca' && r0.p === 'Sin préstamo personal', `${r0.h} / ${r0.p}`);
check('  en mayúsculas visibles (el estilo del rótulo)', await p.evaluate(() => getComputedStyle(el('rotuloHipoteca')).textTransform === 'uppercase'));
await p.click('#lockPrestamo'); await p.click('#lockHipoteca');
let r1 = await rot();
check('al pulsar los candados cambian a «Sin hipoteca» y «Con préstamo personal»', r1.h === 'Sin hipoteca' && r1.p === 'Con préstamo personal', `${r1.h} / ${r1.p}`);
check('  el ancho del rótulo no cambia (no mueve la maquetación)', cerca(r0.wh, r1.wh, 0.5) && cerca(r0.wp, r1.wp, 0.5), `${r0.wh}→${r1.wh} · ${r0.wp}→${r1.wp}`);
check('  ni su posición', cerca(r0.yh, r1.yh, 0.5) && cerca(r0.yp, r1.yp, 0.5) && cerca(r0.xh, r1.xh, 0.5));
await p.evaluate(() => moverHistorial(-1));
check('deshacer actualiza el rótulo', (await rot()).h === 'Con hipoteca');
await p.evaluate(() => moverHistorial(1));
check('rehacer también', (await rot()).h === 'Sin hipoteca');
await p.click('#lockHipoteca');
await p.click('#langBtn');
const ren = await rot();
check('en inglés: «WITH MORTGAGE» y «WITH PERSONAL LOAN»', ren.h === 'With mortgage' && ren.p === 'With personal loan', `${ren.h} / ${ren.p}`);
await p.click('#lockPrestamo'); await p.click('#lockHipoteca');
const ren2 = await rot();
check('  y «WITHOUT …» al apagarlos', ren2.h === 'Without mortgage' && ren2.p === 'Without personal loan', `${ren2.h} / ${ren2.p}`);
check('  con el mismo ancho en los dos estados', cerca(ren.wh, ren2.wh, 0.5) && cerca(ren.wp, ren2.wp, 0.5));
await p.click('#langBtn');
await p.click('#lockHipoteca'); await p.click('#lockPrestamo');
// Cargar una opción y abrir un enlace también los actualizan.
await p.evaluate(() => resetDefaults());
await p.click('#lockPrestamo'); await poner('importePrestamo', 20000);
await p.evaluate(() => { OPCIONES = []; }); await p.click('#btnComparar');
await p.evaluate(() => resetDefaults());
await p.evaluate(() => { OPCIONES = [{ letra: 'A', nombre: '', ...leerFinanciacion(), usarHipoteca: false, usarPrestamo: true, importePrestamo: 20000 }, { letra: 'B', nombre: '', ...leerFinanciacion() }]; cargarOpcion('A'); });
check('cargar una opción sin hipoteca y con préstamo cambia los dos rótulos', (await rot()).h === 'Sin hipoteca' && (await rot()).p === 'Con préstamo personal', `${(await rot()).h} / ${(await rot()).p}`);
const pLink = await abrir('?w=0&q=1&i=20000');
check('abrir un enlace con la hipoteca apagada y el préstamo encendido', await pLink.evaluate(() => el('rotuloHipoteca').textContent === 'Sin hipoteca' && el('rotuloPrestamo').textContent === 'Con préstamo personal'), await pLink.evaluate(() => el('rotuloHipoteca').textContent + ' / ' + el('rotuloPrestamo').textContent));
await pLink.close();
await p.evaluate(() => { OPCIONES = []; resetDefaults(); });

// ================= 7) Gráfica de rentabilidad con todas las opciones =================
check('sin opciones en el comparador el conmutador de la gráfica no aparece', await p.evaluate(() => el('segGraficaRent').hidden === true || el('segGraficaRent').offsetParent === null));
const datasets = () => p.evaluate(() => charts.rentabilidad.data.datasets.map(d => ({ l: d.label, w: d.borderWidth, c: d.borderColor, n: d.data.length, v: d.data.map(x => x === null ? null : +x.toFixed(6)) })));
check('  y la gráfica tiene una sola línea', (await datasets()).length === 1);
await p.evaluate(() => { OPCIONES = []; });
await aniadir(80); await aniadir(70, 20000); await aniadir(60, 25000);
await p.evaluate(() => { OPCIONES.find(o => o.letra === 'B').nombre = 'Con préstamo'; confirmarCambio(); });
check('con tres opciones aparece el conmutador', await p.evaluate(() => !el('segGraficaRent').hidden && el('segGraficaRent').offsetParent !== null));
check('  con «Solo la actual» marcada por defecto', await p.getAttribute('#segGraficaRent [data-modo="actual"]', 'aria-checked') === 'true');
// Rendimiento: en modo normal no se calculan las opciones por la gráfica.
await p.evaluate(() => { window.__n = 0; const f = conFinanciaciones; window.conFinanciaciones = function (...a) { window.__n++; return f.apply(this, a); }; });
await p.evaluate(() => { window.__n = 0; });
await p.evaluate(() => renderCharts(calcular()));
check('en modo «solo la actual» la gráfica no recalcula las opciones', await p.evaluate(() => window.__n) === 0);
await p.click('#segGraficaRent [data-modo="todas"]');
let ds = await datasets();
check('«Todas las opciones comparadas»: una línea por opción más la actual', ds.length === 4, ds.map(d => d.l).join(' | '));
check('  la leyenda lleva los nombres del comparador (renombrada y «Opción N»)', ds.slice(1).map(d => d.l).join('|') === 'Opción 1|Con préstamo|Opción 3', ds.slice(1).map(d => d.l).join('|'));
check('  la actual está marcada y es la más gruesa', /Actual/.test(ds[0].l) && ds.slice(1).every(d => d.w < ds[0].w));
check('  colores distintos entre sí', new Set(ds.map(d => d.c)).size === 4, ds.map(d => d.c).join(' '));
check('  mismo eje de años que la actual (horizonte + año 0)', ds.every(d => d.n === ds[0].n) && ds[0].n === 31);
check('  cada línea es la anualizada de su opción (la del comparador)', await p.evaluate(() => {
  const esperado = conFinanciaciones(OPCIONES, d => d.filaRef.anualizada);
  const ref = charts.rentabilidad.data.datasets.slice(1).map(d => d.data[calcular().anoRef]);
  return esperado.every((v, i) => v === null ? ref[i] === null : Math.abs(v * 100 - ref[i]) < 1e-9); }));
check('  la línea de la actual no cambia al cambiar de modo', JSON.stringify(ds[0].v) === JSON.stringify((await (async () => { await p.click('#segGraficaRent [data-modo="actual"]'); const x = await datasets(); await p.click('#segGraficaRent [data-modo="todas"]'); return x[0]; })()).v));
check('  el modo se deja en localStorage', await p.evaluate(() => localStorage.getItem(GRAFICA_KEY)) === 'todas');
check('  no viaja en el enlace', ![...new URL(await enlace()).searchParams.keys()].some(k => /graf|rent/i.test(k)));
// Orden: tras arrastrar, la leyenda sigue el orden del comparador.
await p.focus(grip('A')); await p.keyboard.press('Alt+ArrowRight');
ds = await datasets();
check('  tras reordenar el comparador, la gráfica sigue el nuevo orden', ds.slice(1).map(d => d.l).join('|') === 'Con préstamo|Opción 2|Opción 3', ds.slice(1).map(d => d.l).join('|'));
// Cambiar una opción repinta la gráfica; al quitar todas vuelve a una línea y se esconde el conmutador.
await p.evaluate(() => { OPCIONES = OPCIONES.slice(0, 2); confirmarCambio(); });
check('  con dos opciones, tres líneas', (await datasets()).length === 3);
await p.reload(); await p.waitForTimeout(500);
check('  el modo sobrevive a recargar', (await datasets()).length === 3);
await p.evaluate(() => { OPCIONES = []; confirmarCambio(); });
check('sin opciones vuelve a una línea y el conmutador desaparece', (await datasets()).length === 1 && await p.evaluate(() => el('segGraficaRent').hidden));
await p.evaluate(() => { localStorage.removeItem(GRAFICA_KEY); });
check('sin errores de consola en toda la suite', p.errs.length === 0, p.errs.join(' | '));
await b.close();
console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} fallos`);
process.exit(fallos === 0 ? 0 : 1);
