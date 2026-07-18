import type { OperationCatalog } from "@ainative/openapi";

import { AnalyzerError } from "../errors.js";
import type {
  AnalysisProvider,
  ProposedTool,
  UntrustedInterfaceProposal,
} from "../provider.js";

export const OPEN_METEO_CATALOG_HASH =
  "5dfaa758fb1ddccf3943550ee348291e2f9abdc322d0b27ed0dbd2d50e29640b";

const operationKey = "GET /v1/forecast";
const publicForecastSafety = {
  readOnly: true,
  destructive: false,
  openWorld: true,
  sensitivity: "none",
  rationale: "Reads public forecast data without changing upstream state.",
} as const;

function input(parameterName: string, ...path: string[]) {
  return {
    parameterName,
    source: { kind: "input" as const, path },
  };
}

function literal(parameterName: string, value: boolean | string[]) {
  return {
    parameterName,
    source: { kind: "literal" as const, value },
  };
}

function projection(source: string, target = source) {
  return { sourcePath: [source], targetPath: [target] };
}

function singleTool(
  tool: Omit<ProposedTool, "execution" | "safety" | "availability"> & {
    parameterMappings: ReturnType<typeof input | typeof literal>[];
    responseFields: Array<string | readonly [source: string, target: string]>;
  },
): ProposedTool {
  const { parameterMappings, responseFields, ...definition } = tool;
  return {
    ...definition,
    execution: {
      kind: "single",
      operation: {
        operationKey,
        parameterMappings,
        responseProjection: responseFields.map((field) =>
          typeof field === "string" ? projection(field) : projection(...field),
        ),
      },
    },
    safety: publicForecastSafety,
    availability: "enabled",
  };
}

const currentWeather = singleTool({
  id: "current-weather",
  name: "get_current_weather",
  title: "Get current weather",
  description: "Get current weather conditions for one location.",
  parameterMappings: [
    input("latitude", "latitude"),
    input("longitude", "longitude"),
    literal("current_weather", true),
    input("temperature_unit", "temperatureUnit"),
    input("wind_speed_unit", "windSpeedUnit"),
  ],
  responseFields: [
    ["current_weather", "currentWeather"],
    "latitude",
    "longitude",
  ],
});

const dailyForecast = singleTool({
  id: "daily-forecast",
  name: "get_daily_forecast",
  title: "Get daily forecast",
  description: "Get a seven-day forecast with daily temperature and rain data.",
  parameterMappings: [
    input("latitude", "latitude"),
    input("longitude", "longitude"),
    literal("daily", [
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_sum",
      "weather_code",
    ]),
    input("timezone", "timezone"),
    input("temperature_unit", "temperatureUnit"),
  ],
  responseFields: ["daily", ["daily_units", "units"], "latitude", "longitude"],
});

const hourlyMappings = [
  input("latitude", "latitude"),
  input("longitude", "longitude"),
  literal("hourly", [
    "temperature_2m",
    "precipitation",
    "wind_speed_10m",
  ]),
  input("timezone", "timezone"),
  input("temperature_unit", "temperatureUnit"),
  input("wind_speed_unit", "windSpeedUnit"),
];

const hourlyForecast = singleTool({
  id: "hourly-forecast",
  name: "get_hourly_forecast",
  title: "Get hourly forecast",
  description: "Get hourly temperature, precipitation, and wind forecasts.",
  parameterMappings: hourlyMappings,
  responseFields: [
    "hourly",
    ["hourly_units", "units"],
    "latitude",
    "longitude",
  ],
});

const compareForecasts: ProposedTool = {
  id: "compare-forecasts",
  name: "compare_forecasts",
  title: "Compare forecasts",
  description: "Compare hourly forecasts for exactly two locations.",
  execution: {
    kind: "parallel",
    operations: ["first", "second"].map((location) => ({
      operationKey,
      parameterMappings: hourlyMappings.map((mapping) =>
        mapping.source.kind === "input" &&
        (mapping.parameterName === "latitude" ||
          mapping.parameterName === "longitude")
          ? input(mapping.parameterName, location, mapping.parameterName)
          : mapping,
      ),
      responseProjection: [
        projection("hourly"),
        projection("hourly_units", "units"),
        projection("latitude"),
        projection("longitude"),
      ],
    })),
    maxConcurrency: 2,
  },
  safety: {
    ...publicForecastSafety,
    rationale: "Runs two bounded public forecast reads without changing state.",
  },
  availability: "enabled",
};

const openMeteoProposal: UntrustedInterfaceProposal = {
  schemaVersion: "1",
  template: { id: "open-meteo", version: "1" },
  system: { id: "open-meteo-api", name: "Open-Meteo" },
  tools: [currentWeather, dailyForecast, hourlyForecast, compareForecasts],
  safetyPolicies: [
    {
      id: "read-only-publication",
      name: "Read-only publication",
      description: "Only non-destructive read-only tools may be enabled.",
      rules: [
        { kind: "require_read_only" },
        { kind: "forbid_destructive" },
        { kind: "forbid_sensitivity", sensitivity: "writes_sensitive" },
      ],
    },
  ],
};

export class TemplateAnalysisProvider implements AnalysisProvider {
  public async analyze(
    catalog: OperationCatalog,
  ): Promise<UntrustedInterfaceProposal> {
    if (catalog.catalogHash !== OPEN_METEO_CATALOG_HASH) {
      throw new AnalyzerError(
        "NO_ANALYSIS_TEMPLATE",
        "No analysis template supports this operation catalog.",
      );
    }
    return structuredClone(openMeteoProposal);
  }
}
