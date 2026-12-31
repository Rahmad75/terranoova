export type CityLanguage = 'id' | 'en' | 'es' | 'fr' | 'ar' | 'ja';

export interface NpcPhrase {
  local: string;
  en: string;
}

export const NPC_PHRASES: Record<CityLanguage, NpcPhrase[]> = {
  id: [
    {
      local: 'Pasar malam buka hari Jumat?',
      en: 'Is the night market open on Friday?',
    },
    {
      local: 'Kopi susu di sudut jalan enak sekali.',
      en: 'The iced milk coffee on the corner is really good.',
    },
    {
      local: 'Cuaca siang ini cukup cerah, ya!',
      en: 'The weather is quite sunny this afternoon!',
    },
    {
      local: 'Bus menuju pusat kota lewat sini?',
      en: 'Does the bus to downtown pass by here?',
    },
    {
      local: 'Ayo mampir makan siang dekat taman.',
      en: "Let's grab lunch near the park.",
    },
    {
      local: 'Jalan utama agak ramai jam segini.',
      en: 'The main street is pretty busy at this hour.',
    },
    {
      local: 'Sore nanti sepertinya turun hujan sebentar.',
      en: 'It might rain briefly later this afternoon.',
    },
    {
      local: 'Saya suka suasana kota saat pagi hari.',
      en: 'I love the city vibe in the morning.',
    },
    {
      local: 'Toko roti baru di seberang sudah buka!',
      en: 'The new bakery across the street is open!',
    },
    {
      local: 'Hati-hati menyeberang, lalu lintas ramai.',
      en: 'Be careful crossing, traffic is busy.',
    },
  ],
  en: [
    {
      local: 'Nice breeze walking past the park today.',
      en: 'Great weather for a stroll.',
    },
    {
      local: 'Do you know if the coffee shop is still open?',
      en: 'Checking cafe opening hours.',
    },
    {
      local: 'The street looks really lively this afternoon.',
      en: 'Busy daytime city atmosphere.',
    },
    {
      local: 'I need to catch the next bus at the corner.',
      en: 'Heading to the bus stop.',
    },
    {
      local: 'That new bakery smells amazing!',
      en: 'Fresh bread from across the street.',
    },
    {
      local: 'Watch the crosswalk, cars are moving fast.',
      en: 'Stay safe crossing the road.',
    },
    {
      local: 'Are we meeting by the fountain later?',
      en: 'Making plans near the square.',
    },
    {
      local: 'Sunlight looks great on these buildings.',
      en: 'Bright afternoon cityscape.',
    },
    {
      local: 'Is the weekend market setting up nearby?',
      en: 'Asking about the local market.',
    },
    {
      local: 'Time for a quick break under the trees.',
      en: 'Resting in the shade.',
    },
  ],
  es: [
    {
      local: '¿El mercado nocturno abre los viernes?',
      en: 'Is the night market open on Fridays?',
    },
    {
      local: 'El café de la esquina está delicioso.',
      en: 'The coffee shop on the corner is delicious.',
    },
    {
      local: 'Qué día tan soleado para caminar.',
      en: 'What a sunny day for a walk.',
    },
    {
      local: '¿Por aquí pasa el autobús al centro?',
      en: 'Does the bus to downtown pass here?',
    },
    {
      local: 'Vamos a almorzar cerca del parque.',
      en: "Let's have lunch near the park.",
    },
    {
      local: 'La avenida está un poco llena hoy.',
      en: 'The avenue is a bit crowded today.',
    },
    {
      local: 'Me encanta esta plaza por la mañana.',
      en: 'I love this square in the morning.',
    },
    {
      local: 'La panadería nueva ya está abierta.',
      en: 'The new bakery is already open.',
    },
    {
      local: 'Ten cuidado al cruzar la calle.',
      en: 'Be careful when crossing the street.',
    },
    {
      local: 'Nos vemos frente a la fuente luego.',
      en: 'See you in front of the fountain later.',
    },
  ],
  fr: [
    {
      local: 'Le marché nocturne ouvre vendredi ?',
      en: 'Is the night market open on Friday?',
    },
    {
      local: 'Le café au coin de la rue est excellent.',
      en: 'The cafe on the corner is great.',
    },
    {
      local: 'Il fait vraiment beau pour se promener.',
      en: 'It is really nice out for a walk.',
    },
    {
      local: 'Le bus pour le centre passe par ici ?',
      en: 'Does the bus to downtown pass here?',
    },
    {
      local: 'On déjeune près du parc aujourd’hui ?',
      en: 'Shall we have lunch near the park today?',
    },
    {
      local: 'La rue principale est très animée.',
      en: 'The main street is very lively.',
    },
    {
      local: 'La nouvelle boulangerie vient d’ouvrir !',
      en: 'The new bakery just opened!',
    },
    {
      local: 'J’aime beaucoup l’ambiance de ce quartier.',
      en: 'I really like the vibe of this neighborhood.',
    },
    {
      local: 'Fais attention en traversant la route.',
      en: 'Be careful when crossing the road.',
    },
    {
      local: 'On se retrouve près de la fontaine ?',
      en: 'Shall we meet near the fountain?',
    },
  ],
  ar: [
    {
      local: 'هل السوق الليلي مفتوح يوم الجمعة؟',
      en: 'Is the night market open on Friday?',
    },
    {
      local: 'القهوة في المقهى المقابل رائعة جداً.',
      en: 'The coffee at the cafe across is great.',
    },
    {
      local: 'الطقس مشمس وجميل للمشي اليوم.',
      en: 'The weather is sunny and nice for a walk.',
    },
    {
      local: 'هل تمر الحافلة إلى وسط المدينة من هنا؟',
      en: 'Does the bus to downtown pass here?',
    },
    {
      local: 'هيا نتناول الغداء قرب الحديقة.',
      en: "Let's have lunch near the park.",
    },
    {
      local: 'الشارع الرئيسي مزدحم قليلاً الآن.',
      en: 'The main street is a bit busy right now.',
    },
    {
      local: 'المخبز الجديد فتح أبوابه هذا الصباح!',
      en: 'The new bakery opened this morning!',
    },
    {
      local: 'أحب هدوء المدينة في الصباح الباكر.',
      en: 'I love the calm city in the early morning.',
    },
    {
      local: 'انتبه عند عبور الطريق.',
      en: 'Be careful when crossing the road.',
    },
    {
      local: 'نلتقي عند النافورة بعد قليل.',
      en: 'See you by the fountain in a bit.',
    },
  ],
  ja: [
    {
      local: '金曜日はナイトマーケットが開いていますか？',
      en: 'Is the night market open on Friday?',
    },
    {
      local: '角のカフェのコーヒー、とても美味しいですよ。',
      en: 'The coffee at the corner cafe is really good.',
    },
    {
      local: '今日は散歩日和のいい天気ですね。',
      en: 'It is lovely weather for a walk today.',
    },
    {
      local: '市街地行きのバスはここを通りますか？',
      en: 'Does the bus to downtown pass here?',
    },
    {
      local: '公園の近くでお昼ごはんを食べましょう。',
      en: "Let's have lunch near the park.",
    },
    {
      local: 'この時間は大通りが少し混んでいますね。',
      en: 'The main street is a bit busy at this hour.',
    },
    {
      local: '向かいの新しいパン屋さんが開きました！',
      en: 'The new bakery across the street is open!',
    },
    {
      local: '朝の街の雰囲気は気持ちいいですね。',
      en: 'The morning vibe of the city feels great.',
    },
    {
      local: '横断歩道を渡るときは気をつけて。',
      en: 'Be careful when crossing the crosswalk.',
    },
    {
      local: 'あとで噴水の前で会いましょう。',
      en: "Let's meet in front of the fountain later.",
    },
  ],
};

