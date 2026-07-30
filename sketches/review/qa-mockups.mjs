const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForTarget() {
  for (let i = 0; i < 30; i++) {
    try {
      const targets = await fetch('http://127.0.0.1:9224/json/list').then((r) => r.json());
      const page = targets.find((target) => target.type === 'page' && target.url.includes('127.0.0.1:4173'));
      if (page) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error('CDP target did not become ready');
}

const target = await waitForTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) {
    reject(new Error(JSON.stringify(message.error)));
  } else {
    resolve(message.result);
  }
};
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

const variants = ['001-signal-board', '002-sideline-split', '003-ticker-deck'];
for (const variant of variants) {
  await send('Page.navigate', { url: `http://127.0.0.1:4173/sketches/${variant}/index.html` });
  await sleep(500);
  const checks = await evaluate(`(() => {
    const trendButton = document.querySelectorAll('.trend-toggle')[1];
    const trendRow = trendButton.closest('tr').nextElementSibling;
    trendButton.click();
    const trendOpened = trendRow.classList.contains('open') && trendButton.getAttribute('aria-expanded') === 'true';
    const apply = document.querySelector('.apply');
    apply.click();
    const applyConfirmed = document.querySelector('.apply-status').textContent.includes('4 feeds applied');
    const fade = document.querySelector('[data-sort="fade"]');
    fade.click();
    const firstGap = Number(document.querySelector('tbody tr.player').dataset.gap);
    return {
      title: document.title,
      logoLoaded: document.querySelector('.logo').complete && document.querySelector('.logo').naturalWidth > 0,
      cssLoaded: getComputedStyle(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)',
      navReady: document.body.dataset.variant !== 'split' || (
        document.querySelector('.product-nav-link')?.textContent.trim() === 'ADP' &&
        document.querySelector('.product-nav-link')?.getAttribute('aria-current') === 'page'
      ),
      trendOpened,
      applyConfirmed,
      fadeSorted: firstGap === -10.9,
      jsErrors: window.__mockupErrors || []
    };
  })()`);
  const passed = checks.logoLoaded && checks.cssLoaded && checks.navReady && checks.trendOpened && checks.applyConfirmed && checks.fadeSorted;
  console.log(JSON.stringify({ variant, passed, ...checks }));
  if (!passed) process.exitCode = 1;
}
ws.close();
