import type { PresentationDefinition } from "@ainative/core";
import { valueAt, type WidgetState } from "./bridge.js";

export function Widget({
  content,
  presentation,
  state = "ready",
}: {
  content: unknown;
  presentation?: PresentationDefinition;
  state?: WidgetState;
}) {
  if (state === "loading") return <p role="status">Loading forecast…</p>;
  if (state === "error")
    return <p role="alert">The forecast could not be displayed.</p>;
  if (
    presentation === undefined ||
    content === null ||
    typeof content !== "object"
  )
    return <p role="status">No displayable forecast data is available.</p>;
  if (presentation.kind === "summary")
    return (
      <dl>
        {presentation.mapping.fields.map((field) => (
          <div key={field.label}>
            <dt>{field.label}</dt>
            <dd>{String(valueAt(content, field.path) ?? "Unavailable")}</dd>
          </div>
        ))}
      </dl>
    );
  if (presentation.kind === "table") {
    const rows = valueAt(content, presentation.mapping.rows);
    if (!Array.isArray(rows) || rows.length === 0)
      return <p role="status">No forecast rows are available.</p>;
    return (
      <div tabIndex={0}>
        <table>
          <caption>Forecast data</caption>
          <thead>
            <tr>
              {presentation.mapping.columns.map((column) => (
                <th key={column.label} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {presentation.mapping.columns.map((column) => (
                  <td key={column.label}>
                    {String(valueAt(row, column.path) ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const x = valueAt(content, presentation.mapping.x);
  if (!Array.isArray(x) || x.length === 0)
    return <p role="status">No chart data is available.</p>;
  return (
    <section aria-label="Forecast chart" tabIndex={0}>
      <h2>Forecast chart</h2>
      <ul>
        {x.map((label, index) => (
          <li key={index} tabIndex={0}>
            {String(label)}
            {presentation.mapping.series
              .map(
                (series) =>
                  `, ${series.label}: ${String(valueAt(content, [...series.path, index]) ?? "—")}`,
              )
              .join("")}
          </li>
        ))}
      </ul>
    </section>
  );
}
