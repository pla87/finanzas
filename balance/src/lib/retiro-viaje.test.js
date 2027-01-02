import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseImportPayload, buildExportPayload, serializeMacro,
  serializeAssets, deserializeAssets, alEditarActivo, syncAssetRatesToMacro, DEFAULT_MACRO_PARAMS, calculateRealEstateReturns,
  conRendimientosCalculados, leerExtrasDeRetiro, miembrosDelHogar, MAX_MIEMBROS,
  serializeExpenses, deserializeExpenses, serializeLiabilities, deserializeLiabilities, resolveLiability,
  deserializeMacro, hogarExcedeRetiro, MAX_MIEMBROS_RETIRO
} from './finance.js';
import { computeBalance } from './engine.js';

// El viaje Retiro -> Balance -> Retiro. Lo que Balance no usa no es suyo para
// tirarlo: tiene que volver tal como llegó, y lo que sí gestiona manda sobre
// lo que traía el fichero. El fichero de abajo es el que exporta Retiro con su
// ejemplo (35 claves de `macro`, `rent_imputed` entre los gastos).

const MACRO_RETIRO = {
  stockGrowth: '6', divYield: '3', cashYield: '1.5', bondYield: '3', tipsRealYield: '1',
  goldRealReturn: '0', goldPricePerGram: '118.74', inflation: '2', propertyInflation: '2',
  propertyInflationCoupled: true, pensionGrowthCoupled: true, expenseChange: 0,
  countPublicPension: true, rentInflation: '2', rentInflationCoupled: true, pensionGrowth: '2',
  reRentalYield: '3.8', reMaint: '0.6', reOpex: '15.0', reDeduction: '50.0', bufferMonths: '6',
  retireAgeP1: '55', retireAgeP2: '52', surplusDest: 'divStocks', deficitDest: 'stocks',
  ccaa: 'madrid', eduMode: 'propio', eduGuarderia: 'publica', eduColegio: 'concertado', eduUniversidad: 'publica',
  chartHorizon: 'auto', ppContribution: '1500', elderCareMonthly: '500', elderCareAge: '80',
  childrenEmancipationAge: '25', robHorizonAge: '65'
};
const GASTOS_RETIRO = {
  food: 200, clothes: 70, supplies_p: 80, transport: 200, other_p: 100, supplies_h: 250,
  subs: 50, otherHouse: 0, rent_imputed: 1200, housekeeper: 0, vacations: 3000, vehicle: 2000, otherFixed: 0
};
const serializeNada = { person_monthly: {}, household_monthly: {}, family_annual: {} };
const ficheroDeRetiro = () => ({
  version: '9.7', hasPartner: true, childrenAges: [5, 2], familyMembers: 4,
  familyExpenses: { ...GASTOS_RETIRO },
  assetsData: [
    { id: 're_1', name: 'Casa', category: 'real_estate', owner: 'joint', currency: 'EUR', value: 400000, purchasePrice: 280000, purchaseDate: '2019-06', monthlyRent: 0, useType: 'habitual', cashReturnPct: 0, useReturnPct: 3.5, opexPct: 0, hasMaint: true },
    { id: 're_2', name: 'Alquilado', category: 'real_estate', owner: 'joint', currency: 'EUR', value: 180000, purchasePrice: 150000, purchaseDate: '2021-03', monthlyRent: 900, useType: 'rented', cashReturnPct: 3.8, useReturnPct: 0, opexPct: 25, hasMaint: false },
    { id: 're_3', name: 'Vacío', category: 'real_estate', owner: 'joint', currency: 'EUR', value: 200000, purchasePrice: 150000, purchaseDate: '2020-01', monthlyRent: 0, useType: 'vacant', cashReturnPct: 0, useReturnPct: 0, opexPct: 7, hasMaint: true }
  ],
  liabilitiesData: [],
  exchangeRates: { USD: 1.1 },
  macro: { ...MACRO_RETIRO }
});

function ida_y_vuelta(fichero) {
  const n = parseImportPayload(fichero, {});
  return buildExportPayload({
    assets: n.assets || [], liabilities: n.liabilities || [], expenses: n.expenses || serializeNada,
    macroParams: n.macroParams || DEFAULT_MACRO_PARAMS, baseCurrency: 'EUR', selectedCountry: 'es_urban',
    familyMembers: n.familyMembers || 1, householdDetail: n.householdDetail, retiroExtras: n.retiroExtras,
    exchangeRates: fichero.exchangeRates
  });
}

test('el opex de cada inmueble y el mantenimiento de los vacíos vuelven a Retiro como llegaron', () => {
  const vuelta = ida_y_vuelta(ficheroDeRetiro());
  const por = Object.fromEntries(vuelta.assetsData.map(a => [a.id, a]));
  assert.equal(por.re_1.opexPct, 0);
  assert.equal(por.re_2.opexPct, 25);
  assert.equal(por.re_3.opexPct, 7);
  assert.equal(por.re_3.hasMaint, true);
  assert.equal(por.re_2.hasMaint, false);
  assert.equal(por.re_1.hasMaint, true);
});

