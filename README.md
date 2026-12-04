# TokenScale

Static, client-side AI and Cloud Infrastructure FinOps simulator suite built with Astro 5 and TypeScript. Estimate LLM API and prompt-caching spend, local GPU VRAM and KV-cache sizing, self-hosted GPU vs API break-even volume, cloud object storage egress cliffs, RAG vector database TCO, and realtime voice AI pipeline costs with zero backend uploads.

Live site: https://tokenscale.pages.dev/

## Simulators & Directories

- **LLM API & Prompt Caching Cost Simulator** (`/llm-api-cost-calculator/`): Compare 18 frontier and open-weight models across prompt cache hit rates, reasoning multipliers, Batch API discounts, and long-context pricing cliffs.
- **Model Pricing Directory & Head-to-Head Comparisons** (`/models/`, `/compare/*`): Per-model token calculators and side-by-side workload comparisons generated from `src/data/pricing-2026.json`.
- **Local LLM GPU VRAM Calculator** (`/llm-vram-calculator/`): Dense and MoE weight quantization, GQA KV-cache sizing, concurrency overhead, and multi-GPU / Apple Silicon fit tables.
- **Self-Hosted GPU vs API Break-Even** (`/gpu-vs-api-breakeven/`): Crossover volume modeling across B200, H200, H100, L40S, A100, and RTX 4090 instances.
- **Cloud Storage & Egress Comparator** (`/cloud-egress-calculator/`): Cloudflare R2, Backblaze B2, AWS S3 + CloudFront, and GCS monthly cost curves.
- **RAG Vector & Voice AI Cost Simulators** (`/rag-vector-cost-calculator/`, `/voice-ai-cost-calculator/`): Vector index quantization/QPS modeling and cascaded STT+LLM+TTS vs native Speech-to-Speech per-minute economics.

## Local development

```bash
npm install
npm test
npm run build
npm run audit
```
