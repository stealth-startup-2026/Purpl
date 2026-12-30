// For tests only: lets plain `node --test` follow the site's "@/..." and extensionless imports to the .ts files.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    const ours = specifier.startsWith('@/') ? new URL(specifier.slice(2), root)
      : /^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:') ? new URL(specifier, context.parentURL) : null;
    if (ours && !/\.\w+$/.test(ours.pathname)) {
      for (const end of ['.ts', '/index.ts']) {
        const file = new URL(ours.pathname + end, ours);
        if (existsSync(fileURLToPath(file))) return next(file.href, context);
      }
    }
    return next(specifier, context);
  },
});
