# Испанский

## Вариант и источники

**Вариант: испанский Испании** (es-ES), один на весь Путь. Причины:

- Тест уровня в продукте написан так: `Mis padres viven en Madrid`, `frigorífico`, `se ha aplazado`. Интерфейс `es.json` тоже:
  `ordenador`, `móvil`, `tú`.
- Plan curricular Института Сервантеса, самое полное открытое описание уровней, берёт за основу эту норму и отдельно
  помечает Америку.
- Из испанского Испании проще узнать остальные варианты, чем наоборот: в нём на одно лицо больше (`vosotros`).

Формы Америки называем рядом и правильными считаем всегда: `ustedes` вместо `vosotros`, `vos tenés`, `hoy llegué tarde` вместо
`hoy he llegado tarde`, `carro`, `celular`. Из двух форм `-ra` и `-se` сами говорим `-ra`, вторую узнаём.

**Где продукт расходится с этим выбором:**

- `language-traits.ts` просит модель назвать регион, но не закрепляет Испанию: в одном уроке могут встретиться `coche` и `carro`.
- Голос озвучки один на все языки, регион ему не задан. Звук `z` в `cena` может прозвучать по-американски.
- Каналы видео вперемешку: Испания (Ibai, El Hormiguero, QuantumFracture) и Америка (Luisito Comunica, Alex Tienda). Для слуха это
  полезно, но урок должен говорить, откуда речь.
- В тесте есть одна строка `Yo soy de México`. Правилу она не мешает.

| Имя | Что это | Прочитано |
|---|---|---|
| PCIC G | Plan curricular del Instituto Cervantes, «Gramática. Inventario», `https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/02_gramatica_inventario_a1-a2.htm`, далее `…_b1-b2.htm`, `…_c1-c2.htm`; число — раздел | A1–B2 и столбец C1 целиком, C2 выборочно |
| PCIC T | Там же, «Tácticas y estrategias pragmáticas. Inventario», `…/06_tacticas_pragmaticas_inventario_a1-a2.htm`, `…_b1-b2.htm`, `…_c1-c2.htm` | разделы 1.2, 1.4–1.8, 2.1–2.5, 3.1 для B2 и C1, остальное выборочно |
| Память | Общее знание языка без открытого источника | всегда «проверить» |

**Не прочитано.** Сайт RAE (Nueva gramática, DPD) закрыт для автоматического чтения, ответ 403; обходить не стали. Поэтому
**ни одно правило не сверено с академической грамматикой**: PCIC даёт форму, пример и уровень, но не разбор правила. Сверка с
DPD и Nueva gramática — первая работа перед уроками. Списки функций и жанров PCIC тоже не открыты.

**Что значит «сверено».** Форма и её употребление найдены в названном разделе. Если там только часть названия темы, стоит
«проверить». Уровень темы задаёт её место на Пути; где он расходится с PCIC, сказано в следующем разделе.

## Как устроен порядок

1. **`ser`, `estar`, `hay` не одна тема, а четыре нужды.** Кто я (`ser`), что есть и где оно (`hay`, `estar`), каков человек и что с
   ним сейчас, где сам глагол меняет смысл (`es listo`, `está listo`). Они стоят далеко друг от друга, чтобы не слиться в одно правило.
2. **Прошедшие идут от дела.** В A1 четыре нужные формы (`comí`, `fui`, `estuve`, `hice`): умение A1.4.4 просит рассказать о
   вчерашнем. PCIC ставит все прошедшие в A2, это наше отступление. Дальше `ya he comido`, потом весь `indefinido`, потом
   `antes vivía`, и только затем выбор между ними. `Había comido` ждёт B1.
3. **`Vosotros` с первого урока,** потому что без него не понять ни семью, ни друзей в Испании. `Ustedes` в Америке называем там же.
4. **Местоимения по одному:** `me gusta` → `lo compro` → `le doy` → `se lo doy` → `se me ha olvidado` → `no te me enfades`. Сначала
   `me gusta` как целое, без слова «дополнение».
5. **`Subjuntivo` учим по смыслу, а не таблицей.** B1: чего хочу от другого, как оцениваю, в чём сомневаюсь, что ещё не наступило,
   для чего. B2: неизвестный предмет, уступка, условие, прошедшие формы. C1: отрицание причины, выбор ради оттенка.
6. **Будущее начинаем с `voy a`,** оно и чаще. `Llegaremos` приходит в B1 вместе с догадкой (`estará en casa`): в живой речи это
   одно из главных его дел.
7. **Повеление разделено:** понять `siga`, `gire` (A1), попросить и посоветовать `pon`, `tome` (A2), запретить `no lo hagas` (B1). В A2
   запрет передаём через `no se puede` и `no tienes que`. Одно `no tome` в указаниях врача даём готовым.
8. **Раньше, чем в PCIC,** стоят `voy a`, `me duele`, повеление и частые неправильные глаголы (там A2, у нас A1), `se puede` (там B1, у нас
   A2), `cuanto más…, más…` (там C2, у нас B2), несобственно-прямая речь (там C2, у нас C1). Причина одна: так просит умение.
   `Si pudiera…` в B1 не учим; нужду B1.4.6 закрывает `me gustaría`.
9. **Слово и правило вместе.** `Se tarda una hora`, `me da pena que`, `llevo dos años viviendo` стоят как темы: у них своё устройство, и
   перевод слово в слово даёт не то.
10. **Форма стоит там, где её и правда говорят или пишут.** `Fue reformado` ждёт C1 (в PCIC это B2): в объявлении о жилье и в правилах оно
    на месте, а в инструкции гостю нужны `se` и `tú`. `Terminada la reunión` остаётся для лекции и плотного текста, не для устного рассказа.
11. **Сознательно не вошли:** угроза `como me falles` как своя речь; полная таблица `vos`; формы на `-se` как отдельная тема; `leísmo` и `laísmo` кроме одной пометки; `hube comido`;
    список родов по окончаниям; ударение и письменный знак (место им в уроках звука и письма); `cantare`, `hubiere` кроме узнавания в договоре.

## Темы