test('un inmueble que cambia de uso en Balance no arrastra el mantenimiento del uso anterior', () => {
  const n = parseImportPayload(ficheroDeRetiro(), {});
  const vacio = { ...n.assets.find(a => a.id === 're_3'), useType: 'habitual' };
  const rentado = { ...n.assets.find(a => a.id === 're_3'), useType: 'rented' };
  const [h, r] = serializeAssets([vacio, rentado], { baseCurrency: 'EUR', macroParams: DEFAULT_MACRO_PARAMS });
  assert.equal(h.hasMaint, true);
  assert.equal(r.hasMaint, false);
});

test('un inmueble de Balance sin opex propio sigue llevando el de Parámetros', () => {
  const [a] = serializeAssets(
    [{ id: 'x', subcategory: 'real_estate', value: 1, useType: 'rented', monthlyRent: 1 }],
    { baseCurrency: 'EUR', macroParams: { ...DEFAULT_MACRO_PARAMS, rentalOperatingCostsPct: 12 } }
  );
  assert.equal(a.opexPct, 12);
});

test('el opex y el mantenimiento ilegibles del fichero se sanean al entrar', () => {
  const f = ficheroDeRetiro();
  f.assetsData[1].opexPct = -5;
  f.assetsData[2].opexPct = 'basura';
  f.assetsData[2].hasMaint = 'sí';
  const n = parseImportPayload(f, {});
  assert.equal(n.assets.find(a => a.id === 're_2').opexPct, 0);
  assert.equal(n.assets.find(a => a.id === 're_3').opexPct, undefined);
  assert.equal(n.assets.find(a => a.id === 're_3').hasMaint, undefined);
});

test('las claves de `macro` que Balance no gestiona vuelven idénticas', () => {
  const vuelta = ida_y_vuelta(ficheroDeRetiro());
  const gestionadas = new Set(Object.keys(serializeMacro(DEFAULT_MACRO_PARAMS)));
  const ajenas = Object.keys(MACRO_RETIRO).filter(k => !gestionadas.has(k));
  assert.ok(ajenas.length >= 24, `deberían ser al menos 25 y son ${ajenas.length}`);
  for (const k of ajenas) assert.deepEqual(vuelta.macro[k], MACRO_RETIRO[k], k);
});

test('lo que Balance sí gestiona de `macro` manda sobre lo que traía el fichero', () => {
  const n = parseImportPayload(ficheroDeRetiro(), {});
  const cambiado = { ...n.macroParams, inflationPct: 3.3 };
  const vuelta = buildExportPayload({
    assets: n.assets, liabilities: [], expenses: n.expenses, macroParams: cambiado,
    baseCurrency: 'EUR', selectedCountry: 'es_urban', familyMembers: 4, retiroExtras: n.retiroExtras, exchangeRates: {}
  });
  assert.equal(vuelta.macro.inflation, 3.3);
  assert.equal(vuelta.macro.ccaa, 'madrid');
});

test('los gastos que Balance no usa vuelven y los suyos no se pisan', () => {
  const vuelta = ida_y_vuelta({ ...ficheroDeRetiro(), familyExpenses: { ...GASTOS_RETIRO, educacionRetiro: 7 } });
  assert.equal(vuelta.familyExpenses.educacionRetiro, 7);
  assert.equal(vuelta.familyExpenses.rent_imputed, 1200, 'el alquiler es de Balance y vuelve por su propio campo');
  const { rent_imputed, ...resto } = GASTOS_RETIRO;
  for (const [k, v] of Object.entries(resto)) assert.equal(vuelta.familyExpenses[k], v, k);

  const n = parseImportPayload(ficheroDeRetiro(), {});
  const editados = { ...n.expenses, person_monthly: { ...n.expenses.person_monthly, food: 999 } };
  const v2 = buildExportPayload({
    assets: [], liabilities: [], expenses: editados, macroParams: n.macroParams, baseCurrency: 'EUR',
    selectedCountry: 'es_urban', familyMembers: 4, retiroExtras: n.retiroExtras, exchangeRates: {}
  });
  assert.equal(v2.familyExpenses.food, 999);
  assert.equal(v2.familyExpenses.rent_imputed, 1200);
  assert.equal(n.retiroExtras.familyExpenses.rent_imputed, undefined, 'no se guarda dos veces');
});

test('un fichero de Balance no inventa claves ajenas, y uno sin macro no borra las que ya hay', () => {
  const propio = ida_y_vuelta({ macro: { inflation: 3 }, familyExpenses: { food: 5 } });
  assert.equal(propio.macro.ccaa, undefined);
  assert.equal(propio.familyExpenses.rent_imputed, 0, 'el alquiler ya es de Balance: siempre se escribe');
  const sinSecciones = parseImportPayload({ familyMembers: 3 });
  assert.equal(sinSecciones.retiroExtras, undefined);
});

