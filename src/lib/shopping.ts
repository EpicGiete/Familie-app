export const CATEGORIES = [
  { id: "groenten", label: "Groenten & fruit", icon: "🥦" },
  { id: "bakkerij", label: "Brood & bakkerij", icon: "🥖" },
  { id: "zuivel", label: "Zuivel & eieren", icon: "🧀" },
  { id: "vlees", label: "Vlees, vis & veggie", icon: "🥩" },
  { id: "diepvries", label: "Diepvries", icon: "🧊" },
  { id: "voorraad", label: "Voorraadkast", icon: "🥫" },
  { id: "dranken", label: "Dranken", icon: "🧃" },
  { id: "huishouden", label: "Huishouden", icon: "🧽" },
  { id: "verzorging", label: "Verzorging", icon: "🧴" },
  { id: "andere", label: "Andere", icon: "🛍️" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const isCategory = (v: string): v is CategoryId => CATEGORIES.some((c) => c.id === v);

// Eerste gok voor nieuwe producten. Daarna onthoudt de app wat jullie kiezen.
const GUESSES: Record<string, string[]> = {
  groenten: ["appel", "banaan", "tomaat", "sla", "wortel", "ui", "look", "paprika", "komkommer", "aardappel", "citroen", "druif", "peer", "broccoli", "champignon", "courgette", "prei", "spinazie", "aardbei", "sinaas", "avocado", "kiwi"],
  bakkerij: ["brood", "pistolet", "croissant", "koffiekoek", "wrap", "beschuit", "toast", "taart"],
  zuivel: ["melk", "kaas", "yoghurt", "boter", "eieren", "ei", "room", "platte kaas", "pudding", "mozzarella", "feta"],
  vlees: ["kip", "gehakt", "worst", "ham", "spek", "zalm", "vis", "steak", "filet", "tofu", "burger", "salami", "kalkoen"],
  diepvries: ["ijs", "frieten", "pizza", "diepvries", "erwten"],
  voorraad: ["pasta", "rijst", "bloem", "suiker", "olie", "azijn", "saus", "soep", "koffie", "thee", "choco", "confituur", "cornflakes", "muesli", "chips", "koekjes", "zout", "peper", "kruiden", "blik", "noten", "chocolade"],
  dranken: ["water", "cola", "bier", "wijn", "sap", "limonade", "frisdrank", "spuitwater"],
  huishouden: ["wc-papier", "toiletpapier", "keukenrol", "afwas", "vaatwas", "wasmiddel", "vuilniszak", "spons", "aluminiumfolie", "allesreiniger", "batterij", "lamp"],
  verzorging: ["tandpasta", "shampoo", "zeep", "deo", "douchegel", "luiers", "maandverband", "tandenborstel", "zonnecrème", "pleisters"],
};

export function guessCategory(name: string): CategoryId {
  const n = ` ${name.toLowerCase()}`;
  // Alleen aan het begin van een woord zoeken: "shampoo" is geen "ham".
  for (const [cat, words] of Object.entries(GUESSES)) {
    if (words.some((w) => n.includes(` ${w}`) || n.includes(`-${w}`))) return cat as CategoryId;
  }
  return "andere";
}
