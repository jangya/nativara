const baseUrl = new URL(
  process.env.NATIVARA_BASE_URL ?? "https://nativara.up.railway.app",
);

if (baseUrl.protocol !== "https:") {
  throw new Error("NATIVARA_BASE_URL must use HTTPS.");
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`Hosted request failed with HTTP ${response.status}.`);
  }
  return response.json();
}

const dashboard = await requestJson(new URL("/api/dashboard", baseUrl));
const deployment = dashboard.deployments?.[0];
if (
  !deployment ||
  typeof deployment.deploymentId !== "string" ||
  deployment.enabledToolCount < 1
) {
  throw new Error("The hosted dashboard has no published MCP deployment.");
}

const endpoint = new URL(`/mcp/${deployment.deploymentId}`, baseUrl);
const rpc = (method, params) =>
  requestJson(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: method, method, ...(params === undefined ? {} : { params }) }),
  });

const tools = await rpc("tools/list");
if (!Array.isArray(tools.result?.tools) || tools.result.tools.length < 1) {
  throw new Error("The hosted MCP deployment exposes no tools.");
}

const resources = await rpc("resources/list");
if (
  !Array.isArray(resources.result?.resources) ||
  !resources.result.resources.some((resource) => resource.uri === "ui://nativara/weather.html")
) {
  throw new Error("The hosted MCP widget resource is unavailable.");
}

const weather = await rpc("tools/call", {
  name: "get_current_weather",
  arguments: { latitude: 28.6139, longitude: 77.209 },
});
if (weather.result?.structuredContent?.currentWeather === undefined) {
  throw new Error("The hosted weather tool returned no structured current-weather data.");
}

console.log(
  `Hosted verification passed: ${deployment.deploymentId} exposes ${tools.result.tools.length} tools and the weather widget.`,
);
