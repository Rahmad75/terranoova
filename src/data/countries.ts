export type ContinentId = 'afrika' | 'amerika' | 'asia' | 'eropa' | 'oseania';

export interface ContinentMeta {
  id: ContinentId;
  name: string;
  expectedCount: number;
  center: [number, number];
  zoom: number;
  accentBg: string;
  accentText: string;
  description: string;
}

export interface Country {
  code: string;
  name: string;
  flag: string;
  continent: ContinentId;
  center: [number, number]; // [lng, lat]
  zoom: number;
  pitch?: number;
}

function isoToFlag(code: string): string {
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    ...[...upper].map((char) => 127397 + char.charCodeAt(0)),
  );
}

type RawCountry = [code: string, name: string, lng: number, lat: number, zoom: number, pitch?: number];

function buildCountries(continent: ContinentId, rows: RawCountry[]): Country[] {
  return rows.map(([code, name, lng, lat, zoom, pitch]) => ({
    code,
    name,
    flag: isoToFlag(code),
    continent,
    center: [lng, lat],
    zoom,
    pitch,
  }));
}

export const CONTINENTS: ContinentMeta[] = [
  {
    id: 'afrika',
    name: 'Afrika',
    expectedCount: 54,
    center: [21, 2],
    zoom: 2.8,
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    description: 'Utara, Barat, Tengah, Timur & Selatan',
  },
  {
    id: 'amerika',
    name: 'Amerika',
    expectedCount: 35,
    center: [-74, 12],
    zoom: 2.2,
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    description: 'Utara, Tengah, Karibia & Selatan',
  },
  {
    id: 'asia',
    name: 'Asia',
    expectedCount: 48,
    center: [92, 26],
    zoom: 2.7,
    accentBg: 'bg-teal-50',
    accentText: 'text-teal-700',
    description: 'Tenggara, Timur, Selatan, Tengah & Barat',
  },
  {
    id: 'eropa',
    name: 'Eropa',
    expectedCount: 44,
    center: [16, 52],
    zoom: 3.3,
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    description: 'Barat, Utara, Tengah, Timur & Selatan',
  },
  {
    id: 'oseania',
    name: 'Oseania',
    expectedCount: 14,
    center: [152, -20],
    zoom: 2.9,
    accentBg: 'bg-cyan-50',
    accentText: 'text-cyan-700',
    description: 'Australasia, Melanesia, Mikronesia & Polinesia',
  },
];

// 54 Negara Afrika
const AFRIKA_RAW: RawCountry[] = [
  ['ZA', 'Afrika Selatan', 24.5, -29.0, 4.8],
  ['DZ', 'Aljazair', 2.6, 28.0, 4.5],
  ['AO', 'Angola', 17.5, -12.3, 5.0],
  ['BJ', 'Benin', 2.3, 9.3, 6.2],
  ['BW', 'Botswana', 24.7, -22.3, 5.4],
  ['BF', 'Burkina Faso', -1.6, 12.2, 6.0],
  ['BI', 'Burundi', 29.9, -3.4, 7.6],
  ['TD', 'Chad', 18.7, 15.4, 4.9],
  ['ER', 'Eritrea', 39.8, 15.2, 6.1],
  ['SZ', 'Eswatini', 31.5, -26.5, 8.2],
  ['ET', 'Etiopia', 40.5, 9.1, 5.2],
  ['GA', 'Gabon', 11.6, -0.8, 6.1],
  ['GM', 'Gambia', -15.3, 13.4, 8.0],
  ['GH', 'Ghana', -1.0, 7.9, 6.2],
  ['GN', 'Guinea', -10.8, 10.4, 6.1],
  ['GQ', 'Guinea Khatulistiwa', 10.5, 1.6, 7.4],
  ['GW', 'Guinea-Bissau', -15.2, 11.8, 7.6],
  ['DJ', 'Jibuti', 42.6, 11.8, 7.8],
  ['CM', 'Kamerun', 12.4, 5.7, 5.5],
  ['KE', 'Kenya', 37.9, 0.2, 5.6],
  ['KM', 'Komoro', 43.3, -11.6, 9.0],
  ['LS', 'Lesotho', 28.2, -29.6, 7.8],
  ['LR', 'Liberia', -9.4, 6.4, 6.6],
  ['LY', 'Libya', 17.2, 26.8, 4.8],
  ['MG', 'Madagaskar', 46.9, -18.8, 5.1],
  ['MW', 'Malawi', 34.3, -13.2, 6.2],
  ['ML', 'Mali', -3.9, 17.6, 4.9],
  ['MA', 'Maroko', -7.1, 31.8, 5.4],
  ['MR', 'Mauritania', -10.9, 20.6, 5.0],
  ['MU', 'Mauritius', 57.5, -20.3, 9.5],
  ['EG', 'Mesir', 30.8, 26.8, 5.2],
  ['MZ', 'Mozambik', 35.5, -18.7, 5.0],
  ['NA', 'Namibia', 17.1, -22.9, 5.0],
  ['NE', 'Niger', 8.1, 17.6, 4.9],
  ['NG', 'Nigeria', 8.7, 9.1, 5.3],
  ['CI', 'Pantai Gading', -5.5, 7.5, 6.1],
  ['CF', 'Republik Afrika Tengah', 20.9, 6.6, 5.5],
  ['CD', 'Republik Demokratik Kongo', 23.6, -2.9, 4.6],
  ['CG', 'Republik Kongo', 15.8, -0.7, 5.9],
  ['RW', 'Rwanda', 29.9, -1.9, 8.0],
  ['ST', 'Sao Tome dan Principe', 6.6, 0.2, 9.5],
  ['SN', 'Senegal', -14.5, 14.5, 6.2],
  ['SC', 'Seychelles', 55.5, -4.6, 9.8],
  ['SL', 'Sierra Leone', -11.8, 8.5, 6.9],
  ['SO', 'Somalia', 46.2, 5.2, 5.1],
  ['SD', 'Sudan', 30.2, 15.5, 4.8],
  ['SS', 'Sudan Selatan', 31.3, 7.3, 5.6],
  ['CV', 'Tanjung Verde', -23.6, 15.1, 8.5],
  ['TZ', 'Tanzania', 34.9, -6.4, 5.3],
  ['TG', 'Togo', 0.8, 8.6, 6.9],
  ['TN', 'Tunisia', 9.5, 33.9, 6.1],
  ['UG', 'Uganda', 32.3, 1.4, 6.2],
  ['ZM', 'Zambia', 27.8, -13.1, 5.2],
  ['ZW', 'Zimbabwe', 29.2, -19.0, 5.8],
];

