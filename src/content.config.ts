import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const lessons = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/lessons' }),
  schema: z.object({
    summary: z.string(),
    /** Shown in the lesson header: what the reader can answer after the lesson. */
    questions: z.array(z.string()).optional(),
    requires: z.array(z.string()).default([]),
  }),
});

export const collections = { lessons };
