import { getCountryDetail } from './countryDetails';
export { formatPopulation } from './countryDetails';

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
  subregion: string;
  capital: string;
  population: number;
  currencyCode: string;
  currencyName: string;
  language: string;
  center: [number, number]; // [lng, lat]
  capitalInfo?: {
    latlng: [number, number]; // [lat, lng]
  };
  zoom: number;
  pitch?: number;
}

function isoToFlag(code: string): string {
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    ...[...upper].map((char) => 127397 + char.charCodeAt(0)),
  );
}

// Tuple format: [code, name, centerLng, centerLat, zoom, capitalLat, capitalLng]
type RawCountry = [
  code: string,
  name: string,
  lng: number,
  lat: number,
  zoom: number,
  capitalLat: number,
  capitalLng: number,
];

function buildCountries(continent: ContinentId, rows: RawCountry[]): Country[] {
  return rows.map(([code, name, lng, lat, zoom, capitalLat, capitalLng]) => {
    const detail = getCountryDetail(code);
    return {
      code,
      name,
      flag: isoToFlag(code),
      continent,
      subregion: detail.subregion,
      capital: detail.capital,
      population: detail.population,
      currencyCode: detail.currencyCode,
      currencyName: detail.currencyName,
      language: detail.language,
      center: [lng, lat],
      capitalInfo: {
        latlng: [capitalLat, capitalLng],
      },
      zoom,
    };
  });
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
  ['ZA', 'Afrika Selatan', 24.5, -29.0, 4.8, -25.7479, 28.2293],
  ['DZ', 'Aljazair', 2.6, 28.0, 4.5, 36.7538, 3.0588],
  ['AO', 'Angola', 17.5, -12.3, 5.0, -8.8383, 13.2344],
  ['BJ', 'Benin', 2.3, 9.3, 6.2, 6.4969, 2.6289],
  ['BW', 'Botswana', 24.7, -22.3, 5.4, -24.6282, 25.9231],
  ['BF', 'Burkina Faso', -1.6, 12.2, 6.0, 12.3714, -1.5197],
  ['BI', 'Burundi', 29.9, -3.4, 7.6, -3.4288, 29.9249],
  ['TD', 'Chad', 18.7, 15.4, 4.9, 12.1348, 15.0557],
  ['ER', 'Eritrea', 39.8, 15.2, 6.1, 15.3229, 38.9251],
  ['SZ', 'Eswatini', 31.5, -26.5, 8.2, -26.3054, 31.1367],
  ['ET', 'Etiopia', 40.5, 9.1, 5.2, 9.032, 38.7469],
  ['GA', 'Gabon', 11.6, -0.8, 6.1, 0.4162, 9.4673],
  ['GM', 'Gambia', -15.3, 13.4, 8.0, 13.4549, -16.579],
  ['GH', 'Ghana', -1.0, 7.9, 6.2, 5.6037, -0.187],
  ['GN', 'Guinea', -10.8, 10.4, 6.1, 9.6412, -13.5784],
  ['GQ', 'Guinea Khatulistiwa', 10.5, 1.6, 7.4, 3.7504, 8.7371],
  ['GW', 'Guinea-Bissau', -15.2, 11.8, 7.6, 11.8817, -15.6178],
  ['DJ', 'Jibuti', 42.6, 11.8, 7.8, 11.588, 43.145],
  ['CM', 'Kamerun', 12.4, 5.7, 5.5, 3.848, 11.5021],
  ['KE', 'Kenya', 37.9, 0.2, 5.6, -1.2921, 36.8219],
  ['KM', 'Komoro', 43.3, -11.6, 9.0, -11.7172, 43.2473],
  ['LS', 'Lesotho', 28.2, -29.6, 7.8, -29.3167, 27.4833],
  ['LR', 'Liberia', -9.4, 6.4, 6.6, 6.3156, -10.8074],
  ['LY', 'Libya', 17.2, 26.8, 4.8, 32.8872, 13.1913],
  ['MG', 'Madagaskar', 46.9, -18.8, 5.1, -18.8792, 47.5079],
  ['MW', 'Malawi', 34.3, -13.2, 6.2, -13.9626, 33.7741],
  ['ML', 'Mali', -3.9, 17.6, 4.9, 12.6392, -8.0029],
  ['MA', 'Maroko', -7.1, 31.8, 5.4, 34.0209, -6.8416],
  ['MR', 'Mauritania', -10.9, 20.6, 5.0, 18.0735, -15.9582],
  ['MU', 'Mauritius', 57.5, -20.3, 9.5, -20.1609, 57.5012],
  ['EG', 'Mesir', 30.8, 26.8, 5.2, 30.0444, 31.2357],
  ['MZ', 'Mozambik', 35.5, -18.7, 5.0, -25.9692, 32.5732],
  ['NA', 'Namibia', 17.1, -22.9, 5.0, -22.5609, 17.0658],
  ['NE', 'Niger', 8.1, 17.6, 4.9, 13.5116, 2.1254],
  ['NG', 'Nigeria', 8.7, 9.1, 5.3, 9.0765, 7.3986],
  ['CI', 'Pantai Gading', -5.5, 7.5, 6.1, 6.8276, -5.2893],
  ['CF', 'Republik Afrika Tengah', 20.9, 6.6, 5.5, 4.3947, 18.5582],
  ['CD', 'Republik Demokratik Kongo', 23.6, -2.9, 4.6, -4.4419, 15.2663],
  ['CG', 'Republik Kongo', 15.8, -0.7, 5.9, -4.2634, 15.2429],
  ['RW', 'Rwanda', 29.9, -1.9, 8.0, -1.9441, 30.0619],
  ['ST', 'Sao Tome dan Principe', 6.6, 0.2, 9.5, 0.3365, 6.7273],
  ['SN', 'Senegal', -14.5, 14.5, 6.2, 14.7167, -17.4677],
  ['SC', 'Seychelles', 55.5, -4.6, 9.8, -4.6191, 55.4513],
  ['SL', 'Sierra Leone', -11.8, 8.5, 6.9, 8.4657, -13.2317],
  ['SO', 'Somalia', 46.2, 5.2, 5.1, 2.0469, 45.3182],
  ['SD', 'Sudan', 30.2, 15.5, 4.8, 15.5007, 32.5599],
  ['SS', 'Sudan Selatan', 31.3, 7.3, 5.6, 4.8594, 31.5713],
  ['CV', 'Tanjung Verde', -23.6, 15.1, 8.5, 14.9331, -23.5133],
  ['TZ', 'Tanzania', 34.9, -6.4, 5.3, -6.163, 35.7516],
  ['TG', 'Togo', 0.8, 8.6, 6.9, 6.1319, 1.2228],
  ['TN', 'Tunisia', 9.5, 33.9, 6.1, 36.8065, 10.1815],
  ['UG', 'Uganda', 32.3, 1.4, 6.2, 0.3476, 32.5825],
  ['ZM', 'Zambia', 27.8, -13.1, 5.2, -15.3875, 28.3228],
  ['ZW', 'Zimbabwe', 29.2, -19.0, 5.8, -17.8252, 31.0335],
];

