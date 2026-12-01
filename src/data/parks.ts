// The 63 U.S. National Parks (the official "National Park" designation, not other NPS sites).
// Names, states, coordinates and the year each became a park: Wikipedia's list of national parks of the United States
// (checked 2026-12-01). `code` is the NPS site code (nps.gov/<code>), except Sequoia and Kings Canyon, which the NPS
// runs as one site (seki): they get `sequ` and `kica`. Codes are saved on places as `parkCode`, so never change one.

export interface Park {
  code: string;
  name: string;
  /** Postal codes of the states (or territories) it is in. */
  states: string[];
  lat: number;
  lon: number;
  /** Year it became a national park. */
  est: number;
}

export const PARKS: Park[] = [
  { code: 'acad', name: 'Acadia', states: ['ME'], lat: 44.35, lon: -68.21, est: 1919 },
  { code: 'npsa', name: 'American Samoa', states: ['AS'], lat: -14.25, lon: -170.68, est: 1988 },
  { code: 'arch', name: 'Arches', states: ['UT'], lat: 38.68, lon: -109.57, est: 1971 },
  { code: 'badl', name: 'Badlands', states: ['SD'], lat: 43.75, lon: -102.5, est: 1978 },
  { code: 'bibe', name: 'Big Bend', states: ['TX'], lat: 29.25, lon: -103.25, est: 1944 },
  { code: 'bisc', name: 'Biscayne', states: ['FL'], lat: 25.65, lon: -80.08, est: 1980 },
  { code: 'blca', name: 'Black Canyon of the Gunnison', states: ['CO'], lat: 38.57, lon: -107.72, est: 1999 },
  { code: 'brca', name: 'Bryce Canyon', states: ['UT'], lat: 37.57, lon: -112.18, est: 1928 },
  { code: 'cany', name: 'Canyonlands', states: ['UT'], lat: 38.2, lon: -109.93, est: 1964 },
  { code: 'care', name: 'Capitol Reef', states: ['UT'], lat: 38.2, lon: -111.17, est: 1971 },
  { code: 'cave', name: 'Carlsbad Caverns', states: ['NM'], lat: 32.17, lon: -104.44, est: 1930 },
  { code: 'chis', name: 'Channel Islands', states: ['CA'], lat: 34.01, lon: -119.42, est: 1980 },
  { code: 'cong', name: 'Congaree', states: ['SC'], lat: 33.78, lon: -80.78, est: 2003 },
  { code: 'crla', name: 'Crater Lake', states: ['OR'], lat: 42.94, lon: -122.1, est: 1902 },
  { code: 'cuva', name: 'Cuyahoga Valley', states: ['OH'], lat: 41.24, lon: -81.55, est: 2000 },
  { code: 'deva', name: 'Death Valley', states: ['CA', 'NV'], lat: 36.24, lon: -116.82, est: 1994 },
  { code: 'dena', name: 'Denali', states: ['AK'], lat: 63.33, lon: -150.5, est: 1917 },
  { code: 'drto', name: 'Dry Tortugas', states: ['FL'], lat: 24.63, lon: -82.87, est: 1992 },
  { code: 'ever', name: 'Everglades', states: ['FL'], lat: 25.32, lon: -80.93, est: 1934 },
  { code: 'gaar', name: 'Gates of the Arctic', states: ['AK'], lat: 67.78, lon: -153.3, est: 1980 },
  { code: 'jeff', name: 'Gateway Arch', states: ['MO'], lat: 38.63, lon: -90.19, est: 2018 },
  { code: 'glac', name: 'Glacier', states: ['MT'], lat: 48.8, lon: -114.0, est: 1910 },
  { code: 'glba', name: 'Glacier Bay', states: ['AK'], lat: 58.5, lon: -137.0, est: 1980 },
  { code: 'grca', name: 'Grand Canyon', states: ['AZ'], lat: 36.06, lon: -112.14, est: 1919 },
  { code: 'grte', name: 'Grand Teton', states: ['WY'], lat: 43.73, lon: -110.8, est: 1929 },
  { code: 'grba', name: 'Great Basin', states: ['NV'], lat: 38.98, lon: -114.3, est: 1986 },
  { code: 'grsa', name: 'Great Sand Dunes', states: ['CO'], lat: 37.73, lon: -105.51, est: 2004 },
  { code: 'grsm', name: 'Great Smoky Mountains', states: ['NC', 'TN'], lat: 35.68, lon: -83.53, est: 1934 },
  { code: 'gumo', name: 'Guadalupe Mountains', states: ['TX'], lat: 31.92, lon: -104.87, est: 1972 },
  { code: 'hale', name: 'Haleakalā', states: ['HI'], lat: 20.72, lon: -156.17, est: 1961 },
  { code: 'havo', name: 'Hawaiʻi Volcanoes', states: ['HI'], lat: 19.38, lon: -155.2, est: 1916 },
  { code: 'hosp', name: 'Hot Springs', states: ['AR'], lat: 34.51, lon: -93.05, est: 1921 },
  { code: 'indu', name: 'Indiana Dunes', states: ['IN'], lat: 41.6533, lon: -87.0524, est: 2019 },
  { code: 'isro', name: 'Isle Royale', states: ['MI'], lat: 48.1, lon: -88.55, est: 1940 },
  { code: 'jotr', name: 'Joshua Tree', states: ['CA'], lat: 33.79, lon: -115.9, est: 1994 },
  { code: 'katm', name: 'Katmai', states: ['AK'], lat: 58.5, lon: -155.0, est: 1980 },
  { code: 'kefj', name: 'Kenai Fjords', states: ['AK'], lat: 59.92, lon: -149.65, est: 1980 },
  { code: 'kica', name: 'Kings Canyon', states: ['CA'], lat: 36.8, lon: -118.55, est: 1940 },
  { code: 'kova', name: 'Kobuk Valley', states: ['AK'], lat: 67.55, lon: -159.28, est: 1980 },
  { code: 'lacl', name: 'Lake Clark', states: ['AK'], lat: 60.97, lon: -153.42, est: 1980 },
  { code: 'lavo', name: 'Lassen Volcanic', states: ['CA'], lat: 40.49, lon: -121.51, est: 1916 },
  { code: 'maca', name: 'Mammoth Cave', states: ['KY'], lat: 37.18, lon: -86.1, est: 1941 },
  { code: 'meve', name: 'Mesa Verde', states: ['CO'], lat: 37.18, lon: -108.49, est: 1906 },
  { code: 'mora', name: 'Mount Rainier', states: ['WA'], lat: 46.85, lon: -121.75, est: 1899 },
  { code: 'neri', name: 'New River Gorge', states: ['WV'], lat: 38.07, lon: -81.08, est: 2020 },
  { code: 'noca', name: 'North Cascades', states: ['WA'], lat: 48.7, lon: -121.2, est: 1968 },
  { code: 'olym', name: 'Olympic', states: ['WA'], lat: 47.97, lon: -123.5, est: 1938 },
  { code: 'pefo', name: 'Petrified Forest', states: ['AZ'], lat: 35.07, lon: -109.78, est: 1962 },
  { code: 'pinn', name: 'Pinnacles', states: ['CA'], lat: 36.48, lon: -121.16, est: 2013 },
  { code: 'redw', name: 'Redwood', states: ['CA'], lat: 41.3, lon: -124.0, est: 1968 },
  { code: 'romo', name: 'Rocky Mountain', states: ['CO'], lat: 40.4, lon: -105.58, est: 1915 },
  { code: 'sagu', name: 'Saguaro', states: ['AZ'], lat: 32.25, lon: -110.5, est: 1994 },
  { code: 'sequ', name: 'Sequoia', states: ['CA'], lat: 36.43, lon: -118.68, est: 1890 },
  { code: 'shen', name: 'Shenandoah', states: ['VA'], lat: 38.53, lon: -78.35, est: 1935 },
  { code: 'thro', name: 'Theodore Roosevelt', states: ['ND'], lat: 46.97, lon: -103.45, est: 1978 },
  { code: 'viis', name: 'Virgin Islands', states: ['VI'], lat: 18.33, lon: -64.73, est: 1956 },
  { code: 'voya', name: 'Voyageurs', states: ['MN'], lat: 48.5, lon: -92.88, est: 1975 },
  { code: 'whsa', name: 'White Sands', states: ['NM'], lat: 32.78, lon: -106.17, est: 2019 },
  { code: 'wica', name: 'Wind Cave', states: ['SD'], lat: 43.57, lon: -103.48, est: 1903 },
  { code: 'wrst', name: 'Wrangell–St. Elias', states: ['AK'], lat: 61.0, lon: -142.0, est: 1980 },
  { code: 'yell', name: 'Yellowstone', states: ['WY', 'MT', 'ID'], lat: 44.6, lon: -110.5, est: 1872 },
  { code: 'yose', name: 'Yosemite', states: ['CA'], lat: 37.83, lon: -119.5, est: 1890 },
  { code: 'zion', name: 'Zion', states: ['UT'], lat: 37.3, lon: -113.05, est: 1919 },
];
