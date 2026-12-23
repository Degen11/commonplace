import reactHooks from 'eslint-plugin-react-hooks';

export default [
  reactHooks.configs.flat['recommended-latest'],
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      // Browser globals src/ uses. Listed so no-undef can catch a component or
      // icon used without its import, which otherwise only fails on render.
      globals: Object.fromEntries([
        'window', 'document', 'Path2D', 'navigator', 'localStorage', 'sessionStorage', 'performance', 'console', 'crypto', 'global',
        'fetch', 'URL', 'AbortController', 'DOMException', 'atob', 'btoa', 'TextEncoder', 'TextDecoder',
        'Blob', 'File', 'FileReader', 'Event', 'CustomEvent', 'MouseEvent', 'StorageEvent', 'DataTransfer', 'Element',
        'IntersectionObserver', 'MutationObserver', 'ResizeObserver',
        'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
      ].map(name => [name, 'readonly'])),
    },
    rules: {
      'no-undef': 'error',
      // House style: no sparkle icons, on AI features or anywhere else
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'lucide-react',
          importNames: ['Sparkle', 'Sparkles', 'Wand2', 'WandSparkles', 'Stars'],
          message: 'No sparkle icons. Pick one that shows what the feature does.',
        }],
      }],
    },
  },
  // Serverless functions — plain Node, no React. Core correctness rules only
  // (no @eslint/js dependency), with the runtime globals the endpoints use.
  {
    files: ['api/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        Headers: 'readonly',
        AbortSignal: 'readonly',
        AbortController: 'readonly',
        Buffer: 'readonly',
        globalThis: 'readonly',
        crypto: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
];
