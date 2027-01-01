// Abre index.html en un Chromium sin cabeza con las dependencias de CDN servidas desde
// node_modules. Así las pruebas no dependen de la red, y en entornos que bloquean los CDN
// (como el sandbox donde se escribieron) funcionan igual.
//
// Tailwind es un fichero compilado (tailwind.css) que se carga como cualquier otro fichero local.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// RETIRO_INDEX permite abrir otra versión de la página (p. ej. `index.viejo.html`, al lado de la
// buena, para que tailwind.css se resuelva igual): así se comprueba que una suite nueva FALLA con el
// código anterior, que es lo que la hace una guardia y no una decoración.
export const INDEX = 'file://' + path.join(ROOT, process.env.RETIRO_INDEX || 'index.html');

const chartJs = readFileSync(path.join(ROOT, 'node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const annotationJs = readFileSync(path.join(ROOT, 'node_modules/chartjs-plugin-annotation/dist/chartjs-plugin-annotation.js'), 'utf8');

// Chromium: el que Playwright tenga instalado, o el que indique PW_CHROMIUM, o el
// preinstalado del sandbox si existe.
export function launchOptions() {
  const exe = process.env.PW_CHROMIUM || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : null);
  // Bajo file:// Chromium trata cada fichero como un origen distinto y no deja leer las reglas de
  // una hoja enlazada (cssRules lanza SecurityError). La suite 11 necesita leerlas.
  const args = ['--allow-file-access-from-files'];
  return exe ? { executablePath: exe, args } : { args };
}

// pinClock: getRemainingYearFraction() lee el reloj en cada llamada, así que dos ejecuciones
// separadas por segundos ya difieren en el octavo decimal. Se congela para que las pruebas
// midan el código y no el paso del tiempo, y se recalcula una vez para que las tablas queden
// coherentes con esa fracción.
// La fecha del navegador va con esa fracción: 0,31 de año por delante es septiembre. Con la del reloj, las
// pruebas que pasaban en diciembre fallaban el 1 de enero. RETIRO_FECHA=2028-09-10 las pasa en otro año.
const FECHA = process.env.RETIRO_FECHA || '2026-09-10';
export const ANIO = Number(FECHA.slice(0, 4));

export async function open({ waitMs = 1500, onDialog = null, pinClock = true } = {}) {
  const browser = await chromium.launch(launchOptions());
  const page = await browser.newPage();
  if (pinClock) await page.clock.setFixedTime(new Date(`${FECHA}T12:00:00`));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (onDialog) page.on('dialog', onDialog);
  await page.route('**/npm/chart.js**', r => r.fulfill({ contentType: 'application/javascript', body: chartJs }));
  await page.route('**chartjs-plugin-annotation**', r => r.fulfill({ contentType: 'application/javascript', body: annotationJs }));
  // Red cortada a propósito: la página pide tipos de cambio y precio del oro en vivo, y las
  // pruebas (la 21 en concreto) asumen que no contestan. Sin esto el resultado dependía de la
  // red. Una suite que quiera una respuesta concreta registra su propia ruta después, que gana
  // a esta (Playwright consulta las rutas de la última a la primera).
  await page.route('**/open.er-api.com/**', r => r.abort());
  await page.route('**/api.gold-api.com/**', r => r.abort());
  await page.goto(INDEX);
  await page.waitForTimeout(waitMs);
  if (pinClock) {
    await page.evaluate(() => {
      getRemainingYearFraction = () => 0.31;
      runSimulation();
    });
  }
  page.setDefaultTimeout(30 * 60 * 1000);
  return { browser, page, errors };
}

export class AssertionFailed extends Error {}

export function assert(cond, msg) {
  if (!cond) throw new AssertionFailed(msg);
}

export function near(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) {
    throw new AssertionFailed(`${msg}: ${actual} no está a ±${tol} de ${expected}`);
  }
}

// Intercepta window.open para leer el HTML del informe PDF sin abrir ventanas.
export async function capturePdf(page) {
  await page.evaluate(() => {
    window.__pdf = null;
    window.open = () => ({
      document: { open() {}, write(h) { window.__pdf = h; }, close() {} },
      focus() {}, print() {}, set onload(f) {}, get onload() { return null; }
    });
  });
}

// Espera a que importData termine, sea cual sea el resultado: siempre acaba en un alert (éxito,
// aviso o error), así que ese diálogo es la señal real de que ya acabó. Una espera fija de 2,5 s
// fallaba con la máquina cargada (la lectura del fichero y applyStateObject tardan más) y
// sobraba cuando no lo estaba. `dialogos` es el array que rellena el onDialog de la suite.
export async function esperaDialogo(page, dialogos, { tope = 15000 } = {}) {
  const t0 = Date.now();
  while (dialogos.length === 0) {
    if (Date.now() - t0 > tope) throw new AssertionFailed(`importData no mostró ningún diálogo en ${tope} ms`);
    await page.waitForTimeout(25);
  }
}