// 35 Negara Amerika
const AMERIKA_RAW: RawCountry[] = [
  ['US', 'Amerika Serikat', -98.5, 39.8, 3.6, 38.9072, -77.0369],
  ['AG', 'Antigua dan Barbuda', -61.8, 17.1, 9.8, 17.1274, -61.8468],
  ['AR', 'Argentina', -63.6, -38.4, 3.9, -34.6037, -58.3816],
  ['BS', 'Bahama', -77.4, 25.0, 6.8, 25.0443, -77.3504],
  ['BB', 'Barbados', -59.5, 13.2, 10.2, 13.1132, -59.5988],
  ['BZ', 'Belize', -88.5, 17.2, 7.3, 17.251, -88.759],
  ['BO', 'Bolivia', -64.7, -16.3, 4.9, -19.0196, -65.2619],
  ['BR', 'Brasil', -51.9, -14.2, 3.6, -15.7975, -47.8919],
  ['CL', 'Chili', -71.5, -35.7, 3.8, -33.4489, -70.6693],
  ['DM', 'Dominika', -61.4, 15.4, 10.0, 15.3092, -61.3794],
  ['EC', 'Ekuador', -78.2, -1.8, 6.0, -0.1807, -78.4678],
  ['SV', 'El Salvador', -88.9, 13.8, 8.0, 13.6929, -89.2182],
  ['GD', 'Grenada', -61.7, 12.1, 10.3, 12.0561, -61.7488],
  ['GT', 'Guatemala', -90.2, 15.8, 6.8, 14.6349, -90.5069],
  ['GY', 'Guyana', -58.9, 4.9, 6.2, 6.8013, -58.1551],
  ['HT', 'Haiti', -72.3, 19.0, 7.5, 18.5944, -72.3074],
  ['HN', 'Honduras', -86.2, 14.8, 6.6, 14.0723, -87.1921],
  ['JM', 'Jamaika', -77.3, 18.1, 8.2, 17.9712, -76.7928],
  ['CA', 'Kanada', -106.3, 56.1, 3.0, 45.4215, -75.6972],
  ['CO', 'Kolombia', -74.3, 4.6, 5.0, 4.711, -74.0721],
  ['CR', 'Kosta Rika', -83.8, 9.9, 7.0, 9.9281, -84.0907],
  ['CU', 'Kuba', -77.8, 21.5, 6.0, 23.1136, -82.3666],
  ['MX', 'Meksiko', -102.5, 23.6, 4.4, 19.4326, -99.1332],
  ['NI', 'Nikaragua', -85.2, 12.9, 6.6, 12.1149, -86.2362],
  ['PA', 'Panama', -80.8, 8.5, 6.8, 8.9824, -79.5199],
  ['PY', 'Paraguay', -58.4, -23.4, 5.6, -25.2637, -57.5759],
  ['PE', 'Peru', -75.0, -9.2, 4.8, -12.0464, -77.0428],
  ['DO', 'Republik Dominika', -70.2, 18.7, 7.4, 18.4861, -69.9312],
  ['KN', 'Saint Kitts dan Nevis', -62.7, 17.3, 10.2, 17.3026, -62.7177],
  ['LC', 'Saint Lucia', -61.0, 13.9, 10.0, 14.0101, -60.9875],
  ['VC', 'Saint Vincent dan Grenadines', -61.2, 13.2, 10.0, 13.16, -61.2248],
  ['SR', 'Suriname', -56.0, 3.9, 6.4, 5.852, -55.2038],
  ['TT', 'Trinidad dan Tobago', -61.2, 10.5, 8.6, 10.6549, -61.5019],
  ['UY', 'Uruguay', -55.8, -32.5, 6.2, -34.9011, -56.1645],
  ['VE', 'Venezuela', -66.6, 6.4, 5.2, 10.4806, -66.9036],
];

