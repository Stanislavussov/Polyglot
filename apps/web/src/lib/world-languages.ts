/**
 * Every language a photo may be in: the living languages of ISO 639-1 and the big ones it left out, such as Cantonese.
 * A traveller's choice, so it is far wider than the languages we teach, and nothing depends on how well each is
 * translated. Names and flags come from the browser.
 */
export const WORLD_LANGUAGES: readonly string[] =
  "aa ab af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cs cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz id ig ii ik is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nd ne ng nl no nr nv ny oc oj om or os pa pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt ty ug uk ur uz ve vi wa wo xh yi yo za zh zu ast bho ceb ckb haw hmn ilo kok kri mai min mni nds nso sah sat scn tpi yue".split(
    " ",
  );

export interface NamedLanguage {
  code: string;
  name: string;
  /** Its name in itself and in English: a traveller may have read either on the spot. */
  aliases: string[];
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** The languages whose name, alias or code begins with or contains what was typed; a name that begins with it first. */
export function findLanguages(typed: string, languages: readonly NamedLanguage[]): NamedLanguage[] {
  const wanted = plain(typed.trim());
  if (!wanted) return [...languages];
  const rank = ({ code, name, aliases }: NamedLanguage) => {
    const names = [name, ...aliases].map(plain);
    if (code === wanted || names.some((text) => text.startsWith(wanted))) return 0;
    return names.some((text) => text.includes(wanted)) ? 1 : 2;
  };
  return languages.filter((language) => rank(language) < 2).sort((a, b) => rank(a) - rank(b));
}