// 35 Negara Amerika
const AMERIKA_RAW: RawCountry[] = [
  ['US', 'Amerika Serikat', -98.5, 39.8, 3.6],
  ['AG', 'Antigua dan Barbuda', -61.8, 17.1, 9.8],
  ['AR', 'Argentina', -63.6, -38.4, 3.9],
  ['BS', 'Bahama', -77.4, 25.0, 6.8],
  ['BB', 'Barbados', -59.5, 13.2, 10.2],
  ['BZ', 'Belize', -88.5, 17.2, 7.3],
  ['BO', 'Bolivia', -64.7, -16.3, 4.9],
  ['BR', 'Brasil', -51.9, -14.2, 3.6],
  ['CL', 'Chili', -71.5, -35.7, 3.8],
  ['DM', 'Dominika', -61.4, 15.4, 10.0],
  ['EC', 'Ekuador', -78.2, -1.8, 6.0],
  ['SV', 'El Salvador', -88.9, 13.8, 8.0],
  ['GD', 'Grenada', -61.7, 12.1, 10.3],
  ['GT', 'Guatemala', -90.2, 15.8, 6.8],
  ['GY', 'Guyana', -58.9, 4.9, 6.2],
  ['HT', 'Haiti', -72.3, 19.0, 7.5],
  ['HN', 'Honduras', -86.2, 14.8, 6.6],
  ['JM', 'Jamaika', -77.3, 18.1, 8.2],
  ['CA', 'Kanada', -106.3, 56.1, 3.0],
  ['CO', 'Kolombia', -74.3, 4.6, 5.0],
  ['CR', 'Kosta Rika', -83.8, 9.9, 7.0],
  ['CU', 'Kuba', -77.8, 21.5, 6.0],
  ['MX', 'Meksiko', -102.5, 23.6, 4.4],
  ['NI', 'Nikaragua', -85.2, 12.9, 6.6],
  ['PA', 'Panama', -80.8, 8.5, 6.8],
  ['PY', 'Paraguay', -58.4, -23.4, 5.6],
  ['PE', 'Peru', -75.0, -9.2, 4.8],
  ['DO', 'Republik Dominika', -70.2, 18.7, 7.4],
  ['KN', 'Saint Kitts dan Nevis', -62.7, 17.3, 10.2],
  ['LC', 'Saint Lucia', -61.0, 13.9, 10.0],
  ['VC', 'Saint Vincent dan Grenadines', -61.2, 13.2, 10.0],
  ['SR', 'Suriname', -56.0, 3.9, 6.4],
  ['TT', 'Trinidad dan Tobago', -61.2, 10.5, 8.6],
  ['UY', 'Uruguay', -55.8, -32.5, 6.2],
  ['VE', 'Venezuela', -66.6, 6.4, 5.2],
];

