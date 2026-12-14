import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {transformSync} from 'esbuild';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {build, defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function convertToAppsScriptHtml(rawHtml: string): string {
  let html = rawHtml.replace(/<style\b[^>]*>/gi, '<style>');
  const scriptOpenMatch = /<script\b[^>]*type=["']module["'][^>]*>/i.exec(html);
  if (scriptOpenMatch && typeof scriptOpenMatch.index === 'number') {
    const startIdx = scriptOpenMatch.index;
    const contentStart = startIdx + scriptOpenMatch[0].length;
    const closeIdx = html.indexOf('</script>', contentStart);
    if (closeIdx !== -1) {
      let jsCode = html.slice(contentStart, closeIdx);
      try {
        const minified = transformSync(jsCode, {
          loader: 'js',
          minify: true,
          target: 'es2020',
          format: 'iife',
        });
        if (minified.code) {
          jsCode = minified.code;
        }
      } catch {
        jsCode = `(function(){\n${jsCode}\n})();`;
      }
      jsCode = jsCode.replace(/<\/script/gi, '<\\/script');
      const beforeScript = html.slice(0, startIdx);
      const afterScript = html.slice(closeIdx + '</script>'.length);
      html = `${beforeScript}${afterScript}`;
      const bodyCloseIdx = html.lastIndexOf('</body>');
      const classicScriptTag = `<script>\n${jsCode}\n</script>\n`;
      if (bodyCloseIdx !== -1) {
        html = `${html.slice(0, bodyCloseIdx)}${classicScriptTag}${html.slice(bodyCloseIdx)}`;
      } else {
        html = `${html}\n${classicScriptTag}`;
      }
    }
  }
  return html;
}

function buildWebIndexHtml(appsScriptHtml: string, existingWebIndexPath: string): string {
  const defaultDriveLink =
    'https://drive.google.com/file/d/15c2eJL4l4EfpeJn-ggnHZxgympVvtR1b/view?usp=drivesdk';
  let activeLogoFileLink = defaultDriveLink;
  if (fs.existsSync(existingWebIndexPath)) {
    const prevWebHtml = fs.readFileSync(existingWebIndexPath, 'utf-8');
    const prevMatch = /var\s+WEB_INDEX_LOGO_FILE_LINK\s*=\s*"([^"]+)"/.exec(prevWebHtml);
    if (prevMatch && prevMatch[1] && prevMatch[1].trim()) {
      activeLogoFileLink = prevMatch[1].trim();
    }
  }

  let html = appsScriptHtml;
  const configBanner = [
    '',
    '    <!-- ========================================================================',
    '         >>> [TUKAR DI SINI / CHANGE LOGO LINK HERE] <<<',
    '         Tampal link fail Google Drive untuk Logo Banner di baris bawah ini',
    '         (cth: https://drive.google.com/file/d/FILE_ID/view?usp=drivesdk)',
    '         atau URL gambar terus (https://...).',
    '         ======================================================================== -->',
    '    <script>',
    `      var WEB_INDEX_LOGO_FILE_LINK = "${activeLogoFileLink.replace(/"/g, '\\"')}";`,
    '    </script>',
    '',
  ].join('\n');

  if (html.includes('<style>')) {
    html = html.replace('<style>', `${configBanner}    <style>`);
  }

  const helper =
    'var __DEFAULT_DRIVE_ID__="15c2eJL4l4EfpeJn-ggnHZxgympVvtR1b",' +
    '__RAW_WEB_LOGO__=typeof WEB_INDEX_LOGO_FILE_LINK!=="undefined"&&String(WEB_INDEX_LOGO_FILE_LINK).trim()?String(WEB_INDEX_LOGO_FILE_LINK).trim():"https://drive.google.com/file/d/"+__DEFAULT_DRIVE_ID__+"/view?usp=drivesdk";' +
    'function __extractWebLogoId(u){var s=String(u||"").trim();if(!s)return"";' +
    'var m=s.match(/https?:\\/\\/drive\\.google\\.com\\/file\\/d\\/([a-zA-Z0-9_-]+)/i)' +
    '||s.match(/https?:\\/\\/drive\\.google\\.com\\/(?:open|uc)\\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i)' +
    '||s.match(/https?:\\/\\/lh3\\.googleusercontent\\.com\\/d\\/([a-zA-Z0-9_-]+)/i);' +
    'return m&&m[1]?m[1]:""}' +
    'var __CUSTOM_WEB_LOGO_ID__=__extractWebLogoId(__RAW_WEB_LOGO__),' +
    '__DRIVE_LOGO_DIRECT__=__CUSTOM_WEB_LOGO_ID__?"https://lh3.googleusercontent.com/d/"+__CUSTOM_WEB_LOGO_ID__:__RAW_WEB_LOGO__,' +
    '__DRIVE_LOGO_FALLBACK__=__CUSTOM_WEB_LOGO_ID__?"https://drive.google.com/uc?export=view&id="+__CUSTOM_WEB_LOGO_ID__:__DRIVE_LOGO_DIRECT__;' +
    'function __normalizeDriveLogoUrl(u){if(!u)return __DRIVE_LOGO_DIRECT__;var s=String(u).trim();' +
    'if(!s||s.startsWith("/assets/")||s.indexOf("RefineUpgrade_Logo_7d07d3af")!==-1)return __DRIVE_LOGO_DIRECT__;' +
    'var id=__extractWebLogoId(s);' +
    'if(id===__DEFAULT_DRIVE_ID__&&__RAW_WEB_LOGO__.indexOf(__DEFAULT_DRIVE_ID__)===-1)return __DRIVE_LOGO_DIRECT__;' +
    'return id?"https://lh3.googleusercontent.com/d/"+id:s}';

  html = html.replace(/<script>\s*\(\(\)=>\{/, `<script>(()=>{${helper}`);

  html = html.replace(
    /var DEFAULT_BANNER_LOGO_URL = "https:\/\/ais-pre-7tcn55bgofr3n6meysstl3[^"]*\/assets\/aistudio\/RefineUpgrade_Logo_7d07d3af\.jpg";/,
    'var DEFAULT_BANNER_LOGO_URL = "${__DRIVE_LOGO_DIRECT__}";',
  );

  const logoVarMatch = html.match(/var ([A-Za-z0-9_$]+)="\/assets\/aistudio\/RefineUpgrade_Logo_7d07d3af\.jpg"/);
  if (logoVarMatch) {
    const logoVar = logoVarMatch[1];
    html = html.replace(
      `var ${logoVar}="/assets/aistudio/RefineUpgrade_Logo_7d07d3af.jpg"`,
      `var ${logoVar}=__DRIVE_LOGO_DIRECT__`,
    );

    const initLogoRegex = new RegExp(
      `logoUrl:([A-Za-z0-9_$]+)\\?${logoVar}:([A-Za-z0-9_$]+)\\.logoUrl\\|\\|"\\/assets\\/aistudio\\/RefineUpgrade_Logo_7d07d3af\\.jpg"`,
    );
    html = html.replace(
      initLogoRegex,
      `logoUrl:$1||String($2.logoUrl||"").startsWith("/assets/")?${logoVar}:__normalizeDriveLogoUrl($2.logoUrl)`,
    );

    const fallbackSrcRegex = new RegExp(
      `([A-Za-z0-9_$]+)&&([A-Za-z0-9_$]+)\\.logoUrl==="\\/assets\\/aistudio\\/RefineUpgrade_Logo_7d07d3af\\.jpg"\\?\\x60https:\\/\\/ais-pre-7tcn55bgofr3n6meysstl3[^\\x60]*\\$\\{${logoVar}\\}\\x60:\\2\\.logoUrl`,
    );
    html = html.replace(
      fallbackSrcRegex,
      `$1&&$2.logoUrl===${logoVar}?__DRIVE_LOGO_FALLBACK__:__normalizeDriveLogoUrl($2.logoUrl)`,
    );

    const onErrorRegex =
      /onError:\(\)=>\{!([A-Za-z0-9_$]+)&&\(([A-Za-z0-9_$]+)\|\|([A-Za-z0-9_$]+)\.logoUrl==="\/assets\/aistudio\/RefineUpgrade_Logo_7d07d3af\.jpg"\)\?([A-Za-z0-9_$]+)\(!0\):([A-Za-z0-9_$]+)\(!0\)\}/;
    html = html.replace(onErrorRegex, `onError:()=>{!$1&&($2||$3.logoUrl===${logoVar})?$4(!0):$5(!0)}`);
  }

  html = html.replace(
    /\(([A-Za-z0-9_$]+)\.logoUrl\.startsWith\("http"\)\|\|\1\.logoUrl\.startsWith\("\/"\)\)\?\1\.logoUrl:""/g,
    '($1.logoUrl.startsWith("http")||$1.logoUrl.startsWith("/"))?__normalizeDriveLogoUrl($1.logoUrl):""',
  );

  return html;
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ and emits GAS-compatible single-file appsscript-index.html + web-index.html
      // so dist/index.html stays a clean standard Vite HTML entry point for AI Studio sharing.
      {
        name: 'copy-unbundled-src-assets-and-gas-html',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error || process.env.GAS_SINGLEFILE_BUILD === 'true') {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const gasTmpDir = path.resolve(rootDir, '.dist-gas-tmp');
          process.env.GAS_SINGLEFILE_BUILD = 'true';
          try {
            await build({
              configFile: false,
              root: rootDir,
              plugins: [react(), tailwindcss(), viteSingleFile()],
              resolve: {
                alias: {
                  '@': path.resolve(rootDir, '.'),
                },
              },
              build: {
                outDir: gasTmpDir,
                emptyOutDir: true,
              },
              logLevel: 'silent',
            });
            const builtGasIndex = path.resolve(gasTmpDir, 'index.html');
            const gasHtml = path.resolve(distDir, 'appsscript-index.html');
            const webIndexPath = path.resolve(rootDir, 'web-index.html');
            if (fs.existsSync(builtGasIndex)) {
              const rawHtml = fs.readFileSync(builtGasIndex, 'utf-8');
              const appsScriptHtml = convertToAppsScriptHtml(rawHtml);
              fs.writeFileSync(gasHtml, appsScriptHtml, 'utf-8');
              fs.writeFileSync(webIndexPath, buildWebIndexHtml(appsScriptHtml, webIndexPath), 'utf-8');
            }
          } finally {
            delete process.env.GAS_SINGLEFILE_BUILD;
            fs.rmSync(gasTmpDir, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'serve-gas-singlefile-in-dev',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/appsscript-index.html', async (_req, res, next) => {
            try {
              const gasHtml = path.resolve(rootDir, 'dist/appsscript-index.html');
              if (!fs.existsSync(gasHtml)) {
                await build({logLevel: 'silent'});
              }
              if (fs.existsSync(gasHtml)) {
                res.statusCode = 200;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store');
                res.end(fs.readFileSync(gasHtml, 'utf-8'));
                return;
              }
            } catch (err) {
              console.error('Failed to serve appsscript-index.html:', err);
            }
            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
