import { MetarData, TafData, RoutePreset } from "./types";

/**
 * Calculates the wind components (headwind and crosswind) for a given runway and wind.
 * @param runwayNumber e.g. "25" (represents 250 degrees)
 * @param windDirection e.g. 290 (degrees), or "VRB"
 * @param windSpeed knots
 * @returns Object with headwind and crosswind components
 */
export function calculateWindComponents(
  runwayNumber: string,
  windDirection: number | string | undefined,
  windSpeed: number | undefined
): { headwind: number; crosswind: number; crosswindSide: "left" | "right" | "direct" } {
  if (!runwayNumber || windSpeed === undefined || windSpeed === 0) {
    return { headwind: 0, crosswind: 0, crosswindSide: "direct" };
  }

  // Parse runway number to heading (multiplied by 10)
  const cleanRwy = runwayNumber.replace(/[^0-9]/g, "");
  const runwayHeading = parseInt(cleanRwy, 10) * 10;
  if (isNaN(runwayHeading)) {
    return { headwind: 0, crosswind: 0, crosswindSide: "direct" };
  }

  // Handle variable wind (VRB)
  if (windDirection === "VRB" || windDirection === undefined) {
    // Treat VRB as direct crosswind as a safety buffer
    return { headwind: 0, crosswind: windSpeed, crosswindSide: "direct" };
  }

  const windHeading = typeof windDirection === "string" ? parseInt(windDirection, 10) : windDirection;
  if (isNaN(windHeading)) {
    return { headwind: 0, crosswind: 0, crosswindSide: "direct" };
  }

  // Calculate the difference angle between runway heading and wind direction
  // Expressed in radians for trigonometric functions
  const angleDiffDeg = (windHeading - runwayHeading + 360) % 360;
  const angleRad = (angleDiffDeg * Math.PI) / 180;

  // Calculate components
  const headwind = parseFloat((windSpeed * Math.cos(angleRad)).toFixed(1));
  const rawCrosswind = windSpeed * Math.sin(angleRad);
  const crosswind = parseFloat(Math.abs(rawCrosswind).toFixed(1));

  // Determine side (from left or right of the runway direction)
  let crosswindSide: "left" | "right" | "direct" = "direct";
  if (angleDiffDeg > 0 && angleDiffDeg < 180) {
    crosswindSide = "right"; // Wind is blowing from the right relative to runway heading
  } else if (angleDiffDeg > 180 && angleDiffDeg < 360) {
    crosswindSide = "left"; // Wind is blowing from the left
  }

  return { headwind, crosswind, crosswindSide };
}

/**
 * Checks flight category colors & guidelines
 */
export function getFlightCategoryDetails(fltcat: string | undefined): {
  name: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  desc: string;
} {
  const cat = (fltcat || "VFR").toUpperCase();
  switch (cat) {
    case "VFR":
      return {
        name: "VFR (目视飞行)",
        bgClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
        textClass: "text-emerald-600 dark:text-emerald-400",
        borderClass: "border-emerald-200 dark:border-emerald-800",
        desc: "能见度 > 5海里 (8km) 且 云底高 > 3000英尺。气象条件良好，适合目视飞行。",
      };
    case "MVFR":
      return {
        name: "MVFR (边缘目视飞行)",
        bgClass: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400",
        textClass: "text-sky-600 dark:text-sky-400",
        borderClass: "border-sky-200 dark:border-sky-800",
        desc: "能见度 3-5海里 且/或 云底高 1000-3000英尺。天气转边缘状态，学生及目视飞行为宜谨慎。",
      };
    case "IFR":
      return {
        name: "IFR (仪表飞行)",
        bgClass: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400",
        textClass: "text-red-600 dark:text-red-400",
        borderClass: "border-red-200 dark:border-red-800",
        desc: "能见度 1-3海里 且/或 云底高 500-1000英尺。仅限仪表飞行(IFR)，要求飞行员和飞机具备仪表资质。",
      };
    case "LIFR":
      return {
        name: "LIFR (低仪表飞行)",
        bgClass: "bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/40 dark:text-fuchsia-400",
        textClass: "text-fuchsia-600 dark:text-fuchsia-400",
        borderClass: "border-fuchsia-200 dark:border-fuchsia-800",
        desc: "能见度 < 1海里 且/或 云底高 < 500英尺。天气情况极端恶劣，起降存在极大安全隐患。",
      };
    default:
      return {
        name: "未知",
        bgClass: "bg-gray-50 text-gray-700 dark:bg-gray-800 dark:text-gray-400",
        textClass: "text-gray-500",
        borderClass: "border-gray-200 dark:border-gray-700",
        desc: "未获取到气象类别数据。",
      };
  }
}

