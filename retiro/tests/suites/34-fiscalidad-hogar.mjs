// Fiscalidad del hogar, con cifras contra un cálculo independiente escrito aquí (escalas y
// reducciones de la ley, no el código de la página). Lo que fija esta suite:
//  - educación: el coste de los hijos se indexa con la inflación como el resto de gastos (antes se
//    quedaba en euros de hoy toda la vida);
//  - alquileres e intereses de la caja se reparten por TITULAR (p1, p2, conjunto = 50/50), no a
//    medias siempre: un piso de la persona sin sueldo tributa en su declaración, no en la del otro;
//  - la venta de un inmueble tributa por titular (conjunto = mitad cada uno, cada uno por su escala
//    del ahorro) y APILADA sobre el resto del ahorro del año; la vista previa del modal también
//    reparte por titular;
//  - el primer año (truncado a los meses que quedan) se declara anualizado y la cuota se prorratea:
//    con 0,31 de año, 40.000 € de sueldo pagan 0,31 × la cuota de un año entero (antes los 12.400 €
//    cobrados caían bajo los 7.302 € de reducción por trabajo, pensados para 12 meses, y casi no
//    pagaban);
//  - el autónomo es rendimiento de actividad económica (estimación directa simplificada): gastos de
//    difícil justificación (5 %, máximo 2.000 €) y reducción del art. 32.2.3.º, sin las del trabajo
//    por cuenta ajena (arts. 19 y 20);
//  - Ceuta y Melilla: escala del art. 65 y deducción del 60 % de la cuota (art. 68.4 LIRPF); Asturias
//    y Canarias, las escalas de sus leyes de 2025.
import { ANIO } from '../harness.mjs';
import { instalaPlanMinimo } from '../plan-minimo.mjs';

// --- Oráculo independiente -------------------------------------------------------------------
const escala = (tramos, x) => { let t = 0, previo = 0; for (const [tope, tipo] of tramos) { if (x > previo) { t += (Math.min(x, tope) - previo) * tipo; previo = tope; } else break; } return t; };
const ESTATAL = [[12450, .095], [20200, .12], [35200, .15], [60000, .185], [300000, .225], [1e18, .245]];
const MADRID = [[13362.22, .085], [19004.63, .107], [35425.68, .128], [57320.4, .174], [1e18, .205]];
const ASTURIAS = [[12450, .09], [17707.2, .12], [33007.2, .14], [53407.2, .192], [70000, .215], [90000, .225], [175000, .25], [1e18, .26]];
const CANARIAS = [[14064, .09], [19869, .115], [36750, .14], [58890, .185], [95413, .235], [126591, .25], [1e18, .26]];
const CEUTA = [[12450, .095], [20200, .12], [35200, .15], [60000, .185], [1e18, .225]];
const AHORRO = [[6000, .19], [50000, .21], [200000, .23], [300000, .27], [1e18, .30]];
const ahorro = (x) => (x > 0 ? escala(AHORRO, x) : 0);
// Cuota de la base general con el mínimo personal (5.550 €, que tributa al tipo inicial de las dos escalas).
const cuota = (autonomica, base) => { if (base <= 0) return 0; const m = Math.min(base, 5550); return Math.max(0, escala(ESTATAL, base) + escala(autonomica, base) - escala(ESTATAL, m) - escala(autonomica, m)); };