// 48 Negara Asia
const ASIA_RAW: RawCountry[] = [
  ['AF', 'Afganistan', 67.7, 33.9, 5.4],
  ['SA', 'Arab Saudi', 45.1, 23.9, 4.7],
  ['AM', 'Armenia', 45.0, 40.1, 7.5],
  ['AZ', 'Azerbaijan', 47.6, 40.1, 6.8],
  ['BH', 'Bahrain', 50.6, 26.0, 10.0],
  ['BD', 'Bangladesh', 90.4, 23.7, 6.4],
  ['BT', 'Bhutan', 90.4, 27.5, 7.8],
  ['BN', 'Brunei Darussalam', 114.7, 4.5, 8.8],
  ['PH', 'Filipina', 121.8, 12.9, 5.3],
  ['GE', 'Georgia', 43.4, 42.3, 6.8],
  ['IN', 'India', 78.9, 21.8, 4.3],
  ['ID', 'Indonesia', 113.9, -2.5, 4.5],
  ['IQ', 'Irak', 43.7, 33.2, 5.7],
  ['IR', 'Iran', 53.7, 32.4, 4.8],
  ['IL', 'Israel', 34.9, 31.5, 7.2],
  ['JP', 'Jepang', 138.3, 36.2, 5.2],
  ['KH', 'Kamboja', 104.9, 12.6, 6.4],
  ['KZ', 'Kazakhstan', 66.9, 48.0, 4.1],
  ['KG', 'Kirgizstan', 74.8, 41.2, 6.2],
  ['KR', 'Korea Selatan', 127.8, 35.9, 6.6],
  ['KP', 'Korea Utara', 127.5, 40.3, 6.2],
  ['KW', 'Kuwait', 47.5, 29.3, 7.8],
  ['LA', 'Laos', 102.5, 19.9, 5.8],
  ['LB', 'Lebanon', 35.9, 33.9, 8.2],
  ['MV', 'Maladewa', 73.5, 4.2, 8.2],
  ['MY', 'Malaysia', 109.7, 3.8, 5.2],
  ['MN', 'Mongolia', 103.8, 46.9, 4.5],
  ['MM', 'Myanmar', 96.0, 21.9, 5.2],
  ['NP', 'Nepal', 84.1, 28.4, 6.3],
  ['OM', 'Oman', 55.9, 21.5, 5.6],
  ['PK', 'Pakistan', 69.3, 30.4, 5.0],
  ['PS', 'Palestina', 35.2, 31.9, 8.3],
  ['QA', 'Qatar', 51.2, 25.3, 8.4],
  ['SG', 'Singapura', 103.8198, 1.3521, 11.4, 42],
  ['CY', 'Siprus', 33.4, 35.1, 8.3],
  ['LK', 'Sri Lanka', 80.8, 7.9, 6.8],
  ['SY', 'Suriah', 38.9, 34.8, 6.2],
  ['TJ', 'Tajikistan', 71.3, 38.9, 6.4],
  ['TH', 'Thailand', 100.9, 15.8, 5.3],
  ['TL', 'Timor Leste', 125.7, -8.8, 7.8],
  ['CN', 'Tiongkok', 104.2, 35.9, 3.8],
  ['TR', 'Turki', 35.2, 39.0, 5.3],
  ['TM', 'Turkmenistan', 59.6, 38.9, 5.4],
  ['AE', 'Uni Emirat Arab', 54.0, 24.3, 6.8],
  ['UZ', 'Uzbekistan', 64.6, 41.4, 5.4],
  ['VN', 'Vietnam', 106.7, 16.1, 5.3],
  ['YE', 'Yaman', 48.5, 15.6, 5.6],
  ['JO', 'Yordania', 36.2, 30.6, 6.7],
];

