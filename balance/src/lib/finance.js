// --- NÚCLEO FINANCIERO ---
// Funciones puras extraídas de App.jsx. Sin dependencias de React ni del DOM,
// para poder ejercitarlas desde `npm test`.

import { COUNTRY_PRESETS } from './presets.js';
import { DEFAULT_EXCHANGE_RATES } from './constants.js';

export const DEFAULT_MACRO_PARAMS = {
  inflationPct: 2.0,
  // La revalorización inmobiliaria estaba soldada a la inflación, así que no
  // había forma de modelar un mercado que va por encima o por debajo. Es su
  // propio parámetro. Cuando falta —datos guardados antes de que existiera—
  // se sigue usando la inflación, de modo que ningún balance antiguo cambia.
  realEstateAppreciationPct: 2.0,
  stockGrowthPct: 6.0,
  refDividendYieldPct: 3.0,
  // Rentabilidad de partida de los otros tres subtipos del bloque 2. Mismos
  // valores y mismos nombres en el fichero que en Retiro (`bondYield`,
  // `tipsRealYield`, `goldRealReturn`), para que el supuesto viaje entero.
  // La renta fija ligada a inflación y el oro se expresan en real: lo nominal
  // es la inflación más esto.
  bondYieldPct: 3.0,
  tipsRealYieldPct: 1.0,
  goldRealReturnPct: 0.0,
  realEstateMaintenancePct: 0.60,
  rentalOperatingCostsPct: 15.0,
  marginalIncomeTaxPct: 37.0,
  rentalPrimaryHomeDeductionPct: 50.0,
  // Tipo plano del ahorro. Ningún cálculo de la aplicación lo consulta: el
  // motor saca el tipo medio de la escala por tramos y se lo pasa a cada
  // activo, que es lo que mantiene cuadradas las filas con el total. Sigue
  // aquí porque viaja al fichero —Retiro lo lee— y porque es el respaldo de
  // `assetAnnualCashflow` cuando se la llama sin ese tipo medio.
  savingsTaxRatePct: 21.0,

  // --- Supuestos de liquidación: qué se pierde por el camino si se vende ---
  // todo y se cancela toda la deuda. Solo intervienen en esa lectura.
  //
  // Rescatar un plan de pensiones tributa como renta del trabajo, al marginal,
  // no en la base del ahorro: por eso un plan no vale su saldo.
  pensionWithdrawalTaxPct: 37.0,
  // Agencia, notaría, plusvalía municipal y demás, en un solo porcentaje.
  propertySellingCostsPct: 8.0,
  // Un coche o un reloj no se venden por lo que dice el papel.
  tangiblesHaircutPct: 25.0,
  // Comisión por amortización anticipada, acotada por ley en España.
  earlyRepaymentFeePct: 0.25,
  // Cuando un activo no dice lo que costó, se supone que esta parte de su
  // valor es plusvalía latente. Es lo que permite estimar el impuesto sin
  // obligar a rellenar el coste de cada posición.
  assumedUnrealizedGainPct: 30.0,

  // --- Impuesto sobre el patrimonio ---
  // Anual, por tener. Está cedido a las comunidades, así que la clave elige el
  // régimen y los dos valores de abajo lo afinan. Ver src/lib/wealthTax.js.
  wealthTaxRegion: 'estatal',
  // Cuántos declaran. El impuesto es por contribuyente y no hay declaración
  // conjunta: repartir el patrimonio entre dos no solo dobla el mínimo exento,
  // también manda cada mitad a los tramos bajos de la escala.
  wealthTaxPayers: 1,
  // Vacíos = los de la comunidad elegida. Con un número, mandan estos. Se
  // entienden POR CONTRIBUYENTE: el reparto lo hace ya wealthTaxPayers.
  wealthTaxExemption: null,
  wealthTaxBonificationPct: null,
  // Múltiplo de gasto anual que se considera independencia. 25 corresponde a
  // la regla del 4%; 33 a la del 3%. Antes estaba fijado en 80, un umbral
  // inalcanzable que dejaba el último nivel como adorno.
  fireTargetMultiple: 25
};

// --- RANGOS DE LOS PARÁMETROS ---
// Cada parámetro tiene el rango en el que significa algo. Las rentabilidades y
// la inflación admiten negativos —un activo que se deprecia, una deflación—;
// los costes, los impuestos y los tipos de reparto no: un impuesto negativo es
// una subvención y una retirada de pensión del 150 % dejaba valores negativos
// en la liquidación. Todos tienen techo, porque sin él un 1e21 escrito por
// error se propaga hasta el último total. La interfaz recorta al escribir y la
// importación recorta lo que venga de fuera, así que campo y cálculo ven
// siempre el mismo número.
// Contribuyentes entre los que se reparte el patrimonio: el campo ya lo limitaba.
export const MAX_CONTRIBUYENTES = 20;

// Cuántas personas pagan el gasto «por persona». Sin tope, un fichero con 1e9
// miembros multiplicaba la cesta hasta el infinito, y 2,5 personas no existen.
export const MAX_MIEMBROS = 20;
// Retiro modela un hogar como titular, pareja y hasta cinco hijos: siete. Balance
// admite más porque solo multiplica los gastos por persona, y al exportar uno
// mayor Retiro no puede representarlo entero.
export const MAX_MIEMBROS_RETIRO = 7;
export const hogarExcedeRetiro = (n) => Number(n) > MAX_MIEMBROS_RETIRO;
export const miembrosDelHogar = (v) => Math.min(MAX_MIEMBROS, Math.max(1, Math.round(Number(v) || 1)));
// --- TOPES DE LO QUE ENTRA ---
// Ningún campo de la interfaz admite lo que un fichero ajeno sí puede traer, y
// un 1e21 o un plazo de mil millones de meses se propagaba hasta el último
// total (o hacía desbordar la potencia del cuadro y dejaba la deuda en NaN).
// Estos son los techos de cada magnitud; la interfaz y la importación usan los
// mismos para que campo y cálculo vean el mismo número.
//
// Un billón (1e12) en la divisa del ítem: por encima no hay patrimonio real, y
// deja margen de sobra para sumar miles de partidas sin perder precisión.
export const MAX_IMPORTE = 1e12;
// Cien años. Una hipoteca a cincuenta ya es excepcional.
export const MAX_PLAZO_MESES = 1200;
// Rentabilidad de un activo, en %: puede ser negativa (se deprecia) pero no
// perder más del 100 % al año, y se corta en 1000 % por error de tecleo.
export const LIMITE_TASA_ACTIVO = [-100, 1000];
// Tipo de interés de una deuda: no hay productos con tipo negativo, ni por
// encima del 100 % (el techo que ya tenía la ficha).
export const LIMITE_TIPO_DEUDA = [0, 100];
// Diferencial sobre el euríbor. Puede ser negativo, pero poco: el tipo final
// se recorta en cero de todos modos (ver effectiveInterestRatePct).
export const LIMITE_DIFERENCIAL = [-10, 100];
// Edad de un hijo en el fichero de Retiro.
const MAX_EDAD = 120;
// Años en los que una fecha de inicio significa algo. Fuera, es un error.
const ANIO_MIN = 1900, ANIO_MAX = 2100;
const TASA = [-50, 100];
const COSTE = [0, 100];
export const PARAM_LIMITS = {
  inflationPct: TASA,
  realEstateAppreciationPct: TASA,
  stockGrowthPct: TASA,
  refDividendYieldPct: COSTE,
  bondYieldPct: COSTE,
  tipsRealYieldPct: TASA,
  goldRealReturnPct: TASA,
  realEstateMaintenancePct: COSTE,
  rentalOperatingCostsPct: COSTE,
  marginalIncomeTaxPct: COSTE,
  rentalPrimaryHomeDeductionPct: COSTE,
  savingsTaxRatePct: COSTE,
  pensionWithdrawalTaxPct: COSTE,
  propertySellingCostsPct: COSTE,
  tangiblesHaircutPct: COSTE,
  earlyRepaymentFeePct: COSTE,
  // Plusvalía latente sobre el coste: puede pasar de 100, pero no de infinito.
  assumedUnrealizedGainPct: [0, 1000],
  wealthTaxBonificationPct: COSTE,
  wealthTaxExemption: [0, 1e10],
  // 0 significa «el de por defecto»: el motor lo sustituye.
  fireTargetMultiple: [0, 200]
};

export function clampParam(key, valor) {
  const [min, max] = PARAM_LIMITS[key] || [-Infinity, Infinity];
  const n = Number(valor);
  if (!Number.isFinite(n)) return n > 0 ? max : (n < 0 ? min : valor);
  return Math.min(max, Math.max(min, n));
}

const ASSET_SUBCATEGORIES = ['cash', 'stocks', 'real_estate', 'pensions', 'tangibles'];
const LIABILITY_SUBCATEGORIES = ['short_term', 'personal_loans', 'family_loans', 'mortgages'];

// --- SUBTIPOS DENTRO DE LOS BLOQUES ---
//
// Retiro tiene diez categorías de activo y esta herramienta cinco bloques. Los
// bloques se quedan —son los mismos cinco numerados de Retiro—, pero dentro
// del 2 y del 4 se distingue lo mismo que allí. Sin esto, la renta fija, el
// oro y los seguros de jubilación de un fichero de Retiro entraban como dinero
// en cuenta: inflaban el colchón y el nivel 0, la auditoría los castigaba como
// caja sin remunerar y la liquidación les quitaba la plusvalía.
export const STOCK_CLASSES = ['growth', 'dividend', 'bonds', 'tips', 'gold'];
export const PENSION_TYPES = ['plan', 'insurance'];

// Subtipo de una posición del bloque 2. Un balance guardado antes de que
// existieran no lo trae, y se deduce con la regla con la que entonces se
// exportaba: una acción suelta que reparte el 2,5% o más es de dividendo.
export function stockClassOf(asset) {
  if (STOCK_CLASSES.includes(asset?.stockClass)) return asset.stockClass;
  return Number(asset?.cashReturnPct) >= 2.5 && asset?.stockType !== 'fund' ? 'dividend' : 'growth';
}

export function pensionTypeOf(asset) {
  return asset?.pensionType === 'insurance' ? 'insurance' : 'plan';
}

// Clase económica de un activo: los cinco bloques, con el 2 partido en renta
// variable, renta fija y oro. Es lo que miran la diversificación de la
// auditoría y la tarta de activos: un balance con la mitad en bolsa y la mitad
// en bonos no está concentrado en una sola cosa.
export const ASSET_CLASSES = ['cash', 'equity', 'fixed_income', 'gold', 'real_estate', 'pensions', 'tangibles'];

export function assetClassOf(asset) {
  if (asset?.subcategory !== 'stocks') return asset?.subcategory;
  const c = stockClassOf(asset);
  if (c === 'bonds' || c === 'tips') return 'fixed_income';
  if (c === 'gold') return 'gold';
  return 'equity';
}

// En Retiro un bono es un fondo que acumula: su cupón se reinvierte y viaja en
// `capitalReturnPct`. Aquí el cupón es renta que entra en la cuenta, así que
// va en `cashReturnPct` y el capital se queda en cero nominal. El fichero
// sigue el criterio de Retiro y la conversión cruza los dos campos al entrar
// y al salir, de modo que la ida y vuelta los deja donde estaban.
const CUPON_EN_CAPITAL_EN_RETIRO = ['bonds', 'tips'];

const CATEGORIA_RETIRO_DEL_SUBTIPO = { growth: 'stocks', dividend: 'divStocks', bonds: 'bonds', tips: 'tips', gold: 'gold' };
const SUBTIPO_DE_LA_CATEGORIA_RETIRO = { stocks: 'growth', divStocks: 'dividend', bonds: 'bonds', tips: 'tips', gold: 'gold' };

// Rentabilidades que siguen a los supuestos: las que aquí no son un dato de la
// posición sino una consecuencia de Parámetros. Un fondo de bolsa crece lo que
// diga el crecimiento de la bolsa; la renta fija ligada a inflación cobra la
// inflación más su tipo real, y el oro se revaloriza con la inflación más el
// suyo. La renta fija normal no está: su cupón es de cada bono.
//
// `anteriores` son los parámetros de antes del cambio. Un fondo de crecimiento
// sigue al parámetro solo si su rentabilidad coincidía con el parámetro
// anterior: si el usuario le puso la suya (un ETF al 6,5 % con la bolsa al 6),
// es un dato de la posición y cambiar otro ajuste no se la puede pisar. Sin
// `anteriores` no hay forma de saber quién seguía a quién y no se toca a nadie.
export function syncAssetRatesToMacro(assets, macroParams, anteriores, enganchados = null) {
  const inflacion = numeroOr(macroParams?.inflationPct, DEFAULT_MACRO_PARAMS.inflationPct);
  return (assets || []).map(a => {
    if (a.subcategory === 'real_estate') {
      const r = rendimientosDeInmueble(a, macroParams);
      return { ...a, cashReturnPct: r.cashReturnPct, useReturnPct: r.useReturnPct, capitalReturnPct: r.capitalReturnPct };
    }
    if (a.subcategory !== 'stocks') return a;
    const clase = stockClassOf(a);
    // En Retiro se le puede haber puesto una rentabilidad propia: esa no sigue a ningún supuesto.
    if (a.capitalReturnCoupled === false) return a;
    if (clase === 'tips') {
      return { ...a, cashReturnPct: inflacion + numeroOr(macroParams?.tipsRealYieldPct, DEFAULT_MACRO_PARAMS.tipsRealYieldPct), capitalReturnPct: 0 };
    }
    if (clase === 'gold') {
      return { ...a, cashReturnPct: 0, capitalReturnPct: inflacion + numeroOr(macroParams?.goldRealReturnPct, DEFAULT_MACRO_PARAMS.goldRealReturnPct) };
    }
    // Solo los fondos de crecimiento: uno de dividendo crece lo que la bolsa menos lo que
    // reparte, que es como lo modela Retiro, y no se le pisa con la bolsa entera.
    if (clase === 'growth' && a.stockType === 'fund' && anteriores) {
      const antes = numeroOr(anteriores.stockGrowthPct, DEFAULT_MACRO_PARAMS.stockGrowthPct);
      if (Number(a.capitalReturnPct) === antes && (!enganchados || enganchados.has(a.id))) {
        return { ...a, capitalReturnPct: numeroOr(macroParams?.stockGrowthPct, 0) };
      }
    }
    return a;
  });
}

// --- FÓRMULAS FINANCIERAS & AMORTIZACIÓN ---

