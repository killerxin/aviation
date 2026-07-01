/**
 * Aviation Weather Types
 */

export interface CloudLayer {
  cover: string; // e.g. FEW, SCT, BKN, OVC, CLR, SKC
  base?: number; // base altitude in feet AGL
}

export interface MetarData {
  icaoId: string;
  name?: string;
  rawOb: string;
  obsTime?: string;
  temp?: number;
  dewp?: number;
  wdir?: number | string; // wind direction (degrees, can be "VRB")
  wspd?: number; // wind speed in knots
  wgst?: number; // wind gust in knots
  visib?: string | number; // visibility in statute miles
  altim?: number; // altimeter in hPa or inches of mercury
  fltcat?: "VFR" | "MVFR" | "IFR" | "LIFR" | string;
  clouds?: CloudLayer[];
  elev?: number; // elevation in meters
  lat?: number;
  lon?: number;
}

export interface TafPeriod {
  fcstFrom?: string;
  fcstTo?: string;
  rawTx?: string;
  wdir?: number | string;
  wspd?: number;
  wgst?: number;
  visib?: string | number;
  fltcat?: string;
  clouds?: CloudLayer[];
  wxString?: string; // e.g., -RA, TSRA, BR
}

export interface TafData {
  icaoId: string;
  name?: string;
  rawTaf: string;
  issueTime?: string;
  bulletinTime?: string;
  validFrom?: string;
  validTo?: string;
  fcsts?: TafPeriod[];
}

export interface AirportConfig {
  icao: string;
}

export interface BriefingResult {
  summary: string;
  departureAnalysis: string;
  destinationAnalysis: string;
  alternateAnalysis?: string;
  hazards: string[];
  recommendation: "GO" | "NO-GO" | "CAUTION" | string;
  dispatcherNotes: string;
}

// Preset route for flight preparations
export interface RoutePreset {
  name: string;
  departure: AirportConfig;
  destination: AirportConfig;
  alternates: string; // e.g., "ZBTJ, ZYTX"
  rules: "VFR" | "IFR";
}