// 44 Negara Eropa
const EROPA_RAW: RawCountry[] = [
  ['AL', 'Albania', 20.2, 41.2, 7.0],
  ['AD', 'Andorra', 1.5218, 42.5063, 11.2, 40],
  ['AT', 'Austria', 14.5, 47.5, 6.2],
  ['NL', 'Belanda', 5.3, 52.1, 6.8],
  ['BY', 'Belarus', 27.9, 53.7, 5.8],
  ['BE', 'Belgia', 4.5, 50.5, 7.2],
  ['BA', 'Bosnia dan Herzegovina', 17.7, 43.9, 6.9],
  ['BG', 'Bulgaria', 25.5, 42.7, 6.5],
  ['CZ', 'Ceko', 15.5, 49.8, 6.6],
  ['DK', 'Denmark', 9.5, 56.2, 6.4],
  ['EE', 'Estonia', 25.0, 58.6, 6.8],
  ['FI', 'Finlandia', 25.7, 63.5, 4.9],
  ['HU', 'Hungaria', 19.5, 47.2, 6.5],
  ['GB', 'Inggris Raya', -3.4, 54.4, 5.3],
  ['IE', 'Irlandia', -8.2, 53.4, 6.5],
  ['IS', 'Islandia', -19.0, 64.9, 5.7],
  ['IT', 'Italia', 12.6, 42.8, 5.3],
  ['DE', 'Jerman', 10.4, 51.2, 5.5],
  ['HR', 'Kroasia', 15.2, 45.1, 6.5],
  ['LV', 'Latvia', 24.6, 56.9, 6.7],
  ['LI', 'Liechtenstein', 9.5554, 47.141, 11.2, 40],
  ['LT', 'Lituania', 23.9, 55.2, 6.7],
  ['LU', 'Luksemburg', 6.13, 49.81, 8.8],
  ['MK', 'Makedonia Utara', 21.7, 41.6, 7.5],
  ['MT', 'Malta', 14.3754, 35.9375, 10.4],
  ['MD', 'Moldova', 28.4, 47.4, 6.9],
  ['MC', 'Monako', 7.4246, 43.7384, 14.2, 52],
  ['ME', 'Montenegro', 19.4, 42.7, 7.6],
  ['NO', 'Norwegia', 10.5, 62.5, 4.7],
  ['PL', 'Polandia', 19.1, 51.9, 5.7],
  ['PT', 'Portugal', -8.2, 39.4, 6.0],
  ['FR', 'Prancis', 2.2, 46.2, 5.3],
  ['RO', 'Rumania', 25.0, 45.9, 5.9],
  ['RU', 'Rusia', 92.0, 61.5, 2.7],
  ['SM', 'San Marino', 12.4578, 43.9424, 11.8, 42],
  ['RS', 'Serbia', 21.0, 44.0, 6.5],
  ['SK', 'Slowakia', 19.7, 48.7, 6.8],
  ['SI', 'Slovenia', 15.0, 46.1, 7.4],
  ['ES', 'Spanyol', -3.7, 40.5, 5.3],
  ['SE', 'Swedia', 18.6, 62.2, 4.6],
  ['CH', 'Swiss', 8.2, 46.8, 6.8],
  ['UA', 'Ukraina', 31.2, 48.4, 5.2],
  ['VA', 'Vatikan', 12.4534, 41.9029, 15.5, 55],
  ['GR', 'Yunani', 21.8, 39.1, 5.9],
];

// 14 Negara Oseania
const OSEANIA_RAW: RawCountry[] = [
  ['AU', 'Australia', 133.8, -25.3, 3.8],
  ['FJ', 'Fiji', 178.0, -17.7, 7.2],
  ['MH', 'Kepulauan Marshall', 171.2, 7.1, 6.5],
  ['SB', 'Kepulauan Solomon', 160.2, -9.6, 6.2],
  ['KI', 'Kiribati', -157.4, 1.9, 5.5],
  ['FM', 'Mikronesia', 158.2, 6.9, 6.8],
  ['NR', 'Nauru', 166.9315, -0.5228, 12.0],
  ['PW', 'Palau', 134.5825, 7.515, 8.8],
  ['PG', 'Papua Nugini', 143.9, -6.3, 5.3],
  ['WS', 'Samoa', -172.1, -13.8, 8.8],
  ['NZ', 'Selandia Baru', 172.5, -41.5, 5.0],
  ['TO', 'Tonga', -175.2, -21.2, 8.0],
  ['TV', 'Tuvalu', 179.2, -7.5, 9.2],
  ['VU', 'Vanuatu', 166.9, -15.4, 6.6],
];

export const COUNTRIES_BY_CONTINENT: Record<ContinentId, Country[]> = {
  afrika: buildCountries('afrika', AFRIKA_RAW),
  amerika: buildCountries('amerika', AMERIKA_RAW),
  asia: buildCountries('asia', ASIA_RAW),
  eropa: buildCountries('eropa', EROPA_RAW),
  oseania: buildCountries('oseania', OSEANIA_RAW),
};

export const ALL_COUNTRIES: Country[] = [
  ...COUNTRIES_BY_CONTINENT.afrika,
  ...COUNTRIES_BY_CONTINENT.amerika,
  ...COUNTRIES_BY_CONTINENT.asia,
  ...COUNTRIES_BY_CONTINENT.eropa,
  ...COUNTRIES_BY_CONTINENT.oseania,
];

export function getContinentById(id: ContinentId): ContinentMeta {
  return CONTINENTS.find((c) => c.id === id) ?? CONTINENTS[0];
}
