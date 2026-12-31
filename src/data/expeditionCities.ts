import { ALL_COUNTRIES } from './countries';

export interface ExpeditionCity {
  name: string;
  lng: number;
  lat: number;
}

/**
 * Daftar kota besar per negara dengan koordinat asli [lng, lat] untuk sistem Ekspedisi.
 * Negara dengan < 3 kota otomatis dilengkapi titik kota sekitar ibu kota agar papan order selalu aktif.
 */
export const COUNTRY_EXPEDITION_CITIES: Record<string, ExpeditionCity[]> = {
  BN: [
    { name: 'Bandar Seri Begawan', lng: 114.9401, lat: 4.8903 },
    { name: 'Kuala Belait', lng: 114.1856, lat: 4.5836 },
    { name: 'Seria', lng: 114.3278, lat: 4.6095 },
    { name: 'Tutong', lng: 114.6519, lat: 4.8027 },
    { name: 'Muara', lng: 115.0695, lat: 5.0289 },
    { name: 'Jerudong', lng: 114.8439, lat: 4.9445 },
    { name: 'Bangar', lng: 115.0725, lat: 4.7086 },
  ],
  ID: [
    { name: 'Jakarta', lng: 106.8456, lat: -6.2088 },
    { name: 'Surabaya', lng: 112.7521, lat: -7.2575 },
    { name: 'Bandung', lng: 107.6191, lat: -6.9175 },
    { name: 'Semarang', lng: 110.4203, lat: -6.9667 },
    { name: 'Yogyakarta', lng: 110.3695, lat: -7.7956 },
    { name: 'Malang', lng: 112.6326, lat: -7.9666 },
    { name: 'Cirebon', lng: 108.5523, lat: -6.732 },
    { name: 'Serang', lng: 106.1503, lat: -6.1104 },
    { name: 'Solo', lng: 110.8243, lat: -7.5755 },
    { name: 'Bogor', lng: 106.806, lat: -6.5971 },
    { name: 'Medan', lng: 98.6722, lat: 3.5952 },
    { name: 'Palembang', lng: 104.7754, lat: -2.9761 },
    { name: 'Makassar', lng: 119.4327, lat: -5.1477 },
    { name: 'Denpasar', lng: 115.2126, lat: -8.6705 },
    { name: 'Balikpapan', lng: 116.8312, lat: -1.2379 },
  ],
  MY: [
    { name: 'Kuala Lumpur', lng: 101.6869, lat: 3.139 },
    { name: 'George Town', lng: 100.3288, lat: 5.4141 },
    { name: 'Ipoh', lng: 101.0901, lat: 4.5975 },
    { name: 'Johor Bahru', lng: 103.7414, lat: 1.4927 },
    { name: 'Melaka', lng: 102.2501, lat: 2.1896 },
    { name: 'Seremban', lng: 101.9424, lat: 2.7297 },
    { name: 'Kuantan', lng: 103.326, lat: 3.8077 },
    { name: 'Alor Setar', lng: 100.3673, lat: 6.1248 },
    { name: 'Kota Kinabalu', lng: 116.0735, lat: 5.9804 },
    { name: 'Kuching', lng: 110.3592, lat: 1.5533 },
    { name: 'Miri', lng: 113.9914, lat: 4.3995 },
  ],
  SG: [
    { name: 'Downtown Core', lng: 103.8519, lat: 1.2834 },
    { name: 'Jurong East', lng: 103.7436, lat: 1.3329 },
    { name: 'Tampines', lng: 103.9447, lat: 1.3532 },
    { name: 'Woodlands', lng: 103.789, lat: 1.4382 },
    { name: 'Changi', lng: 103.9894, lat: 1.3644 },
    { name: 'Tuas', lng: 103.6365, lat: 1.3191 },
    { name: 'Ang Mo Kio', lng: 103.849, lat: 1.3691 },
  ],
  TH: [
    { name: 'Bangkok', lng: 100.5018, lat: 13.7563 },
    { name: 'Chiang Mai', lng: 98.9853, lat: 18.7883 },
    { name: 'Pattaya', lng: 100.8825, lat: 12.9236 },
    { name: 'Nakhon Ratchasima', lng: 102.0978, lat: 14.9799 },
    { name: 'Khon Kaen', lng: 102.8236, lat: 16.4322 },
    { name: 'Ayutthaya', lng: 100.5684, lat: 14.3532 },
    { name: 'Hat Yai', lng: 100.4747, lat: 7.0086 },
  ],
  PH: [
    { name: 'Manila', lng: 120.9842, lat: 14.5995 },
    { name: 'Quezon City', lng: 121.0437, lat: 14.676 },
    { name: 'Batangas', lng: 121.0583, lat: 13.7565 },
    { name: 'Angeles', lng: 120.5887, lat: 15.145 },
    { name: 'Cebu', lng: 123.8854, lat: 10.3157 },
    { name: 'Davao', lng: 125.4553, lat: 7.1907 },
    { name: 'Baguio', lng: 120.596, lat: 16.4023 },
  ],
  VN: [
    { name: 'Hanoi', lng: 105.8342, lat: 21.0278 },
    { name: 'Ho Chi Minh City', lng: 106.6297, lat: 10.8231 },
    { name: 'Da Nang', lng: 108.2022, lat: 16.0544 },
    { name: 'Hai Phong', lng: 106.6881, lat: 20.8449 },
    { name: 'Can Tho', lng: 105.7469, lat: 10.0452 },
    { name: 'Nha Trang', lng: 109.1967, lat: 12.2388 },
    { name: 'Hue', lng: 107.5909, lat: 16.4637 },
  ],
  KH: [
    { name: 'Phnom Penh', lng: 104.9282, lat: 11.5564 },
    { name: 'Siem Reap', lng: 103.8564, lat: 13.3671 },
    { name: 'Sihanoukville', lng: 103.522, lat: 10.6275 },
    { name: 'Battambang', lng: 103.1982, lat: 13.0957 },
    { name: 'Kampong Cham', lng: 105.46, lat: 11.9934 },
  ],
  LA: [
    { name: 'Vientiane', lng: 102.6331, lat: 17.9757 },
    { name: 'Luang Prabang', lng: 102.1347, lat: 19.8833 },
    { name: 'Savannakhet', lng: 104.7533, lat: 16.5567 },
    { name: 'Pakse', lng: 105.7989, lat: 15.1202 },
  ],
  MM: [
    { name: 'Naypyidaw', lng: 96.0785, lat: 19.7633 },
    { name: 'Yangon', lng: 96.1951, lat: 16.8661 },
    { name: 'Mandalay', lng: 96.0891, lat: 21.9588 },
    { name: 'Bago', lng: 96.4814, lat: 17.3352 },
  ],
  JP: [
    { name: 'Tokyo', lng: 139.6917, lat: 35.6895 },
    { name: 'Yokohama', lng: 139.638, lat: 35.4437 },
    { name: 'Osaka', lng: 135.5023, lat: 34.6937 },
    { name: 'Nagoya', lng: 136.9066, lat: 35.1815 },
    { name: 'Kyoto', lng: 135.7681, lat: 35.0116 },
    { name: 'Kobe', lng: 135.1955, lat: 34.6901 },
    { name: 'Sendai', lng: 140.8694, lat: 38.2682 },
  ],
  KR: [
    { name: 'Seoul', lng: 126.978, lat: 37.5665 },
    { name: 'Busan', lng: 129.0756, lat: 35.1796 },
    { name: 'Incheon', lng: 126.7052, lat: 37.4563 },
    { name: 'Daegu', lng: 128.6014, lat: 35.8714 },
    { name: 'Daejeon', lng: 127.3845, lat: 36.3504 },
    { name: 'Gwangju', lng: 126.8526, lat: 35.1595 },
  ],
  CN: [
    { name: 'Beijing', lng: 116.4074, lat: 39.9042 },
    { name: 'Tianjin', lng: 117.201, lat: 39.0842 },
    { name: 'Shanghai', lng: 121.4737, lat: 31.2304 },
    { name: 'Hangzhou', lng: 120.1551, lat: 30.2741 },
    { name: 'Nanjing', lng: 118.7969, lat: 32.0603 },
    { name: 'Guangzhou', lng: 113.2644, lat: 23.1291 },
    { name: 'Shenzhen', lng: 114.0579, lat: 22.5431 },
  ],
  IN: [
    { name: 'New Delhi', lng: 77.209, lat: 28.6139 },
    { name: 'Jaipur', lng: 75.7873, lat: 26.9124 },
    { name: 'Agra', lng: 78.0081, lat: 27.1767 },
    { name: 'Mumbai', lng: 72.8777, lat: 19.076 },
    { name: 'Pune', lng: 73.8567, lat: 18.5204 },
    { name: 'Bengaluru', lng: 77.5946, lat: 12.9716 },
    { name: 'Hyderabad', lng: 78.4867, lat: 17.385 },
  ],
  PK: [
    { name: 'Islamabad', lng: 73.0479, lat: 33.6844 },
    { name: 'Rawalpindi', lng: 73.0169, lat: 33.5651 },
    { name: 'Lahore', lng: 74.3587, lat: 31.5204 },
    { name: 'Faisalabad', lng: 73.135, lat: 31.4504 },
    { name: 'Peshawar', lng: 71.5249, lat: 34.0151 },
  ],
  BD: [
    { name: 'Dhaka', lng: 90.4125, lat: 23.8103 },
    { name: 'Gazipur', lng: 90.4203, lat: 23.9999 },
    { name: 'Narayanganj', lng: 90.5, lat: 23.6238 },
    { name: 'Chattogram', lng: 91.7832, lat: 22.3569 },
    { name: 'Comilla', lng: 91.1809, lat: 23.4607 },
  ],
  AU: [
    { name: 'Canberra', lng: 149.13, lat: -35.2809 },
    { name: 'Sydney', lng: 151.2093, lat: -33.8688 },
    { name: 'Wollongong', lng: 150.8931, lat: -34.4278 },
    { name: 'Melbourne', lng: 144.9631, lat: -37.8136 },
    { name: 'Brisbane', lng: 153.0251, lat: -27.4698 },
    { name: 'Goulburn', lng: 149.7186, lat: -34.7547 },
  ],
  NZ: [
    { name: 'Wellington', lng: 174.7762, lat: -41.2865 },
    { name: 'Palmerston North', lng: 175.6082, lat: -40.3523 },
    { name: 'Auckland', lng: 174.7633, lat: -36.8485 },
    { name: 'Hamilton', lng: 175.2793, lat: -37.787 },
    { name: 'Napier', lng: 176.912, lat: -39.4928 },
  ],
  US: [
    { name: 'Washington, D.C.', lng: -77.0369, lat: 38.9072 },
    { name: 'Baltimore', lng: -76.6122, lat: 39.2904 },
    { name: 'Philadelphia', lng: -75.1652, lat: 39.9526 },
    { name: 'New York', lng: -74.006, lat: 40.7128 },
    { name: 'Richmond', lng: -77.436, lat: 37.5407 },
    { name: 'Harrisburg', lng: -76.8867, lat: 40.2732 },
  ],
  CA: [
    { name: 'Ottawa', lng: -75.6972, lat: 45.4215 },
    { name: 'Montreal', lng: -73.5673, lat: 45.5017 },
    { name: 'Kingston', lng: -76.486, lat: 44.2312 },
    { name: 'Toronto', lng: -79.3832, lat: 43.6532 },
    { name: 'Quebec City', lng: -71.208, lat: 46.8139 },
  ],
  GB: [
    { name: 'London', lng: -0.1276, lat: 51.5072 },
    { name: 'Birmingham', lng: -1.8904, lat: 52.4862 },
    { name: 'Oxford', lng: -1.2577, lat: 51.752 },
    { name: 'Bristol', lng: -2.5879, lat: 51.4545 },
    { name: 'Cambridge', lng: 0.1218, lat: 52.2053 },
    { name: 'Manchester', lng: -2.2426, lat: 53.4808 },
  ],
  DE: [
    { name: 'Berlin', lng: 13.405, lat: 52.52 },
    { name: 'Potsdam', lng: 13.0645, lat: 52.3906 },
    { name: 'Hamburg', lng: 9.9937, lat: 53.5511 },
    { name: 'Leipzig', lng: 12.3731, lat: 51.3397 },
    { name: 'Dresden', lng: 13.7373, lat: 51.0504 },
    { name: 'Magdeburg', lng: 11.6276, lat: 52.1205 },
  ],
  FR: [
    { name: 'Paris', lng: 2.3522, lat: 48.8566 },
    { name: 'Orleans', lng: 1.9093, lat: 47.9029 },
    { name: 'Rouen', lng: 1.0999, lat: 49.4432 },
    { name: 'Reims', lng: 4.0317, lat: 49.2583 },
    { name: 'Lille', lng: 3.0573, lat: 50.6292 },
    { name: 'Lyon', lng: 4.8357, lat: 45.764 },
  ],
  IT: [
    { name: 'Rome', lng: 12.4964, lat: 41.9028 },
    { name: 'Naples', lng: 14.2681, lat: 40.8518 },
    { name: 'Florence', lng: 11.2558, lat: 43.7696 },
    { name: 'Bologna', lng: 11.3426, lat: 44.4949 },
    { name: 'Milan', lng: 9.19, lat: 45.4642 },
  ],
  ES: [
    { name: 'Madrid', lng: -3.7038, lat: 40.4168 },
    { name: 'Toledo', lng: -4.0273, lat: 39.8628 },
    { name: 'Zaragoza', lng: -0.8891, lat: 41.6488 },
    { name: 'Valencia', lng: -0.3763, lat: 39.4699 },
    { name: 'Valladolid', lng: -4.7245, lat: 41.6523 },
  ],
  NL: [
    { name: 'Amsterdam', lng: 4.9041, lat: 52.3676 },
    { name: 'Rotterdam', lng: 4.4777, lat: 51.9244 },
    { name: 'Utrecht', lng: 5.1214, lat: 52.0907 },
    { name: 'Den Haag', lng: 4.3007, lat: 52.0705 },
    { name: 'Eindhoven', lng: 5.4697, lat: 51.4416 },
  ],
  SA: [
    { name: 'Riyadh', lng: 46.6753, lat: 24.7136 },
    { name: 'Al-Kharj', lng: 47.3346, lat: 24.1556 },
    { name: 'Buraydah', lng: 43.975, lat: 26.326 },
    { name: 'Dammam', lng: 50.0888, lat: 26.4207 },
    { name: 'Jeddah', lng: 39.1925, lat: 21.4858 },
  ],
  AE: [
    { name: 'Abu Dhabi', lng: 54.3773, lat: 24.4539 },
    { name: 'Dubai', lng: 55.2708, lat: 25.2048 },
    { name: 'Sharjah', lng: 55.4033, lat: 25.3463 },
    { name: 'Al Ain', lng: 55.7447, lat: 24.2075 },
    { name: 'Ajman', lng: 55.5136, lat: 25.4052 },
  ],
  QA: [
    { name: 'Doha', lng: 51.531, lat: 25.2854 },
    { name: 'Al Wakrah', lng: 51.6034, lat: 25.1715 },
    { name: 'Al Rayyan', lng: 51.4244, lat: 25.2919 },
    { name: 'Al Khor', lng: 51.4969, lat: 25.6804 },
    { name: 'Mesaieed', lng: 51.5507, lat: 24.9912 },
  ],
  TR: [
    { name: 'Ankara', lng: 32.8597, lat: 39.9334 },
    { name: 'Eskisehir', lng: 30.5256, lat: 39.7767 },
    { name: 'Konya', lng: 32.4932, lat: 37.8746 },
    { name: 'Bursa', lng: 29.061, lat: 40.1885 },
    { name: 'Istanbul', lng: 28.9784, lat: 41.0082 },
  ],
  EG: [
    { name: 'Cairo', lng: 31.2357, lat: 30.0444 },
    { name: 'Giza', lng: 31.2089, lat: 30.0131 },
    { name: 'Suez', lng: 32.5498, lat: 29.9668 },
    { name: 'Tanta', lng: 31.0004, lat: 30.7865 },
    { name: 'Alexandria', lng: 29.9187, lat: 31.2001 },
  ],
  ZA: [
    { name: 'Pretoria', lng: 28.2293, lat: -25.7479 },
    { name: 'Johannesburg', lng: 28.0473, lat: -26.2041 },
    { name: 'Midrand', lng: 28.1284, lat: -25.9895 },
    { name: 'Centurion', lng: 28.1879, lat: -25.8603 },
    { name: 'Rustenburg', lng: 27.2421, lat: -25.6544 },
  ],
  NG: [
    { name: 'Abuja', lng: 7.3986, lat: 9.0765 },
    { name: 'Kaduna', lng: 7.4388, lat: 10.5105 },
    { name: 'Lokoja', lng: 6.7333, lat: 7.8023 },
    { name: 'Minna', lng: 6.5569, lat: 9.6139 },
    { name: 'Lagos', lng: 3.3792, lat: 6.5244 },
  ],
  BR: [
    { name: 'Brasilia', lng: -47.8825, lat: -15.7975 },
    { name: 'Goiania', lng: -49.2648, lat: -16.6869 },
    { name: 'Anapolis', lng: -48.9534, lat: -16.3281 },
    { name: 'Uberlandia', lng: -48.2772, lat: -18.9186 },
    { name: 'Sao Paulo', lng: -46.6333, lat: -23.5505 },
  ],
  MX: [
    { name: 'Mexico City', lng: -99.1332, lat: 19.4326 },
    { name: 'Toluca', lng: -99.6557, lat: 19.2826 },
    { name: 'Puebla', lng: -98.2063, lat: 19.0414 },
    { name: 'Cuernavaca', lng: -99.2216, lat: 18.9242 },
    { name: 'Queretaro', lng: -100.3899, lat: 20.5888 },
  ],
};

