import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Mock modules before importing EnvManager
jest.mock('fs');
jest.mock('os', () => ({
    homedir: jest.fn().mockReturnValue('/mock/home')
}));

// Import EnvManager after mocking
import { EnvManager, envManager } from '../../utils/env-manager';

describe('EnvManager', () => {
    const mockHomeDir = '/mock/home';
    const mockEnvFilePath = path.join(mockHomeDir, '.context', '.env');

    beforeEach(() => {
        jest.clearAllMocks();
        (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
        // Clear process.env for each test
        delete process.env.TEST_VAR;
        delete process.env.EXISTING_VAR;
    });

    describe('constructor', () => {
        it('should initialize with correct env file path', () => {
            const manager = new EnvManager();
            expect(manager.getEnvFilePath()).toBe(mockEnvFilePath);
        });
    });

    describe('get', () => {
        it('should return process.env value if it exists', () => {
            process.env.TEST_VAR = 'process_value';
            const manager = new EnvManager();
            
            expect(manager.get('TEST_VAR')).toBe('process_value');
        });

        it('should read from .env file if process.env does not have the variable', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('TEST_VAR=file_value\nOTHER_VAR=other');

            expect(manager.get('TEST_VAR')).toBe('file_value');
        });

        it('should return undefined if variable not found in process.env or file', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('OTHER_VAR=other');

            expect(manager.get('MISSING_VAR')).toBeUndefined();
        });

        it('should return undefined if .env file does not exist', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(false);

            expect(manager.get('MISSING_VAR')).toBeUndefined();
        });

        it('should handle file read errors gracefully', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockImplementation(() => {
                throw new Error('Read error');
            });

            expect(manager.get('TEST_VAR')).toBeUndefined();
        });

        it('should handle empty lines and whitespace in .env file', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('  \n  TEST_VAR=value  \n\n');

            // Value may be trimmed depending on implementation
            expect(manager.get('TEST_VAR')).toBe('value');
        });
    });

    describe('set', () => {
        it('should create directory if it does not exist', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock)
                .mockReturnValueOnce(false) // Directory doesn't exist
                .mockReturnValueOnce(false); // File doesn't exist
            
            manager.set('NEW_VAR', 'new_value');

            expect(fs.mkdirSync).toHaveBeenCalledWith(
                path.dirname(mockEnvFilePath),
                { recursive: true }
            );
        });

        it('should add new variable to empty file', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock)
                .mockReturnValueOnce(true) // Directory exists
                .mockReturnValueOnce(false); // File doesn't exist
            
            manager.set('NEW_VAR', 'new_value');

            expect(fs.writeFileSync).toHaveBeenCalledWith(
                mockEnvFilePath,
                'NEW_VAR=new_value\n',
                'utf-8'
            );
        });

        it('should update existing variable in file', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('EXISTING_VAR=old_value\nOTHER_VAR=other');
            
            manager.set('EXISTING_VAR', 'new_value');

            expect(fs.writeFileSync).toHaveBeenCalledWith(
                mockEnvFilePath,
                'EXISTING_VAR=new_value\nOTHER_VAR=other',
                'utf-8'
            );
        });

        it('should append variable to file with content', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('EXISTING_VAR=value');
            
            manager.set('NEW_VAR', 'new_value');

            expect(fs.writeFileSync).toHaveBeenCalledWith(
                mockEnvFilePath,
                'EXISTING_VAR=value\nNEW_VAR=new_value\n',
                'utf-8'
            );
        });

        it('should throw error on write failure', () => {
            const manager = new EnvManager();
            (fs.existsSync as jest.Mock).mockReturnValue(true);
            (fs.readFileSync as jest.Mock).mockReturnValue('');
            (fs.writeFileSync as jest.Mock).mockImplementation(() => {
                throw new Error('Write error');
            });

            expect(() => manager.set('VAR', 'value')).toThrow('Write error');
        });
    });

    describe('getEnvFilePath', () => {
        it('should return the configured env file path', () => {
            const manager = new EnvManager();
            expect(manager.getEnvFilePath()).toBe(mockEnvFilePath);
        });
    });

    describe('default instance', () => {
        it('should export a default EnvManager instance', () => {
            expect(envManager).toBeInstanceOf(EnvManager);
        });
    });
});
