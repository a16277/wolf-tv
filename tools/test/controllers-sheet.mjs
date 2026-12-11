import { createRequire } from 'module'; const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(req('child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
const { controllerSvg } = await import(new URL('../../renderer/wolf/controllers.js', import.meta.url).href);
const kinds = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 520 } });
await p.setContent(`<body style="margin:0;background:radial-gradient(circle at 30% 40%,#3a4560,#12151d);display:flex;gap:30px;align-items:center;justify-content:center;height:520px;color:#fff"><style>svg{width:${Math.floor(1300/kinds.length)}px;height:auto}</style>${kinds.map(k=>controllerSvg(k)).join('')}</body>`);
await p.screenshot({ path: new URL('./out/controllers.png', import.meta.url).pathname }); await b.close();
