import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Plane,
  Wind,
  Compass,
  Thermometer,
  CloudSun,
  Layers,
  Search,
  CheckCircle,
  AlertTriangle,
  FileText,
  Clock,
  ChevronRight,
  ArrowRightLeft,
  X,
  History,
  Copy,
  Info,
  Check,
  AlertCircle,
  Play
} from "lucide-react";
import { MetarData, TafData, BriefingResult, RoutePreset, AirportConfig } from "./types";
import {
  calculateWindComponents,
  getFlightCategoryDetails,
  PRESET_ROUTES,
  decodeCloudCover,
  MOCK_WEATHER_PROFILES
} from "./utils";

export default function App() {
  // Global States
  const [departureIcao, setDepartureIcao] = useState("ZBAA");
  const [destinationIcao, setDestinationIcao] = useState("ZSSS");
  const [alternateIcaos, setAlternateIcaos] = useState("ZBTJ, ZSHC");
  const [flightRules, setFlightRules] = useState<"VFR" | "IFR">("IFR");

  // App Modes & Status
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  // Quick Weather Lookup Widget States
  const [lookupIcao, setLookupIcao] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<{ metar?: MetarData; taf?: TafData; error?: string } | null>(null);

  // Weather and AI data (pre-populated with high-fidelity profiles for ZBAA, ZSSS, ZBTJ, ZSHC on startup)
  const [metarResults, setMetarResults] = useState<{ [icao: string]: MetarData }>(() => {
    const initial: { [icao: string]: MetarData } = {};
    const stations = ["ZBAA", "ZSSS", "ZBTJ", "ZSHC"];
    stations.forEach(station => {
      if (MOCK_WEATHER_PROFILES[station]) {
        initial[station] = { ...MOCK_WEATHER_PROFILES[station].metar };
      }
    });
    return initial;
  });

  const [tafResults, setTafResults] = useState<{ [icao: string]: TafData }>(() => {
    const initial: { [icao: string]: TafData } = {};
    const stations = ["ZBAA", "ZSSS", "ZBTJ", "ZSHC"];
    stations.forEach(station => {
      if (MOCK_WEATHER_PROFILES[station]) {
        initial[station] = { ...MOCK_WEATHER_PROFILES[station].taf };
      }
    });
    return initial;
  });

  const [briefing, setBriefing] = useState<BriefingResult | null>(null);

  // Search history
  const [history, setHistory] = useState<string[]>(["ZBAA-ZSSS", "KLAX-KSFO", "EGLL-LFPG"]);

  // Toast / Copy States
  const [copiedIcao, setCopiedIcao] = useState<string | null>(null);

  // Zulu and Local clocks
  const [utcTime, setUtcTime] = useState("");
  const [localTime, setLocalTime] = useState("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      // Zulu / UTC Time
      const zHours = String(now.getUTCHours()).padStart(2, "0");
      const zMinutes = String(now.getUTCMinutes()).padStart(2, "0");
      const zSeconds = String(now.getUTCSeconds()).padStart(2, "0");
      setUtcTime(`${zHours}:${zMinutes}:${zSeconds} Z`);

      // Local Time
      const lHours = String(now.getHours()).padStart(2, "0");
      const lMinutes = String(now.getMinutes()).padStart(2, "0");
      setLocalTime(`${lHours}:${lMinutes} LCL`);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Update a single airport's weather manually
  const updateAirportWeather = (icao: string, updatedMetar: MetarData, updatedTaf: TafData) => {
    const key = icao.toUpperCase();
    setMetarResults((prev) => ({
      ...prev,
      [key]: { ...updatedMetar, icaoId: key }
    }));
    setTafResults((prev) => ({
      ...prev,
      [key]: { ...updatedTaf, icaoId: key }
    }));
  };

  // Quick lookup for other airports
  const handleQuickLookup = async (icaoCode: string) => {
    const code = icaoCode.trim().toUpperCase();
    if (!code || code.length !== 4) {
      setLookupResult({ error: "请输入4位有效的 ICAO 代码（例如: VHHH）" });
      return;
    }

    setLookupLoading(true);
    setLookupResult(null);

    try {
      const response = await fetch(`/api/weather?ids=${code}`);
      if (!response.ok) {
        throw new Error(`请求失败: ${response.status}`);
      }
      const data = await response.json();
      
      let metar = undefined;
      let taf = undefined;
      
      if (data.metar && Array.isArray(data.metar)) {
        const found = data.metar.find((m: any) => m && m.icaoId && m.icaoId.toUpperCase() === code);
        if (found) metar = found;
      }
      if (data.taf && Array.isArray(data.taf)) {
        const found = data.taf.find((t: any) => t && t.icaoId && t.icaoId.toUpperCase() === code);
        if (found) taf = found;
      }

      if (!metar) {
        // Fallback check: if there is a preset profile we can offer it as fallback
        if (MOCK_WEATHER_PROFILES[code]) {
          setLookupResult({
            metar: MOCK_WEATHER_PROFILES[code].metar,
            taf: MOCK_WEATHER_PROFILES[code].taf,
          });
          return;
        }
        throw new Error(`未能在 NOAA 检索到 ${code} 的实时气象数据`);
      }

      setLookupResult({ metar, taf });
    } catch (err: any) {
      console.error(err);
      setLookupResult({ error: err.message || "请求失败，请检查网络或机场代码" });
    } finally {
      setLookupLoading(false);
    }
  };

  // Load route presets
  const applyPreset = (preset: RoutePreset) => {
    setDepartureIcao(preset.departure.icao);
    setDestinationIcao(preset.destination.icao);
    setAlternateIcaos(preset.alternates);
    setFlightRules(preset.rules);
    setBriefing(null);
  };

  // Switch Departure and Destination
  const swapAirports = () => {
    const tempIcao = departureIcao;
    setDepartureIcao(destinationIcao);
    setDestinationIcao(tempIcao);
    setBriefing(null);
  };

  // Real-time weather fetch via proxy API
  const fetchRealTimeWeather = async () => {
    const dep = departureIcao.trim().toUpperCase();
    const dest = destinationIcao.trim().toUpperCase();
    const alts = alternateIcaos.split(/[\s,，]+/).map(x => x.trim().toUpperCase()).filter(Boolean);

    if (!dep || !dest) {
      setWeatherError("请输入起飞及降落机场的 ICAO 四字代码");
      return;
    }

    setLoadingWeather(true);
    setWeatherError(null);
    setBriefing(null);

    try {
      const allStations = [dep, dest, ...alts].join(",");
      const response = await fetch(`/api/weather?ids=${allStations}`);
      if (!response.ok) {
        throw new Error(`服务器返回错误: ${response.status}`);
      }

      const data = await response.json();

      const newMetars: { [icao: string]: MetarData } = {};
      const newTafs: { [icao: string]: TafData } = {};

      // Map results
      if (data.metar && Array.isArray(data.metar)) {
        data.metar.forEach((m: any) => {
          if (m && m.icaoId) {
            newMetars[m.icaoId.toUpperCase()] = m;
          }
        });
      }

      if (data.taf && Array.isArray(data.taf)) {
        data.taf.forEach((t: any) => {
          if (t && t.icaoId) {
            newTafs[t.icaoId.toUpperCase()] = t;
          }
        });
      }

      // Check if any weather data returned, if completely empty NOAA might have no station
      if (Object.keys(newMetars).length === 0) {
        throw new Error("未能从气象中心检索到这些机场的实时数据。您可以点击下方对应机场卡片的「手动录入」按钮来自行录入/自定义气象信息进行模拟。");
      }

      setMetarResults(newMetars);
      setTafResults(newTafs);

      // Add to history list
      const routeKey = `${dep}-${dest}`;
      if (!history.includes(routeKey)) {
        setHistory((prev) => [routeKey, ...prev.slice(0, 4)]);
      }
    } catch (err: any) {
      console.error(err);
      setWeatherError(err.message || "请求气象数据失败，请检查网络或机场代码是否正确。");
    } finally {
      setLoadingWeather(false);
    }
  };

  // Generate AI Flight Briefing via Gemini API
  const generateAIBriefing = async () => {
    const dep = departureIcao.trim().toUpperCase();
    const dest = destinationIcao.trim().toUpperCase();
    const alts = alternateIcaos.split(/[\s,，]+/).map(x => x.trim().toUpperCase()).filter(Boolean);

    const depMetar = metarResults[dep];
    const destMetar = metarResults[dest];
    const depTaf = tafResults[dep];
    const destTaf = tafResults[dest];

    if (!depMetar && !destMetar) {
      setBriefingError("请先成功获取机场天气（METAR）数据后再生成 AI 飞行简报。");
      return;
    }

    setLoadingBriefing(true);
    setBriefingError(null);

    const metarPayload: { [icao: string]: MetarData | null } = {
      departure: depMetar || null,
      destination: destMetar || null,
    };
    const tafPayload: { [icao: string]: TafData | null } = {
      departure: depTaf || null,
      destination: destTaf || null,
    };

    alts.forEach(alt => {
      metarPayload[alt] = metarResults[alt] || null;
      tafPayload[alt] = tafResults[alt] || null;
    });

    const payload = {
      departure: {
        icao: dep,
      },
      destination: {
        icao: dest,
      },
      alternates: alternateIcaos,
      rules: flightRules,
      metar: metarPayload,
      taf: tafPayload,
    };

    try {
      const response = await fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `请求失败，状态码: ${response.status}`);
      }

      const data = await response.json();
      setBriefing(data);
    } catch (err: any) {
      console.error(err);
      setBriefingError(err.message || "生成 AI 飞行简报失败，请确保已正确配置 Gemini API Key 并连接网络。");
    } finally {
      setLoadingBriefing(false);
    }
  };

  // Copy raw METAR/TAF tool
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIcao(id);
    setTimeout(() => setCopiedIcao(null), 2000);
  };

  // Alternate Airport Rule Check
  // 1-2-3 Rule: Alternate required if destination weather within 1 hour before/after ETA has:
  // Ceilings < 2,000 feet OR Visibility < 3 Statute Miles
  const checkAlternateAirportRequirement = (destMetar: MetarData | undefined) => {
    if (!destMetar) return { required: false, reason: "暂无目的地数据" };

    const clouds = destMetar.clouds || [];
    const lowestCeiling = clouds
      .filter((c) => c.cover === "BKN" || c.cover === "OVC")
      .reduce((lowest, current) => (current.base && current.base < lowest ? current.base : lowest), 99999);

    const visStr = String(destMetar.visib || "10");
    const visibility = parseFloat(visStr);

    if (lowestCeiling < 2000) {
      return {
        required: true,
        reason: `云底高 (${lowestCeiling}英尺) 低于2000英尺 (1-2-3规则)`
      };
    }
    if (visibility < 3) {
      return {
        required: true,
        reason: `能见度 (${visibility}英里) 低于3英里 (1-2-3规则)`
      };
    }

    return { required: false, reason: "天气符合免除备降机场标准" };
  };

  const altCheck = checkAlternateAirportRequirement(metarResults[destinationIcao.toUpperCase()]);
  const alternatesList = alternateIcaos.split(/[\s,，]+/).map(x => x.trim().toUpperCase()).filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 font-sans selection:bg-sky-500 selection:text-white" id="main-container">
      {/* Dynamic Cockpit Tech HUD Header */}
      <header className="border-b border-slate-800 bg-slate-950 px-6 py-4 sticky top-0 z-40 shadow-md" id="app-header">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-sky-500 to-indigo-600 p-2.5 rounded-lg text-white shadow-lg shadow-sky-950/40">
              <Plane className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                AeroBrief
                <span className="text-xs bg-slate-800 text-slate-300 font-mono px-2 py-0.5 rounded border border-slate-700">V1.5</span>
              </h1>
              <p className="text-xs text-slate-400">起降机场天气分析与 METAR/TAF 智能飞行准备控制台</p>
            </div>
          </div>

          {/* Aviation Dual UTC/Local Clocks */}
          <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 px-4 py-2 rounded-lg" id="hud-clocks">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" />
              <div className="text-right">
                <span className="text-xs text-slate-400 font-medium block leading-none">UTC (ZULU)</span>
                <span className="font-mono text-sm font-semibold text-sky-400">{utcTime || "00:00:00 Z"}</span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-800"></div>
            <div className="text-right">
              <span className="text-xs text-slate-400 font-medium block leading-none">LOCAL TIME</span>
              <span className="font-mono text-sm font-semibold text-slate-200">{localTime || "00:00 LCL"}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-6" id="app-main">
        {/* Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="layout-grid">
          {/* 1. Left Sidebar: Flight Config */}
          <div className="lg:col-span-4 space-y-6" id="config-column">
            <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 shadow-sm space-y-5" id="flight-planner-card">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="font-semibold text-white flex items-center gap-2">
                  <Compass className="h-5 w-5 text-sky-400" />
                  航线与飞机配置
                </h2>
              </div>

              {/* Airport Inputs */}
              <div className="flex items-end gap-2" id="airport-inputs">
                <div className="flex-1 space-y-1.5">
                  <label className="text-xs font-medium text-slate-400 block">起飞机场 (ICAO)</label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={4}
                      value={departureIcao}
                      onChange={(e) => setDepartureIcao(e.target.value.toUpperCase())}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none uppercase text-white placeholder-slate-600"
                      placeholder="e.g. ZBAA"
                      id="input-dep-icao"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-center pb-1">
                  <button
                    onClick={swapAirports}
                    className="p-2 hover:bg-slate-800 rounded-full border border-slate-700 text-slate-400 hover:text-sky-400 transition-all bg-slate-900 hover:scale-110 active:scale-95 duration-150 shrink-0"
                    title="对调起降机场"
                    id="btn-swap-route"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 space-y-1.5">
                  <label className="text-xs font-medium text-slate-400 block">降落机场 (ICAO)</label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={4}
                      value={destinationIcao}
                      onChange={(e) => setDestinationIcao(e.target.value.toUpperCase())}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none uppercase text-white placeholder-slate-600"
                      placeholder="e.g. ZSSS"
                      id="input-dest-icao"
                    />
                  </div>
                </div>
              </div>

              {/* Alternate Airports */}
              <div className="space-y-1.5" id="alternates-input">
                <label className="text-xs font-medium text-slate-400 block">备降机场</label>
                <input
                  type="text"
                  value={alternateIcaos}
                  onChange={(e) => setAlternateIcaos(e.target.value.toUpperCase())}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none uppercase text-white placeholder-slate-600"
                  placeholder="e.g. ZBTJ, ZSHC"
                  id="input-alt-icaos"
                />
                <span className="text-[10px] text-slate-500 block leading-tight">输入多个四字 ICAO 代码，如: ZBTJ, ZSHC</span>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2" id="action-buttons">
                <button
                  onClick={fetchRealTimeWeather}
                  disabled={loadingWeather}
                  className="w-full bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-400 hover:to-sky-500 text-slate-950 font-bold py-2.5 px-4 rounded-lg text-sm transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  id="btn-fetch-live"
                >
                  {loadingWeather ? (
                    <div className="h-4 w-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  查询实时机场气象
                </button>

                <button
                  onClick={generateAIBriefing}
                  disabled={loadingBriefing || Object.keys(metarResults).length === 0}
                  className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold py-2.5 px-4 rounded-lg text-sm transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  id="btn-ai-briefing"
                >
                  {loadingBriefing ? (
                    <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  生成 AI 飞行气象简报
                </button>
              </div>

              {weatherError && (
                <div className="bg-red-950/40 border border-red-800 text-red-400 p-3 rounded-lg flex items-start gap-2 text-xs" id="weather-error">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{weatherError}</span>
                </div>
              )}
            </div>

            {/* Quick Airport Weather Lookup (任意机场气象快捷查询) */}
            <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 shadow-sm space-y-4" id="quick-lookup-card">
              <h3 className="font-semibold text-white text-sm flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <Search className="h-4 w-4 text-sky-400" />
                任意机场气象快捷查询
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={lookupIcao}
                  onChange={(e) => setLookupIcao(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleQuickLookup(lookupIcao); }}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono focus:border-sky-500 focus:outline-none uppercase text-white placeholder-slate-600"
                  placeholder="输入4位 ICAO 如: RCTP"
                  id="input-lookup-icao"
                />
                <button
                  onClick={() => handleQuickLookup(lookupIcao)}
                  disabled={lookupLoading}
                  className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition-colors disabled:opacity-50 flex items-center gap-1 shrink-0 cursor-pointer"
                  id="btn-lookup-query"
                >
                  {lookupLoading ? (
                    <div className="h-3.5 w-3.5 border border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    "查询"
                  )}
                </button>
              </div>

              {lookupResult && (
                <div className="bg-slate-900/60 rounded-lg border border-slate-800 p-3 space-y-2 animate-fadeIn text-xs" id="lookup-result-area">
                  {lookupResult.error ? (
                    <p className="text-red-400 font-medium">{lookupResult.error}</p>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                        <span className="font-mono font-bold text-sky-400">{lookupResult.metar?.icaoId}</span>
                        {lookupResult.metar?.fltcat && (
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase border ${
                            getFlightCategoryDetails(lookupResult.metar.fltcat).bgClass
                          } ${getFlightCategoryDetails(lookupResult.metar.fltcat).borderClass}`}>
                            {lookupResult.metar.fltcat}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5 font-mono text-[11px] leading-relaxed">
                        <p className="text-slate-300">
                          <span className="text-slate-500">METAR:</span> {lookupResult.metar?.rawOb}
                        </p>
                        {lookupResult.taf && (
                          <p className="text-amber-400 border-t border-slate-800/50 pt-1.5">
                            <span className="text-slate-500">TAF:</span> {lookupResult.taf.rawTaf}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2 pt-1.5 border-t border-slate-800/50">
                        <button
                          onClick={() => {
                            if (lookupResult.metar) {
                              setMetarResults(prev => ({ ...prev, [lookupResult.metar!.icaoId.toUpperCase()]: lookupResult.metar! }));
                            }
                            if (lookupResult.taf) {
                              setTafResults(prev => ({ ...prev, [lookupResult.taf!.icaoId.toUpperCase()]: lookupResult.taf! }));
                            }
                            const formattedCode = lookupResult.metar?.icaoId || lookupResult.taf?.icaoId;
                            if (formattedCode && !alternateIcaos.toUpperCase().includes(formattedCode.toUpperCase())) {
                              setAlternateIcaos(prev => prev ? `${prev}, ${formattedCode.toUpperCase()}` : formattedCode.toUpperCase());
                            }
                          }}
                          className="text-[10px] text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                        >
                          + 添加并覆盖为备降场气象
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* External Aviation Weather Hub (外部高级航空气象资源工具箱) */}
            <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 shadow-sm space-y-4" id="external-hub-card">
              <h3 className="font-semibold text-white text-sm flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <Layers className="h-4 w-4 text-emerald-400" />
                外部航空气象资源工具箱
              </h3>
              <p className="text-[11px] text-slate-400 leading-normal">
                因接口受限或需交叉核对？点击下方专业雷达与报文服务：
              </p>
              <div className="grid grid-cols-2 gap-2" id="external-links-grid">
                <a
                  href="https://aviationweather.gov/"
                  target="_blank"
                  referrerPolicy="no-referrer"
                  rel="noopener noreferrer"
                  className="bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 p-2 rounded-lg transition-all group block text-left"
                >
                  <div className="text-xs font-semibold text-sky-400 group-hover:underline">AWC (NOAA)</div>
                  <div className="text-[9px] text-slate-500 mt-0.5 leading-tight">美国航空气象中心官方原版报文</div>
                </a>
                <a
                  href="https://metar-taf.com/"
                  target="_blank"
                  referrerPolicy="no-referrer"
                  rel="noopener noreferrer"
                  className="bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 p-2 rounded-lg transition-all group block text-left"
                >
                  <div className="text-xs font-semibold text-indigo-400 group-hover:underline">METAR-TAF</div>
                  <div className="text-[9px] text-slate-500 mt-0.5 leading-tight">全球机场图形译码与跑道侧风</div>
                </a>
                <a
                  href="https://www.windy.com/"
                  target="_blank"
                  referrerPolicy="no-referrer"
                  rel="noopener noreferrer"
                  className="bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 p-2 rounded-lg transition-all group block text-left"
                >
                  <div className="text-xs font-semibold text-emerald-400 group-hover:underline">Windy 气象雷达</div>
                  <div className="text-[9px] text-slate-500 mt-0.5 leading-tight">动态风场、低空切变、云底红外图</div>
                </a>
                <a
                  href="https://skyvector.com/"
                  target="_blank"
                  referrerPolicy="no-referrer"
                  rel="noopener noreferrer"
                  className="bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 p-2 rounded-lg transition-all group block text-left"
                >
                  <div className="text-xs font-semibold text-amber-400 group-hover:underline">SkyVector 航图</div>
                  <div className="text-[9px] text-slate-500 mt-0.5 leading-tight">全球 VFR/IFR 高空航路气象覆盖</div>
                </a>
              </div>
            </div>
          </div>

          {/* 2. Middle & Right Area: Weather cards & AI briefing */}
          <div className="lg:col-span-8 space-y-6" id="dashboard-content">
            {/* Weather Displays Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="weather-panels">
              {/* Departure Airport Weather Card */}
              <AirportWeatherPanel
                type="DEPARTURE"
                icao={departureIcao}
                metar={metarResults[departureIcao.toUpperCase()]}
                taf={tafResults[departureIcao.toUpperCase()]}
                onCopy={copyToClipboard}
                copiedIcao={copiedIcao}
                onEditWeather={updateAirportWeather}
              />

              {/* Destination Airport Weather Card */}
              <AirportWeatherPanel
                type="DESTINATION"
                icao={destinationIcao}
                metar={metarResults[destinationIcao.toUpperCase()]}
                taf={tafResults[destinationIcao.toUpperCase()]}
                onCopy={copyToClipboard}
                copiedIcao={copiedIcao}
                alternateCheck={altCheck}
                onEditWeather={updateAirportWeather}
              />
            </div>

            {/* Alternates Weather Grid */}
            {alternatesList.length > 0 && (
              <div className="space-y-3" id="alternates-section">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                  备降机场天气观测与预报 (Alternates)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="alternates-panels">
                  {alternatesList.map((altIcao) => (
                    <AirportWeatherPanel
                      key={altIcao}
                      type="ALTERNATE"
                      icao={altIcao}
                      metar={metarResults[altIcao]}
                      taf={tafResults[altIcao]}
                      onCopy={copyToClipboard}
                      copiedIcao={copiedIcao}
                      onEditWeather={updateAirportWeather}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* AI Briefing Results Panel */}
            <div id="ai-briefing-results">
              <AnimatePresence mode="wait">
                {loadingBriefing ? (
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-8 text-center space-y-4"
                    id="briefing-loading-state"
                  >
                    <div className="flex justify-center">
                      <div className="h-10 w-10 border-4 border-violet-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                    <h3 className="text-lg font-bold text-white">Gemini 正在为您解析航路天气及飞行放行评估...</h3>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      正在根据 METAR 观测、TAF 趋势、云底高度、能见度极限及备降场可行性，编译全面的安全飞行准备简报。这通常需要几秒钟。
                    </p>
                    <div className="flex justify-center gap-2 max-w-sm mx-auto flex-wrap pt-2">
                      <span className="text-[10px] bg-slate-900 px-2.5 py-1 rounded text-slate-400 border border-slate-800">评估备降机场可行性...</span>
                      <span className="text-[10px] bg-slate-900 px-2.5 py-1 rounded text-slate-400 border border-slate-800">校验 1-2-3 备降规则...</span>
                      <span className="text-[10px] bg-slate-900 px-2.5 py-1 rounded text-slate-400 border border-slate-800">评估云雾与结冰风险...</span>
                    </div>
                  </motion.div>
                ) : briefing ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-lg"
                    id="briefing-result-card"
                  >
                    {/* Header bar based on safety recommendation */}
                    <div
                      className={`px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        briefing.recommendation.toUpperCase() === "GO"
                          ? "bg-gradient-to-r from-emerald-950 to-slate-950 border-b border-emerald-900/60"
                          : briefing.recommendation.toUpperCase() === "NO-GO"
                          ? "bg-gradient-to-r from-red-950 to-slate-950 border-b border-red-900/60"
                          : "bg-gradient-to-r from-amber-950 to-slate-950 border-b border-amber-900/60"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-2 rounded-lg text-slate-950 font-black text-sm px-3 tracking-wider ${
                            briefing.recommendation.toUpperCase() === "GO"
                              ? "bg-emerald-400"
                              : briefing.recommendation.toUpperCase() === "NO-GO"
                              ? "bg-red-500 text-white"
                              : "bg-amber-400"
                          }`}
                        >
                          {briefing.recommendation.toUpperCase()}
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-white">AI 飞行放行气象综合评估</h3>
                          <p className="text-xs text-slate-400">结合起降机场与航路气象要素的智能决策简报</p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-500 font-mono">
                        生成时间: {new Date().toLocaleTimeString()}
                      </span>
                    </div>

                    <div className="p-6 space-y-6">
                      {/* Overall condition summary text */}
                      <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-800" id="briefing-summary">
                        <h4 className="text-xs font-semibold text-slate-400 mb-1 tracking-wider uppercase">总体评估摘要</h4>
                        <p className="text-sm font-medium text-slate-200">{briefing.summary}</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="briefing-analyses">
                        {/* Departure Analysis */}
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-slate-400 tracking-wider uppercase flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                            起飞气象决策分析 ({departureIcao.toUpperCase()})
                          </h4>
                          <p className="text-sm text-slate-300 leading-relaxed bg-slate-900/30 p-3 rounded-lg border border-slate-900">
                            {briefing.departureAnalysis}
                          </p>
                        </div>

                        {/* Arrival Trend Analysis */}
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-slate-400 tracking-wider uppercase flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
                            到达与趋势决策分析 ({destinationIcao.toUpperCase()})
                          </h4>
                          <p className="text-sm text-slate-300 leading-relaxed bg-slate-900/30 p-3 rounded-lg border border-slate-900">
                            {briefing.destinationAnalysis}
                          </p>
                        </div>
                      </div>

                      {/* Alternate Airport Analysis */}
                      {briefing.alternateAnalysis && (
                        <div className="space-y-2" id="briefing-alternate-analysis">
                          <h4 className="text-xs font-semibold text-slate-400 tracking-wider uppercase flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-sky-500 rounded-full"></span>
                            备降机场气象与可行性评估 ({alternateIcaos || "无"})
                          </h4>
                          <p className="text-sm text-slate-300 leading-relaxed bg-slate-900/30 p-3 rounded-lg border border-slate-900 whitespace-pre-wrap">
                            {briefing.alternateAnalysis}
                          </p>
                        </div>
                      )}

                      {/* Hazards warnings list */}
                      {briefing.hazards && briefing.hazards.length > 0 && (
                        <div className="space-y-2" id="briefing-hazards">
                          <h4 className="text-xs font-semibold text-red-400 tracking-wider uppercase flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-red-500" />
                            关键气象警示 (Flight Weather Hazards)
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {briefing.hazards.map((hazard, index) => (
                              <div
                                key={index}
                                className="flex items-center gap-2 bg-red-950/20 border border-red-900/40 p-2.5 rounded-lg text-xs text-red-300"
                              >
                                <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></div>
                                <span>{hazard}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Alternate airport reminder (Standard Flight Ops) */}
                      {altCheck.required && (
                        <div className="bg-amber-950/30 border border-amber-800/40 p-4 rounded-lg flex items-start gap-3" id="briefing-alt-warning">
                          <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <h5 className="text-sm font-semibold text-amber-400">需要指定备降机场 (Alternate Required)</h5>
                            <p className="text-xs text-slate-300 mt-1 leading-normal">
                              目的地 ({destinationIcao.toUpperCase()}) 气象条件低于标准门槛：{altCheck.reason}。
                              根据航空运营法规 (1-2-3备降规则)，您必须在飞行计划中指明一个气象条件在放行期间优于标准的备降机场。
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Dispatcher Notes Section */}
                      <div className="border-t border-slate-800 pt-5 space-y-2" id="briefing-notes">
                        <h4 className="text-xs font-semibold text-slate-400 tracking-wider uppercase flex items-center gap-2">
                          <FileText className="h-4 w-4 text-slate-400" />
                          飞行签派与机组防错指引
                        </h4>
                        <p className="text-sm text-slate-300 italic leading-relaxed bg-slate-900/60 p-4 rounded-lg border border-slate-800/60">
                          {briefing.dispatcherNotes}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="bg-slate-950 border border-slate-800/60 rounded-xl p-8 text-center space-y-3" id="briefing-placeholder">
                    <div className="bg-slate-900 p-3 rounded-full w-12 h-12 flex items-center justify-center mx-auto text-slate-600">
                      <FileText className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-300">暂无 AI 飞行天气简报</h3>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      配置您的起降航段和跑道配置后，点击左下角的【生成 AI 飞行气象简报】按钮，获得由 Gemini-3.5 签派代理深度生成的飞行气象、风险与放行分析。
                    </p>
                  </div>
                )}
              </AnimatePresence>

              {briefingError && (
                <div className="bg-red-950/40 border border-red-800 text-red-400 p-4 rounded-xl flex items-start gap-2.5 text-xs mt-4" id="briefing-error">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block">简报生成失败</span>
                    <span className="text-slate-300 mt-1 block">{briefingError}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Aesthetic Footer */}
      <footer className="border-t border-slate-800 bg-slate-950 py-6 text-center text-xs text-slate-500 mt-12" id="app-footer">
        <div className="max-w-7xl mx-auto px-6 space-y-2">
          <p>© 2026 AeroBrief Aviation Weather Control. 所有气象报文服务由美国国家海洋和大气管理局 (NOAA/AWC) 提供。</p>
          <p className="text-[10px] text-slate-600 max-w-2xl mx-auto">
            免责声明：本工具利用人工智能对复杂气象报文进行格式化汇总与计算，生成结果仅供飞行计划、气象参考与日常教学使用。真实的飞行决策必须严格遵照官方签派渠道、中国民航局 (CAAC) / 联邦航空局 (FAA) 官方气象通告及飞机原厂 POH 指南。
          </p>
        </div>
      </footer>
    </div>
  );
}

/**
 * Clean Subcomponent for Airport Weather Display (METAR & TAF) with Runway Alignment Crosswind Calculator
 */
interface PanelProps {
  key?: string;
  type: "DEPARTURE" | "DESTINATION" | "ALTERNATE";
  icao: string;
  metar: MetarData | undefined;
  taf: TafData | undefined;
  onCopy: (text: string, id: string) => void;
  copiedIcao: string | null;
  alternateCheck?: { required: boolean; reason: string };
  onEditWeather?: (icao: string, metar: MetarData, taf: TafData) => void;
}

function AirportWeatherPanel({
  type,
  icao,
  metar,
  taf,
  onCopy,
  copiedIcao,
  alternateCheck,
  onEditWeather
}: PanelProps) {
  const [activeTab, setActiveTab] = useState<"decoded" | "raw">("decoded");
  const [isEditing, setIsEditing] = useState(false);

  // Form states for manual weather override
  const [editWdir, setEditWdir] = useState("360");
  const [editWspd, setEditWspd] = useState(10);
  const [editWgst, setEditWgst] = useState(0);
  const [editVisib, setEditVisib] = useState(10);
  const [editTemp, setEditTemp] = useState(15);
  const [editDewp, setEditDewp] = useState(12);
  const [editFltcat, setEditFltcat] = useState("VFR");
  const [editRawMetar, setEditRawMetar] = useState("");
  const [editRawTaf, setEditRawTaf] = useState("");

  const formattedIcao = icao.toUpperCase();
  const cat = metar?.fltcat || "VFR";
  const catDetails = getFlightCategoryDetails(cat);

  // Sync edit form states when backend weather updates
  useEffect(() => {
    setEditWdir(metar?.wdir || "360");
    setEditWspd(metar?.wspd || 10);
    setEditWgst(metar?.wgst || 0);
    setEditVisib(metar?.visib || 10);
    setEditTemp(metar?.temp || 15);
    setEditDewp(metar?.dewp || 12);
    setEditFltcat(metar?.fltcat || "VFR");
    setEditRawMetar(metar?.rawOb || "");
    setEditRawTaf(taf?.rawTaf || "");
  }, [metar, taf]);

  // Handle manual saving
  const handleSave = () => {
    if (!onEditWeather) return;

    const updatedMetar: MetarData = {
      icaoId: formattedIcao,
      name: metar?.name || `${formattedIcao} 机场 (手动录入)`,
      wdir: editWdir,
      wspd: Number(editWspd),
      wgst: editWgst ? Number(editWgst) : undefined,
      visib: Number(editVisib),
      temp: Number(editTemp),
      dewp: Number(editDewp),
      fltcat: editFltcat,
      rawOb: editRawMetar || `${formattedIcao} ${String(new Date().getUTCDate()).padStart(2, "0")}${String(new Date().getUTCHours()).padStart(2, "0")}${String(new Date().getUTCMinutes()).padStart(2, "0")}Z ${editWdir === "VRB" ? "VRB" : String(editWdir).padStart(3, "0")}${String(editWspd).padStart(2, "0")}KT ${editVisib}SM FEW030 T${editTemp >= 0 ? "0" : "M"}${Math.abs(editTemp)}/DP${editDewp >= 0 ? "0" : "M"}${Math.abs(editDewp)} Q1013`,
      obsTime: metar?.obsTime || new Date().toISOString(),
      elev: metar?.elev || 100,
      clouds: metar?.clouds || [{ cover: "FEW", base: 3000 }]
    };

    const updatedTaf: TafData = {
      icaoId: formattedIcao,
      rawTaf: editRawTaf || `${formattedIcao} TAF ${String(new Date().getUTCDate()).padStart(2, "0")}${String(new Date().getUTCHours()).padStart(2, "0")}${String(new Date().getUTCMinutes()).padStart(2, "0")}Z FM0000 ${editWdir === "VRB" ? "VRB" : String(editWdir).padStart(3, "0")}${String(editWspd).padStart(2, "0")}KT P6SM SKC`,
      validFrom: taf?.validFrom || new Date().toISOString(),
      validTo: taf?.validTo || new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      fcsts: taf?.fcsts || []
    };

    onEditWeather(formattedIcao, updatedMetar, updatedTaf);
    setIsEditing(false);
  };

  // Temperature spread fog warning
  const tempSpread = metar && metar.temp !== undefined && metar.dewp !== undefined ? metar.temp - metar.dewp : 99;
  const showFogRisk = tempSpread <= 2;

  return (
    <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden shadow-sm flex flex-col justify-between" id={`airport-panel-${type.toLowerCase()}-${icao.toLowerCase()}`}>
      {/* Header */}
      <div className="bg-slate-900 px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
            type === "DEPARTURE"
              ? "bg-sky-950 text-sky-400 border border-sky-800"
              : type === "DESTINATION"
              ? "bg-indigo-950 text-indigo-400 border border-indigo-800"
              : "bg-slate-900 text-slate-300 border border-slate-700"
          }`}>
            {type === "DEPARTURE" ? "起飞机场" : type === "DESTINATION" ? "目的地" : "备备降"}
          </span>
          <span className="font-mono font-bold text-lg text-white">{formattedIcao || "----"}</span>
        </div>

        <div className="flex items-center gap-2">
          {onEditWeather && (
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer"
              title="手动修改此机场的气象参数"
            >
              🖊️ 手动录入
            </button>
          )}

          {/* Dynamic Flight Rules Category Badge */}
          {metar ? (
            <div className={`px-2 py-0.5 rounded text-xs font-bold border ${catDetails.bgClass} ${catDetails.borderClass}`}>
              {catDetails.name}
            </div>
          ) : (
            <span className="text-xs text-slate-500 font-mono">NO DATA</span>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1 flex flex-col justify-between">
        {isEditing ? (
          <div className="space-y-3 p-1 text-xs animate-fadeIn" id="weather-edit-form">
            <h4 className="text-xs font-bold text-sky-400 pb-1 border-b border-slate-800 flex items-center gap-1">
              <span>✈️ 手动录入/自定义</span>
              <span className="font-mono text-slate-400">({formattedIcao})</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">风向 (wdir/VRB)</label>
                <input
                  type="text"
                  value={editWdir}
                  onChange={(e) => setEditWdir(e.target.value.toUpperCase())}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                  placeholder="e.g. 360"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">风速 (KT)</label>
                <input
                  type="number"
                  value={editWspd}
                  onChange={(e) => setEditWspd(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">阵风 (KT, 无则填0)</label>
                <input
                  type="number"
                  value={editWgst || ""}
                  onChange={(e) => setEditWgst(e.target.value ? Number(e.target.value) : 0)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                  placeholder="0"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">能见度 (SM)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editVisib}
                  onChange={(e) => setEditVisib(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">温度 (°C)</label>
                <input
                  type="number"
                  value={editTemp}
                  onChange={(e) => setEditTemp(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 text-[10px] block">露点 (°C)</label>
                <input
                  type="number"
                  value={editDewp}
                  onChange={(e) => setEditDewp(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-slate-500 text-[10px] block">天气规则类别 (Flight Category)</label>
                <select
                  value={editFltcat}
                  onChange={(e) => setEditFltcat(e.target.value as any)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:outline-none focus:border-sky-500"
                >
                  <option value="VFR">VFR (目视飞行条件 - 晴好)</option>
                  <option value="MVFR">MVFR (边缘目视飞行条件)</option>
                  <option value="IFR">IFR (仪表飞行条件 - 低云/低能见度)</option>
                  <option value="LIFR">LIFR (极端低能见度仪表飞行条件)</option>
                </select>
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-slate-500 text-[10px] block">原始 METAR (可选，留空将基于上述参数自动生成)</label>
                <textarea
                  value={editRawMetar}
                  onChange={(e) => setEditRawMetar(e.target.value)}
                  className="w-full h-11 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[10px] focus:outline-none focus:border-sky-500 resize-none leading-tight"
                  placeholder="e.g. ZBAA 301200Z 36010KT 10SM SCT030 15/12 Q1013"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-slate-500 text-[10px] block">原始 TAF (可选，留空将生成默认预报)</label>
                <textarea
                  value={editRawTaf}
                  onChange={(e) => setEditRawTaf(e.target.value)}
                  className="w-full h-11 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono text-[10px] focus:outline-none focus:border-sky-500 resize-none leading-tight"
                  placeholder="e.g. ZBAA TAF FM0000 36010KT P6SM SKC"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1.5 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-[10px] cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold transition-colors text-[10px] cursor-pointer"
              >
                保存修改
              </button>
            </div>
          </div>
        ) : metar ? (
          <>
            {/* View Tab Buttons */}
            <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              <button
                onClick={() => setActiveTab("decoded")}
                className={`flex-1 text-center py-1.5 rounded text-xs font-semibold transition-all ${
                  activeTab === "decoded" ? "bg-slate-800 text-white shadow" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                图形与译码 (Decoded)
              </button>
              <button
                onClick={() => setActiveTab("raw")}
                className={`flex-1 text-center py-1.5 rounded text-xs font-semibold transition-all ${
                  activeTab === "raw" ? "bg-slate-800 text-white shadow" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                原始报文 (Raw)
              </button>
            </div>

            {/* TAB 1: Decoded Details */}
            {activeTab === "decoded" && (
              <div className="space-y-4 animate-fadeIn">
                {/* Station general name */}
                {metar.name && (
                  <p className="text-xs text-slate-400 leading-tight">
                    {metar.name} (海拔: {metar.elev ? `${metar.elev}m` : "未知"})
                  </p>
                )}

                {/* Grid stats */}
                <div className="grid grid-cols-2 gap-3" id="weather-grid">
                  {/* Wind Block */}
                  <div className="bg-slate-900/40 border border-slate-900 p-3 rounded-lg space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Wind className="h-3.5 w-3.5" />
                      <span>风向 & 风速</span>
                    </div>
                    <p className="font-mono text-sm font-semibold text-white">
                      {metar.wdir === "VRB" ? "变量风 (VRB)" : `${metar.wdir}°`} @ {metar.wspd} KT
                      {metar.wgst ? <span className="text-red-400"> 阵风 {metar.wgst} KT</span> : ""}
                    </p>
                  </div>

                  {/* Visibility Block */}
                  <div className="bg-slate-900/40 border border-slate-900 p-3 rounded-lg space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <CloudSun className="h-3.5 w-3.5" />
                      <span>能见度 (Visibility)</span>
                    </div>
                    <p className="font-mono text-sm font-semibold text-white">
                      {metar.visib ? `${metar.visib} 英里 (SM)` : "无限制"}
                    </p>
                  </div>

                  {/* Temp / Dew Point Spread Block */}
                  <div className="bg-slate-900/40 border border-slate-900 p-3 rounded-lg space-y-1 col-span-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <Thermometer className="h-3.5 w-3.5" />
                        <span>温度 / 露点 & 雾风险</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">Spread: {tempSpread}°C</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <p className="font-mono text-sm font-semibold text-white">
                        T: {metar.temp}°C / DP: {metar.dewp}°C
                      </p>
                      {showFogRisk ? (
                        <span className="text-[10px] bg-amber-950/40 text-amber-400 border border-amber-800/40 px-2 py-0.5 rounded font-medium flex items-center gap-1">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          露点差小 易发辐射雾
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-400 font-medium">湿度正常</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Cloud layers display */}
                <div className="space-y-1.5 bg-slate-900/30 p-3 rounded-lg border border-slate-900">
                  <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    云层分布 (Cloud Layers)
                  </span>
                  {metar.clouds && metar.clouds.length > 0 ? (
                    <div className="space-y-1">
                      {metar.clouds.map((cloud, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs font-mono py-1 border-b border-slate-900 last:border-0">
                          <span className="text-slate-300">{decodeCloudCover(cloud.cover)}</span>
                          <span className="text-sky-400 font-semibold">{cloud.base ? `${cloud.base} 英尺 (AGL)` : "地表/高度未知"}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">无明显云底/晴空状态 (CLR/SKC)</p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: Raw coded text blocks */}
            {activeTab === "raw" && (
              <div className="space-y-4 animate-fadeIn">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-slate-400">METAR (实时气象报文)</span>
                    <button
                      onClick={() => onCopy(metar.rawOb, `${icao}-metar`)}
                      className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-sky-400 transition-colors cursor-pointer"
                      title="复制 METAR"
                    >
                      {copiedIcao === `${icao}-metar` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <pre className="font-mono text-xs text-sky-300 bg-slate-900 p-3 rounded-lg border border-slate-800 whitespace-pre-wrap leading-relaxed select-all">
                    {metar.rawOb}
                  </pre>
                  {metar.obsTime && (
                    <span className="text-[10px] text-slate-500 block">
                      观测时间 (Obs UTC): {new Date(metar.obsTime).toLocaleString()}
                    </span>
                  )}
                </div>

                {taf ? (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-semibold text-slate-400">TAF (终端区域天气预报)</span>
                      <button
                        onClick={() => onCopy(taf.rawTaf, `${icao}-taf`)}
                        className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-sky-400 transition-colors cursor-pointer"
                        title="复制 TAF"
                      >
                        {copiedIcao === `${icao}-taf` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <pre className="font-mono text-xs text-amber-300 bg-slate-900 p-3 rounded-lg border border-slate-800 whitespace-pre-wrap leading-relaxed select-all">
                      {taf.rawTaf}
                    </pre>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic mt-2">暂无对应的 TAF 预报报文数据。</p>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center text-slate-500 space-y-2">
            <Plane className="h-8 w-8 text-slate-700 animate-pulse mx-auto" />
            <p className="text-xs font-semibold">未加载气象信息</p>
            <p className="text-[10px] max-w-xs mx-auto text-slate-600 leading-normal">
              未检测到此机场的气象缓存。您可以点击上方【🖊️ 手动录入】来自行录入/自定义天气。或在左侧输入后点击【查询实时机场气象】。
            </p>
          </div>
        )}
      </div>

      {/* Alternate check reminder footer inside the Destination Panel */}
      {alternateCheck && alternateCheck.required && (
        <div className="bg-amber-950/20 px-4 py-2 border-t border-amber-900/40 flex items-center gap-2 text-xs text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate leading-none">【1-2-3备降规则触发】：到达天气不佳，必须添加备降机场。</span>
        </div>
      )}
    </div>
  );
}
