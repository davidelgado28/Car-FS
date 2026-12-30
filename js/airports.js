import { getAircraftStart } from "./aircraftProfiles.js";

export const AIRPORTS = Object.freeze([
  { icao: "SBGR", name: "São Paulo/Guarulhos", city: "São Paulo, Brasil", lat: -23.4356, lon: -46.4731, elevation: 750, runway: 100 },
  { icao: "SBSP", name: "São Paulo/Congonhas", city: "São Paulo, Brasil", lat: -23.6261, lon: -46.6564, elevation: 802, runway: 170 },
  { icao: "SBBR", name: "Brasília", city: "Brasília, Brasil", lat: -15.8692, lon: -47.9208, elevation: 1060, runway: 110 },
  { icao: "SBGL", name: "Rio de Janeiro/Galeão", city: "Rio de Janeiro, Brasil", lat: -22.8099, lon: -43.2506, elevation: 6, runway: 100 },
  { icao: "SBRJ", name: "Rio de Janeiro/Santos Dumont", city: "Rio de Janeiro, Brasil", lat: -22.9105, lon: -43.1631, elevation: 3, runway: 200 },
  { icao: "KJFK", name: "John F. Kennedy", city: "Nova York, EUA", lat: 40.6413, lon: -73.7781, elevation: 4, runway: 40 },
  { icao: "KLAX", name: "Los Angeles International", city: "Los Angeles, EUA", lat: 33.9416, lon: -118.4085, elevation: 38, runway: 250 },
  { icao: "EGLL", name: "Heathrow", city: "Londres, Reino Unido", lat: 51.4700, lon: -0.4543, elevation: 25, runway: 90 },
  { icao: "LFPG", name: "Charles de Gaulle", city: "Paris, França", lat: 49.0097, lon: 2.5479, elevation: 119, runway: 90 },
  { icao: "EDDF", name: "Frankfurt", city: "Frankfurt, Alemanha", lat: 50.0379, lon: 8.5622, elevation: 111, runway: 70 },
  { icao: "EHAM", name: "Schiphol", city: "Amsterdã, Países Baixos", lat: 52.3105, lon: 4.7683, elevation: -3, runway: 180 },
  { icao: "RJTT", name: "Haneda", city: "Tóquio, Japão", lat: 35.5494, lon: 139.7798, elevation: 6, runway: 160 },
  { icao: "YSSY", name: "Sydney Kingsford Smith", city: "Sydney, Austrália", lat: -33.9399, lon: 151.1753, elevation: 6, runway: 160 },
  { icao: "OMDB", name: "Dubai International", city: "Dubai, Emirados Árabes", lat: 25.2532, lon: 55.3657, elevation: 19, runway: 120 },
  { icao: "FAOR", name: "O. R. Tambo", city: "Joanesburgo, África do Sul", lat: -26.1367, lon: 28.2411, elevation: 1694, runway: 30 },
]);

export const DEFAULT_AIRPORT = "SBGR";
export const AIRPORT_START_AGL = 1000;

export function getAirport(icao) {
  return AIRPORTS.find((airport) => airport.icao === icao) || null;
}

export function getAirportStart(airport, aircraftUrl, speed = 100) {
  const canonicalAirport = airport && AIRPORTS.find((candidate) => candidate.icao === airport.icao);
  if (!canonicalAirport) {
    throw new RangeError("O local de voo precisa ser um aeroporto cadastrado.");
  }
  return getAircraftStart(aircraftUrl, {
    lat: canonicalAirport.lat,
    lon: canonicalAirport.lon,
    alt: canonicalAirport.elevation + AIRPORT_START_AGL,
    headingDeg: canonicalAirport.runway,
    speed,
  });
}
