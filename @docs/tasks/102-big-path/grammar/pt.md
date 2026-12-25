# Португальский

## Вариант и источники

**Вариант: португальский Бразилии** (pt-BR), один на весь Путь. Причины:

- Тест уровня в продукте написан так: `Eu sou do Brasil`, `Está chovendo`, `O trem está atrasado`, `me ligue`. Каналы видео
  тоже все бразильские (Manual do Mundo, Podpah, Speaking Brazilian).
- Министерство иностранных дел Бразилии издало описание того, что учат на каждом уровне.
- В Бразилии живёт подавляющее большинство говорящих по-португальски.

Формы Португалии называем рядом и правильными считаем всегда: `estou a ler`, `tu tens`, `ligue-me`, `o meu irmão`, `comboio`. Термины
берём бразильские: `subjuntivo` (в Португалии `conjuntivo`), `futuro do pretérito` (`condicional`).

**Где продукт расходится с этим выбором:**

- **Интерфейс `pt.json` смешан.** Рядом стоят `você` (54 раза) и `teu`, `tua` (около 44), `tela` и `ecrã`, `celular` и `ficheiro`,
  `Começar a falar`. Урок скажет `você`, а кнопка — `teu`. Интерфейс надо привести к Бразилии или назвать смесь решением.
- `language-traits.ts` просит модель назвать регион, но не закрепляет Бразилию: в одном уроке могут сойтись `trem` и `comboio`.
- Голос озвучки один на все языки, регион ему не задан. По нему нельзя учить бразильское `dia` или европейские проглоченные гласные.

| Имя | Что это | Прочитано |
|---|---|---|
| Itam. | «Proposta curricular para ensino de português nas unidades da rede de ensino do Itamaraty em países de língua oficial espanhola», FUNAG, 2020, `https://funag.gov.br/biblioteca-nova/pdf/mostraPdf/21/1124/proposta_curricular_para_ensino_de_portugues_nas_unidades_da_rede_de_ensino_do_itamaraty_em_paises_de_lingua_oficial_espanhola` | таблицы содержания по уровням |
| MRPR | «Manual de Redação da Presidência da República», 2-е изд., 2002, `https://www2.unesp.br/Home/aci_ses/manual-de-redacao-pr.pdf` | глава 9.2, синтаксис |
| Senado | «Manual de Comunicação» сената Бразилии, `https://www12.senado.leg.br/manualdecomunicacao/estilos/crase`, `…/infinitivo-flexionado`, `…/concordancia-verbal` | три статьи |
| Cib. | Ciberdúvidas da Língua Portuguesa, `https://ciberduvidas.iscte-iul.pt/consultorio/perguntas/x/<номер>`; вместо `x` подходит любое слово | ответ с названным номером, полностью или его главная часть |
| FLiP | Грамматика FLiP (Priberam), `https://www.flip.pt/flip-on-line/gramatica/` | названные разделы |
| Память | Общее знание языка без открытого источника | всегда «проверить» |

**Чего источники не дают.** Itam. называет темы по уровням, но не объясняет их и рассчитан на говорящих по-испански: они идут
быстрее. Уровень Básico II там равен A2, Intermediário I — B1, Intermediário II — B2, Avançado I — C1. Ciberdúvidas и FLiP — португальские: общую
норму подтверждают, живую речь Бразилии — только там, где сами о ней пишут. **Большой бразильской грамматики
(Bechara, Cunha e Cintra, Neves, Castilho) в открытом виде не нашли;** читали лишь ссылки на них. Referencial Camões PLE не открылся, и
он описывает вариант Португалии. Есть третье издание MRPR 2018 года, его не читали.

**Что значит «сверено».** Правило прочитано у Cib., MRPR, Senado или FLiP. Тема, которую подтверждает только список Itam., получает
«проверить». Уровень темы задаёт её место на Пути; расхождения с Itam. названы ниже.

## Как устроен порядок

1. **Начинаем с `você` и `a gente`.** Глагол при них один и тот же, поэтому три формы (`eu moro`, `você mora`, `eles moram`) уже дают разговор. `Nós` учим
   сразу, `tu` называем как форму Юга, Северо-Востока, Рио и Португалии.
2. **Слитые формы с первого дня:** `do Brasil`, `no Rio`, `na mesa`. Без них нельзя сказать, откуда ты. `À` приходит вместе со временем (`às três`), а
   правило письма — в деловом письме B2.
3. **`Ser`, `estar`, `ficar` — три глагола, а не два.** `O banco fica ali` (место), `fiquei triste` (стал), `fiquei três dias` (пробыл), `ficaram de ligar` (обещали). Каждая
   нужда стоит в своём умении.
4. **Одно прошедшее на два дела.** `Comi` значит и «съел вчера», и «уже поел». Поэтому `já comi` учим сразу за `comi`, а не ищем «перфект». `Tenho
   comido` приходит в B1 и только со смыслом «в последнее время, не раз».
5. **Будущее — `vou fazer`.** `Farei` узнаём в новостях и договоре; отдельной темы в речи ему не даём.
6. **`Quando eu chegar`, `se der` — раньше, чем настоящее `subjuntivo`.** Будущее `subjuntivo` звучит каждый день и строится из известного `fizeram → fizer`. Без него нет
   ни одного плана с «если» и «когда».
7. **`Subjuntivo` по смыслу:** желание, оценка, сомнение, «прежде чем» (B1); `se eu pudesse` тоже B1, как в Itam.; вежливая просьба, уступка, искомая вещь (B2);
   отрицание причины и выбор ради оттенка (C1).
8. **Личный инфинитив учим трижды.** Сначала готовое `pediu para eu ligar` (B1), потом `para as pessoas entenderem` как цель, просьба и предложение (B2). Это
   собственное средство языка: оно часто заменяет `subjuntivo`.
9. **Речь и письмо показываем рядом и не называем одно неверным.** `Vou levar ele` и `vou levá-lo`, `me diga` и `diga-me`, `a casa que eu moro` и `a casa em que
   moro`. Говорить учим первым, писать — вторым. `Dir-se-ia` и `fizera` только узнаём.
10. **Расхождения с Itam.:** прошедшее `comi`, повеление «поймите» и `estou com fome` стоят в A1 (там A2 или не названы), уменьшительные остались в A2, как там.
    Косвенная речь у нас растянута на B1 и B2.
11. **Форма стоит там, где её и правда говорят или пишут.** Просьбу коллеге пересказываем через `pediu para mandarmos`, а не `pediu que mandássemos`.
    `Fosse assim` живёт в эссе и договоре, `dir-se-á` — в договоре, а не в переговорах и не в словах сочувствия.
12. **Сознательно не вошли:** `vós`; полная таблица `tu`; `houvera feito`; `o` с глаголом в форме `no`, `na` (`fizeram-no`) кроме узнавания; список двойных причастий; правила дефиса
    и ударного знака (место им в уроках письма); закрытые и открытые гласные (`avô`, `avó`: место в уроках звука).

## Темы

