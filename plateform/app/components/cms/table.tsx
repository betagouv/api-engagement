import { Link } from "react-router";

type Column = { label: string; icon: string | null };
type Row = { label: string; sublabel: string | null; url: string | null; icon: string | null; cells: string };

// Tableau comparatif du CMS : une ligne par élément (libellé, icône DSFR, lien facultatif), une cellule par ligne de
// texte de `cells`, dans l'ordre des colonnes. Une ligne sur deux est teintée ; défile horizontalement sur mobile.
export default function Table({ caption, columns, rows }: { caption: string; columns: Column[]; rows: Row[] }) {
  return (
    <section className="fr-container">
      <div className="overflow-x-auto rounded">
        <table className="w-full min-w-200 border-collapse text-left">
          <caption className="fr-sr-only">{caption}</caption>
          <thead className="bg-blue-france-975">
            <tr>
              <td className="w-48 md:w-60" />
              {columns.map((column) => (
                <th key={column.label} scope="col" className="px-6 py-3 text-sm leading-6 font-medium whitespace-nowrap text-mention-grey">
                  <span className="flex items-center gap-1">
                    {column.icon && <span className={`fr-icon-${column.icon} fr-icon--sm text-blue-france-main-525`} aria-hidden="true" />}
                    {column.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.label} className={index % 2 === 1 ? "bg-[var(--background-contrast-info)]" : undefined}>
                <th scope="row" className="px-6 py-3 align-top text-sm leading-6 font-bold text-blue-france-sun">
                  <span className="flex items-start gap-1">
                    {row.icon && <span className={`fr-icon-${row.icon} text-blue-france-main-525`} aria-hidden="true" />}
                    <span>
                      {row.url ? (
                        <Link to={row.url} className="text-blue-france-sun underline">
                          {row.label}
                        </Link>
                      ) : (
                        row.label
                      )}
                      {row.sublabel && <span className="block text-xs leading-5">{row.sublabel}</span>}
                    </span>
                  </span>
                </th>
                {row.cells.split("\n").map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-6 pt-3 pb-6 align-top md:pb-10 text-xs leading-5 text-default-grey dark:text-title-grey">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