const ID_MS_COUNTRIES = new Set(['ID', 'MY', 'BN']);
const ES_COUNTRIES = new Set([
  'ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'BO', 'PY', 'UY',
  'GT', 'CU', 'DO', 'HN', 'NI', 'CR', 'PA', 'SV', 'GQ',
]);
const FR_COUNTRIES = new Set([
  'FR', 'BE', 'MC', 'LU', 'HT', 'SN', 'CI', 'CM', 'MG', 'CD', 'CG',
  'ML', 'BF', 'NE', 'TG', 'BJ', 'GA', 'GN', 'TD', 'CF', 'BI', 'RW', 'KM', 'DJ',
]);
const AR_COUNTRIES = new Set([
  'SA', 'AE', 'EG', 'IQ', 'JO', 'LB', 'SY', 'KW', 'QA', 'BH', 'OM', 'YE',
  'MA', 'DZ', 'TN', 'LY', 'SD', 'PS', 'MR', 'SO',
]);

// Left-hand traffic countries (includes Indonesia, Malaysia, Brunei, Fiji, UK, Japan, Australia)
const LEFT_HAND_TRAFFIC_COUNTRIES = new Set([
  'ID', 'MY', 'BN', 'FJ', 'GB', 'JP', 'AU',
  'NZ', 'SG', 'TH', 'IN', 'IE', 'ZA', 'KE', 'LK', 'PK', 'BD', 'NP', 'CY', 'MT',
]);

export function getCountryLanguage(countryCode?: string | null): CityLanguage {
  if (!countryCode) return 'en';
  const code = countryCode.toUpperCase();
  if (ID_MS_COUNTRIES.has(code)) return 'id';
  if (code === 'JP') return 'ja';
  if (ES_COUNTRIES.has(code)) return 'es';
  if (FR_COUNTRIES.has(code)) return 'fr';
  if (AR_COUNTRIES.has(code)) return 'ar';
  return 'en';
}

export function isLeftHandTraffic(countryCode?: string | null): boolean {
  if (!countryCode) return false;
  return LEFT_HAND_TRAFFIC_COUNTRIES.has(countryCode.toUpperCase());
}

/**
 * Natural casual Indonesian chat phrases displayed inside NPC speech bubbles (no English).
 */
export const INDONESIAN_NPC_PHRASES: string[] = [
  'Hati-hati nyebrang ya, mobil lagi ramai',
  'Wangi roti dari toko sebelah enak banget',
  'Cuaca siang ini cerah banget buat jalan-jalan',
  'Kopi susu di sudut jalan itu mantap banget!',
  'Bus ke pusat kota lewat sini nggak ya?',
  'Yuk mampir makan siang dekat taman',
  'Jalan utama agak macet jam segini',
  'Sore nanti kayaknya bakal gerimis sebentar',
  'Enak banget ya suasana pagi di sini',
  'Pasar malam buka nanti malam nggak ya?',
  'Ngopi dulu sebentar ah, haus banget',
  'Anginnya adem banget di bawah pohon ini',
  'Toko kue baru di seberang udah buka nih!',
  'Ramai banget ya orang lalu-lalang hari ini',
  'Wah, langitnya biru bersih banget siang ini',
  'Jangan lupa minum air ya, panas banget nih',
  'Abis ini mau mampir ke minimarket dulu ah',
  'Seru juga ya jalan kaki sore-sore gini',
];
