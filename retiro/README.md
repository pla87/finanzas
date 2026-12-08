# Simulador de Retiro FIRE

Simulador de jubilación y libertad financiera para España, en
**[pacolucena.com/retiro](https://pacolucena.com/retiro/)**. Proyecta el patrimonio año a año
hasta los 100 —impuestos, pensión pública, inmuebles, hipotecas y gastos familiares— y busca
la edad más temprana a la que el retiro es seguro: el patrimonio real no se encoge y nunca
falta dinero líquido.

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
derecho a pensión. Cuentan como renta pasiva para la edad FIRE sólo las vitalicias, netas del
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
