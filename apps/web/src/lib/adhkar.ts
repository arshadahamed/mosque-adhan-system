/**
 * The adhkar after the obligatory prayers, in the order of the sheet "Adhkar After
 * Salah" (lifewithallah.com). The verses are copied unchanged from the Tanzil Qur'an text
 * (tanzil.net, CC BY 3.0). Do not retype any of the Arabic by hand.
 */
export interface Dhikr {
  id: string;
  /** Each part starts a new line, except the verses of a surah. */
  parts: { text: string; times?: number; verse?: number }[];
  /** What it means, in English. */
  meaning?: string;
  /** For the Qur'an its place, instead of a meaning. */
  verses?: string;
  /** The collection of hadith that tells of it. */
  source: string;
  /** About how long it takes to read, with its repetitions. */
  seconds: number;
  onlyAfter?: string[];
}

export const ADHKAR: Dhikr[] = [
  {
    id: "istighfar",
    parts: [
      { text: "أَسْتَغْفِرُ اللهَ", times: 3 },
      { text: "اَللّٰهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ" },
    ],
    meaning:
      "I ask Allah for forgiveness. O Allah, You are Peace and peace comes from You. Blessed are You, Owner of majesty and honour.",
    source: "Muslim",
    seconds: 20,
  },
  {
    id: "none-withholds",
    parts: [
      { text: "لَا إِلٰهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، اَللّٰهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ" },
    ],
    meaning:
      "None has the right to be worshipped but Allah alone, without any partner. His is the kingdom, and His is the praise, and He has power over all things. O Allah, no one can hold back what You give, no one can give what You hold back, and riches do not help the rich against You.",
    source: "al-Bukhari",
    seconds: 25,
  },
  {
    id: "no-might",
    parts: [
      { text: "لَا إِلٰهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللهِ، لَا إِلٰهَ إِلَّا اللهُ، وَلَا نَعْبُدُ إِلَّا إِيَّاهُ، لَهُ النِّعْمَةُ وَلَهُ الْفَضْلُ وَلَهُ الثَّنَاءُ الْحَسَنُ، لَا إِلٰهَ إِلَّا اللهُ مُخْلِصِينَ لَهُ الدِّينَ، وَلَوْ كَرِهَ الْكَافِرُونَ" },
    ],
    meaning:
      "None has the right to be worshipped but Allah alone, without any partner. His is the kingdom, and His is the praise, and He has power over all things. There is no might and no strength except through Allah. We worship none but Him. His are all favour, all grace and the most beautiful praise. Our religion is for Him alone, even if the disbelievers dislike it.",
    source: "Muslim",
    seconds: 30,
  },
  {
    id: "help-me",
    parts: [{ text: "اَللّٰهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ" }],
    meaning: "O Allah, help me to remember You, to thank You and to worship You well.",
    source: "Abu Dawud",
    seconds: 10,
  },
  {
    id: "tasbih",
    parts: [
      { text: "سُبْحَانَ اللهِ", times: 33 },
      { text: "اَلْحَمْدُ لِلّٰهِ", times: 33 },
      { text: "اَللهُ أَكْبَرُ", times: 33 },
    ],
    meaning: "Glory be to Allah. All praise is for Allah. Allah is the greatest.",
    source: "Muslim",
    seconds: 90,
  },
  {
    id: "tahlil",
    parts: [
      { text: "لَا إِلٰهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ" },
    ],
    meaning:
      "None has the right to be worshipped but Allah alone, without any partner. His is the kingdom, and His is the praise, and He has power over all things.",
    source: "Muslim",
    seconds: 10,
  },
  {
    id: "kursi",
    parts: [
      { text: "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ" },
    ],
    verses: "Ayat al-Kursi, Surah Al-Baqarah 255",
    source: "an-Nasa'i",
    seconds: 45,
  },
  {
    id: "ikhlas",
    parts: [
      { text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" },
      { text: "قُلْ هُوَ اللَّهُ أَحَدٌ", verse: 1 },
      { text: "اللَّهُ الصَّمَدُ", verse: 2 },
      { text: "لَمْ يَلِدْ وَلَمْ يُولَدْ", verse: 3 },
      { text: "وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ", verse: 4 },
    ],
    verses: "Surah Al-Ikhlas",
    source: "Abu Dawud",
    seconds: 15,
  },
  {
    id: "falaq",
    parts: [
      { text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" },
      { text: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ", verse: 1 },
      { text: "مِنْ شَرِّ مَا خَلَقَ", verse: 2 },
      { text: "وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ", verse: 3 },
      { text: "وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ", verse: 4 },
      { text: "وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ", verse: 5 },
    ],
    verses: "Surah Al-Falaq",
    source: "Abu Dawud",
    seconds: 20,
  },
  {
    id: "nas",
    parts: [
      { text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" },
      { text: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ", verse: 1 },
      { text: "مَلِكِ النَّاسِ", verse: 2 },
      { text: "إِلَٰهِ النَّاسِ", verse: 3 },
      { text: "مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ", verse: 4 },
      { text: "الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ", verse: 5 },
      { text: "مِنَ الْجِنَّةِ وَالنَّاسِ", verse: 6 },
    ],
    verses: "Surah An-Nas",
    source: "Abu Dawud",
    seconds: 25,
  },
  {
    id: "ten-times",
    parts: [
      { text: "لَا إِلٰهَ إِلَّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، يُحْيِي وَيُمِيتُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ", times: 10 },
    ],
    meaning:
      "None has the right to be worshipped but Allah alone, without any partner. His is the kingdom, and His is the praise. He gives life and He gives death, and He has power over all things.",
    source: "Ahmad",
    seconds: 65,
    onlyAfter: ["fajr", "maghrib"],
  },
];

export const adhkarAfter = (prayer: string) => ADHKAR.filter((d) => d.onlyAfter?.includes(prayer) ?? true);

const readingSeconds = (list: Pick<Dhikr, "seconds">[]) => list.reduce((sum, d) => sum + d.seconds, 0);

/** Rounded, for the admin panel. */
export const readingMinutes = (prayer: string) => Math.round(readingSeconds(adhkarAfter(prayer)) / 60);

/**
 * Which dhikr is on the screen. All of them are shown once in the time there is, longer ones for
 * longer. Only when there is time to read them all twice do they start again. `passed` is how
 * much of the time of this dhikr is over, from 0 to 1.
 */
export function adhkarAt(list: Pick<Dhikr, "seconds">[], elapsed: number, total: number) {
  const once = readingSeconds(list);
  const rounds = Math.max(1, Math.floor(total / once));
  const pace = total / (rounds * once);
  if (!(pace > 0) || elapsed <= 0) return { index: 0, passed: 0 };
  if (elapsed >= total) return { index: list.length - 1, passed: 1 };
  let left = (elapsed / pace) % once;
  let index = 0;
  while (left >= list[index].seconds) left -= list[index++].seconds;
  return { index, passed: left / list[index].seconds };
}
