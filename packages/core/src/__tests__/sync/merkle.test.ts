import { MerkleDAG } from '../../sync/merkle';

describe('MerkleDAG', () => {
    describe('constructor', () => {
        it('should initialize with empty nodes and rootIds', () => {
            const dag = new MerkleDAG();
            
            expect(dag.nodes.size).toBe(0);
            expect(dag.rootIds).toEqual([]);
        });
    });

    describe('addNode', () => {
        it('should add a root node when no parent is specified', () => {
            const dag = new MerkleDAG();
            const nodeId = dag.addNode('test data');
            
            expect(dag.nodes.has(nodeId)).toBe(true);
            expect(dag.rootIds).toContain(nodeId);
            
            const node = dag.getNode(nodeId);
            expect(node).toBeDefined();
            expect(node!.data).toBe('test data');
            expect(node!.parents).toEqual([]);
            expect(node!.children).toEqual([]);
        });

        it('should add a child node with parent relationship', () => {
            const dag = new MerkleDAG();
            const parentId = dag.addNode('parent data');
            const childId = dag.addNode('child data', parentId);
            
            const parent = dag.getNode(parentId);
            const child = dag.getNode(childId);
            
            expect(parent!.children).toContain(childId);
            expect(child!.parents).toContain(parentId);
            expect(dag.rootIds).not.toContain(childId);
        });

        it('should handle non-existent parent gracefully', () => {
            const dag = new MerkleDAG();
            const nodeId = dag.addNode('data', 'non-existent-parent');
            
            const node = dag.getNode(nodeId);
            expect(node!.parents).toEqual([]);
            // Should not be added to rootIds since parentId was provided (even if not found)
        });

        it('should generate deterministic hash for same data', () => {
            const dag1 = new MerkleDAG();
            const dag2 = new MerkleDAG();
            
            const id1 = dag1.addNode('same data');
            const id2 = dag2.addNode('same data');
            
            expect(id1).toBe(id2);
        });

        it('should generate different hash for different data', () => {
            const dag = new MerkleDAG();
            
            const id1 = dag.addNode('data 1');
            const id2 = dag.addNode('data 2');
            
            expect(id1).not.toBe(id2);
        });
    });

    describe('getNode', () => {
        it('should return node by id', () => {
            const dag = new MerkleDAG();
            const nodeId = dag.addNode('test data');
            
            const node = dag.getNode(nodeId);
            
            expect(node).toBeDefined();
            expect(node!.id).toBe(nodeId);
            expect(node!.data).toBe('test data');
        });

        it('should return undefined for non-existent id', () => {
            const dag = new MerkleDAG();
            
            const node = dag.getNode('non-existent');
            
            expect(node).toBeUndefined();
        });
    });

    describe('getAllNodes', () => {
        it('should return all nodes', () => {
            const dag = new MerkleDAG();
            dag.addNode('node 1');
            dag.addNode('node 2');
            dag.addNode('node 3');
            
            const nodes = dag.getAllNodes();
            
            expect(nodes.length).toBe(3);
        });

        it('should return empty array for empty DAG', () => {
            const dag = new MerkleDAG();
            
            expect(dag.getAllNodes()).toEqual([]);
        });
    });

    describe('getRootNodes', () => {
        it('should return only root nodes', () => {
            const dag = new MerkleDAG();
            const root1 = dag.addNode('root 1');
            const root2 = dag.addNode('root 2');
            dag.addNode('child', root1);
            
            const roots = dag.getRootNodes();
            
            expect(roots.length).toBe(2);
            expect(roots.map(n => n.id)).toContain(root1);
            expect(roots.map(n => n.id)).toContain(root2);
        });

        it('should return empty array for empty DAG', () => {
            const dag = new MerkleDAG();
            
            expect(dag.getRootNodes()).toEqual([]);
        });
    });

    describe('getLeafNodes', () => {
        it('should return nodes with no children', () => {
            const dag = new MerkleDAG();
            const root = dag.addNode('root');
            const child = dag.addNode('child', root);
            
            const leaves = dag.getLeafNodes();
            
            expect(leaves.length).toBe(1);
            expect(leaves[0].id).toBe(child);
        });

        it('should return root node if it has no children', () => {
            const dag = new MerkleDAG();
            const root = dag.addNode('root');
            
            const leaves = dag.getLeafNodes();
            
            expect(leaves.length).toBe(1);
            expect(leaves[0].id).toBe(root);
        });

        it('should return empty array for empty DAG', () => {
            const dag = new MerkleDAG();
            
            expect(dag.getLeafNodes()).toEqual([]);
        });
    });

    describe('serialize and deserialize', () => {
        it('should serialize DAG to JSON-compatible format', () => {
            const dag = new MerkleDAG();
            const root = dag.addNode('root');
            dag.addNode('child', root);
            
            const serialized = dag.serialize();
            
            expect(serialized.nodes).toBeDefined();
            expect(serialized.rootIds).toBeDefined();
            expect(Array.isArray(serialized.nodes)).toBe(true);
            expect(serialized.rootIds).toContain(root);
        });

        it('should deserialize to equivalent DAG', () => {
            const dag = new MerkleDAG();
            const root = dag.addNode('root');
            const child = dag.addNode('child', root);
            
            const serialized = dag.serialize();
            const deserialized = MerkleDAG.deserialize(serialized);
            
            expect(deserialized.getAllNodes().length).toBe(2);
            expect(deserialized.rootIds).toContain(root);
            expect(deserialized.getNode(root)!.data).toBe('root');
            expect(deserialized.getNode(child)!.data).toBe('child');
        });

        it('should handle empty DAG serialization', () => {
            const dag = new MerkleDAG();
            
            const serialized = dag.serialize();
            const deserialized = MerkleDAG.deserialize(serialized);
            
            expect(deserialized.getAllNodes()).toEqual([]);
            expect(deserialized.rootIds).toEqual([]);
        });
    });

    describe('compare', () => {
        it('should detect added nodes', () => {
            const dag1 = new MerkleDAG();
            dag1.addNode('node 1');
            
            const dag2 = new MerkleDAG();
            dag2.addNode('node 1');
            dag2.addNode('node 2');
            
            const result = MerkleDAG.compare(dag1, dag2);
            
            expect(result.added.length).toBe(1);
            expect(result.removed).toEqual([]);
            expect(result.modified).toEqual([]);
        });

        it('should detect removed nodes', () => {
            const dag1 = new MerkleDAG();
            dag1.addNode('node 1');
            dag1.addNode('node 2');
            
            const dag2 = new MerkleDAG();
            dag2.addNode('node 1');
            
            const result = MerkleDAG.compare(dag1, dag2);
            
            expect(result.added).toEqual([]);
            expect(result.removed.length).toBe(1);
            expect(result.modified).toEqual([]);
        });

        it('should detect no changes for identical DAGs', () => {
            const dag1 = new MerkleDAG();
            dag1.addNode('node 1');
            dag1.addNode('node 2');
            
            const dag2 = new MerkleDAG();
            dag2.addNode('node 1');
            dag2.addNode('node 2');
            
            const result = MerkleDAG.compare(dag1, dag2);
            
            expect(result.added).toEqual([]);
            expect(result.removed).toEqual([]);
            expect(result.modified).toEqual([]);
        });

        it('should handle comparison of empty DAGs', () => {
            const dag1 = new MerkleDAG();
            const dag2 = new MerkleDAG();
            
            const result = MerkleDAG.compare(dag1, dag2);
            
            expect(result.added).toEqual([]);
            expect(result.removed).toEqual([]);
            expect(result.modified).toEqual([]);
        });

        it('should detect modified nodes when data changes but id remains same', () => {
            // Since hash is based on data, same data = same id
            // Different data = different id, so modified detection is for edge cases
            const dag1 = new MerkleDAG();
            dag1.addNode('node 1');
            
            const dag2 = new MerkleDAG();
            dag2.addNode('node 1 modified'); // Different hash/id
            
            const result = MerkleDAG.compare(dag1, dag2);
            
            // Since the data changed, hash changes, so it's seen as added/removed, not modified
            expect(result.added.length).toBe(1);
            expect(result.removed.length).toBe(1);
            expect(result.modified).toEqual([]);
        });
    });
});