// 48 Negara Asia
const ASIA_RAW: RawCountry[] = [
  ['AF', 'Afganistan', 67.7, 33.9, 5.4, 34.5553, 69.2075],
  ['SA', 'Arab Saudi', 45.1, 23.9, 4.7, 24.7136, 46.6753],
  ['AM', 'Armenia', 45.0, 40.1, 7.5, 40.1792, 44.4991],
  ['AZ', 'Azerbaijan', 47.6, 40.1, 6.8, 40.4093, 49.8671],
  ['BH', 'Bahrain', 50.6, 26.0, 10.0, 26.2285, 50.586],
  ['BD', 'Bangladesh', 90.4, 23.7, 6.4, 23.8103, 90.4125],
  ['BT', 'Bhutan', 90.4, 27.5, 7.8, 27.4728, 89.6393],
  ['BN', 'Brunei Darussalam', 114.7, 4.5, 8.8, 4.9031, 114.9398],
  ['PH', 'Filipina', 121.8, 12.9, 5.3, 14.5995, 120.9842],
  ['GE', 'Georgia', 43.4, 42.3, 6.8, 41.7151, 44.8271],
  ['IN', 'India', 78.9, 21.8, 4.3, 28.6139, 77.209],
  ['ID', 'Indonesia', 113.9, -2.5, 4.5, -6.2088, 106.8456],
  ['IQ', 'Irak', 43.7, 33.2, 5.7, 33.3152, 44.3661],
  ['IR', 'Iran', 53.7, 32.4, 4.8, 35.6892, 51.389],
  ['IL', 'Israel', 34.9, 31.5, 7.2, 31.7683, 35.2137],
  ['JP', 'Jepang', 138.3, 36.2, 5.2, 35.6762, 139.6503],
  ['KH', 'Kamboja', 104.9, 12.6, 6.4, 11.5564, 104.9282],
  ['KZ', 'Kazakhstan', 66.9, 48.0, 4.1, 51.1605, 71.4704],
  ['KG', 'Kirgizstan', 74.8, 41.2, 6.2, 42.8746, 74.5698],
  ['KR', 'Korea Selatan', 127.8, 35.9, 6.6, 37.5665, 126.978],
  ['KP', 'Korea Utara', 127.5, 40.3, 6.2, 39.0392, 125.7625],
  ['KW', 'Kuwait', 47.5, 29.3, 7.8, 29.3759, 47.9774],
  ['LA', 'Laos', 102.5, 19.9, 5.8, 17.9757, 102.6331],
  ['LB', 'Lebanon', 35.9, 33.9, 8.2, 33.8938, 35.5018],
  ['MV', 'Maladewa', 73.5, 4.2, 8.2, 4.1755, 73.5093],
  ['MY', 'Malaysia', 109.7, 3.8, 5.2, 3.139, 101.6869],
  ['MN', 'Mongolia', 103.8, 46.9, 4.5, 47.8864, 106.9057],
  ['MM', 'Myanmar', 96.0, 21.9, 5.2, 19.7633, 96.0785],
  ['NP', 'Nepal', 84.1, 28.4, 6.3, 27.7172, 85.324],
  ['OM', 'Oman', 55.9, 21.5, 5.6, 23.588, 58.3829],
  ['PK', 'Pakistan', 69.3, 30.4, 5.0, 33.6844, 73.0479],
  ['PS', 'Palestina', 35.2, 31.9, 8.3, 31.9038, 35.2034],
  ['QA', 'Qatar', 51.2, 25.3, 8.4, 25.2854, 51.531],
  ['SG', 'Singapura', 103.8198, 1.3521, 11.4, 1.2897, 103.8501],
  ['CY', 'Siprus', 33.4, 35.1, 8.3, 35.1856, 33.3823],
  ['LK', 'Sri Lanka', 80.8, 7.9, 6.8, 6.9271, 79.8612],
  ['SY', 'Suriah', 38.9, 34.8, 6.2, 33.5138, 36.2765],
  ['TJ', 'Tajikistan', 71.3, 38.9, 6.4, 38.5598, 68.787],
  ['TH', 'Thailand', 100.9, 15.8, 5.3, 13.7563, 100.5018],
  ['TL', 'Timor Leste', 125.7, -8.8, 7.8, -8.5569, 125.5603],
  ['CN', 'Tiongkok', 104.2, 35.9, 3.8, 39.9042, 116.4074],
  ['TR', 'Turki', 35.2, 39.0, 5.3, 39.9334, 32.8597],
  ['TM', 'Turkmenistan', 59.6, 38.9, 5.4, 37.9601, 58.3261],
  ['AE', 'Uni Emirat Arab', 54.0, 24.3, 6.8, 24.4539, 54.3773],
  ['UZ', 'Uzbekistan', 64.6, 41.4, 5.4, 41.2995, 69.2401],
  ['VN', 'Vietnam', 106.7, 16.1, 5.3, 21.0285, 105.8542],
  ['YE', 'Yaman', 48.5, 15.6, 5.6, 15.3694, 44.191],
  ['JO', 'Yordania', 36.2, 30.6, 6.7, 31.9454, 35.9284],
];