| id | Название · форма | Уровень | Уроков | Нужно раньше | Путают с | Источник | Статус |
|---|---|---|---|---|---|---|---|
| es.verb.ser | Soy Ana, soy de Madrid · ser: кто и откуда | A1 | 2 | — | es.verb.estar-place | PCIC G 12.1 A1 | сверено |
| es.pron.tu-usted | ¿Y tú? ¿Y usted? · tú, usted, vosotros, ustedes и когда их опускают | A1 | 1 | es.verb.ser | — | PCIC G 7.1 A1 | сверено |
| es.ask.words | ¿Quién es? ¿Dónde vives? ¿Cuánto cuesta? · вопрос со словом и без него | A1 | 3 | es.verb.ser | es.ask.cual | PCIC G 7.3 A1 | сверено |
| es.verb.pres-reg | Vivo, trabajo, aprendo · настоящее: правильные глаголы | A1 | 2 | es.verb.ser | es.verb.pres-irr | PCIC G 9.1 A1 | сверено |
| es.phrase.no | No, no hablo chino · отрицание перед глаголом | A1 | 1 | es.verb.pres-reg | es.phrase.nunca | PCIC T 1.7 A1 | сверено |
| es.noun.gender-num | El profesor, la profesora, los libros · род и число | A1 | 2 | es.verb.ser | es.adj.agree | PCIC G 1.2, 1.3 A1 | сверено |
| es.num.cardinal | Seis, veintidós, cien · числа в номере и адресе | A1 | 1 | — | — | PCIC G 6.1 A1 | сверено |
| es.verb.tener | Tengo un hermano, tengo treinta años · tener: семья и возраст | A1 | 2 | es.num.cardinal | es.verb.ser | Память | проверить |
| es.det.poss | Mi hermano, nuestra casa, el piso de Ana · чей | A1 | 2 | es.noun.gender-num | es.pron.od | PCIC G 5 A1 | сверено |
| es.det.demonstr | Este, ese, aquel; ¿qué es esto? · показать вещь | A1 | 1 | es.noun.gender-num | es.pron.lo-neutro | PCIC G 4 A1 | сверено |
| es.adj.agree | Una mesa grande y blanca · прилагательное после имени и в его роде | A1 | 1 | es.noun.gender-num | es.adj.position | PCIC G 2.2 A1 | сверено |
| es.verb.hay | Hay una mesa, no hay ascensor · что есть и чего нет | A1 | 1 | es.noun.gender-num | es.verb.estar-place | PCIC G 12.1 A1 | сверено |
| es.verb.estar-place | El banco está al lado del parque · estar: где это | A1 | 2 | es.verb.hay | es.verb.hay, es.verb.ser | PCIC G 12.1 A1 | сверено |
| es.art.un-el | Un café… el café · впервые и снова; al, del | A1 | 2 | es.verb.hay | es.art.el-azul | PCIC G 3.1, 3.2 A1 | сверено |
| es.verb.gustar | Me gusta el mar, me duelen los pies · gustar и doler | A1 | 2 | es.art.un-el | es.pron.oi | PCIC G 7.1 A1, 12.1 A2 | сверено |
| es.verb.inf | Me gusta leer, sé nadar, quiero dormir · глагол и инфинитив | A1 | 2 | es.verb.gustar | es.verb.subj-form | Память | проверить |
| es.verb.pres-irr | Quiero, puedo, pido, hago, salgo · настоящее: частые неправильные | A1 | 2 | es.verb.pres-reg | es.verb.pres-reg | PCIC G 9.1 A1, A2 | сверено |
| es.prep.con-sin | Con leche, sin azúcar, para mí · con, sin, para | A1 | 1 | es.art.un-el | es.prep.para | Память | проверить |
| es.det.quantity | Un kilo de tomates, mucho pan, pocas fresas · сколько | A1 | 2 | es.noun.gender-num | es.adv.degree | Память | проверить |
| es.verb.imp-dir | Siga recto, gire a la derecha · понять указание | A1 | 1 | es.verb.estar-place | es.verb.imp | PCIC G 9.3 A2 | сверено |
| es.verb.ir | Voy al centro, salgo de casa · ir a, venir de, de… a… | A1 | 2 | es.art.un-el | es.verb.ir-a | Память | проверить |
| es.num.time | Son las tres, el lunes, el 5 de mayo · час, день, дата | A1 | 2 | es.num.cardinal | es.adv.time-point | Память | проверить |
| es.adv.freq | Siempre, a veces, los lunes, tres veces al día · как часто | A1 | 2 | es.verb.pres-reg | es.adv.hace | Память | проверить |
| es.verb.reflex | Me levanto, te duchas · местоимение при глаголе | A1 | 1 | es.verb.pres-irr | es.verb.gustar | PCIC G 7.1 A1 | сверено |
| es.phrase.ask-do | ¿Quedamos? ¿Me ayudas? · предложить и попросить вопросом | A1 | 2 | es.verb.pres-irr | es.verb.imp | PCIC T 1.6 A2 | сверено |
| es.verb.tener-que | Tengo que irme, hay que esperar · надо | A1 | 2 | es.verb.inf | es.verb.tener | PCIC G 12.1 A2 | сверено |
| es.verb.indef-first | Comí, fui, estuve, hice · первые формы вчерашнего | A1 | 2 | es.verb.ir | es.verb.perf | PCIC G 9.1 A2 | сверено |
| es.verb.ir-a | Voy a llamar, va a llover · что собираюсь и что будет | A2 | 2 | es.verb.ir, es.verb.inf | es.verb.fut | PCIC G 12.1 A2 | сверено |
| es.adv.time-point | Mañana, dentro de dos días, del 3 al 5 · когда и на какой срок | A2 | 2 | es.num.time | es.adv.hace | PCIC G 8.2 B1 | проверить |
| es.verb.weather | Hace frío, llueve, está nublado · погода | A2 | 1 | es.verb.estar-place | es.verb.hay | PCIC G 12.1 A2 | сверено |
| es.verb.estar-ger | Está lloviendo ahora · estar и -ndo | A2 | 2 | es.verb.estar-place, es.verb.pres-irr | es.verb.pres-reg | PCIC G 9.4 A2 | сверено |
| es.conn.porque | Porque, es que, por eso, así que · причина и решение | A2 | 2 | es.verb.pres-irr | es.conn.como-porque | PCIC G 15.3 A1, A2 | сверено |
| es.adj.compar | Más barato que, tan cómodo como, el mejor · сравнить | A2 | 3 | es.adj.agree | es.adj.compar-b2 | PCIC G 2.5 A2, B1 | сверено |
| es.pron.od | Lo compro, a Ana la conozco · lo, la, los, las и a перед человеком | A2 | 2 | es.art.un-el | es.pron.oi | PCIC G 7.1, 12.2 A2 | сверено |
| es.art.el-azul | El azul, el de rayas, esta no · который из них | A2 | 1 | es.adj.agree, es.det.demonstr | es.pron.od | PCIC G 7.1 A2, 2.6 B1 | сверено |
| es.pron.oi | Le regalo un libro a Ana · me, te, le, les; a mí, conmigo | A2 | 1 | es.pron.od | es.pron.od, es.verb.gustar | PCIC G 7.1 A2 | сверено |
| es.verb.perf | Ya he comido, todavía no ha llegado · he, has и причастие | A2 | 2 | es.verb.pres-irr | es.verb.indef | PCIC G 9.1 A2 | сверено |
| es.verb.imp | Pon la mesa, tome esta pastilla · попросить, указать, велеть | A2 | 3 | es.verb.pres-irr | es.verb.imp-neg | PCIC G 9.3 A2 | сверено |
| es.prep.route | Por el puente, hasta la plaza · por, hasta, hacia, después de | A2 | 1 | es.verb.ir | es.prep.por-para | Память | проверить |
| es.num.ordinal | La segunda calle, el tercer piso · который по счёту | A2 | 1 | es.noun.gender-num | es.num.cardinal | PCIC G 6.1 A1, A2 | сверено |
| es.adv.duration | Se tarda una hora, viví allí diez años · сколько длится | A2 | 2 | es.num.time | es.adv.hace | Память | проверить |
| es.phrase.permission | ¿Puedo…? ¿Podría darme…? · попросить разрешения и помощи | A2 | 1 | es.phrase.ask-do | es.verb.cond | PCIC T 1.3 A2, G 9.1 B1 | сверено |
| es.verb.se-impers | Se puede pagar aquí, no se puede fumar · можно и нельзя | A2 | 2 | es.verb.inf | es.verb.reflex | PCIC G 7.1 B1 | проверить |
| es.verb.indef | Llegamos, vinieron, tuve, dijo · законченное: все лица и частые неправильные | A2 | 2 | es.verb.indef-first | es.verb.perf | PCIC G 9.1 A2, B1 | сверено |
| es.verb.describe | Es alto, lleva gafas, se parece a su madre · как выглядит человек | A2 | 2 | es.verb.tener, es.adj.agree | es.verb.ser-estar | Память | проверить |
| es.verb.ser-estar | Es tranquila, está cansada · какой он и что с ним | A2 | 2 | es.verb.estar-place, es.adj.agree | es.verb.ser-estar-b2 | PCIC G 12.1 A2 | сверено |
| es.adv.hace | Hace diez años, desde hace tres días · когда это было и с каких пор | A2 | 2 | es.verb.indef | es.adv.duration | PCIC G 15.3 A2 | сверено |
| es.verb.imperf | Vivíamos cerca, jugaba siempre · как было раньше | A2 | 1 | es.verb.indef | es.verb.indef | PCIC G 9.1 A2 | сверено |
| es.adv.degree | Muy caro, me duele mucho, demasiado lejos · насколько | A2 | 2 | es.det.quantity | es.det.quantity | PCIC G 6.1, 8.7 A2 | сверено |
| es.conn.time | Cuando, antes de comer, después de salir · что раньше, что потом | A2 | 3 | es.verb.inf | es.conn.subj-time | PCIC G 15.3 A2 | сверено |
| es.phrase.react | ¡Qué bien! ¡Que te mejores! A mí también · отозваться и пожелать | A2 | 2 | es.verb.gustar | es.verb.subj-wish | PCIC G 7.4 A2, T 1.2 A1 | проверить |
| es.adv.how | Rápidamente, por teléfono, con cuidado · как и чем делаю | A2 | 1 | es.adj.agree | es.adj.agree | PCIC G 8.1 A2 | сверено |
| es.conn.rel-que | El piso que está cerca del parque · que после имени | A2 | 1 | es.art.un-el | es.conn.rel-donde | PCIC G 15.2 A1 | сверено |
| es.prep.para | Para abrir una cuenta, para el viernes · зачем и к какому сроку | A2 | 2 | es.verb.inf | es.prep.por-para | PCIC G 15.3 A1 | проверить |
| es.pron.se-lo | ¿Me lo arregla? Se lo doy · два местоимения вместе | A2 | 2 | es.pron.od, es.pron.oi | es.verb.se-impers | PCIC G 7.1 A2 | сверено |
| es.verb.imperf-indef | Dormía cuando sonó el teléfono · что шло и что случилось | A2 | 2 | es.verb.imperf, es.verb.indef | es.verb.perf-indef | PCIC G 9.1 B1 | сверено |
| es.verb.perf-indef | He estado en Roma; fui en mayo · опыт и точное время | B1 | 2 | es.verb.perf, es.verb.indef | es.verb.imperf-indef | PCIC G 9.1 B1 | сверено |
| es.phrase.nunca | No conozco a nadie, nunca he ido · двойное отрицание; algún, ningún | B1 | 1 | es.phrase.no, es.verb.perf | es.phrase.no | PCIC G 6.1 B1, T 1.7 B1 | сверено |
| es.verb.peri | Solía ir, he dejado de fumar, sigo estudiando · привычка, конец, продолжение | B1 | 3 | es.verb.imperf, es.verb.estar-ger | es.verb.imperf | PCIC G 12.1 B1 | сверено |
| es.adv.cada-vez | Cada vez más caro, poco a poco · постепенная перемена | B1 | 1 | es.adj.compar | es.adj.compar-b2 | Память | проверить |
| es.verb.pluscuam | Ya se había ido, como habíamos quedado · что было ещё раньше | B1 | 2 | es.verb.perf, es.verb.imperf | es.verb.imperf-indef | PCIC G 9.1 B1 | сверено |
| es.conn.como-porque | Como llovía, no salimos · причина впереди и сзади | B1 | 2 | es.conn.porque | es.conn.causa | PCIC G 15.3 B1 | сверено |
| es.conn.rel-donde | El pueblo donde nací, lo que pasa · donde, quien, lo que | B1 | 1 | es.conn.rel-que | es.conn.rel-prep | PCIC G 7.2, 15.2 B1 | сверено |
| es.phrase.parecer | Me pareció lenta, me parece que sí · впечатление и мнение | B1 | 2 | es.verb.gustar, es.verb.indef | es.verb.describe | PCIC T 3.1 B1 | сверено |
| es.verb.se-pasiva | Se celebran fiestas, han cerrado la calle · когда неважно, кто | B1 | 3 | es.verb.se-impers | es.verb.pasiva-ser | PCIC G 7.1 B1 | проверить |
| es.prep.por-para | Lo hago por ti, es para ti · por и para | B1 | 3 | es.prep.para, es.prep.route | es.prep.para | PCIC G 15.3 B1 | сверено |
| es.phrase.es-mejor | Es mejor llamar antes, no hace falta · как принято и как не стоит | B1 | 1 | es.verb.inf | es.verb.subj-eval | Память | проверить |
| es.conn.indirecto | Dice que viene, dijo que tenía prisa, pregunta si · чужие слова | B1 | 3 | es.verb.imperf | es.conn.indirecto-past | PCIC G 15.1 B1, 9.1 B1 | сверено |
| es.verb.subj-form | Quiero que vengas, dice que le llames · subjuntivo: чего хочу от другого | B1 | 3 | es.verb.pres-irr, es.verb.imp | es.verb.inf | PCIC G 9.2 B1 | сверено |
| es.verb.fut | Llegaremos tarde; estará en casa · будущее и догадка | B1 | 3 | es.verb.ir-a | es.verb.ir-a, es.verb.cond | PCIC G 9.1 B1, T 2.5 B1 | сверено |
| es.ask.indirect | ¿Sabe si hay tren? No sé cuándo sale · вопрос внутри фразы | B1 | 2 | es.ask.words | es.conn.indirecto | PCIC G 15.1 B1 | сверено |
| es.verb.llevar-ger | Llevo tres días esperando · как давно длится | B1 | 1 | es.adv.hace, es.verb.estar-ger | es.adv.hace | Память | проверить |
| es.verb.estar-part | Está roto, viene sin firmar, falta un tornillo · в каком состоянии вещь | B1 | 2 | es.verb.perf, es.verb.ser-estar | es.verb.pasiva-ser | PCIC G 3.2 A2, 12.1 B2 | сверено |
| es.conn.si | Si tiene el tique, se lo cambiamos · реальное условие | B1 | 1 | es.verb.fut | es.conn.si-irreal | PCIC G 15.3 A2, B1 | сверено |
| es.conn.subj-time | Cuando llegue, hasta que firme, antes de que cierren · ещё не наступило | B1 | 3 | es.verb.subj-form, es.conn.time | es.conn.time | PCIC G 15.3 B1 | сверено |
| es.conn.para-que | Para que no se queme · цель для другого | B1 | 2 | es.verb.subj-form, es.prep.para | es.prep.para | PCIC G 9.2 B1 | сверено |
| es.verb.prep-verbs | Aprender a, encargarse de, contar con · глагол со своим предлогом | B1 | 2 | es.verb.reflex | es.verb.inf | PCIC G 12.2 B1 | проверить |
| es.verb.cond | Me gustaría, podría, deberías · вежливо, мягко, предположительно | B1 | 3 | es.verb.fut | es.verb.fut | PCIC G 9.1 B1, T 3.1 B1 | сверено |
| es.conn.resultado | Por lo tanto, gracias a eso, por ejemplo · к чему привело и чем доказать | B1 | 2 | es.conn.porque | es.conn.consecutivas | Память | проверить |
| es.ask.cual | ¿Cuál es el horario? ¿Qué horario tienen? · qué и cuál | B1 | 1 | es.ask.words | es.ask.words | PCIC G 7.3 B1 | сверено |
| es.num.approx | Más de cien, unos veinte, la mayoría, casi todo · примерно и какая часть | B1 | 3 | es.adj.compar, es.num.cardinal | es.num.cardinal | PCIC G 2.5, 6.3 B1 | проверить |
| es.prep.en-vez-de | En vez de comprar, alquilo · вместо и кроме | B1 | 1 | es.verb.inf | es.conn.contrast | Память | проверить |
| es.verb.subj-doubt | Creo que es verdad; no creo que sea verdad · уверен и не уверен | B1 | 1 | es.verb.subj-form, es.phrase.parecer | es.verb.modo-fact | PCIC G 9.2, 15.1 B1 | сверено |
| es.verb.subj-eval | Es importante que haya luz, me molesta que griten · оценка события | B1 | 2 | es.verb.subj-form | es.phrase.es-mejor | PCIC G 15.1 B1 | сверено |
| es.phrase.yo-que-tu | Yo que tú, no iría · на твоём месте | B1 | 1 | es.verb.cond | es.conn.si-irreal | PCIC T 3.1 B1 | сверено |
| es.verb.imp-neg | No lo hagas, no te preocupes · не советовать и запретить | B1 | 1 | es.verb.imp, es.verb.subj-form | es.verb.imp | PCIC G 9.3 B1 | сверено |
| es.verb.subj-wish | Ojalá salga bien, espero que vengas · надежда | B1 | 1 | es.verb.subj-form | es.phrase.react | PCIC G 9.2 B1 | сверено |
| es.conn.aunque | Aunque me cuesta, sigo; sin embargo · вопреки известному | B1 | 1 | es.verb.pres-irr | es.conn.aunque-subj | PCIC G 15.3 B1, T 1.2 B1 | сверено |
| es.conn.time-b2 | Nada más llegar, en cuanto me vio, una vez que esté seco · связать события | B2 | 2 | es.conn.time, es.verb.pluscuam | es.conn.subj-time | PCIC G 15.3 B2 | проверить |
| es.conn.rel-prep | La mesa en la que trabajo, el amigo con quien viajé · que с предлогом | B2 | 2 | es.conn.rel-donde | es.conn.rel-donde | PCIC G 7.2, 15.2 B2 | сверено |
| es.adj.position | Un viejo amigo, un amigo viejo · место прилагательного | B2 | 1 | es.adj.agree | es.adj.agree | PCIC G 2.4 B2 | сверено |
| es.conn.causa | Ya que, puesto que, debido a que · причина известная и причина названная | B2 | 3 | es.conn.como-porque | es.conn.como-porque | PCIC G 15.3 B2, T 1.2 B2 | сверено |
| es.conn.indirecto-past | Dijo que vendría, me preguntó si había comido · пересказ в прошлом | B2 | 3 | es.conn.indirecto, es.verb.cond, es.verb.pluscuam | es.conn.indirecto | PCIC G 9.1 B2, T 1.5 B2 | сверено |
| es.verb.pasiva-ser | Fue construido, ya está hecho · кого не назвали | C1 | 2 | es.verb.se-pasiva, es.verb.estar-part | es.verb.estar-part | PCIC G 12.1 B2 | сверено |
| es.verb.subj-imp | Me pidió que fuera, ¿le importaría que…? · imperfecto de subjuntivo | B2 | 3 | es.verb.subj-form, es.verb.indef | es.verb.subj-form | PCIC G 9.2 B2 | сверено |
| es.noun.nominal | La subida de los precios, el cierre · событие одним именем | B2 | 2 | es.noun.gender-num | es.noun.abstracto | Память | проверить |
| es.verb.modo-fact | Es evidente que es así; niega que sea así · что утверждаю, а что нет | B2 | 3 | es.verb.subj-doubt | es.verb.neg-modo | PCIC G 9.2 B2, T 1.5 B2 | проверить |
| es.phrase.lo-que-es | Lo que quiero es dormir, fue ayer cuando · выделить главное | B2 | 2 | es.conn.rel-donde | es.phrase.topic | PCIC T 1.4 B2 | сверено |
| es.adj.compar-b2 | El doble de caro, más de lo que creía, cuanto más, mejor · насколько велика разница | B2 | 3 | es.adj.compar, es.num.approx | es.adv.cada-vez | PCIC G 2.5, 6.1 B2, 15.3 C2 | сверено |
| es.conn.marcadores | Es decir, por cierto, en primer lugar · показать ход речи | B2 | 3 | es.conn.resultado | es.conn.hilo | PCIC T 1.2 B1, B2 | сверено |
| es.verb.subj-perf | Me alegro de que hayan venido, insisto en que · что уже случилось; que после предлога | B2 | 2 | es.verb.subj-eval, es.verb.perf | es.verb.subj-form | PCIC G 9.2 B2, 15.1 B2 | сверено |
| es.conn.consecutivas | Tan tarde que, por lo que, de manera que · следствие | B2 | 2 | es.conn.resultado | es.conn.para-que | PCIC G 15.3 B2 | сверено |
| es.pron.se-me | Se me olvidó, se nos ha roto · вышло само, но у меня | B2 | 1 | es.pron.oi, es.verb.reflex | es.pron.se-lo | PCIC G 7.1 B2, T 1.3 B2 | сверено |
| es.conn.cond-b2 | Siempre que, con tal de que, a no ser que · условие и исключение | B2 | 2 | es.conn.si, es.verb.subj-form | es.conn.si | PCIC G 15.3 B2 | сверено |
| es.verb.fut-perf | Lo habré acabado el lunes; se habrá perdido · к сроку и догадка о прошлом | B2 | 2 | es.verb.fut, es.verb.perf | es.verb.perf | PCIC G 9.1 B2, T 2.5 B2 | сверено |
| es.verb.cambio | Hacerse, ponerse, quedarse, volverse · стать | B2 | 2 | es.verb.reflex, es.verb.ser-estar | es.verb.ser-estar | PCIC G 12.1 B2, T 1.8 B2 | сверено |
| es.phrase.quiza | Quizá venga, seguramente vendrá, puede que llueva · степень вероятности | B2 | 2 | es.verb.fut, es.verb.subj-doubt | es.verb.subj-doubt | PCIC G 9.2 B1, B2 | проверить |
| es.conn.contrast | No es caro, sino largo; mientras que · противопоставить и поправить | B2 | 2 | es.conn.aunque | es.conn.aunque | PCIC G 14.3 B2, T 1.2 B2 | сверено |
| es.conn.aunque-subj | Aunque sea verdad, a pesar de que, por más que · уступить | B2 | 2 | es.conn.aunque, es.verb.subj-form | es.conn.aunque | PCIC G 15.3 B2 | сверено |
| es.pron.lo-neutro | Lo sé, lo soy, eso, lo de ayer, lo importante · к чему отсылает короткое слово | B2 | 1 | es.pron.od, es.det.demonstr | es.pron.od | PCIC G 7.1 B2, T 1.1 B2 | сверено |
| es.phrase.reaccion | ¡Qué va! ¡Claro que no! ¿Que has ido dónde? · отклик, отказ, удивление | B2 | 2 | es.phrase.react | es.phrase.ironia | PCIC T 1.7, 2.3 B2 | сверено |
| es.conn.si-irreal | ¿Y si probáramos? Si tuviera tiempo, iría · чего нет сейчас | B2 | 3 | es.verb.subj-imp, es.verb.cond | es.conn.si | PCIC G 15.3 B2 | сверено |
| es.verb.ser-estar-b2 | Es aburrido, está aburrido; la cita es aquí · где глагол меняет смысл | B2 | 1 | es.verb.ser-estar | es.verb.ser-estar | PCIC G 12.1 B2 | сверено |
| es.conn.si-pasado | Si lo hubiera sabido, habría ido · чего не случилось | B2 | 2 | es.conn.si-irreal, es.verb.pluscuam | es.conn.si-irreal | PCIC G 9.2, 15.3 B2 | сверено |
| es.phrase.oral | Pa' allá, cansao; que no; ¿y Juan? · слитно и с пропуском | B2 | 2 | es.phrase.reaccion | es.phrase.registro | PCIC T 1.1, 1.5 B2 | проверить |
| es.conn.rel-modo | Una palabra que significa…; una palabra que signifique… · известная вещь и искомая | B2 | 1 | es.conn.rel-prep, es.verb.subj-form | es.conn.rel-prep | PCIC G 15.2 B2 | сверено |
| es.phrase.topic | Los libros los tiene Juan · тема впереди, местоимение вслед | B2 | 1 | es.pron.od, es.pron.oi | es.phrase.foco | PCIC G 7.1 B2, T 2.3 B2 | сверено |
| es.phrase.ironia | Si yo te contara…; como viene tanto…; ¡menudo negocio! · недосказать и сказать наоборот | C1 | 3 | es.phrase.reaccion | es.phrase.matiz | PCIC T 1.8 C1, G 15.3 C1 | проверить |
| es.verb.conjetura | Tendría sus motivos, debe de saberlo, habrá querido… · догадка любой силы | C1 | 2 | es.verb.fut-perf, es.verb.cond | es.phrase.quiza | PCIC G 9.1 B2, 12.1 B2, T 2.5 C1 | сверено |
| es.verb.imperf-modal | Quería proponerle, ¿no te ibas?, a ver si cerramos · время ради такта | C1 | 3 | es.verb.imperf, es.verb.cond | es.verb.cond | PCIC G 9.1 C1, T 2.5, 3.1 C1 | сверено |
| es.phrase.registro | ¿Me echas una mano? Le agradecería… · одно и то же разным тоном | C1 | 2 | es.verb.cond, es.phrase.oral | es.phrase.matiz | PCIC T 3.1 C1 | проверить |
| es.pron.dativo | No te me enfades, me comí un pollo · местоимение участия | C1 | 1 | es.pron.se-me | es.pron.se-lo | PCIC G 7.1 C1 | проверить |
| es.adj.sufijos | Un dinerillo, un encanto de persona, el tipo ese · оценка в слове | C1 | 1 | es.adj.position | — | PCIC T 2.1 C1, G 3.2, 4 C1 | сверено |
| es.adv.evid | Supuestamente, según fuentes…, le reprochó que · чужая мысль без поручительства | C1 | 3 | es.verb.modo-fact, es.conn.indirecto-past | es.verb.conjetura | PCIC G 8.4 C1, T 1.5 C1 | сверено |
| es.conn.rel-c1 | Cuya, el cual, lo cual, ello · длинная связь без повтора | C1 | 3 | es.conn.rel-prep, es.pron.lo-neutro | es.conn.rel-prep | PCIC G 7.2 C1, T 1.1 C1 | сверено |
| es.verb.ger-part | Terminada la reunión, siendo así · оборот вместо придаточного | C1 | 2 | es.verb.pasiva-ser, es.conn.time-b2 | es.conn.time-b2 | PCIC G 9.4 C1 | сверено |
| es.phrase.matiz | Un tanto lento, no está nada mal, digamos · преуменьшить и смягчить | C1 | 3 | es.adv.degree, es.phrase.reaccion | es.phrase.ironia | PCIC T 1.7, 3.1 C1 | проверить |
| es.phrase.foco | Eso digo yo; lo mal que lo pasé · сила порядка слов | C1 | 3 | es.phrase.topic, es.phrase.lo-que-es | es.phrase.topic | PCIC G 7.1 C1, T 1.4, 2.3 C1 | сверено |
| es.conn.como-si | Como si no lo supiera; ni que fuera rico · сравнить с небывалым | C1 | 2 | es.conn.si-irreal | es.conn.si-irreal | PCIC T 1.8 C1, G 15.3 C1 | проверить |
| es.conn.hilo | Dicho esto, volviendo a lo anterior, en resumidas cuentas · держать нить | C1 | 3 | es.conn.marcadores | es.conn.marcadores | PCIC T 1.2 C1 | проверить |
| es.conn.limite | En caso de que, a menos que, en la medida en que · граница утверждения | C1 | 2 | es.conn.cond-b2 | es.conn.cond-b2 | PCIC G 15.3 C1 | проверить |
| es.noun.abstracto | El hecho de que, el cantar, lo imprevisible · мысль как предмет | C1 | 2 | es.noun.nominal, es.verb.modo-fact | es.noun.nominal | PCIC G 3.1, 10.1 C1 | проверить |
| es.verb.neg-modo | No es que no quiera, no porque sea caro, sino… · отвергнуть причину | C1 | 2 | es.verb.modo-fact, es.conn.contrast | es.conn.causa | PCIC G 15.3 C1 | сверено |
| es.conn.contra-c1 | Si bien, ahora bien, pese a, con todo · уравновесить | C1 | 2 | es.conn.aunque-subj, es.conn.contrast | es.conn.contrast | PCIC T 1.2 C1, G 15.3 C1 | сверено |
| es.conn.concesion | Será muy listo, pero…; digan lo que digan · допустить чужое | C1 | 2 | es.conn.aunque-subj, es.verb.fut | es.conn.aunque-subj | PCIC G 9.1, 15.3 C1, T 2.5 C1 | сверено |
| es.conn.causa-c1 | De ahí que suba, a medida que, por culpa de que · вывод и связь причин | C1 | 2 | es.conn.consecutivas, es.conn.causa | es.conn.consecutivas | PCIC G 15.3 C1 | сверено |
| es.ask.c1 | ¿Cómo es que…? ¿Es que no…? ¿Y si lo miramos así? · вопрос, который ведёт | C1 | 2 | es.ask.indirect, es.conn.si-irreal | es.ask.indirect | PCIC T 1.6 C1 | проверить |
| es.verb.peri-c1 | Viene subiendo, ha ido bajando, acabó por parar · скорость и итог перемены | C1 | 1 | es.verb.peri | es.verb.peri | PCIC G 12.1 C1 | сверено |
| es.verb.oficial | Se ha analizado, el firmante deberá · безличный деловой язык | C1 | 3 | es.verb.pasiva-ser, es.verb.se-pasiva | es.verb.se-pasiva | PCIC T 3.1 C1, G 7.1 C1 | проверить |
| es.verb.subj-tense | Estaría bien que añadieras, logra que sintamos · согласовать времена | C1 | 3 | es.verb.subj-imp, es.verb.subj-perf | es.verb.subj-imp | PCIC G 9.2 B2, C1 | проверить |
| es.conn.cond-c1 | De adelantarlo, habría que…; de haberlo sabido · условие без si | C1 | 2 | es.conn.si-pasado, es.conn.cond-b2 | es.conn.si-pasado | PCIC G 9.2, 15.3 C1, T 2.4 C1 | сверено |
| es.phrase.ritmo | Llamé, insistí, volví a llamar · ряд без союзов и с союзами | C1 | 2 | es.phrase.lo-que-es | — | PCIC G 14.1 C1 | сверено |
| es.verb.relato | Y entonces entra mi jefe; ¿qué iba a hacer ahora? · приблизить прошлое, войти в мысли героя | C1 | 2 | es.verb.imperf-indef, es.conn.indirecto-past | es.verb.imperf-modal | PCIC G 9.1 C1, T 1.5 C2 | сверено |

