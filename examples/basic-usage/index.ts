import { Context, HologresVectorDatabase, AstCodeSplitter, LangChainCodeSplitter } from 'code-context-core-hologres';
import { envManager } from 'code-context-core-hologres';
import * as path from 'path';

// Try to load .env file
try {
    require('dotenv').config();
} catch (error) {
    // dotenv is not required, skip if not installed
}

async function main() {
    console.log('🚀 Context Real Usage Example');
    console.log('===============================');

    try {
        // 1. Choose Vector Database implementation
        const hologresHost = envManager.get('HOLOGRES_HOST') || 'localhost';
        const hologresPort = parseInt(envManager.get('HOLOGRES_PORT') || '80', 10);
        const hologresDatabase = envManager.get('HOLOGRES_DATABASE') || 'postgres';
        const hologresUser = envManager.get('HOLOGRES_USER') || '';
        const hologresPassword = envManager.get('HOLOGRES_PASSWORD') || '';
        const splitterType = envManager.get('SPLITTER_TYPE')?.toLowerCase() || 'ast';

        console.log(`🔌 Connecting to Hologres at: ${hologresHost}:${hologresPort}`);

        const vectorDatabase = new HologresVectorDatabase({
            host: hologresHost,
            port: hologresPort,
            database: hologresDatabase,
            user: hologresUser,
            password: hologresPassword,
        });

        // 2. Create Context instance
        let codeSplitter;
        if (splitterType === 'langchain') {
            codeSplitter = new LangChainCodeSplitter(1000, 200);
        } else {
            codeSplitter = new AstCodeSplitter(2500, 300);
        }
        const context = new Context({
            vectorDatabase,
            codeSplitter,
            supportedExtensions: ['.ts', '.js', '.py', '.java', '.cpp', '.go', '.rs']
        });

        // 3. Check if index already exists and clear if needed
        console.log('\n📖 Starting to index codebase...');
        const codebasePath = path.join(__dirname, '../..'); // Index entire project

        // Check if index already exists
        const hasExistingIndex = await context.hasIndex(codebasePath);
        if (hasExistingIndex) {
            console.log('🗑️  Existing index found, clearing it first...');
            await context.clearIndex(codebasePath);
        }

        // Index with progress tracking
        const indexStats = await context.indexCodebase(codebasePath);

        // 4. Show indexing statistics
        console.log(`\n📊 Indexing stats: ${indexStats.indexedFiles} files, ${indexStats.totalChunks} code chunks`);

        // 5. Perform semantic search
        console.log('\n🔍 Performing semantic search...');

        const queries = [
            'vector database operations',
            'code splitting functions',
            'embedding generation',
            'typescript interface definitions'
        ];

        for (const query of queries) {
            console.log(`\n🔎 Search: "${query}"`);
            const results = await context.semanticSearch(codebasePath, query, 3, 0.3);

            if (results.length > 0) {
                results.forEach((result, index) => {
                    console.log(`   ${index + 1}. Similarity: ${(result.score * 100).toFixed(2)}%`);
                    console.log(`      File: ${path.join(codebasePath, result.relativePath)}`);
                    console.log(`      Language: ${result.language}`);
                    console.log(`      Lines: ${result.startLine}-${result.endLine}`);
                    console.log(`      Preview: ${result.content.substring(0, 100)}...`);
                });
            } else {
                console.log('   No relevant results found');
            }
        }

        console.log('\n🎉 Example completed successfully!');

    } catch (error) {
        console.error('❌ Error occurred:', error);

        // Provide detailed error diagnostics
        if (error instanceof Error) {
            if (error.message.includes('API key')) {
                console.log('\n💡 Please make sure to set the correct OPENAI_API_KEY environment variable');
                console.log('   Example: export OPENAI_API_KEY="your-actual-api-key"');
            } else if (error.message.includes('Hologres') || error.message.includes('connect')) {
                console.log('\n💡 Please make sure Hologres service is running');
                console.log('   - Default host: localhost');
                console.log('   - Can be modified via HOLOGRES_HOST environment variable');
            }

            console.log('\n💡 Environment Variables:');
            console.log('   - OPENAI_API_KEY: Your OpenAI API key (required)');
            console.log('   - OPENAI_BASE_URL: Custom OpenAI API endpoint (optional)');
            console.log('   - HOLOGRES_HOST: Hologres server host (required)');
            console.log('   - HOLOGRES_PORT: Hologres server port (default: 80)');
            console.log('   - HOLOGRES_DATABASE: Hologres database name (required)');
            console.log('   - HOLOGRES_USER: Hologres user (required)');
            console.log('   - HOLOGRES_PASSWORD: Hologres password (required)');
            console.log('   - SPLITTER_TYPE: Code splitter type - "ast" or "langchain" (default: ast)');
        }

        process.exit(1);
    }
}

// Run main program
if (require.main === module) {
    main().catch(console.error);
}

export { main };