test('las claves ajenas leídas de localStorage se validan', () => {
  assert.deepEqual(leerExtrasDeRetiro(null), { macro: {}, familyExpenses: {} });
  assert.deepEqual(leerExtrasDeRetiro('x'), { macro: {}, familyExpenses: {} });
  assert.deepEqual(leerExtrasDeRetiro({ macro: [1], familyExpenses: { a: 1 } }), { macro: {}, familyExpenses: { a: 1 } });
});

test('una vivienda habitual guardada con uso 0 se calcula con el 3,5 % del motor', () => {
  const vieja = { id: 'h', subcategory: 'real_estate', value: 200000, monthlyRent: 0, useType: 'habitual', cashReturnPct: -0.6, useReturnPct: 0, capitalReturnPct: 2 };
  const v = conRendimientosCalculados(vieja, DEFAULT_MACRO_PARAMS);
  assert.equal(v.useReturnPct, calculateRealEstateReturns(200000, 0, 'habitual', DEFAULT_MACRO_PARAMS).useReturnPct);
  assert.equal(v.useReturnPct, 3.5);
  const caja = { id: 'c', subcategory: 'cash', value: 1, useReturnPct: 0 };
  assert.equal(conRendimientosCalculados(caja, DEFAULT_MACRO_PARAMS), caja);
  // y al exportar sale lo mismo que enseña la pantalla
  const [fila] = serializeAssets([vieja], { baseCurrency: 'EUR', macroParams: DEFAULT_MACRO_PARAMS });
  assert.equal(fila.useReturnPct, 3.5);
});

test('los miembros del hogar son un entero entre 1 y 20, venga de donde venga', () => {
  assert.equal(MAX_MIEMBROS, 20);
  assert.equal(miembrosDelHogar(1e9), 20);
  assert.equal(miembrosDelHogar(2.5), 3);
  assert.equal(miembrosDelHogar(0), 1);
  assert.equal(miembrosDelHogar(-4), 1);
  assert.equal(miembrosDelHogar('x'), 1);
  assert.equal(parseImportPayload({ familyMembers: 1e9 }).familyMembers, 20);
  assert.equal(parseImportPayload({ familyMembers: 2.5 }).familyMembers, 3);
});

test('un vacío hecho en Balance sale con mantenimiento, porque Balance se lo cuenta', () => {
  const [a] = serializeAssets(
    [{ id: 'v', subcategory: 'real_estate', value: 100000, useType: 'vacant' }],
    { baseCurrency: 'EUR', macroParams: DEFAULT_MACRO_PARAMS }
  );
  assert.equal(a.hasMaint, true);
});

// Pensiones que no son de jubilación: Balance no las usa, pero no puede perderlas.
const OTRAS_PENSIONES = [
  { id: 'op_1', name: 'Orfandad', type: 'orphan', owner: 'p1', amount: 350, period: 'monthly', payments: 14, startYear: 2027, years: 12, indexation: 'pct', indexPct: 1.5, taxable: false },
  { id: 'op_2', name: 'Viudedad', type: 'widow', owner: 'p2', amount: 9000, period: 'annual', payments: 1, startYear: 2040, years: 25, indexation: 'inflation', indexPct: 0, taxable: true }
];

test('otherPensions: ida y vuelta idéntica, y la copia es profunda', () => {
  const f = { ...ficheroDeRetiro(), otherPensions: OTRAS_PENSIONES };
  const n = parseImportPayload(f, {});
  assert.deepEqual(n.retiroExtras.otherPensions, OTRAS_PENSIONES);
  assert.notEqual(n.retiroExtras.otherPensions[0], f.otherPensions[0]);
  assert.deepEqual(ida_y_vuelta(f).otherPensions, OTRAS_PENSIONES);
  // una lista vacía de Retiro también vuelve vacía
  assert.deepEqual(ida_y_vuelta({ ...ficheroDeRetiro(), otherPensions: [] }).otherPensions, []);
});

test('otherPensions: sin la clave en el fichero se conserva lo anterior, y un balance propio no la escribe', () => {
  const previo = parseImportPayload({ ...ficheroDeRetiro(), otherPensions: OTRAS_PENSIONES }, {}).retiroExtras;
  const sin = parseImportPayload(ficheroDeRetiro(), {});
  assert.equal(sin.retiroExtras.otherPensions, undefined);
  // lo que hace la interfaz al aplicar: mezcla sobre lo guardado
  assert.deepEqual({ ...previo, ...sin.retiroExtras }.otherPensions, OTRAS_PENSIONES);
  assert.equal('otherPensions' in ida_y_vuelta(ficheroDeRetiro()), false);
});

