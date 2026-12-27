import fs from 'node:fs';
import path from 'node:path';

const buildDir = path.resolve('build');
const htmlPath = path.join(buildDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

// Remove qualquer <meta http-equiv="content-security-policy"> injetado
html = html.replace(/<meta[^>]*http-equiv=["']?content-security-policy["']?[^>]*>/gi, '');

// Extrai o primeiro <script> inline (sem src)
const inlineScriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i;
const match = html.match(inlineScriptRegex);

if (match) {
	let code = match[1].trim();

	// 1) Declaração global em strict mode (ES module)
	code = code.replace(
		/(__sveltekit_[a-zA-Z0-9_]+)\s*=/g,
		'globalThis.$1 = window.$1 ='
	);

	// 2) Em module scripts, document.currentScript é null; aponta para o wrapper real
	code = code.replace(
		/document\.currentScript\.parentElement/g,
		'document.querySelector(\'body > div[style*="display: contents"]\') ?? document.querySelector(\'body > div\') ?? document.body'
	);

	// 3) Evita falha silenciosa no boot/hidratação
	code = code.replace(
		/\);\s*\}\s*\)\s*;?\s*$/,
		');\n\t\t\t\t\t}).catch((err) => console.error("init.js boot error:", err));\n\t\t\t\t}'
	);

	fs.writeFileSync(path.join(buildDir, 'init.js'), code + '\n', 'utf8');
	html = html.replace(match[0], '<script type="module" src="./init.js"></script>');
}

fs.writeFileSync(htmlPath, html, 'utf8');