import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import expressiveCode from 'astro-expressive-code';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://kiran-system-design.vercel.app',
  // Merged lessons. Keep old URLs working.
  redirects: {
    '/learn/ai/a0-orientation/how-ai-interviews-differ': '/learn/ai/a0-orientation/ai-design-method/',
    '/learn/ai/a1-model-function/scaling-laws': '/learn/ai/e2-training/scaling-laws/',
    '/learn/ai/a2-inference-cost/kv-cache': '/learn/ai/a2-inference-cost/gpu-memory-math/',
    '/learn/ai/a9-llmops/provider-failover': '/learn/ai/a3-llm-apis/multi-provider-gateway/',
    '/learn/ai/a9-llmops/cost-engineering': '/learn/ai/a3-llm-apis/cost-metering/',
    '/learn/ai/a3-llm-apis/realtime-apis': '/learn/ai/a12-multimodal/speech-pipeline/',
    '/learn/ai/a4-context/long-documents': '/learn/ai/a5-rag/graphrag-longctx/',
    '/learn/ai/a6-agents/long-running-context': '/learn/ai/a4-context/compaction/',
    '/learn/ai/a7-agents-prod/loop-control': '/learn/ai/a6-agents/agent-loop/',
    '/learn/ai/a7-agents-prod/multi-agent-orchestration': '/learn/ai/a6-agents/subagents/',
    '/learn/backend/09-patterns/large-blobs': '/learn/backend/08-technologies/blob-storage/',
    '/learn/backend/05-caching/cache-placement': '/learn/backend/05-caching/why-cache/',
    '/learn/ai/a15-craft/model-migration': '/learn/ai/a9-llmops/versioning/',
    '/learn/ai/a10-safety/lethal-trifecta': '/learn/ai/a10-safety/prompt-injection/',
    '/learn/ai/e1-classic-ml/training-serving-skew': '/learn/ai/e1-classic-ml/features-store/',
    '/learn/ai/e2-training/llama3-reliability': '/learn/ai/e2-training/failures-at-scale/',
    '/learn/ai/a4-context/cache-friendly-layout': '/learn/ai/a2-inference-cost/prompt-caching/',
    '/learn/ai/a15-craft/driving-coding-agents': '/learn/backend/13-building-with-ai/driving-coding-agents/',
  },
  integrations: [
    react(),
    expressiveCode(),
    mdx(),
    // Leave out the component demo page and the old /learn/<id>/ URLs, which only redirect.
    sitemap({ filter: (page) => !/\/kit\/|\/learn\/(?!backend\/|ai\/)./.test(page) }),
  ],
  vite: {
    plugins: [tailwindcss()],
    // phonon-tts starts its own module worker and WebAssembly file by URL. Pre-bundling breaks those paths.
    optimizeDeps: { exclude: ['phonon-tts'] },
    worker: {
      format: 'es',
      // Browsers keep these files for a year, headers included, and block a worker whose saved copy lacks the headers in vercel.json.
      // If those headers change, change this name too.
      rolldownOptions: { output: { entryFileNames: '_astro/[name]-isolated-[hash].js', chunkFileNames: '_astro/[name]-isolated-[hash].js' } },
    },
  },
});
