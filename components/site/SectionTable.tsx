import { renderCopy } from "./Prose";
import type { PageTable } from "../../lib/content";

// The structured fact tables the approved copy carries (the styles
// comparison, the Free vs Pro facts, the beginner guide's worked records,
// the format tables on the guide pages). The words are the copy's and
// render as they are; the renderer adds the record keys and statuses the
// checks read deterministically, and states the table's checked date once
// beside it when the copy carries one.
export function SectionTable({ table }: { table?: PageTable | null }) {
  if (!table?.rows?.length) return null;
  return (
    <figure className="section-table-wrap">
      <div className="ss-scroll">
        <table className="copy-table section-table">
          {table.caption ? (
            <caption className="section-table-caption">{table.caption}</caption>
          ) : null}
          <thead>
            <tr>
              {table.columns.map((col, i) => (
                <th key={i} scope="col">
                  {renderCopy(col)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr
                key={ri}
                data-record-key={row.recordKey ?? undefined}
                data-status={row.status ?? undefined}
              >
                {row.cells.map((cell, ci) => (
                  <td key={ci} data-label={table.columns[ci]?.replace(/\*/g, "")}>
                    {renderCopy(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <figcaption className="table-checked">
          Checked{" "}
          <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </figcaption>
      ) : null}
    </figure>
  );
}