test('otherPensions: Restaurar ejemplo la borra, y lo guardado roto se descarta', () => {
  assert.equal('otherPensions' in leerExtrasDeRetiro(null), false);
  assert.equal('otherPensions' in leerExtrasDeRetiro({ otherPensions: 'x' }), false);
  assert.deepEqual(leerExtrasDeRetiro({ otherPensions: [1, null, { a: 1 }, [2]] }).otherPensions, [{ a: 1 }]);
  const fuera = buildExportPayload({
    assets: [], liabilities: [], expenses: serializeNada, macroParams: DEFAULT_MACRO_PARAMS, baseCurrency: 'EUR',
    selectedCountry: 'es_urban', familyMembers: 1, retiroExtras: leerExtrasDeRetiro(null), exchangeRates: {}
  });
  assert.equal('otherPensions' in fuera, false);
});

test('otherPensions: se limita a 50 elementos, y solo cuentan los objetos', () => {
  const muchas = Array.from({ length: 80 }, (_, i) => ({ id: `p${i}` }));
  const n = parseImportPayload({ ...ficheroDeRetiro(), otherPensions: ['x', ...muchas] }, {});
  assert.equal(n.retiroExtras.otherPensions.length, 50);
  assert.equal(n.retiroExtras.otherPensions[0].id, 'p0');
});

test('otherPensions: el motor da exactamente lo mismo con y sin pensiones en el fichero', () => {
  const calcula = (f) => {
    const n = parseImportPayload(f, {});
    return computeBalance({
      assets: n.assets, liabilities: n.liabilities || [], expenses: n.expenses, familyMembers: n.familyMembers,
      macroParams: n.macroParams, baseCurrency: 'EUR', selectedCountry: 'es_urban', exchangeRates: { EUR: 1, USD: 1.1 }
    });
  };
  assert.deepEqual(calcula({ ...ficheroDeRetiro(), otherPensions: OTRAS_PENSIONES }), calcula(ficheroDeRetiro()));
});

// --- ALQUILER DE LA VIVIENDA (`rent_imputed`) ---

const GASTOS_BASE = {
  person_monthly: { food: 300, clothes: 60, supplies_person: 50, transport: 150, other_person: 80 },
  household_monthly: { supplies: 200, subs: 40, otherHouse: 50, rent: 0 },
  family_annual: { housekeeper: 0, education: 0, vacations: 2000, vehicleMaint: 500, otherFixed: 500 }
};
const conAlquiler = (rent) => ({ ...GASTOS_BASE, household_monthly: { ...GASTOS_BASE.household_monthly, rent } });
const CASA = { id: 'c', name: 'Casa', subcategory: 'real_estate', currency: 'EUR', value: 200000, monthlyRent: 0, useType: 'habitual' };
const CAJA = { id: 'k', name: 'Cuenta', subcategory: 'cash', currency: 'EUR', value: 50000, cashReturnPct: 1 };
const calcula = (assets, expenses) => computeBalance({
  assets, liabilities: [], expenses, familyMembers: 2, macroParams: DEFAULT_MACRO_PARAMS,
  baseCurrency: 'EUR', selectedCountry: 'es_urban', exchangeRates: { EUR: 1 }
});

test('alquiler: con vivienda habitual en propiedad no cuenta, sin ella sí', () => {
  const sin = calcula([CASA, CAJA], conAlquiler(0));
  const conCasa = calcula([CASA, CAJA], conAlquiler(1000));
  assert.equal(conCasa.totalMonthlyExpenses, sin.totalMonthlyExpenses, 'con casa habitual, el alquiler no entra');
  assert.equal(conCasa.alquilerCuenta, false);

  const inquilino = [{ ...CASA, useType: 'rented' }, CAJA];
  const base = calcula(inquilino, conAlquiler(0));
  const paga = calcula(inquilino, conAlquiler(1000));
  assert.equal(paga.alquilerCuenta, true);
  assert.equal(paga.totalMonthlyExpenses - base.totalMonthlyExpenses, 1000);
  assert.equal(paga.totalAnnualExpenses - base.totalAnnualExpenses, 12000);
  assert.equal(paga.sumHouseholdMonthly - base.sumHouseholdMonthly, 1000);
  // y llega a todo lo que depende del coste de vida
  assert.ok(paga.netMonthlyCashflow < base.netMonthlyCashflow);
  assert.ok(paga.runwayTotalMonths < base.runwayTotalMonths);
  assert.ok(paga.leanMonthlyExpenses > base.leanMonthlyExpenses);

  // sin ningún inmueble también paga alquiler
  assert.equal(calcula([CAJA], conAlquiler(700)).alquilerMensual, 700);
});

test('alquiler: un campo que falta (gastos guardados antes de existir) vale 0', () => {
  const vieja = { ...GASTOS_BASE, household_monthly: { supplies: 200, subs: 40, otherHouse: 50 } };
  assert.equal(calcula([CAJA], vieja).totalMonthlyExpenses, calcula([CAJA], conAlquiler(0)).totalMonthlyExpenses);
});