## Уроки

| Урок | Занятие | Зачем здесь |
|---|---|---|
| A1.1.1/2 | es.verb.ser#1 | Назвать себя и другого: soy, es |
| A1.1.1/4 | es.pron.tu-usted#1 | Обратиться к другу и к незнакомому |
| A1.1.1/6 | es.ask.words#1 | Спросить, кто это: ¿quién es? |
| A1.1.2/2 | es.verb.ser#2 | Сказать, откуда я и мы |
| A1.1.2/4 | es.verb.pres-reg#1 | Сказать: живу, говорю, учу |
| A1.1.2/6 | es.phrase.no#1 | Ответить «нет» и сказать «не говорю» |
| A1.1.3/2 | es.verb.pres-reg#2 | Сказать, где кто работает и учится |
| A1.1.3/4 | es.ask.words#2 | Спросить: ты работаешь? где? что? |
| A1.1.3/6 | es.noun.gender-num#1 | Назвать профессию мужчины и женщины |
| A1.1.4/2 | es.num.cardinal#1 | Продиктовать номер телефона и дома |
| A1.1.4/4 | es.verb.tener#1 | Сказать возраст через tener |
| A1.1.4/6 | es.det.poss#1 | Мой, твой, его номер и адрес |
| A1.2.1/2 | es.verb.tener#2 | Сказать, кто у меня есть |
| A1.2.1/4 | es.det.poss#2 | Наш дядя, муж Анны |
| A1.2.1/6 | es.noun.gender-num#2 | Один брат, два брата; los padres |
| A1.2.2/2 | es.det.demonstr#1 | Показать вещь рядом и вдалеке |
| A1.2.2/4 | es.adj.agree#1 | Назвать цвет и размер вещи |
| A1.2.2/6 | mix: es.det.poss, es.det.demonstr | Спросить, чья эта вещь |
| A1.2.3/2 | es.verb.hay#1 | Что есть в квартире, чего нет |
| A1.2.3/4 | es.verb.estar-place#1 | Где стоит стол и где ключи |
| A1.2.3/6 | es.art.un-el#1 | Впервые un, дальше el |
| A1.2.4/2 | es.verb.gustar#1 | Что нравится мне и тебе |
| A1.2.4/4 | es.verb.inf#1 | Назвать любимое действие |
| A1.2.4/6 | es.verb.inf#2 | Умею и не умею: sé nadar |
| A1.3.1/2 | es.verb.pres-irr#1 | Сказать, чего хочу: quiero, pido |
| A1.3.1/4 | es.prep.con-sin#1 | С молоком, без сахара |
| A1.3.1/6 | es.art.un-el#2 | Заказать un café и взять el menú |
| A1.3.2/2 | es.det.quantity#1 | Назвать вес: un kilo de |
| A1.3.2/4 | es.ask.words#3 | Спросить цену и сколько штук |
| A1.3.2/6 | es.det.quantity#2 | Много, мало, ничего не осталось |
| A1.3.3/2 | es.verb.estar-place#2 | Рядом, напротив, за углом |
| A1.3.3/4 | es.verb.imp-dir#1 | Понять siga и gire |
| A1.3.3/6 | es.verb.ir#1 | Сказать, куда иду |
| A1.3.4/2 | es.num.time#1 | Во сколько отходит поезд |
| A1.3.4/4 | es.verb.ir#2 | Откуда и куда еду |
| A1.3.4/6 | mix: es.verb.ir, es.num.time | На чём еду и во сколько |
| A1.4.1/2 | es.verb.pres-irr#2 | Что делаю каждый день: hago, salgo |
| A1.4.1/4 | es.adv.freq#1 | Сказать, как часто |
| A1.4.1/6 | es.verb.reflex#1 | Встаю, умываюсь: me levanto |
| A1.4.2/2 | mix: es.verb.pres-irr, es.verb.inf | Могу или не могу прийти |
| A1.4.2/4 | es.phrase.ask-do#1 | Предложить встретиться: ¿quedamos? |
| A1.4.2/6 | es.num.time#2 | Назвать день и число |
| A1.4.3/2 | es.verb.gustar#2 | Что болит: me duele |
| A1.4.3/4 | es.verb.tener-que#1 | Сказать, что мне надо |
| A1.4.3/6 | es.phrase.ask-do#2 | Попросить: ¿me ayudas? |
| A1.4.4/2 | es.verb.indef-first#1 | Что я сделал вчера |
| A1.4.4/4 | es.verb.indef-first#2 | Где был: fui, estuve |
| A1.4.4/6 | mix: es.verb.indef-first, es.ask.words, es.phrase.no | Спросить о вчерашнем, сказать «не ходил» |
| A2.1.1/2 | es.verb.ir-a#1 | Что собираюсь сделать |
| A2.1.1/4 | es.verb.ir-a#2 | Что произойдёт завтра |
| A2.1.1/6 | es.adv.time-point#1 | Завтра, через неделю |
| A2.1.2/2 | es.verb.weather#1 | Холодно, идёт дождь |
| A2.1.2/4 | es.verb.estar-ger#1 | Сейчас идёт, а обычно сухо |
| A2.1.2/6 | es.conn.porque#1 | Дождь, поэтому останемся дома |
| A2.1.3/2 | es.adj.compar#1 | Сравнить две куртки |
| A2.1.3/4 | es.pron.od#1 | Не повторять название: lo compro |
| A2.1.3/6 | es.art.el-azul#1 | Вот эту, синюю: la azul |
| A2.1.4/2 | mix: es.verb.gustar, es.verb.inf | Пригласить: ¿te apetece cenar? |
| A2.1.4/4 | es.conn.porque#2 | Объяснить отказ: es que… |
| A2.1.4/6 | es.pron.oi#1 | Кому дарю и что приношу |
| A2.1.5/2 | es.verb.tener-que#2 | Что надо и чего не надо |
| A2.1.5/4 | es.verb.perf#1 | Уже сделано, ещё нет |
| A2.1.5/6 | es.verb.imp#1 | Попросить прямо: pon la mesa |
| A2.2.1/2 | es.verb.imp#2 | Дать указания: sigue, gire |
| A2.2.1/4 | es.prep.route#1 | Через мост, мимо, до площади |
| A2.2.1/6 | es.num.ordinal#1 | Вторая улица, третий этаж |
| A2.2.2/2 | es.adj.compar#2 | Быстрее, дешевле, так же удобно |
| A2.2.2/4 | es.adj.compar#3 | Самый дешёвый, самый неудобный |
| A2.2.2/6 | es.adv.duration#1 | Сколько занимает дорога: se tarda |
| A2.2.3/2 | es.phrase.permission#1 | Вежливо попросить и спросить: ¿puedo? |
| A2.2.3/4 | es.adv.time-point#2 | С третьего по пятое |
| A2.2.3/6 | es.verb.se-impers#1 | Что можно в этом отеле |
| A2.2.4/2 | es.verb.perf#2 | Понять, что изменилось: han cambiado |
| A2.2.4/4 | mix: es.verb.tener-que, es.ask.words | Спросить, что теперь делать |
| A2.2.4/6 | es.verb.se-impers#2 | Понять запрет: no se puede |
| A2.2.5/2 | es.verb.indef#1 | События поездки по порядку |
| A2.2.5/4 | es.verb.indef#2 | Estuvimos tres días: сколько длилось |
| A2.2.5/6 | mix: es.verb.indef, es.verb.gustar | Каким всё оказалось: me encantó |
| A2.3.1/2 | es.verb.describe#1 | Рост, волосы, одежда |
| A2.3.1/4 | es.verb.ser-estar#1 | Какой характер, а не настроение |
| A2.3.1/6 | es.verb.describe#2 | На кого похож: se parece a |
| A2.3.2/2 | es.adv.hace#1 | Когда это было: год, возраст |
| A2.3.2/4 | es.verb.imperf#1 | Как жили раньше |
| A2.3.2/6 | es.adv.duration#2 | Сколько лет там жил |
| A2.3.3/2 | es.adv.hace#2 | С каких пор болит |
| A2.3.3/4 | es.adv.degree#1 | Насколько сильно болит |
| A2.3.3/6 | es.conn.time#1 | После чего это началось |
| A2.3.4/2 | es.verb.imp#3 | Понять врача: tome, no tome |
| A2.3.4/4 | es.adv.freq#2 | Три раза в день |
| A2.3.4/6 | es.conn.time#2 | До еды и после еды |
| A2.3.5/2 | es.verb.ser-estar#2 | Что чувствую: estoy contento |
| A2.3.5/4 | es.phrase.react#1 | Пожелать: ¡que te mejores! |
| A2.3.5/6 | es.phrase.react#2 | Отозваться: ¡qué bien!, yo también |
| A2.4.1/2 | es.verb.estar-ger#2 | Чем занят сейчас, а не обычно |
| A2.4.1/4 | es.pron.od#2 | Кому помогаю: a mis clientes |
| A2.4.1/6 | es.adv.how#1 | Как и чем я это делаю |
| A2.4.2/2 | mix: es.ask.words, es.verb.se-impers | Спросить о цене и правилах |
| A2.4.2/4 | es.conn.rel-que#1 | Квартира, которая у парка |
| A2.4.2/6 | es.adv.degree#2 | Слишком дорого, места не хватает |
| A2.4.3/2 | es.prep.para#1 | Сказать, зачем пришёл |
| A2.4.3/4 | es.pron.se-lo#1 | Попросить сделать: ¿me lo arregla? |
| A2.4.3/6 | es.prep.para#2 | К какому сроку: para el viernes |
| A2.4.4/2 | mix: es.verb.perf, es.verb.reflex | Сломалось: se ha roto |
| A2.4.4/4 | mix: es.verb.perf, es.verb.indef | Заказал одно, пришло другое |
| A2.4.4/6 | es.pron.se-lo#2 | Попросить заменить: ¿me lo cambia? |
| A2.4.5/2 | es.verb.imperf-indef#1 | Что шло и что вдруг случилось |
| A2.4.5/4 | es.conn.time#3 | Связать: cuando, entonces, luego |
| A2.4.5/6 | es.verb.imperf-indef#2 | Довести случай до конца |
| B1.1.1/2 | es.verb.perf-indef#1 | Доводилось ли: ¿has probado…? |
| B1.1.1/4 | es.verb.perf-indef#2 | Перейти к тому, когда было |
| B1.1.1/6 | es.phrase.nunca#1 | Ни разу, никого, впервые |
| B1.1.2/2 | es.verb.peri#1 | Прежняя привычка: solía ir |
| B1.1.2/4 | es.verb.peri#2 | Перестал и продолжаю |
| B1.1.2/6 | es.adv.cada-vez#1 | Как понемногу меняется |
| B1.1.3/2 | mix: es.verb.imperf-indef, es.verb.estar-ger | Что было вокруг: estaba lloviendo |
| B1.1.3/4 | es.verb.pluscuam#1 | Что случилось ещё раньше |
| B1.1.3/6 | es.conn.como-porque#1 | Почему так вышло |
| B1.1.4/2 | mix: es.verb.pres-irr, es.conn.time | Пересказать сюжет в настоящем |
| B1.1.4/4 | es.conn.rel-donde#1 | Уточнить, о ком и где |
| B1.1.4/6 | es.phrase.parecer#1 | Какое впечатление: me pareció |
| B1.1.5/2 | es.verb.se-pasiva#1 | Как у нас празднуют |
| B1.1.5/4 | es.prep.por-para#1 | Ради чего и для чего |
| B1.1.5/6 | es.phrase.es-mejor#1 | Что гостю лучше делать |
| B1.1.6/2 | es.conn.indirecto#1 | Передать сообщение: dice que |
| B1.1.6/4 | es.verb.subj-form#1 | Передать просьбу: que le llames |
| B1.1.6/6 | es.conn.indirecto#2 | Передать вопрос: pregunta si |
| B1.2.1/2 | es.conn.como-porque#2 | Что случилось и к чему привело |
| B1.2.1/4 | es.verb.fut#1 | Что будет при этом варианте |
| B1.2.1/6 | es.ask.indirect#1 | Вежливо узнать: ¿sabe si…? |
| B1.2.2/2 | es.verb.llevar-ger#1 | Как давно это длится |
| B1.2.2/4 | mix: es.verb.perf-indef, es.phrase.nunca | Что пробовал, а оно не помогло |
| B1.2.2/6 | es.verb.fut#2 | Что может случиться дальше |
| B1.2.3/2 | es.verb.estar-part#1 | Что с вещью: está roto |
| B1.2.3/4 | es.conn.si#1 | Уточнить условие возврата |
| B1.2.3/6 | es.verb.subj-form#2 | Prefiero que me lo cambien |
| B1.2.4/2 | es.verb.se-pasiva#2 | Что требуют и где подают |
| B1.2.4/4 | es.verb.estar-part#2 | Что готово и чего не хватает |
| B1.2.4/6 | es.conn.subj-time#1 | До срока: antes de que cierren |
| B1.2.5/2 | mix: es.conn.rel-que, es.prep.para, es.adj.agree | Описать вещь по приметам и назначению |
| B1.2.5/4 | mix: es.verb.imperf-indef, es.verb.pluscuam | Что я делал в ту минуту |
| B1.2.5/6 | es.verb.fut#3 | Предположить: estará en el taxi |
| B1.2.6/2 | es.conn.subj-time#2 | Как только закипит: cuando hierva |
| B1.2.6/4 | es.conn.para-que#1 | Для чего нужен шаг |
| B1.2.6/6 | es.conn.para-que#2 | Чтобы не сгорело |
| B1.3.1/2 | mix: es.verb.perf-indef, es.verb.llevar-ger | Что закончилось и что длится |
| B1.3.1/4 | es.prep.por-para#2 | Почему и зачем сменил работу |
| B1.3.1/6 | es.verb.prep-verbs#1 | Чему научился: aprendí a |
| B1.3.2/2 | es.verb.cond#1 | Вежливо незнакомому: querría |
| B1.3.2/4 | es.ask.indirect#2 | Спросить внутри вежливой фразы |
| B1.3.2/6 | es.verb.pluscuam#2 | Сослаться: como habíamos acordado |
| B1.3.3/2 | es.prep.por-para#3 | По какому поводу звоню |
| B1.3.3/4 | es.verb.subj-form#3 | Попросить, чтобы перезвонил |
| B1.3.3/6 | mix: es.conn.indirecto, es.ask.indirect | Проверить, верно ли понял |
| B1.3.4/2 | es.conn.resultado#1 | Что делал и что вышло |
| B1.3.4/4 | es.verb.cond#2 | Что мог бы делать здесь |
| B1.3.4/6 | es.ask.cual#1 | Спросить об условиях: ¿cuál es…? |
| B1.3.5/2 | mix: es.verb.perf, es.verb.estar-ger, es.verb.peri | Сделано, делается, осталось |
| B1.3.5/4 | es.verb.prep-verbs#2 | Кто за что: se encarga de |
| B1.3.5/6 | mix: es.verb.fut, es.conn.subj-time | Что успею, когда получу данные |
| B1.3.6/2 | es.num.approx#1 | Трачу больше, чем раньше |
| B1.3.6/4 | es.num.approx#2 | Половина, большинство, почти всё |
| B1.3.6/6 | es.prep.en-vez-de#1 | Что делаю вместо этого |
| B1.4.1/2 | es.verb.se-pasiva#3 | Кто сделал, неизвестно: han robado |
| B1.4.1/4 | es.conn.indirecto#3 | Сослаться на источник: según… |
| B1.4.1/6 | es.num.approx#3 | Около ста, более тысячи |
| B1.4.2/2 | es.phrase.parecer#2 | Показать, что это моё мнение |
| B1.4.2/4 | es.conn.resultado#2 | Подкрепить причиной и примером |
| B1.4.2/6 | es.verb.subj-doubt#1 | Спросить мнение, ответить no creo que |
| B1.4.3/2 | es.verb.cond#3 | Что следовало бы сделать: habría que |
| B1.4.3/4 | es.verb.subj-eval#1 | Предложить без приказа: sería bueno que |
| B1.4.3/6 | mix: es.conn.si, es.verb.fut | Что от этого изменится |
| B1.4.4/2 | mix: es.verb.cond, es.verb.subj-form | Посоветовать мягко и настойчиво |
| B1.4.4/4 | es.phrase.yo-que-tu#1 | На твоём месте |
| B1.4.4/6 | es.verb.imp-neg#1 | Чего лучше не делать |
| B1.4.5/2 | es.verb.peri#3 | Начал, продолжаю, бросил |
| B1.4.5/4 | es.verb.subj-eval#2 | Что помогает и что мешает |
| B1.4.5/6 | es.conn.aunque#1 | Удаётся, хотя пока трудно |
| B1.4.6/2 | es.verb.subj-wish#1 | На что надеюсь: ojalá |
| B1.4.6/4 | again: es.verb.cond | Что я делал бы: viviría |
| B1.4.6/6 | es.conn.subj-time#3 | Как только смогу: en cuanto pueda |
| B2.1.1/2 | again: es.verb.imperf-indef | Отличить фон от события |
| B2.1.1/4 | mix: es.verb.pluscuam, es.verb.imperf-indef | Что случилось раньше чего |
| B2.1.1/6 | es.conn.time-b2#1 | Связать: nada más llegar |
| B2.1.2/2 | es.conn.rel-prep#1 | Добавить целое пояснение |
| B2.1.2/4 | es.adj.position#1 | Расставить признаки до и после |
| B2.1.2/6 | es.conn.rel-prep#2 | Вещь, с которой это сравнивают |
| B2.1.3/2 | es.conn.causa#1 | Что повлияло на решение |
| B2.1.3/4 | mix: es.adv.hace, es.verb.llevar-ger, es.verb.pluscuam | Сколько длилось до перемены |
| B2.1.3/6 | es.conn.indirecto-past#1 | Тогда не знал, что будет |
| B2.1.4/2 | again: es.verb.se-pasiva | Как включают: неважно, кто |
| B2.1.4/4 | again: es.conn.para-que | Назвать цель шага |
| B2.1.4/6 | es.conn.time-b2#2 | Что готово раньше: una vez que |
| B2.1.5/2 | es.conn.indirecto-past#2 | Передать чужие слова от себя |
| B2.1.5/4 | es.conn.indirecto-past#3 | Передать чужой вопрос |
| B2.1.5/6 | es.verb.subj-imp#1 | Передать просьбу: que fuera |
| B2.1.6/2 | mix: es.conn.indirecto-past, es.verb.pres-irr | Держать пересказ в одном времени |
| B2.1.6/4 | es.noun.nominal#1 | Сжать событие в одно имя |
| B2.1.6/6 | es.verb.modo-fact#1 | Автор утверждает, автор отрицает |
| B2.2.1/2 | es.verb.subj-imp#2 | Просьба, которой легко отказать |
| B2.2.1/4 | again: es.ask.indirect | Спрятать вопрос внутрь фразы |
| B2.2.1/6 | es.phrase.lo-que-es#1 | Уточнить: lo que necesita es… |
| B2.2.2/2 | es.adj.compar-b2#1 | Услышать треть, половину, вдвое |
| B2.2.2/4 | mix: es.prep.por-para, es.verb.prep-verbs | Угадать пропущенный предлог |
| B2.2.2/6 | es.conn.marcadores#1 | Повторить своими словами: es decir |
| B2.2.3/2 | es.verb.subj-imp#3 | Держать расстояние: le agradecería que |
| B2.2.3/4 | es.conn.causa#2 | Причина и просьба вместе |
| B2.2.3/6 | es.verb.subj-perf#1 | Настоять: insisto en que |
| B2.2.4/2 | es.conn.consecutivas#1 | Причина и её последствие |
| B2.2.4/4 | es.pron.se-me#1 | Обещали, но у них забылось |
| B2.2.4/6 | es.verb.subj-perf#2 | Espero que lo hayan resuelto |
| B2.2.5/2 | es.conn.cond-b2#1 | Согласие с условием |
| B2.2.5/4 | es.conn.cond-b2#2 | Назвать исключение |
| B2.2.5/6 | es.verb.fut-perf#1 | Крайний срок: lo habré terminado |
| B2.2.6/2 | mix: es.verb.perf-indef, es.verb.llevar-ger | Прошлый опыт и нынешнее дело |
| B2.2.6/4 | es.verb.cambio#1 | Кем стал в итоге |
| B2.2.6/6 | es.phrase.quiza#1 | Планы с нужной уверенностью |
| B2.3.1/2 | es.conn.causa#3 | Опереть мысль на причину |
| B2.3.1/4 | es.verb.modo-fact#2 | Мнение или факт |
| B2.3.1/6 | es.conn.consecutivas#2 | Вывести следствие |
| B2.3.2/2 | es.adj.compar-b2#2 | Насколько велика разница |
| B2.3.2/4 | es.adj.compar-b2#3 | Чем больше, тем лучше |
| B2.3.2/6 | es.conn.contrast#1 | Две стороны: mientras que |
| B2.3.3/2 | es.conn.aunque-subj#1 | Согласиться и ограничить |
| B2.3.3/4 | es.verb.modo-fact#3 | Возразить мысли: no me parece que |
| B2.3.3/6 | es.conn.contrast#2 | Поправить: no…, sino… |
| B2.3.4/2 | es.pron.lo-neutro#1 | К чему отсылают lo и eso |
| B2.3.4/4 | es.conn.aunque-subj#2 | Заметить поворот: a pesar de |
| B2.3.4/6 | es.phrase.reaccion#1 | Услышать скрытый отказ |
| B2.3.5/2 | es.noun.nominal#2 | Назвать явление одним словом |
| B2.3.5/4 | mix: es.conn.causa, es.conn.consecutivas | Показать цепочку причин |
| B2.3.5/6 | es.phrase.quiza#2 | Предсказать с разной уверенностью |
| B2.3.6/2 | again: es.conn.indirecto-past | Передать позицию без оценки |
| B2.3.6/4 | es.conn.si-irreal#1 | Предложить: ¿y si probáramos? |
| B2.3.6/6 | mix: es.num.approx, es.phrase.nunca | Все, большинство, никто не против |
| B2.4.1/2 | es.phrase.reaccion#2 | Показать интерес откликом |
| B2.4.1/4 | es.phrase.lo-que-es#2 | Выделить новое: fue ayer cuando |
| B2.4.1/6 | es.conn.marcadores#2 | Сменить тему: por cierto |
| B2.4.2/2 | es.verb.ser-estar-b2#1 | Скучный или скучает |
| B2.4.2/4 | es.verb.cambio#2 | Что так подействовало: me puse nervioso |
| B2.4.2/6 | es.verb.fut-perf#2 | Что другой мог почувствовать |
| B2.4.3/2 | es.conn.si-irreal#2 | Чего нет сейчас |
| B2.4.3/4 | es.conn.si-pasado#1 | Чего не случилось |
| B2.4.3/6 | es.conn.si-pasado#2 | Пожалеть о прошлом |
| B2.4.4/2 | es.phrase.oral#1 | Узнать слово в слитной речи |
| B2.4.4/4 | es.phrase.oral#2 | Понять фразу с пропуском |
| B2.4.4/6 | mix: es.phrase.oral, es.phrase.reaccion | Живое выражение сказать нейтрально |
| B2.4.5/2 | es.conn.rel-modo#1 | Объяснить слово другими словами |
| B2.4.5/4 | mix: es.verb.peri, es.phrase.quiza | Смягчить обобщение: suele, puede que |
| B2.4.5/6 | es.conn.si-irreal#3 | Как бы это звучало вам |
| B2.4.6/2 | es.conn.marcadores#3 | Объявить, о чём речь |
| B2.4.6/4 | es.phrase.topic#1 | Вынести главное вперёд |
| B2.4.6/6 | mix: es.phrase.quiza, es.verb.modo-fact | Ответить без точных данных |
| C1.1.1/2 | es.phrase.ironia#1 | Услышать недосказанное: si yo te contara |
| C1.1.1/4 | es.verb.conjetura#1 | Догадаться о мотивах |
| C1.1.1/6 | es.verb.imperf-modal#1 | Намекнуть: yo venía por… |
| C1.1.2/2 | es.phrase.registro#1 | Одно и то же разным тоном |
| C1.1.2/4 | es.pron.dativo#1 | Показать близость: no te me vayas |
| C1.1.2/6 | es.phrase.registro#2 | Удержать один стиль |
| C1.1.3/2 | es.adj.sufijos#1 | Услышать оценку в слове |
| C1.1.3/4 | es.adv.evid#1 | Автор не ручается: supuestamente |
| C1.1.3/6 | es.verb.pasiva-ser#1 | Кого автор не назвал: fue reformado |
| C1.1.4/2 | es.conn.rel-c1#1 | Не потерять нить: cuya, el cual |
| C1.1.4/4 | es.verb.ger-part#1 | Восстановить связь: terminada la reunión |
| C1.1.4/6 | again: es.conn.marcadores | Отличить пример от мысли |
| C1.1.5/2 | es.phrase.matiz#1 | Преуменьшить: un tanto lento |
| C1.1.5/4 | es.phrase.foco#1 | Выделить порядком слов |
| C1.1.5/6 | es.phrase.matiz#2 | Похвалить отрицанием: nada mal |
| C1.1.6/2 | es.phrase.ironia#2 | Сказать наоборот: ¡menudo negocio! |
| C1.1.6/4 | es.conn.como-si#1 | Преувеличить: ni que fuera rico |
| C1.1.6/6 | mix: es.verb.ser-estar-b2, es.phrase.ironia | Сыграть на двух смыслах |
| C1.2.1/2 | mix: es.phrase.topic, es.conn.marcadores | Вынести тему в начало |
| C1.2.1/4 | es.conn.rel-c1#2 | Связать без повтора: eso, lo cual |
| C1.2.1/6 | es.conn.hilo#1 | Напомнить: como decía, dicho esto |
| C1.2.2/2 | es.verb.conjetura#2 | Показать степень уверенности |
| C1.2.2/4 | es.conn.limite#1 | Ограничить утверждение случаем |
| C1.2.2/6 | es.adv.evid#2 | Сослаться, не соглашаясь |
| C1.2.3/2 | es.noun.abstracto#1 | Обобщить: el hecho de que |
| C1.2.3/4 | es.conn.rel-c1#3 | Назвать признак: cuyo rasgo |
| C1.2.3/6 | es.verb.neg-modo#1 | Исключить лишнее: no es que… |
| C1.2.4/2 | mix: es.verb.modo-fact, es.adv.evid | Вплести чужую мысль |
| C1.2.4/4 | es.conn.contra-c1#1 | Столкнуть источники: si bien |
| C1.2.4/6 | es.noun.abstracto#2 | Сжать довод в имя |
| C1.2.5/2 | es.conn.concesion#1 | Допустить: será cierto, pero… |
| C1.2.5/4 | es.conn.concesion#2 | Уступить: digan lo que digan |
| C1.2.5/6 | es.conn.causa-c1#1 | Довести до следствия: de ahí que |
| C1.2.6/2 | es.verb.ger-part#2 | Развернуть сжатый оборот: terminado el plazo |
| C1.2.6/4 | es.verb.pasiva-ser#2 | Вернуть того, кто действует |
| C1.2.6/6 | es.conn.limite#2 | Сохранить условия и исключения |
| C1.3.1/2 | es.verb.imperf-modal#2 | Вести без приказа: a ver si… |
| C1.3.1/4 | es.ask.c1#1 | Вопрос, который двигает мысль |
| C1.3.1/6 | es.conn.hilo#2 | Подвести промежуточный итог |
| C1.3.2/2 | es.verb.peri-c1#1 | Скорость перемены: viene subiendo |
| C1.3.2/4 | es.conn.causa-c1#2 | Совпадение или причина |
| C1.3.2/6 | es.verb.oficial#1 | Писать безлично: se ha analizado |
| C1.3.3/2 | es.phrase.matiz#3 | Критиковать, не задевая |
| C1.3.3/4 | es.verb.subj-tense#1 | Предложить: estaría bien que añadieras |
| C1.3.3/6 | es.conn.contra-c1#2 | Уравновесить похвалу и замечание |
| C1.3.4/2 | es.verb.imperf-modal#3 | Предложить без обещания: pensábamos en… |
| C1.3.4/4 | es.conn.cond-c1#1 | Связать условия: de adelantarlo, habría que |
| C1.3.4/6 | es.verb.neg-modo#2 | Отказать: no es que no queramos |
| C1.3.5/2 | es.verb.oficial#2 | Обязан или вправе: deberá, podrá |
| C1.3.5/4 | mix: es.conn.limite, es.conn.cond-b2 | На что распространяется оговорка |
| C1.3.5/6 | es.verb.oficial#3 | Читать официальный язык |
| C1.3.6/2 | es.phrase.ritmo#1 | Усилить повтором и рядом |
| C1.3.6/4 | mix: es.phrase.topic, es.ask.c1 | Повернуть вопрос к теме |
| C1.3.6/6 | mix: es.verb.conjetura, es.conn.contra-c1 | Признать пробел и удержать доверие |
| C1.4.1/2 | es.verb.relato#1 | Приблизить прошлое настоящим |
| C1.4.1/4 | es.phrase.ritmo#2 | Менять темп: коротко, рядом, без союзов |
| C1.4.1/6 | es.verb.relato#2 | Мысли героя изнутри |
| C1.4.2/2 | mix: es.phrase.matiz, es.phrase.registro | Назвать тяжёлое мягко и ясно |
| C1.4.2/4 | es.phrase.foco#2 | Признать чувство: lo mal que… |
| C1.4.2/6 | es.conn.cond-c1#2 | О непоправимом: de haberlo sabido |
| C1.4.3/2 | es.adv.evid#3 | Передать резкое точным глаголом |
| C1.4.3/4 | es.ask.c1#2 | Спросить о причине без обвинения |
| C1.4.3/6 | es.verb.subj-tense#2 | Решение, приемлемое для каждого |
| C1.4.4/2 | mix: es.conn.rel-modo, es.conn.rel-prep | Объяснить слово без перевода |
| C1.4.4/4 | mix: es.adv.evid, es.adj.sufijos | Сохранить тон говорящего |
| C1.4.4/6 | es.conn.hilo#3 | Пояснить и вернуться к речи |
| C1.4.5/2 | mix: es.verb.conjetura, es.adv.evid | Толковать, не выдавая за факт |
| C1.4.5/4 | es.verb.subj-tense#3 | Действие приёма: logra que sintamos |
| C1.4.5/6 | es.conn.como-si#2 | Говорить об образе сравнением |
| C1.4.6/2 | es.phrase.foco#3 | Нарушить порядок ради эффекта |
| C1.4.6/4 | es.phrase.ironia#3 | Оживить стёртое выражение |
| C1.4.6/6 | mix: es.phrase.registro, es.phrase.ritmo | Столкнуть серьёзный тон и смешной |

