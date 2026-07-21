"use client";
import { useEffect, useState } from "react";
import styles from "./page.module.css";

type Tool = {
  id: string;
  title: string;
  availability: "enabled" | "disabled";
  disabledReason?: string;
  safety: { rationale: string; readOnly: boolean; destructive: boolean };
};
type Review = {
  interfaceId: string;
  revision: number;
  status: string;
  definition: { tools: Tool[] };
};
type Dashboard = {
  deploymentCount: number;
  publishedMcpServers: number;
  activeMcpCalls: number;
  deployments: Array<{
    deploymentId: string;
    createdAt: string;
    enabledToolCount: number;
  }>;
};

const sampleOpenApi = `openapi: 3.0.0
info:
  title: Open-Meteo APIs
  description: 'Open-Meteo offers free weather forecast APIs for open-source developers and non-commercial use. No API key is required.'
  version: '1.0'
  contact:
    name: Open-Meteo
    url: https://open-meteo.com
    email: info@open-meteo.com
  license:
    name: Attribution 4.0 International (CC BY 4.0)
    url: https://creativecommons.org/licenses/by/4.0/
  termsOfService: https://open-meteo.com/en/features#terms
paths:
  /v1/forecast:
    servers:
      - url: https://api.open-meteo.com
    get:
      tags:
      - Weather Forecast APIs
      summary: 7 day weather forecast for coordinates
      description: 7 day weather variables in hourly and daily resolution for given WGS84 latitude and longitude coordinates. Available worldwide.
      parameters:
      - name: hourly
        in: query
        explode: false
        schema:
          type: array
          items:
            type: string
            enum:
            - temperature_2m
            - relative_humidity_2m
            - dew_point_2m
            - apparent_temperature
            - pressure_msl
            - cloud_cover
            - cloud_cover_low
            - cloud_cover_mid
            - cloud_cover_high
            - wind_speed_10m
            - wind_speed_80m
            - wind_speed_120m
            - wind_speed_180m
            - wind_direction_10m
            - wind_direction_80m
            - wind_direction_120m
            - wind_direction_180m
            - wind_gusts_10m
            - shortwave_radiation
            - direct_radiation
            - direct_normal_irradiance
            - diffuse_radiation
            - vapour_pressure_deficit
            - evapotranspiration
            - precipitation
            - weather_code
            - snow_height
            - freezing_level_height
            - soil_temperature_0cm
            - soil_temperature_6cm
            - soil_temperature_18cm
            - soil_temperature_54cm
            - soil_moisture_0_1cm
            - soil_moisture_1_3cm
            - soil_moisture_3_9cm
            - soil_moisture_9_27cm
            - soil_moisture_27_81cm
      - name: daily
        in: query
        schema:
          type: array
          items:
            type: string
            enum:
            - temperature_2m_max
            - temperature_2m_min
            - apparent_temperature_max
            - apparent_temperature_min
            - precipitation_sum
            - precipitation_hours
            - weather_code
            - sunrise
            - sunset
            - wind_speed_10m_max
            - wind_gusts_10m_max
            - wind_direction_10m_dominant
            - shortwave_radiation_sum
            - uv_index_max
            - uv_index_clear_sky_max
            - et0_fao_evapotranspiration
      - name: latitude
        in: query
        required: true
        description: "WGS84 coordinate"
        schema:
          type: number
          format: float
      - name: longitude
        in: query
        required: true
        description: "WGS84 coordinate"
        schema:
          type: number
          format: float
      - name: current_weather
        in: query
        schema:
          type: boolean
      - name: temperature_unit
        in: query
        schema:
          type: string
          default: celsius
          enum:
          - celsius
          - fahrenheit
      - name: wind_speed_unit
        in: query
        schema:
          type: string
          default: kmh
          enum:
          - kmh
          - ms
          - mph
          - kn
      - name: timeformat
        in: query
        description: If format \`unixtime\` is selected, all time values are returned in UNIX epoch time in seconds. Please not that all time is then in GMT+0! For daily values with unix timestamp, please apply \`utc_offset_seconds\` again to get the correct date.
        schema:
          type: string
          default: iso8601
          enum:
          - iso8601
          - unixtime
      - name: timezone
        in: query
        description: If \`timezone\` is set, all timestamps are returned as local-time and data is returned starting at 0:00 local-time. Any time zone name from the [time zone database](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) is supported.
        schema:
          type: string
      - name: past_days
        in: query
        description: If \`past_days\` is set, yesterdays or the day before yesterdays data are also returned.
        schema:
          type: integer
          enum:
          - 1
          - 2
      responses:
        200:
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  latitude:
                    type: number
                    example: 52.52
                    description: WGS84 of the center of the weather grid-cell which was used to generate this forecast. This coordinate might be up to 5 km away.
                  longitude:
                    type: number
                    example: 13.419.52
                    description: WGS84 of the center of the weather grid-cell which was used to generate this forecast. This coordinate might be up to 5 km away.
                  elevation:
                    type: number
                    example: 44.812
                    description: The elevation in meters of the selected weather grid-cell. In mountain terrain it might differ from the location you would expect.
                  generationtime_ms:
                    type: number
                    example: 2.2119
                    description: Generation time of the weather forecast in milli seconds. This is mainly used for performance monitoring and improvements.
                  utc_offset_seconds:
                    type: integer
                    example: 3600
                    description: Applied timezone offset from the &timezone= parameter.
                  hourly:
                    type: HourlyResponse
                    description: For each selected weather variable, data will be returned as a floating point array. Additionally a \`time\` array will be returned with ISO8601 timestamps.
                  hourly_units:
                    type: object
                    additionalProperties:
                      type: string
                    description: For each selected weather variable, the unit will be listed here.
                  daily:
                    type: DailyResponse
                    description: For each selected daily weather variable, data will be returned as a floating point array. Additionally a \`time\` array will be returned with ISO8601 timestamps.
                  daily_units:
                    type: object
                    additionalProperties:
                      type: string
                    description: For each selected daily weather variable, the unit will be listed here.
                  current_weather:
                    type: CurrentWeather
                    description: "Current weather conditions with the attributes: time, temperature, wind_speed, wind_direction and weather_code"
        400:
          description: Bad Request
          content:
            application/json:
              schema:
                type: object
                properties:
                  error:
                    type: boolean
                    description: Always set true for errors
                  reason:
                    type: string
                    description: Description of the error
                    example: "Latitude must be in range of -90 to 90°. Given: 300"
components:
  schemas:
    HourlyResponse:
      type: object
      required:
        - time
      properties:
        time:
          type: array
          items:
            type: string
        temperature_2m:
          type: array
          items:
            type: float
        relative_humidity_2m:
          type: array
          items:
            type: float
        dew_point_2m:
          type: array
          items:
            type: float
        apparent_temperature:
          type: array
          items:
            type: float
        pressure_msl:
          type: array
          items:
            type: float
        cloud_cover:
          type: array
          items:
            type: float
        cloud_cover_low:
          type: array
          items:
            type: float
        cloud_cover_mid:
          type: array
          items:
            type: float
        cloud_cover_high:
          type: array
          items:
            type: float
        wind_speed_10m:
          type: array
          items:
            type: float
        wind_speed_80m:
          type: array
          items:
            type: float
        wind_speed_120m:
          type: array
          items:
            type: float
        wind_speed_180m:
          type: array
          items:
            type: float
        wind_direction_10m:
          type: array
          items:
            type: float
        wind_direction_80m:
          type: array
          items:
            type: float
        wind_direction_120m:
          type: array
          items:
            type: float
        wind_direction_180m:
          type: array
          items:
            type: float
        wind_gusts_10m:
          type: array
          items:
            type: float
        shortwave_radiation:
          type: array
          items:
            type: float
        direct_radiation:
          type: array
          items:
            type: float
        direct_normal_irradiance:
          type: array
          items:
            type: float
        diffuse_radiation:
          type: array
          items:
            type: float
        vapour_pressure_deficit:
          type: array
          items:
            type: float
        evapotranspiration:
          type: array
          items:
            type: float
        precipitation:
          type: array
          items:
            type: float
        weather_code:
          type: array
          items:
            type: float
        snow_height:
          type: array
          items:
            type: float
        freezing_level_height:
          type: array
          items:
            type: float
        soil_temperature_0cm:
          type: array
          items:
            type: float
        soil_temperature_6cm:
          type: array
          items:
            type: float
        soil_temperature_18cm:
          type: array
          items:
            type: float
        soil_temperature_54cm:
          type: array
          items:
            type: float
        soil_moisture_0_1cm:
          type: array
          items:
            type: float
        soil_moisture_1_3cm:
          type: array
          items:
            type: float
        soil_moisture_3_9cm:
          type: array
          items:
            type: float
        soil_moisture_9_27cm:
          type: array
          items:
            type: float
        soil_moisture_27_81cm:
          type: array
          items:
            type: float
    DailyResponse:
      type: object
      properties:
        time:
          type: array
          items:
            type: string
        temperature_2m_max:
          type: array
          items:
            type: float
        temperature_2m_min:
          type: array
          items:
            type: float
        apparent_temperature_max:
          type: array
          items:
            type: float
        apparent_temperature_min:
          type: array
          items:
            type: float
        precipitation_sum:
          type: array
          items:
            type: float
        precipitation_hours:
          type: array
          items:
            type: float
        weather_code:
          type: array
          items:
            type: float
        sunrise:
          type: array
          items:
            type: float
        sunset:
          type: array
          items:
            type: float
        wind_speed_10m_max:
          type: array
          items:
            type: float
        wind_gusts_10m_max:
          type: array
          items:
            type: float
        wind_direction_10m_dominant:
          type: array
          items:
            type: float
        shortwave_radiation_sum:
          type: array
          items:
            type: float
        uv_index_max:
          type: array
          items:
            type: float
        uv_index_clear_sky_max:
          type: array
          items:
            type: float
        et0_fao_evapotranspiration:
          type: array
          items:
            type: float
      required:
        - time
    CurrentWeather:
      type: object
      properties:
        time:
          type: string
        temperature:
          type: float
        windspeed:
          type: float
        winddirection:
          type: float
        weathercode:
          type: int
      required:
        - time
        - temperature
        - windspeed
        - winddirection
        - weathercode`;