test('alquiler: viaja como rent_imputed, ida y vuelta, y no se duplica entre lo ajeno', () => {
  assert.equal(serializeExpenses(conAlquiler(850)).rent_imputed, 850);
  assert.equal(deserializeExpenses({ rent_imputed: 850 }).household_monthly.rent, 850);

  const n = parseImportPayload(ficheroDeRetiro(), {});
  assert.equal(n.expenses.household_monthly.rent, 1200, 'un fichero de Retiro trae su alquiler');
  assert.equal(n.retiroExtras.familyExpenses.rent_imputed, undefined, 'ya no es lo ajeno');

  const fuera = buildExportPayload({
    assets: n.assets, liabilities: [], expenses: n.expenses, macroParams: n.macroParams, baseCurrency: 'EUR',
    selectedCountry: 'es_urban', familyMembers: 4, retiroExtras: { familyExpenses: { rent_imputed: 55 } }, exchangeRates: {}
  });
  assert.equal(fuera.familyExpenses.rent_imputed, 1200, 'manda el de Balance aunque lo ajeno guardado diga otra cosa');
  assert.equal(Object.keys(fuera.familyExpenses).filter(k => k === 'rent_imputed').length, 1);
});

test('alquiler: un fichero sin la clave conserva el actual, y un 0 escrito es un 0', () => {
  const sinClave = parseImportPayload({ familyExpenses: { food: 5 } }, { expenseFallback: { household_monthly: { rent: 640 } } });
  assert.equal(sinClave.expenses.household_monthly.rent, 640);
  const conCero = parseImportPayload({ familyExpenses: { food: 5, rent_imputed: 0 } }, { expenseFallback: { household_monthly: { rent: 640 } } });
  assert.equal(conCero.expenses.household_monthly.rent, 0);
  const negativo = parseImportPayload({ familyExpenses: { rent_imputed: -300 } });
  assert.equal(negativo.expenses.household_monthly.rent, 0, 'los importes no admiten negativos');
  assert.equal(parseImportPayload({ familyExpenses: { food: 5 } }).expenses.household_monthly.rent, 0);
});

test('alquiler: el ejemplo (con vivienda habitual) no cambia de cifras', () => {
  const sin = calcula([CASA, CAJA], { ...GASTOS_BASE, household_monthly: { supplies: 200, subs: 40, otherHouse: 50 } });
  const con = calcula([CASA, CAJA], conAlquiler(0));
  assert.deepEqual(con.totalMonthlyExpenses, sin.totalMonthlyExpenses);
  assert.equal(con.netMonthlyCashflow, sin.netMonthlyCashflow);
});

// --- REVALORIZACIÓN INMOBILIARIA ---

test('revalorización: se escribe acoplada solo cuando coincide con la inflación', () => {
  const distinta = serializeMacro({ ...DEFAULT_MACRO_PARAMS, inflationPct: 2, realEstateAppreciationPct: 4 });
  assert.equal(distinta.propertyInflation, 4);
  assert.equal(distinta.propertyInflationCoupled, false);
  const igual = serializeMacro({ ...DEFAULT_MACRO_PARAMS, inflationPct: 3, realEstateAppreciationPct: 3 });
  assert.equal(igual.propertyInflationCoupled, true);
});

test('revalorización: al importar, desacoplada manda propertyInflation y acoplada manda la inflación', () => {
  assert.equal(deserializeMacro({ inflation: 2, propertyInflation: 4, propertyInflationCoupled: false }).realEstateAppreciationPct, 4);
  assert.equal(deserializeMacro({ inflation: 2, propertyInflation: 4, propertyInflationCoupled: true }).realEstateAppreciationPct, 2);
  // sin la clave, lo de siempre
  assert.equal(deserializeMacro({ inflation: 2, propertyInflation: 4 }).realEstateAppreciationPct, 4);
  assert.equal(deserializeMacro({ inflation: 2 }).realEstateAppreciationPct, 2);
  // ida y vuelta de un balance con la revalorización distinta
  const original = { ...DEFAULT_MACRO_PARAMS, inflationPct: 2, realEstateAppreciationPct: 4.5 };
  assert.equal(deserializeMacro(JSON.parse(JSON.stringify(serializeMacro(original)))).realEstateAppreciationPct, 4.5);
  // una clave de Retiro: no se guarda como ajena, la escribe Balance
  const n = parseImportPayload(ficheroDeRetiro(), {});
  assert.equal(n.retiroExtras.macro.propertyInflationCoupled, undefined);
});

// --- HOGAR MAYOR DE LO QUE RETIRO REPRESENTA ---

test('hogar: Retiro representa hasta pareja y cinco hijos', () => {
  assert.equal(MAX_MIEMBROS_RETIRO, 7);
  assert.equal(hogarExcedeRetiro(7), false);
  assert.equal(hogarExcedeRetiro(8), true);
  assert.equal(hogarExcedeRetiro(undefined), false);
});

// --- OTRAS PENSIONES RECORTADAS ---

