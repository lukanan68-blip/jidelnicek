import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // čas sestavení, aby šlo v aplikaci poznat, jestli je načtená nejnovější verze
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
});
