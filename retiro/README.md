# Simulador de Retiro FIRE

Simulador de jubilación y libertad financiera para España, en
**[pacolucena.com/retiro](https://pacolucena.com/retiro/)**. Proyecta el patrimonio año a año
hasta que el miembro más joven del hogar cumple 100 años —impuestos, pensión pública, inmuebles, hipotecas y gastos familiares— y busca
la edad más temprana a la que el retiro es seguro: el dinero llega hasta el final en al menos el
90 % de 300 futuros con años buenos y malos de bolsa.

Es gratuito y no tiene servidor: todo se calcula en el navegador y los datos no salen de él.
Comparte el formato del fichero de copia con
[pacolucena.com/balance](https://pacolucena.com/balance/). El tamaño del hogar viaja como
`familyMembers` (1 + pareja + hijos), además de `hasPartner` y `childrenAges`: un fichero que
trae solo el número (el de Balance) ajusta el hogar a él, y si el detalle no cuadra con el número
manda el número.

## El fichero de copia: otras pensiones

Además de lo anterior, el fichero lleva `otherPensions`, la lista de pensiones y rentas que no son
la de jubilación (orfandad, viudedad, incapacidad, alimentos, renta vitalicia...). **El formato es
idéntico en Balance**, con exactamente estos nombres:

```
otherPensions: [{ id, name, type, owner, amount, period, payments, startYear, years, indexation, indexPct, taxable }]
```

| Campo | Valores |
| --- | --- |
| `type` | `orfandad` · `viudedad` · `incapacidad` · `alimentos` · `renta` · `otra` |
| `owner` | `p1` · `p2` (quién la cobra; tributa en su IRPF) |
| `amount`, `period` | importe >= 0; `monthly` o `annual` |
| `payments` | `12` o `14` (sólo si es mensual) |
| `startYear` | año en que empieza (puede ser futuro) |
| `years` | entero >= 1, o `null` = vitalicia (hasta el final de la proyección) |
| `indexation`, `indexPct` | `none` · `cpi` (el IPC del plan) · `fixed` con `indexPct` (% anual, admite negativo) |
| `taxable` | `true` (por defecto): tributa como rendimiento del trabajo; `false` = exenta |

Las dos herramientas exportan la clave siempre, aunque vacía. Al importar, `[]` vacía las pensiones; un fichero sin la clave no toca las que haya. `amount` es el importe BRUTO y `taxable` dice si tributa: con `true` el bruto entra en el IRPF del titular, con `false` llega entero. Al importar se recorta todo: importe >= 0, `years`
entero >= 1 o `null`, `payments` 12 o 14, enumerados desconocidos al valor por defecto, ids
saneados y sin repetir. Sin pareja, las de `p2` no cuentan. El importe es el del año de inicio
(o el de hoy si ya empezó) y desde ahí sigue su indexación; el año en curso se prorratea.
Tributan en la base general con el resto del trabajo (arts. 19 y 20 incluidos), no cotizan ni dan
derecho a pensión. Cuentan como renta pasiva para la edad FIRE sólo las vitalicias, netas (como el alquiler) del
IRPF que generan; las temporales no. En Monte Carlo y Robustez son deterministas, como la pública.

## El fichero: lo que Retiro no conoce

Lo que el fichero trae y Retiro no usa (claves de `macro` de Balance como `wealthRegion`, `fireMultiple`,
`marginalTax`…, gastos familiares como `education` y claves de nivel superior desconocidas) se conserva y se
reexporta tal cual, también por el autoguardado; lo propio de Retiro manda sobre lo ajeno. Otros detalles
del formato compartido: un fichero sin `chattelEvents` (o sin `rent_imputed`) conserva lo que Retiro tenía;
`rent_imputed` es el alquiler que se paga si no hay vivienda habitual en propiedad y, si el fichero no lo
trae, se avisa de que se revise; `propertyInflation` distinta de `inflation` sin `propertyInflationCoupled`
se lee como desacoplada; un hogar de más de 7 personas se recorta aquí pero se reexporta con su tamaño
original mientras no se cambie el hogar; y `otherPensions` admite 50 por fichero, como en Balance.

## La edad de jubilación legal y la pensión pública

Parámetros lleva «Edad de jubilación legal» (entero de 63 a 70, 67 por defecto; con 38 años y 6 meses
cotizados la ordinaria es 65, art. 205 LGSS; es orientativo y común a los dos participantes). Viaja
en el fichero como `macro.legalPensionAge`; **un fichero sin la clave vale 67** (los de Balance y los
antiguos). La pensión pública empieza el año en que se cumplen las dos condiciones: edad >= la legal
Y retirado (edad >= su edad de retiro). Retirarse antes no la adelanta; retirarse después la cobra al
retirarse, con el complemento por demora del 4 % por cada año completo trabajado después de la edad
legal (art. 210.2 LGSS: 4 % fijo por «cada año completo cotizado», RD 371/2023 art. 2; el RD excluye los
periodos sin trabajo efectivo, así que sólo suman los años con una etapa de cuenta ajena o autónomo, no los
de hueco ni de paro), sobre la pensión calculada y **topado a la pensión máxima** (la ley deja
cobrar el exceso sobre el tope como cantidad aparte; aquí se topa, que es lo prudente). Los años
trabajados después de la edad legal cuentan para los años cotizados y la base reguladora. No es la
edad de rescate de los planes y seguros de jubilación, que sigue siendo `LEGAL_PENSION_AGE` (67).

## Retiro seguro

`safeAgesComputeAll` prueba cada edad en los mismos 300 futuros del sorteo de Robustez (misma
semilla, misma volatilidad) y se queda con la primera que aguanta en el porcentaje pedido en
Parámetros: 85, 90 o 95, en el fichero como `macro.safeSuccess` (sin la clave, 90). Corre en un Worker
después de cada recálculo, porque cuesta segundos. Que el patrimonio real baje tras el retiro es un
aviso y no cambia la edad. La indemnización y el paro cuentan o no según cómo acabe cada empleo en su
ficha.

## Horizonte, mayores de 70 y valores imposibles

- **Horizonte.** La proyección llega hasta que el **más joven** del hogar cumple 100 años (antes, hasta que
  lo cumplía el mayor, y una pareja de 40 y 75 años perdía 35 años de la vida del joven). El mayor sigue
  cobrando su pensión y con sus gastos pasados los 100. Un único `simulationYears()` fija el número de
  años para los dos motores, el Monte Carlo, Robustez, las tablas y el selector de año de los eventos.
- **Más de 70 años.** Quien ya tiene más de 70 se trata como ya jubilado/a: su deslizador de retiro queda
  fijado (en la edad anterior a la actual) y la pestaña Robustez no compara edades de retiro que ya no
  existen. Importar un plan nunca queda a medias por un fallo al pintar: la sincronización de la
  interfaz va protegida paso a paso.
- **Rangos.** Como en Balance, los importes no admiten negativos y los porcentajes sí donde tienen sentido.
  Al importar, `sanearEstado()` corrige todo lo que esté fuera de rango y `applyStateObject` devuelve
  UN solo aviso en castellano con la lista; al teclear, un escuchador en captura corrige el campo al salir
  de él con el `min`/`max` del propio `<input>`. Los límites están en `MACRO_RANGOS` (parámetros) y en
  `sanearEstado` (carreras, gastos, activos, deudas, eventos). Los deslizadores de Parámetros se han
  ensanchado para caber lo que Balance produce: inflación −2..15 %, bolsa 0..20 %, liquidez 0..10 %,
  renta fija 0..20 %, vivienda y alquileres −5..15 %. La aportación anual a planes de pensiones se limita
  a 1.500 € (límite individual legal) y el dividendo no puede superar al crecimiento de la bolsa.

## Fiscalidad: lo que modela y lo que no

- **Cada cónyuge declara por separado**: alquileres e intereses de la caja se asignan por titular
  (`owner`: p1, p2 o conjunto 50/50) y la venta de un inmueble tributa por titular, apilada sobre el
  resto del ahorro del año.
- **El primer año, truncado** a los meses que quedan, se declara anualizado y la cuota se prorratea
  (`irpfAnioFraccionado`): los mínimos y las reducciones de la ley son anuales. Un año de calendario
  real con trabajo parcial (el del retiro, el del final de una etapa) NO se anualiza: ahí esa renta es
  la que de verdad se declara.
- **Autónomos**: rendimiento de actividad económica en estimación directa simplificada. Neto = ingresos
  − gastos − cuota de autónomos − 5 % de difícil justificación (máx. 2.000 €, art. 30.2.4.ª LIRPF y art. 30
  RIRPF), y la reducción del art. 32.2.3.º LIRPF cuando las rentas son < 12.000 €. No lleva las reducciones
  del trabajo por cuenta ajena (arts. 19 y 20). **No se aplica** la reducción del art. 32.2.1.º (2.000 € +
  6.498 €, para quien trabaja para un solo cliente): depende de requisitos que el simulador no conoce.
  La cuota es la mínima del tramo de 2027 que toca por lo que gana, sin tarifa plana, y la pensión se calcula
  con esa misma base (`baseAutonomo`).
- **Navarra y País Vasco**: su escala general y del ahorro, su rebaja por trabajar y sus deducciones en cuota
  (personal, hijos y, en Navarra, edad y rentas bajas), con cifras de 2027. **No están** la deducción por edad
  del País Vasco, las de alquiler y vivienda, ni sus reglas propias para alquileres; su impuesto sobre el
  patrimonio se aproxima con el estatal. Para los tres territorios vascos se usan las cifras comunes.
  Los alquileres van con la reducción y los gastos del régimen común, que en los forales son otros.
- **Escalas autonómicas** puestas al día el 2-ene-2027 con lo aprobado para 2026 y 2027. El medio punto menos
  que Madrid tiene anunciado no consta publicado a esa fecha y no se aplica.
- **Sueldos bajos**: deducción de la disp. adicional 61.ª LIRPF con las cifras de 2027 (`deduccionSueldoBajo`).
- **Complemento a mínimos** de la pensión pública (`complementoMinimos`): la mínima, el límite de rentas y el tope
  de 2027. De las ventas y los rescates mira los del año anterior, porque los del mismo año dependen de él.
  Viudedad, orfandad e incapacidad no cuentan como rentas: se suman a la jubilación, tanto para la mínima como para
  la máxima (`parteBajoElTope`).
- **Ceuta y Melilla**: escala del art. 65 y deducción del 60 % de la cuota por la parte de la base que es
  trabajo o actividad (art. 68.4 LIRPF). No se aplica al ahorro.
- Asturias (Ley 3/2025) y Canarias (Ley 11/2026): sus escalas son las de la tabla. Asturias fija además su propio mínimo del contribuyente (6.105 €) que no se modela: se usa
  el estatal (5.550 €) para todas.

## Desarrollo

Es un único `index.html` con el CSS y el JavaScript en línea.

```bash
npm install
npm run dev          # desarrollo
npm run css          # recompilar tailwind.css si usas clases nuevas
npm test             # las suites de tests/suites, con Playwright (unos 10 minutos)
npm run test:quick   # sin los dos barridos largos
npm run build        # compilar a dist/, que es lo que publica Cloudflare Pages
```

## El manual

El manual de uso se vende en Amazon:
[Simulador de Retiro FIRE — Manual de uso](https://www.amazon.es/dp/B0HN6R5628). Su texto no
está en este repo.
