export const VIDEO_CREATOR_GROUPS = ["life", "talk", "knowledge", "leisure", "languages", "streamers"] as const;
export type VideoCreatorGroupId = (typeof VIDEO_CREATOR_GROUPS)[number];

export interface VideoCreator {
  id: string;
  name: string;
  /** YouTube's own id: a search by name also turns up namesakes and fakes ("Kursgezagt"). */
  channelId: string;
}

type LanguageChannels = Partial<Record<VideoCreatorGroupId | "news", readonly VideoCreator[]>>;

function channels(byName: Record<string, string>): VideoCreator[] {
  return Object.entries(byName).map(([name, channelId]) => ({
    id: name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, ""),
    name,
    channelId,
  }));
}

/**
 * Hand-picked channels per learning language: people who film their own life, work or kitchen,
 * talk shows, science, film, sport, travel, language lessons, streamers.
 *
 * To add one: it speaks the language natively, posts at least every few months, its videos have captions in
 * that language, and it is about the world, not about politics, religion, scandals or gambling (owner, 2026-12-25).
 * Take the channel id from the channel's page. Every entry was read from YouTube on 2026-12-25; the captions of the
 * `life` channels were not seen then (YouTube refused them to the machine that checked).
 *
 * `news` is never offered to a learner: those channels only feed the day's videos, where a model leaves out politics.
 *
 * Kazakh is absent for the reason `video-suggestions.ts` gives: YouTube has no Kazakh
 * speech recognition, so a Kazakh video's captions arrive as Russian or Turkish.
 */
