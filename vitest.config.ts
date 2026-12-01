import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // the outlines read the XML with the browser's DOMParser
    environment: 'jsdom',
    include: ['test/**/*.test.ts']
  }
});
