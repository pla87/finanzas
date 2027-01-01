// Cuarta revisión: lo que se escribe no se pierde por el camino. Un recorte medido con otra cifra a medio
// teclear, una comisión guardada con su deuda apagada, la oferta de un enlace, la tasación vaciada y el
// nombre de una opción que nadie ha cambiado.
import { chromium } from 'playwright';
import { PAGINA, CHARTJS, CHROMIUM } from './comun.mjs';
const b = await chromium.launch({ executablePath: CHROMIUM, args: ['--allow-file-access-from-files'] });
const abrir = async (sufijo = '') => {
  const c = await b.newContext({ viewport: { width: 1440, height: 1300 } }), p = await c.newPage();
  await p.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHARTJS, contentType: 'application/javascript' }));
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(PAGINA + sufijo); await p.waitForTimeout(300);
  // Tecla a tecla, como una persona: el recálculo a media cifra es justo lo que se prueba.
  p.poner = async (id, v) => { await p.click('#' + id); await p.press('#' + id, 'Control+a'); await p.keyboard.type(String(v)); await p.keyboard.press('Tab'); await p.waitForTimeout(40); };
  p.v = (id) => p.inputValue('#' + id); p.t = (id) => p.textContent('#' + id);
  return p;
};
let fallos = 0;
const check = (n, ok, d = '') => { if (!ok) fallos++; console.log(`${ok ? 'ok   ' : 'FALLO'} ${n.padEnd(70)} ${d}`); };
const errs = [];

// ---------- 1) teclear otra cifra no recorta el préstamo ----------
let p = await abrir();
await p.click('#lockPrestamo'); await p.poner('importePrestamo', 60000);
await p.poner('oferta', 1000000);
check('oferta 1.000.000 tecleada: el préstamo sigue en 60.000', await p.v('importePrestamo') === '60.000', await p.v('importePrestamo'));
await p.poner('oferta', 100000);
const tope = await p.t('outTopePrestamo'), corto = await p.v('importePrestamo');
check('si al acabar no cabe, sí se recorta a su tope', corto !== '60.000' && tope.includes(corto), `${corto} · tope ${tope}`);
check('  y se avisa', !(await p.evaluate(() => document.getElementById('avisoLimite').hidden)));
errs.push(...p.errs);
p = await abrir();
await p.click('#lockPrestamo'); await p.poner('importePrestamo', 30000); await p.click('#modoAperturaPre'); await p.poner('aperturaPre', 1200);
await p.poner('importePrestamo', 10000);
check('la comisión en € aguanta mientras se teclea el préstamo', await p.v('aperturaPre') === '1.200,00', await p.v('aperturaPre'));

// ---------- 2) la comisión en € de una deuda apagada se conserva ----------
p = await abrir();
await p.click('#modoAperturaHip'); await p.poner('aperturaHip', 1500);
const liquidez = await p.t('outLiquidez');
await p.click('#lockHipoteca'); await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(300); await p.click('#lockHipoteca');
check('recargar con la hipoteca apagada conserva su comisión', await p.v('aperturaHip') === '1.500,00' && await p.t('outLiquidez') === liquidez, `${await p.v('aperturaHip')} · ${await p.t('outLiquidez')}`);
await p.click('#lockHipoteca'); await p.poner('alquiler', 1300);
await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Control+z'); await p.waitForTimeout(80); await p.click('#lockHipoteca');
check('y deshacer con ella apagada, también', await p.v('aperturaHip') === '1.500,00', await p.v('aperturaHip'));
errs.push(...p.errs);

// ---------- 3) el enlace abre con la misma oferta ----------
p = await abrir();
await p.poner('precioAnunciado', 300000); await p.poner('oferta', 247000);
const u = await p.evaluate(() => enlaceConCalculos());
let q = await abrir(u.slice(u.indexOf('?')));
check('la oferta del ejemplo con otro precio viaja exacta', await q.v('oferta') === '247.000' && await q.t('outLiquidez') === await p.t('outLiquidez'), await q.v('oferta'));
q = await abrir(); const limpio = await q.evaluate(() => enlaceConCalculos());
check('sin cambios, el enlace sigue sin cifras', !/[?&]o=/.test(limpio), limpio);

// ---------- 4) vaciar la tasación no la hace propia; escribirla, sí ----------
p = await abrir();
await p.click('#tasacion'); await p.press('#tasacion', 'Control+a'); await p.keyboard.press('Delete'); await p.keyboard.press('Tab');
await p.poner('oferta', 200000);
check('vaciada, la tasación sigue a la oferta', await p.v('tasacion') === '200.000' && !(await p.isChecked('#tasacionPropia')), await p.v('tasacion'));
await p.poner('tasacion', 230000); await p.click('#tasacion'); await p.press('#tasacion', 'Control+a'); await p.keyboard.press('Delete'); await p.keyboard.press('Tab');
await p.poner('oferta', 210000);
check('una propia que se vacía vuelve a su cifra y sigue siendo propia', await p.v('tasacion') === '230.000' && await p.isChecked('#tasacionPropia'), await p.v('tasacion'));
errs.push(...p.errs);

// ---------- 5) abrir el editor de nombre y salir no pone nombre ----------
p = await abrir();
await p.click('#btnComparar'); await p.poner('pctFinanciado', 50); await p.click('#btnComparar');
await p.evaluate(() => renombrarOpcion(document.querySelector('#comparar [data-renombrar]'))); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
check('salir del editor sin cambiar nada no fija el nombre', await p.evaluate(() => OPCIONES.every(o => !o.nombre)), await p.evaluate(() => JSON.stringify(OPCIONES.map(o => o.nombre))));
await p.evaluate(() => renombrarOpcion(document.querySelector('#comparar [data-renombrar]'))); await p.keyboard.type('Banco'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
check('y escribir uno, sí', await p.evaluate(() => OPCIONES[0].nombre) === 'Banco');

// ---------- 6) la cabecera de la tabla de rentabilidades dice el coste que usa ----------
p = await abrir('?p=35000&o=32000&ver=2');
const filas = await p.evaluate(() => [...document.querySelectorAll('#tablaRentabilidades tbody tr')].map(r => r.cells[0].textContent));
check('un piso barato: pasos de 2.500 € sin redondear a miles', filas.some(f => /,5k/.test(f)) && new Set(filas).size === filas.length, filas.join(' '));
errs.push(...p.errs);
check('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(fallos ? 1 : 0);