/**
 * Standard preset flight planning routes
 */
export const PRESET_ROUTES: RoutePreset[] = [
  {
    name: "北京 (ZBAA) ✈ 上海 (ZSSS) - 繁忙干线",
    departure: { icao: "ZBAA" },
    destination: { icao: "ZSSS" },
    alternates: "ZBTJ, ZSHC",
    rules: "VFR",
  },
  {
    name: "洛杉矶 (KLAX) ✈ 旧金山 (KSFO) - 加州走廊",
    departure: { icao: "KLAX" },
    destination: { icao: "KSFO" },
    alternates: "KSAN, KOAK",
    rules: "VFR",
  },
  {
    name: "伦敦 (EGLL) ✈ 巴黎 (LFPG) - 跨吉利海峡",
    departure: { icao: "EGLL" },
    destination: { icao: "LFPG" },
    alternates: "EGKK, LFPO",
    rules: "IFR",
  },
  {
    name: "香港 (VHHH) ✈ 台北 (RCTP) - 台海航线",
    departure: { icao: "VHHH" },
    destination: { icao: "RCTP" },
    alternates: "VMMC, RCKH",
    rules: "IFR",
  },
];

/**
 * Decodes standard cloud codes
 */
export function decodeCloudCover(cover: string): string {
  const code = cover.toUpperCase();
  switch (code) {
    case "SKC":
    case "CLR":
      return "晴空 (Clear)";
    case "FEW":
      return "少云 (Few 1/8-2/8)";
    case "SCT":
      return "疏云 (Scattered 3/8-4/8)";
    case "BKN":
      return "多云/多云间阴 (Broken 5/8-7/8)";
    case "OVC":
      return "阴天 (Overcast 8/8)";
    case "VV":
      return "垂直能见度 (Vertical Visibility)";
    default:
      return cover;
  }
}

/**
 * Beautiful static mock weather profiles for sandbox / offline mode simulation
 */