test('otherPensions: si se recortan, la importación lo dice', () => {
  const muchas = Array.from({ length: 80 }, (_, i) => ({ id: `p${i}` }));
  const n = parseImportPayload({ ...ficheroDeRetiro(), otherPensions: muchas }, {});
  assert.deepEqual(n.otherPensionsRecortadas, { from: 80, to: 50 });
  assert.equal(parseImportPayload({ ...ficheroDeRetiro(), otherPensions: muchas.slice(0, 50) }, {}).otherPensionsRecortadas, undefined);
  assert.equal(parseImportPayload(ficheroDeRetiro(), {}).otherPensionsRecortadas, undefined);
});

// --- HIPOTECA SIN PLAZO ---

// El cálculo que hace Retiro con un plazo de 0 (calculateLoanAmortizationExact):
// sin cuota, la deuda capitaliza desde el inicio; con cuota, la amortiza desde el inicio.
function saldoEnRetiro({ initialPrincipal: P, interestRatePct, durationMonths, startDate, monthlyPayment, noMonthlyPayment }, ahora) {
  const rate = Math.max(0, Number(interestRatePct) || 0) / 100 / 12;
  const hasTerm = Math.round(Number(durationMonths)) > 0;
  const pay = monthlyPayment > 0 ? monthlyPayment : null;
  const [sy, sm] = startDate.split('-').map(Number);
  const m = Math.max(0, (ahora.getFullYear() - sy) * 12 + (ahora.getMonth() + 1 - sm));
  if (noMonthlyPayment || (!hasTerm && pay === null)) return Math.round(P * Math.pow(1 + rate, m) * 100) / 100;
  const u = Math.pow(1 + rate, m);
  return Math.max(0, Math.round((rate > 0 ? P * u - pay * ((u - 1) / rate) : P - pay * m) * 100) / 100);
}

test('hipoteca con plazo 0: Retiro lee hoy el mismo saldo que Balance', () => {
  const ahora = new Date();
  const casos = [
    { id: 'a', subcategory: 'mortgages', initialPrincipal: 200000, value: 150000, startDate: '2019-03', durationMonths: 0, interestRatePct: 2.5, monthlyPayment: 0 },
    { id: 'b', subcategory: 'mortgages', initialPrincipal: 200000, value: 150000, startDate: '2019-03', durationMonths: 0, interestRatePct: 2.5, monthlyPayment: 600 },
    { id: 'c', subcategory: 'mortgages', initialPrincipal: 90000, value: 90000, startDate: '2010-01', durationMonths: -4, interestRatePct: 0, monthlyPayment: 300 }
  ];
  for (const c of casos) {
    const [f] = serializeLiabilities([c], { baseCurrency: 'EUR' });
    assert.equal(f.durationMonths, 0, c.id);
    assert.equal(f.initialPrincipal, c.value, `${c.id}: el principal del fichero es el saldo de hoy`);
    assert.equal(saldoEnRetiro(f, ahora), resolveLiability(c, ahora).value, `${c.id}: Retiro y Balance, mismo saldo`);
  }
});

test('hipoteca con plazo 0 que llega por fichero: es una deuda sin cuadro, vale su principal', () => {
  const [h] = deserializeLiabilities([{ id: 'h', subcategory: 'mortgages', initialPrincipal: 200000, startDate: '2019-03', durationMonths: 0, interestRatePct: 2.5, monthlyPayment: 0 }]);
  assert.equal(h.value, 200000);
  assert.equal(h.initialPrincipal, 200000);
  assert.equal(h.durationMonths, 0);
  assert.equal(resolveLiability(h).value, 200000);
  // y lo que se exporta después le da a Retiro ese mismo saldo
  const [f] = serializeLiabilities([h], { baseCurrency: 'EUR' });
  assert.equal(saldoEnRetiro(f, new Date()), 200000);
  // un plazo ausente (no escrito) sigue tomando el valor por defecto
  assert.equal(deserializeLiabilities([{ id: 'x', subcategory: 'mortgages', value: 1000 }])[0].durationMonths, 240);
});