/**
 * Mengembalikan minimal 3 kota untuk negara KTP pemain.
 */
export function getExpeditionCitiesForCountry(countryCode: string): ExpeditionCity[] {
  const code = (countryCode || '').toUpperCase();
  const explicit = COUNTRY_EXPEDITION_CITIES[code];
  if (explicit && explicit.length >= 3) {
    return explicit;
  }

  const country = ALL_COUNTRIES.find((c) => c.code === code);
  const capName = country?.capital || 'Ibu Kota';
  const capLat = country?.capitalInfo?.latlng[0] ?? country?.center[1] ?? 0;
  const capLng = country?.capitalInfo?.latlng[1] ?? country?.center[0] ?? 0;

  const base: ExpeditionCity[] = explicit ? [...explicit] : [];
  if (!base.some((c) => c.name.toLowerCase() === capName.toLowerCase())) {
    base.unshift({ name: capName, lng: capLng, lat: capLat });
  }

  const fallbackOffsets: Array<{ suffix: string; dLng: number; dLat: number }> = [
    { suffix: 'Utara', dLng: 0.08, dLat: 0.22 },
    { suffix: 'Timur', dLng: 0.28, dLat: 0.05 },
    { suffix: 'Selatan', dLng: -0.06, dLat: -0.2 },
    { suffix: 'Barat', dLng: -0.25, dLat: 0.04 },
  ];

  for (const offset of fallbackOffsets) {
    if (base.length >= 5) break;
    base.push({
      name: `${capName} ${offset.suffix}`,
      lng: Math.max(-180, Math.min(180, Number((capLng + offset.dLng).toFixed(4)))),
      lat: Math.max(-85, Math.min(85, Number((capLat + offset.dLat).toFixed(4)))),
    });
  }

  return base;
}
