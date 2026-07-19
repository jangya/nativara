import { App } from "@modelcontextprotocol/ext-apps";

type JsonObject = Record<string, unknown>;
const root = document.querySelector<HTMLElement>("#root");

function object(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

function text(value: unknown): string {
  return value === undefined || value === null ? "—" : String(value);
}
function condition(code: unknown): { icon: string; label: string; tone: string } {
  if (Number(code) === 0)
    return { icon: "☀", label: "Clear skies", tone: "sunny" };
  if (Number(code) < 4)
    return { icon: "⛅", label: "Partly cloudy", tone: "partly" };
  if (Number(code) < 60)
    return { icon: "☁", label: "Overcast", tone: "cloudy" };
  if (Number(code) < 80)
    return { icon: "☂", label: "Rain showers", tone: "rainy" };
  if (Number.isFinite(Number(code)))
    return { icon: "❄", label: "Snow showers", tone: "snowy" };
  return { icon: "◌", label: "Conditions unavailable", tone: "neutral" };
}
function location(data: JsonObject): string {
  return data.latitude !== undefined && data.longitude !== undefined
    ? `${text(data.latitude)}, ${text(data.longitude)}`
    : "Location unavailable";
}

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  content?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = content ?? "";
  if (className !== undefined) element.className = className;
  return element;
}

function currentWeather(data: JsonObject, current: JsonObject): HTMLElement {
  const summary = condition(current.weathercode);
  const section = node("section", undefined, `weather hero ${summary.tone}`);
  section.setAttribute("aria-label", "Current conditions");
  const heading = node("div", undefined, "weather-heading");
  const locationCopy = node("div", undefined, "location-copy");
  locationCopy.append(
    node("span", "CURRENT CONDITIONS", "eyebrow"),
    node("strong", location(data)),
  );
  heading.append(locationCopy, node("span", current.time === undefined ? "Live forecast" : text(current.time), "observed-at"));
  const body = node("div", undefined, "weather-body");
  const temperature = node("div", undefined, "temperature-block");
  temperature.append(node("span", text(current.temperature), "temperature"), node("span", "°", "degree"));
  const summaryCopy = node("div", undefined, "condition-copy");
  summaryCopy.append(node("span", summary.icon, "weather-icon"), node("strong", summary.label), node("span", "Open-Meteo current observation"));
  body.append(temperature, summaryCopy);
  const metrics = node("div", undefined, "metric-grid");
  const wind = node("div", undefined, "metric");
  wind.append(node("span", "WIND"), node("strong", text(current.windspeed)), node("small", "Reported speed"));
  const feels = node("div", undefined, "metric");
  feels.append(node("span", "FEELS LIKE"), node("strong", current.apparent_temperature === undefined ? "—" : text(current.apparent_temperature)), node("small", current.apparent_temperature === undefined ? "Not supplied" : "Reported value"));
  metrics.append(wind, feels);
  section.append(heading, body, metrics);
  return section;
}

function dailyForecast(data: JsonObject, daily: JsonObject): HTMLElement {
  const section = node("section", undefined, "weather");
  const days = node("div", undefined, "days");
  days.setAttribute("role", "list");
  const times = Array.isArray(daily.time) ? daily.time : [];
  times.forEach((day, index) => {
    const card = node("article", undefined, "card day");
    card.setAttribute("role", "listitem");
    card.append(
      node("strong", text(day)),
      node(
        "div",
        condition(
          Array.isArray(daily.weather_code)
            ? daily.weather_code[index]
            : undefined,
        ).label,
      ),
      node(
        "span",
        `${text(Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[index] : undefined)}° – ${text(Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[index] : undefined)}°`,
        "muted",
      ),
    );
    days.append(card);
  });
  section.append(node("strong", location(data)), days);
  return section;
}

function hourlyForecast(data: JsonObject, hourly: JsonObject): HTMLElement {
  const section = node("section", undefined, "weather");
  const table = document.createElement("table");
  table.className = "table";
  table.append(node("caption", "Hourly forecast"));
  const head = document.createElement("thead");
  const header = document.createElement("tr");
  ["Time", "Temp", "Rain", "Wind"].forEach((label) => {
    const cell = node("th", label);
    cell.scope = "col";
    header.append(cell);
  });
  head.append(header);
  table.append(head);
  const body = document.createElement("tbody");
  const times = Array.isArray(hourly.time) ? hourly.time : [];
  times.slice(0, 24).forEach((time, index) => {
    const row = document.createElement("tr");
    [
      time,
      Array.isArray(hourly.temperature_2m)
        ? hourly.temperature_2m[index]
        : undefined,
      Array.isArray(hourly.precipitation)
        ? hourly.precipitation[index]
        : undefined,
      Array.isArray(hourly.wind_speed_10m)
        ? hourly.wind_speed_10m[index]
        : undefined,
    ].forEach((value) => row.append(node("td", text(value))));
    body.append(row);
  });
  table.append(body);
  section.append(node("strong", location(data)), table);
  return section;
}

function render(value: unknown): void {
  if (root === null) return;
  const data = object(value);
  if (data === undefined) {
    root.textContent = "No displayable weather data is available.";
    return;
  }
  const current = object(data.currentWeather);
  const daily = object(data.daily);
  const hourly = object(data.hourly);
  root.replaceChildren(
    current === undefined
      ? daily === undefined
        ? hourly === undefined
          ? document.createTextNode("No displayable weather data is available.")
          : hourlyForecast(data, hourly)
        : dailyForecast(data, daily)
      : currentWeather(data, current),
  );
}

const app = new App({ name: "Nativara weather", version: "1" });
app.ontoolresult = (result) => render(result.structuredContent);
void app.connect();
