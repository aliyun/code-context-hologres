/**
 * Hologres Filter Parser
 *
 * Translates filter expressions to parameterized PostgreSQL WHERE clauses.
 * Only the filter patterns actually used in the codebase are supported:
 *   1. Equality:  fieldName == "value"
 *   2. IN list:   fieldName in ["v1", "v2"]  (double-quoted values)
 *   3. IN list:   fieldName in ['.v1', '.v2'] (single-quoted values)
 */

export interface TranslatedFilter {
    /** PostgreSQL WHERE clause fragment (e.g. `"relativePath" = $1`) */
    sql: string;
    /** Parameterized values for the placeholders */
    params: any[];
}

// Fields that use camelCase and need to be double-quoted in SQL
const CAMEL_CASE_FIELDS = new Set([
    'relativePath',
    'startLine',
    'endLine',
    'fileExtension',
]);

/**
 * Quote a field name for PostgreSQL.
 * camelCase identifiers must be double-quoted to preserve case.
 * Simple lowercase/underscore identifiers are left unquoted.
 */
function quoteField(field: string): string {
    if (CAMEL_CASE_FIELDS.has(field)) {
        return `"${field}"`;
    }
    return field;
}

/**
 * Translate a filter expression to a parameterized PostgreSQL WHERE clause.
 *
 * @param expr  Filter expression string (e.g. `fieldName == "value"`)
 * @param paramOffset  Starting parameter index (1-based), for composing with other params
 * @returns Translated SQL fragment and parameter array, or null for empty/whitespace input
 */
export function translateFilterExpr(
    expr: string,
    paramOffset: number = 1
): TranslatedFilter | null {
    if (!expr || expr.trim() === '') {
        return null;
    }

    const trimmed = expr.trim();

    // Pattern 1: Equality — fieldName == "value"
    const eqMatch = trimmed.match(/^(\w+)\s*==\s*"([^"]*)"$/);
    if (eqMatch) {
        const field = eqMatch[1];
        const value = eqMatch[2];
        return {
            sql: `${quoteField(field)} = $${paramOffset}`,
            params: [value],
        };
    }

    // Pattern 2 & 3: IN list — fieldName in ["v1", "v2"] or fieldName in ['.v1', '.v2']
    const inMatch = trimmed.match(/^(\w+)\s+in\s+\[([^\]]*)\]$/i);
    if (inMatch) {
        const field = inMatch[1];
        const valuesStr = inMatch[2];

        // Extract values from either "..." or '...' quoted strings
        const values: string[] = [];
        const valueRegex = /["']([^"']*)["']/g;
        let m: RegExpExecArray | null;
        while ((m = valueRegex.exec(valuesStr)) !== null) {
            values.push(m[1]);
        }

        if (values.length === 0) {
            return null;
        }

        return {
            sql: `${quoteField(field)} = ANY($${paramOffset}::varchar[])`,
            params: [values],
        };
    }

    // Unsupported expression — log a warning and return null to avoid SQL injection
    console.warn(`[HologresFilter] Unsupported filter expression: ${trimmed}`);
    return null;
}
