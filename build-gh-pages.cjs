const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const outDir = path.resolve('dist-gh-pages');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Copy public assets, including the optimized 50 fps WebP frame sequence.
copyDir('public', outDir);

let bodyHtml = fs.readFileSync('src/padrinhos/page.html', 'utf8');
bodyHtml = bodyHtml.replace(/"\/padrinhos-avatar\.webp"/g, '"./padrinhos-avatar.webp"');

const padrinhosCss = fs.readFileSync('src/padrinhos/padrinhos.css', 'utf8');
const overridesCss = fs.readFileSync('src/padrinhos/padrinhos-overrides.css', 'utf8');
const cssContent = `${padrinhosCss}\n${overridesCss}`;
const cssHash = crypto.createHash('sha256').update(cssContent).digest('hex').slice(0, 8);
const cssFileName = `padrinhos-${cssHash}.css`;
fs.writeFileSync(path.join(outDir, cssFileName), cssContent);

// Compile the same controller imported by the app; do not keep a second handwritten copy here.
const localTsc = path.resolve('node_modules/.bin/tsc');
const tscCommand = fs.existsSync(localTsc) ? localTsc : 'tsc';
const compile = spawnSync(
  tscCommand,
  [
    path.resolve('src/padrinhos/burger-scrub.ts'),
    '--target', 'ES2020',
    '--module', 'ES2020',
    '--lib', 'DOM,ES2020',
    '--rootDir', path.resolve('src/padrinhos'),
    '--skipLibCheck',
    '--noEmitOnError',
    '--removeComments',
    '--outDir', outDir,
  ],
  { stdio: 'inherit' },
);
if (compile.error) throw compile.error;
if (compile.status !== 0) {
  throw new Error(`TypeScript compilation failed with exit code ${compile.status ?? 'unknown'}`);
}

const compiledControllerPath = path.join(outDir, 'burger-scrub.js');
if (!fs.existsSync(compiledControllerPath)) {
  throw new Error(`Expected compiled controller at ${compiledControllerPath}`);
}
const controllerScript = `${fs.readFileSync(compiledControllerPath, 'utf8')}\nstartBurgerScrub();\n`;
const scriptHash = crypto.createHash('sha256').update(controllerScript).digest('hex').slice(0, 8);
const scriptFileName = `burger-scrub-${scriptHash}.js`;
fs.writeFileSync(path.join(outDir, scriptFileName), controllerScript);
fs.rmSync(compiledControllerPath);

const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script>
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("pageshow", () => window.scrollTo(0, 0), { once: true });
  </script>
  <title>Padrinhos — Smash com crosta e personalidade</title>
  <meta name="description" content="Padrinhos Smash Original — smash com crosta e personalidade em Brasília." />
  <meta property="og:title" content="Padrinhos — Smash com crosta e personalidade" />
  <meta property="og:description" content="Padrinhos Smash Original — smash com crosta e personalidade em Brasília." />
  <meta name="theme-color" content="#F6F0E8" />
  <link rel="icon" type="image/webp" href="./padrinhos-avatar.webp" />
  <link rel="apple-touch-icon" href="./padrinhos-avatar.webp" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=DM+Sans:wght@400;500;600;700;800&display=swap" />
  <link rel="stylesheet" href="./${cssFileName}" />
  <link rel="modulepreload" href="./${scriptFileName}" />
</head>
<body>
${bodyHtml}
<script type="module" src="./${scriptFileName}"></script>
</body>
</html>`;

fs.writeFileSync(path.join(outDir, 'index.html'), fullHtml);
fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
console.log(`Build static gh-pages completed with ${scriptFileName}.`);