test('un inmueble con números propios en Retiro cuenta igual aquí y vuelve con ellos', () => {
  const macro = { ...DEFAULT_MACRO_PARAMS, rentalOperatingCostsPct: 15, realEstateAppreciationPct: 2 };
  const filas = [
    { id: 'p1', name: 'Piso', category: 'real_estate', currency: 'EUR', value: 200000, monthlyRent: 1000, useType: 'rented', opexPct: 40, capitalReturnPct: 3.5, capitalReturnCoupled: false, cashReturnCoupled: true, owner: 'p1' },
    { id: 'p2', name: 'Otro', category: 'real_estate', currency: 'EUR', value: 200000, monthlyRent: 1000, useType: 'rented', opexPct: 15, owner: 'p1' },
    { id: 'p3', name: 'Garaje', category: 'real_estate', currency: 'EUR', value: 20000, monthlyRent: 0, useType: 'vacant', opexPct: 15, cashReturnPct: 4, cashReturnCoupled: false, owner: 'p1' }
  ];
  const [piso, otro, garaje] = deserializeAssets(filas, macro);
  assert.equal(piso.opexPct, 40);
  assert.equal(piso.capitalReturnPct, 3.5, 'la revalorización propia manda sobre la general');
  assert.ok(piso.cashReturnPct < otro.cashReturnPct, 'más gastos, menos rendimiento');
  assert.equal(otro.opexPct, undefined, 'el opex general no se guarda como propio');
  assert.equal(garaje.cashReturnPct, 4);
  const [a, b, c] = serializeAssets([piso, otro, garaje], { baseCurrency: 'EUR', macroParams: macro });
  assert.deepEqual([a.opexPct, a.capitalReturnPct, b.opexPct, c.cashReturnPct], [40, 3.5, 15, 4]);
  const [, subido] = serializeAssets([piso, otro], { baseCurrency: 'EUR', macroParams: { ...macro, rentalOperatingCostsPct: 20 } });
  assert.equal(subido.opexPct, 20, 'sin gastos propios sigue al parámetro');
});

test('el coste de adquisición viaja en euros aunque el activo esté en otra divisa', () => {
  const exchangeRates = { EUR: 1, PHP: 68 };
  const macroParams = DEFAULT_MACRO_PARAMS;
  const suelo = { id: 's', name: 'Suelo', subcategory: 'real_estate', currency: 'PHP', value: 6800000, monthlyRent: 0, useType: 'land' };
  const [sin, con] = serializeAssets([suelo, { ...suelo, id: 't', acquisitionCost: 3400000 }], { baseCurrency: 'EUR', macroParams, exchangeRates });
  assert.equal(sin.purchasePrice, 75000);
  assert.equal(con.purchasePrice, 50000);
  const [vuelta] = deserializeAssets([{ ...con, acquisitionCost: undefined }], macroParams, exchangeRates);
  assert.equal(vuelta.acquisitionCost, 3400000);
});

test('de Retiro se leen la comunidad y las dos declaraciones para el impuesto sobre el patrimonio', () => {
  const fichero = { hasPartner: true, childrenAges: [], assetsData: [], liabilitiesData: [], macro: { ccaa: 'catalunya' } };
  const m = parseImportPayload(fichero, {}).macroParams;
  assert.equal(m.wealthTaxRegion, 'cataluna');
  assert.equal(m.wealthTaxPayers, 2);
  const propio = parseImportPayload({ ...fichero, macro: { ccaa: 'madrid', wealthRegion: 'estatal', wealthPayers: 1 } }, {}).macroParams;
  assert.deepEqual([propio.wealthTaxRegion, propio.wealthTaxPayers], ['estatal', 1], 'lo escrito en Balance manda');
});

test('la rentabilidad escrita aquí es la que usa Retiro, y la de allí vuelve con su vínculo', () => {
  const macroParams = { ...DEFAULT_MACRO_PARAMS, stockGrowthPct: 6, refDividendYieldPct: 3 };
  const ctx = { baseCurrency: 'EUR', macroParams };
  const base = { currency: 'EUR', value: 1000 };
  const fondo = { ...base, id: 'f', name: 'ETF', subcategory: 'stocks', stockClass: 'growth', stockType: 'fund', cashReturnPct: 0, capitalReturnPct: 6.5 };
  const cuenta = { ...base, id: 'c', name: 'Cuenta', subcategory: 'cash', cashReturnPct: 0, capitalReturnPct: 0 };
  const bono = { ...base, id: 'b', name: 'Bono', subcategory: 'stocks', stockClass: 'bonds', stockType: 'fund', cashReturnPct: 4.2, capitalReturnPct: 0 };
  const [f, normal, c, b] = serializeAssets([fondo, { ...fondo, id: 'n', capitalReturnPct: 6 }, cuenta, bono], ctx);
  assert.equal(f.capitalReturnCoupled, false);
  assert.equal(normal.capitalReturnCoupled, true);
  assert.equal(c.cashReturnCoupled, false);
  assert.deepEqual([b.capitalReturnPct, b.capitalReturnCoupled], [4.2, false], 'el cupón va en el capital');

  const deRetiro = deserializeAssets([{ ...base, id: 'r', name: 'Cuenta', category: 'cash', cashReturnPct: 0 }], macroParams);
  assert.equal(serializeAssets(deRetiro, ctx)[0].cashReturnCoupled, true, 'sin marca, en Retiro es vinculado');
  const editado = alEditarActivo(deRetiro[0], { ...deRetiro[0], cashReturnPct: 2 });
  assert.equal(serializeAssets([editado], ctx)[0].cashReturnCoupled, false, 'cambiarla aquí la hace propia');
  const oro = { ...base, id: 'o', name: 'Oro', subcategory: 'stocks', stockClass: 'gold', stockType: 'fund', cashReturnPct: 0, capitalReturnPct: 5, capitalReturnCoupled: false };
  assert.equal(syncAssetRatesToMacro([oro], macroParams)[0].capitalReturnPct, 5, 'la propia no se pisa');
});