| id | Название · форма | Уровень | Уроков | Нужно раньше | Путают с | Источник | Статус |
|---|---|---|---|---|---|---|---|
| pt.verb.ser | Eu sou a Ana, ela é médica · ser: кто это | A1 | 1 | — | pt.verb.estar-ficar | Cib. 24877 | сверено |
| pt.pron.voce | Você, o senhor, a senhora, vocês · как обратиться | A1 | 1 | pt.verb.ser | pt.pron.a-gente | Cib. 24052, 4430 | сверено |
| pt.ask.words | Quem é? Onde você mora? Quanto custa? · вопрос со словом и голосом | A1 | 3 | pt.verb.ser | pt.ask.qual | Itam. Básico I | проверить |
| pt.prep.de-em | Sou do Brasil, moro em Lisboa, vou do centro ao porto · de, em, a и артикль вместе | A1 | 2 | pt.verb.ser | pt.verb.ir | Cib. 27390, 11369 | сверено |
| pt.verb.pres-reg | Moro, falo, aprendo · настоящее: правильные глаголы | A1 | 2 | pt.pron.voce | pt.verb.pres-irr | Itam. Básico I | проверить |
| pt.phrase.nao | Não, não falo; falo, sim · отказ и ответ глаголом | A1 | 1 | pt.verb.pres-reg | pt.phrase.nunca | Память | проверить |
| pt.noun.gender | O professor, a professora, o artista, a artista · род | A1 | 1 | pt.verb.ser | pt.adj.agree | FLiP Género; Cib. 11369 | сверено |
| pt.num.numbers | Dois, duas, meia; segunda rua, terceiro andar · сколько и который | A1 | 2 | — | pt.num.time | Itam. Básico I; FLiP Nomes numerais | проверить |
| pt.verb.ter | Tenho um irmão, tenho trinta anos · ter: семья и возраст | A1 | 2 | pt.pron.voce | pt.verb.tem | Itam. Básico I | проверить |
| pt.det.poss | Meu, minha, seu; o telefone dele · чей | A1 | 2 | pt.noun.gender | pt.pron.para-mim | Cib. 36922, 29320 | сверено |
| pt.noun.plural | Irmãos, dois pães, três cafés, pastéis · много одинаковых | A1 | 2 | pt.noun.gender | pt.adj.agree | Cib. 5554, 28540 | сверено |
| pt.det.demonstr | Isso aqui, aquele ali; esse azul, o de listras · показать вещь | A1 | 2 | pt.noun.gender | pt.pron.isso | Cib. 31533 | сверено |
| pt.adj.agree | Uma mesa grande e branca · прилагательное после имени и в его роде | A1 | 1 | pt.noun.gender | pt.adj.position | Cib. 26245 | сверено |
| pt.verb.tem | Tem uma mesa, não tem elevador; há · что есть и чего нет | A1 | 1 | pt.verb.ter | pt.verb.ter | Itam. Básico II | проверить |
| pt.verb.estar-ficar | A chave está na mesa, o banco fica ao lado · где это | A1 | 2 | pt.prep.de-em, pt.verb.tem | pt.verb.ser | Cib. 31032, 32584 | сверено |
| pt.art.um-o | Tem um parque… o parque é grande · впервые и снова | A1 | 1 | pt.verb.tem | pt.det.demonstr | FLiP Artigo | сверено |
| pt.verb.gostar | Gosto de café, gosto do mar · gostar всегда с de | A1 | 1 | pt.prep.de-em | pt.verb.prep-verbs | Cib. 25940, 14125 | сверено |
| pt.verb.inf | Gosto de ler, sei nadar, posso ir · глагол и инфинитив | A1 | 2 | pt.verb.gostar | pt.verb.inf-pess | Память | проверить |
| pt.verb.pres-irr | Quero, posso, faço, saio, vou · настоящее: частые неправильные | A1 | 2 | pt.verb.pres-reg | pt.verb.pres-reg | Itam. Básico I | проверить |
| pt.prep.com | Com leite, sem açúcar; comigo, com ela · с чем, без чего, с кем | A1 | 2 | pt.verb.pres-reg | pt.pron.para-mim | FLiP Preposição, Pronome | сверено |
| pt.det.quantity | Um quilo de tomate, muito, pouco, nada · сколько | A1 | 2 | pt.noun.gender | pt.adv.degree | Память | проверить |
| pt.verb.imp-dir | Siga reto, vire à direita · понять указание | A1 | 1 | pt.verb.estar-ficar | pt.verb.imp | Itam. Básico II | проверить |
| pt.verb.ir | Vou ao banco, vou para casa · ir, a и para | A1 | 1 | pt.prep.de-em | pt.verb.ir-inf | Память | проверить |
| pt.num.time | São três horas, às sete, na segunda, dia 5 · час, день, дата | A1 | 2 | pt.num.numbers, pt.prep.de-em | pt.adv.time-point | MRPR 9.2; Senado crase | сверено |
| pt.adv.freq | Sempre, todo dia, às vezes, três vezes por dia · как часто | A1 | 2 | pt.verb.pres-reg | pt.adv.ha-faz | Cib. 23627 | сверено |
| pt.verb.reflex | Me levanto, me visto; eu acordo · где нужно me, а где нет | A1 | 1 | pt.verb.pres-irr | pt.verb.quebrou | Cib. 38103 | проверить |
| pt.pron.a-gente | A gente vai? Vamos? · мы в разговоре | A1 | 1 | pt.pron.voce, pt.verb.pres-irr | pt.verb.quem | Cib. 38240 | сверено |
| pt.verb.estar-com | Estou com dor de cabeça, com fome · что со мной | A1 | 1 | pt.verb.estar-ficar, pt.prep.com | pt.verb.ter | Память | проверить |
| pt.verb.ter-que | Tenho que ir, preciso de ajuda, não precisa · надо | A1 | 2 | pt.verb.ter, pt.verb.inf | pt.verb.dever | Cib. 14247 | проверить |
| pt.phrase.ask-do | Você pode me ajudar? Me dá um copo? · попросить | A1 | 1 | pt.verb.pres-irr | pt.phrase.permission | Cib. 38103 | проверить |
| pt.verb.perf | Comi, falei, fui, estive, fiz · что было и закончилось | A1 | 2 | pt.verb.pres-irr | pt.verb.imperf | Cib. 35594, 34390 | сверено |
| pt.verb.ir-inf | Vou viajar, vai chover · что собираюсь и что будет | A2 | 2 | pt.verb.ir, pt.verb.inf | pt.verb.subj-fut | Itam. Básico I | проверить |
| pt.adv.time-point | Daqui a uma semana, do dia 3 ao dia 5 · когда и на какой срок | A2 | 2 | pt.num.time | pt.adv.ha-faz | Cib. 36633 | сверено |
| pt.verb.weather | Está frio, está chovendo, faz sol · погода | A2 | 1 | pt.verb.estar-ficar | pt.verb.tem | Память | проверить |
| pt.verb.estar-ger | Está lendo agora · estar и -ndo | A2 | 2 | pt.verb.estar-ficar, pt.verb.pres-irr | pt.verb.pres-reg | Cib. 27574 | сверено |
| pt.conn.porque | Porque, é que, por isso, então · причина и решение | A2 | 2 | pt.verb.pres-irr | pt.conn.como | Cib. 33811; MRPR 9.2 | сверено |
| pt.adj.compar | Mais barato do que, melhor, o mais perto · сравнить | A2 | 3 | pt.adj.agree | pt.adj.compar-b2 | FLiP Graus; Cib. 34152, 22311 | сверено |
| pt.pron.obj | Vou levar; vou levar ele; vou levá-lo · не повторять имя вещи | A2 | 2 | pt.art.um-o | pt.pron.para-mim | Cib. 21445 | сверено |
| pt.noun.dimin | Um cafezinho, pertinho, um minutinho · маленькое, милое, мягкое | A2 | 1 | pt.noun.gender | — | Cib. 18574; Itam. Básico II | сверено |
| pt.pron.para-mim | Te dou, dou para ela; faz isso para mim? · кому и для кого | A2 | 2 | pt.pron.voce | pt.pron.obj | Cib. 21445 | проверить |
| pt.verb.ja | Já fiz, ainda não fiz; você já foi à Bahia? · уже, ещё нет, доводилось | A2 | 2 | pt.verb.perf | pt.verb.ter-part | Cib. 34390 | сверено |
| pt.verb.imp | Põe a mesa, tome um por dia, não tome · попросить, указать, запретить | A2 | 3 | pt.verb.pres-irr | pt.verb.subj-pres | Cib. 24052, 10520 | сверено |
| pt.prep.route | Pela ponte, até a praça, depois do sinal · каким путём | A2 | 1 | pt.verb.ir | pt.prep.por-para | Cib. 38873, 27390 | сверено |
| pt.adv.duration | Leva uma hora, fiquei três dias, por dez anos · сколько длится | A2 | 2 | pt.num.time, pt.verb.perf | pt.adv.ha-faz | Память | проверить |
| pt.phrase.permission | Posso…? Poderia…? Queria… · попросить вежливо | A2 | 1 | pt.phrase.ask-do | pt.verb.cond | Cib. 11484 | сверено |
| pt.verb.da-para | Dá para pagar aqui? Não pode fumar · можно и нельзя | A2 | 2 | pt.verb.inf | pt.phrase.permission | Cib. 34808 | сверено |
| pt.verb.perf-irr | Veio, teve, pôs, disse, trouxe · законченное: частые неправильные | A2 | 2 | pt.verb.perf | pt.verb.subj-fut | Cib. 34179, 35594 | сверено |
| pt.verb.describe | É alto, usa óculos, parece com a mãe · как выглядит человек | A2 | 2 | pt.verb.ter, pt.adj.agree | pt.verb.ser-estar | Память | проверить |
| pt.verb.ser-estar | Ela é calma, hoje está nervosa · какой он и что с ним | A2 | 1 | pt.verb.estar-ficar, pt.adj.agree | pt.verb.ser-estar-ficar | Cib. 24877 | сверено |
| pt.adv.ha-faz | Há dez anos, faz três dias que dói, desde ontem · когда это было и с каких пор | A2 | 2 | pt.verb.perf | pt.adv.duration | MRPR 9.2; Cib. 35726 | сверено |
| pt.verb.imperf | Morava perto, a gente brincava, era · как было раньше | A2 | 1 | pt.verb.perf-irr | pt.verb.perf | Cib. 35594 | сверено |
| pt.adv.degree | Muito caro, dói bastante, caro demais · насколько | A2 | 2 | pt.det.quantity | pt.det.quantity | FLiP Advérbio | сверено |
| pt.conn.time | Quando, antes de comer, depois que saí · что раньше, что потом | A2 | 3 | pt.verb.inf | pt.conn.para-que | MRPR 9.2 | сверено |
| pt.verb.ficar | Fiquei triste, ficou caro, virou bar · стать | A2 | 2 | pt.verb.ser-estar, pt.verb.perf | pt.verb.estar-ficar | Cib. 31032, 37657 | сверено |
| pt.phrase.react | Que bom! Que pena! Melhoras! Eu também · отозваться и пожелать | A2 | 2 | pt.verb.pres-irr | pt.verb.subj-desejo | Память | проверить |
| pt.adv.how | Rapidamente, por telefone, com cuidado · как и чем делаю | A2 | 1 | pt.adj.agree | pt.adj.agree | FLiP Advérbio | сверено |
| pt.conn.rel-que | O apartamento que fica no centro · que после имени | A2 | 1 | pt.art.um-o | pt.conn.rel-onde | Cib. 28632 | сверено |
| pt.prep.para | Para abrir uma conta, para sexta · зачем и к какому сроку | A2 | 2 | pt.verb.inf | pt.prep.por-para | MRPR 9.2; Cib. 32802 | сверено |
| pt.verb.quebrou | O celular quebrou, a porta não abre · сломалось само, без se | A2 | 1 | pt.verb.perf | pt.verb.reflex | Cib. 35919 | проверить |
| pt.verb.imperf-perf | Eu dormia quando o telefone tocou · что шло и что случилось | A2 | 2 | pt.verb.imperf, pt.verb.perf-irr | pt.verb.mqp | Cib. 35594 | сверено |
| pt.phrase.nunca | Não conheço ninguém, nunca fui, ninguém veio · двойное отрицание | B1 | 1 | pt.phrase.nao, pt.verb.ja | pt.phrase.nao | Cib. 10307 | сверено |
| pt.verb.peri | Costumava ir, parei de fumar, continuo estudando · привычка, конец, продолжение | B1 | 3 | pt.verb.imperf, pt.verb.estar-ger | pt.verb.imperf | Cib. 11626 | проверить |
| pt.verb.mqp | Já tinha saído, como tínhamos combinado · что было ещё раньше | B1 | 2 | pt.verb.imperf-perf | pt.verb.ter-part | Cib. 36426 | сверено |
| pt.conn.como | Como chovia, por causa do trânsito · причина впереди | B1 | 2 | pt.conn.porque | pt.conn.causa | MRPR 9.2 | сверено |
| pt.conn.rel-onde | A cidade onde nasci, o que acontece, quem · место, событие, человек | B1 | 1 | pt.conn.rel-que | pt.conn.rel-prep | Cib. 34035 | сверено |
| pt.phrase.achar | Achei chato, acho que sim, para mim · впечатление и мнение | B1 | 2 | pt.verb.perf | pt.verb.subj-duvida | Память | проверить |
| pt.verb.quem | Aqui se come tarde, a gente faz, assaltaram a loja · когда неважно, кто | B1 | 2 | pt.pron.a-gente | pt.verb.passiva | Cib. 35919, 31204; Senado concordância | сверено |
| pt.prep.por-para | Fiz por você, é para você; pelo trabalho · por и para | B1 | 3 | pt.prep.para, pt.prep.route | pt.prep.para | Cib. 38873 | проверить |
| pt.phrase.e-melhor | É melhor levar flores, não precisa, vale a pena · как принято и как не стоит | B1 | 1 | pt.verb.inf | pt.verb.subj-aval | Память | проверить |
| pt.conn.indireto | Ele disse que vem, perguntou se, segundo o jornal · чужие слова | B1 | 3 | pt.verb.imperf | pt.conn.indireto-past | Cib. 16346; Itam. Interm. I | сверено |
| pt.verb.pedir-para | Ela pediu para você ligar, para eu fazer · передать просьбу | B1 | 2 | pt.verb.inf | pt.verb.subj-imp | Cib. 31612; MRPR 9.2 | сверено |
| pt.verb.subj-fut | Se der, quando eu chegar, assim que puder · если и когда о будущем | B1 | 3 | pt.verb.perf-irr, pt.verb.ir-inf | pt.verb.inf-pess, pt.verb.subj-pres | Cib. 34179, 18892, 34437 | сверено |
| pt.ask.indireta | Você sabe se tem trem? Não sei quando sai · вопрос внутри фразы | B1 | 2 | pt.ask.words | pt.conn.indireto | Память | проверить |
| pt.verb.ter-part | Tem vazado, tenho ligado todo dia · в последнее время и не раз | B1 | 1 | pt.verb.ja, pt.adv.ha-faz | pt.verb.perf | Cib. 34390 | сверено |
| pt.verb.dever | Deve chegar logo, pode cair, deve ter ficado chateado · вероятно | B1 | 3 | pt.verb.ter-que | pt.verb.ter-que | Cib. 38877 | сверено |
| pt.verb.estar-part | Está quebrado, veio rasgado, falta assinar · в каком состоянии вещь | B1 | 2 | pt.verb.ser-estar, pt.verb.quebrou | pt.verb.passiva | Cib. 12951 | проверить |
| pt.verb.subj-pres | Prefiro que troquem, sugiro que fale · чего хочу от другого | B1 | 2 | pt.verb.imp | pt.verb.pedir-para | Cib. 15156, 13659 | проверить |
| pt.verb.passiva | O pedido é analisado, foi entregue · с кем это сделали | B1 | 3 | pt.verb.estar-part | pt.verb.quem | FLiP Agente da passiva; Cib. 12951 | сверено |
| pt.conn.para-que | Antes que feche, até que assinem, para que não queime · срок и цель с que | B1 | 3 | pt.verb.subj-pres, pt.conn.time | pt.verb.subj-fut | Cib. 13659 | сверено |
| pt.verb.prep-verbs | Aprendi a, preciso de, cuido de · глагол со своим предлогом | B1 | 2 | pt.verb.gostar | pt.verb.gostar | Cib. 25940; MRPR 9.2 | сверено |
| pt.verb.cond | Gostaria, poderia, deveria · вежливо, мягко, предположительно | B1 | 3 | pt.phrase.permission | pt.verb.imperf | Cib. 24097, 11484 | сверено |
| pt.conn.resultado | Portanto, graças a isso, por exemplo · к чему привело и чем доказать | B1 | 2 | pt.conn.porque | pt.conn.consecutivas | MRPR 9.2 | проверить |
| pt.ask.qual | Qual é o horário? Que horário vocês têm? · qual и que | B1 | 1 | pt.ask.words | pt.ask.words | Память | проверить |
| pt.num.approx | Mais de cem, uns vinte, metade, a maioria · примерно и какая часть | B1 | 3 | pt.adj.compar, pt.num.numbers | pt.adj.compar-b2 | Senado concordância; MRPR 9.2 | сверено |
| pt.prep.em-vez-de | Em vez de comprar, alugo · вместо и кроме | B1 | 1 | pt.verb.inf | pt.conn.contraste | Память | проверить |
| pt.verb.subj-duvida | Acho que é; não acho que seja; talvez seja · уверен и не уверен | B1 | 1 | pt.verb.subj-pres, pt.phrase.achar | pt.verb.modo-fact | Cib. 37293, 34155 | проверить |
| pt.verb.subj-aval | É importante que tenha luz, me irrita que gritem · оценка события | B1 | 2 | pt.verb.subj-pres | pt.phrase.e-melhor | Cib. 13659, 36077 | проверить |
| pt.conn.se-irreal | Se eu fosse você, se eu pudesse, moraria · чего нет сейчас | B1 | 3 | pt.verb.cond, pt.verb.perf-irr | pt.verb.subj-fut | Cib. 35857 | сверено |
| pt.conn.embora | Mesmo sendo difícil, apesar disso; embora seja · вопреки известному | B1 | 1 | pt.verb.subj-pres | pt.conn.mesmo-que | Cib. 37765, 36807 | сверено |
| pt.verb.subj-desejo | Tomara que dê certo, espero que venha · надежда | B1 | 1 | pt.verb.subj-pres | pt.phrase.react | Cib. 19721 | проверить |
| pt.conn.time-b2 | Assim que entrei, depois de sair, só depois que secar · связать события | B2 | 2 | pt.conn.time, pt.verb.mqp | pt.conn.time | MRPR 9.2 | сверено |
| pt.conn.rel-prep | A casa em que moro, a pessoa com quem falei · предлог перед que | B2 | 2 | pt.conn.rel-onde, pt.verb.prep-verbs | pt.conn.rel-onde | Cib. 25940, 19156; MRPR 9.2 | сверено |
| pt.adj.position | Um velho amigo, um amigo velho · место прилагательного | B2 | 1 | pt.adj.agree | pt.adj.agree | Cib. 26245 | сверено |
| pt.conn.causa | Já que, uma vez que, devido a · причина известная и названная | B2 | 3 | pt.conn.como | pt.conn.como | MRPR 9.2 | сверено |
| pt.conn.indireto-past | Disse que ia mandar, que mandaria; perguntou se eu tinha comido · пересказ в прошлом | B2 | 3 | pt.conn.indireto, pt.verb.cond, pt.verb.mqp | pt.conn.indireto | Cib. 16346, 24097 | сверено |
| pt.verb.inf-pess | Para as peças secarem, pediu para mandarmos · инфинитив со своим лицом | B2 | 3 | pt.verb.pedir-para | pt.verb.subj-fut | Senado infinitivo; Cib. 32802, 18892 | сверено |
| pt.verb.subj-imp | Se importaria se eu saísse? Gostaria que revissem o caso · imperfeito do subjuntivo | B2 | 2 | pt.conn.se-irreal, pt.verb.subj-pres | pt.verb.pedir-para | Cib. 36077 | сверено |
| pt.noun.nominal | A subida dos preços, o fechamento · событие одним именем | B2 | 2 | pt.noun.gender | pt.noun.abstrato | Память | проверить |
| pt.verb.modo-fact | É claro que é; nega que seja; não me parece que seja · что утверждаю, а что нет | B2 | 3 | pt.verb.subj-duvida | pt.verb.nao-que | Cib. 34155 | проверить |
| pt.phrase.e-que | O que eu preciso é dormir, foi ontem que · выделить главное | B2 | 2 | pt.conn.rel-onde | pt.phrase.topico | FLiP Expressões de realce; Cib. 35744 | сверено |
| pt.adj.compar-b2 | O dobro do preço, bem mais caro, quanto mais cedo, melhor · насколько велика разница | B2 | 3 | pt.adj.compar, pt.num.approx, pt.verb.subj-fut | pt.adj.compar | Cib. 39210, 34152 | сверено |
| pt.conn.marcadores | Ou seja, por falar nisso, em primeiro lugar · показать ход речи | B2 | 3 | pt.conn.resultado | pt.conn.fio | Itam. Interm. I | проверить |
| pt.pron.formal | Venho informá-lo, solicito-lhe; à empresa · письмо с o, lhe и à | B2 | 1 | pt.pron.obj, pt.pron.para-mim | pt.pron.obj | MRPR 9.2; Senado crase | сверено |
| pt.conn.consecutivas | Tão tarde que, de modo que, tanto que · следствие | B2 | 2 | pt.conn.resultado | pt.conn.para-que | Cib. 38117; MRPR 9.2 | сверено |
| pt.verb.ficar-de | Ficaram de ligar e não ligaram · обещали и не сделали | B2 | 1 | pt.verb.ficar | pt.verb.ficar | Память | проверить |
| pt.verb.comp-subj | Espero que tenham resolvido; quando tiverem terminado; terei lido · к сроку уже готово | B2 | 2 | pt.verb.subj-fut, pt.verb.subj-desejo, pt.verb.estar-part | pt.verb.ter-part | Cib. 11966, 38044, 36077 | сверено |
| pt.conn.cond-b2 | Desde que, contanto que, caso, a não ser que · условие и исключение | B2 | 2 | pt.conn.para-que | pt.verb.subj-fut | Cib. 13659, 32448; MRPR 9.2 | сверено |
| pt.verb.tornar-se | Passei a coordenar, acabei assumindo, me tornei · кем стал в итоге | B2 | 1 | pt.verb.ficar, pt.verb.peri | pt.verb.ficar | Cib. 37657 | проверить |
| pt.phrase.talvez | Talvez vá, provavelmente vou, pode ser que · степень вероятности | B2 | 2 | pt.verb.subj-duvida, pt.verb.dever | pt.verb.dever | Cib. 37293 | проверить |
| pt.conn.contraste | Enquanto, já, por outro lado; não caro, mas sim longo · противопоставить | B2 | 2 | pt.conn.embora | pt.conn.mesmo-que | MRPR 9.2 | проверить |
| pt.conn.mesmo-que | Mesmo que seja, por mais que, apesar de vocês terem · уступить | B2 | 2 | pt.conn.embora, pt.verb.inf-pess | pt.conn.embora | Cib. 36807, 38147 | сверено |
| pt.pron.isso | Isso, disso, o mesmo, o que eu disse · к чему отсылает короткое слово | B2 | 1 | pt.det.demonstr | pt.det.demonstr | Cib. 31533 | проверить |
| pt.phrase.reacao | Pois é, imagina, sei lá, que nada · отклик, согласие, отказ | B2 | 2 | pt.phrase.react | pt.phrase.ironia | Память | проверить |
| pt.verb.ser-estar-ficar | É chato, está chato, ficou chato · что меняет глагол | B2 | 1 | pt.verb.ser-estar, pt.verb.ficar | pt.verb.ser-estar | Cib. 31032, 24877 | сверено |
| pt.verb.deixar | Isso me deixou triste, faz o leitor sentir · что вызвало чувство или действие | B2 | 2 | pt.verb.ficar, pt.pron.obj | pt.verb.ficar | MRPR 9.2; Senado infinitivo | проверить |
| pt.conn.se-passado | Se eu tivesse sabido, teria ido; devia ter ligado · чего не случилось | B2 | 2 | pt.conn.se-irreal, pt.verb.mqp | pt.conn.se-irreal | Cib. 35857 | сверено |
| pt.phrase.oral | Cê tá, pra, num sei; Vai? Vou · слитно и с пропуском | B2 | 2 | pt.phrase.reacao | pt.phrase.registro | Память | проверить |
| pt.conn.rel-modo | Uma palavra que significa; uma palavra que signifique · известная вещь и искомая | B2 | 1 | pt.conn.rel-prep, pt.verb.subj-pres | pt.conn.rel-prep | Cib. 34155 | сверено |
| pt.phrase.topico | Esse filme, eu já vi · тема впереди | B2 | 1 | pt.pron.obj | pt.phrase.e-que | Память | проверить |
| pt.phrase.ironia | Se eu te contasse…; que beleza, hein? · недосказать и сказать наоборот | C1 | 3 | pt.phrase.reacao | pt.phrase.matiz | Память | проверить |
| pt.verb.conjetura | Terá saído, teria seus motivos, deve ter querido · догадка любой силы | C1 | 2 | pt.verb.dever, pt.verb.comp-subj | pt.phrase.talvez | Cib. 24097, 38044 | сверено |
| pt.verb.imperf-modal | Eu queria propor, vinha pensando em, vamos fechando · время ради такта | C1 | 3 | pt.verb.cond, pt.verb.imperf | pt.verb.cond | Cib. 11484 | проверить |
| pt.phrase.registro | Dá uma mão? Agradeceria se pudesse… · одно и то же разным тоном | C1 | 2 | pt.pron.formal, pt.phrase.oral | pt.pron.colocacao | Itam. Avançado I | проверить |
| pt.pron.colocacao | Me diga, diga-me, não me diga; dir-se-á · место местоимения как знак тона | C1 | 2 | pt.pron.formal | pt.phrase.registro | MRPR 9.2; Cib. 38103, 29247 | сверено |
| pt.adv.evid | Supostamente, teria dito, alegou que · чужая мысль без поручительства | C1 | 3 | pt.verb.modo-fact, pt.conn.indireto-past | pt.verb.conjetura | Cib. 24097 | сверено |
| pt.conn.rel-c1 | Cuja causa, o qual, o que surpreende · длинная связь без повтора | C1 | 3 | pt.conn.rel-prep, pt.pron.isso | pt.conn.rel-prep | Cib. 29762, 28632 | сверено |
| pt.verb.reduzidas | Terminada a reunião, sendo assim, por ter chegado · оборот вместо придаточного | C1 | 2 | pt.verb.passiva, pt.conn.time-b2 | pt.conn.time-b2 | Cib. 38793; MRPR 9.2 | сверено |
| pt.phrase.matiz | Meio lento, nada mal, digamos · преуменьшить и смягчить | C1 | 3 | pt.adv.degree, pt.phrase.reacao | pt.phrase.ironia | Память | проверить |
| pt.phrase.foco | Disso eu não sabia; imagino o quanto doeu; só ele é que · сила порядка слов | C1 | 3 | pt.phrase.e-que, pt.phrase.topico | pt.phrase.topico | FLiP Colocação, Realce | проверить |
| pt.conn.como-se | Como se soubesse; nem que fosse rico · сравнить с небывалым | C1 | 2 | pt.conn.se-irreal | pt.conn.se-irreal | Cib. 38583 | проверить |
| pt.conn.fio | Dito isso, voltando ao assunto, em resumo · держать нить | C1 | 3 | pt.conn.marcadores | pt.conn.marcadores | Itam. Avançado I | проверить |
| pt.conn.limite | A menos que, salvo se, na medida em que · граница утверждения | C1 | 2 | pt.conn.cond-b2 | pt.conn.cond-b2 | Память | проверить |
| pt.noun.abstrato | O fato de existirem, o viver, o imprevisível · мысль как предмет | C1 | 2 | pt.noun.nominal, pt.verb.inf-pess | pt.noun.nominal | Cib. 21756 | сверено |
| pt.verb.nao-que | Não é que eu não queira; não porque seja caro, mas… · отвергнуть причину | C1 | 2 | pt.verb.modo-fact, pt.conn.contraste | pt.conn.causa | Cib. 35039 | сверено |
| pt.conn.contra-c1 | Contudo, se bem que, ao passo que, ainda assim · уравновесить | C1 | 2 | pt.conn.mesmo-que, pt.conn.contraste | pt.conn.contraste | MRPR 9.2; Cib. 36807 | сверено |
| pt.conn.concessao | Pode até ser, mas…; custe o que custar; seja como for · допустить чужое | C1 | 2 | pt.conn.mesmo-que | pt.conn.mesmo-que | Память | проверить |
| pt.conn.causa-c1 | Daí o aumento, à medida que, por culpa de · вывод и связь причин | C1 | 1 | pt.conn.consecutivas, pt.conn.causa | pt.conn.consecutivas | MRPR 9.2 | проверить |
| pt.ask.c1 | Como é que…? Será que…? E se a gente visse assim? · вопрос, который ведёт | C1 | 2 | pt.ask.indireta, pt.conn.se-irreal | pt.ask.indireta | Память | проверить |
| pt.verb.peri-c1 | Vem crescendo, foi caindo, acabou parando · скорость и итог перемены | C1 | 1 | pt.verb.peri | pt.verb.ter-part | Cib. 37922, 37839 | сверено |
| pt.verb.oficial | Observou-se, trata-se de, o locatário deverá · безличный деловой язык | C1 | 2 | pt.verb.quem, pt.verb.passiva | pt.verb.quem | MRPR 9.2; Senado concordância | сверено |
| pt.verb.subj-tempos | Seria bom que você acrescentasse, duvido que tenha sido · согласовать времена | C1 | 2 | pt.verb.subj-imp, pt.verb.comp-subj | pt.verb.subj-imp | Cib. 36077 | сверено |
| pt.conn.cond-c1 | Fosse assim, …; a persistir o atraso · условие без se | C1 | 2 | pt.conn.se-passado, pt.conn.cond-b2 | pt.conn.se-passado | Cib. 33659, 37151 | сверено |
| pt.phrase.ritmo | Liguei, insisti, voltei a ligar · ряд без союзов и с союзами | C1 | 2 | pt.phrase.e-que | — | Память | проверить |
| pt.verb.relato | Aí entra meu chefe; e agora, o que ia fazer? · приблизить прошлое, войти в мысли героя | C1 | 2 | pt.verb.imperf-perf, pt.conn.indireto-past | pt.verb.imperf-modal | Cib. 34345 | проверить |