export const MOCK_WEATHER_PROFILES: {
  [icao: string]: { metar: MetarData; taf: TafData };
} = {
  ZBAA: {
    metar: {
      icaoId: "ZBAA",
      name: "Beijing Capital International Airport",
      rawOb: "METAR ZBAA 302330Z 36014G22KT 8000 -RA FEW015 BKN035 OVC070 18/17 A1008 NOSIG",
      obsTime: "2026-06-30T23:30:00Z",
      temp: 18,
      dewp: 17,
      wdir: 360,
      wspd: 14,
      wgst: 22,
      visib: "5.0",
      altim: 1008,
      fltcat: "MVFR",
      clouds: [
        { cover: "FEW", base: 1500 },
        { cover: "BKN", base: 3500 },
        { cover: "OVC", base: 7000 },
      ],
      elev: 35,
    },
    taf: {
      icaoId: "ZBAA",
      name: "Beijing Capital International Airport",
      rawTaf: "TAF ZBAA 302215Z 3023/0124 36015G25KT 6000 -RA BKN020 OVC040 TEMPO 0102/0106 3000 RA BR OVC010",
      issueTime: "2026-06-30T22:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 360,
          wspd: 15,
          wgst: 25,
          visib: "3.7",
          clouds: [
            { cover: "BKN", base: 2000 },
            { cover: "OVC", base: 4000 },
          ],
        },
      ],
    },
  },
  ZSSS: {
    metar: {
      icaoId: "ZSSS",
      name: "Shanghai Hongqiao International Airport",
      rawOb: "METAR ZSSS 302300Z 12008KT 9999 FEW030 SCT080 26/24 A1012 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 26,
      dewp: 24,
      wdir: 120,
      wspd: 8,
      visib: "6.2",
      altim: 1012,
      fltcat: "VFR",
      clouds: [
        { cover: "FEW", base: 3000 },
        { cover: "SCT", base: 8000 },
      ],
      elev: 3,
    },
    taf: {
      icaoId: "ZSSS",
      name: "Shanghai Hongqiao International Airport",
      rawTaf: "TAF ZSSS 302130Z 3021/0118 11008KT 9999 FEW030 SCT100 BECMG 0103/0105 16010KT",
      issueTime: "2026-06-30T21:30:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T21:00:00Z",
          fcstTo: "2026-07-01T18:00:00Z",
          wdir: 110,
          wspd: 8,
          visib: "6.2",
          clouds: [
            { cover: "FEW", base: 3000 },
            { cover: "SCT", base: 10000 },
          ],
        },
      ],
    },
  },
  KLAX: {
    metar: {
      icaoId: "KLAX",
      name: "Los Angeles International Airport",
      rawOb: "METAR KLAX 302353Z 25012KT 10SM FEW012 SCT025 21/13 A2992 RMK AO2 SLP130",
      obsTime: "2026-06-30T23:53:00Z",
      temp: 21,
      dewp: 13,
      wdir: 250,
      wspd: 12,
      visib: "10",
      altim: 1013,
      fltcat: "VFR",
      clouds: [
        { cover: "FEW", base: 1200 },
        { cover: "SCT", base: 2500 },
      ],
      elev: 38,
    },
    taf: {
      icaoId: "KLAX",
      name: "Los Angeles International Airport",
      rawTaf: "TAF KLAX 302320Z 3024/0124 26012KT FM010300 24008KT FM010900 VRB03KT 6SM HZ FM011800 25010KT",
      issueTime: "2026-06-30T23:20:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T24:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 260,
          wspd: 12,
          visib: "10",
        },
      ],
    },
  },
  KSFO: {
    metar: {
      icaoId: "KSFO",
      name: "San Francisco International Airport",
      rawOb: "METAR KSFO 302356Z 28022G28KT 10SM BKN015 16/11 A2988 RMK SLP118 NOSIG",
      obsTime: "2026-06-30T23:56:00Z",
      temp: 16,
      dewp: 11,
      wdir: 280,
      wspd: 22,
      wgst: 28,
      visib: "10",
      altim: 1011,
      fltcat: "MVFR",
      clouds: [{ cover: "BKN", base: 1500 }],
      elev: 4,
    },
    taf: {
      icaoId: "KSFO",
      name: "San Francisco International Airport",
      rawTaf: "TAF KSFO 302315Z 3023/0124 28020G30KT 10SM FEW015 FM010400 28014KT FM011100 BKN012 FM011900 28022G28KT",
      issueTime: "2026-06-30T23:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 280,
          wspd: 20,
          wgst: 30,
          visib: "10",
        },
      ],
    },
  },
  EGLL: {
    metar: {
      icaoId: "EGLL",
      name: "London Heathrow Airport",
      rawOb: "METAR EGLL 302320Z 24011KT 4000 RADZ BR BKN008 OVC015 14/13 A1005 TEMPO 2000 DZ",
      obsTime: "2026-06-30T23:20:00Z",
      temp: 14,
      dewp: 13,
      wdir: 240,
      wspd: 11,
      visib: "2.5",
      altim: 1005,
      fltcat: "IFR",
      clouds: [
        { cover: "BKN", base: 800 },
        { cover: "OVC", base: 1500 },
      ],
      elev: 25,
    },
    taf: {
      icaoId: "EGLL",
      name: "London Heathrow Airport",
      rawTaf: "TAF EGLL 302200Z 3022/0124 24010KT 5000 RADZ BR BKN008 FM010800 24012KT 9999 BKN015 BECMG 0112/0114 FEW025",
      issueTime: "2026-06-30T22:00:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 240,
          wspd: 10,
          visib: "3.1",
          clouds: [{ cover: "BKN", base: 800 }],
        },
      ],
    },
  },
  LFPG: {
    metar: {
      icaoId: "LFPG",
      name: "Paris Charles de Gaulle Airport",
      rawOb: "METAR LFPG 302330Z 22007KT 8000 BR OVC011 15/14 A1008 NOSIG",
      obsTime: "2026-06-30T23:30:00Z",
      temp: 15,
      dewp: 14,
      wdir: 220,
      wspd: 7,
      visib: "5.0",
      altim: 1008,
      fltcat: "MVFR",
      clouds: [{ cover: "OVC", base: 1100 }],
      elev: 119,
    },
    taf: {
      icaoId: "LFPG",
      name: "Paris Charles de Gaulle Airport",
      rawTaf: "TAF LFPG 302100Z 3021/0118 22008KT 6000 BR OVC010 PROB40 TEMPO 0103/0107 1500 DZ OVC004",
      issueTime: "2026-06-30T21:00:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T21:00:00Z",
          fcstTo: "2026-07-01T18:00:00Z",
          wdir: 220,
          wspd: 8,
          visib: "3.7",
          clouds: [{ cover: "OVC", base: 1000 }],
        },
      ],
    },
  },
  VHHH: {
    metar: {
      icaoId: "VHHH",
      name: "Hong Kong International Airport",
      rawOb: "METAR VHHH 302300Z 08018G26KT 9999 SCT025 FEW030CB 29/25 A1005 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 29,
      dewp: 25,
      wdir: 80,
      wspd: 18,
      wgst: 26,
      visib: "6.2",
      altim: 1005,
      fltcat: "VFR",
      clouds: [
        { cover: "SCT", base: 2500 },
        { cover: "FEW", base: 3000 },
      ],
      elev: 9,
    },
    taf: {
      icaoId: "VHHH",
      name: "Hong Kong International Airport",
      rawTaf: "TAF VHHH 302215Z 3023/0124 09018G25KT 9999 SCT022 FEW025CB TEMPO 0104/0108 4000 SHRA TSRA SCT015CB OVC030",
      issueTime: "2026-06-30T22:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 90,
          wspd: 18,
          wgst: 25,
          visib: "6.2",
          clouds: [{ cover: "SCT", base: 2200 }],
        },
      ],
    },
  },
  RCTP: {
    metar: {
      icaoId: "RCTP",
      name: "Taiwan Taoyuan International Airport",
      rawOb: "METAR RCTP 302300Z 05012KT 9999 FEW025 SCT120 28/25 A1008 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 28,
      dewp: 25,
      wdir: 50,
      wspd: 12,
      visib: "6.2",
      altim: 1008,
      fltcat: "VFR",
      clouds: [
        { cover: "FEW", base: 2500 },
        { cover: "SCT", base: 12000 },
      ],
      elev: 33,
    },
    taf: {
      icaoId: "RCTP",
      name: "Taiwan Taoyuan International Airport",
      rawTaf: "TAF RCTP 302210Z 3022/0124 05012KT 9999 FEW030 SCT120 BECMG 0110/0112 04010KT",
      issueTime: "2026-06-30T22:10:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 50,
          wspd: 12,
          visib: "6.2",
          clouds: [{ cover: "FEW", base: 3000 }],
        },
      ],
    },
  },
  ZBTJ: {
    metar: {
      icaoId: "ZBTJ",
      name: "Tianjin Binhai International Airport",
      rawOb: "METAR ZBTJ 302300Z 02008KT 9999 FEW025 SCT100 22/19 A1010 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 22,
      dewp: 19,
      wdir: 20,
      wspd: 8,
      visib: "6.2",
      altim: 1010,
      fltcat: "VFR",
      clouds: [
        { cover: "FEW", base: 2500 },
        { cover: "SCT", base: 10000 }
      ],
      elev: 3
    },
    taf: {
      icaoId: "ZBTJ",
      name: "Tianjin Binhai International Airport",
      rawTaf: "TAF ZBTJ 302115Z 3022/0122 02008KT 9999 FEW030 SCT120 BECMG 0102/0104 11006KT",
      issueTime: "2026-06-30T21:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T22:00:00Z",
          wdir: 20,
          wspd: 8,
          visib: "6.2",
          clouds: [{ cover: "FEW", base: 3000 }]
        }
      ]
    }
  },
  ZSHC: {
    metar: {
      icaoId: "ZSHC",
      name: "Hangzhou Xiaoshan International Airport",
      rawOb: "METAR ZSHC 302300Z 14006KT 9000 BKN030 25/23 A1011 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 25,
      dewp: 23,
      wdir: 140,
      wspd: 6,
      visib: "5.6",
      altim: 1011,
      fltcat: "VFR",
      clouds: [{ cover: "BKN", base: 3000 }],
      elev: 7
    },
    taf: {
      icaoId: "ZSHC",
      name: "Hangzhou Xiaoshan International Airport",
      rawTaf: "TAF ZSHC 302130Z 3022/0122 14006KT 9000 BKN030 BECMG 0104/0106 18008KT",
      issueTime: "2026-06-30T21:30:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T22:00:00Z",
          wdir: 140,
          wspd: 6,
          visib: "5.6",
          clouds: [{ cover: "BKN", base: 3000 }]
        }
      ]
    }
  },
  KSAN: {
    metar: {
      icaoId: "KSAN",
      name: "San Diego International Airport",
      rawOb: "METAR KSAN 302351Z 27010KT 10SM CLR 20/14 A2993",
      obsTime: "2026-06-30T23:51:00Z",
      temp: 20,
      dewp: 14,
      wdir: 270,
      wspd: 10,
      visib: "10",
      altim: 1013,
      fltcat: "VFR",
      clouds: [],
      elev: 5
    },
    taf: {
      icaoId: "KSAN",
      name: "San Diego International Airport",
      rawTaf: "TAF KSAN 302300Z 3023/0124 27010KT FM010600 24006KT",
      issueTime: "2026-06-30T23:00:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 270,
          wspd: 10,
          visib: "10"
        }
      ]
    }
  },
  KOAK: {
    metar: {
      icaoId: "KOAK",
      name: "Oakland International Airport",
      rawOb: "METAR KOAK 302353Z 29015G20KT 10SM FEW020 18/12 A2989",
      obsTime: "2026-06-30T23:53:00Z",
      temp: 18,
      dewp: 12,
      wdir: 290,
      wspd: 15,
      wgst: 20,
      visib: "10",
      altim: 1012,
      fltcat: "VFR",
      clouds: [{ cover: "FEW", base: 2000 }],
      elev: 3
    },
    taf: {
      icaoId: "KOAK",
      name: "Oakland International Airport",
      rawTaf: "TAF KOAK 302315Z 3023/0124 29015G20KT",
      issueTime: "2026-06-30T23:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 290,
          wspd: 15,
          visib: "10"
        }
      ]
    }
  },
  EGKK: {
    metar: {
      icaoId: "EGKK",
      name: "London Gatwick Airport",
      rawOb: "METAR EGKK 302320Z 23010KT 5000 RADZ BR BKN010 OVC018 14/13 A1005",
      obsTime: "2026-06-30T23:20:00Z",
      temp: 14,
      dewp: 13,
      wdir: 230,
      wspd: 10,
      visib: "3.1",
      altim: 1005,
      fltcat: "MVFR",
      clouds: [
        { cover: "BKN", base: 1000 },
        { cover: "OVC", base: 1800 }
      ],
      elev: 60
    },
    taf: {
      icaoId: "EGKK",
      name: "London Gatwick Airport",
      rawTaf: "TAF EGKK 302200Z 3022/0124 23010KT 5000 RADZ BR BKN010",
      issueTime: "2026-06-30T22:00:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 230,
          wspd: 10,
          visib: "3.1",
          clouds: [{ cover: "BKN", base: 1000 }]
        }
      ]
    }
  },
  LFPO: {
    metar: {
      icaoId: "LFPO",
      name: "Paris Orly Airport",
      rawOb: "METAR LFPO 302330Z 22006KT 9000 BKN012 OVC020 15/14 A1008",
      obsTime: "2026-06-30T23:30:00Z",
      temp: 15,
      dewp: 14,
      wdir: 220,
      wspd: 6,
      visib: "5.6",
      altim: 1008,
      fltcat: "VFR",
      clouds: [
        { cover: "BKN", base: 1200 },
        { cover: "OVC", base: 2000 }
      ],
      elev: 89
    },
    taf: {
      icaoId: "LFPO",
      name: "Paris Orly Airport",
      rawTaf: "TAF LFPO 302100Z 3021/0118 22006KT 9000 BKN012",
      issueTime: "2026-06-30T21:00:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T21:00:00Z",
          fcstTo: "2026-07-01T18:00:00Z",
          wdir: 220,
          wspd: 6,
          visib: "5.6",
          clouds: [{ cover: "BKN", base: 1200 }]
        }
      ]
    }
  },
  VMMC: {
    metar: {
      icaoId: "VMMC",
      name: "Macau International Airport",
      rawOb: "METAR VMMC 302300Z 08016G24KT 9999 SCT025 29/25 A1005 NOSIG",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 29,
      dewp: 25,
      wdir: 80,
      wspd: 16,
      wgst: 24,
      visib: "6.2",
      altim: 1005,
      fltcat: "VFR",
      clouds: [{ cover: "SCT", base: 2500 }],
      elev: 6
    },
    taf: {
      icaoId: "VMMC",
      name: "Macau International Airport",
      rawTaf: "TAF VMMC 302215Z 3023/0124 09016G24KT 9999 SCT025",
      issueTime: "2026-06-30T22:15:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T23:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 90,
          wspd: 16,
          visib: "6.2",
          clouds: [{ cover: "SCT", base: 2500 }]
        }
      ]
    }
  },
  RCKH: {
    metar: {
      icaoId: "RCKH",
      name: "Kaohsiung International Airport",
      rawOb: "METAR RCKH 302300Z 09010KT 9999 FEW030 29/25 A1007",
      obsTime: "2026-06-30T23:00:00Z",
      temp: 29,
      dewp: 25,
      wdir: 90,
      wspd: 10,
      visib: "6.2",
      altim: 1007,
      fltcat: "VFR",
      clouds: [{ cover: "FEW", base: 3000 }],
      elev: 9
    },
    taf: {
      icaoId: "RCKH",
      name: "Kaohsiung International Airport",
      rawTaf: "TAF RCKH 302210Z 3022/0124 09010KT 9999 FEW030",
      issueTime: "2026-06-30T22:10:00Z",
      fcsts: [
        {
          fcstFrom: "2026-06-30T22:00:00Z",
          fcstTo: "2026-07-01T24:00:00Z",
          wdir: 90,
          wspd: 10,
          visib: "6.2"
        }
      ]
    }
  }
};