// 44 Negara Eropa
const EROPA_RAW: RawCountry[] = [
  ['AL', 'Albania', 20.2, 41.2, 7.0, 41.3275, 19.8187],
  ['AD', 'Andorra', 1.5218, 42.5063, 11.2, 42.5063, 1.5218],
  ['AT', 'Austria', 14.5, 47.5, 6.2, 48.2082, 16.3738],
  ['NL', 'Belanda', 5.3, 52.1, 6.8, 52.3676, 4.9041],
  ['BY', 'Belarus', 27.9, 53.7, 5.8, 53.9006, 27.559],
  ['BE', 'Belgia', 4.5, 50.5, 7.2, 50.8503, 4.3517],
  ['BA', 'Bosnia dan Herzegovina', 17.7, 43.9, 6.9, 43.8563, 18.4131],
  ['BG', 'Bulgaria', 25.5, 42.7, 6.5, 42.6977, 23.3219],
  ['CZ', 'Ceko', 15.5, 49.8, 6.6, 50.0755, 14.4378],
  ['DK', 'Denmark', 9.5, 56.2, 6.4, 55.6761, 12.5683],
  ['EE', 'Estonia', 25.0, 58.6, 6.8, 59.437, 24.7536],
  ['FI', 'Finlandia', 25.7, 63.5, 4.9, 60.1699, 24.9384],
  ['HU', 'Hungaria', 19.5, 47.2, 6.5, 47.4979, 19.0402],
  ['GB', 'Inggris Raya', -3.4, 54.4, 5.3, 51.5072, -0.1276],
  ['IE', 'Irlandia', -8.2, 53.4, 6.5, 53.3498, -6.2603],
  ['IS', 'Islandia', -19.0, 64.9, 5.7, 64.1466, -21.9426],
  ['IT', 'Italia', 12.6, 42.8, 5.3, 41.9028, 12.4964],
  ['DE', 'Jerman', 10.4, 51.2, 5.5, 52.52, 13.405],
  ['HR', 'Kroasia', 15.2, 45.1, 6.5, 45.815, 15.9819],
  ['LV', 'Latvia', 24.6, 56.9, 6.7, 56.9496, 24.1052],
  ['LI', 'Liechtenstein', 9.5554, 47.141, 11.2, 47.141, 9.5209],
  ['LT', 'Lituania', 23.9, 55.2, 6.7, 54.6872, 25.2797],
  ['LU', 'Luksemburg', 6.13, 49.81, 8.8, 49.6116, 6.1319],
  ['MK', 'Makedonia Utara', 21.7, 41.6, 7.5, 41.9981, 21.4254],
  ['MT', 'Malta', 14.3754, 35.9375, 10.4, 35.8989, 14.5146],
  ['MD', 'Moldova', 28.4, 47.4, 6.9, 47.0105, 28.8638],
  ['MC', 'Monako', 7.4246, 43.7384, 14.2, 43.7384, 7.4246],
  ['ME', 'Montenegro', 19.4, 42.7, 7.6, 42.4304, 19.2594],
  ['NO', 'Norwegia', 10.5, 62.5, 4.7, 59.9139, 10.7522],
  ['PL', 'Polandia', 19.1, 51.9, 5.7, 52.2297, 21.0122],
  ['PT', 'Portugal', -8.2, 39.4, 6.0, 38.7223, -9.1393],
  ['FR', 'Prancis', 2.2, 46.2, 5.3, 48.8566, 2.3522],
  ['RO', 'Rumania', 25.0, 45.9, 5.9, 44.4268, 26.1025],
  ['RU', 'Rusia', 92.0, 61.5, 2.7, 55.7558, 37.6173],
  ['SM', 'San Marino', 12.4578, 43.9424, 11.8, 43.9356, 12.4473],
  ['RS', 'Serbia', 21.0, 44.0, 6.5, 44.7866, 20.4489],
  ['SK', 'Slowakia', 19.7, 48.7, 6.8, 48.1486, 17.1077],
  ['SI', 'Slovenia', 15.0, 46.1, 7.4, 46.0569, 14.5058],
  ['ES', 'Spanyol', -3.7, 40.5, 5.3, 40.4168, -3.7038],
  ['SE', 'Swedia', 18.6, 62.2, 4.6, 59.3293, 18.0686],
  ['CH', 'Swiss', 8.2, 46.8, 6.8, 46.948, 7.4474],
  ['UA', 'Ukraina', 31.2, 48.4, 5.2, 50.4501, 30.5234],
  ['VA', 'Vatikan', 12.4534, 41.9029, 15.5, 41.9029, 12.4534],
  ['GR', 'Yunani', 21.8, 39.1, 5.9, 37.9838, 23.7275],
];