## Уроки

| Урок | Занятие | Зачем здесь |
|---|---|---|
| A1.1.1/2 | pt.verb.ser#1 | Назвать себя и другого: sou, é |
| A1.1.1/4 | pt.pron.voce#1 | Обратиться к другу и к незнакомому |
| A1.1.1/6 | pt.ask.words#1 | Спросить, кто это: quem é? |
| A1.1.2/2 | pt.prep.de-em#1 | Откуда я и где живу |
| A1.1.2/4 | pt.verb.pres-reg#1 | Сказать: живу, говорю, учу |
| A1.1.2/6 | pt.phrase.nao#1 | Ответить «нет» и сказать «не говорю» |
| A1.1.3/2 | pt.verb.pres-reg#2 | Где кто работает и учится |
| A1.1.3/4 | pt.ask.words#2 | Спросить голосом и словом |
| A1.1.3/6 | pt.noun.gender#1 | Назвать профессию мужчины и женщины |
| A1.1.4/2 | pt.num.numbers#1 | Продиктовать номер, шесть как meia |
| A1.1.4/4 | pt.verb.ter#1 | Сказать возраст через ter |
| A1.1.4/6 | pt.det.poss#1 | Мой, ваш номер и адрес |
| A1.2.1/2 | pt.verb.ter#2 | Сказать, кто у меня есть |
| A1.2.1/4 | pt.det.poss#2 | Его сестра: a irmã dele |
| A1.2.1/6 | pt.noun.plural#1 | Один брат, два брата: irmãos |
| A1.2.2/2 | pt.det.demonstr#1 | Показать вещь здесь и там |
| A1.2.2/4 | pt.adj.agree#1 | Назвать цвет и размер вещи |
| A1.2.2/6 | mix: pt.det.poss, pt.det.demonstr | Спросить, чья эта вещь |
| A1.2.3/2 | pt.verb.tem#1 | Что есть в квартире, чего нет |
| A1.2.3/4 | pt.verb.estar-ficar#1 | Где ключи и где кухня |
| A1.2.3/6 | pt.art.um-o#1 | Впервые um, дальше o |
| A1.2.4/2 | pt.verb.gostar#1 | Что нравится мне и другому |
| A1.2.4/4 | pt.verb.inf#1 | Назвать любимое действие |
| A1.2.4/6 | pt.verb.inf#2 | Умею и не умею: sei nadar |
| A1.3.1/2 | pt.verb.pres-irr#1 | Сказать, чего хочу: quero |
| A1.3.1/4 | pt.prep.com#1 | С молоком, без сахара |
| A1.3.1/6 | pt.noun.plural#2 | Заказать: dois pães, dois pastéis |
| A1.3.2/2 | pt.det.quantity#1 | Назвать вес: um quilo de |
| A1.3.2/4 | pt.ask.words#3 | Спросить цену и сколько штук |
| A1.3.2/6 | pt.det.quantity#2 | Много, мало, ничего не осталось |
| A1.3.3/2 | pt.verb.estar-ficar#2 | Рядом, напротив: fica em frente |
| A1.3.3/4 | pt.verb.imp-dir#1 | Понять siga и vire |
| A1.3.3/6 | pt.verb.ir#1 | Сказать, куда иду |
| A1.3.4/2 | pt.num.time#1 | Во сколько отходит поезд |
| A1.3.4/4 | pt.prep.de-em#2 | Откуда и куда еду |
| A1.3.4/6 | mix: pt.verb.ir, pt.num.time | На чём еду и во сколько |
| A1.4.1/2 | pt.verb.pres-irr#2 | Что делаю каждый день: faço, saio |
| A1.4.1/4 | pt.adv.freq#1 | Как часто: todo dia, às vezes |
| A1.4.1/6 | pt.verb.reflex#1 | Просыпаюсь, встаю, одеваюсь |
| A1.4.2/2 | mix: pt.verb.pres-irr, pt.verb.inf | Могу или не могу прийти |
| A1.4.2/4 | pt.pron.a-gente#1 | Предложить вместе: a gente vai? |
| A1.4.2/6 | pt.num.time#2 | Назвать день и число |
| A1.4.3/2 | pt.verb.estar-com#1 | Что болит: estou com dor |
| A1.4.3/4 | pt.verb.ter-que#1 | Сказать, что мне надо |
| A1.4.3/6 | pt.phrase.ask-do#1 | Попросить: você pode me ajudar? |
| A1.4.4/2 | pt.verb.perf#1 | Что я сделал вчера |
| A1.4.4/4 | pt.verb.perf#2 | Где был: fui, estive |
| A1.4.4/6 | mix: pt.verb.perf, pt.ask.words, pt.phrase.nao | Спросить о вчерашнем, сказать «не ходил» |
| A2.1.1/2 | pt.verb.ir-inf#1 | Что собираюсь сделать |
| A2.1.1/4 | pt.verb.ir-inf#2 | Что произойдёт завтра |
| A2.1.1/6 | pt.adv.time-point#1 | Завтра, через неделю: daqui a |
| A2.1.2/2 | pt.verb.weather#1 | Холодно, идёт дождь |
| A2.1.2/4 | pt.verb.estar-ger#1 | Сейчас идёт, а обычно сухо |
| A2.1.2/6 | pt.conn.porque#1 | Дождь, поэтому останемся дома |
| A2.1.3/2 | pt.adj.compar#1 | Сравнить две куртки |
| A2.1.3/4 | pt.pron.obj#1 | Не повторять название: vou levar |
| A2.1.3/6 | pt.det.demonstr#2 | Вот эту, синюю: essa azul |
| A2.1.4/2 | pt.noun.dimin#1 | Пригласить мягко: um cafezinho? |
| A2.1.4/4 | pt.conn.porque#2 | Объяснить отказ: é que… |
| A2.1.4/6 | pt.pron.para-mim#1 | Кому дарю и что приношу |
| A2.1.5/2 | pt.verb.ter-que#2 | Что надо и чего не надо |
| A2.1.5/4 | pt.verb.ja#1 | Уже сделано, ещё нет |
| A2.1.5/6 | pt.verb.imp#1 | Попросить прямо: põe a mesa |
| A2.2.1/2 | pt.verb.imp#2 | Дать указания: segue, vira |
| A2.2.1/4 | pt.prep.route#1 | Через мост, мимо, до площади |
| A2.2.1/6 | pt.num.numbers#2 | Вторая улица, третий этаж |
| A2.2.2/2 | pt.adj.compar#2 | Быстрее, дешевле, так же удобно |
| A2.2.2/4 | pt.adj.compar#3 | Самый дешёвый, самый неудобный |
| A2.2.2/6 | pt.adv.duration#1 | Сколько занимает дорога: leva |
| A2.2.3/2 | pt.phrase.permission#1 | Вежливо попросить и спросить: posso? |
| A2.2.3/4 | pt.adv.time-point#2 | С третьего по пятое |
| A2.2.3/6 | pt.verb.da-para#1 | Что можно в этом отеле |
| A2.2.4/2 | pt.verb.perf-irr#1 | Понять, что изменилось: houve, veio |
| A2.2.4/4 | mix: pt.verb.ter-que, pt.ask.words | Спросить, что теперь делать |
| A2.2.4/6 | pt.verb.da-para#2 | Понять запрет: não pode |
| A2.2.5/2 | pt.verb.perf-irr#2 | События поездки по порядку |
| A2.2.5/4 | pt.adv.duration#2 | Fiquei três dias: сколько длилось |
| A2.2.5/6 | mix: pt.verb.perf-irr, pt.verb.gostar | Каким всё оказалось: gostei de |
| A2.3.1/2 | pt.verb.describe#1 | Рост, волосы, одежда |
| A2.3.1/4 | pt.verb.ser-estar#1 | Какой характер, а не настроение |
| A2.3.1/6 | pt.verb.describe#2 | На кого похож: parece com |
| A2.3.2/2 | pt.adv.ha-faz#1 | Когда это было: год, возраст |
| A2.3.2/4 | pt.verb.imperf#1 | Как жили раньше |
| A2.3.2/6 | mix: pt.verb.perf, pt.adv.duration | Прожил десять лет: morei, а не morava |
| A2.3.3/2 | pt.adv.ha-faz#2 | С каких пор болит |
| A2.3.3/4 | pt.adv.degree#1 | Насколько сильно болит |
| A2.3.3/6 | pt.conn.time#1 | После чего это началось |
| A2.3.4/2 | pt.verb.imp#3 | Понять врача: tome, não tome |
| A2.3.4/4 | pt.adv.freq#2 | Три раза в день |
| A2.3.4/6 | pt.conn.time#2 | До еды и после еды |
| A2.3.5/2 | pt.verb.ficar#1 | Что почувствовал: fiquei feliz |
| A2.3.5/4 | pt.phrase.react#1 | Пожелать: melhoras! boa sorte! |
| A2.3.5/6 | pt.phrase.react#2 | Отозваться: que bom!, eu também |
| A2.4.1/2 | pt.verb.estar-ger#2 | Чем занят сейчас, а не обычно |
| A2.4.1/4 | pt.prep.com#2 | С кем работаю: comigo, com ela |
| A2.4.1/6 | pt.adv.how#1 | Как и чем я это делаю |
| A2.4.2/2 | mix: pt.ask.words, pt.verb.da-para | Спросить о цене и правилах |
| A2.4.2/4 | pt.conn.rel-que#1 | Квартира, которая у парка |
| A2.4.2/6 | pt.adv.degree#2 | Слишком дорого, места не хватает |
| A2.4.3/2 | pt.prep.para#1 | Сказать, зачем пришёл |
| A2.4.3/4 | pt.pron.para-mim#2 | Попросить сделать для меня |
| A2.4.3/6 | pt.prep.para#2 | К какому сроку: para sexta |
| A2.4.4/2 | pt.verb.quebrou#1 | Сломалось и не работает: quebrou |
| A2.4.4/4 | mix: pt.verb.perf-irr, pt.det.demonstr | Заказал этот, пришёл другой |
| A2.4.4/6 | pt.pron.obj#2 | Написать в магазин: poderiam trocá-lo? |
| A2.4.5/2 | pt.verb.imperf-perf#1 | Что шло и что вдруг случилось |
| A2.4.5/4 | pt.conn.time#3 | Связать: quando, aí, depois |
| A2.4.5/6 | pt.verb.imperf-perf#2 | Довести случай до конца |
| B1.1.1/2 | pt.verb.ja#2 | Доводилось ли: você já foi…? |
| B1.1.1/4 | mix: pt.verb.ja, pt.adv.ha-faz | Перейти к тому, когда было |
| B1.1.1/6 | pt.phrase.nunca#1 | Ни разу, никого, впервые |
| B1.1.2/2 | pt.verb.peri#1 | Прежняя привычка: costumava ir |
| B1.1.2/4 | pt.verb.peri#2 | Перестал и продолжаю |
| B1.1.2/6 | pt.verb.ficar#2 | Как меняется: ficou caro, virou bar |
| B1.1.3/2 | mix: pt.verb.imperf-perf, pt.verb.estar-ger | Что было вокруг: estava chovendo |
| B1.1.3/4 | pt.verb.mqp#1 | Что случилось ещё раньше |
| B1.1.3/6 | pt.conn.como#1 | Почему так вышло |
| B1.1.4/2 | mix: pt.verb.pres-irr, pt.conn.time | Пересказать сюжет в настоящем |
| B1.1.4/4 | pt.conn.rel-onde#1 | Уточнить, о ком и где |
| B1.1.4/6 | pt.phrase.achar#1 | Какое впечатление: achei ótimo |
| B1.1.5/2 | pt.verb.quem#1 | Как у нас празднуют |
| B1.1.5/4 | pt.prep.por-para#1 | Ради чего и для чего |
| B1.1.5/6 | pt.phrase.e-melhor#1 | Что гостю лучше делать |
| B1.1.6/2 | pt.conn.indireto#1 | Передать сообщение: disse que |
| B1.1.6/4 | pt.verb.pedir-para#1 | Передать просьбу: pediu para você ligar |
| B1.1.6/6 | pt.conn.indireto#2 | Передать вопрос: perguntou se |
| B1.2.1/2 | pt.conn.como#2 | Что случилось и к чему привело |
| B1.2.1/4 | pt.verb.subj-fut#1 | Что будет, если: se formos |
| B1.2.1/6 | pt.ask.indireta#1 | Вежливо узнать: você sabe se…? |
| B1.2.2/2 | pt.verb.ter-part#1 | Как давно и как часто: tem vazado |
| B1.2.2/4 | mix: pt.verb.ja, pt.phrase.nunca | Что пробовал, а оно не помогло |
| B1.2.2/6 | pt.verb.dever#1 | Что может случиться: pode cair |
| B1.2.3/2 | pt.verb.estar-part#1 | Что с вещью: está quebrado |
| B1.2.3/4 | pt.verb.subj-fut#2 | Только если будет чек: se tiver |
| B1.2.3/6 | pt.verb.subj-pres#1 | Prefiro que troquem: что предпочитаю |
| B1.2.4/2 | pt.verb.passiva#1 | Что требуется и кем решается |
| B1.2.4/4 | pt.verb.estar-part#2 | Что готово и чего не хватает |
| B1.2.4/6 | pt.conn.para-que#1 | До срока: antes que feche |
| B1.2.5/2 | mix: pt.conn.rel-que, pt.prep.para, pt.adj.agree | Описать вещь по приметам и назначению |
| B1.2.5/4 | mix: pt.verb.imperf-perf, pt.verb.mqp | Что я делал в ту минуту |
| B1.2.5/6 | pt.verb.dever#2 | Предположить: deve estar no táxi |
| B1.2.6/2 | pt.verb.subj-fut#3 | Как только закипит: quando ferver |
| B1.2.6/4 | pt.conn.para-que#2 | Для чего нужен шаг |
| B1.2.6/6 | pt.conn.para-que#3 | Чтобы не сгорело |
| B1.3.1/2 | mix: pt.verb.ter-part, pt.adv.ha-faz | Что закончилось и что длится |
| B1.3.1/4 | pt.prep.por-para#2 | Почему и зачем сменил работу |
| B1.3.1/6 | pt.verb.prep-verbs#1 | Чему научился: aprendi a |
| B1.3.2/2 | pt.verb.cond#1 | Вежливо незнакомому: gostaria de |
| B1.3.2/4 | pt.ask.indireta#2 | Спросить внутри вежливой фразы |
| B1.3.2/6 | pt.verb.mqp#2 | Сослаться: como tínhamos combinado |
| B1.3.3/2 | pt.prep.por-para#3 | По какому поводу звоню |
| B1.3.3/4 | pt.verb.pedir-para#2 | Попросить, чтобы перезвонил |
| B1.3.3/6 | mix: pt.conn.indireto, pt.ask.indireta | Проверить, верно ли понял |
| B1.3.4/2 | pt.conn.resultado#1 | Что делал и что вышло |
| B1.3.4/4 | pt.verb.cond#2 | Что мог бы делать здесь |
| B1.3.4/6 | pt.ask.qual#1 | Спросить об условиях: qual é…? |
| B1.3.5/2 | mix: pt.verb.ja, pt.verb.estar-ger, pt.verb.peri | Сделано, делается, осталось |
| B1.3.5/4 | pt.verb.prep-verbs#2 | Кто за что: cuida de |
| B1.3.5/6 | mix: pt.verb.ir-inf, pt.verb.subj-fut | Что успею, когда получу данные |
| B1.3.6/2 | pt.num.approx#1 | Трачу больше, чем раньше |
| B1.3.6/4 | pt.num.approx#2 | Половина, большинство, почти всё |
| B1.3.6/6 | pt.prep.em-vez-de#1 | Что делаю вместо этого |
| B1.4.1/2 | pt.verb.quem#2 | Кто сделал, неизвестно: assaltaram |
| B1.4.1/4 | pt.conn.indireto#3 | Сослаться на источник: segundo… |
| B1.4.1/6 | pt.num.approx#3 | Около ста, более тысячи |
| B1.4.2/2 | pt.phrase.achar#2 | Показать, что это моё мнение |
| B1.4.2/4 | pt.conn.resultado#2 | Подкрепить причиной и примером |
| B1.4.2/6 | pt.verb.subj-duvida#1 | Спросить мнение, ответить não acho que |
| B1.4.3/2 | pt.verb.cond#3 | Что следовало бы сделать: deveria ter |
| B1.4.3/4 | pt.verb.subj-aval#1 | Предложить без приказа: seria bom |
| B1.4.3/6 | again: pt.verb.subj-fut | Что изменится, если сделают |
| B1.4.4/2 | pt.verb.subj-pres#2 | Посоветовать: sugiro que você fale |
| B1.4.4/4 | pt.conn.se-irreal#1 | На твоём месте: se eu fosse você |
| B1.4.4/6 | again: pt.verb.imp | Чего лучше не делать: não faça |
| B1.4.5/2 | pt.verb.peri#3 | Начал, продолжаю, бросил |
| B1.4.5/4 | pt.verb.subj-aval#2 | Что помогает и что мешает |
| B1.4.5/6 | pt.conn.embora#1 | Удаётся, хотя трудно: mesmo sendo difícil |
| B1.4.6/2 | pt.verb.subj-desejo#1 | На что надеюсь: tomara que |
| B1.4.6/4 | pt.conn.se-irreal#2 | Что делал бы, если бы мог |
| B1.4.6/6 | mix: pt.verb.subj-fut, pt.verb.subj-desejo | Как только смогу: assim que puder |
| B2.1.1/2 | again: pt.verb.imperf-perf | Отличить фон от события |
| B2.1.1/4 | mix: pt.verb.mqp, pt.verb.imperf-perf | Что случилось раньше чего |
| B2.1.1/6 | pt.conn.time-b2#1 | Связать: assim que entrei |
| B2.1.2/2 | pt.conn.rel-prep#1 | Добавить целое пояснение |
| B2.1.2/4 | pt.adj.position#1 | Расставить признаки до и после |
| B2.1.2/6 | pt.conn.rel-prep#2 | Вещь, с которой это сравнивают |
| B2.1.3/2 | pt.conn.causa#1 | Что повлияло на решение |
| B2.1.3/4 | mix: pt.adv.ha-faz, pt.verb.mqp | Сколько длилось до перемены: fazia anos |
| B2.1.3/6 | pt.conn.indireto-past#1 | Тогда не знал, что будет |
| B2.1.4/2 | again: pt.verb.quem | Как включают: неважно, кто |
| B2.1.4/4 | pt.verb.inf-pess#1 | Цель шага: para as peças secarem |
| B2.1.4/6 | pt.conn.time-b2#2 | Что готово раньше: só depois que |
| B2.1.5/2 | pt.conn.indireto-past#2 | Передать чужие слова от себя |
| B2.1.5/4 | pt.conn.indireto-past#3 | Передать чужой вопрос |
| B2.1.5/6 | pt.verb.inf-pess#2 | Передать просьбу: pediu para mandarmos |
| B2.1.6/2 | mix: pt.conn.indireto-past, pt.verb.pres-irr | Держать пересказ в одном времени |
| B2.1.6/4 | pt.noun.nominal#1 | Сжать событие в одно имя |
| B2.1.6/6 | pt.verb.modo-fact#1 | Автор утверждает, автор отрицает |
| B2.2.1/2 | pt.verb.subj-imp#1 | Просьба, которой легко отказать |
| B2.2.1/4 | again: pt.ask.indireta | Спрятать вопрос внутрь фразы |
| B2.2.1/6 | pt.phrase.e-que#1 | Уточнить: o que você precisa é… |
| B2.2.2/2 | pt.adj.compar-b2#1 | Услышать треть, половину, вдвое |
| B2.2.2/4 | mix: pt.prep.por-para, pt.verb.prep-verbs | Угадать пропущенный предлог |
| B2.2.2/6 | pt.conn.marcadores#1 | Повторить своими словами: ou seja |
| B2.2.3/2 | pt.pron.formal#1 | Держать расстояние: venho informá-lo |
| B2.2.3/4 | pt.conn.causa#2 | Причина и просьба вместе |
| B2.2.3/6 | pt.verb.subj-imp#2 | Настоять мягко: gostaria que revissem |
| B2.2.4/2 | pt.conn.consecutivas#1 | Причина и её последствие |
| B2.2.4/4 | pt.verb.ficar-de#1 | Обещали и не сделали |
| B2.2.4/6 | pt.verb.comp-subj#1 | Espero que já tenham resolvido |
| B2.2.5/2 | pt.conn.cond-b2#1 | Согласие с условием |
| B2.2.5/4 | pt.conn.cond-b2#2 | Назвать исключение |
| B2.2.5/6 | pt.verb.comp-subj#2 | Срок: quando tiverem terminado |
| B2.2.6/2 | mix: pt.verb.ter-part, pt.verb.peri | Прошлый опыт и нынешнее дело |
| B2.2.6/4 | pt.verb.tornar-se#1 | Итог: passei a coordenar |
| B2.2.6/6 | pt.phrase.talvez#1 | Планы с нужной уверенностью |
| B2.3.1/2 | pt.conn.causa#3 | Опереть мысль на причину |
| B2.3.1/4 | pt.verb.modo-fact#2 | Мнение или факт |
| B2.3.1/6 | pt.conn.consecutivas#2 | Вывести следствие |
| B2.3.2/2 | pt.adj.compar-b2#2 | Насколько велика разница |
| B2.3.2/4 | pt.adj.compar-b2#3 | Чем больше, тем лучше |
| B2.3.2/6 | pt.conn.contraste#1 | Две стороны: enquanto, já |
| B2.3.3/2 | pt.conn.mesmo-que#1 | Согласиться и ограничить |
| B2.3.3/4 | pt.verb.modo-fact#3 | Возразить мысли: não me parece que |
| B2.3.3/6 | pt.conn.contraste#2 | Поправить: não…, mas sim… |
| B2.3.4/2 | pt.pron.isso#1 | К чему отсылают isso и disso |
| B2.3.4/4 | pt.conn.mesmo-que#2 | Заметить поворот: apesar de |
| B2.3.4/6 | pt.phrase.reacao#1 | Услышать скрытое согласие и отказ |
| B2.3.5/2 | pt.noun.nominal#2 | Назвать явление одним словом |
| B2.3.5/4 | mix: pt.conn.causa, pt.conn.consecutivas | Показать цепочку причин |
| B2.3.5/6 | pt.phrase.talvez#2 | Предсказать с разной уверенностью |
| B2.3.6/2 | again: pt.conn.indireto-past | Передать позицию без оценки |
| B2.3.6/4 | pt.verb.inf-pess#3 | Предложить вместе: que tal fazermos |
| B2.3.6/6 | mix: pt.num.approx, pt.phrase.nunca | Все, большинство, никто не против |
| B2.4.1/2 | pt.phrase.reacao#2 | Показать интерес откликом |
| B2.4.1/4 | pt.phrase.e-que#2 | Выделить новое: foi ontem que |
| B2.4.1/6 | pt.conn.marcadores#2 | Сменить тему: por falar nisso |
| B2.4.2/2 | pt.verb.ser-estar-ficar#1 | Скучный, скучно сейчас, стало скучно |
| B2.4.2/4 | pt.verb.deixar#1 | Что вызвало: me deixou triste |
| B2.4.2/6 | pt.verb.dever#3 | Что другой мог почувствовать |
| B2.4.3/2 | pt.conn.se-irreal#3 | Чего нет сейчас |
| B2.4.3/4 | pt.conn.se-passado#1 | Чего не случилось |
| B2.4.3/6 | pt.conn.se-passado#2 | Пожалеть о прошлом: devia ter |
| B2.4.4/2 | pt.phrase.oral#1 | Узнать слово в слитной речи |
| B2.4.4/4 | pt.phrase.oral#2 | Понять фразу с пропуском |
| B2.4.4/6 | mix: pt.phrase.oral, pt.phrase.reacao | Живое выражение сказать нейтрально |
| B2.4.5/2 | pt.conn.rel-modo#1 | Объяснить слово другими словами |
| B2.4.5/4 | mix: pt.verb.peri, pt.phrase.talvez | Смягчить обобщение: costuma, talvez |
| B2.4.5/6 | again: pt.conn.se-irreal | Как бы это звучало вам |
| B2.4.6/2 | pt.conn.marcadores#3 | Объявить, о чём речь |
| B2.4.6/4 | pt.phrase.topico#1 | Вынести главное вперёд |
| B2.4.6/6 | mix: pt.phrase.talvez, pt.verb.modo-fact | Ответить без точных данных |
| C1.1.1/2 | pt.phrase.ironia#1 | Услышать недосказанное: se eu te contasse |
| C1.1.1/4 | pt.verb.conjetura#1 | Догадаться о мотивах |
| C1.1.1/6 | pt.verb.imperf-modal#1 | Намекнуть: eu vinha pensando… |
| C1.1.2/2 | pt.phrase.registro#1 | Одно и то же разным тоном |
| C1.1.2/4 | pt.pron.colocacao#1 | Близость или расстояние: me diga, diga-me |
| C1.1.2/6 | pt.phrase.registro#2 | Удержать один стиль |
| C1.1.3/2 | mix: pt.noun.dimin, pt.adj.position | Услышать оценку: livrinho, pobre homem |
| C1.1.3/4 | pt.adv.evid#1 | Автор не ручается: teria dito |
| C1.1.3/6 | pt.verb.passiva#2 | Кого автор не назвал: foi reformado |
| C1.1.4/2 | pt.conn.rel-c1#1 | Не потерять нить: cuja, o qual |
| C1.1.4/4 | pt.verb.reduzidas#1 | Восстановить связь: terminada a reunião |
| C1.1.4/6 | again: pt.conn.marcadores | Отличить пример от мысли |
| C1.1.5/2 | pt.phrase.matiz#1 | Преуменьшить: meio lento |
| C1.1.5/4 | pt.phrase.foco#1 | Выделить порядком слов |
| C1.1.5/6 | pt.phrase.matiz#2 | Похвалить отрицанием: nada mal |
| C1.1.6/2 | pt.phrase.ironia#2 | Сказать наоборот: que beleza, hein? |
| C1.1.6/4 | pt.conn.como-se#1 | Преувеличить: como se fosse rico |
| C1.1.6/6 | mix: pt.verb.ser-estar-ficar, pt.phrase.ironia | Сыграть на двух смыслах |
| C1.2.1/2 | mix: pt.phrase.topico, pt.conn.marcadores | Вынести тему в начало |
| C1.2.1/4 | pt.conn.rel-c1#2 | Связать без повтора: o que |
| C1.2.1/6 | pt.conn.fio#1 | Напомнить: como eu dizia, dito isso |
| C1.2.2/2 | pt.verb.conjetura#2 | Показать степень уверенности |
| C1.2.2/4 | pt.conn.limite#1 | Ограничить утверждение случаем |
| C1.2.2/6 | pt.adv.evid#2 | Сослаться, не соглашаясь |
| C1.2.3/2 | pt.noun.abstrato#1 | Обобщить: o fato de existirem |
| C1.2.3/4 | pt.conn.rel-c1#3 | Назвать признак: cujo traço |
| C1.2.3/6 | pt.verb.nao-que#1 | Исключить лишнее: não que seja… |
| C1.2.4/2 | mix: pt.verb.modo-fact, pt.adv.evid | Вплести чужую мысль |
| C1.2.4/4 | pt.conn.contra-c1#1 | Столкнуть источники: ao passo que |
| C1.2.4/6 | pt.noun.abstrato#2 | Сжать довод в имя |
| C1.2.5/2 | pt.conn.concessao#1 | Допустить: pode até ser, mas… |
| C1.2.5/4 | pt.conn.concessao#2 | Уступить: seja como for |
| C1.2.5/6 | pt.conn.cond-c1#1 | Довести до следствия: fosse assim |
| C1.2.6/2 | pt.verb.reduzidas#2 | Развернуть сжатый оборот: vencido o prazo |
| C1.2.6/4 | pt.verb.passiva#3 | Вернуть того, кто действует |
| C1.2.6/6 | pt.conn.limite#2 | Сохранить условия и исключения |
| C1.3.1/2 | pt.verb.imperf-modal#2 | Вести без приказа: vamos fechando |
| C1.3.1/4 | pt.ask.c1#1 | Вопрос, который двигает мысль |
| C1.3.1/6 | pt.conn.fio#2 | Подвести промежуточный итог |
| C1.3.2/2 | pt.verb.peri-c1#1 | Скорость перемены: vem crescendo |
| C1.3.2/4 | pt.conn.causa-c1#1 | Совпадение или причина |
| C1.3.2/6 | pt.verb.oficial#1 | Писать безлично: observou-se |
| C1.3.3/2 | pt.phrase.matiz#3 | Критиковать, не задевая |
| C1.3.3/4 | pt.verb.subj-tempos#1 | Предложить: seria bom que você acrescentasse |
| C1.3.3/6 | pt.conn.contra-c1#2 | Уравновесить похвалу и замечание |
| C1.3.4/2 | pt.verb.imperf-modal#3 | Предложить без обещания: pensávamos em… |
| C1.3.4/4 | mix: pt.conn.cond-b2, pt.verb.subj-fut | Связать условия: desde que, se puderem |
| C1.3.4/6 | pt.verb.nao-que#2 | Отказать: não é que a gente não queira |
| C1.3.5/2 | pt.verb.oficial#2 | Обязан или вправе: deverá, poderá |
| C1.3.5/4 | pt.conn.cond-c1#2 | Когда действует оговорка: a persistir o atraso |
| C1.3.5/6 | pt.pron.colocacao#2 | Читать официальное: dir-se-á, reserva-se |
| C1.3.6/2 | pt.phrase.ritmo#1 | Усилить повтором и рядом |
| C1.3.6/4 | mix: pt.phrase.topico, pt.ask.c1 | Повернуть вопрос к теме |
| C1.3.6/6 | mix: pt.verb.conjetura, pt.conn.contra-c1 | Признать пробел и удержать доверие |
| C1.4.1/2 | pt.verb.relato#1 | Приблизить прошлое настоящим |
| C1.4.1/4 | pt.phrase.ritmo#2 | Менять темп: коротко, рядом, без союзов |
| C1.4.1/6 | pt.verb.relato#2 | Мысли героя изнутри |
| C1.4.2/2 | mix: pt.phrase.matiz, pt.phrase.registro | Назвать тяжёлое мягко и ясно |
| C1.4.2/4 | pt.phrase.foco#2 | Признать чувство: imagino o quanto… |
| C1.4.2/6 | again: pt.conn.se-passado | О непоправимом: se eu tivesse sabido |
| C1.4.3/2 | pt.adv.evid#3 | Передать резкое точным глаголом |
| C1.4.3/4 | pt.ask.c1#2 | Спросить о причине без обвинения |
| C1.4.3/6 | pt.verb.subj-tempos#2 | Решение, приемлемое для каждого |
| C1.4.4/2 | mix: pt.conn.rel-modo, pt.conn.rel-prep | Объяснить слово без перевода |
| C1.4.4/4 | mix: pt.adv.evid, pt.noun.dimin | Сохранить тон рассказчика |
| C1.4.4/6 | pt.conn.fio#3 | Пояснить и вернуться к речи |
| C1.4.5/2 | mix: pt.verb.conjetura, pt.adv.evid | Толковать, не выдавая за факт |
| C1.4.5/4 | pt.verb.deixar#2 | Действие приёма: faz o leitor sentir |
| C1.4.5/6 | pt.conn.como-se#2 | Говорить об образе сравнением |
| C1.4.6/2 | pt.phrase.foco#3 | Нарушить порядок ради эффекта |
| C1.4.6/4 | pt.phrase.ironia#3 | Оживить стёртое выражение |
| C1.4.6/6 | mix: pt.phrase.registro, pt.phrase.ritmo | Столкнуть серьёзный тон и смешной |

