import { PoolClient } from "pg";

export interface BulkUpsertOptions {
  table: string;
  schema?: string;
  conflictColumns: string[];
  conflictWhere?: { column: string; isNull: boolean }[];
  updateIfNewerBy?: string;
}

const formatIdentifier = (identifier: string) => {
  return identifier
    .split(".")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => `"${part.replace(/"/g, '""')}"`)
    .join(".");
};

export interface SelectQueryOptions {
  table: string;
  schema?: string;
  cursorField: string;
  cursorIdField?: string;
  columns?: string[];
}

export const buildSelectQuery = (options: SelectQueryOptions) => {
  const tableName = options.schema ? `${formatIdentifier(options.schema)}.${formatIdentifier(options.table)}` : formatIdentifier(options.table);
  const cursorField = formatIdentifier(options.cursorField);
  const cursorIdField = options.cursorIdField ? formatIdentifier(options.cursorIdField) : undefined;
  const columns = options.columns && options.columns.length > 0 ? options.columns.map((column) => formatIdentifier(column)).join(", ") : "*";
  const orderByClause = cursorIdField ? `ORDER BY ${cursorField} ASC, ${cursorIdField} ASC` : `ORDER BY ${cursorField} ASC`;

  if (cursorIdField) {
    return `
      SELECT ${columns}
      FROM ${tableName}
      WHERE (
        $1::timestamp IS NULL
        OR (${cursorField}, ${cursorIdField}::text) > ($1::timestamp, $2::text)
      )
      ${orderByClause}
      LIMIT $3
    `;
  }

  return `
    SELECT ${columns}
    FROM ${tableName}
    WHERE ($1::timestamp IS NULL OR ${cursorField} > $1::timestamp)
    ${orderByClause}
    LIMIT $2
  `;
};

export const bulkUpsert = async (client: PoolClient, rows: Record<string, any>[], options: BulkUpsertOptions) => {
  if (!rows.length) {
    return { rowCount: 0 };
  }

  const columns = Object.keys(rows[0]);
  if (!columns.length) {
    throw new Error("bulkUpsert called without columns");
  }

  const conflictColumns = options.conflictColumns;
  if (!conflictColumns.length) {
    throw new Error("bulkUpsert requires at least one conflict column");
  }

  const updateColumns = columns.filter((column) => !conflictColumns.includes(column));

  const values: any[] = [];
  const rowPlaceholders: string[] = [];

  rows.forEach((row, rowIndex) => {
    const placeholders = columns.map((column, columnIndex) => {
      values.push(row[column] ?? null);
      return `$${rowIndex * columns.length + columnIndex + 1}`;
    });
    rowPlaceholders.push(`(${placeholders.join(", ")})`);
  });

  const tableName = options.schema ? `${formatIdentifier(options.schema)}.${formatIdentifier(options.table)}` : formatIdentifier(options.table);
  const columnList = columns.map((column) => `"${column.replace(/"/g, '""')}"`).join(", ");
  const conflictClause = conflictColumns.map((column) => `"${column.replace(/"/g, '""')}"`).join(", ");
  const conflictWhere = options.conflictWhere?.length
    ? ` WHERE ${options.conflictWhere.map(({ column, isNull }) => `${formatIdentifier(column)} IS ${isNull ? "" : "NOT "}NULL`).join(" AND ")}`
    : "";
  const updateClause =
    updateColumns.length > 0 ? "UPDATE SET " + updateColumns.map((column) => `"${column.replace(/"/g, '""')}" = EXCLUDED."${column.replace(/"/g, '""')}"`).join(", ") : "NOTHING";
  const versionColumn = options.updateIfNewerBy ? formatIdentifier(options.updateIfNewerBy) : undefined;
  const updateWhere =
    versionColumn && updateColumns.length > 0
      ? `WHERE ${tableName}.${versionColumn} IS NULL OR EXCLUDED.${versionColumn} > ${tableName}.${versionColumn}`
      : "";

  const sql = `
    INSERT INTO ${tableName} (${columnList})
    VALUES ${rowPlaceholders.join(", ")}
    ON CONFLICT (${conflictClause})${conflictWhere}
    DO ${updateClause}
    ${updateWhere}
  `;

  const result = await client.query(sql, values);

  return { rowCount: result.rowCount };
};