export const CREATOR_CATALOG: Readonly<Record<string, LanguageChannels>> = {
  en: {
    life: channels({
      "Casey Neistat": "UCtinbF-Q-fVthA0qrFQTgXQ",
      "Beryl Shereshewsky": "UCbPHHOiOY_tA9BSytK0jDYw",
      "Laura Kampf": "UCRix1GJvSBNDpEFY561eSzw",
      "Paolo fromTOKYO": "UCixD9UbKvDxzGNiPC_fgHyA",
      "Yes Theory": "UCvK4bOhULCpmLabd2pDMtnA",
      "Binging with Babish": "UCJHA_jMfCvEnv-3kRjTCQXw",
      "Martijn Doolaard": "UClkUhTjFbQbtGfS14h9Vw5g",
      "Nathaniel Drew": "UCrdWRLq10OHuy7HmSckV3Vg",
      "Michelle Khare": "UCGGZ_POGmIWG1pQXTDzQv-g",
      "Sorted Food": "UCfyehHM_eo4g5JUyWmms2LA",
      "Simone Giertz": "UC3KEoMzNz8eYnwBC34RaKCQ",
      "Kiun B": "UCewnpz5mc4Sjx4esAs54O0w",
      "Safiya Nygaard": "UCbAwSkqJ1W_Eg7wr3cp5BUA",
      "Tasting History": "UCsaGKqPZnGp_7N80hcHySGQ",
      "Colin Furze": "UCp68_FLety0O-n9QU6phsgw",
    }),
    talk: channels({
      "The Tonight Show Starring Jimmy Fallon": "UC8-Th83bH_thdKZDJCrn88g",
      "The Graham Norton Show": "UC4PziMH5MvvsmqM0VCZTy-g",
      "Team Coco (Conan O'Brien)": "UCi7GJNg51C3jgmYTUwqoUXA",
      "Hot Ones (First We Feast)": "UCPD_bxCRGpmmeQcbe2kpPaA",
      "The Diary Of A CEO": "UCGq-a57w-aPwyi3pW7XLiHw",
      "Huberman Lab": "UC2D2CMWXMOVWx7giW1n3LIg",
      TED: "UCAuUUnT6oDeKwE6v1NGQxug",
    }),
    knowledge: channels({
      Kurzgesagt: "UCsXVk37bltHxD1rDPwtNM8Q",
      Veritasium: "UCHnyfMqiRRG1u-2MsSQLbXA",
      "Cleo Abram": "UC415bOPUcGSamy543abLmRA",
      "Mark Rober": "UCY1kMZp36IQSyNx_9h4mpCg",
      SmarterEveryDay: "UC6107grRI4m0o2-emgoDnAA",
      "National Geographic": "UCpVm7bg6pXKo1Pr6k5kxG9A",
      "BBC Earth": "UCwmZiChSryoWQCZMIQezgTg",
      "TED-Ed": "UCsooa4yRKGN_zEE8iknghZA",
      "Big Think": "UCvQECJukTDE2i6aCoMnS-Vg",
      "Be Smart": "UCH4BNI0-FOK2dMXoFtViWHw",
    }),
    leisure: channels({
      "Corridor Crew": "UCSpFnDQr88xCZ80N-X7t0nQ",
      "Kara and Nate": "UC4ijq8Cg-8zQKx8OH12dUSw",
      "Drew Binsky": "UC0Ize0RLIbGdH5x4wI45G-A",
      "Mark Wiens": "UCyEd6QBSgat5kkC6svyjudA",
      Olympics: "UCTl3QQTvqHFjurroKxexy2Q",
      "Red Bull": "UCblfuW_4rakIf2h6aqANefA",
      WIRED: "UCftwRNsjfRo08xYE31tkiyw",
      "Vanity Fair": "UCIsbLox_y9dCIMLd8tdC6qg",
    }),
    languages: channels({
      "BBC Learning English": "UCHaHD477h-FeBbVh9Sh7syA",
      "English with Lucy": "UCz4tgANd4yy8Oe0iXCdSWfA",
      "Easy English": "UCTRHegh7UqWuKRymXoqzbzA",
      "Luke's English Podcast": "UC2L7vR43LKuBXXV2AentEMw",
    }),
    streamers: channels({
      Ludwig: "UCrPseYLGpNygVi34QpGNqpA",
      "Ryan Trahan": "UCnmGIkw-KdI0W5siakKPKog",
      MrBeast: "UCX6OQ3DkcsbYNE6H8uQQuVA",
      Pokimane: "UChXKjLEzAB1K7EZQey7Fm1Q",
    }),
    news: channels({
      "CBS Sunday Morning": "UCVT1tPkR-fUVlO652EcO3ow",
      TODAY: "UChDKyKQ59fYz3JO2fl0Z6sg",
      "BBC News": "UC16niRr50-MSBwiO3YDb3RA",
    }),
  },
  ru: {
    life: channels({
      Покашеварим: "UCYzkb8WCMF0av77kjC6DCXw",
      "Гараж 54": "UCBByzLy3MGJT8UMVLYLScNg",
      "Марьяна Ро": "UCcGVrf54UcSyIFKlJic8T8A",
      "Один день из жизни": "UCyfJpl0F009k88JpaenAInA",
      "Зона Лазерсонов": "UCbb-qqGdlVS7laUbUOTOXhg",
      "Сашка япончик": "UCJU9l7ATT74znyLjdWS4fLw",
      "Petya English": "UCQmRC_d2-ilErjEHUrzQF9A",
      "Дом в деревне": "UCNdW2UCjmbE97i-ys4hjOaA",
      "Рецепты в гостях у Вани": "UCpXsZ0ntv2szSaG3LzWI6OA",
      "Анка — дальнобойщица": "UCmLSYJkWLEbcrF4By3StTvQ",
      "Love Korea": "UCpwFVuATxG2m4A4vSqWCvDA",
    }),
    talk: channels({
      ОСНОВА: "UC1a2rnuwCw6rEbAxclIHkng",
      "Радио Долин": "UCe5_WsZ_7RM14t3MImLWNZg",
      "The Люди": "UCwPzq5yQwczLmivBX8zq7Mw",
    }),
    knowledge: channels({
      Arzamas: "UCVgvnGSFU41kIhEc09aztEg",
      ПостНаука: "UCSPd93is2UQsd_jZ6yHBfqQ",
      ТОПЛЕС: "UC2Ru64PHqW4FxoP0xhQRvJg",
      "Utopia Show": "UC8M5YVWQan_3Elm-URehz9w",
      "Физика от Побединского": "UCQdPrDypfQeY5euAPbdc11g",
      "Правое полушарие Интроверта": "UCWcUsw5EBULSF4Eul0DLULg",
      "Vert Dider": "UCY6zVRa3Km52bsBmpyQnk6A",
    }),
    leisure: channels({
      Кинопоиск: "UC4tlrTXCBw6NPZ9nCA3_s9w",
      "Коммент.Шоу": "UC0ctt9lkdKnza7QQfI7i9YA",
      "2DROTS": "UCOIRN19VunfPaW7ZfmOKeoQ",
      "Орел и Решка": "UCH4KR4_UxYIfQDTHaPeMWtg",
    }),
    languages: channels({
      "Easy Russian": "UCxvt-g7JsPNnEn8tUtZZBBg",
      "Russian with Max": "UCklUqFEcJqFnWKEBozw5p4g",
      "Russian Progress": "UCF0ZeqSkybD1aFtFxjA8z9w",
    }),
    streamers: channels({
      "Kuplinov Play": "UCdKuE7a2QZeHPhDntXVZ91w",
      Wylsacom: "UCt7sv-NKh44rHAEb-qCCxvA",
      TheBrianMaps: "UCyJrhZm9KXrzRub3-wD2zWg",
      Marmok: "UCf31Gf5nCU8J6eUlr7QSU0w",
    }),
  },
  cs: {
    life: channels({
      "Adam Tran": "UC32rv44FOJJjM_RXbwV5gLw",
      "Zdeněk Pohlreich": "UCK4r7zWzlsEzF9hg9zEBOnA",
      "Rendlova dílna": "UCGRSlAibXMNdC9EwMTSa15g",
      "Týnuš Třešničková": "UCE-OctX0OHIGhuOBFf4_g4Q",
      "Katka My Irish Life": "UCOOWLyu9assN-R6hFLE8JqA",
      "Dnes vaří děda": "UC5tuReh8vvKqywA6g9Oe9Mg",
      "Svépomocí.cz": "UCbxCaT7QrSewZNo1w1vzOeA",
      "A Cup of Style": "UCFF4_XYNiGfcclJzrTByZOw",
      Attack: "UCMxStfOxJOaE-RRkjFwUQtg",
      "Můžeš taky": "UChUPV00kk8fi8aKXuXweXng",
      "Xoxo Elis": "UCZ1b6mUP9LIq1OnBx6-lJhw",
    }),
    talk: channels({
      "Show Jana Krause": "UC_6OViYQgyhsXaPoT99VDaA",
      "7 pádů Honzy Dědka": "UCoBVPh4f6Pd2eeSbUhqfn1Q",
      Brocast: "UCz-nAvdmv4F3vJFDBnVvPLw",
      "Neurazitelný podcast": "UCYhUrVxXGtBMAaIz-demP9g",
    }),
    knowledge: channels({
      "Akademie věd ČR": "UCnduFk5TNpVBcxgS8UZ-VdQ",
      "Hvězdárna a planetárium Brno": "UCVG5702jXriMIUoivQOrw3A",
      Planetum: "UC2R2WQcp55TWJYKQenZTykw",
      "Český rozhlas": "UCtiVvnCqHn9AtUhUrI1lFLQ",
    }),
    leisure: channels({
      "Kluci z Prahy": "UCbpMZ4ri2yh342M6dH1GFIg",
      "Oneplay Sport": "UCkXKF40E3cvGxoXzpmmp9UQ",
      "Totalfilm.cz": "UCrnvx9KJ8v63SODw082L3Ww",
    }),
    languages: channels({
      "Easy Czech": "UC-va43n42YE5sBAekuQX8qg",
      "Slow Czech": "UC0aGEM6GiLZ8lTdMmVp6QGA",
    }),
    streamers: channels({
      Kovy: "UCGC8o-hW_TS-UpnThU0Wa1w",
      MenT: "UCk-1Oa5qkBUXNKYdK95os8g",
      Herdyn: "UCBJY0_6cB6q1THgfokwpQxA",
    }),
    news: channels({
      ČT24: "UC0HQLHvU5_MMUJxLz6yl0GA",
    }),
  },
  de: {
    life: channels({
      "Lohnt sich das?": "UCVF_W6X2BFOh6TPv1Efm9YQ",
      "Sallys Welt": "UCPNqPbXJHMvrH3NwRKKR5IQ",
      "Let's Bastel": "UCtB2wHYHta5J8pxRGiUkzsw",
      "Marti Fischer": "UC78yJH3WrmLE6AyL0OgPV7g",
      "PULS Reportage": "UCBzai1GXVKDdVCrwlKZg_6Q",
      CALLEkocht: "UCEqT0KhLPoPt6tn-0mRHHsw",
      "Jonas Winkler": "UCy2Vejpl6vpeJi_hsUt9p0Q",
      "Der Kiosk": "UCMx67Q1xiYdoN5WeYPveANw",
      "Das schaffst du nie!": "UC6Nh0xrtXJfNGucGtVrqjHw",
      Sturmwaffel: "UCtmpz7ZiNbRQPdvz607X_gA",
      "SWR Handwerkskunst": "UC4-a6QWRyBlzTFGdS-T_wfw",
      "Hof Vogelsang": "UC3fWvMwlxUNkjtfWZp8godA",
      "Das Leben des Brian": "UCWrhCS5PAbxXTHKcYt7wifw",
    }),
    talk: channels({
      "Hotel Matze": "UCjRo7YkneL44wPDUW-aQoww",
      "deep und deutlich": "UCT87TG9Rt5ThxMfAkjAJznw",
      "Experte für Alles": "UCBlOtMAWn6nQpChhRo14CYA",
    }),
    knowledge: channels({
      "Dinge Erklärt – Kurzgesagt": "UCwRH985XgMYXQ6NxXDo8npw",
      "Terra X Lesch & Co": "UC5E9-r42JlymhLPnDv2wHuA",
      Quarks: "UC1Y7onDsPyfP-lu--SXF-ew",
      "Breaking Lab": "UCE2hJ9CYR57BYhk3TjGVG6w",
      Galileo: "UC1XrG1M_hw8103zO2x-oivg",
      "Doktor Whatson": "UCesjlAoEgN_Sz_cKTvKEmmw",
    }),
    leisure: channels({
      "Cinema Strikes Back": "UCPiI104i7lyG--fkr3LZTtA",
      "ARD Reisen": "UC2kuG2O3pr60xmclc2c6b4g",
      "Fritz Meinecke": "UCSyAFJ6cmgYabA0RfPCNuzA",
      Bohndesliga: "UCoTf0rKz6As7eWYNNf2LvQg",
    }),
    languages: channels({
      "Easy German": "UCbxb2fqe9oNgglAoYqsYOtQ",
      "Deutsch mit Marija": "UCCAI6jmeW5hWz2-jaLPqLUQ",
      "Your German Teacher": "UCzxztVPUVqd6iI1wGZcyalg",
    }),
    streamers: channels({
      Gronkh: "UCYJ61XIK64sp6ZFFS8sctxw",
      Papaplatte: "UCDmbhGe7-wC1a55l5ZYAZJw",
      HandOfBlood: "UC9YTp5M6yYgSd6t0SeL2GQw",
      PietSmiet: "UCqwGaUvq_l0RKszeHhZ5leA",
    }),
    news: channels({
      tagesschau: "UC5NOEUbkLheQcaaRldYW5GA",
      "DW Deutsch": "UCMIgOXM2JEQ2Pv2d0_PVfcg",
    }),
  },
  fr: {
    life: channels({
      Natoo: "UCtihF1ZtlYVzoaj_bKLQZ-Q",
      "Hervé Cuisine": "UCgCEqjKOabA2_IvZ-agkQCQ",
      "Les Frères Poulain": "UCjED9uS41ioeFuPfbR-OBlw",
      "Sulivan Gwed": "UC-FWBPu6Aa4Vi24Ej6Awj6Q",
      "McFly et Carlito": "UCDPK_MTu3uTUFJXRVcTJcEw",
      "Whoogy's": "UCcVyMRkpb9IF1BLT3f4gRcw",
      "Étienne, agri youtubeur": "UCcmBUG56igRMAK1mVPbOuaw",
      "Juste Zoé": "UCLPSWyuMGlNMM1RK_2EFuIA",
      "Pierre Croce": "UCC_r3spMB5i5QKgtdNVO0OQ",
      "Morgan VS": "UCXwummUhfF-o4o9YXiJUT8A",
      SEB: "UCK3inMNRNAVUleEbpDU1k2g",
    }),
    talk: channels({
      Konbini: "UCHQda5vLxrH0Ff0I0kMq4zw",
      Popcorn: "UCnyR4T5qpgOrWGcQU6Jinkw",
      "Zack en Roue Libre": "UCSJxne19pJyW7l7HjHM-LRg",
      "Studio Bagel": "UCZ8kV8vuMdDLSerCIFfWnFQ",
    }),
    knowledge: channels({
      ScienceEtonnante: "UCaNlbnghtwlsGF-KzAFThqA",
      "Nota Bene": "UCP46_MXP_WG_auH88FnfS1A",
      "C'est pas sorcier": "UCENv8pH4LkzvuSV_qHIcslg",
      "Dr Nozman": "UCWnfDPdZw6A23UtuBpYBbAg",
      "Doc Seven": "UC5Twj1Axp_-9HLsZ5o_cEQQ",
      DirtyBiology: "UCtqICqGbPSbTN09K1_7VZ3Q",
      "Le Vortex": "UCZxLew-WXWm5dhRZBgEFl-Q",
    }),
    leisure: channels({
      "Ici Japon": "UCeGEv5MBdmGMgZFPrAlEmFA",
      "Bruno Maltor": "UCSdJiWi0tq9CAx1bizne6mA",
      "L'Équipe": "UCyIV8rkza5Uk_sJIhqilBvQ",
      AlloCiné: "UCwXc5G-RAKu9oC2yO4cXmuw",
      FastGoodCuisine: "UCKq9JxyISqBHDd-fXfV3QtQ",
      Inoxtag: "UCL9aTJb0ur4sovxcppAopEw",
      "Le Fossoyeur de Films": "UCwbV8cTR4yBgFdfa_BXV2OA",
    }),
    languages: channels({
      "Easy French": "UCoUWq2QawqdC3-nRXKk-JUw",
      innerFrench: "UCI4xp8qHD1MDErkqxb1dPbA",
      "Français Authentique": "UCQpM25U6iqaRSO-SZxd5oDw",
      "Piece of French": "UCVzyfpNuFF4ENY8zNTIW7ug",
    }),
    streamers: channels({
      Squeezie: "UCWeg2Pkate69NFdBeuRFTAw",
      ZeratoR: "UCZ_oIYI9ZNpOfWbpZxWNuRQ",
      Amixem: "UCgvqvBoSHB1ctlyyhoHrGwQ",
      Michou: "UCo3i0nUzZjjLuM7VjAVz4zA",
    }),
    news: channels({
      HugoDécrypte: "UCAcAnMF0OrCtUep3Y4M-ZPw",
      Brut: "UCSKdvgqdnj72_SLggp7BDTg",
    }),
  },
  es: {
    life: channels({
      "Nil Ojeda": "UChbaKJjkXutsq1N6OV9gJjQ",
      "Paulina Cocina": "UCpNbMDNc_GXApuxL4aHjSsA",
      "Paoson Woodworking": "UC4PI8VEr1ZaKn4TBcXoy3qg",
      "Alex Tienda": "UC2RFakE0-eLOWgIVGGGn6tg",
      Peldanyos: "UCHrXxI_9u9VzUynLqZEU1Sg",
      "De mi Rancho a Tu Cocina": "UCJjyyWFwUIOfKhb35WgCqVg",
      "Oscar Alejandro": "UCXCexi3Dc5eDLsNlxacuc6g",
      "Cocina con Coqui": "UCjgl7IsyBNE6bl7d5RnnFXg",
      "La Capital": "UCEwl20VxZ3AwOgiKMZtI1GQ",
      "Cenando con Pablo": "UCuT9PETspCN7ObKV5tv088g",
    }),
    talk: channels({
      "El Hormiguero": "UCLNZvDlwQJMaQg477NAxvjQ",
      "La Revuelta": "UCO5BR4Ex3EM8PSLU7OSqtOw",
      "Aprendemos Juntos 2030": "UCI6QcXatdaEAaRTRjl3dc0w",
      "Nadie Sabe Nada": "UCWU8fcAN3X8hjMR9k0rbV5g",
    }),
    knowledge: channels({
      QuantumFracture: "UCbdSYaPD-lr1kW27UJuk8Pw",
      CdeCiencia: "UC52hytXteCKmuOzMViTK8_w",
      "El Robot de Platón": "UCaVPhFg-Ax873wvhbNitsrQ",
      "Veritasium en español": "UCXtxgWwk55kVJo9lCCZRdmg",
      CuriosaMente: "UCX16cLWl6dCjlZMgUBxgGkA",
      Derivando: "UCH-Z8ya93m7_RD02WsCSZYA",
      "Sé Curioso (TED-Ed)": "UCshVTOdmZLdLj8LTV1j_0uw",
    }),
    leisure: channels({
      "Luisito Comunica": "UCECJDeK0MNapZbpaOzxrUPA",
      "Alan por el mundo": "UCTJTpwrK4a-ajXs4-Wry09A",
      ZEPfilms: "UC66soxYX4IBUF4V94EdyYBQ",
      "Te lo resumo": "UCw7Bz6EHxlnOoBUBlJZCWCw",
      MARCA: "UCop57Z1sYHrtCyxCpE2z2Bg",
      "Lethal Crysis": "UCJCen5xxTtU7cnVHe3n424A",
      Molaviajar: "UCz071p8TGbjk-spxWPT9CLw",
    }),
    languages: channels({
      "Easy Spanish": "UCAL4AMMMXKxHDu3FqZV6CbQ",
      "Dreaming Spanish": "UCouyFdE9-Lrjo3M_2idKq1A",
      "Español con Juan": "UCoHJ7PkM6T92LwgJgrnDhWA",
      "Spanish After Hours": "UCfG2VhlQgy5bHGmkpeKcjVA",
    }),
    streamers: channels({
      Ibai: "UCaY_-ksFSQtTGk0y1HA_3YQ",
      TheGrefg: "UCCEmjNPpJYhGDgaEqeeA4HA",
      ElRubius: "UCXazgXDIYyWH-yXLAkcrFxw",
    }),
    news: channels({
      "BBC News Mundo": "UCUBIrDsIVzRpKsClMlSlTpQ",
    }),
  },
  it: {
    life: channels({
      "Marcello Ascani": "UCS5PaGnSnFUnrjSc80XRnqw",
      "Fatto in Casa da Benedetta": "UCIIe8pQHrmWSzs1i5o3r10w",
      "Stefano il falegname": "UCoFKp_9wRw6F_hP5cDnq2Pg",
      "Tommaso in Giappone": "UCNJsa60W08xTI4lFpPn3SWw",
      Jakidale: "UCz-KJn98sMCPW5kjG0ZnE-Q",
      "Cucina con Ruben": "UCO_vz_PII2tUJmXlxQN0Eow",
      "Federico Baffo": "UCNSH7XysNcmpJSsRCNkBWWQ",
      "Space Valley": "UC6WJ32r35demIRvxV-xDU2g",
      "Cooker Girl": "UCvV5bLT0uhk36Oi3iGq3hrg",
      Mattley: "UCXo-9uvfq0VLZTUaYGsdyLQ",
      "Casa Pappagallo": "UCcgF05LFpEsY5jB3gXfS7tw",
      ZeccaMaker: "UC9lR3z7NI_ymgy5BVifbVhg",
    }),
    talk: channels({
      "BSMT Gianluca Gazzoli": "UC0Ku9Mx_Q6MYrnrLpv5R-KA",
      "Tintoria Podcast": "UCvbLX67F72gQBrqE4IX5yGA",
      "Supernova (Alessandro Cattelan)": "UCm8v8cj_Y9oXIOHo8McJTdA",
      Gurulandia: "UCGdrhNQpOlT0wFXop5kE9tA",
    }),
    knowledge: channels({
      Geopop: "UCx7EWheHmjCW3vX8K2d09vg",
      "Barbascura X": "UCH-y44M0pvwaZx2rTq0rJoQ",
      "Dario Bressanini": "UCJphwa8Wsgzsm1zJS4sm-mA",
      "La Fisica Che Ci Piace": "UCc_SJNc1V5ghzvljj7j-zKA",
      "Entropy for Life": "UCQPnCKNfzKn4OmPrx1KDWvg",
    }),
    leisure: channels({
      "Human Safari": "UCB9-VTcQkAh-J7FpcinYj2A",
      "Progetto Happiness": "UCCDtBHQGboy9eTvNd_KqfTA",
      BadTaste: "UCf-e6YbQXvjY64TKq3-xDvg",
      ItaliaSquisita: "UCETyhmgxupv93Ix4VnIiQJQ",
      Yotobi: "UCIPsK5xspHC3-ZFNPTx2X_w",
    }),
    languages: channels({
      "Easy Italian": "UChpDG_WQkf_2tgLUr9xTR0g",
      "Podcast Italiano": "UCegEedDeryCYSVT7eBCm-RQ",
      "Learn Italian with Lucrezia": "UCnVc-IW8Q98qFmQcXla5FdQ",
      "Italiano Automatico": "UChJtl-bJFgQit_BmjL5axtg",
    }),
    streamers: channels({
      Favij: "UCSFC5Cio8zaLQDFPxA7y_HQ",
      St3pNy: "UCMggu4tZ2N6SD4FebIbMDpA",
      iPantellas: "UCD-aXv7CMezGSTfxmKAD6Ag",
      CiccioGamer89: "UC1jTVZboWRPpjGKAN921M5w",
      "Dario Moccia": "UCoDTIJsjwkNzFEGXhj07gwA",
    }),
    news: channels({
      "Fanpage.it": "UCWJhBqnyVdHAuxexgjghNFw",
    }),
  },
  pt: {
    life: channels({
      "Cadê a chave?": "UCtrjFP7i92_30uv6IehwE5Q",
      "Ana Maria Brogui": "UCh8qpZhEwzejZ55cajXimqQ",
      "Oficina de Casa": "UCFlRkaPucevpvPISeUmlmVw",
      "Danielle Noce": "UCpCJ1AS4afAWOJ5pNMFh4Dw",
      "Paulo Landim": "UCK5a66xCOjl0i1pG7OiLj_w",
      Panelinha: "UCfSPnAlDUTiIOAvNOI-a4yQ",
      "Paula Stephânia": "UC87V8rZPwCmQUP2ug5ND-TA",
      "Taciele Alcolea": "UCy9xDEfMD8jrXU3NatFLLtw",
      "Ser Sustentável": "UCOlpazGyJcT1zr1nXOTmEVA",
      "Marceneiro Sardinha": "UCLw6DePU7RNOSodrNWlomlQ",
    }),
    talk: channels({
      Podpah: "UCj9R9rOhl81fhnKxBpwJ-yw",
      PodDelas: "UCuUUWPHIioyfmctnDpwsFzw",
      "Canal GNT": "UC0f866RMRdL5mSVnipiOHxg",
    }),
    knowledge: channels({
      "Manual do Mundo": "UCKHhA5hN2UohhFDfNXB_cvQ",
      "Ciência Todo Dia": "UCn9Erjy00mpnWeLnRqhsA1g",
      "Space Today": "UC_Fk7hHbl7vv_7K8tYqJd5A",
      "Atila Iamarino": "UCSTlOTcyUmzvhQi6F8lFi5w",
      Superinteressante: "UCVVIVc6DfU8uWJ60vk8iKpQ",
      BláBláLogia: "UC3Ooj_iDWELBumIEDejyNHQ",
      "Canal Nostalgia": "UCH2VZQBLFTOp6I_qgnBJCuQ",
    }),
    leisure: channels({
      "Estevam Pelo Mundo": "UCLPXpKv6WDc7mtapsbMyPHg",
      Desimpedidos: "UCFjrDmEnxrG5TRGVO0TPHLA",
      Omelete: "UCaSAM5kna2KyX-uVLSGr8PQ",
      "Jovem Nerd": "UCmEClzCBDx-vrt0GuSKBd9g",
      EntrePlanos: "UCZq_CYXRoRjKqidapMPujaQ",
      "Mohamad Hindi": "UC92stP3p40WmY-6-8X14zbQ",
    }),
    languages: channels({
      "Easy Portuguese": "UCGItHJHk5zoYHRQD6ZQ-mrA",
      "Speaking Brazilian": "UCGs6EbIt75S4IMKPRUU0JNQ",
      "Plain Portuguese": "UCDx_oRfWBSuLxlHTOtIQO1g",
    }),
    streamers: channels({
      Casimiro: "UC4aiJNDUviw_vMhdCq5Kq1Q",
      Gaules: "UC5ZTRH1zclthyc6b_D3m2Pw",
      Alanzoka: "UCIwspRtKNszHhIhl36gREjQ",
      "Coisa de Nerd": "UCuxfOdbKQy0tgGXcm9sjHiw",
    }),
    news: channels({
      "BBC News Brasil": "UCthbIFAxbXTTQEC7EcQvP1Q",
    }),
  },
  uk: {
    life: channels({
      Неїжко: "UCXrURGcafy5QCwNTX2rjN0g",
      "Узол і Манько": "UCwv4Vw-oa1cTPd4sfvDuSJw",
      "Як у нас в селі": "UCIcstVFsMa7ZT0L00FKejXA",
      "Мандри водія": "UCGN5m3Y5xwZRgPgy5sJQOqg",
      "Maki Asher": "UCk88AqOHYjr4tfLalPugvQA",
      "Вікторія UA": "UC9CGnKedzq0833U8ICRYXlA",
      "Моя дача, сад, город": "UCSnPsore662pNMDOq1-F3iw",
      "Двоє в океані": "UCnT0MtA2314Ysd3Pc6X5Wgw",
      ЧУШ: "UC7a3Uub07IL_FzGM6iu4mnw",
      "Vasiliy Sarana": "UCQIv5wJIi-5kDnc3ChoGYag",
    }),
    talk: channels({
      RAMINA: "UCLDEqLXMGf7tATPhB_eF1dA",
      "Маша Єфросиніна": "UCU6V_LEFT5orWJ8FoRqdjbg",
      DROZDOV: "UCbTYc9C7qsoI4eEmPMrt97Q",
      "Слава Дьомін": "UCCYLjcit0aprNRNCXxJejUQ",
    }),
    knowledge: channels({
      Ukraїner: "UCbNaKxi1j-Q5jWZDpJZp56g",
      "Клятий раціоналіст": "UCioz7pLeEpBNrFfwHb2m-pA",
      "Всесвіт UA": "UCi0Z9L9HrhD7oYpMs2pLxSw",
    }),
    leisure: channels({
      "Загін Кіноманів": "UCig7t6LFOjS2fKkhjbVLpjw",
      "Світ навиворіт": "UCbM5f7K1MCroCjCFSzumUIg",
      "Geek Journal": "UC0vnG5218gR_SRvWjl6D4fA",
      "Суспільне Спорт": "UCXZ4rKdpxhnhi5U4fEcJayQ",
      "Суспільне Культура": "UCpzZB5rRJ0W7KzjVvfbMxew",
      "Євген Клопотенко": "UCh6Pbd8waSQ0TNO3xCLy8hg",
    }),
    languages: channels({
      "Ukrainian Lessons": "UC9qn9b6-0EeAdJLpe6awJEw",
      "Speak Ukrainian": "UCSTYIEpLtn_dqY7mMBoF3kA",
    }),
    streamers: channels({
      OLDboi: "UC9S0Ge7cw73nqvZ4FOA3gAQ",
      PlayUA: "UCKJZ5id-vvCi9_5ERTmBNHQ",
    }),
    news: channels({
      "Суспільне Новини": "UCPY6gj8G7dqwPxg9KwHrj5Q",
    }),
  },
  pl: {
    life: channels({
      BezPlanu: "UCNu7GSRF7Y10OIWHQHpAx1g",
      "Tomasz Strzelczyk (Oddaszfartucha)": "UCHnTiRefXHNhLfr-vEF7ZLQ",
      "Rolnik Kieszonkowy": "UCTFmO_drOLJkbNohT6V-Ugg",
      "Red Lipstick Monster": "UCl0PF-MS9QRT1y8px7-NsuA",
      "Kołem Się Toczy": "UCG2kQBVlgG7kOigXZTcKrQw",
      "Maciej je": "UCmJICzQIRqRIDQjWAbN7nYA",
      "Adrian Trucker Paker": "UCVJ4ghUrTwkxes-wywFgTLQ",
      "Przez świat na fazie": "UC8uYStXS2ElBFLZVfuYzIxg",
      "Miki Dabes": "UC5TxcH4c3t6nmbreNMvr7iQ",
    }),
    talk: channels({
      "7 metrów pod ziemią": "UCwz-vpQaawff1CxXKpU-FAw",
      Żurnalista: "UC9zRB_xpaSpJxofUrltx1xQ",
      "Wojewódzki Kędzierski": "UCj9bG4EoZgLBUwOJ60-XRew",
      Imponderabilia: "UCoXxgqIOTa8qCM7Hd7RiURw",
    }),
    knowledge: channels({
      "Uwaga! Naukowy Bełkot": "UC_7PqixGIdE-jjoHKMPYpGA",
      "Nauka. To Lubię": "UCtcUMxUSMWUNBfOaKUv5cjg",
      "Radio Naukowe": "UCA3eFuPG9YK6aUj5pXa0Nxw",
      SciFun: "UCWTA5Yd0rAkQt5-9etIFoBA",
      Astrofaza: "UCIUYdIIld_2bsymqWDCdOFQ",
    }),
    leisure: channels({
      "Planeta Abstrakcja": "UCre8_q4wMsG1k72HvGaRcdw",
      Książulo: "UCqJuMiGXqB8Hl41YsGV_sMA",
      "Krzysztof Gonciarz": "UCzuvRWjh7k1SZm1RvqvIx4w",
      Sfilmowani: "UC1DrGABDv7XXG-qoZQktqkQ",
      "Podróże Busem Przez Świat": "UCQYLwxbnXGV8OgF6FEk20QA",
      "TVP Sport": "UCalwFtq-BVcszKLZ5k2vbLw",
    }),
    languages: channels({
      "Easy Polish": "UCPG9JpJITL7xETpVylMyrqA",
      "Polski Daily": "UCXxFYYBTWgJDEgkAvSkM36Q",
      "Real Polish": "UC08Pyl-LVr2aKiREeY6zh-w",
    }),
    streamers: channels({
      Blowek: "UC-BRUJOtblqGrftY6oRcOZw",
      reZigiusz: "UCLLNPuvRGKxSczJcxlOiMXg",
    }),
    news: channels({
      TVN24: "UC3R8278fJUWn2ysrOCJrmAQ",
    }),
  },
};