// 14 Negara Oseania
const OSEANIA_RAW: RawCountry[] = [
  ['AU', 'Australia', 133.8, -25.3, 3.8, -35.2809, 149.13],
  ['FJ', 'Fiji', 178.0, -17.7, 7.2, -18.1248, 178.4501],
  ['MH', 'Kepulauan Marshall', 171.2, 7.1, 6.5, 7.0897, 171.3803],
  ['SB', 'Kepulauan Solomon', 160.2, -9.6, 6.2, -9.4456, 159.9729],
  ['KI', 'Kiribati', -157.4, 1.9, 5.5, 1.3382, 173.0176],
  ['FM', 'Mikronesia', 158.2, 6.9, 6.8, 6.9248, 158.161],
  ['NR', 'Nauru', 166.9315, -0.5228, 12.0, -0.5477, 166.9209],
  ['PW', 'Palau', 134.5825, 7.515, 8.8, 7.5006, 134.6242],
  ['PG', 'Papua Nugini', 143.9, -6.3, 5.3, -9.4438, 147.1803],
  ['WS', 'Samoa', -172.1, -13.8, 8.8, -13.8333, -171.75],
  ['NZ', 'Selandia Baru', 172.5, -41.5, 5.0, -41.2865, 174.7762],
  ['TO', 'Tonga', -175.2, -21.2, 8.0, -21.1394, -175.2049],
  ['TV', 'Tuvalu', 179.2, -7.5, 9.2, -8.5211, 179.1962],
  ['VU', 'Vanuatu', 166.9, -15.4, 6.6, -17.7333, 168.3273],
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
