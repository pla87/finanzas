# Tipos de ITP y AJD por comunidad — auditoría

Qué tipos trae la calculadora, de dónde salen y qué falta por confirmar.

**Última revisión: septiembre de 2026.**

## Procedencia, y por qué importa

La primera versión de esta tabla salió **de memoria**, sin fuente. En la revisión de
septiembre de 2026 se contrastó contra agregadores fiscales (rankia, guiafiscal, hipotecas.me,
calculadoraitp y similares) a través de un buscador. **No se ha podido leer ningún boletín
oficial autonómico**: el entorno donde se construye esto sólo alcanza a GitHub y al buscador,
y la lectura directa de páginas está bloqueada.

Así que estas cifras son **mejores que las de partida pero no son una fuente fiscal**. Lo que
falta es contrastar cada una contra la Agencia Tributaria o Consejería de Hacienda de su
comunidad, y anotar aquí la fuente y la fecha.

## La tabla

`ITP` es el tipo general de vivienda usada. `AJD` es el de Actos Jurídicos Documentados, que
se paga en obra nueva junto al IVA del 10% (IGIC del 7% en Canarias).

| Comunidad | ITP | AJD | Cambió en la revisión | Confianza | Fuente oficial y fecha |
|---|---|---|---|---|---|
| Andalucía | 7 % | 1,2 % | — | corroborado | |
| Aragón | 8 % | 1,5 % | — | corroborado | |
| Asturias | 8 % | 1,2 % | — | **tramos** 8/9/10 | |
| Baleares | 8 % | 1,2 % | — | **tramos** 8/9/10/12/13 | |
| Canarias | 6,5 % | 0,75 % | — | corroborado (una búsqueda dijo 7 %) | |
| Cantabria | 9 % | 1,5 % | — | corroborado | |
| Castilla y León | 8 % | 1,5 % | — | corroborado (una búsqueda dijo 7 %) | |
| Castilla-La Mancha | 9 % | 1,5 % | — | corroborado | |
| Cataluña | 10 % | 1,5 % | — | **tramos** 10/11/12/13 | |
| Ceuta y Melilla | 6 % | 0,5 % | — | **sin corroborar** (obra nueva: IPSI, ver nota) | |
| Extremadura | 8 % | 1,5 % | — | corroborado | |
| Galicia | 8 % | 1,5 % | **9 → 8** | corroborado | |
| Madrid | 6 % | 0,75 % | — | corroborado | |
| Murcia | 7,75 % | 1,5 % | **8 → 7,75** | una sola fuente | |
| Navarra | 6 % | 0,5 % | — | corroborado | |
| País Vasco | 7 % | 0,5 % | — | ver nota | |
| La Rioja | 7 % | 1 % | — | corroborado | |
| Valencia | 9 % | 1,5 % | **10 → 9** | corroborado, cambio de junio de 2026 | |

### Notas

**Comunidades con escala por tramos.** Cuatro no tienen un tipo único sino tramos por valor.
La tabla trae el del primer tramo, que es el que aplica a un piso corriente, y la herramienta
avisa al elegirlas. Los cortes que se encontraron:

- **Baleares** — 8 % hasta 400.000 €, 9 % hasta 600.000, 10 % hasta 1.000.000, 12 % hasta
  2.000.000 y 13 % por encima.
- **Cataluña** — 10 % hasta 600.000 €, 11 % hasta 900.000, 12 % hasta 1.500.000 y 13 % por
  encima. Cambió con el Decreto ley 5/2025, que además metió un recargo para grandes tenedores
  que la herramienta no recoge.
- **Valencia** — 9 % general y 11 % por encima de 1.000.000 €. La bajada del 10 % al 9 % entró
  el 1 de junio de 2026.
- **Asturias** — tramos del 8 %, 9 % y 10 %; no se han podido confirmar los cortes.

**País Vasco.** El 4 % que aparece en muchas tablas es el tipo reducido de **vivienda
habitual**. Un piso comprado para alquilar no es vivienda habitual del comprador, así que lo
que aplica es el general del 7 %, que es el que trae la tabla. Conviene confirmarlo.
El AJD de la obra nueva es el 0,5 % en los tres territorios (Bizkaia art. 44 NF 1/2011,
Gipuzkoa art. 29, Álava art. 56 NF 11/2003; lo recoge la guía de fiscalidad de la vivienda de
euskadi.eus). La tabla traía un 0 % hasta noviembre de 2026.

**Castilla-La Mancha.** AJD general del 1,5 % (Ley 3/2016); el 0,75 % que aparece en algunas
tablas es el reducido de vivienda habitual de jóvenes y familias numerosas, que no aplica a un
piso para alquilar.

**Ceuta y Melilla: obra nueva con IPSI, no con IVA (revisión de diciembre de 2026).**
En las dos ciudades no rige el IVA sino el IPSI (Ley 8/1991), con una ordenanza propia. La
herramienta sugiere para su obra nueva lo mismo que para cualquier comunidad de IVA (10 % + AJD
0,5 %), que **no es correcto**, pero no se ha cambiado el valor porque no se pudo confirmar contra
una fuente oficial vigente para las dos ciudades. Lo que sí se leyó:

- **Ceuta.** La Ordenanza fiscal del IPSI (texto consolidado de mayo de 2018, descargado de
  tributosceuta.org) fija en su art. 33.Tres el **4 %** para la construcción y primera transmisión
  de inmuebles y la ejecución de obra inmobiliaria, y el 2 % para la vivienda de protección oficial
  de régimen especial o promoción pública. La prensa local (El Faro de Ceuta, 25 de abril de 2025)
  cuenta que se aprobó bajar al **0,5 %** la primera transmisión de inmuebles destinados a vivienda
  nueva; **no se pudo abrir el BOCCE ni la página del Gobierno de Ceuta** (devolvió 503), así que
  ese 0,5 % no está confirmado con texto oficial.
- **Melilla.** La página oficial del Gobierno de Melilla sobre compraventa de inmuebles
  (melilla.es, actualizada el 28 de enero de 2026) da el **4 %** para la entrega de bienes
  inmuebles y el 0,5 % solo para la primera transmisión de VPO; la obra contratada entre promotor y
  contratista para viviendas va al 0,5 % y la construcción general al 10 %.
- **AJD.** No se pudo confirmar si la escritura de obra nueva sujeta a IPSI paga además el AJD
  estatal del 0,5 %, así que el 0,5 % de la tabla queda sin contrastar.

Mientras no se confirme, el tooltip de «Obra nueva» avisa de que el tipo sugerido usa el IVA y
conviene revisarlo; el campo es editable.

**Tipos reducidos que la herramienta no recoge.** Casi todas las comunidades tienen tipos
rebajados (entre 2 y 4 puntos) para menores de 35 años, familia numerosa, personas con
discapacidad, VPO o zonas despobladas, cada una con sus requisitos. Meterlos sería un pozo sin
fondo; el campo tiene candado para que quien tenga derecho a uno ponga el suyo.

## Cómo actualizar esto

1. Confirmar cada fila contra la web de la Agencia Tributaria o Consejería de Hacienda de su
   comunidad, y rellenar la columna de fuente y fecha.
2. Llevar los cambios a la constante `CCAA` de `index.html`, que es la única copia de estos
   datos en el código.
3. Actualizar la fecha de esta página y la del aviso que sale en la pestaña de Parámetros
   (clave `avisoImpuestos` del diccionario de textos).
