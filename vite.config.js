import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import legacy from '@vitejs/plugin-legacy'
import { transformAsync } from '@babel/core'
import { minify as terserMinify } from 'terser'

function transpileLegacyPolyfills() {
  return {
    name: 'legacy-polyfills-es5',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, bundle) {
      const polyfillChunks = Object.entries(bundle).filter(
        ([fileName, output]) =>
          output.type === 'chunk' && fileName.includes('polyfills-legacy-'),
      )
      if (polyfillChunks.length === 0) {
        const hasLegacyChunks = Object.keys(bundle).some((fileName) =>
          fileName.includes('-legacy-'),
        )
        if (hasLegacyChunks) {
          throw new Error('Legacy polyfill chunk was not generated.')
        }
        return
      }

      for (const [, chunk] of polyfillChunks) {
        const transpiled = await transformAsync(chunk.code, {
          babelrc: false,
          configFile: false,
          presets: [['@babel/preset-env', { targets: { ie: '11' }, modules: false }]],
        })
        if (!transpiled || !transpiled.code) {
          throw new Error('Failed to transpile legacy polyfills for IE 11.')
        }

        const minified = await terserMinify(transpiled.code, {
          ecma: 5,
          compress: { ecma: 5 },
          format: { ecma: 5 },
        })
        if (!minified.code) {
          throw new Error('Failed to minify legacy polyfills for IE 11.')
        }
        chunk.code = minified.code
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    legacy({
      targets: ['ie 11', 'chrome 45', 'firefox 40', 'safari 9'],
      additionalLegacyPolyfills: [
        'whatwg-fetch',
        'url-polyfill',
        'abortcontroller-polyfill/dist/abortcontroller-polyfill-only',
      ],
    }),
    transpileLegacyPolyfills(),
  ],
  build: {
    minify: 'terser',
    terserOptions: {
      ecma: 5,
      compress: { ecma: 5 },
      format: { ecma: 5 },
    },
    // Keep legacy fallback declarations before modern CSS values.
    cssMinify: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|scheduler|react-router|react-router-dom|react-helmet-async)(?:[\\/]|$)/,
              priority: 30,
            },
            {
              name: 'xlsx-vendor',
              test: /node_modules[\\/]xlsx[\\/]/,
              priority: 25,
            },
            {
              name: 'supabase-vendor',
              test: /node_modules[\\/]@supabase[\\/]/,
              priority: 20,
            },
            {
              name: 'export-vendor',
              test: /node_modules[\\/](?:html-to-image|jszip|qrcode\.react)(?:[\\/]|$)/,
              priority: 15,
            },
            {
              name: 'vendor',
              test: /node_modules[\\/]/,
              maxSize: 400 * 1024,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