export function calculateLoanAmortization(initialPrincipal, annualRatePct, durationMonths, startDateStr, now = new Date()) {
  const P = Math.max(0, Number(initialPrincipal) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  const n = Math.round(Number(durationMonths));

  if (P <= 0) return { monthlyPayment: 0, currentBalance: 0 };

  // Sin un plazo utilizable no hay cuadro de amortización. Devolvemos el
  // principal íntegro: la deuda sigue debiéndose aunque no sepamos el
  // calendario. Amortizarla "en un mes" la borraría del balance.
  if (!Number.isFinite(n) || n < 1) return { monthlyPayment: 0, currentBalance: P };

  let monthlyPayment = 0;
  if (r > 0) {
    monthlyPayment = P * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  } else {
    monthlyPayment = P / n;
  }

  const cleanDate = (startDateStr || '2023-01').substring(0, 7);
  const dateParts = cleanDate.split('-');
  const sYear = parseInt(dateParts[0], 10) || 2023;
  const sMonth = Math.min(11, Math.max(0, (parseInt(dateParts[1], 10) || 1) - 1));
  let monthsElapsed = (now.getFullYear() - sYear) * 12 + (now.getMonth() - sMonth);
  monthsElapsed = Math.max(0, Math.min(n, monthsElapsed));

  let currentBalance = 0;
  if (r > 0) {
    currentBalance = P * (Math.pow(1 + r, n) - Math.pow(1 + r, monthsElapsed)) / (Math.pow(1 + r, n) - 1);
  } else {
    currentBalance = P - (P / n) * monthsElapsed;
  }

  return {
    monthlyPayment: Math.round(monthlyPayment * 100) / 100,
    currentBalance: Math.round(Math.max(0, currentBalance) * 100) / 100,
    monthsElapsed,
    monthsRemaining: Math.max(0, n - monthsElapsed)
  };
}

// Cuota francesa para un saldo y un plazo dados. Es la misma fórmula que usa el
// cuadro de amortización, pero partiendo de un saldo cualquiera en vez del
// principal inicial: es lo que hace falta cuando el usuario fija su saldo real.
export function paymentForBalance(balance, annualRatePct, monthsRemaining) {
  const P = Math.max(0, Number(balance) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  const n = Math.max(1, Math.round(Number(monthsRemaining) || 0));
  if (P <= 0) return 0;
  const pmt = r > 0 ? P * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : P / n;
  return Math.round(pmt * 100) / 100;
}

// --- TIPO DE INTERÉS EFECTIVO ---

// La mayoría de las hipotecas españolas son variables: se referencian al
// euríbor más un diferencial que se pacta al firmar. El usuario introduce el
// diferencial, que es lo suyo y no cambia; el euríbor lo trae el fichero de
// datos de mercado.
//
// Esto es una foto del patrimonio hoy, no una proyección: el tipo que sale de
// aquí se mantiene constante en todo el cuadro. No se modela la senda futura
// del euríbor a propósito, porque no cambiaría lo que vale el balance hoy.
//
// Nunca por debajo de cero: calculateLoanAmortization recorta el tipo en 0 al
// calcular la cuota, y el interés que se enseña y que entra en el ROA tiene que
// ser el mismo que el del cuadro. Con euríbor −1,5 y diferencial 0,5 salía un
// −1 % que restaba interés y subía la rentabilidad del balance.
export function effectiveInterestRatePct(liability, euriborPct) {
  return Math.max(0, tipoSinRecortar(liability, euriborPct));
}

function tipoSinRecortar(liability, euriborPct) {
  if (!liability || liability.rateType !== 'variable') {
    return Number(liability?.interestRatePct) || 0;
  }
  // Sin euríbor —fichero viejo, descarga caída— se usa el tipo guardado, que es
  // el último que se calculó, en lugar de dejar la hipoteca sin interés.
  // Ojo con `null`: `Number(null)` es 0, que pasa por un euríbor válido y
  // dejaría la hipoteca al diferencial pelado. Hay que descartarlo antes.
  if (euriborPct === null || euriborPct === undefined || euriborPct === '') {
    return Number(liability.interestRatePct) || 0;
  }
  const euribor = Number(euriborPct);
  if (!Number.isFinite(euribor)) return Number(liability.interestRatePct) || 0;
  return euribor + (Number(liability.spreadPct) || 0);
}

// La cuota de un préstamo familiar cuando cambia el importe, el tipo o la casilla «sin pago mensual».
// Manda el plazo. Si no lo hay —la cuota no cubría los intereses, o se guardó sin cuota—, se conserva la
// cuota escrita, y a falta de las dos se proponen tres años: con «un mes» la deuda entera era la cuota.
export function recalcularPrestamoFamiliar(l, cambios) {
  const next = { ...l, ...cambios };
  if (next.noMonthlyPayment) return { ...next, monthlyPayment: 0 };
  const plazo = Number(next.durationMonths);
  if (!(Number.isFinite(plazo) && plazo >= 1) && Number(next.monthlyPayment) > 0) {
    return { ...next, durationMonths: calculateFamilyLoanMonths(next.value, next.interestRatePct, next.monthlyPayment) };
  }
  const durationMonths = Number.isFinite(plazo) && plazo >= 1 ? plazo : 36;
  return { ...next, durationMonths, monthlyPayment: calculateFamilyLoanPayment(next.value, next.interestRatePct, durationMonths) };
}

export function calculateFamilyLoanPayment(principal, annualRatePct, months) {
  const P = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  const n = Math.max(1, Math.round(Number(months) || 12));
  if (P <= 0) return 0;
  if (r === 0) return Math.round(P / n);
  const pmt = P * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  return Math.round(pmt);
}

export function calculateFamilyLoanMonths(principal, annualRatePct, payment) {
  const P = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  const pmt = Math.max(0, Number(payment) || 0);
  if (P <= 0 || pmt <= 0) return 1;
  if (r <= 0.00001) return Math.max(1, Math.ceil(P / pmt));
  if (pmt <= P * r) return Infinity;
  const denominator = pmt - P * r;
  const n = Math.log(pmt / denominator) / Math.log(1 + r);
  return Math.min(MAX_PLAZO_MESES, Math.max(1, Math.ceil(n)));
}

// Rendimiento de uso de la vivienda habitual cuando no se ha escrito un alquiler imputado: un 3,5 %
// del valor al año, la misma cifra que fija Retiro para su vivienda habitual (`useReturnPct` 3,5).
// Sin ella, quien no sabe cuánto costaría alquilar su casa tenía un 0 %, y un fichero de Retiro
// perdía el 3,5 al pasar por aquí. Es uso, no dinero: nunca entra en la caja.
export const USO_VIVIENDA_HABITUAL_PCT = 3.5;

export function calculateRealEstateReturns(value, monthlyRent, useType, macroParams, acquisitionCost) {
  const val = Math.max(0, Number(value) || 0);
  const rent = Math.max(0, Number(monthlyRent) || 0);
  // La revalorización puede ser negativa —un mercado a la baja—; los costes no.
  const capRate = numeroOr(macroParams.realEstateAppreciationPct ?? macroParams.inflationPct, 2.0);
  const maintRate = -Math.max(0, numeroOr(macroParams.realEstateMaintenancePct, 0.60));

  // El suelo no es una casa: no se deprecia, no lleva mantenimiento, no se
  // alquila ni se habita, y por eso no sigue al mercado de la vivienda sino a
  // la inflación. Lo mismo hace Retiro con este uso.
  if (useType === 'land') {
    return { cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: numeroOr(macroParams.inflationPct, 2.0), netAnnualCashflow: 0 };
  }

  if (val <= 0 || isNaN(val)) return { cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: capRate, netAnnualCashflow: 0 };

  const annualGrossRent = rent * 12;

  if (useType === 'habitual') {
    // Un alquiler imputado escrito se respeta; 0 o vacío, no: el valor por defecto.
    const useReturnPct = rent > 0 ? (annualGrossRent / val) * 100 : USO_VIVIENDA_HABITUAL_PCT;
    const netAnnualCashflow = val * (maintRate / 100);
    return { cashReturnPct: maintRate, useReturnPct: Math.round(useReturnPct * 100) / 100, capitalReturnPct: capRate, netAnnualCashflow };
  } else if (useType === 'rented') {
    const opCostPct = Math.max(0, numeroOr(macroParams.rentalOperatingCostsPct, 15)) / 100;
    const marginalTax = Math.max(0, numeroOr(macroParams.marginalIncomeTaxPct, 37)) / 100;
    const deductionPct = Math.max(0, numeroOr(macroParams.rentalPrimaryHomeDeductionPct, 50)) / 100;

    // La amortización es el 3 % de lo que costó la construcción, no de lo que vale hoy (art. 14 del Reglamento
    // del IRPF). Con el mismo supuesto que Retiro: la construcción es el 30 % del coste con sus gastos.
    const estimatedDepreciation = costeFiscalDeInmueble({ value: val, acquisitionCost }, macroParams) * 0.30 * 0.03;
    const netOperative = annualGrossRent * (1 - opCostPct);
    const taxableBase = Math.max(0, (netOperative - estimatedDepreciation) * (1 - deductionPct));
    const taxAmount = Math.max(0, taxableBase * marginalTax);
    const netAnnualCashflow = netOperative - taxAmount;

    const cashReturnPct = (netAnnualCashflow / val) * 100;
    return { cashReturnPct: Math.round(cashReturnPct * 100) / 100, useReturnPct: 0, capitalReturnPct: capRate, netAnnualCashflow };
  } else {
    const netAnnualCashflow = val * (maintRate / 100);
    return { cashReturnPct: maintRate, useReturnPct: 0, capitalReturnPct: capRate, netAnnualCashflow };
  }
}

// IRPF de un piso vacío o una segunda residencia: la ley suma a la base un porcentaje de su valor catastral
// (art. 85 LIRPF, con la escala que trae desde 2027 el Real Decreto-ley 29/2026). El catastral no se pregunta: se
// usa la regla para cuando falta, la mitad de lo que costó. La escala va sobre la suma de todos los de cada
// titular; aquí se aplica piso a piso, que con uno o dos da lo mismo o casi. Retiro hace la suma.
function impuestoDeVacio(asset, macroParams) {
  // Los tramos están en euros y el piso puede estar en pesos: se pasan con el cambio de fábrica, que para saber en
  // qué tramo cae sobra.
  const cambio = Number(DEFAULT_EXCHANGE_RATES[asset.currency]) || 1;
  const v = assetAcquisitionCost(asset, macroParams) * 0.5 / cambio;
  const renta = Math.min(v, 100000) * 0.011 + Math.max(0, Math.min(v, 500000) - 100000) * 0.015
    + Math.max(0, Math.min(v, 1000000) - 500000) * 0.02 + Math.max(0, v - 1000000) * 0.03;
  return renta * cambio * Math.max(0, numeroOr(macroParams.marginalIncomeTaxPct, 37)) / 100;
}

// Un inmueble sin uso escrito es la vivienda habitual, que es lo que enseña la ficha y lo que entiende
// la importación. Le pasaba a un activo convertido en inmueble: la ficha decía «Vivienda habitual» y el
// motor lo trataba como vacío, sin exención y sumando el alquiler.
export const conUsoDeInmueble = (a) => a.subcategory === 'real_estate' && !a.useType ? { ...a, useType: 'habitual' } : a;

// Un inmueble que vino de Retiro (o al que se le escribió aquí) puede llevar lo suyo: gastos del
// alquiler propios, una revalorización propia o, si no está alquilado, un rendimiento en efectivo
// propio. Los dos últimos solo valen si están desligados del general (`…Coupled: false`), que es como
// los marca Retiro; antes Balance los pisaba con los de Parámetros y al volver se habían perdido.
export function rendimientosDeInmueble(a, macroParams) {
  const uso = a.useType || 'habitual';
  const propio = numeroOr(a.opexPct, null);
  const r = calculateRealEstateReturns(a.value, a.monthlyRent, uso,
    propio === null ? macroParams : { ...macroParams, rentalOperatingCostsPct: propio }, a.acquisitionCost);
  if (a.capitalReturnCoupled === false) r.capitalReturnPct = acotar(LIMITE_TASA_ACTIVO, numeroOr(a.capitalReturnPct, r.capitalReturnPct));
  if (a.cashReturnCoupled === false && uso !== 'rented') {
    const bruto = acotar(LIMITE_TASA_ACTIVO, numeroOr(a.cashReturnPct, 0));
    r.cashReturnPct = bruto;
    // Si da dinero, tributa como cualquier renta general, sin la reducción de la vivienda alquilada.
    const neto = bruto > 0 ? bruto * (1 - Math.max(0, numeroOr(macroParams.marginalIncomeTaxPct, 37)) / 100) : bruto;
    r.netAnnualCashflow = Math.max(0, Number(a.value) || 0) * neto / 100;
  }
  // Un piso vacío no da dinero, pero tributa. El % se queda en lo escrito o en el mantenimiento, sin este impuesto: es
  // el que viaja en el fichero, y Retiro ya lo cobra por su cuenta. La lista enseña el neto.
  if (!['habitual', 'rented', 'land'].includes(uso) && r.netAnnualCashflow <= 0) r.netAnnualCashflow -= impuestoDeVacio(a, macroParams);
  return r;
}

// Retiro solo hace caso a la rentabilidad de una posición si está desligada del valor general
// (`…Coupled: false`); si no, usa la de sus Parámetros. Balance no tiene esa casilla, así que se deduce:
// si lo escrito no es el valor general, es propio. Sin esto, un ETF al 6,5 % o una cuenta al 0 % se
// proyectaban allí con el 6 % y el 1,5 % de fábrica. Los nombres de los campos son los del FICHERO,
// donde el cupón de la renta fija va en el capital.
const TIENE_ESTANDAR_EN_RETIRO = {
  cashReturnPct: ['cash', 'divStocks'],
  capitalReturnPct: ['stocks', 'divStocks', 'bonds', 'tips', 'gold', 'tangibles']
};
// `cashYield` es el rendimiento general de la caja, que solo existe en los Parámetros de Retiro.
function estandarDeRetiro(cat, campo, m, cashYield) {
  const v = (k) => numeroOr(m?.[k], DEFAULT_MACRO_PARAMS[k]);
  if (campo === 'cashReturnPct') return cat === 'divStocks' ? v('refDividendYieldPct') : numeroOr(cashYield, null);
  if (cat === 'stocks') return v('stockGrowthPct');
  if (cat === 'divStocks') return Math.max(0, v('stockGrowthPct') - v('refDividendYieldPct'));
  if (cat === 'bonds') return v('bondYieldPct');
  if (cat === 'tips') return v('inflationPct') + v('tipsRealYieldPct');
  if (cat === 'gold') return v('inflationPct') + v('goldRealReturnPct');
  if (cat === 'tangibles') return v('inflationPct');
  return null;
}
function vinculosParaRetiro(a, cat, tasas, macroParams, cashYield) {
  const out = {};
  for (const [campo, cats] of Object.entries(TIENE_ESTANDAR_EN_RETIRO)) {
    const marca = campo.replace('Pct', 'Coupled');
    // Un «no» es una elección y se respeta. Un «sí» se comprueba siempre: si el general cambió aquí y
    // esta posición se quedó con el de antes, Retiro usaría un número distinto del que se ve.
    if (a[marca] === false || !cats.includes(cat)) continue;
    // Para cuentas y bienes muebles aquí no hay valor general: lo que no trajo marca es propio.
    if (a[marca] === undefined && (cat === 'cash' || cat === 'tangibles')) { out[marca] = false; continue; }
    const general = estandarDeRetiro(cat, campo, macroParams, cashYield);
    out[marca] = general === null ? a[marca] === true : Math.abs(tasas[campo] - general) < 1e-9;
  }
  return out;
}

// La marca que trajo de Retiro deja de valer si aquí se cambia el número (o el tipo de activo): se
// quita, y al exportar se deduce de nuevo. En la renta fija el cupón se escribe en el efectivo.
export function alEditarActivo(antes, despues) {
  if (!antes) return despues;
  const out = { ...despues };
  const otroTipo = antes.subcategory !== out.subcategory || antes.stockClass !== out.stockClass;
  // Retiro calcula el valor del oro con los gramos: si aquí se cambia el valor, cambian con él, o allí
  // volvería a salir el de antes.
  if (Number(out.grams) > 0 && (otroTipo || antes.currency !== out.currency || Number(antes.value) !== Number(out.value))) {
    if (otroTipo || antes.currency !== out.currency || !(Number(antes.value) > 0) || !(Number(out.value) > 0)) delete out.grams;
    else out.grams = Math.round(Number(out.grams) * Number(out.value) / Number(antes.value) * 1000) / 1000;
  }
  const enCapital = CUPON_EN_CAPITAL_EN_RETIRO.includes(out.stockClass);
  if (otroTipo || Number(antes.cashReturnPct) !== Number(out.cashReturnPct)) delete out[enCapital ? 'capitalReturnCoupled' : 'cashReturnCoupled'];
  if (otroTipo || Number(antes.capitalReturnPct) !== Number(out.capitalReturnPct)) delete out[enCapital ? 'cashReturnCoupled' : 'capitalReturnCoupled'];
  return out;
}

// Los tres rendimientos de un inmueble salen siempre del cálculo, no de lo que
// quedó guardado: una vivienda habitual guardada cuando el uso valía 0 seguía
// enseñando 0 % en la tabla y en el informe mientras el motor ya contaba el
// 3,5 %. Lo demás, que sí se escribe a mano, se devuelve tal cual.
export function conRendimientosCalculados(a, macroParams) {
  if (a.subcategory !== 'real_estate') return a;
  const r = rendimientosDeInmueble(a, macroParams);
  return { ...a, cashReturnPct: r.cashReturnPct, useReturnPct: r.useReturnPct, capitalReturnPct: r.capitalReturnPct };
}

// Pasar una deuda de un tipo a otro no cambia lo que se debe: el saldo de hoy manda, y cada tipo se queda
// solo con los datos que usa. Antes se cambiaba la etiqueta y nada más: una tarjeta de 6.000 € se convertía
// en un préstamo por el importe que tuviera guardado de otra época.
export function cambiarTipoDeDeuda(l, tipo, now = new Date(), { euriborPct } = {}) {
  if (l.subcategory === tipo) return l;
  const { value, monthlyPayment, ratePct } = resolveLiability(l, now, { euriborPct });
  const out = { ...l, subcategory: tipo, value, initialPrincipal: value, monthlyPayment, interestRatePct: ratePct, startDate: mesActual(now), rateType: 'fixed' };
  delete out.balanceOverride; delete out.spreadPct;
  if (tipo !== 'family_loans') { delete out.noMonthlyPayment; delete out.repayDate; }
  if (l.subcategory === 'mortgages' && numeroOr(l.durationMonths, 0) >= 1) {
    out.durationMonths = Math.max(1, calculateLoanAmortization(Number(l.initialPrincipal) || 0, ratePct, l.durationMonths, l.startDate, now).monthsRemaining);
  }
  if (!Number.isFinite(out.durationMonths) || out.durationMonths < 1) out.durationMonths = tipo === 'mortgages' ? 300 : tipo === 'personal_loans' ? 48 : 36;
  return out;
}

export function syncLiabilitiesAmortization(items, { euriborPct } = {}) {
  if (!Array.isArray(items)) return [];
  return items.map(l => {
    const p = Number(l.initialPrincipal) || 0;
    const n = Number(l.durationMonths) || 0;
    if (l.subcategory === 'personal_loans' && p > 0) {
      const r = resolveLiability(l, new Date(), { euriborPct });
      return { ...l, value: r.value, monthlyPayment: r.monthlyPayment };
    }
    if (l.subcategory === 'mortgages' && p > 0 && n > 0) {
      // Un saldo fijado a mano no se toca: era justo lo que esta función hacía
      // mal, recalcular por encima de la cifra que el usuario había traído de
      // su extracto y descartarla en cada guardado.
      const r = resolveLiability(l, new Date(), { euriborPct });
      return { ...l, value: r.value, monthlyPayment: r.monthlyPayment };
    }
    return l;
  });
}

// --- COBERTURA DE VIDA ---

// Qué parte de tu vida pagan hoy tus activos: flujo de caja pasivo dividido
// entre el coste obligatorio mensual (gastos de vida más servicio de la deuda).
// Es la misma magnitud que la caja neta mensual, pero expresada como una
// proporción en lugar de como un déficit: la caja neta es casi siempre un
// número rojo grande, y eso parece un suspenso cuando en realidad es la
// medición funcionando. La herramienta no conoce ingresos del trabajo a
// propósito, así que esta es la lectura honesta del balance.
// `monthlyImputedUse` es el ahorro por uso propio: el alquiler que no pagas
// por vivir en tu casa, o el coche que no alquilas. No es dinero que entre en
// la cuenta, así que no se mezcla con el titular, pero sí reduce el coste de
// tu vida y por eso se informa aparte.
export function lifeCoverage(monthlyPassiveCashflow, totalMonthlyExpenses, monthlyDebtPayments, monthlyImputedUse = 0) {
  const passive = Number(monthlyPassiveCashflow) || 0;
  const use = Number(monthlyImputedUse) || 0;
  const burn = (Number(totalMonthlyExpenses) || 0) + (Number(monthlyDebtPayments) || 0);

  if (burn <= 0) {
    // Sin coste que cubrir la cobertura no está definida; declararla 100%
    // sería premiar un balance vacío.
    return { ratio: null, pct: null, usePct: null, combinedPct: null, burn: 0, passive, use, gap: 0 };
  }

  const ratio = passive / burn;
  const pct = Math.max(0, ratio) * 100;
  const usePct = Math.max(0, use / burn) * 100;

  return {
    ratio,
    pct,
    usePct,
    combinedPct: pct + usePct,
    burn,
    passive,
    use,
    gap: Math.max(0, burn - passive)
  };
}

// --- SALDO VIVO DE UN PASIVO ---

// Saldo y cuota actuales de una deuda. Única definición: la tabla de pasivos,
// el motor de cálculo y el informe PDF la comparten, porque antes cada uno
// aplicaba una condición distinta y podían mostrar cifras diferentes para la
// misma deuda.
export function resolveLiability(l, now = new Date(), { euriborPct } = {}) {
  const p = Number(l.initialPrincipal) || 0;
  const n = Math.round(Number(l.durationMonths));
  const ratePct = effectiveInterestRatePct(l, euriborPct);

  // Un préstamo personal no arrastra fecha de inicio: lo que se escribe es el
  // saldo que queda hoy, y el plazo es lo que falta. La cuota sale de esos dos
  // números, sin cuadro que reconstruir hacia atrás. La hipoteca sí la lleva,
  // porque ahí el histórico importa y el usuario tiene el cuadro del banco.
  if (l.subcategory === 'personal_loans') {
    return {
      value: p,
      monthlyPayment: p > 0 && Number.isFinite(n) && n >= 1 ? paymentForBalance(p, ratePct, n) : 0,
      ratePct,
      isAnchored: false,
      noMonthlyPayment: false
    };
  }

  const amortizable = l.subcategory === 'mortgages';

  // El cuadro supone un préstamo de manual: tipo constante, ni una cuota
  // saltada, ni una amortización anticipada. La vida real se desvía, y el
  // extracto del banco es la verdad. Si el usuario lo escribe, manda él y el
  // cuadro pasa a ser lo que siempre debió ser: una estimación alrededor.
  const anchor = Number(l.balanceOverride);
  const anclado = amortizable && Number.isFinite(anchor) && anchor > 0;

  if (amortizable && p > 0 && Number.isFinite(n) && n >= 1) {
    const calc = calculateLoanAmortization(p, ratePct, n, l.startDate, now);

    if (anclado) {
      return {
        value: anchor,
        monthlyPayment: paymentForBalance(anchor, ratePct, Math.max(1, calc.monthsRemaining)),
        ratePct,
        isAnchored: true,
        noMonthlyPayment: false
      };
    }

    // Acabado el plazo, la cuota también se acaba: se seguía cobrando para siempre sobre un saldo de cero.
    return { value: calc.currentBalance, monthlyPayment: calc.monthsRemaining > 0 ? calc.monthlyPayment : 0, ratePct, isAnchored: false, noMonthlyPayment: false };
  }

  // Sin plazo utilizable no hay cuadro que correr y se conserva lo guardado
  // (P1.4), pero el saldo real sigue mandando: este camino lo descartaba, así
  // que una hipoteca sin plazo enseñaba otra cifra que la que el usuario había
  // copiado de su extracto.
  if (anclado) {
    return {
      value: anchor,
      monthlyPayment: l.noMonthlyPayment ? 0 : numeroOr(l.monthlyPayment, 0),
      ratePct,
      isAnchored: true,
      noMonthlyPayment: !!l.noMonthlyPayment
    };
  }

  return {
    value: numeroOr(l.value, 0),
    monthlyPayment: l.noMonthlyPayment ? 0 : numeroOr(l.monthlyPayment, 0),
    ratePct,
    isAnchored: false,
    noMonthlyPayment: !!l.noMonthlyPayment
  };
}

// --- FLUJO DE CAJA POR ACTIVO ---

// Flujo de caja anual de un activo, en su propia divisa. Única definición:
// la usan tanto el motor de cálculo como la tabla de activos, de modo que la
// columna de una fila y el total de la tarjeta no puedan divergir.
// `gross` es el rendimiento declarado; `net` es lo que queda tras impuestos y
// es lo que suma al total.
// --- IMPUESTO DEL AHORRO ---

// Escala del ahorro en España. Dividendos e intereses tributan aquí, y lo hacen
// por tramos: no es un tipo plano, sino que cada tramo grava solo la parte de
// la renta que cae dentro de él.
export const SAVINGS_TAX_BRACKETS = [
  { upTo: 6000, ratePct: 19 },
  { upTo: 50000, ratePct: 21 },
  { upTo: 200000, ratePct: 23 },
  { upTo: 300000, ratePct: 27 },
  { upTo: Infinity, ratePct: 30 }
];

// Cuota total sobre una renta del ahorro anual, tramo a tramo.
export function savingsTaxOnIncome(grossAnnualIncome, brackets = SAVINGS_TAX_BRACKETS) {
  const income = Math.max(0, Number(grossAnnualIncome) || 0);
  if (income <= 0) return 0;

  let tax = 0;
  let previousCeiling = 0;
  for (const { upTo, ratePct } of brackets) {
    if (income <= previousCeiling) break;
    const slice = Math.min(income, upTo) - previousCeiling;
    tax += slice * (ratePct / 100);
    previousCeiling = upTo;
  }
  return tax;
}

// Tipo medio que resulta de aplicar la escala a esa renta. Es lo que permite
// repartir la cuota entre los activos que la generan: si cada fila aplica este
// mismo porcentaje, la suma de las filas cuadra con el total de la tarjeta.
export function effectiveSavingsTaxPct(grossAnnualIncome, brackets = SAVINGS_TAX_BRACKETS) {
  const income = Math.max(0, Number(grossAnnualIncome) || 0);
  if (income <= 0) return 0;
  return (savingsTaxOnIncome(income, brackets) / income) * 100;
}

// Renta del ahorro que genera un activo: dividendos e intereses. Los inmuebles
// tributan en su propio cálculo y las pensiones no reparten nada, así que
// ninguno entra en esta base.
export function assetSavingsIncome(asset, macroParams) {
  const sub = asset.subcategory;
  if (sub !== 'stocks' && sub !== 'cash') return 0;
  const gross = (Number(asset.value) || 0) * ((Number(asset.cashReturnPct) || 0) / 100);
  return gross > 0 ? gross : 0;
}

// `savingsTaxRatePctOverride` es el tipo medio que sale de la escala aplicada a
// la renta del ahorro de TODO el balance. Se pasa desde fuera porque los tramos
// no se pueden calcular activo a activo: dependen de la suma. Sin él se
// recurre al tipo plano guardado, que es lo que hacían los balances antiguos.
export function assetAnnualCashflow(asset, macroParams, savingsTaxRatePctOverride) {
  const value = Number(asset.value) || 0;
  const sub = asset.subcategory;

  if (sub === 'real_estate') {
    // El impuesto ya está aplicado dentro del cálculo inmobiliario.
    const r = rendimientosDeInmueble(asset, macroParams);
    return { gross: r.netAnnualCashflow, net: r.netAnnualCashflow, taxRatePct: 0 };
  }

  // Los planes de pensiones no reparten flujo corriente.
  if (sub === 'pensions') return { gross: 0, net: 0, taxRatePct: 0 };

  const gross = value * ((Number(asset.cashReturnPct) || 0) / 100);

  // Dividendos e intereses tributan en la base del ahorro. Un rendimiento
  // negativo es un coste, no una renta: no se le aplica retención.
  if ((sub === 'stocks' || sub === 'cash') && gross > 0) {
    const taxRatePct = savingsTaxRatePctOverride !== undefined && savingsTaxRatePctOverride !== null
      ? Math.max(0, Number(savingsTaxRatePctOverride) || 0)
      : Math.max(0, numeroOr(macroParams.savingsTaxRatePct, 21));
    return { gross, net: gross * (1 - taxRatePct / 100), taxRatePct };
  }

  return { gross, net: gross, taxRatePct: 0 };
}

// --- VALOR DE LIQUIDACIÓN ---

// Lo que costó un activo. Si no se ha dicho, se estima a partir del porcentaje
// de plusvalía latente que se supone por defecto: un activo que vale 130 con un
// 30% supuesto de plusvalía costó 100.
export function assetAcquisitionCost(asset, macroParams) {
  const value = Math.max(0, Number(asset.value) || 0);
  const declared = Number(asset.acquisitionCost);
  if (Number.isFinite(declared) && declared > 0) return declared;

  const gainPct = clampParam('assumedUnrealizedGainPct', numeroOr(macroParams.assumedUnrealizedGainPct, 30));
  return value / (1 + gainPct / 100);
}

// Lo que costó un inmueble con sus gastos de compra (un 10 %, como supone Retiro): es la base de la
// amortización del alquiler y lo que cuenta en el impuesto sobre el patrimonio.
export function costeFiscalDeInmueble(asset, macroParams) {
  return assetAcquisitionCost(asset, macroParams) * 1.10;
}

// Plusvalía latente de un activo: lo que tributaría al venderlo. Solo bolsa e
// inmuebles; la caja no genera ganancia y las pensiones tributan por otra vía.
export function assetCapitalGain(asset, macroParams) {
  const sub = asset.subcategory;
  if (sub !== 'stocks' && sub !== 'real_estate') return 0;
  const value = Math.max(0, Number(asset.value) || 0);
  return Math.max(0, value - assetAcquisitionCost(asset, macroParams));
}

// Lo que quedaría de un activo tras venderlo, sin contar el impuesto sobre la
// plusvalía: ese se calcula aparte porque la escala es progresiva y depende de
// la ganancia de todo el balance, no de la de cada pieza.
export function assetGrossLiquidation(asset, macroParams) {
  const value = Math.max(0, Number(asset.value) || 0);
  const pct = (key, fallback) => clampParam(key, numeroOr(macroParams[key], fallback)) / 100;

  switch (asset.subcategory) {
    case 'real_estate':
      return value * (1 - pct('propertySellingCostsPct', 8));
    case 'pensions':
      // El rescate tributa como renta del trabajo, al tipo marginal.
      return value * (1 - pct('pensionWithdrawalTaxPct', 37));
    case 'tangibles':
      return value * (1 - pct('tangiblesHaircutPct', 25));
    default:
      // Caja y bolsa salen por su valor; a la bolsa se le resta después el
      // impuesto sobre la plusvalía.
      return value;
  }
}

// Lo que cuesta quitarse una deuda de encima hoy: el saldo vivo más la comisión
// por amortización anticipada, que solo se aplica a préstamos amortizables.
export function liabilityCancellationCost(liability, macroParams, resolved) {
  const balance = Math.max(0, Number(resolved?.value ?? liability.value) || 0);
  const amortizable = liability.subcategory === 'mortgages' || liability.subcategory === 'personal_loans';
  if (!amortizable) return balance;
  const feePct = clampParam('earlyRepaymentFeePct', numeroOr(macroParams.earlyRepaymentFeePct, 0.25)) / 100;
  return balance * (1 + feePct);
}

// --- CONVERSIÓN DE DIVISA ---
// Los tipos de cambio tienen EUR como base: rates[X] = unidades de X por 1 EUR.

// Algunas fuentes cotizan en la unidad menor (yfinance devuelve GBp, peniques,
// para el LSE). Sin esto, 12.146 peniques se tratarían como 12.146 libras.
const MINOR_UNIT_CURRENCIES = {
  GBp: { parent: 'GBP', per: 100 },
  ZAc: { parent: 'ZAR', per: 100 },
  ILA: { parent: 'ILS', per: 100 }
};

export function normalizeCurrencyAmount(val, currency) {
  const minor = MINOR_UNIT_CURRENCIES[currency];
  if (!minor) return { value: Number(val || 0), currency };
  return { value: Number(val || 0) / minor.per, currency: minor.parent };
}

export function convertToBase(val, fromCurr, baseCurrency, exchangeRates) {
  const { value: valNum, currency: curr } = normalizeCurrencyAmount(val, fromCurr || baseCurrency);
  if (curr === baseCurrency) return valNum;

  const rawFrom = Number(exchangeRates[curr]);
  if (!rawFrom) {
    // Antes se caía a 1.0 en silencio, tratando cualquier divisa desconocida
    // como si estuviera a la par con la base.
    console.warn(`[balance] Sin tipo de cambio para ${curr}; el importe se deja sin convertir.`);
  }
  const rateFrom = rawFrom || 1.0;
  const rateBase = Number(exchangeRates[baseCurrency]) || 1.0;

  return (valNum / rateFrom) * rateBase;
}

// --- DIVISAS QUE YA NO SE ADMITEN ---

// Balance admitía diez divisas y Retiro siete. Para que un fichero valga en
// las dos, Balance se quedó con las de Retiro y dejó fuera estas tres. Este es
// el último tipo que publicó el bot antes de dejar de pedirlas; solo se usa si
// el fichero no trae el suyo.
export const RETIRED_CURRENCY_RATES = { CNY: 7.5252, CAD: 1.6032, AUD: 1.6175 };

const IMPORTES_DE_ACTIVO = ['value', 'acquisitionCost', 'monthlyRent', 'sharePrice'];
const IMPORTES_DE_DEUDA = ['value', 'initialPrincipal', 'monthlyPayment', 'balanceOverride'];

// Pasa a euros lo que venga en una divisa retirada, con el tipo del fichero si
// lo trae y si no con el último conocido. No se pierde nada: el activo sigue
// ahí, en euros, y la lista de lo convertido es lo que permite avisar. Una
// acción de Shanghái o Toronto se queda sin bolsa —esas dos se fueron con sus
// divisas— y pasa a meterse por su importe, como un fondo.
export function retireUnsupportedCurrencies(items, fileRates, kind = 'asset') {
  const converted = [];
  const campos = kind === 'asset' ? IMPORTES_DE_ACTIVO : IMPORTES_DE_DEUDA;
  const out = (items || []).map(it => {
    const cur = it?.currency;
    if (!cur || !(cur in RETIRED_CURRENCY_RATES)) return it;
    const delFichero = Number(fileRates?.[cur]);
    const rate = Number.isFinite(delFichero) && delFichero > 0 ? delFichero : RETIRED_CURRENCY_RATES[cur];
    const next = { ...it, currency: 'EUR' };
    campos.forEach(k => {
      if (next[k] !== undefined && next[k] !== null && next[k] !== '' && Number.isFinite(Number(next[k]))) {
        next[k] = Math.round((Number(next[k]) / rate) * 100) / 100;
      }
    });
    if (kind === 'asset' && next.subcategory === 'stocks' && next.stockType === 'shares') {
      next.stockType = 'fund';
      next.market = '';
      next.ticker = '';
      next.sharesCount = 0;
      next.sharePrice = 0;
    }
    converted.push({ name: it.name, currency: cur, rate });
    return next;
  });
  return { items: out, converted };
}

// El valor de una posición por acciones sale de multiplicar títulos por precio, y eso hace la ficha al guardar.
// Pero en Retiro se cambia el valor a mano y los títulos y el precio se quedan como estaban: abrir aquí la ficha
// y guardarla sin tocar nada devolvía la cifra vieja, o cero si no había títulos. Manda el valor: el precio pasa
// a ser el que le corresponde, y sin títulos que contar la posición va por su importe, como un fondo.
export function cuadrarAcciones(a) {
  if (a?.subcategory !== 'stocks' || a.stockType !== 'shares') return a;
  const valor = Number(a.value) || 0, titulos = Number(a.sharesCount) || 0;
  if (!(valor > 0) || Math.abs(titulos * (Number(a.sharePrice) || 0) - valor) < 0.01) return a;
  if (!(titulos > 0)) return { ...a, stockType: 'fund', sharesCount: 0, sharePrice: 0, market: '', ticker: '' };
  return { ...a, sharePrice: Math.round(valor / titulos * 1e6) / 1e6 };
}

// --- ACTUALIZACIÓN DE COTIZACIONES ---

// Revalúa las posiciones en acciones con los datos de mercado del día.
// Una posición guarda el precio del momento en que se creó, así que sin esto
// nunca se actualiza: ni el precio, ni la divisa, ni el dividendo. Es también
// la única vía por la que se corrige un dividendo guardado con un valor
// erróneo antes de que se arreglara el origen de los datos.
// Pasa un bloque de gastos de la divisa en la que se guardó a la divisa base.
// Solo hace falta al importar: los activos llevan su propia divisa y se
// convierten solos, pero los gastos no la llevan, así que un fichero guardado
// en dólares traería cifras en dólares que se leerían como euros.
export function convertExpensesToBase(expenses, fromCurrency, baseCurrency, exchangeRates) {
  if (!expenses) return expenses;
  if (!fromCurrency || fromCurrency === baseCurrency) return expenses;
  const grupo = (obj) => Object.fromEntries(
    Object.entries(obj || {}).map(([k, v]) => [k, convertToBase(Number(v) || 0, fromCurrency, baseCurrency, exchangeRates)])
  );
  return {
    person_monthly: grupo(expenses.person_monthly),
    household_monthly: grupo(expenses.household_monthly),
    family_annual: grupo(expenses.family_annual)
  };
}

const cotizacionDe = (a, tickersDb) => {
  const buscado = String(a.ticker || '').trim().toLowerCase();
  return buscado ? ((tickersDb && tickersDb[a.market]) || []).find(item => String(item.ticker).trim().toLowerCase() === buscado) : undefined;
};

// Un dividendo escrito a mano, distinto del de mercado, es una decisión: la revaluación diaria pone al día el
// precio y lo respeta. Volver a escribir el de mercado lo devuelve a seguirlo.
export function marcarDividendoPropio(antes, a, tickersDb) {
  const cot = a.subcategory === 'stocks' && a.stockType === 'shares' ? cotizacionDe(a, tickersDb) : undefined;
  const out = { ...a };
  delete out.dividendoPropio;
  if (!cot || Math.abs((Number(a.cashReturnPct) || 0) - (Number(cot.divYield) || 0)) <= 0.0001) return out;
  const mismoValor = antes && antes.ticker === a.ticker && antes.market === a.market;
  if (mismoValor && !antes.dividendoPropio && Number(antes.cashReturnPct) === Number(a.cashReturnPct)) return out;
  return { ...out, dividendoPropio: true };
}

export function refreshHoldingsFromMarket(assets, tickersDb) {
  const changes = [];
  const notFound = [];

  const next = (assets || []).map(a => {
    if (a.subcategory !== 'stocks' || a.stockType !== 'shares') return a;
    if (!a.market || !a.ticker) return a;

    const quote = cotizacionDe(a, tickersDb);

    if (!quote) {
      notFound.push({ name: a.name, ticker: a.ticker, market: a.market });
      return a;
    }

    const shares = Number(a.sharesCount) || 0;
    const newPrice = Number(quote.price) || 0;
    const newValue = Math.round(shares * newPrice * 100) / 100;
    const newYield = a.dividendoPropio ? Number(a.cashReturnPct) || 0 : Number(quote.divYield) || 0;
    const newCurrency = quote.currency || a.currency;

    const priceChanged = Math.abs(newPrice - (Number(a.sharePrice) || 0)) > 0.0001;
    const yieldChanged = Math.abs(newYield - (Number(a.cashReturnPct) || 0)) > 0.0001;
    const currencyChanged = newCurrency !== a.currency;

    if (!priceChanged && !yieldChanged && !currencyChanged) return a;

    changes.push({
      name: a.name,
      ticker: a.ticker,
      previousPrice: Number(a.sharePrice) || 0,
      price: newPrice,
      previousValue: Number(a.value) || 0,
      value: newValue,
      previousYieldPct: Number(a.cashReturnPct) || 0,
      yieldPct: newYield,
      previousCurrency: a.currency,
      currency: newCurrency
    });

    return {
      ...a,
      sharePrice: newPrice,
      value: newValue,
      cashReturnPct: newYield,
      currency: newCurrency
    };
  });

  return { assets: next, changes, notFound };
}

// --- SERIALIZACIÓN DE COPIAS DE SEGURIDAD ---
// Formato de intercambio compatible con Retire. Las claves planas de
// `familyExpenses` y `macro` son las que viajan en el archivo.

const EXPENSE_FILE_KEYS = {
  person_monthly: {
    food: 'food',
    clothes: 'clothes',
    supplies_person: 'supplies_p',
    transport: 'transport',
    other_person: 'other_p'
  },
  household_monthly: {
    supplies: 'supplies_h',
    subs: 'subs',
    otherHouse: 'otherHouse',
    // El alquiler que pagas por tu vivienda. Es el `rent_imputed` de Retiro y solo
    // cuenta si no hay vivienda habitual en propiedad: ver `hayViviendaHabitual`.
    rent: 'rent_imputed'
  },
  family_annual: {
    housekeeper: 'housekeeper',
    education: 'education',
    vacations: 'vacations',
    vehicleMaint: 'vehicle',
    otherFixed: 'otherFixed'
  }
};

export function serializeExpenses(expenses) {
  const out = {};
  Object.entries(EXPENSE_FILE_KEYS).forEach(([group, keyMap]) => {
    const src = expenses[group] || {};
    Object.entries(keyMap).forEach(([stateKey, fileKey]) => {
      out[fileKey] = Number(src[stateKey]) || 0;
    });
  });
  return out;
}

export function deserializeExpenses(familyExpenses, { alquilerPrevio = 0 } = {}) {
  const fe = familyExpenses || {};
  const out = {};
  Object.entries(EXPENSE_FILE_KEYS).forEach(([group, keyMap]) => {
    out[group] = {};
    Object.entries(keyMap).forEach(([stateKey, fileKey]) => {
      out[group][stateKey] = importe(fe[fileKey]);
    });
  });
  // Un fichero que no trae el alquiler (uno de Balance anterior a este campo, o
  // uno parcial) no lo pone a cero: se queda con el que había. Un 0 escrito
  // sí es un 0.
  out.household_monthly.rent = (fe.rent_imputed === undefined || fe.rent_imputed === null)
    ? importe(alquilerPrevio)
    : importe(fe.rent_imputed);
  return out;
}

// ¿Hay algún inmueble de uso habitual? Si lo hay, el alquiler de la vivienda
// no se paga y no cuenta como gasto: es la misma regla que aplica Retiro
// (`rent_imputed` solo entra sin vivienda habitual). Cuenta el uso, no el valor:
// una casa a cero euros sigue siendo la casa donde vives.
export function hayViviendaHabitual(assets) {
  return (assets || []).some(a => a && a.subcategory === 'real_estate' && a.useType === 'habitual');
}

// Un cero es un cero, no la ausencia de un dato. `Number(x) || porDefecto`
// confunde las dos cosas, y por eso unos costes operativos puestos a 0% salían
// del fichero convertidos en 15%: el usuario los había fijado a cero a
// propósito y la copia de seguridad se los devolvía cambiados sin avisar.
// Aquí solo cae al valor por defecto lo que de verdad no hay: vacío, ausente o
// ilegible.
export function numeroOr(v, porDefecto) {
  if (v === null || v === undefined || v === '') return porDefecto;
  const n = Number(v);
  return Number.isFinite(n) ? n : porDefecto;
}

// Un ajuste vacío no es un cero. Se conserva la diferencia al ir y volver.
const nullOrNumber = (v) => numeroOr(v, null);
// Lo mismo con rango, conservando el vacío.
const clampNull = (key, v) => (v === null ? null : clampParam(key, v));

// De un valor cualquiera —sacado de un fichero o de localStorage— se queda con
// los elementos que son objetos. Un `null` o un número dentro de la lista
// reventaba al leer sus campos, y guardado en localStorage dejaba la aplicación
// en blanco en cada carga. Devuelve null si ni siquiera es una lista.
export function listaDeObjetos(v) {
  if (!Array.isArray(v)) return null;
  return v.filter(x => x !== null && typeof x === 'object' && !Array.isArray(x));
}

// Los ids de un fichero pueden venir repetidos (dos copias pegadas a mano).
// Se queda el primero y se reasigna el resto: con ids repetidos, editar o
// borrar una fila tocaba también la otra. El primero conserva el suyo porque
// es al que apuntan los vínculos de las hipotecas.
function conIdsUnicos(items, prefijo) {
  const vistos = new Set();
  return items.map((it, i) => {
    let id = it.id;
    if (vistos.has(String(id))) {
      let n = 0;
      do { id = `${prefijo}_${Date.now()}_${i}_${n++}`; } while (vistos.has(String(id)));
    }
    vistos.add(String(id));
    return id === it.id ? it : { ...it, id };
  });
}

// Deshacer un borrado sin perder lo que se hizo después. Antes se devolvía la
// lista de antes tal cual: borrar todo, añadir un activo y deshacer se llevaba
// el recién añadido. Aquí manda el orden de lo borrado, pero si un elemento
// sigue en la lista actual se queda su versión actual (puede haberse editado),
// y lo que solo existe ahora se añade al final.
export function restoreDeleted(previous, current) {
  const actuales = new Map((current || []).map(c => [c.id, c]));
  const previos = new Set((previous || []).map(p => p.id));
  return [
    ...(previous || []).map(p => actuales.has(p.id) ? actuales.get(p.id) : p),
    ...(current || []).filter(c => !previos.has(c.id))
  ];
}

// Los importes no admiten negativos: deber −100 € o tener −5.000 € en el banco
// no significa nada, y aguas abajo salen colchones de liquidez negativos y
// notas de auditoría por debajo de cero. Las fichas ya no dejan escribirlos;
// esto cierra la otra puerta, la de un fichero traído de fuera.
const acotar = ([lo, hi], v) => Math.min(hi, Math.max(lo, v));
const importe = (v, porDefecto = 0) => Math.min(MAX_IMPORTE, Math.max(0, numeroOr(v, porDefecto)));

// «AAAA-MM» o «AAAA-MM-DD» con año y mes razonables, normalizada a «AAAA-MM».
// Lo demás —«ayer», el mes 13, el año 0001 o el 9999— devuelve undefined y la
// deuda cae al valor por defecto de siempre, en lugar de correr el cuadro desde
// una época imposible.
function fechaMes(v) {
  const m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(String(v ?? '').trim());
  if (!m) return undefined;
  const anio = Number(m[1]), mes = Number(m[2]);
  if (anio < ANIO_MIN || anio > ANIO_MAX || mes < 1 || mes > 12) return undefined;
  return `${m[1]}-${String(mes).padStart(2, '0')}`;
}

// Solo tiene sentido en una deuda que no paga cuota: a plazos, el final lo pone el plazo.
const mesDeDevolucion = (l) => (resolveLiability(l).noMonthlyPayment && fechaMes(l.repayDate)) || '';

export function serializeMacro(macroParams) {
  return {
    stockGrowth: numeroOr(macroParams.stockGrowthPct, 6.0),
    divYield: numeroOr(macroParams.refDividendYieldPct, 3.0),
    bondYield: numeroOr(macroParams.bondYieldPct, 3.0),
    tipsRealYield: numeroOr(macroParams.tipsRealYieldPct, 1.0),
    goldRealReturn: numeroOr(macroParams.goldRealReturnPct, 0.0),
    inflation: numeroOr(macroParams.inflationPct, 2.0),
    reAppreciation: numeroOr(macroParams.realEstateAppreciationPct, 2.0),
    // Retiro llama a esto `propertyInflation`. Se escriben los dos nombres para
    // que la revalorización del ladrillo no se pierda al pasar de una
    // herramienta a la otra; leemos ambos al importar.
    propertyInflation: numeroOr(macroParams.realEstateAppreciationPct, 2.0),
    // Retiro acopla por defecto la revalorización inmobiliaria a la inflación, y
    // si no le decimos lo contrario ignora `propertyInflation` y usa la
    // inflación: un 4% de revalorización puesto aquí volvía convertido en el 2%.
    // Va acoplada solo cuando coinciden, que es cuando da igual.
    propertyInflationCoupled: numeroOr(macroParams.realEstateAppreciationPct, 2.0) === numeroOr(macroParams.inflationPct, 2.0),
    reMaint: numeroOr(macroParams.realEstateMaintenancePct, 0.6),
    reOpex: numeroOr(macroParams.rentalOperatingCostsPct, 15.0),
    reDeduction: numeroOr(macroParams.rentalPrimaryHomeDeductionPct, 50.0),
    marginalTax: numeroOr(macroParams.marginalIncomeTaxPct, 37.0),
    savingsTax: numeroOr(macroParams.savingsTaxRatePct, 21.0),
    fireMultiple: numeroOr(macroParams.fireTargetMultiple, 25),

    // Parámetros que solo existen en Balance. Retiro lee campos con nombre y
    // pasa de los que no conoce, así que añadirlos no le afecta; sin ellos, al
    // guardar y volver a cargar se perdían la comunidad, el número de
    // contribuyentes y todos los supuestos de liquidación.
    wealthRegion: macroParams.wealthTaxRegion || 'estatal',
    wealthPayers: Math.max(1, Math.round(Number(macroParams.wealthTaxPayers) || 1)),
    // Vacíos van como null a propósito: es lo que significa «usa los de la
    // comunidad». Un 0 querría decir «sin mínimo exento», que no es lo mismo.
    wealthExemption: macroParams.wealthTaxExemption ?? null,
    wealthBonification: macroParams.wealthTaxBonificationPct ?? null,
    pensionWithdrawalTax: numeroOr(macroParams.pensionWithdrawalTaxPct, 37.0),
    propertySellingCosts: numeroOr(macroParams.propertySellingCostsPct, 8.0),
    tangiblesHaircut: numeroOr(macroParams.tangiblesHaircutPct, 25.0),
    earlyRepaymentFee: numeroOr(macroParams.earlyRepaymentFeePct, 0.25),
    assumedUnrealizedGain: numeroOr(macroParams.assumedUnrealizedGainPct, 30.0)
  };
}

// La revalorización inmobiliaria que trae un fichero. Si Retiro dice si la
// tiene acoplada a la inflación, manda esa pareja: acoplada, es la inflación
// (lo que Retiro usa aunque `propertyInflation` se haya quedado vieja);
// desacoplada, es `propertyInflation`. Sin esa clave —un fichero de Balance
// anterior o uno hecho a mano—, el orden de siempre.
function revalorizacionDelFichero(src) {
  const inflacion = src.inflation ?? src.inflationPct;
  if (typeof src.propertyInflationCoupled === 'boolean') {
    return src.propertyInflationCoupled
      ? (inflacion ?? src.propertyInflation)
      : (src.propertyInflation ?? src.reAppreciation ?? src.realEstateAppreciationPct ?? inflacion);
  }
  return src.reAppreciation ?? src.realEstateAppreciationPct ?? src.propertyInflation ?? inflacion;
}

// `base` son los valores que se conservan para lo que el fichero no trae: los
// de fábrica al abrir sin más, pero los de en vigor al cargar una copia
// parcial. Un `macro` con solo la inflación no debe devolver la región, los
// contribuyentes o el tipo marginal del usuario a sus valores por defecto.
// Las demás comunidades de Retiro no tienen fila propia aquí y se quedan en el régimen estatal.
const REGION_DE_LA_CCAA_DE_RETIRO = {
  madrid: 'madrid', andalucia: 'andalucia', aragon: 'aragon', baleares: 'baleares',
  catalunya: 'cataluna', extremadura: 'extremadura', murcia: 'murcia', valencia: 'valencia',
  cantabria: 'cantabria', rioja: 'rioja', galicia: 'galicia'
};

// La comunidad que se devuelve a Retiro: la elegida aquí, si allí existe con otro nombre. El régimen
// estatal no dice cuál es, así que deja la que vino.
function ccaaParaRetiro(ccaa, region) {
  if (ccaa === undefined || region === 'estatal' || REGION_DE_LA_CCAA_DE_RETIRO[ccaa] === region) return ccaa;
  return Object.keys(REGION_DE_LA_CCAA_DE_RETIRO).find(k => REGION_DE_LA_CCAA_DE_RETIRO[k] === region) ?? ccaa;
}

export function deserializeMacro(macroSrc, base = DEFAULT_MACRO_PARAMS) {
  const src = macroSrc || {};
  const por = { ...DEFAULT_MACRO_PARAMS, ...base };
  const trae = (...claves) => claves.some(k => src[k] !== undefined);
  return {
    ...por,
    inflationPct: clampParam('inflationPct', numeroOr(src.inflation ?? src.inflationPct, por.inflationPct)),
    // Un fichero anterior a este parámetro no lo trae: se hereda la inflación,
    // que es exactamente lo que la herramienta usaba entonces.
    realEstateAppreciationPct: clampParam('realEstateAppreciationPct', numeroOr(revalorizacionDelFichero(src), por.realEstateAppreciationPct)),
    stockGrowthPct: clampParam('stockGrowthPct', numeroOr(src.stockGrowth ?? src.stockGrowthPct, por.stockGrowthPct)),
    refDividendYieldPct: clampParam('refDividendYieldPct', numeroOr(src.divYield ?? src.refDividendYieldPct, por.refDividendYieldPct)),
    bondYieldPct: clampParam('bondYieldPct', numeroOr(src.bondYield ?? src.bondYieldPct, por.bondYieldPct)),
    tipsRealYieldPct: clampParam('tipsRealYieldPct', numeroOr(src.tipsRealYield ?? src.tipsRealYieldPct, por.tipsRealYieldPct)),
    goldRealReturnPct: clampParam('goldRealReturnPct', numeroOr(src.goldRealReturn ?? src.goldRealReturnPct, por.goldRealReturnPct)),
    realEstateMaintenancePct: clampParam('realEstateMaintenancePct', numeroOr(src.reMaint ?? src.realEstateMaintenancePct, por.realEstateMaintenancePct)),
    rentalOperatingCostsPct: clampParam('rentalOperatingCostsPct', numeroOr(src.reOpex ?? src.rentalOperatingCostsPct, por.rentalOperatingCostsPct)),
    rentalPrimaryHomeDeductionPct: clampParam('rentalPrimaryHomeDeductionPct', numeroOr(src.reDeduction ?? src.rentalPrimaryHomeDeductionPct, por.rentalPrimaryHomeDeductionPct)),
    marginalIncomeTaxPct: clampParam('marginalIncomeTaxPct', numeroOr(src.marginalTax ?? src.marginalIncomeTaxPct, por.marginalIncomeTaxPct)),
    savingsTaxRatePct: clampParam('savingsTaxRatePct', numeroOr(src.savingsTax ?? src.savingsTaxRatePct, por.savingsTaxRatePct)),
    fireTargetMultiple: clampParam('fireTargetMultiple', numeroOr(src.fireMultiple ?? src.fireTargetMultiple, por.fireTargetMultiple)),

    // Solo de Balance. Un fichero de Retiro no los trae y se quedan con el
    // valor por defecto, que es justo lo que se quiere.
    // La comunidad sí viene en un fichero de Retiro (`ccaa`): sin leerla, a una familia de Madrid se le
    // cobraba aquí el impuesto del régimen estatal.
    // Las que aquí no están (Galicia, Asturias…) van por el régimen estatal. Y si en Retiro se cambió
    // después de pasar por aquí (`wealthCcaa` es la que había al guardar), manda la nueva.
    wealthTaxRegion: src.ccaa !== undefined && ((src.wealthRegion ?? src.wealthTaxRegion) === undefined || (src.wealthCcaa !== undefined && src.wealthCcaa !== src.ccaa))
      ? (REGION_DE_LA_CCAA_DE_RETIRO[src.ccaa] ?? 'estatal')
      : (src.wealthRegion ?? src.wealthTaxRegion ?? por.wealthTaxRegion),
    // Mismo tope que el campo de la interfaz (1–20): sin él, un fichero con
    // 1e9 contribuyentes dividía el patrimonio hasta dejarlo en nada.
    wealthTaxPayers: Math.min(MAX_CONTRIBUYENTES, Math.max(1, Math.round(Number(src.wealthPayers ?? src.wealthTaxPayers ?? por.wealthTaxPayers) || 1))),
    // `null` significa «los de la comunidad», así que no puede pasar por
    // Number(): lo convertiría en un cero que anularía el mínimo exento.
    // Ausente no es lo mismo que `null`: ausente conserva lo de `base`, `null`
    // significa «los de la comunidad».
    wealthTaxExemption: trae('wealthExemption', 'wealthTaxExemption')
      ? clampNull('wealthTaxExemption', nullOrNumber(src.wealthExemption ?? src.wealthTaxExemption))
      : por.wealthTaxExemption,
    wealthTaxBonificationPct: trae('wealthBonification', 'wealthTaxBonificationPct')
      ? clampNull('wealthTaxBonificationPct', nullOrNumber(src.wealthBonification ?? src.wealthTaxBonificationPct))
      : por.wealthTaxBonificationPct,
    pensionWithdrawalTaxPct: clampParam('pensionWithdrawalTaxPct', numeroOr(src.pensionWithdrawalTax ?? src.pensionWithdrawalTaxPct, por.pensionWithdrawalTaxPct)),
    propertySellingCostsPct: clampParam('propertySellingCostsPct', numeroOr(src.propertySellingCosts ?? src.propertySellingCostsPct, por.propertySellingCostsPct)),
    tangiblesHaircutPct: clampParam('tangiblesHaircutPct', numeroOr(src.tangiblesHaircut ?? src.tangiblesHaircutPct, por.tangiblesHaircutPct)),
    earlyRepaymentFeePct: clampParam('earlyRepaymentFeePct', numeroOr(src.earlyRepaymentFee ?? src.earlyRepaymentFeePct, por.earlyRepaymentFeePct)),
    assumedUnrealizedGainPct: clampParam('assumedUnrealizedGainPct', numeroOr(src.assumedUnrealizedGain ?? src.assumedUnrealizedGainPct, por.assumedUnrealizedGainPct))
  };
}

// El coste de adquisición se escribe aquí en la divisa del activo y Retiro lee `purchasePrice` en euros.
// Sin convertirlo, un solar de 2 millones de pesos «costaba» 1,5 millones de euros allí.
const eurosPorUnidad = (divisa, tipos) => {
  if (!divisa || divisa === 'EUR') return 1;
  const r = Number(tipos?.[divisa]);
  return Number.isFinite(r) && r > 0 ? 1 / r : 1;
};
const enEuros = (v, divisa, tipos) => (!divisa || divisa === 'EUR' ? v : Math.round(v * eurosPorUnidad(divisa, tipos) * 100) / 100);

export function serializeAssets(assets, { baseCurrency, macroParams, exchangeRates, cashYield }) {
  return assets.map(aGuardado => {
    const a = conRendimientosCalculados(aGuardado, macroParams);
    let cat = a.subcategory || 'cash';
    let cashPct = Number(a.cashReturnPct) || 0;
    let capPct = Number(a.capitalReturnPct) || 0;
    // El subtipo lo elige el usuario. Antes se adivinaba: toda acción con un
    // dividendo del 2,5% o más salía como de dividendo, y un fondo nunca.
    if (cat === 'stocks') {
      const clase = stockClassOf(a);
      cat = CATEGORIA_RETIRO_DEL_SUBTIPO[clase];
      if (CUPON_EN_CAPITAL_EN_RETIRO.includes(clase)) [cashPct, capPct] = [capPct, cashPct];
    } else if (cat === 'pensions' && pensionTypeOf(a) === 'insurance') {
      cat = 'pensionIns';
    }
    return {
      id: a.id,
      name: a.name,
      category: cat,
      currency: a.currency || baseCurrency,
      value: Number(a.value) || 0,
      cashReturnPct: cashPct,
      useReturnPct: Number(a.useReturnPct) || 0,
      capitalReturnPct: capPct,
      // Este campo lo lee Retiro. Si el usuario ha dicho lo que costó, se manda
      // lo de verdad. Si no, en un inmueble se manda el 75% del valor, que es
      // lo mismo que supondría Retiro; en lo demás no se manda nada, para que
      // Retiro aplique su propia plusvalía latente de cada categoría. Antes se
      // inventaba el 75% también ahí, y una cartera de Retiro que pasaba por
      // aquí volvía con más plusvalía de la que tenía: pagaba más impuesto en
      // cada venta y la proyección entera se movía.
      ...(Number(a.acquisitionCost) > 0
        ? { purchasePrice: enEuros(Number(a.acquisitionCost), a.currency, exchangeRates) }
        : (a.purchasePrice
            ? { purchasePrice: a.purchasePrice }
            : (cat === 'real_estate' ? { purchasePrice: enEuros(Number(a.value) * 0.75, a.currency, exchangeRates) } : {}))),
      acquisitionCost: Number(a.acquisitionCost) || 0,
      monthlyRent: Number(a.monthlyRent) || 0,
      useType: a.useType || 'habitual',
      // Si el inmueble vino de Retiro con su propio opex, se devuelve ese (va
      // en CAMPOS_SOLO_DE_RETIRO, más abajo); aquí solo el de Parámetros.
      opexPct: numeroOr(macroParams.rentalOperatingCostsPct, 15.0),
      hasMaint: a.useType === 'habitual',
      // `land` lo entiende Retiro desde que existe el suelo; un fichero
      // anterior con `vacant` sigue siendo un inmueble vacío en las dos.
      // Atributos de mercado propios de sample_share
      stockType: a.stockType,
      sharesCount: a.sharesCount,
      sharePrice: a.sharePrice,
      market: a.market,
      ticker: a.ticker,
      // Campos que esta herramienta no usa pero Retiro sí: el titular de la
      // posición, si un plan de pensiones sigue aportando, la fecha de compra
      // del inmueble, los gramos de oro y si cada rentabilidad sigue al valor
      // estándar de sus Parámetros. Se conservan tal cual para que abrir una
      // copia aquí y volver a guardarla no se los lleve por delante.
      ...pick(a, CAMPOS_SOLO_DE_RETIRO),
      ...vinculosParaRetiro(a, cat, { cashReturnPct: cashPct, capitalReturnPct: capPct }, macroParams, cashYield),
      // El mantenimiento solo es una elección en un inmueble vacío. En los
      // demás lo decide el uso, y un valor que quedó de cuando era otra cosa
      // no puede ganar. Un vacío hecho aquí sale con mantenimiento, porque Balance siempre se lo
      // cuenta: si saliese sin él, Retiro lo proyectaría sin ese gasto.
      hasMaint: a.useType === 'vacant'
        ? (typeof a.hasMaint === 'boolean' ? a.hasMaint : true)
        : a.useType === 'habitual'
    };
  });
}

// `opexPct` son los gastos del alquiler propios de un inmueble (ver rendimientosDeInmueble) y
// `hasMaint`, si un vacío paga mantenimiento, que Balance no usa pero devuelve tal cual:
// derivarlos del macro al exportar cambiaba la proyección de Retiro.
const CAMPOS_SOLO_DE_RETIRO = ['owner', 'isActivePP', 'purchaseDate', 'grams', 'cashReturnCoupled', 'capitalReturnCoupled', 'opexPct', 'hasMaint', 'dividendoPropio'];

// Lo que pick() copia sin mirar, aquí se mira: un opex negativo o ilegible, o
// un mantenimiento que no es sí/no, no entran (y Retiro usará su valor).
const CAMPOS_A_SANEAR = ['opexPct', 'hasMaint', 'dividendoPropio'];
function opexYMantenimientoSaneados(a, macro) {
  const out = { opexPct: undefined };
  const opex = numeroOr(a.opexPct, null);
  // Retiro escribe el opex en todos los inmuebles, también el que es el general. Ese no se guarda como
  // propio: si no, el campo de Parámetros quedaba muerto para todo lo que viniera de allí.
  if (opex !== null && opex !== numeroOr(macro?.rentalOperatingCostsPct, null)) out.opexPct = Math.min(100, Math.max(0, opex));
  if (out.opexPct === undefined) delete out.opexPct;
  if (typeof a.hasMaint === 'boolean') out.hasMaint = a.hasMaint;
  if (a.dividendoPropio === true) out.dividendoPropio = true;
  return out;
}

function pick(obj, campos) {
  const out = {};
  campos.forEach(k => { if (obj[k] !== undefined) out[k] = obj[k]; });
  return out;
}

// Meses corridos entre una fecha «AAAA-MM» y ahora, nunca negativos.
function mesesTranscurridos(startDateStr, now = new Date()) {
  const partes = String(startDateStr || '').substring(0, 7).split('-');
  const anio = parseInt(partes[0], 10);
  const mes = parseInt(partes[1], 10);
  if (!Number.isFinite(anio) || !Number.isFinite(mes)) return 0;
  return Math.max(0, (now.getFullYear() - anio) * 12 + (now.getMonth() - (mes - 1)));
}

// Año y mes de hoy, en el formato que usan las fichas.
function mesActual(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// ¿Ha pasado ya ese mes («AAAA-MM»)? Una deuda que debía devolverse y sigue en la lista se pregunta:
// o está devuelta y sobra, o le falta un mes nuevo.
export const mesPasado = (ym, now = new Date()) => !!ym && ym < mesActual(now);

// Una hipoteca sin plazo utilizable no tiene cuadro que correr: aquí vale su
// saldo y paga la cuota que se haya escrito. Retiro, ante lo mismo, deja la
// deuda viva y le capitaliza los intereses desde la fecha de inicio. Para que
// las dos herramientas lean el mismo saldo hoy, el fichero tiene que llevar el
// saldo de hoy como principal y el mes de hoy como inicio (ver
// serializeLiabilities), exactamente como una tarjeta.
function esHipotecaSinCuadro(l) {
  if (l.subcategory !== 'mortgages') return false;
  // Solo un plazo escrito y sin sentido (0, negativo). Uno ausente sigue
  // tomando el valor por defecto, que es lo que necesita un fichero de otra
  // herramienta que no traiga el campo.
  const n = numeroOr(l.durationMonths, null);
  return n !== null && Math.round(n) < 1;
}

function cuotaDelCuadro(l) {
  const n = Math.round(Number(l.durationMonths));
  if (!Number.isFinite(n) || n < 1) return false;
  if (l.subcategory === 'personal_loans') return true;
  return l.subcategory === 'mortgages' && numeroOr(l.initialPrincipal, 0) > 0;
}

export function serializeLiabilities(liabilities, { baseCurrency }) {
  return liabilities.map(l => {
    const sinCuadro = esHipotecaSinCuadro(l);
    return {
      id: l.id,
      name: l.name,
      subcategory: l.subcategory || 'mortgages',
      propertyLink: l.propertyLink || '',
      currency: l.currency || baseCurrency,
      // En una deuda que no se amortiza —una tarjeta, un préstamo familiar— el
      // saldo ES `value`: no hay cuadro del que derivarlo, y `initialPrincipal`
      // es el único campo del fichero que puede llevarlo. Escribía el importe
      // del alta, que se queda congelado en cuanto empiezas a devolver: una Visa
      // bajada de 1.500 € a 300 € volvía del fichero debiendo 1.500 otra vez.
      // La hipoteca es la excepción de verdad: ahí el principal original es un
      // dato propio, y el saldo sale de correr el cuadro.
      // Una hipoteca sin plazo es lo mismo que una tarjeta: su saldo es lo que
      // se debe hoy, y el principal original ya no dice nada del cuadro.
      initialPrincipal: sinCuadro
        ? resolveLiability(l).value
        : l.subcategory === 'mortgages'
          ? numeroOr(l.initialPrincipal, numeroOr(l.value, 0))
          : numeroOr(l.value, numeroOr(l.initialPrincipal, 0)),
      // La fecha de hoy en todo lo que no lleva cuadro de amortización, que aquí
      // es todo menos la hipoteca. En esas deudas el trío que mantiene el
      // usuario —saldo, plazo y cuota— describe lo que queda HOY, así que la
      // fecha tiene que decir lo mismo o la ficha se contradice a sí misma: con
      // la del alta, quien la lea corre el saldo de hoy desde hace tres años y
      // lo da por medio devuelto. Y una deuda familiar sin cuota se capitaliza
      // desde esa fecha, así que además le caían tres años de intereses encima.
      //
      // La hipoteca es la excepción: ahí el histórico es el dato y el saldo sale
      // precisamente de correr el cuadro desde el día que se firmó.
      startDate: l.subcategory === 'mortgages' && !sinCuadro
        ? (l.startDate || `${new Date().getFullYear()}-01`)
        : mesActual(),
      // Un plazo de 0 no es un plazo ausente. Escribir 240 en su lugar convertía
      // una hipoteca sin cuadro —que aquí vale su principal y no paga cuota— en
      // una hipoteca de veinte años que, con su fecha de inicio antigua, volvía
      // del fichero completamente amortizada: cientos de miles de euros de deuda
      // desaparecían del balance al guardar y volver a cargar.
      // Y una hipoteca a la que le falta el plazo viaja con 0, no con 240: con
      // plazo, Retiro le calcularía un cuadro que aquí no existe.
      durationMonths: sinCuadro ? 0 : numeroOr(l.durationMonths, 240),
      interestRatePct: numeroOr(l.interestRatePct, 0),
      // En una deuda con cuadro —hipoteca con plazo, préstamo personal— la cuota no es un dato:
      // sale del cuadro, y aquí se recalcula al cargar. Va como 0, que en Retiro quiere decir
      // «calcúlala tú». Cuando viajaba redondeada a céntimos, Retiro la leía como una cuota fija
      // declarada y el saldo se le desviaba unos céntimos al año; en una variable, calculada
      // además con el tipo del día en que se guardó, la desviación era de euros.
      monthlyPayment: cuotaDelCuadro(l) ? 0 : numeroOr(l.monthlyPayment, 0),
      // Lo que dice el motor, no la casilla a pelo: una hipoteca con cuadro o un
      // préstamo personal pagan su cuota aunque la casilla venga marcada, y
      // Retiro leería «sin cuota» en una deuda que sí la paga.
      noMonthlyPayment: resolveLiability(l).noMonthlyPayment,
      // El mes en que se devuelve entera una deuda sin cuota («AAAA-MM», o vacío si no se sabe).
      // Aquí no mueve ninguna cifra: lo usa la proyección de Retiro.
      repayDate: mesDeDevolucion(l),
      // Campos propios de esta herramienta. Retire los ignora, pero si no
      // viajaran, una hipoteca variable volvería convertida en fija.
      rateType: l.rateType === 'variable' ? 'variable' : 'fixed',
      spreadPct: Number(l.spreadPct) || 0,
      balanceOverride: Number(l.balanceOverride) || 0
    };
  });
}

export function deserializeAssets(rawAssets, importedMacro, exchangeRates, cashYield) {
  const lista = listaDeObjetos(rawAssets);
  if (!lista) return null;
  return conIdsUnicos(lista
    .filter(a => !a.isPurchasedInSim)
    .map((a, idx) => {
      // `category` es la clave del fichero, la que escriben las dos
      // herramientas, y manda sobre cualquier subtipo que venga al lado: si
      // alguien cambia un bono a acciones en Retiro, el `stockClass` que
      // dejó esta herramienta se ha quedado viejo.
      const raw = a.category || a.subcategory || 'cash';
      let sub = raw;
      let stockClass;
      let pensionType;
      if (SUBTIPO_DE_LA_CATEGORIA_RETIRO[raw]) {
        sub = 'stocks';
        stockClass = SUBTIPO_DE_LA_CATEGORIA_RETIRO[raw];
      } else if (raw === 'pensionIns') {
        sub = 'pensions';
        pensionType = 'insurance';
      } else if (raw === 'pensions') {
        pensionType = 'plan';
      }
      // Un fichero que solo trae `subcategory: 'stocks'` es de esta misma
      // herramienta y puede llevar su subtipo.
      if (sub === 'stocks' && !SUBTIPO_DE_LA_CATEGORIA_RETIRO[a.category] && STOCK_CLASSES.includes(a.stockClass)) {
        stockClass = a.stockClass;
      }

      // Con rango, como las fichas: un 1e21 de un fichero ajeno llegaba hasta
      // el último total.
      const tasa = (v) => acotar(LIMITE_TASA_ACTIVO, Number(v) || 0);
      let cashPct = tasa(a.cashReturnPct);
      let usePct = tasa(a.useReturnPct);
      let capPct = tasa(a.capitalReturnPct);

      // Vinculado al valor general: Retiro usa el de sus Parámetros, no el número que quedó guardado al
      // lado. Con la barra de la caja a 0, una cuenta guardada al 1,5 % seguía dando intereses aquí.
      for (const [campo, cats] of Object.entries(TIENE_ESTANDAR_EN_RETIRO)) {
        const marca = a[campo.replace('Pct', 'Coupled')];
        const vinculado = marca === true || (marca === undefined && a.acquisitionCost === undefined);
        if (!vinculado || !cats.includes(a.category)) continue;
        const general = estandarDeRetiro(a.category, campo, importedMacro, cashYield);
        if (general === null) continue;
        if (campo === 'cashReturnPct') cashPct = tasa(general); else capPct = tasa(general);
      }

      // Un piso alquilado sin renta escrita, pero con su propio % neto: Retiro saca la renta de ahí. Aquí
      // se escribe esa renta, o el alquiler desaparecería en las dos herramientas.
      let renta = importe(a.monthlyRent);
      if (sub === 'real_estate' && a.useType === 'rented' && renta === 0 && a.cashReturnCoupled === false && cashPct > 0) {
        const opex = opexYMantenimientoSaneados(a, importedMacro).opexPct ?? numeroOr(importedMacro?.rentalOperatingCostsPct, 15);
        if (opex < 100) renta = Math.round(importe(a.value) * cashPct / (100 - opex) / 12 * 100) / 100;
      }

      if (sub === 'real_estate') {
        const r = rendimientosDeInmueble({ ...a, monthlyRent: renta, ...opexYMantenimientoSaneados(a, importedMacro) }, importedMacro);
        cashPct = r.cashReturnPct;
        usePct = r.useReturnPct;
        capPct = r.capitalReturnPct;
      }
      // Ver CUPON_EN_CAPITAL_EN_RETIRO: lo que Retiro reinvierte, aquí se cobra.
      if (CUPON_EN_CAPITAL_EN_RETIRO.includes(stockClass) && SUBTIPO_DE_LA_CATEGORIA_RETIRO[a.category]) {
        [cashPct, capPct] = [capPct, cashPct];
      }
      // El efectivo no se revaloriza ni se usa: su ficha no enseña esos campos, así que un porcentaje que
      // venga de cuando era otra cosa se quedaría sumando a escondidas.
      if (sub === 'cash') usePct = capPct = 0;
      // Un bono devuelve lo que costó: lo que rinde es el cupón, y así lo guarda la ficha.
      if (stockClass === 'bonds') capPct = 0;
      // Un plan o un seguro no reparte nada hasta que se rescata: lo mismo.
      if (sub === 'pensions') cashPct = usePct = 0;

      return {
        id: a.id || `asset_${Date.now()}_${idx}`,
        name: String(a.name || 'Activo'),
        subcategory: ASSET_SUBCATEGORIES.includes(sub) ? sub : 'cash',
        currency: a.currency || 'EUR',
        value: importe(a.value),
        cashReturnPct: cashPct,
        useReturnPct: usePct,
        capitalReturnPct: capPct,
        monthlyRent: renta,
        useType: a.useType || 'habitual',
        // Sin ticker no hay cotización de la que sacar el valor: es una
        // posición que se mete por su importe, como un fondo. Retiro no
        // escribe `stockType`, y entrar como «acciones» con cero títulos hacía
        // que la ficha, al guardar, recalculara el valor a cero. La renta fija
        // y el oro, además, nunca van por acciones de la lista.
        stockType: (a.stockType === 'shares' || a.stockType === 'fund') ? a.stockType
          : (a.ticker && (!stockClass || stockClass === 'growth' || stockClass === 'dividend') ? 'shares' : 'fund'),
        sharesCount: importe(a.sharesCount),
        sharePrice: importe(a.sharePrice),
        market: a.market || '',
        ticker: a.ticker || '',
        ...(stockClass ? { stockClass } : {}),
        ...(pensionType ? { pensionType } : {}),
        // Ver el comentario de serializeAssets: no se usan aquí, se conservan.
        // En Retiro, sin marca es «vinculado». Un activo que viene de allí (los de Balance llevan
        // siempre `acquisitionCost`) la recibe escrita, o al volver se tomaría por una tasa propia.
        ...(a.acquisitionCost === undefined && sub !== 'real_estate' ? { cashReturnCoupled: true, capitalReturnCoupled: true } : {}),
        ...pick(a, CAMPOS_SOLO_DE_RETIRO.filter(k => !CAMPOS_A_SANEAR.includes(k))),
        ...opexYMantenimientoSaneados(a, importedMacro),
        // Un cero significa «no lo sé», no «me costó cero».
        //
        // `purchasePrice` es como Retiro llama a este mismo dato, así que sirve
        // de respaldo, pero solo cuando el fichero no trae `acquisitionCost`:
        // esa clave solo la escribe Balance, y su presencia identifica el
        // origen. Sin esa condición, el `purchasePrice` que Balance se inventa
        // al 75% del valor cuando no hay coste declarado volvía a entrar como
        // si fuera un coste real, convirtiendo una estimación en un dato.
        ...(importe(a.acquisitionCost) > 0
          ? { acquisitionCost: importe(a.acquisitionCost) }
          : (a.acquisitionCost === undefined && importe(a.purchasePrice) > 0
              ? { acquisitionCost: a.currency && a.currency !== 'EUR'
                  ? Math.round(importe(a.purchasePrice) / eurosPorUnidad(a.currency, exchangeRates) * 100) / 100
                  : importe(a.purchasePrice) }
              : {}))
      };
    }).map(cuadrarAcciones), 'asset');
}

export function deserializeLiabilities(rawLiabs) {
  const lista = listaDeObjetos(rawLiabs);
  if (!lista) return null;
  const ahora = new Date();
  const sanitized = lista
    .filter(l => !String(l.id).startsWith('mort_re_buy_'))
    // Antes de correr ningún cuadro: con un plazo de mil millones de meses la
    // potencia desborda y el saldo sale NaN, y una fecha ilegible o de otra
    // época desplaza el cuadro entero. Solo se tocan los campos presentes.
    .map(l => ({
      ...l,
      // Una categoría desconocida contaba en el total y no salía en ningún bloque: va donde ya iba la que falta.
      subcategory: LIABILITY_SUBCATEGORIES.includes(l.subcategory) ? l.subcategory : 'mortgages',
      ...(l.startDate !== undefined ? { startDate: fechaMes(l.startDate) } : {}),
      ...(numeroOr(l.durationMonths, null) !== null ? { durationMonths: Math.min(MAX_PLAZO_MESES, importe(l.durationMonths)) } : {}),
      ...(numeroOr(l.interestRatePct, null) !== null ? { interestRatePct: acotar(LIMITE_TIPO_DEUDA, numeroOr(l.interestRatePct, 0)) } : {}),
      ...(numeroOr(l.initialPrincipal, null) !== null ? { initialPrincipal: importe(l.initialPrincipal) } : {}),
      ...(numeroOr(l.value, null) !== null ? { value: importe(l.value) } : {})
    }))
    // La casilla «sin cuota» no cuenta en una deuda con cuadro: resolveLiability
    // la ignora ahí, y dejarla viva hacía que el fichero contara otra cosa que
    // el motor.
    .map(l => (l.subcategory === 'mortgages' || l.subcategory === 'personal_loans') && l.noMonthlyPayment
      ? { ...l, noMonthlyPayment: resolveLiability(l).noMonthlyPayment } : l)
    .map((l, idx) => {
      // El préstamo personal se declara por lo que se debe HOY, y un fichero
      // puede venir descrito como «tanto, desde tal fecha, en tantos meses»:
      // se corre ese cuadro hasta hoy y lo que queda es lo que se guarda.
      //
      // La tarjeta y la deuda familiar no tienen cuadro, ni aquí ni en Retiro:
      // su saldo es el que se escribió, hasta que se cambie a mano. Correrlas
      // con un plazo que ninguna ficha enseña bajaba 42 € una tarjeta por
      // cargar en enero la copia de diciembre, y Retiro, con el mismo fichero,
      // seguía diciendo lo de antes.
      //
      // La hipoteca no pasa por aquí: su modelo ES el cuadro, y de correrlo se
      // encarga resolveLiability cada vez que hace falta.
      if (esHipotecaSinCuadro(l)) {
        // Sin plazo, la hipoteca es una deuda sin cuadro: vale su saldo, que es
        // el valor escrito o, si no lo hay, el principal. El inicio pasa a ser
        // hoy, como en el resto de deudas sin cuadro, y así lo que se exporte
        // después le da a Retiro el mismo saldo (él capitaliza desde el inicio).
        const saldo = importe(l.value, importe(l.initialPrincipal));
        l = { ...l, value: saldo, initialPrincipal: saldo, startDate: mesActual(ahora), durationMonths: 0 };
      } else if (['short_term', 'family_loans'].includes(l.subcategory)) {
        const saldo = importe(l.value, importe(l.initialPrincipal));
        l = { ...l, value: saldo, initialPrincipal: saldo };
      } else if (l.subcategory !== 'mortgages') {
        const principal = Number(l.initialPrincipal) || Number(l.value) || 0;
        const plazo = Number(l.durationMonths) || 0;

        if (l.noMonthlyPayment) {
          // Sin cuota no hay cuadro que correr: la deuda capitaliza, que es lo
          // mismo que hace Retiro con esta casilla.
          const r = (Math.max(0, Number(l.interestRatePct) || 0) / 100) / 12;
          const meses = mesesTranscurridos(l.startDate, ahora);
          if (principal > 0 && r > 0 && meses > 0) {
            const capitalizado = Math.round(principal * Math.pow(1 + r, meses) * 100) / 100;
            l = { ...l, initialPrincipal: capitalizado, value: capitalizado };
          }
        } else if (principal > 0 && plazo > 0 && l.startDate) {
          const c = calculateLoanAmortization(principal, Number(l.interestRatePct) || 0, plazo, l.startDate, ahora);
          l = {
            ...l,
            initialPrincipal: c.currentBalance,
            value: c.currentBalance,
            durationMonths: Math.max(1, c.monthsRemaining)
          };
        }
      }
      return l;
    })
    .map((l, idx) => ({
      id: l.id || `liab_${Date.now()}_${idx}`,
      name: String(l.name || 'Deuda'),
      subcategory: l.subcategory || 'mortgages',
      currency: l.currency || 'EUR',
      // Un saldo de 0 es una deuda ya devuelta, no un dato que falte. Al
      // caer al principal, un préstamo saldado resucitaba por su importe
      // original en cuanto se recargaba la copia.
      value: importe(l.value, importe(l.initialPrincipal)),
      interestRatePct: acotar(LIMITE_TIPO_DEUDA, numeroOr(l.interestRatePct, 0)),
      monthlyPayment: importe(l.monthlyPayment),
      initialPrincipal: importe(l.initialPrincipal, importe(l.value)),
      startDate: l.startDate || `${new Date().getFullYear()}-01`,
      durationMonths: Math.min(MAX_PLAZO_MESES, importe(l.durationMonths, 240)),
      noMonthlyPayment: !!l.noMonthlyPayment,
      repayDate: mesDeDevolucion(l),
      // Qué inmueble hipoteca esta deuda. Balance no lo usa; Retiro sí, y sin
      // conservarlo una ida y vuelta dejaba sus hipotecas sin vincular.
      propertyLink: l.propertyLink || '',
      rateType: l.rateType === 'variable' ? 'variable' : 'fixed',
      spreadPct: acotar(LIMITE_DIFERENCIAL, numeroOr(l.spreadPct, 0)),
      // Un cero guardado significa «sin ancla», no «saldo cero».
      ...(importe(l.balanceOverride) > 0 ? { balanceOverride: importe(l.balanceOverride) } : {})
    }));
  return syncLiabilitiesAmortization(conIdsUnicos(sanitized, 'liab'));
}

// Lo que Retiro guarda en `macro` y en `familyExpenses` y Balance no usa: la
// edad de retiro, la comunidad, la educación, el alquiler imputado... Se
// conserva al importar y se devuelve al exportar, o Retiro lo recibe vacío y
// vuelve a sus valores de fábrica sin avisar. Ajeno es lo que Balance no
// escribe ni lee con ningún nombre.
const CLAVES_MACRO_DE_BALANCE = new Set([
  ...Object.keys(serializeMacro(DEFAULT_MACRO_PARAMS)), ...Object.keys(DEFAULT_MACRO_PARAMS)
]);
const CLAVES_GASTOS_DE_BALANCE = new Set(Object.values(EXPENSE_FILE_KEYS).flatMap(g => Object.values(g)));

const sinClavesDe = (obj, propias) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (!propias.has(k) && k !== '__proto__') out[k] = v;
  return out;
};

// Pensiones que no son de jubilación (orfandad, viudedad...): son de Retiro y no son patrimonio,
// así que Balance no las interpreta ni las cuenta, solo las devuelve. Copia profunda de lo que
// sean objetos, con tope para que un fichero hostil no llene el localStorage.
const MAX_OTRAS_PENSIONES = 50;
const copiarPensionesAjenas = (lista) =>
  lista.filter(esObjeto).slice(0, MAX_OTRAS_PENSIONES).map(p => JSON.parse(JSON.stringify(p)));

// Lo guardado en localStorage puede venir roto: solo se aceptan dos objetos.
export function leerExtrasDeRetiro(raw) {
  const s = esObjeto(raw) ? raw : {};
  return {
    macro: esObjeto(s.macro) ? sinClavesDe(s.macro, new Set()) : {},
    familyExpenses: esObjeto(s.familyExpenses) ? sinClavesDe(s.familyExpenses, new Set()) : {},
    // La clave solo existe si hay algo guardado: así un balance propio no escribe
    // `otherPensions` al exportar, y una lista vacía de Retiro vuelve vacía.
    ...(Array.isArray(s.otherPensions) ? { otherPensions: copiarPensionesAjenas(s.otherPensions) } : {})
  };
}

export function buildExportPayload(state) {
  const { assets, liabilities, expenses, macroParams, baseCurrency, selectedCountry, familyMembers, householdDetail, exchangeRates, retiroExtras } = state;
  const extras = leerExtrasDeRetiro(retiroExtras);
  const ccaa = ccaaParaRetiro(extras.macro?.ccaa, macroParams.wealthTaxRegion || 'estatal');
  return {
    version: '9.7',
    exportDate: new Date().toISOString(),
    baseCurrency,
    selectedCountry,
    familyMembers,
    // Pareja y edades de los hijos solo los usa Retiro: se devuelven tal como llegaron, sin
    // inventarlos si el balance es propio. Si el usuario cambia el hogar aquí, el detalle deja de
    // cuadrar con `familyMembers`, y entonces Retiro hace caso al número.
    ...(householdDetail ? { hasPartner: householdDetail.hasPartner, childrenAges: householdDetail.childrenAges } : {}),
    assetsData: serializeAssets(assets, { baseCurrency, macroParams, exchangeRates, cashYield: extras.macro?.cashYield }),
    liabilitiesData: serializeLiabilities(liabilities, { baseCurrency }),
    // Primero lo ajeno y después lo propio: si una clave coincidiera, manda
    // lo que Balance gestiona.
    familyExpenses: { ...sinClavesDe(extras.familyExpenses, CLAVES_GASTOS_DE_BALANCE), ...serializeExpenses(expenses) },
    macro: { ...sinClavesDe(extras.macro, CLAVES_MACRO_DE_BALANCE), ...serializeMacro(macroParams), ...(ccaa !== undefined ? { ccaa, wealthCcaa: ccaa } : {}) },
    ...(extras.otherPensions ? { otherPensions: extras.otherPensions } : {}),
    exchangeRates
  };
}

// Devuelve solo los campos presentes en el archivo. El llamante decide
// cómo aplicarlos al estado.
// Claves por las que se reconoce una copia de seguridad, con el tipo que debe
// tener cada una. Cualquier JSON válido no es una copia: un `{}` o un `[]` se
// aceptaban y dejaban el balance vacío, y `{"assetsData":{}}` o
// `{"liabilitiesData":"x"}` pasaban el filtro por tener la clave y luego no
// hacían nada. Basta con que UNA sección reconocida tenga el tipo esperado.
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const CLAVES_DE_COPIA = {
  assetsData: Array.isArray, assets: Array.isArray,
  liabilitiesData: Array.isArray, liabilities: Array.isArray,
  familyExpenses: esObjeto, expenses: esObjeto,
  macro: esObjeto, macroParams: esObjeto,
  familyMembers: (v) => typeof v === 'number', hasPartner: (v) => typeof v === 'boolean',
  baseCurrency: (v) => typeof v === 'string', selectedCountry: (v) => typeof v === 'string'
};

// `macroFallback` son los parámetros en vigor: si el fichero no trae los suyos,
// con ellos se calculan los inmuebles que sí traiga, y los parámetros sueltos
// que falten en su `macro` se quedan como están en vez de volver a fábrica.
export function parseImportPayload(parsed, { expenseFallback, macroFallback } = {}) {
  if (!esObjeto(parsed)
      || !Object.entries(CLAVES_DE_COPIA).some(([k, esDelTipo]) => esDelTipo(parsed[k]))) {
    throw new Error('archivo no válido');
  }
  const out = {};

  if (parsed.baseCurrency === 'USD' || parsed.baseCurrency === 'EUR') {
    out.baseCurrency = parsed.baseCurrency;
  }
  // El país elige la cesta de gasto de referencia, y el motor deduce de su
  // prefijo la divisa en la que están esas cifras. Una clave desconocida caía
  // a la cesta española conservando la divisa del prefijo, así que un
  // `us_loquesea` comparaba gastos en euros contra un baremo leído en dólares.
  // Solo entra lo que existe.
  if (typeof parsed.selectedCountry === 'string' && COUNTRY_PRESETS[parsed.selectedCountry]) {
    out.selectedCountry = parsed.selectedCountry;
  }
  if (parsed.familyMembers !== undefined) {
    out.familyMembers = miembrosDelHogar(parsed.familyMembers);
  } else if (parsed.hasPartner !== undefined) {
    const numChildren = Array.isArray(parsed.childrenAges) ? parsed.childrenAges.length : 0;
    out.familyMembers = miembrosDelHogar((parsed.hasPartner ? 2 : 1) + numChildren);
  }
  // El detalle del hogar de Retiro, para devolvérselo al exportar (ver buildExportPayload).
  if (typeof parsed.hasPartner === 'boolean' && Array.isArray(parsed.childrenAges)) {
    out.householdDetail = {
      hasPartner: parsed.hasPartner,
      childrenAges: parsed.childrenAges.map(a => Math.min(MAX_EDAD, Math.max(0, numeroOr(a, 0))))
    };
  }

  // Una sección ausente no es una sección vacía: sin ella el llamante conserva
  // lo que ya tiene en vez de vaciarlo.
  const macroDelFichero = esObjeto(parsed.macro) ? parsed.macro : parsed.macroParams;
  if (esObjeto(macroDelFichero)) {
    out.macroParams = deserializeMacro(macroDelFichero, macroFallback);
    // Con pareja en Retiro son dos declaraciones: no hay conjunta en este impuesto.
    if (parsed.hasPartner === true && macroDelFichero.wealthPayers === undefined && macroDelFichero.wealthTaxPayers === undefined) {
      out.macroParams.wealthTaxPayers = 2;
    }
    out.retiroExtras = { ...out.retiroExtras, macro: sinClavesDe(macroDelFichero, CLAVES_MACRO_DE_BALANCE) };
  }
  // Sin la clave, el llamante conserva lo que tuviera; con ella, se reemplaza.
  if (Array.isArray(parsed.otherPensions)) {
    out.retiroExtras = { ...out.retiroExtras, otherPensions: copiarPensionesAjenas(parsed.otherPensions) };
    // Lo que sobra del tope se descarta, y se dice: sin el aviso, quien tuviera
    // más de 50 las perdía en silencio al cargar.
    const traidas = parsed.otherPensions.filter(esObjeto).length;
    if (traidas > MAX_OTRAS_PENSIONES) out.otherPensionsRecortadas = { from: traidas, to: MAX_OTRAS_PENSIONES };
  }
  const activos = deserializeAssets(Array.isArray(parsed.assetsData) ? parsed.assetsData : parsed.assets, out.macroParams || macroFallback || DEFAULT_MACRO_PARAMS, parsed.exchangeRates, macroDelFichero?.cashYield);
  if (activos) out.assets = activos;
  const pasivos = deserializeLiabilities(Array.isArray(parsed.liabilitiesData) ? parsed.liabilitiesData : parsed.liabilities);
  if (pasivos) out.liabilities = pasivos;

  // Ver retireUnsupportedCurrencies. Lo convertido se devuelve para avisar.
  out.currencyConversions = [];
  for (const [clave, kind] of [['assets', 'asset'], ['liabilities', 'liability']]) {
    if (!out[clave]) continue;
    const r = retireUnsupportedCurrencies(out[clave], parsed.exchangeRates, kind);
    out[clave] = r.items;
    out.currencyConversions.push(...r.converted);
  }

  if (parsed.familyExpenses) {
    out.expenses = deserializeExpenses(parsed.familyExpenses, { alquilerPrevio: expenseFallback?.household_monthly?.rent });
    if (esObjeto(parsed.familyExpenses)) {
      out.retiroExtras = { ...out.retiroExtras, familyExpenses: sinClavesDe(parsed.familyExpenses, CLAVES_GASTOS_DE_BALANCE) };
    }
  } else if (parsed.expenses && typeof parsed.expenses === 'object') {
    const sanitizeGroup = (grp, fallback) => {
      const res = { ...fallback };
      Object.entries(grp || {}).forEach(([k, v]) => {
        res[k] = importe(v);
      });
      return res;
    };
    const fb = expenseFallback || { person_monthly: {}, household_monthly: {}, family_annual: {} };
    out.expenses = {
      person_monthly: sanitizeGroup(parsed.expenses.person_monthly, fb.person_monthly),
      household_monthly: sanitizeGroup(parsed.expenses.household_monthly, fb.household_monthly),
      family_annual: sanitizeGroup(parsed.expenses.family_annual, fb.family_annual)
    };
  }

  return out;
}

// --- LECTURA DE NÚMEROS SEGÚN EL IDIOMA ---

// Separadores por idioma. La entrada se escribía siempre como es-ES aunque la
// interfaz estuviera en inglés, así que "1000.50" se leía como 100050.
export function localeSeparators(locale) {
  return (locale || 'es-ES').startsWith('en')
    ? { decimal: '.', group: ',' }
    : { decimal: ',', group: '.' };
}

// Qué hacer con lo que se escribe en un campo con rango, sin tocar el modelo
// hasta que el valor sea bueno. Decisión: mientras se escribe, un texto vacío o
// fuera de rango NO se aplica (el modelo conserva el último valor válido) y el
// campo se marca en rojo para que no parezca aceptado; al salir del campo, un
// valor fuera de rango se recorta al límite. Así campo y modelo no se
// contradicen ni a medias de teclear (antes: escribir 250 de mantenimiento
// dejaba 250 en pantalla y 100 en el cálculo).
export function evaluarEntrada(text, locale, decimals, [lo, hi]) {
  const num = parseLocaleNumber(text, locale, decimals, hi > 1e6);
  if (num === null) return { estado: 'vacio', num: null, recortado: null };
  const recortado = Math.min(hi, Math.max(lo, num));
  return { estado: recortado === num ? 'ok' : 'fuera', num, recortado };
}

// Convierte lo que el usuario escribe en un número.
//   - Si aparecen ambos separadores, el último manda: es el decimal.
//   - Si solo aparece uno, es decimal cuando el idioma lo dice así, o cuando
//     el campo admite decimales; en otro caso se trata como separador de miles.
// Devuelve null si el texto todavía no es un número (por ejemplo "-" o "1,").
//   - En un campo de cantidades (`miles`), «1.234» en español son mil doscientos treinta y cuatro aunque
//     admita decimales: es como lo escribe el propio campo. En un porcentaje no, que ahí es un 1,234.
export function parseLocaleNumber(text, locale = 'es-ES', decimals = 0, miles = false) {
  if (typeof text !== 'string') return null;
  const raw = text.replace(/\s/g, '');
  if (raw === '' || raw === '-' || raw === '.' || raw === ',') return null;

  const { decimal, group } = localeSeparators(locale);
  const lastDot = raw.lastIndexOf('.');
  const lastComma = raw.lastIndexOf(',');

  let decimalSep = null;
  if (lastDot !== -1 && lastComma !== -1) {
    decimalSep = lastDot > lastComma ? '.' : ',';
  } else if (lastDot !== -1) {
    decimalSep = (decimal === '.' || (decimals > 0 && !(miles && /^-?[1-9]\d{0,2}\.\d{3}$/.test(raw)))) ? '.' : null;
  } else if (lastComma !== -1) {
    decimalSep = (decimal === ',' || decimals > 0) ? ',' : null;
  }

  let clean = '';
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') clean += ch;
    else if (ch === '-' && clean === '') clean += ch;
    else if (decimalSep && ch === decimalSep) clean += '.';
    // cualquier otro separador son miles y se descarta
  }

  const parts = clean.split('.');
  if (parts.length > 2) clean = parts[0] + '.' + parts.slice(1).join('');

  const num = parseFloat(clean);
  if (!Number.isFinite(num)) return null;
  return decimals === 0 ? Math.round(num) : num;
}

// --- GASTO MENSUAL DEL HOGAR ---

// Única definición: la usan el motor y la vista previa de una carga.
export function gastoMensual(expenses, familyMembers, assets) {
  const suma = (grupo) => Object.values(grupo || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
  const e = expenses || {};
  const miembros = Math.max(1, Number(familyMembers) || 1);
  // El alquiler de tu vivienda es un gasto solo si no tienes una en propiedad:
  // con vivienda habitual no se paga, y contarlo sería sumar un coste que no
  // existe. La ficha lo enseña apagado en ese caso; aquí es donde se decide.
  const alquilerIntroducido = Math.max(0, Number(e.household_monthly?.rent) || 0);
  const alquilerCuenta = !hayViviendaHabitual(assets);
  const alquilerMensual = alquilerCuenta ? alquilerIntroducido : 0;
  const persona = suma(e.person_monthly), anual = suma(e.family_annual);
  const hogar = suma({ ...e.household_monthly, rent: alquilerMensual });
  return { miembros, persona, hogar, anual, alquilerCuenta, alquilerMensual, total: persona * miembros + hogar + anual / 12 };
}

// --- RESUMEN DE UNA COPIA ANTES DE CARGARLA ---

// Cargar una copia reemplaza todo el balance. Este resumen es lo que se
// enseña antes de hacerlo, para que la sustitución no sea a ciegas.
const igualesParam = (a, b) => (a ?? null) === (b ?? null);

export function summarizeImport(next, current, baseCurrency, exchangeRates, euriborPct) {
  const sum = (items) => (items || []).reduce(
    (acc, i) => acc + convertToBase(i.value, i.currency, baseCurrency, exchangeRates), 0
  );
  // Las deudas, por lo que se debe hoy y no por el saldo del día en que se guardaron: en una hipoteca
  // variable lo mueve el euríbor, y la vista previa decía otra cifra que la pestaña Deudas.
  const sumDeudas = (items) => sum((items || []).map(l => ({ ...l, value: resolveLiability(l, new Date(), { euriborPct }).value })));
  // La misma cifra que enseña Gastos: por miembros y sin el alquiler si hay vivienda habitual.
  const assetsTrasCargar = next.assets || current.assets || [];
  const miembrosTrasCargar = next.familyMembers ?? current.familyMembers;

  return {
    // Lo que el fichero no trae se queda como está, y así se cuenta.
    assets:      { from: (current.assets || []).length,      to: next.assets ? next.assets.length : (current.assets || []).length },
    liabilities: { from: (current.liabilities || []).length, to: next.liabilities ? next.liabilities.length : (current.liabilities || []).length },
    assetValue:      { from: sum(current.assets),      to: next.assets ? sum(next.assets) : sum(current.assets) },
    liabilityValue:  { from: sumDeudas(current.liabilities), to: sumDeudas(next.liabilities || current.liabilities) },
    // Los gastos solo cambian si el archivo los trae.
    expenses: next.expenses
      ? {
          from: gastoMensual(current.expenses, current.familyMembers, current.assets || []).total,
          to: gastoMensual(convertExpensesToBase(next.expenses, next.baseCurrency, baseCurrency, exchangeRates), miembrosTrasCargar, assetsTrasCargar).total
        }
      : null,
    baseCurrency: next.baseCurrency && next.baseCurrency !== baseCurrency
      ? { from: baseCurrency, to: next.baseCurrency }
      : null,
    familyMembers: next.familyMembers !== undefined && next.familyMembers !== current.familyMembers
      ? { from: current.familyMembers, to: next.familyMembers }
      : null,
    // Los parámetros se reemplazan enteros cuando el fichero los trae. Cuántos
    // cambian respecto a los de ahora, para no dar la fila por vacía con un
    // fichero que solo trae `macro`.
    params: next.macroParams
      ? { changed: Object.keys(next.macroParams).filter(k => !igualesParam(next.macroParams[k], (current.macroParams || {})[k])).length }
      : null
  };
}
