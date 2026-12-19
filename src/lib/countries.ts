import { norm } from "./data";

// Nome (SGMAI, em português) -> código ISO 3166-1 numérico (world-atlas)
const TABLE: [string, string][] = [
  ["alemanha", "276"], ["andorra", "020"], ["angola", "024"], ["argentina", "032"], ["arabia saudita", "682"],
  ["australia", "036"], ["austria", "040"], ["belgica", "056"], ["brasil", "076"], ["bulgaria", "100"],
  ["cabo verde", "132"], ["canada", "124"], ["catar", "634"], ["qatar", "634"], ["chile", "152"], ["china", "156"],
  ["chipre", "196"], ["chequia", "203"], ["republica checa", "203"], ["colombia", "170"],
  ["congo (republica democratica", "180"], ["republica democratica do congo", "180"], ["congo", "178"],
  ["coreia", "410"], ["costa do marfim", "384"], ["croacia", "191"], ["dinamarca", "208"],
  ["emirados arabes", "784"], ["emiratos arabes", "784"], ["eslovaquia", "703"], ["espanha", "724"],
  ["estados unidos", "840"], ["etiopia", "231"], ["russia", "643"], ["finlandia", "246"], ["franca", "250"],
  ["grecia", "300"], ["guine-bissau", "624"], ["holanda", "528"], ["paises baixos", "528"], ["hungria", "348"],
  ["indonesia", "360"], ["irlanda", "372"], ["israel", "376"], ["italia", "380"], ["japao", "392"],
  ["luxemburgo", "442"], ["marrocos", "504"], ["mocambique", "508"], ["mexico", "484"], ["namibia", "516"],
  ["noruega", "578"], ["panama", "591"], ["peru", "604"], ["polonia", "616"], ["quenia", "404"],
  ["reino unido", "826"], ["romenia", "642"], ["senegal", "686"], ["singapura", "702"], ["suecia", "752"],
  ["suica", "756"], ["sao tome", "678"], ["servia", "688"], ["tailandia", "764"], ["timor", "626"],
  ["tunisia", "788"], ["turquia", "792"], ["ucrania", "804"], ["uruguai", "858"], ["venezuela", "862"],
  ["zimbabu", "716"], ["zimbabwe", "716"], ["africa do sul", "710"], ["india", "356"], ["macau", "446"],
  ["moldavia", "498"], ["malta", "470"], ["islandia", "352"], ["estonia", "233"], ["letonia", "428"],
  ["lituania", "440"], ["eslovenia", "705"], ["guine equatorial", "226"], ["argelia", "012"], ["egipto", "818"],
  ["paraguai", "600"], ["equador", "218"], ["bolivia", "068"], ["cuba", "192"], ["filipinas", "608"],
  ["malasia", "458"], ["nova zelandia", "554"], ["vietname", "704"], ["libano", "422"], ["jordania", "400"],
  ["kuwait", "414"], ["oma", "512"], ["bahrein", "048"], ["nigeria", "566"], ["gana", "288"], ["gabao", "266"],
  ["tanzania", "834"], ["uganda", "800"], ["ruanda", "646"], ["madagascar", "450"], ["mauricia", "480"],
  ["botswana", "072"], ["zambia", "894"], ["malawi", "454"], ["mali", "466"], ["mauritania", "478"],
  ["cazaquistao", "398"], ["georgia", "268"], ["armenia", "051"], ["azerbaijao", "031"], ["albania", "008"],
  ["montenegro", "499"], ["macedonia", "807"], ["bosnia", "070"], ["bielorrussia", "112"], ["costa rica", "188"],
  ["guatemala", "320"], ["republica dominicana", "214"], ["paquistao", "586"], ["irao", "364"], ["iraque", "368"],
];

export function countryIso(name: string): string | null {
  const n = norm(name);
  if (n.startsWith("restantes") || n.startsWith("paises da") || n.startsWith("paises de")) return null;
  for (const [k, iso] of TABLE) if (n.startsWith(k) || n === k) return iso;
  for (const [k, iso] of TABLE) if (n.includes(k)) return iso;
  return null;
}