## Чем путают родные языки

- **Испанский:** ближе всех, поэтому опаснее всего похожее. `Me gusta` вместо `gosto de`, `voy a comer` → `vou a comer`, `he comido` → `tenho comido` со смыслом «поел»,
  `cuando llegue` → `quando chegue` вместо `quando eu chegar`, `muy` и `mucho` вместо одного `muito`.
- **Русский, украинский:** нет артикля и связки, поэтому пропадают `o`, `é`, `está`. Возраст через `ter`. Вид глагола подсказывает `morava` там, где срок назван и нужно `morei dez anos`.
- **Польский, чешский:** двойное отрицание своё, но `ninguém veio` идёт без `não`. Артикль и слитые `no`, `do` нужны отдельными заданиями.
- **Русский, украинский, польский, чешский вместе:** «когда приду» ставит будущее, и `quando eu chegar` надо увидеть как свою форму, а не как инфинитив.
- **Казахский:** нет рода и предлогов, глагол в конце. Согласование, `no`/`na` и порядок слов дать чаще и меньшими шагами.
- **Английский:** `I have eaten` → `tenho comido`, `I am 30` → `sou trinta`, `when I arrive` → `quando eu chego`. Ответ на вопрос просится одним `sim`, а не глаголом.
- **Немецкий:** `ich habe gegessen` → `tenho comido`. Один `sein` и одно `werden` на `ser`, `estar`, `ficar`.
- **Французский:** `j'ai mangé` → `tenho comido`; `si j'avais` → `se eu tinha` вместо `se eu tivesse`. `On` помогает понять `a gente`.
- **Итальянский:** `ho mangiato` → `tenho comido`; `mi piace` → `me gosta`. `Se avessi` помогает с `se eu tivesse`.