## Чем путают родные языки

- **Русский, украинский:** нет артикля и связки: «я врач», «книга на столе». Нужны лишние задания на `un`/`el`, `soy`, `está`. Возраст просится с
  дательным: `tengo treinta años`, а не «мне тридцать».
- **Русский, украинский, польский, чешский:** вид глагола подсказывает `comía`/`comí` лишь наполовину. «Он жил там десять лет» — `vivió`, хотя вид
  несовершенный: срок назван и закрыт.
- **Польский, чешский:** подлежащее опускают так же, это помощь. Двойное отрицание тоже своё, но `nadie vino` без `no` приходится заметить.
- **Казахский:** нет рода и предлогов, глагол в конце. Согласование и порядок слов дать чаще и меньшими шагами.
- **Английский:** `I am 30`, `I like it`, `I have lived here for years` тянут за собой `soy 30`, `yo gusto`, `he vivido aquí por años`. Ещё опускают `a`
  перед человеком и ставят `soy` вместо `estoy`.
- **Немецкий:** `ich habe gestern gegessen` ведёт к `ayer he comido`. В Испании со словом `ayer` нужно `comí`. И `sein` один на `ser` и `estar`.
- **Французский:** `j'ai mangé hier` ведёт туда же; `si j'avais` ведёт к `si tenía` вместо `si tuviera`. Подлежащее ставят в каждую фразу.
- **Итальянский:** слова обманчиво близки; `ho mangiato ieri` вместо `comí`, `se avessi` помогает. Лишний артикль: `la mi casa`. `Vado a mangiare` не будущее.
- **Португальский:** помогает почти всё, поэтому мешает мелочь: `gusto de`, `yo gusto`, пропуск `a` в `voy a comer`, `quando eu chegar` вместо `cuando llegue`.

