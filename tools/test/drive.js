// Drives the real Wolf TV (Electron) in a virtual screen and runs a list of steps.
// Usage (Linux, from the repo root):  xvfb-run -a -s "-screen 0 1600x900x24" node tools/test/drive.js '<steps JSON>'
// Steps: ["shot", name, waitMs] screenshot to tools/test/out/<name>.png · ["key", "F3", waitMs] · ["eval", "js in the page", waitMs]
//        ["node", "async ({page}) => ...", waitMs] (Node side, e.g. fetch the MCP server)
// Env: WOLF_GL=1 uses software WebGL (needed for the camera / MediaPipe); WOLF_HOME sets a fake home (default tools/test/home).
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
let pw; try { pw = require('playwright'); } catch { pw = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright'); }
const { spawn } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const el = spawn(path.join(ROOT, 'node_modules/electron/dist/electron'), [ROOT, '--no-sandbox', ...(process.env.WOLF_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--disable-gpu']), '--remote-debugging-port=9334', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], { env: { ...process.env, ELECTRON_DISABLE_SANDBOX: '1', HOME: process.env.WOLF_HOME || path.join(__dirname, 'home') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let mainLog = ''; el.stdout.on('data', (d) => mainLog += d); el.stderr.on('data', (d) => mainLog += d);
  await sleep(9000);
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9334');
  const page = browser.contexts()[0].pages().find((p) => /index\.html/.test(p.url())) || browser.contexts()[0].pages()[0];
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, `${n}.png`) }); };
  const steps = JSON.parse(process.argv[2] || '[]');
  for (const [kind, arg, wait] of steps) {
    try {
      if (kind === 'shot') await shot(arg);
      else if (kind === 'key') await page.keyboard.press(arg);
      else if (kind === 'eval') console.log('EVAL', JSON.stringify(await page.evaluate(arg)).slice(0, 600));
      else if (kind === 'node') console.log('NODE', String(await (eval(arg))({ page })).slice(0, 1500));
    } catch (e) { console.log('STEP ERR', kind, arg, e.message); }
    await sleep(wait || 600);
  }
  console.log('RENDERER ERRORS:', errs.length ? errs.slice(0, 15).join('\n  ') : 'none');
  console.log('MAIN LOG (errors):', mainLog.split('\n').filter((l) => /error|Error|wolf/i.test(l) && !/dbus|gpu_process|zygote|GPU process|viz_main|SharedImage|command_buffer|Fontconfig/.test(l)).slice(0, 20).join('\n  '));
  try { await browser.close(); } catch {}
  el.kill('SIGKILL');
  process.exit(0);
})();