## Что проверить носителю

Носитель из Бразилии, лучше преподаватель португальского для иностранцев. Второй, из Португалии, — только на пометки о своём варианте.

1. Все темы с пометкой «проверить», прежде всего живая речь: `estou com fome`, `dá para`, `ficaram de`, `pois é`, `sei lá`, `cê`, `num`.
2. `Tem um banco aqui` и `há um banco aqui`: учим говорить `tem`, писать `há`. Не звучит ли `há` в речи чуждо.
3. `Vou no banco`, `cheguei em casa`: в речи обычны, норма просит `ao`, `a`. Показываем ли `no` сразу в A1 или только как «так говорят».
4. `Vou levar ele`: мы даём это первым и называем нормой речи. Согласится ли преподаватель, который готовит к Celpe-Bras.
5. Повеление: `faz`, `vira` при `você` в речи и `faça`, `vire` в письме. Что ставить в просьбу другу, что в указание прохожему.
6. `Me levanto` или просто `levanto`: в каких глаголах быта местоимение в речи Бразилии сохраняется.
7. `Este` и `esse`: верно ли, что в разговоре хватает пары `esse aqui` и `aquele ali`.
8. `Pediu para eu ligar`: MRPR просит `pediu que`, речь — `para`. Как назвать разницу, не обидев человека, который пишет письмо.
9. `Se eu for`, `se eu vir`: различает ли ученик `ir`, `ser`, `ver` в этих формах, и не дать ли `vir`/`ver` отдельным шагом.
10. `Não acho que seja` и `acho que não é`: что чаще. Не станет ли первое книжным.
11. `Como se fosse rico` и ироничные `que beleza, hein?`, `imagina`: звучат ли живо и в каком возрасте.
12. `Capaz`, `tu vai`, `bah` и другие приметы регионов: называть ли их, и какие одинаково понятны по всей стране.
13. `Tenho que ir`: Cib. 14247 советует для долга `ter de`, в Бразилии говорят `ter que`. Мы учим `ter que`; подтвердить бразильской грамматикой.
14. Уровни: `se eu pudesse` в B1 и `tomara que` в B1, список Itam. рассчитан на говорящих по-испански. Успеет ли тот, чей язык далёк.
