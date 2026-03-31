import * as fs from "fs";
import * as path from "path";
import { COLLECTION_LIMIT_MESSAGE } from "code-context-core-hologres";

/**
 * Create a successful MCP response
 */
export function createSuccessResponse(text: string) {
    return { content: [{ type: "text" as const, text }] };
}

/**
 * Create an error MCP response
 */
export function createErrorResponse(text: string) {
    return { content: [{ type: "text" as const, text }], isError: true };
}

/**
 * Check if an error is a collection limit error
 */
export function isCollectionLimitError(error: unknown): boolean {
    const errorMessage = typeof error === 'string'
        ? error
        : (error instanceof Error ? error.message : String(error));
    return errorMessage === COLLECTION_LIMIT_MESSAGE ||
           errorMessage.includes(COLLECTION_LIMIT_MESSAGE);
}

/**
 * Result of path validation
 */
export type PathValidationResult =
  | { success: true; absolutePath: string }
  | { success: false; error: string; originalPath: string };

/**
 * Validate a codebase path - ensures it exists and is a directory.
 * This consolidates repeated validation logic from multiple handler methods.
 */
export function validateCodebasePath(inputPath: string): PathValidationResult {
    const absolutePath = ensureAbsolutePath(inputPath);

    if (!fs.existsSync(absolutePath)) {
        return {
            success: false,
            error: `Path '${absolutePath}' does not exist.`,
            originalPath: inputPath
        };
    }

    const stat = fs.statSync(absolutePath);
    if (!stat.isDirectory()) {
        return {
            success: false,
            error: `Path '${absolutePath}' is not a directory.`,
            originalPath: inputPath
        };
    }

    return { success: true, absolutePath };
}

/**
 * Truncate content to specified length
 */
export function truncateContent(content: string, maxLength: number): string {
    if (content.length <= maxLength) {
        return content;
    }
    return content.substring(0, maxLength) + '...';
}

/**
 * Ensure path is absolute. If relative path is provided, resolve it properly.
 */
export function ensureAbsolutePath(inputPath: string): string {
    // If already absolute, return as is
    if (path.isAbsolute(inputPath)) {
        return inputPath;
    }

    // For relative paths, resolve to absolute path
    const resolved = path.resolve(inputPath);
    return resolved;
} 