export default function Page() {
  const [source, setSource] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [message, setMessage] = useState("");
  const [deployment, setDeployment] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [isOutputPreviewOpen, setIsOutputPreviewOpen] = useState(false);

  async function refreshDashboard() {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.ok) setDashboard((await response.json()) as Dashboard);
    } catch {
      // The authoring workflow remains available if operations data is unavailable.
    }
  }

  useEffect(() => {
    void refreshDashboard();
  }, []);
  async function analyse() {
    setBusy(true);
    setMessage("");
    try {
      const ingested = await fetch("/api/sources", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source }),
      });
      if (!ingested.ok) throw new Error("The specification could not be read.");
      const sourceRecord = (await ingested.json()) as { id: string };
      const analysed = await fetch("/api/interfaces", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceId: sourceRecord.id }),
      });
      if (!analysed.ok) throw new Error("Analysis could not be completed.");
      setReview((await analysed.json()) as Review);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Analysis could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    if (review === null) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/interfaces/${review.interfaceId}/publish`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ revision: review.revision }),
        },
      );
      if (!response.ok) throw new Error("Publishing failed.");
      const published = (await response.json()) as { deploymentId: string };
      setDeployment(`${window.location.origin}/mcp/${published.deploymentId}`);
      await refreshDashboard();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Publishing failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Main navigation">
        <a className={styles.brand} href="#top">
          <span aria-hidden="true">N</span> nativara
        </a>
        <div>
          <a href="#how-it-works">How it works</a>
          <a href="#author-title">Workspace</a>
          <a className={styles.navAction} href="#author-title">
            Open workspace
          </a>
        </div>
      </nav>
      <section className={styles.hero} id="top">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Interface inspection desk</p>
          <h1>
            Bring your existing system. <em>Make it AI-native.</em>
          </h1>
          <p>
            Review an OpenAPI contract, publish safe read-only tools, and give
            compatible AI clients a visual interface—not just JSON.
          </p>
          <div className={styles.heroActions}>
            <a className={styles.heroPrimary} href="#author-title">
              Inspect a specification <span aria-hidden="true">→</span>
            </a>
            <a className={styles.heroSecondary} href="#how-it-works">
              See the workflow
            </a>
          </div>
        </div>
        <figure className={styles.outputExample}>
          <button type="button" className={styles.outputPreviewButton} onClick={() => setIsOutputPreviewOpen(true)} aria-label="Open the weather output example in a larger view"><img src="/weather-output-example.png" alt="Example Nativara weather result rendered in an AI client" /></button>
          <figcaption>
            Structured data, rendered as a usable interface. Select to enlarge.
          </figcaption>
        </figure>
      </section>
      {isOutputPreviewOpen && <div className={styles.previewOverlay} role="dialog" aria-modal="true" aria-label="Expanded weather output example"><div className={styles.previewDialog}><button type="button" className={styles.closePreview} onClick={() => setIsOutputPreviewOpen(false)}>Close preview <span aria-hidden="true">×</span></button><img src="/weather-output-example.png" alt="Example Nativara weather result rendered in an AI client" /></div></div>}
      <section className={styles.briefing} aria-labelledby="briefing-title">
        <div className={styles.briefingHead}>
          <p className={styles.eyebrow}>What Nativara changes</p>
          <h2 id="briefing-title">
            From API contract to a reviewed, visual MCP interface.
          </h2>
          <p>
            Instead of a bespoke connector and a prompt that hopes for the right
            endpoint, Nativara validates what can be exposed before an agent
            ever calls it.
          </p>
        </div>
        <div className={styles.comparison}>
          <article>
            <p className={styles.cardLabel}>Without Nativara</p>
            <ol>
              <li>Build a connector for each API</li>
              <li>Hand-craft prompts and tool definitions</li>
              <li>Trust the agent with raw endpoints</li>
            </ol>
          </article>
          <article>
            <p className={styles.cardLabel}>With Nativara</p>
            <ol>
              <li>Specify an OpenAPI 3.x contract</li>
              <li>Review grounded tool proposals</li>
              <li>Publish an immutable, read-only MCP endpoint</li>
            </ol>
          </article>
        </div>
        <div className={styles.briefGrid}>
          <article>
            <p className={styles.cardLabel}>The workflow</p>
            <ol className={styles.numbered}>
              <li>
                <b>Specify</b>
                <span>Paste or load the bundled OpenAPI sample.</span>
              </li>
              <li>
                <b>Analyse</b>
                <span>Normalize operations and propose tools with the deterministic Open-Meteo template.</span>
              </li>
              <li>
                <b>Review</b>
                <span>Inspect safety and disabled operations.</span>
              </li>
              <li>
                <b>Publish</b>
                <span>Create a versioned Streamable HTTP endpoint.</span>
              </li>
              <li>
                <b>Connect</b>
                <span>Use it from a compatible MCP client.</span>
              </li>
            </ol>
          </article>
          <article>
            <p className={styles.cardLabel}>The safety bar</p>
            <ul className={styles.guarantees}>
              <li>
                <b>Validated bindings</b>
                <span>Invented operations and parameters are rejected.</span>
              </li>
              <li>
                <b>Read-only by default</b>
                <span>Writes and destructive operations remain disabled.</span>
              </li>
              <li>
                <b>No runtime code generation</b>
                <span>Published tools map to reviewed operations.</span>
              </li>
            </ul>
          </article>
          <article>
            <p className={styles.cardLabel}>Future scope</p>
            <ul className={styles.guarantees}>
              <li>
                <b>LLM-assisted analysis</b>
                <span>Propose tools for arbitrary APIs through structured LLM output, then apply the same deterministic validation before publishing.</span>
              </li>
              <li>
                <b>Generated skills</b>
                <span>Plain-language guidance on tool sequencing, preferences, and caveats.</span>
              </li>
              <li>
                <b>More source formats</b>
                <span>Documentation, GraphQL, and database schemas.</span>
              </li>
              <li>
                <b>More protocol adapters</b>
                <span>One validated interface, beyond MCP.</span>
              </li>
              <li>
                <b>Reusable interface bundles</b>
                <span>Share reviewed toolsets across teams.</span>
              </li>
            </ul>
            <small>Roadmap items are not implemented in this demo.</small>
          </article>
        </div>
      </section>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>AI-native interface operations</p>
          <h1>Nativara</h1>
          <p>
            Turn a reviewed OpenAPI contract into a safe, visual MCP endpoint.
          </p>
        </div>
        <span className={styles.status}>
          <i />
          System ready
        </span>
      </header>

      <section
        className={styles.dashboard}
        id="how-it-works"
        aria-labelledby="operations-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Operations</p>
            <h2 id="operations-title">Published interface health</h2>
          </div>
          <button
            className={styles.quietButton}
            type="button"
            onClick={() => void refreshDashboard()}
          >
            Refresh
          </button>
        </div>
        <div className={styles.metrics}>
          <article>
            <span>Deployment IDs</span>
            <strong>{dashboard?.deploymentCount ?? "—"}</strong>
            <small>Stored in MongoDB</small>
          </article>
          <article>
            <span>Published MCP endpoints</span>
            <strong>{dashboard?.publishedMcpServers ?? "—"}</strong>
            <small>Ready for compatible clients</small>
          </article>
          <article>
            <span>Active MCP calls</span>
            <strong>{dashboard?.activeMcpCalls ?? "—"}</strong>
            <small>This application instance</small>
          </article>
        </div>
        {dashboard !== null && dashboard.deployments.length > 0 && (
          <div className={styles.deploymentList}>
            <h3>Recent deployments</h3>
            {dashboard.deployments.slice(0, 3).map((item) => (
              <div key={item.deploymentId}>
                <code>{item.deploymentId}</code>
                <span>
                  {item.enabledToolCount} enabled tools ·{" "}
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.workspace} aria-labelledby="author-title">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Author</p>
            <h2 id="author-title">Create an interface</h2>
          </div>
          <span className={styles.step}>
            {review === null
              ? "01 · Specify"
              : deployment === null
                ? "02 · Review"
                : "03 · Published"}
          </span>
        </div>
        <label htmlFor="source">OpenAPI 3.x document</label>
        <textarea
          id="source"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          rows={12}
          placeholder="Paste an OpenAPI 3.x document"
        />
        <div className={styles.actions}>
          <button
            className={styles.secondaryButton}
            type="button"
            onClick={() => setSource(sampleOpenApi)}
            disabled={busy}
          >
            Load Open-Meteo sample
          </button>
          <button
            className={styles.primaryButton}
            type="button"
            onClick={analyse}
            disabled={busy || source.trim() === ""}
          >
            {busy ? "Working…" : "Analyse specification"}
          </button>
        </div>
        {message && (
          <p className={styles.alert} role="alert">
            {message}
          </p>
        )}
      </section>

      {review && (
        <section className={styles.workspace} aria-labelledby="review-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>Review</p>
              <h2 id="review-title">Proposed MCP tools</h2>
            </div>
            <span className={styles.step}>
              {
                review.definition.tools.filter(
                  (tool) => tool.availability === "enabled",
                ).length
              }{" "}
              enabled
            </span>
          </div>
          <p className={styles.helper}>
            Deterministic Open-Meteo analysis only. Runtime LLM analysis is not
            enabled.
          </p>
          <ul className={styles.toolList}>
            {review.definition.tools.map((tool) => (
              <li key={tool.id}>
                <div>
                  <strong>{tool.title}</strong>
                  <p>{tool.disabledReason ?? tool.safety.rationale}</p>
                </div>
                <span data-state={tool.availability}>{tool.availability}</span>
              </li>
            ))}
          </ul>
          <button
            className={styles.primaryButton}
            type="button"
            onClick={publish}
            disabled={busy || review.status !== "REVIEW_READY"}
          >
            Publish read-only interface
          </button>
        </section>
      )}

      {deployment && (
        <section
          className={styles.connection}
          aria-labelledby="connection-title"
        >
          <p className={styles.eyebrow}>Connect</p>
          <h2 id="connection-title">Your MCP endpoint is live</h2>
          <p>
            Use this Streamable HTTP endpoint in ChatGPT, Inspector, or another
            compatible client.
          </p>
          <div>
            <input aria-label="MCP endpoint" readOnly value={deployment} />
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => navigator.clipboard.writeText(deployment)}
            >
              Copy endpoint
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
