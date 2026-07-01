import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK lazily to avoid crashing if the API key is missing on startup
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY is not defined in the environment.");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey || "MOCK_KEY", // Fallback to avoid fatal crash during initialization
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// 1. Weather API Proxy Endpoint
app.get("/api/weather", async (req, res) => {
  const ids = req.query.ids as string;
  if (!ids) {
    res.status(400).json({ error: "Missing airport IDs parameter (e.g. ?ids=KLAX,KSFO)" });
    return;
  }

  // Clean IDs (uppercase and comma-separated)
  const cleanIds = ids
    .split(",")
    .map((id) => id.trim().toUpperCase())
    .filter((id) => id.length > 0)
    .join(",");

  if (!cleanIds) {
    res.status(400).json({ error: "Invalid airport IDs provided." });
    return;
  }

  try {
    console.log(`[Weather API] Fetching METAR and TAF for: ${cleanIds}`);

    // Fetch METAR and TAF in parallel from NOAA Aviation Weather Center
    // Using keyless, official REST APIs with JSON format
    const metarUrl = `https://aviationweather.gov/api/data/metar?ids=${cleanIds}&format=json`;
    const tafUrl = `https://aviationweather.gov/api/data/taf?ids=${cleanIds}&format=json`;

    const [metarRes, tafRes] = await Promise.all([
      fetch(metarUrl).catch((err) => {
        console.error("METAR fetch error:", err);
        return null;
      }),
      fetch(tafUrl).catch((err) => {
        console.error("TAF fetch error:", err);
        return null;
      }),
    ]);

    let metarData = [];
    let tafData = [];

    if (metarRes && metarRes.ok) {
      try {
        metarData = await metarRes.json();
      } catch (e) {
        console.warn("Could not parse METAR JSON response, attempting raw fallback text");
        const text = await metarRes.text();
        metarData = [{ rawOb: text, icaoId: cleanIds }];
      }
    } else if (metarRes) {
      console.warn(`METAR response failed with status ${metarRes.status}`);
    }

    if (tafRes && tafRes.ok) {
      try {
        const json = await tafRes.json();
        const tafList = Array.isArray(json) ? json : [json];
        tafData = tafList.map((t: any) => {
          if (t && typeof t === "object") {
            return {
              ...t,
              rawTaf: t.rawTaf || t.rawTAF || "",
              validFrom: t.validFrom || (t.validTimeFrom ? new Date(t.validTimeFrom * 1000).toISOString() : undefined),
              validTo: t.validTo || (t.validTimeTo ? new Date(t.validTimeTo * 1000).toISOString() : undefined),
            };
          }
          return t;
        });
      } catch (e) {
        console.warn("Could not parse TAF JSON response, attempting raw fallback text");
        const text = await tafRes.text();
        tafData = [{ rawTaf: text, icaoId: cleanIds }];
      }
    } else if (tafRes) {
      console.warn(`TAF response failed with status ${tafRes.status}`);
    }

    res.json({
      metar: Array.isArray(metarData) ? metarData : [metarData],
      taf: Array.isArray(tafData) ? tafData : [tafData],
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Error proxying weather data:", error);
    res.status(500).json({
      error: "Failed to fetch weather data from NOAA Aviation Weather Center.",
      details: error.message,
    });
  }
});

// 2. Flight Weather Analysis & Briefing Endpoint powered by Gemini
app.post("/api/briefing", async (req, res) => {
  const { departure, destination, alternates, rules, metar, taf } = req.body;

  if (!departure || !destination) {
    res.status(400).json({ error: "Departure and Destination airport codes are required." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const ai = getAiClient();

    const prompt = `
You are an expert aviation meteorologist and experienced flight dispatcher.
Analyze the following aviation weather data for a planned flight and generate a professional, structured Pre-Flight Briefing in Chinese.

FLIGHT DETAILS:
- Departure Airport (起飞机场): ${departure.icao}
- Destination Airport (目的地机场): ${destination.icao}
- Alternate Airport(s) (备降机场): ${alternates || "None"}
- Flight Rules (飞行规则): ${rules || "VFR (Visual Flight Rules)"}

METAR DATA RECEIVED:
${JSON.stringify(metar, null, 2)}

TAF DATA RECEIVED:
${JSON.stringify(taf, null, 2)}

YOUR BRIEFING INSTRUCTIONS:
1. Decode and summarize the CURRENT weather at departure, destination, and alternate airports. Point out the Flight Category (VFR / MVFR / IFR / LIFR) and check if it fits the pilot's requested rules (${rules}).
2. Check the wind direction and speed at each airport.
3. Evaluate weather hazards at these sites: Check for low visibility, low ceilings, gusty winds, wind shear, thunderstorms, mist/fog (especially check the temperature-dew point spread), or freezing conditions.
4. Review Destination and Alternate TAF trends: What is the weather forecast around the ETA? Is there any TEMPO (temporary change) or PROB (probability) of poor weather?
5. Final dispatcher recommendation: Give a clear, constructive safety decision (e.g., "Go" with specific cautions, "No-Go" due to X hazard, or "Alternative routing required"). Specifically comment on whether the selected Alternate Airports have suitable weather to serve as safe alternates. Keep it highly objective, calm, professional, and practical for pilots.

Return the response in JSON format matching this schema:
{
  "summary": "Brief 1-2 sentence overall summary of the flight conditions",
  "departureAnalysis": "Detailed paragraph analyzing departure airport conditions, wind, and flight rule suitability",
  "destinationAnalysis": "Detailed paragraph analyzing destination airport conditions, forecast trends (TAF), and suitability around ETA",
  "alternateAnalysis": "Detailed analysis of each requested alternate airport, evaluating if they are legally/safely usable based on their current/forecast weather",
  "hazards": ["Bullet point of specific hazards discovered (e.g., Wind shear, foggy dewpoint, IFR conditions, gusty winds)"],
  "recommendation": "Go/No-Go/Caution level as a single word ('GO', 'NO-GO', 'CAUTION')",
  "dispatcherNotes": "A beautiful, concluding paragraph with practical advice, alternates suggestion, and pre-flight checklist focuses"
}
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            summary: { type: "STRING" },
            departureAnalysis: { type: "STRING" },
            destinationAnalysis: { type: "STRING" },
            alternateAnalysis: { type: "STRING" },
            hazards: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
            recommendation: { type: "STRING" },
            dispatcherNotes: { type: "STRING" },
          },
          required: ["summary", "departureAnalysis", "destinationAnalysis", "alternateAnalysis", "hazards", "recommendation", "dispatcherNotes"],
        },
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from Gemini model.");
    }

    res.json(JSON.parse(responseText.trim()));
  } catch (error: any) {
    console.error("Error generating Gemini briefing:", error);
    res.status(500).json({
      error: "Failed to generate AI flight briefing.",
      details: error.message,
    });
  }
});

// 3. Vite Server / Production Asset Serving Setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("[Server] Vite dev middleware loaded.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("[Server] Production static files middleware loaded.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Flight Prep Weather Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
