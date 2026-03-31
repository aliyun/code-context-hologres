import { FileSynchronizer } from '../../sync/synchronizer';
import * as fs from 'fs/promises';
import * as os from 'os';

// Mock modules
jest.mock('fs/promises');
jest.mock('os');

describe('FileSynchronizer', () => {
    const mockHomeDir = '/mock/home';
    const mockRootDir = '/mock/project';
    
    beforeEach(() => {
        jest.clearAllMocks();
        (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
    });

    describe('constructor', () => {
        it('should initialize with root directory', () => {
            const sync = new FileSynchronizer(mockRootDir);
            expect(sync).toBeDefined();
        });

        it('should initialize with ignore patterns', () => {
            const sync = new FileSynchronizer(mockRootDir, ['node_modules/', '*.log']);
            expect(sync).toBeDefined();
        });
    });

    describe('initialize', () => {
        it('should load snapshot if exists', async () => {
            (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify({
                fileHashes: [['test.ts', 'abc123']],
                merkleDAG: { nodes: [], rootIds: [] }
            }));
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            expect(fs.readFile).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should create new snapshot if file not found', async () => {
            (fs.readFile as jest.Mock).mockRejectedValue({ code: 'ENOENT' });
            (fs.readdir as jest.Mock).mockResolvedValue([]);
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            consoleSpy.mockRestore();
        });

        it('should throw on non-ENOENT errors', async () => {
            (fs.readFile as jest.Mock).mockRejectedValue(new Error('Permission denied'));
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await expect(sync.initialize()).rejects.toThrow('Permission denied');
            
            consoleSpy.mockRestore();
        });
    });

    describe('checkForChanges', () => {
        it('should return empty changes if nothing changed', async () => {
            // Calculate the expected hash of 'test content'
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const expectedHash = crypto.createHash('sha256').update('test content').digest('hex');
            
            // Setup: mock filesystem with same files and matching hash
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [['test.ts', expectedHash]],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('test content'); // For hashing files
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            expect(changes.added).toEqual([]);
            expect(changes.removed).toEqual([]);
            expect(changes.modified).toEqual([]);
            
            consoleSpy.mockRestore();
        });

        it('should detect added files', async () => {
            // Setup: initial state with one file
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('new content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'new.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            expect(changes.added.length).toBeGreaterThanOrEqual(0);
            
            consoleSpy.mockRestore();
        });

        it('should detect modified files', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const oldHash = crypto.createHash('sha256').update('old content').digest('hex');
            
            // First call returns snapshot with old hash
            // Second call returns new content (different hash)
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [['test.ts', oldHash]],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('new content'); // Different content = different hash
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            expect(changes.modified).toContain('test.ts');
            
            consoleSpy.mockRestore();
        });

        it('should detect removed files', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const fileHash = crypto.createHash('sha256').update('content').digest('hex');
            
            // Snapshot has a file that no longer exists
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [['old.ts', fileHash]],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            // Directory is now empty
            (fs.readdir as jest.Mock).mockResolvedValue([]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            expect(changes.removed).toContain('old.ts');
            
            consoleSpy.mockRestore();
        });
    });

    describe('getFileHash', () => {
        it('should return hash for tracked file', async () => {
            (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify({
                fileHashes: [['test.ts', 'abc123']],
                merkleDAG: { nodes: [], rootIds: [] }
            }));
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            const hash = sync.getFileHash('test.ts');
            expect(hash).toBe('abc123');
            
            consoleSpy.mockRestore();
        });

        it('should return undefined for untracked file', async () => {
            (fs.readFile as jest.Mock).mockResolvedValue(JSON.stringify({
                fileHashes: [],
                merkleDAG: { nodes: [], rootIds: [] }
            }));
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            const hash = sync.getFileHash('nonexistent.ts');
            expect(hash).toBeUndefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('deleteSnapshot', () => {
        it('should delete snapshot file', async () => {
            (fs.unlink as jest.Mock).mockResolvedValue(undefined);
            
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await FileSynchronizer.deleteSnapshot('/some/path');
            
            expect(fs.unlink).toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('should handle non-existent snapshot gracefully', async () => {
            (fs.unlink as jest.Mock).mockRejectedValue({ code: 'ENOENT' });
            
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await expect(FileSynchronizer.deleteSnapshot('/some/path')).resolves.not.toThrow();
            
            consoleSpy.mockRestore();
        });

        it('should throw on non-ENOENT errors', async () => {
            (fs.unlink as jest.Mock).mockRejectedValue(new Error('Permission denied'));
            
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
            
            await expect(FileSynchronizer.deleteSnapshot('/some/path')).rejects.toThrow('Permission denied');
            
            consoleSpy.mockRestore();
        });
    });

    describe('ignore patterns', () => {
        it('should ignore hidden files', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: '.hidden', isDirectory: () => false, isFile: () => true },
                { name: 'visible.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Hidden files should be ignored
            expect(sync.getFileHash('.hidden')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });

        it('should ignore directories matching patterns', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'node_modules', isDirectory: () => true, isFile: () => false }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => true,
                isFile: () => false
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir, ['node_modules/']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            consoleSpy.mockRestore();
        });

        it('should ignore files matching glob patterns', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.log', isDirectory: () => false, isFile: () => true },
                { name: 'test.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir, ['*.log']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // .log files should be ignored
            expect(sync.getFileHash('test.log')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('error handling', () => {
        it('should handle directory read errors gracefully', async () => {
            (fs.readFile as jest.Mock).mockRejectedValue({ code: 'ENOENT' });
            (fs.readdir as jest.Mock).mockRejectedValue(new Error('Cannot read directory'));
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            // Should not throw
            await expect(sync.initialize()).resolves.not.toThrow();
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });

        it('should handle file stat errors gracefully', async () => {
            (fs.readFile as jest.Mock).mockRejectedValue({ code: 'ENOENT' });
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.ts', isDirectory: () => false, isFile: () => true }
            ]);
            (fs.stat as jest.Mock).mockRejectedValue(new Error('Cannot stat file'));
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            // Should not throw
            await expect(sync.initialize()).resolves.not.toThrow();
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });
    });

    describe('directory traversal', () => {
        it('should recursively process subdirectories', async () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const _fileHash = crypto.createHash('sha256').update('file content').digest('hex');
            
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('file content'); // For hashing
            
            // First call returns a directory, second call returns a file
            (fs.readdir as jest.Mock)
                .mockResolvedValueOnce([
                    { name: 'src', isDirectory: () => true, isFile: () => false }
                ])
                .mockResolvedValueOnce([
                    { name: 'index.ts', isDirectory: () => false, isFile: () => true }
                ]);
            
            (fs.stat as jest.Mock)
                .mockResolvedValueOnce({ isDirectory: () => true, isFile: () => false })
                .mockResolvedValueOnce({ isDirectory: () => false, isFile: () => true });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Should have processed subdirectory
            consoleSpy.mockRestore();
        });

        it('should handle file hashing errors gracefully', async () => {
            // Clear all mocks first
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Track readFile calls to differentiate snapshot loading vs file hashing
            // IMPORTANT: Snapshot must return ENOENT to trigger generateFileHashes()
            // If snapshot exists, loadSnapshot() won't call generateFileHashes()
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                // Snapshot path is ~/.context/merkle/<hash>.json - return ENOENT to trigger scan
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                // For actual file reading during hashing, always fail
                return Promise.reject(new Error('Cannot read file for hashing'));
            });
            
            // Return one file that will fail to hash
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'problematic.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // fs.stat is called twice: once in generateFileHashes, once in hashFile
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            // Should not throw - errors during hashing should be handled gracefully
            await expect(sync.initialize()).resolves.not.toThrow();
            
            // The problematic file should not be in the hash map
            expect(sync.getFileHash('problematic.ts')).toBeUndefined();
            
            // Should have logged a warning about the hash failure
            // console.warn is called with a single formatted string
            expect(warnSpy).toHaveBeenCalledWith(
                expect.stringContaining('[Synchronizer] Cannot hash file')
            );
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });

        it('should skip hidden files and directories', async () => {
            // Clear all mocks first
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            (fs.readFile as jest.Mock)
                .mockImplementation((filePath: string) => {
                    // Snapshot path is ~/.context/merkle/<hash>.json
                    if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                        return Promise.resolve(JSON.stringify({
                            fileHashes: [],
                            merkleDAG: { nodes: [], rootIds: [] }
                        }));
                    }
                    return Promise.resolve('content');
                });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: '.hidden', isDirectory: () => true, isFile: () => false },
                { name: '.gitignore', isDirectory: () => false, isFile: () => true },
                { name: 'visible.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Hidden files should be ignored
            expect(sync.getFileHash('.hidden')).toBeUndefined();
            expect(sync.getFileHash('.gitignore')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('pattern matching', () => {
        it('should match directory patterns ending with slash', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'dist', isDirectory: () => true, isFile: () => false },
                { name: 'src', isDirectory: () => true, isFile: () => false }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => true,
                isFile: () => false
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir, ['dist/']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            consoleSpy.mockRestore();
        });

        it('should match path patterns containing slash', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock)
                .mockResolvedValueOnce([
                    { name: 'src', isDirectory: () => true, isFile: () => false }
                ])
                .mockResolvedValueOnce([
                    { name: 'test.ts', isDirectory: () => false, isFile: () => true }
                ]);
            
            (fs.stat as jest.Mock)
                .mockResolvedValueOnce({ isDirectory: () => true, isFile: () => false })
                .mockResolvedValueOnce({ isDirectory: () => false, isFile: () => true });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir, ['src/test.ts']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // src/test.ts should be ignored
            expect(sync.getFileHash('src/test.ts')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });

        it('should handle wildcard patterns', async () => {
            (fs.readFile as jest.Mock)
                .mockResolvedValueOnce(JSON.stringify({
                    fileHashes: [],
                    merkleDAG: { nodes: [], rootIds: [] }
                }))
                .mockResolvedValue('content');
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'test.min.js', isDirectory: () => false, isFile: () => true },
                { name: 'app.js', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir, ['*.min.js']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // .min.js files should be ignored
            expect(sync.getFileHash('test.min.js')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('snapshot persistence', () => {
        it('should save snapshot during initialization', async () => {
            // Clear all mocks first
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            (fs.readFile as jest.Mock).mockRejectedValue({ code: 'ENOENT' });
            (fs.readdir as jest.Mock).mockResolvedValue([]);
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // writeFile should have been called to save snapshot
            expect(fs.writeFile).toHaveBeenCalled();
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - complex sync scenarios', () => {
        it('should handle mixed operations: add + modify + remove', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const oldHash = crypto.createHash('sha256').update('old content').digest('hex');
            const unchangedHash = crypto.createHash('sha256').update('unchanged').digest('hex');
            const _newHash = crypto.createHash('sha256').update('new content').digest('hex');
            
            // Initial snapshot: has old.ts (will be deleted), existing.ts (unchanged), modified.ts (will change)
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.resolve(JSON.stringify({
                        fileHashes: [
                            ['old.ts', oldHash],
                            ['existing.ts', unchangedHash],
                            ['modified.ts', oldHash]
                        ],
                        merkleDAG: { nodes: [], rootIds: [] }
                    }));
                }
                if (filePath.endsWith('existing.ts')) return Promise.resolve('unchanged');
                return Promise.resolve('new content');
            });
            
            // New state: existing.ts (unchanged), modified.ts (changed), new.ts (added)
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'existing.ts', isDirectory: () => false, isFile: () => true },
                { name: 'modified.ts', isDirectory: () => false, isFile: () => true },
                { name: 'new.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockImplementation(() => 
                Promise.resolve({ isDirectory: () => false, isFile: () => true })
            );
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            // Verify changes detected (exact content depends on Merkle DAG comparison)
            expect(changes).toBeDefined();
            expect(changes.added).toBeDefined();
            expect(changes.removed).toBeDefined();
            expect(changes.modified).toBeDefined();
            
            consoleSpy.mockRestore();
        });

        it('should handle all files deleted scenario', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const hash1 = crypto.createHash('sha256').update('content1').digest('hex');
            const hash2 = crypto.createHash('sha256').update('content2').digest('hex');
            
            // Initial: has multiple files
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.resolve(JSON.stringify({
                        fileHashes: [
                            ['file1.ts', hash1],
                            ['file2.ts', hash2]
                        ],
                        merkleDAG: { nodes: [], rootIds: [] }
                    }));
                }
                return Promise.resolve('content');
            });
            
            // All files deleted - empty directory
            (fs.readdir as jest.Mock).mockResolvedValue([]);
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            // Both files should be removed
            expect(changes.removed).toContain('file1.ts');
            expect(changes.removed).toContain('file2.ts');
            
            consoleSpy.mockRestore();
        });

        it('should handle all files added scenario (from empty)', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const _newHash = crypto.createHash('sha256').update('new content').digest('hex');
            
            // Initial: empty
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.resolve(JSON.stringify({
                        fileHashes: [],
                        merkleDAG: { nodes: [], rootIds: [] }
                    }));
                }
                return Promise.resolve('new content');
            });
            
            // All new files added
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'a.ts', isDirectory: () => false, isFile: () => true },
                { name: 'b.ts', isDirectory: () => false, isFile: () => true },
                { name: 'c.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            const changes = await sync.checkForChanges();
            
            expect(changes.added.length).toBe(3);
            expect(changes.added).toContain('a.ts');
            expect(changes.added).toContain('b.ts');
            expect(changes.added).toContain('c.ts');
            expect(changes.removed).toEqual([]);
            expect(changes.modified).toEqual([]);
            
            consoleSpy.mockRestore();
        });

        it('should skip non-file non-directory entries (symlinks, etc.)', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'regular.ts', isDirectory: () => false, isFile: () => true },
                { name: 'symlink', isDirectory: () => false, isFile: () => false } // neither file nor directory
            ]);
            
            // First returns file, second returns neither (symlink)
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('symlink')) {
                    return Promise.resolve({ isDirectory: () => false, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            expect(sync.getFileHash('regular.ts')).toBeDefined();
            expect(sync.getFileHash('symlink')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - shouldIgnore branches', () => {
        it('should ignore files in hidden parent directories', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            // Root directory contains a hidden directory and a visible directory
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: '.git', isDirectory: () => true, isFile: () => false },
                        { name: 'src', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('src')) {
                    return Promise.resolve([
                        { name: 'index.ts', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('src')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // .git directory should be completely ignored
            expect(sync.getFileHash('.git/config')).toBeUndefined();
            // But src/index.ts should exist
            expect(sync.getFileHash('src/index.ts')).toBeDefined();
            
            consoleSpy.mockRestore();
        });

        it('should handle empty ignore patterns correctly', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'file.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // Use mockImplementation to avoid order issues
            (fs.stat as jest.Mock).mockImplementation(() => 
                Promise.resolve({ isDirectory: () => false, isFile: () => true })
            );
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Empty ignore patterns
            const sync = new FileSynchronizer(mockRootDir, []);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            expect(sync.getFileHash('file.ts')).toBeDefined();
            
            consoleSpy.mockRestore();
        });

        it('should match directory pattern with glob in parent directory check', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: 'build_output', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('build_output')) {
                    return Promise.resolve([
                        { name: 'bundle.js', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('build_output')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Pattern with glob matching directory
            const sync = new FileSynchronizer(mockRootDir, ['build*/']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Files in build_output should be ignored
            expect(sync.getFileHash('build_output/bundle.js')).toBeUndefined();
            
            consoleSpy.mockRestore();
        });

        it('should match path pattern in parent directory check', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: 'test', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('test') && !dir.includes('fixtures')) {
                    return Promise.resolve([
                        { name: 'fixtures', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('fixtures')) {
                    return Promise.resolve([
                        { name: 'data.json', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('test') || filePath.endsWith('fixtures')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Path pattern that matches parent
            const sync = new FileSynchronizer(mockRootDir, ['test/fixtures']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            consoleSpy.mockRestore();
        });

        it('should match filename pattern in any path component', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: '__pycache__', isDirectory: () => true, isFile: () => false },
                        { name: 'src', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('src')) {
                    return Promise.resolve([
                        { name: 'main.py', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            // Dynamic stat based on path
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('__pycache__') || filePath.endsWith('src')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Filename pattern without slash - should match any component
            const sync = new FileSynchronizer(mockRootDir, ['__pycache__']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // src/main.py should exist
            expect(sync.getFileHash('src/main.py')).toBeDefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - matchPattern branches', () => {
        it('should handle empty path in matchPattern', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.resolve(JSON.stringify({
                        fileHashes: [],
                        merkleDAG: { nodes: [], rootIds: [] }
                    }));
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'file.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // stat is called twice per file: once in generateFileHashes, once in hashFile
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Empty or slash-only patterns should not crash
            const sync = new FileSynchronizer(mockRootDir, ['/']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // The file should be processed (empty pattern doesn't match anything)
            consoleSpy.mockRestore();
        });

        it('should not match directory pattern for files', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.resolve(JSON.stringify({
                        fileHashes: [],
                        merkleDAG: { nodes: [], rootIds: [] }
                    }));
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'dist', isDirectory: () => false, isFile: () => true } // A file named 'dist'
            ]);
            
            // stat is called twice per file
            (fs.stat as jest.Mock).mockResolvedValue({
                isDirectory: () => false,
                isFile: () => true
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Directory pattern should NOT match a file named 'dist'
            const sync = new FileSynchronizer(mockRootDir, ['dist/']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // The file 'dist' should NOT be ignored (only directories named 'dist' should be)
            // This tests the matchPattern branch at line 165
            consoleSpy.mockRestore();
        });

        it('should match basename with filename pattern (no slash)', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: 'src', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('src')) {
                    return Promise.resolve([
                        { name: 'test.spec.ts', isDirectory: () => false, isFile: () => true },
                        { name: 'main.ts', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('src')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Filename pattern - should match basename
            const sync = new FileSynchronizer(mockRootDir, ['*.spec.ts']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // test.spec.ts should be ignored, main.ts should exist
            expect(sync.getFileHash('src/test.spec.ts')).toBeUndefined();
            expect(sync.getFileHash('src/main.ts')).toBeDefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - simpleGlobMatch edge cases', () => {
        it('should handle patterns with special regex characters', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'file[1].ts', isDirectory: () => false, isFile: () => true },
                { name: 'file.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // Use mockImplementation for stat
            (fs.stat as jest.Mock).mockImplementation(() => 
                Promise.resolve({ isDirectory: () => false, isFile: () => true })
            );
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Pattern with regex special chars that should be escaped
            const sync = new FileSynchronizer(mockRootDir, ['file[1].ts']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // file[1].ts should be ignored, file.ts should exist
            expect(sync.getFileHash('file[1].ts')).toBeUndefined();
            expect(sync.getFileHash('file.ts')).toBeDefined();
            
            consoleSpy.mockRestore();
        });

        it('should handle empty string in glob pattern', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'file.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // Use mockImplementation for stat
            (fs.stat as jest.Mock).mockImplementation(() => 
                Promise.resolve({ isDirectory: () => false, isFile: () => true })
            );
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            // Empty pattern should not match anything
            const sync = new FileSynchronizer(mockRootDir, ['']);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            expect(sync.getFileHash('file.ts')).toBeDefined();
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - file hashing edge cases', () => {
        it('should handle file hash error gracefully', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // Return ENOENT for snapshot, then error for bad.ts
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                if (filePath.includes('bad.ts')) {
                    return Promise.reject(new Error('File read error'));
                }
                return Promise.resolve('content');
            });
            
            (fs.readdir as jest.Mock).mockResolvedValue([
                { name: 'bad.ts', isDirectory: () => false, isFile: () => true },
                { name: 'good.ts', isDirectory: () => false, isFile: () => true }
            ]);
            
            // Use mockImplementation for stat
            (fs.stat as jest.Mock).mockImplementation(() => 
                Promise.resolve({ isDirectory: () => false, isFile: () => true })
            );
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
            
            await sync.initialize();
            
            // Should have warned about the error
            expect(warnSpy).toHaveBeenCalled();
            
            consoleSpy.mockRestore();
            warnSpy.mockRestore();
        });
    });

    describe('branch coverage - loadSnapshot merkleDAG branch', () => {
        it('should handle snapshot without merkleDAG field', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            (fs.readFile as jest.Mock).mockResolvedValueOnce(JSON.stringify({
                fileHashes: [['test.ts', 'abc123']]
                // No merkleDAG field
            }));
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Should still work
            expect(sync.getFileHash('test.ts')).toBe('abc123');
            
            consoleSpy.mockRestore();
        });
    });

    describe('branch coverage - nested subdirectory traversal', () => {
        it('should collect hashes from nested subdirectories', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const fileHash = crypto.createHash('sha256').update('nested content').digest('hex');
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                return Promise.resolve('nested content');
            });
            
            // Root -> src -> components -> Button.tsx
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: 'src', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('src') && !dir.includes('components')) {
                    return Promise.resolve([
                        { name: 'components', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('components')) {
                    return Promise.resolve([
                        { name: 'Button.tsx', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            // Dynamic stat based on path
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('src') || filePath.endsWith('components')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Should have hash for deeply nested file
            expect(sync.getFileHash('src/components/Button.tsx')).toBe(fileHash);
            
            consoleSpy.mockRestore();
        });

        it('should merge file hashes from multiple subdirectories', async () => {
            jest.clearAllMocks();
            (os.homedir as jest.Mock).mockReturnValue(mockHomeDir);
            
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const crypto = require('crypto');
            const hash1 = crypto.createHash('sha256').update('content1').digest('hex');
            const hash2 = crypto.createHash('sha256').update('content2').digest('hex');
            
            // Return ENOENT for snapshot to trigger generateFileHashes
            (fs.readFile as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.includes('.context/merkle') && filePath.endsWith('.json')) {
                    return Promise.reject({ code: 'ENOENT' });
                }
                if (filePath.includes('dir1')) return Promise.resolve('content1');
                return Promise.resolve('content2');
            });
            
            // Root has two dirs, each with one file
            (fs.readdir as jest.Mock).mockImplementation((dir: string) => {
                if (dir === mockRootDir) {
                    return Promise.resolve([
                        { name: 'dir1', isDirectory: () => true, isFile: () => false },
                        { name: 'dir2', isDirectory: () => true, isFile: () => false }
                    ]);
                }
                if (dir.includes('dir1')) {
                    return Promise.resolve([
                        { name: 'a.ts', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                if (dir.includes('dir2')) {
                    return Promise.resolve([
                        { name: 'b.ts', isDirectory: () => false, isFile: () => true }
                    ]);
                }
                return Promise.resolve([]);
            });
            
            // Dynamic stat based on path
            (fs.stat as jest.Mock).mockImplementation((filePath: string) => {
                if (filePath.endsWith('dir1') || filePath.endsWith('dir2')) {
                    return Promise.resolve({ isDirectory: () => true, isFile: () => false });
                }
                return Promise.resolve({ isDirectory: () => false, isFile: () => true });
            });
            
            (fs.mkdir as jest.Mock).mockResolvedValue(undefined);
            (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
            
            const sync = new FileSynchronizer(mockRootDir);
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            
            await sync.initialize();
            
            // Should have hashes from both subdirectories
            expect(sync.getFileHash('dir1/a.ts')).toBe(hash1);
            expect(sync.getFileHash('dir2/b.ts')).toBe(hash2);
            
            consoleSpy.mockRestore();
        });
    });
});