test('lo vinculado en Retiro entra con el valor general, no con el número que quedó guardado', () => {
  const act = (o) => ({ currency: 'EUR', value: 15000, cashReturnPct: 0, useReturnPct: 0, capitalReturnPct: 0, cashReturnCoupled: true, capitalReturnCoupled: true, ...o });
  const f = { hasPartner: false, childrenAges: [], liabilitiesData: [], macro: { cashYield: 0, bondYield: 4 }, assetsData: [
    act({ id: 'c', name: 'Cuenta', category: 'cash', cashReturnPct: 1.5 }),
    act({ id: 'd', name: 'Depósito', category: 'cash', cashReturnPct: 2.5, cashReturnCoupled: false }),
    act({ id: 'b', name: 'Bono', category: 'bonds', capitalReturnPct: 3 })] };
  const r = parseImportPayload(f, {});
  assert.deepEqual(r.assets.map(a => a.cashReturnPct), [0, 2.5, 4]);
  const vuelta = buildExportPayload({ ...r, expenses: {}, baseCurrency: 'EUR', exchangeRates: {} });
  assert.deepEqual(vuelta.assetsData.map(a => [a.cashReturnPct, a.capitalReturnPct]), [[0, 0], [2.5, 0], [0, 4]]);
  assert.deepEqual(vuelta.assetsData.map(a => a.cashReturnCoupled).slice(0, 2), [true, false]);
  // Si aquí se cambia el general y el bono se queda en su 4 %, deja de estar vinculado.
  const otro = buildExportPayload({ ...r, macroParams: { ...r.macroParams, bondYieldPct: 5 }, expenses: {}, baseCurrency: 'EUR', exchangeRates: {} });
  assert.deepEqual([otro.assetsData[2].capitalReturnPct, otro.assetsData[2].capitalReturnCoupled], [4, false]);
});

test('un piso alquilado sin renta escrita y con % propio conserva su alquiler', () => {
  const piso = { id: 'p', name: 'Piso', category: 'real_estate', currency: 'EUR', value: 200000, monthlyRent: 0, useType: 'rented', opexPct: 20, cashReturnPct: 4, cashReturnCoupled: false };
  const r = parseImportPayload({ hasPartner: false, childrenAges: [], assetsData: [piso], liabilitiesData: [], macro: { reOpex: 15 } }, {});
  assert.equal(r.assets[0].monthlyRent, 833.33); // 8.000 € netos al año con un 20 % de gastos
  const v = buildExportPayload({ ...r, expenses: {}, baseCurrency: 'EUR', exchangeRates: {} }).assetsData[0];
  assert.deepEqual([v.monthlyRent, v.opexPct], [833.33, 20]);
});

test('la comunidad: la que falta aquí es la estatal, y manda el último cambio en cualquiera de las dos', () => {
  const base = { ...DEFAULT_MACRO_PARAMS, wealthTaxRegion: 'madrid' };
  assert.equal(deserializeMacro({ ccaa: 'galicia' }, base).wealthTaxRegion, 'galicia');
  assert.equal(deserializeMacro({ ccaa: 'asturias' }, base).wealthTaxRegion, 'estatal');
  assert.equal(deserializeMacro({}, base).wealthTaxRegion, 'madrid');
  const viaje = (macro, region) => {
    const r = parseImportPayload({ hasPartner: false, childrenAges: [], assetsData: [], liabilitiesData: [], macro }, {});
    return buildExportPayload({ ...r, macroParams: { ...r.macroParams, ...(region ? { wealthTaxRegion: region } : {}) }, assets: [], liabilities: [], expenses: {}, baseCurrency: 'EUR', exchangeRates: {} }).macro;
  };
  const m = viaje({ ccaa: 'madrid' });
  assert.equal(deserializeMacro({ ...m, ccaa: 'catalunya' }).wealthTaxRegion, 'cataluna', 'cambiada en Retiro');
  assert.equal(viaje({ ccaa: 'madrid' }, 'cataluna').ccaa, 'catalunya', 'cambiada aquí');
  const estatal = viaje({ ccaa: 'madrid' }, 'estatal');
  assert.deepEqual([estatal.ccaa, deserializeMacro(estatal).wealthTaxRegion], ['madrid', 'estatal']);
});

test('una cuenta con una revalorización escondida entra sin ella', () => {
  const [caja] = deserializeAssets([{ id: 'c', name: 'Cuenta', category: 'cash', value: 1000, cashReturnPct: 1, cashReturnCoupled: false, capitalReturnPct: 6, useReturnPct: 2 }], {}, {}, 0);
  assert.deepEqual([caja.cashReturnPct, caja.capitalReturnPct, caja.useReturnPct], [1, 0, 0]);
});
