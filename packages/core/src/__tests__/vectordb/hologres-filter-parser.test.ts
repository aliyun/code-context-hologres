import { translateFilterExpr } from '../../vectordb/hologres-filter-parser';

describe('HologresFilterParser', () => {
    describe('translateFilterExpr', () => {
        describe('empty and invalid input', () => {
            it('should return null for empty string', () => {
                expect(translateFilterExpr('')).toBeNull();
            });

            it('should return null for whitespace-only string', () => {
                expect(translateFilterExpr('   ')).toBeNull();
            });

            it('should return null for null input', () => {
                // @ts-expect-error - testing null input
                expect(translateFilterExpr(null)).toBeNull();
            });

            it('should return null for undefined input', () => {
                // @ts-expect-error - testing undefined input
                expect(translateFilterExpr(undefined)).toBeNull();
            });
        });

        describe('equality pattern: fieldName == "value"', () => {
            it('should translate simple equality', () => {
                const result = translateFilterExpr('name == "test"');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('name = $1');
                expect(result!.params).toEqual(['test']);
            });

            it('should handle camelCase field (relativePath)', () => {
                const result = translateFilterExpr('relativePath == "/src/main.ts"');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('"relativePath" = $1');
                expect(result!.params).toEqual(['/src/main.ts']);
            });

            it('should handle camelCase field (startLine)', () => {
                const result = translateFilterExpr('startLine == "10"');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('"startLine" = $1');
                expect(result!.params).toEqual(['10']);
            });

            it('should handle camelCase field (endLine)', () => {
                const result = translateFilterExpr('endLine == "20"');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('"endLine" = $1');
                expect(result!.params).toEqual(['20']);
            });

            it('should handle camelCase field (fileExtension)', () => {
                const result = translateFilterExpr('fileExtension == ".ts"');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('"fileExtension" = $1');
                expect(result!.params).toEqual(['.ts']);
            });

            it('should handle empty value', () => {
                const result = translateFilterExpr('name == ""');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('name = $1');
                expect(result!.params).toEqual(['']);
            });

            it('should handle value with spaces', () => {
                const result = translateFilterExpr('name == "hello world"');
                
                expect(result).not.toBeNull();
                expect(result!.params).toEqual(['hello world']);
            });

            it('should handle whitespace around operators', () => {
                const result = translateFilterExpr('  name  ==  "test"  ');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('name = $1');
                expect(result!.params).toEqual(['test']);
            });
        });

        describe('IN list pattern with double quotes: fieldName in ["v1", "v2"]', () => {
            it('should translate simple IN list', () => {
                const result = translateFilterExpr('type in ["a", "b"]');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('type = ANY($1::varchar[])');
                expect(result!.params).toEqual([['a', 'b']]);
            });

            it('should handle single value IN list', () => {
                const result = translateFilterExpr('type in ["single"]');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('type = ANY($1::varchar[])');
                expect(result!.params).toEqual([['single']]);
            });

            it('should handle multiple values', () => {
                const result = translateFilterExpr('status in ["a", "b", "c", "d"]');
                
                expect(result).not.toBeNull();
                expect(result!.params).toEqual([['a', 'b', 'c', 'd']]);
            });

            it('should handle camelCase field in IN list', () => {
                const result = translateFilterExpr('fileExtension in [".ts", ".js"]');
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('"fileExtension" = ANY($1::varchar[])');
                expect(result!.params).toEqual([['.ts', '.js']]);
            });
        });

        describe('IN list pattern with single quotes: fieldName in [\'v1\', \'v2\']', () => {
            it('should translate single-quoted IN list', () => {
                const result = translateFilterExpr("type in ['.ts', '.js']");
                
                expect(result).not.toBeNull();
                expect(result!.sql).toBe('type = ANY($1::varchar[])');
                expect(result!.params).toEqual([['.ts', '.js']]);
            });

            it('should handle mixed content with dots', () => {
                const result = translateFilterExpr("ext in ['.py', '.java', '.cpp']");
                
                expect(result).not.toBeNull();
                expect(result!.params).toEqual([['.py', '.java', '.cpp']]);
            });
        });

        describe('empty IN list', () => {
            it('should return null for empty IN list', () => {
                const result = translateFilterExpr('type in []');
                
                expect(result).toBeNull();
            });

            it('should return null for IN list with only whitespace', () => {
                const result = translateFilterExpr('type in [   ]');
                
                expect(result).toBeNull();
            });
        });

        describe('unsupported expressions', () => {
            it('should return null for unsupported comparison operator', () => {
                const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
                
                const result = translateFilterExpr('name != "test"');
                
                expect(result).toBeNull();
                expect(consoleSpy).toHaveBeenCalled();
                consoleSpy.mockRestore();
            });

            it('should return null for complex expressions', () => {
                const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
                
                const result = translateFilterExpr('name == "a" AND type == "b"');
                
                expect(result).toBeNull();
                consoleSpy.mockRestore();
            });

            it('should return null for greater than operator', () => {
                const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
                
                const result = translateFilterExpr('count > 10');
                
                expect(result).toBeNull();
                consoleSpy.mockRestore();
            });
        });

        describe('paramOffset', () => {
            it('should use default paramOffset of 1', () => {
                const result = translateFilterExpr('name == "test"');
                
                expect(result!.sql).toContain('$1');
            });

            it('should use custom paramOffset', () => {
                const result = translateFilterExpr('name == "test"', 5);
                
                expect(result!.sql).toBe('name = $5');
            });

            it('should use custom paramOffset for IN list', () => {
                const result = translateFilterExpr('type in ["a", "b"]', 3);
                
                expect(result!.sql).toBe('type = ANY($3::varchar[])');
            });
        });

        describe('case sensitivity', () => {
            it('should handle lowercase "in"', () => {
                const result = translateFilterExpr('type in ["a"]');
                
                expect(result).not.toBeNull();
            });

            it('should handle uppercase "IN"', () => {
                const result = translateFilterExpr('type IN ["a"]');
                
                expect(result).not.toBeNull();
            });

            it('should handle mixed case "In"', () => {
                const result = translateFilterExpr('type In ["a"]');
                
                expect(result).not.toBeNull();
            });
        });
    });
});