## Что проверить носителю

Носитель из Испании, лучше преподаватель. Второй, из Америки, — только на пометки о своём варианте.

1. Все темы с пометкой «проверить», прежде всего `llevar` с `-ndo`, `se tarda`, `cada vez más`, `en vez de`: в прочитанных разделах PCIC их нет.
2. `Quería un café` или `quiero un café` как первая фраза в кафе. Мы начинаем с `quiero` и `¿me pone…?`.
3. `Me duele` раньше глагола `doler` как темы: не мешает ли она `me gusta`.
4. Граница `he comido`/`comí` в Испании: насколько твёрдо требовать `esta mañana he…` от человека из Галисии, Астурии или с Канар.
5. `No tome` готовой формулой в A2: хватает ли её, чтобы понять врача и упаковку лекарства.
6. `A mis clientes les ayudo` или `los ayudo`: `ayudar` берёт и `lo`, и `le`. Какой вариант показывать первым.
7. `Le` вместо `lo` о мужчине (`le vi ayer`): считаем верным и называем в пометке. Согласен ли носитель.
8. `Puede que` с `subjuntivo`, `seguramente` и `a lo mejor` с `indicativo`: верно ли показана шкала уверенности.
9. `Pa'`, `cansao`: какие стяжения человек из Мадрида слышит каждый день, а какие отметит как грубые или местные.
10. `Es bueno`/`está bueno` и другие пары с двойным смыслом в C1.1.6: какие уместны во взрослом, но спокойном тоне.
11. `Ni que fuera…`, `¡menudo…!`, `no te me enfades`: звучат ли они живо сейчас и у какого возраста.
12. `Hubiere`, `el firmante`, `deberá`: взять два-три настоящих договора и сверить обороты.