export default async function run({ open, assert, near }) {
  const { browser, page, errors } = await open();
  try {
    await instalaPlanMinimo(page);
    const fr = 0.31; // fracción de año congelada por el arnés

    // ---------------- Educación indexada con la inflación (punto 2) ----------------
    {
      const r = await page.evaluate(() => {
        const mac = { eduColegio: 'concertado', eduGuarderia: 'privada', eduUniversidad: 'prestigio', childrenEmancipationAge: '25', inflation: '3', propertyInflation: '3', rentInflation: '3' };
        const sin = cargaPlan(planMinimo({ kids: [], macro: mac })).proj;
        const con = cargaPlan(planMinimo({ kids: [6], macro: mac })).proj;
        const extra = (y) => con.find(p => p.y === y).livingExpenses - sin.find(p => p.y === y).livingExpenses;
        const y0 = new Date().getFullYear();
        return { a: extra(y0 + 2), b: extra(y0 + 8) };   // hijo de 8 y de 14 años: los dos en el colegio
      });
      // En ambos años el hijo está en el colegio (misma partida de educación) y la partida personal
      // es la misma: todo el extra sube con el IPC, así que el cociente es 1,03^6.
      near(r.b / r.a, Math.pow(1.03, 6), 1e-3, 'el coste de educación debe subir con el IPC (cociente entre dos años de colegio)');
    }

    // ---------------- Alquiler e intereses por titular (punto 3) ----------------
    {
      const r = await page.evaluate(() => {
        const caja = (o, v) => ({ id: 'c1', name: 'Caja', category: 'cash', owner: o, currency: 'EUR', value: v, cashReturnPct: 3, useReturnPct: 0, capitalReturnPct: 0 });
        const piso = (o) => ({ id: 're1', name: 'Piso', category: 'real_estate', owner: o, currency: 'EUR', value: 300000, purchasePrice: 200000, purchaseDate: '2010-01', monthlyRent: 2000, useType: 'rented', cashReturnPct: 0, useReturnPct: 0, opexPct: 10, hasMaint: false });
        const mac = { reDeduction: '0', inflation: '0', propertyInflation: '0', rentInflation: '0', pensionGrowth: '0' };
        const total = {};
        for (const ow of ['p1', 'p2', 'joint']) {
          const p = cargaPlan(planMinimo({ partner: true, s1: 80000, s2: 0, assets: [{ ...caja('p1', 50000), cashReturnPct: 0 }, piso(ow)], macro: mac })).proj.find(x => x.y === new Date().getFullYear() + 4);
          total[ow] = p.netLabor + p.netRental;
        }
        // Intereses: la caja de P1 (300.000 € al 3 %) es de P1; la de P2, de P2; la conjunta, a medias.
        const bases = {};
        for (const ow of ['p1', 'p2', 'joint']) {
          cargaPlan(planMinimo({ partner: true, s1: 40000, s2: 40000, assets: [caja(ow, 300000)], macro: { inflation: '0', cashYield: '3' } }));
          const y = new Date().getFullYear() + 4;
          const tr = [...document.querySelectorAll('#cashflowTableBody tr')].find(t => t.querySelector('td')?.innerText.trim().startsWith(String(y)));
          const tip = tr.querySelectorAll('td')[tr.querySelectorAll('td').length - 6]?.getAttribute('title') || [...tr.querySelectorAll('td')].map(td => td.getAttribute('title') || '').find(t => /BASE IMPONIBLE DEL AHORRO/.test(t)) || '';
          const m = [...tip.matchAll(/Base ([\d.]+)/g)].map(x => parseInt(x[1].replace(/\./g, ''), 10));
          bases[ow] = m;
        }
        return { total, bases };
      });
      // El piso de quien no tiene sueldo tributa a un tipo mucho menor: lo que queda en el hogar (sueldo
      // neto + alquiler neto) es mayor con el piso de P2 que con el de P1, y el conjunto va en medio.
      assert(r.total.p2 > r.total.joint + 500 && r.total.joint > r.total.p1 + 500, `el IRPF del alquiler debe seguir al titular: ${JSON.stringify(r.total)}`);
      // Intereses: 300.000 € al 3 % = 9.000 €/año para su titular. Lo que el hogar ahorra después entra a
      // medias, como en las demás carteras: la diferencia entre los dos tiene que ser justo la de hoy.
      const [b1p1, b2p1] = r.bases.p1, [b1p2, b2p2] = r.bases.p2, [b1j, b2j] = r.bases.joint;
      assert(Math.abs(b1p1 - b2p1 - 9000) < 10, `caja de P1: bases ${r.bases.p1}`);
      assert(Math.abs(b2p2 - b1p2 - 9000) < 10, `caja de P2: bases ${r.bases.p2}`);
      assert(Math.abs(b1j - b2j) < 10 && b1j > 4000, `caja conjunta: mitad cada uno: ${r.bases.joint}`);
    }

    // ---------------- Venta de inmueble: titular y apilado (punto 4) ----------------
    {
      const y0 = ANIO;
      const venta = async (partner, owner, divAnual) => page.evaluate(([partner, owner, divAnual, y0]) => {
        const caja = { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 };
        const piso = { id: 're1', name: 'Piso', category: 'real_estate', owner, currency: 'EUR', value: 300000, purchasePrice: 100000, purchaseDate: '2010-01', monthlyRent: 0, useType: 'vacant', cashReturnPct: 0, useReturnPct: 0, opexPct: 0, hasMaint: false };
        const fondo = { id: 'd1', name: 'Dividendos', category: 'divStocks', owner: 'p1', currency: 'EUR', value: divAnual * 25, cashReturnPct: 4, useReturnPct: 0, capitalReturnPct: 2 };
        const assets = divAnual ? [caja, piso, fondo] : [caja, piso];
        const f = planMinimo({ partner, assets, macro: { inflation: '2', divYield: '4' } });
        f.realEstateEvents = [{ id: 's1', assetId: 're1', type: 'sell', year: y0 + 4 }];
        const p = cargaPlan(f).proj;
        const d = p.find(x => x.y === y0 + 4);
        return { cap: d.capTaxesPaid, vendido: d.endRE === 0 };
      }, [partner, owner, divAnual, y0]);
      // Se vende a precio de cierre: cuatro años y la fracción del año en curso (0,31, fija en el arnés).
      const gananciaVenta = (V0, pp) => { const venta = V0 * Math.pow(1.02, 4.31); return Math.max(0, venta - pp - pp * 0.10 - venta * 0.03); };
      const g = gananciaVenta(300000, 100000);
      // A los cuatro años los tramos han subido con el IPC del plan.
      const k = Math.pow(1.02, 4), ahorroIpc = (x) => k * ahorro(x / k);
      const a = await venta(false, 'p1', 0);
      const b = await venta(true, 'joint', 0);
      const c = await venta(true, 'p1', 0);
      assert(a.vendido && b.vendido && c.vendido, 'el inmueble debe haberse vendido');
      near(a.cap, ahorroIpc(g), 1, 'sin pareja: toda la plusvalía por la escala del ahorro');
      near(b.cap, 2 * ahorroIpc(g / 2), 1, 'conjunto: la mitad de la plusvalía en cada declaración (cada una por su escala)');
      near(c.cap, ahorroIpc(g), 1, 'inmueble de P1 con pareja: tributa todo P1');
      assert(b.cap < a.cap - 500, 'el reparto entre dos titulares debe bajar la cuota respecto a una sola escala');
      // Apilada: con 20.000 €/año de dividendos del mismo titular, la plusvalía se suma a esa base y entra
      // en tramos más altos; antes se gravaba sola, como si el ahorro del año fuera cero.
      const d = await venta(false, 'p1', 20000);
      assert(d.cap > a.cap + 500, `la plusvalía debe apilarse sobre los dividendos del año: ${d.cap} frente a ${a.cap} sin ellos`);
    }

    // Vista previa del modal: reparte por titular, igual que la proyección.
    {
      const r = await page.evaluate(() => {
        const f = planMinimo({ partner: true, assets: [
          { id: 'c1', name: 'Caja', category: 'cash', owner: 'p1', currency: 'EUR', value: 50000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0 },
          { id: 'reJ', name: 'Piso J', category: 'real_estate', owner: 'joint', currency: 'EUR', value: 400000, purchasePrice: 100000, purchaseDate: '2010-01', monthlyRent: 0, useType: 'vacant', cashReturnPct: 0, useReturnPct: 0, opexPct: 0, hasMaint: false },
          { id: 'reP', name: 'Piso P1', category: 'real_estate', owner: 'p1', currency: 'EUR', value: 400000, purchasePrice: 100000, purchaseDate: '2010-01', monthlyRent: 0, useType: 'vacant', cashReturnPct: 0, useReturnPct: 0, opexPct: 0, hasMaint: false }
        ] });
        cargaPlan(f);
        openReEventModal(new Date().getFullYear() + 2);
        const sel = document.getElementById('reSellAssetSelect');
        const leer = (id) => {
          if (![...sel.options].some(o => o.value === id)) { const o = document.createElement('option'); o.value = id; o.text = id; sel.appendChild(o); }
          sel.value = id; updateReSellPreviewDetails();
          return parseInt(document.getElementById('lblSellTaxEst').innerText.replace(/\D/g, ''), 10);
        };
        return { joint: leer('reJ'), p1: leer('reP') };
      });
      assert(r.p1 > 0 && r.joint > 0 && r.joint < r.p1 - 500, `vista previa: el piso conjunto (${r.joint}) debe pagar menos que el de P1 (${r.p1}) por repartirse en dos escalas`);
    }

    // ---------------- Primer año truncado (punto 5) ----------------
    {
      const S = 40000;
      const r = await page.evaluate((S) => {
        const p = cargaPlan(planMinimo({ s1: S })).proj[0];
        return { y: p.y, netLabor: p.netLabor, ss: calculateWorkerSocialSecurity(S) };
      }, S);
      // Se declara el sueldo ANUALIZADO y la cuota se prorratea: el neto del año truncado es
      // fr × (sueldo − SS − cuota anual).
      const anual = S - r.ss;
      const esperado = fr * (anual - cuota(MADRID, anual - Math.min(2000, anual) - 0 - reduccionTrabajo(anual - Math.min(2000, anual))));
      near(r.netLabor, esperado, 2, `neto del primer año (${r.y}) con ${fr} de año`);
      // Un año completo posterior no se toca: paga la cuota anual entera.
      const completo = await page.evaluate((S) => { const p = cargaPlan(planMinimo({ s1: S, macro: { inflation: '0' } })).proj; return p[2].netLabor; }, S);
      const anualSS = await page.evaluate((S) => calculateWorkerSocialSecurity(S), S);
      const rn = (S - anualSS) - 2000;
      near(completo, (S - anualSS) - cuota(MADRID, rn - reduccionTrabajo(rn)), 2, 'un año completo paga la cuota anual entera');
    }

    // ---------------- Autónomo (punto 6) ----------------
    {
      const r = await page.evaluate(() => ({
        a: getGeneralBaseBreakdown(0, 0, 0, 0, 5000), b: getGeneralBaseBreakdown(0, 0, 0, 0, 10000),
        c: getGeneralBaseBreakdown(0, 0, 0, 0, 30000), d: getGeneralBaseBreakdown(0, 0, 0, 0, 80000),
        trabajo: getGeneralBaseBreakdown(15000, 0, 0, 0, 0), actividad15: getGeneralBaseBreakdown(0, 0, 0, 0, 15000)
      }));
      // Difícil justificación: 5 % con tope de 2.000 €. Art. 32.2.3.º: rentas < 12.000 €: 1.620 € hasta 8.000 €,
      // y 1.620 − 0,405 × (rentas − 8.000) entre 8.000 y 12.000 €; nada por encima.
      near(r.a.base, 5000 * .95 - 1620, 0.01, 'actividad de 5.000 €');
      near(r.b.base, 9500 - (1620 - 0.405 * (9500 - 8000)), 0.01, 'actividad de 10.000 €');
      near(r.c.base, 30000 - 1500, 0.01, 'actividad de 30.000 €: 5 % de difícil justificación, sin reducciones del trabajo');
      near(r.d.base, 80000 - 2000, 0.01, 'actividad de 80.000 €: la difícil justificación topa en 2.000 €');
      assert(r.trabajo.base < r.actividad15.base - 5000, `el trabajo por cuenta ajena sí lleva sus reducciones (arts. 19 y 20): ${r.trabajo.base} frente a ${r.actividad15.base}`);
      // De punta a punta: autónomo con 24.000 € de ingresos, sin gastos.
      const e = await page.evaluate(() => {
        const f = planMinimo({ s1: 24000, stage: { type: 'freelance', freelanceExpenses: 0 }, macro: { inflation: '0.5' } });
        const p = cargaPlan(f).proj.find(x => x.y === new Date().getFullYear() + 4);
        return { netLabor: p.netLabor, cuota: 1143.79 * 0.316 * 12 }; // 23.525 € de hoy: 1.823 € netos al mes
      });
      const inf = Math.pow(1.005, 4);
      const ny = 24000 - e.cuota * inf;
      // Los tramos también han subido esos cuatro años.
      near(e.netLabor, ny - inf * cuota(MADRID, (ny - Math.min(2000 * inf, ny * 0.05)) / inf), 2, 'autónomo de 24.000 €: neto tras cuota de autónomos e IRPF de actividad');
    }

    // ---------------- Escalas autonómicas (punto 10) ----------------
    {
      const r = await page.evaluate(() => {
        const b = 100000; // trabajo: 98.000 € de base tras los 2.000 € del art. 19
        return { ast: calculateIRPFTax(b, 0, 'asturias', 0, 0), can: calculateIRPFTax(b, 0, 'canarias', 0, 0), ceu: calculateIRPFTax(b, 0, 'ceuta_melilla', 0, 0), mad: calculateIRPFTax(b, 0, 'madrid', 0, 0) };
      });
      const base = 98000;
      near(r.mad, cuota(MADRID, base), 0.5, 'Madrid');
      near(r.ast, cuota(ASTURIAS, base), 0.5, 'Asturias (Ley 3/2025)');
      near(r.can, cuota(CANARIAS, base), 0.5, 'Canarias (Ley 11/2026)');
      // Ceuta y Melilla: el residente deduce el 60 % de la cuota (estatal + autonómica) por las rentas obtenidas allí.
      near(r.ceu, 0.4 * cuota(CEUTA, base), 0.5, 'Ceuta/Melilla: art. 65 y 60 % de deducción (art. 68.4 LIRPF)');
      assert(r.ceu < r.mad * 0.5, 'Ceuta/Melilla paga mucho menos que Madrid');
      // Solo el trabajo o la actividad obtenidos allí se bonifican, no un alquiler cualquiera.
      const alq = await page.evaluate(() => calculateIRPFTax(0, 50000, 'ceuta_melilla', 0, 0));
      assert(alq > 0.9 * cuota(CEUTA, 50000), 'una renta que no es del trabajo ni de actividad no lleva la deducción del 60 %');
    }

    assert(errors.length === 0, 'errores de consola: ' + errors.join(' | '));
    return 'educación con IPC, alquiler/intereses por titular, venta por titular y apilada, primer año anualizado, autónomo (32.2.3.º), Ceuta 60 %, Asturias y Canarias';
  } finally { await browser.close(); }
}

// Reducción por rendimientos del trabajo (art. 20 LIRPF) sobre el rendimiento neto del trabajo, sin
// otras rentas: 7.302 € hasta 14.852, 7.302 − 1,75 × (rn − 14.852) hasta 17.673,52 y 2.364,34 −
// 1,14 × (rn − 17.673,52) hasta 19.747,50.
function reduccionTrabajo(rn) {
  if (rn <= 14852) return Math.min(7302, rn);
  if (rn <= 17673.52) return 7302 - 1.75 * (rn - 14852);
  if (rn <= 19747.5) return Math.max(0, 2364.34 - 1.14 * (rn - 17673.52));
  return 0;
}
