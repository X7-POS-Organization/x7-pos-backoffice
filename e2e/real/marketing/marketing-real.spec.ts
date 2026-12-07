// E2E real del Marketing System (Growth): NavHub de marketing, Marketing Campaigns, Marketing
// Automations, Automation Actions y Campaign Audience. Chromium contra la API NestJS y Postgres,
// sin mocks. Lo levanta y apaga e2e/real/marketing/stack.mjs con los datos de seed.sql; no corre
// con `npm run test:e2e`.
//
// Cada pantalla y cada acción deja una captura (E2E_SHOTS). La ejecución falla ante cualquier
// error o aviso de consola, pageerror, respuesta HTTP >= 400 no provocada a propósito (>= 500
// nunca), desborde horizontal a 1440 px o a 390 px, títulos sin Poppins o iconos sin Material
// Symbols Outlined.
import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Locator, type Page, type Response } from '@playwright/test';

test.skip(process.env.E2E_MARKETING_REAL !== '1', 'Run through e2e/real/marketing/stack.mjs');
// Sin modo serial: si una prueba falla, las siguientes siguen corriendo (cada una abre su
// pantalla por URL) y una sola ejecución muestra todos los fallos.

const API = process.env.E2E_API ?? 'http://127.0.0.1:3131/api';
const SHOTS = process.env.E2E_SHOTS ?? 'test-results/marketing-real';
const ADMIN = { email: 'admin@harborbistro-e2e.com', password: 'E2eMarketingOwner123!' };

// Ids de seed.sql (ver su cabecera) y de lo que crea la prueba (secuencias tras el seed)
const MARKETING_HUB = '/app/marketing-system';
const screenPath = (featureId: string) => `${MARKETING_HUB}/${featureId}`;

let page: Page;
// Capturas <sección>-<paso>-<nombre>.png: la sección sale del título de la prueba, así un
// reinicio del worker tras un fallo no reinicia ni pisa la numeración.
const SECTIONS = [
  'the merchant admin opens',
  'NavHub:',
  'Campaigns:',
  'Automations:',
  'Automation Actions:',
  'Campaign Audience:',
  'Consistency:',
  'every marketing screen',
];
let section = '00';
let step = 0;
let totalShots = 0;

// ---- puertas de cero errores -------------------------------------------------------------

const gates = { console: [] as string[], pageErrors: [] as string[], http: [] as string[], serverErrors: [] as string[] };
const expectedFailures: Array<{ status: number; url: string; seen: number }> = [];
const expectedFailureUrls = new Set<string>();
const checks = { tables: 0, layoutDesktop: 0, layoutMobile: 0, fonts: 0, icons: 0, downloads: 0 };


function watch(p: Page) {
  p.on('console', (msg) => {
    const type = msg.type();
    if (type !== 'error' && type !== 'warning') return;
    const text = msg.text();
    if (/Failed to load resource/.test(text) && expectedFailureUrls.has(msg.location().url)) return;
    gates.console.push(`[${type}] ${text} @ ${msg.location().url}`);
  });
  p.on('pageerror', (err) => gates.pageErrors.push(`${err.message}\n${err.stack ?? ''}`));
  p.on('response', (res: Response) => {
    const status = res.status();
    if (status < 400) return;
    const url = res.url();
    const line = `${status} ${res.request().method()} ${url}`;
    if (status >= 500) {
      gates.serverErrors.push(line);
      return;
    }
    const expected = expectedFailures.find((e) => e.status === status && new URL(url).pathname.endsWith(e.url));
    if (expected) {
      expected.seen += 1;
      expectedFailureUrls.add(url);
    } else {
      gates.http.push(line);
    }
  });
}

const expectNoErrorsSoFar = (label: string) => {
  expect(gates.pageErrors, `pageerror after ${label}`).toEqual([]);
  expect(gates.serverErrors, `HTTP >= 500 after ${label}`).toEqual([]);
  expect(gates.http, `unexpected HTTP >= 400 after ${label}`).toEqual([]);
  expect(gates.console, `console errors/warnings after ${label}`).toEqual([]);
};

// ---- utilidades de pantalla --------------------------------------------------------------

const settle = async () => {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main .animate-spin')).toHaveCount(0, { timeout: 15_000 });
  // las vistas entran con una animación de opacidad
  await page.waitForTimeout(450);
};

const expectNoOverflow = async (label: string) => {
  const box = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(box.scroll, `horizontal overflow on ${label} at ${box.inner}px`).toBeLessThanOrEqual(box.inner);
  if (box.inner < 768) return;
  // A 1440 px ninguna tabla debe esconder columnas (p. ej. Actions) tras un scroll horizontal interno
  const clipped = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main table'))
      .map((table) => {
        const scroller = table.closest('.overflow-x-auto') as HTMLElement | null;
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 1) return null;
        return `${table.getAttribute('aria-label') ?? 'table'}: ${scroller.scrollWidth} > ${scroller.clientWidth}`;
      })
      .filter(Boolean),
  );
  expect(clipped, `tables scrolling horizontally on ${label} at ${box.inner}px`).toEqual([]);
  checks.tables += clipped.length === 0 ? 1 : 0;
};

/** Captura de toda la vista: el layout desplaza <main>, no el documento. */
const fullShot = async (path: string) => {
  const viewport = page.viewportSize()!;
  const extra = await page.evaluate(() => {
    const main = document.querySelector('main');
    return main ? Math.max(0, main.scrollHeight - main.clientHeight) : 0;
  });
  if (extra > 0) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height + extra });
    await page.waitForTimeout(150);
  }
  await page.screenshot({ path, fullPage: true });
  if (extra > 0) await page.setViewportSize(viewport);
};

/** Captura de la ventana tal cual (cajones y diálogos abiertos encima de la vista). */
const shot = async (name: string, { full = true }: { full?: boolean } = {}) => {
  step += 1;
  totalShots += 1;
  await settle();
  await expectNoOverflow(name);
  if ((page.viewportSize()?.width ?? 0) < 768) checks.layoutMobile += 1;
  else checks.layoutDesktop += 1;
  const path = `${SHOTS}/${section}-${String(step).padStart(2, '0')}-${name}.png`;
  if (full) await fullShot(path);
  else await page.screenshot({ path });
  expectNoErrorsSoFar(name);
};

const expectPoppins = async (l: Locator) => {
  expect(await l.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Poppins');
  expect(await page.evaluate(() => document.fonts.check('700 16px Poppins'))).toBe(true);
  checks.fonts += 1;
};

const expectSymbol = async (l: Locator) => {
  expect(await l.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Material Symbols Outlined');
  expect(await page.evaluate(() => document.fonts.check('24px "Material Symbols Outlined"'))).toBe(true);
  const box = (await l.boundingBox())!;
  expect(box.width, 'icon rendered as text').toBeLessThanOrEqual(box.height * 1.3 + 2);
  checks.icons += 1;
};

const toast = (text: string | RegExp) => page.getByRole('status').filter({ hasText: text });
const expectToast = async (text: string | RegExp) => {
  await expect(toast(text).first()).toBeVisible();
};
const dialog = (name: string | RegExp) => page.getByRole('dialog', { name });
const navBar = () => page.getByRole('navigation', { name: 'Marketing System module navigation' });
const navLink = (label: string) => navBar().getByRole('link', { name: label, exact: true });
const goNav = async (label: string) => {
  await navLink(label).click();
  await expect(navLink(label)).toHaveAttribute('aria-current', 'page');
  await settle();
};

// Las 9 pantallas del Marketing System, en el orden de la épica (Historia 7)
const NAV_LINKS: Array<[label: string, featureId: string]> = [
  ['Automations', 'marketing-automation'],
  ['Automation Actions', 'marketing-automation-action'],
  ['Campaigns', 'marketing-campaign'],
  ['Campaign Audience', 'marketing-campaign-audience'],
  ['Coupons', 'marketing-coupon'],
  ['Coupon Redemptions', 'marketing-coupon-redemption'],
  ['Message Logs', 'marketing-message-log'],
  ['Segments', 'marketing-segment'],
  ['Segment Rules', 'marketing-segment-rule'],
];
const textWithoutIcons = (els: Element[]) =>
  els.map((el) => {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.material-symbols-outlined').forEach((icon) => icon.remove());
    return (clone.textContent ?? '').trim();
  });
/** Una sola barra inferior: botón al hub + los 9 enlaces en orden, solo `active` resaltado. */
const expectNavBar = async (active: string) => {
  await expect(page.getByRole('navigation', { name: /module navigation$/ })).toHaveCount(1);
  expect(await navBar().getByRole('button').evaluateAll(textWithoutIcons)).toEqual(['MARKETING SYSTEM COMMAND HUB']);
  expect(await navBar().getByRole('link').evaluateAll(textWithoutIcons)).toEqual(NAV_LINKS.map(([label]) => label));
  for (const [label, featureId] of NAV_LINKS) {
    await expect(navLink(label)).toHaveAttribute('href', screenPath(featureId));
    if (label === active) await expect(navLink(label)).toHaveAttribute('aria-current', 'page');
    else await expect(navLink(label)).not.toHaveAttribute('aria-current', 'page');
  }
  await expect(navLink(active)).toHaveCSS('background-color', 'rgb(174, 0, 26)');
  await expect(navBar().locator('[data-active-indicator="underline"]')).toHaveCount(1);
  const bar = (await navBar().locator(':scope > div').boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(Math.round(bar.y + bar.height), 'NavHub anchored to the bottom').toBe(viewport.height);
};

/** El quick launch queda visible justo encima de la NavHub aunque la vista se desplace. */
const expectQuickLaunchAboveNav = async (testId: string) => {
  await page.locator('main').evaluate((main) => main.scrollTo({ top: 0 }));
  await page.waitForTimeout(150);
  const toolbar = page.getByTestId(testId);
  await expect(toolbar).toBeInViewport();
  const tool = (await toolbar.boundingBox())!;
  const nav = (await navBar().locator(':scope > div').boundingBox())!;
  expect(tool.y + tool.height, 'quick launch above the NavHub').toBeLessThanOrEqual(nav.y + 1);
  expect(nav.y - (tool.y + tool.height), 'quick launch hugs the NavHub').toBeLessThanOrEqual(16);
};

const waitApi = (method: string, path: RegExp) =>
  page.waitForResponse((r) => r.request().method() === method && path.test(new URL(r.url()).pathname) && r.status() < 400);

const openScreen = async (path: string) => {
  await page.goto(path);
  await settle();
};

async function login(p: Page, screenshotName?: string) {
  await p.goto('/login');
  await p.waitForLoadState('networkidle');
  await p.locator('#email').fill(ADMIN.email);
  await p.locator('#password').fill(ADMIN.password);
  await p.locator('#remember').check();
  if (screenshotName) await shot(screenshotName, { full: false });
  await p.getByRole('button', { name: /Login/ }).click();
  await p.waitForURL(/dashboard/, { timeout: 30_000 });
  await p.waitForLoadState('networkidle');
}

async function apiToken(): Promise<string> {
  const res = await page.request.post(`${API}/auth/login`, { data: ADMIN });
  expect(res.ok()).toBe(true);
  return (await res.json()).access_token as string;
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  // Print / PDF abre el diálogo nativo de impresión: se sustituye para no bloquear la prueba
  await page.addInitScript(() => {
    (window as unknown as { __printCalls: number }).__printCalls = 0;
    window.print = () => {
      (window as unknown as { __printCalls: number }).__printCalls += 1;
    };
  });
  watch(page);
  section = '00';
  step = 0;
  await login(page, 'login');
});

test.beforeEach(async () => {
  const testInfo = test.info();
  const index = SECTIONS.findIndex((prefix) => testInfo.title.startsWith(prefix));
  expect(index, `section for "${testInfo.title}"`).toBeGreaterThanOrEqual(0);
  section = String(index + 1).padStart(2, '0');
  step = 0;
  // cada prueba arranca con las puertas limpias: un fallo anterior ya quedó reportado
  for (const list of Object.values(gates)) list.length = 0;
  expectedFailures.length = 0;
  if (page.viewportSize()?.width !== 1440) await page.setViewportSize({ width: 1440, height: 900 });
});

test.afterAll(async () => {
  await page?.close();
  console.log(`[marketing-e2e] screenshots: ${totalShots} · layout checks desktop ${checks.layoutDesktop} (tables without inner scroll ${checks.tables}) / mobile ${checks.layoutMobile} · Poppins ${checks.fonts} · icons ${checks.icons} · downloads ${checks.downloads}`);
});

// ---- Login y hub ---------------------------------------------------------------------------

test('the merchant admin opens the Marketing System hub with its four live screens', async () => {
  await openScreen(MARKETING_HUB);
  const title = page.locator('main h1').first();
  await expect(title).toHaveText('Marketing System Command Hub');
  await expectPoppins(title);
  await shot('marketing-hub');

  await page.locator('main h3').filter({ hasText: /Campaigns$/ }).first().click();
  await expect(page).toHaveURL(/marketing-campaign$/);
  await expect(page.getByTestId('marketing-campaigns-view')).toBeVisible();
  await expectNavBar('Campaigns');
  await settle();
});

// ---- NavHub (Historias 1, 5, 7 y 16) -------------------------------------------------------

test('NavHub: one persistent bar on every marketing screen with the open screen highlighted', async () => {
  // Las cuatro pantallas con vista propia (historias 1, 5, 7 y 16)
  for (const [label, featureId, testId] of [
    ['Campaigns', 'marketing-campaign', 'marketing-campaigns-view'],
    ['Automation Actions', 'marketing-automation-action', 'marketing-automation-actions-view'],
    ['Automations', 'marketing-automation', 'marketing-automations-view'],
    ['Campaign Audience', 'marketing-campaign-audience', 'marketing-campaign-audience-view'],
  ] as const) {
    await openScreen(screenPath(featureId));
    await expect(page.getByTestId(testId)).toBeVisible();
    await expectNavBar(label);
    await expectSymbol(navLink(label).locator('.material-symbols-outlined'));
    await shot(`navhub-${featureId}`, { full: false });
  }
  // Las 5 que siguen en desarrollo conservan la barra (y el contexto) con su opción activa
  for (const [label, featureId] of NAV_LINKS.slice(4)) {
    await openScreen(screenPath(featureId));
    await expect(page.getByText(/In Development/i).first()).toBeVisible();
    await expectNavBar(label);
  }
  await shot('navhub-in-development-screen', { full: false });
});

test('NavHub: the anchor links move across the marketing suite without reloading the page', async () => {
  await openScreen(screenPath('marketing-automation'));
  await page.evaluate(() => ((window as unknown as { __spaMarker: number }).__spaMarker = 42));
  for (const [label, featureId] of NAV_LINKS) {
    await goNav(label);
    await expect(page).toHaveURL(new RegExp(`${featureId}$`));
    await expectNavBar(label);
  }
  // Sigue siendo la misma página: ningún clic recargó la SPA
  expect(await page.evaluate(() => (window as unknown as { __spaMarker?: number }).__spaMarker)).toBe(42);
  // Volver al hub desde la barra
  await navBar().getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' }).click();
  await expect(page.locator('main h1').first()).toHaveText('Marketing System Command Hub');
  await settle();
});

// ---- Cabecera común (revisión de consistencia) --------------------------------------------

/** Las 4 pantallas comparten regreso al hub, ruta "Growth / Marketing / <pantalla>" y h1 en mayúsculas. */
const SCREEN_HEADERS: Record<string, string> = {
  Campaigns: 'marketing-campaigns-header',
  Automations: 'marketing-automations-title',
  'Automation Actions': 'marketing-automation-actions-header',
  'Campaign Audience': 'marketing-campaign-audience-header',
};
const screenHeader = (screenName: string) => page.getByTestId(SCREEN_HEADERS[screenName]);
const expectScreenChrome = async (screenName: string, title: string) => {
  const header = screenHeader(screenName);
  await expect(header.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' })).toBeVisible();
  await expect(header.getByTestId('marketing-breadcrumb')).toHaveText(new RegExp(`Growth / Marketing / ${screenName}$`, 'i'));
  const h1 = header.getByRole('heading', { level: 1 });
  await expect(h1).toHaveText(title);
  expect(title).toBe(title.toUpperCase());
  await expectPoppins(h1);
  await expectSymbol(header.getByTestId('marketing-breadcrumb').locator('.material-symbols-outlined'));
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const todayStamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
/** Valor para un <input type="datetime-local"> a `days` días de hoy (hora local). */
const localDateTime = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** Descarga provocada por `trigger`: nombre esperado y contenido CSV (filas sin cabecera). */
const expectCsvDownload = async (trigger: () => Promise<void>, name: string) => {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger()]);
  expect(download.suggestedFilename()).toBe(name);
  const text = readFileSync((await download.path())!, 'utf8').replace(/^\uFEFF/, '');
  checks.downloads += 1;
  const [header, ...rows] = text.trim().split(/\r?\n/);
  return { header, rows, text };
};

const kpiValue = (testId: string) => page.getByTestId(testId);

// ---- Marketing Campaigns (Historias 2, 3 y 4) ------------------------------------------------

test('Campaigns: the command hub header counts every campaign by status and channel (Historia 3)', async () => {
  await openScreen(screenPath('marketing-campaign'));
  await expectScreenChrome('Campaigns', 'MARKETING CAMPAIGNS COMMAND HUB');
  await expectNavBar('Campaigns');
  // 7 campañas visibles de Downtown: la borrada y la de Uptown no cuentan
  for (const [id, value] of [['active', '6'], ['draft', '2'], ['scheduled', '2'], ['sent', '2'], ['cancelled', '1']]) {
    await expect(kpiValue(`marketing-campaigns-kpi-${id}-value`), `KPI ${id}`).toHaveText(value);
  }
  for (const [channel, count] of [['email', '2'], ['sms', '2'], ['push', '1'], ['inapp', '1'], ['popup', '1']]) {
    await expect(page.getByTestId(`marketing-campaigns-channel-${channel}-count`), `channel ${channel}`).toHaveText(count);
  }
  await expect(page.getByRole('button', { name: '+ CREATE CAMPAIGN' })).toBeVisible();
  await shot('campaigns-header');
});

test('Campaigns: the grid shows excerpts, status pills and only this merchant campaigns (Historia 4)', async () => {
  await openScreen(screenPath('marketing-campaign'));
  const grid = page.getByTestId('marketing-campaigns-grid');
  await expect(grid.locator('[data-testid^="marketing-campaign-row-"]')).toHaveCount(7);
  await expect(grid).not.toContainText('Old Promo (deleted)');
  await expect(grid).not.toContainText('Uptown Grand Opening');
  for (const [id, status] of [[1, 'Sent'], [3, 'Scheduled'], [5, 'Draft'], [7, 'Cancelled']] as const) {
    await expect(page.getByTestId(`marketing-campaign-row-${id}`)).toContainText(status);
  }
  // El contenido largo se recorta y el texto completo aparece en un tooltip
  const excerpt = page.getByTestId('marketing-campaign-1-content');
  await expect(excerpt).toContainText('…');
  await excerpt.hover();
  await expect(page.getByRole('tooltip')).toContainText('complimentary glass of prosecco');
  await shot('campaigns-grid-tooltip', { full: false });
  await page.mouse.move(5, 5);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  // Alta: nace como DRAFT, el header y el grid se actualizan
  await page.getByRole('button', { name: '+ CREATE CAMPAIGN' }).click();
  const drawer = dialog('New Campaign');
  await expect(drawer).toBeVisible();
  await drawer.locator('#marketing-campaign-name').fill('E2E Autumn Tasting');
  await drawer.locator('#marketing-campaign-channel').selectOption('email');
  await drawer.locator('#marketing-campaign-content').fill('Autumn tasting menu with truffle risotto and pumpkin ravioli.');
  await shot('campaigns-create-drawer', { full: false });
  const created = waitApi('POST', /\/marketing-campaigns$/);
  await drawer.getByRole('button', { name: 'Create Campaign' }).click();
  await created;
  await expectToast('Campaign "E2E Autumn Tasting" created as draft.');
  await expect(drawer).toHaveCount(0);
  await expect(kpiValue('marketing-campaigns-kpi-draft-value')).toHaveText('3');
  await expect(kpiValue('marketing-campaigns-kpi-active-value')).toHaveText('7');
  await expect(page.getByTestId('marketing-campaign-row-10')).toContainText('E2E Autumn Tasting');

  // Detalle y cambio de estado: Chef Tasting Night (DRAFT) → CANCELLED
  await page.getByRole('button', { name: 'View campaign Chef Tasting Night' }).click();
  const details = dialog('Chef Tasting Night');
  await expect(details.getByTestId('campaign-detail-content')).toHaveText(/seven-course tasting night/);
  await shot('campaigns-details-drawer', { full: false });
  const updated = waitApi('PUT', /\/marketing-campaigns\/5$/);
  await details.getByRole('button', { name: 'Cancelled' }).click();
  await updated;
  await expectToast(/Chef Tasting Night" is now/);
  await expect(details.getByTestId('campaign-detail-status')).toContainText('Cancelled');
  await details.getByRole('button', { name: /close/i }).first().click();
  await expect(details).toHaveCount(0);
  await expect(kpiValue('marketing-campaigns-kpi-cancelled-value')).toHaveText('2');
  await expect(kpiValue('marketing-campaigns-kpi-draft-value')).toHaveText('2');
  await shot('campaigns-after-create-and-cancel');
});

test('Campaigns: quick launch broadcasts, bulk reschedules and exports the analytics (Historia 2)', async () => {
  await openScreen(screenPath('marketing-campaign'));
  await expectQuickLaunchAboveNav('marketing-campaigns-quick-launch');
  const bar = page.getByTestId('marketing-campaigns-quick-launch');

  // BROADCAST INSTANT CAMPAIGN: compone, revisa y queda como SENT
  await bar.getByRole('button', { name: 'BROADCAST INSTANT CAMPAIGN' }).click();
  const broadcast = dialog('Broadcast Instant Campaign');
  await broadcast.locator('#broadcast-campaign-name').fill('E2E Kitchen Closing Early');
  await broadcast.locator('#broadcast-campaign-channel').selectOption('sms');
  await broadcast.locator('#broadcast-campaign-content').fill('Kitchen closes at 9pm tonight. Last orders at 8:45pm.');
  await broadcast.getByRole('button', { name: 'Review broadcast' }).click();
  await expect(broadcast.getByTestId('broadcast-summary')).toContainText('E2E Kitchen Closing Early');
  await shot('campaigns-broadcast-review', { full: false });
  const sent = waitApi('PUT', /\/marketing-campaigns\/\d+$/);
  await broadcast.getByRole('button', { name: 'Broadcast now' }).click();
  await sent;
  await expectToast(/E2E Kitchen Closing Early" broadcast via SMS/);
  await expect(broadcast).toHaveCount(0);
  await expect(kpiValue('marketing-campaigns-kpi-sent-value')).toHaveText('3');

  // BULK RESCHEDULE: todas las DRAFT y SCHEDULED pasan a SCHEDULED en la fecha elegida
  await bar.getByRole('button', { name: 'BULK RESCHEDULE' }).click();
  const reschedule = dialog('Bulk Reschedule');
  await expect(reschedule.getByTestId('bulk-reschedule-loading')).toHaveCount(0);
  await reschedule.locator('#bulk-reschedule-send-at').fill(localDateTime(10));
  await reschedule.getByLabel('Select all').check();
  await reschedule.getByRole('button', { name: /^Reschedule \d+ campaigns$/ }).click();
  await expect(reschedule.getByTestId('bulk-reschedule-confirmation')).toBeVisible();
  await shot('campaigns-bulk-reschedule-confirm', { full: false });
  await reschedule.getByRole('button', { name: 'Confirm reschedule' }).click();
  await expectToast('4 campaigns rescheduled.');
  await expect(reschedule).toHaveCount(0);
  await expect(kpiValue('marketing-campaigns-kpi-scheduled-value')).toHaveText('4');
  await expect(kpiValue('marketing-campaigns-kpi-draft-value')).toHaveText('0');

  // EXPORT CAMPAIGN ANALYTICS: CSV con todas las campañas del merchant
  const csv = await expectCsvDownload(
    () => bar.getByRole('button', { name: 'EXPORT CAMPAIGN ANALYTICS' }).click(),
    `marketing-campaign-analytics-${todayStamp()}.csv`,
  );
  // Informe por secciones: resumen, reparto por estado y por canal, y una fila por campaña
  expect(csv.text).toContain('Total Campaigns,9');
  expect(csv.text).toContain('SCHEDULED,4');
  for (const name of ['Spring Menu Launch', 'Chef Tasting Night', 'E2E Autumn Tasting', 'E2E Kitchen Closing Early']) {
    expect(csv.text).toContain(name);
  }
  expect(csv.text).not.toContain('Uptown Grand Opening');
  expect(csv.text).not.toContain('Old Promo (deleted)');
  await expectToast(/Exported 9 campaigns/);
  await shot('campaigns-after-quick-launch');
});

// ---- Marketing Automations (Historias 9 y 10) -----------------------------------------------

test('Automations: the grid toggles a rule and edits it from its details drawer (Historia 10)', async () => {
  await openScreen(screenPath('marketing-automation'));
  await expectScreenChrome('Automations', 'MARKETING AUTOMATIONS');
  await expectNavBar('Automations');
  const grid = page.getByRole('table', { name: 'Marketing automations' });
  await expect(grid.locator('tbody tr')).toHaveCount(4);
  await expect(grid).not.toContainText('Legacy Segment Mover');
  await expect(grid).not.toContainText('Uptown Welcome');
  const winBack = page.getByLabel('Active: Win-back Lapsed Guests');
  await expect(winBack).not.toBeChecked();
  await expect(page.getByLabel('Active: Welcome New Diners')).toBeChecked();
  await shot('automations-grid');

  const toggled = waitApi('PUT', /\/marketing-automations\/3$/);
  await winBack.click();
  await toggled;
  await expectToast('Win-back Lapsed Guests activated.');
  await expect(winBack).toBeChecked();

  // Búsqueda por nombre
  await page.getByLabel('Search automations').fill('Birthday');
  await expect(grid.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Search automations').fill('');
  await expect(grid.locator('tbody tr')).toHaveCount(4);

  // Detalle → editar el nombre
  await grid.getByRole('button', { name: 'Birthday Treat' }).click();
  const details = dialog('Birthday Treat');
  await expect(details).toContainText('BDAY20');
  await shot('automations-details-drawer', { full: false });
  await details.getByRole('button', { name: 'Edit Automation' }).click();
  const form = page.getByRole('dialog').filter({ has: page.locator('#automation-name') });
  await form.locator('#automation-name').fill('Birthday Treat VIP');
  const saved = waitApi('PUT', /\/marketing-automations\/2$/);
  await form.getByRole('button', { name: 'Save Changes' }).click();
  await saved;
  await expectToast('Birthday Treat VIP updated.');
  for (let i = 0; i < 2 && (await page.getByRole('dialog').count()) > 0; i++) {
    await page.getByRole('dialog').last().getByRole('button', { name: /close/i }).first().click();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(grid).toContainText('Birthday Treat VIP');
  await shot('automations-after-edit');
});

test('Automations: quick launch dry-runs a trigger, exports the config and pauses every rule (Historia 9)', async () => {
  await openScreen(screenPath('marketing-automation'));
  await expectQuickLaunchAboveNav('marketing-automations-quick-launch');
  const bar = page.getByTestId('marketing-automations-quick-launch');

  await bar.getByRole('button', { name: 'RUN TRIGGER TEST' }).click();
  const trigger = dialog('Run trigger test');
  await trigger.getByRole('button', { name: 'Run Test', exact: true }).click();
  await expect(trigger).toContainText('1 automation would fire on On Order Paid');
  await expect(trigger).toContainText('Post-Order Thank You');
  await shot('automations-trigger-test', { full: false });
  await trigger.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(trigger).toHaveCount(0);

  const csv = await expectCsvDownload(
    () => bar.getByRole('button', { name: 'EXPORT AUTOMATION CONFIG CSV' }).click(),
    `marketing-automations-config-${todayStamp()}.csv`,
  );
  expect(csv.rows).toHaveLength(4);
  expect(csv.text).toContain('Birthday Treat VIP');
  expect(csv.text).not.toContain('Uptown Welcome');

  await bar.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }).click();
  const pause = dialog('Pause all automations');
  await expect(pause).toContainText('4 active automations will be paused');
  await shot('automations-pause-all-confirm', { full: false });
  await pause.getByRole('button', { name: 'PAUSE ALL AUTOMATIONS' }).click();
  // El modal termina mostrando el resultado de la operación
  await expect(pause.getByTestId('pause-all-result')).toContainText('Paused 4 of 4 automations.');
  await shot('automations-pause-all-result', { full: false });
  await pause.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(pause).toHaveCount(0);
  for (const name of ['Welcome New Diners', 'Birthday Treat VIP', 'Win-back Lapsed Guests', 'Post-Order Thank You']) {
    await expect(page.getByLabel(`Active: ${name}`)).not.toBeChecked();
  }
  // Persistido en el back-end
  const token = await apiToken();
  const res = await page.request.get(`${API}/marketing-automations?limit=50`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok()).toBe(true);
  const body = await res.json();
  const rows = (body.data ?? body) as Array<{ id: number; active: boolean }>;
  expect(rows.filter((row) => [1, 2, 3, 4].includes(row.id)).every((row) => row.active === false)).toBe(true);
  await shot('automations-after-pause-all');
});

// ---- Automation Actions (Historias 6 y 8) ----------------------------------------------------

test('Automation Actions: the workflow hub header summarises sequence depth and action types (Historia 8)', async () => {
  await openScreen(screenPath('marketing-automation-action'));
  await expectScreenChrome('Automation Actions', 'AUTOMATION ACTIONS WORKFLOW HUB');
  await expectNavBar('Automation Actions');
  await expect(page.getByTestId('automation-actions-kpi-total')).toContainText('8');
  await expect(page.getByTestId('automation-actions-kpi-depth')).toContainText('2.0');
  await expect(page.getByTestId('automation-actions-kpi-deepest')).toContainText('3 steps');
  await expect(page.getByTestId('automation-actions-kpi-types')).toContainText('6 / 10');
  await expect(page.getByTestId('automation-actions-type-count-send_email')).toContainText('2');
  await expect(page.getByTestId('automation-actions-type-count-webhook')).toContainText('0');
  await shot('automation-actions-header');
});

test('Automation Actions: the grid orders steps, shows readable delays and adds / deletes a step (Historia 6)', async () => {
  await openScreen(screenPath('marketing-automation-action'));
  const grid = page.getByTestId('marketing-automation-actions-grid');
  await expect(grid.locator('[data-testid^="automation-action-row-"]')).toHaveCount(8);
  await expect(page.getByTestId('automation-action-row-7')).toHaveCount(0); // borrada
  await expect(page.getByTestId('automation-action-row-10')).toHaveCount(0); // Uptown
  const sequences = await grid
    .locator('[data-testid$="-sequence"]')
    .evaluateAll((cells) => cells.map((cell) => Number.parseInt(cell.textContent ?? '', 10)));
  expect(sequences).toEqual([...sequences].sort((a, b) => a - b));
  await expect(page.getByTestId('automation-action-1-delay')).toContainText('Immediate');
  await expect(page.getByTestId('automation-action-6-delay')).toContainText('1 min 30 s');
  await expect(page.getByTestId('automation-action-3-delay')).toContainText('7 days');
  await page.getByRole('button', { name: 'Show details of action #2' }).click();
  await expect(page.getByTestId('automation-action-2-payload')).toContainText('WELCOME10');
  await shot('automation-actions-grid-expanded');

  await page.getByRole('button', { name: '+ ADD AUTOMATION ACTION' }).click();
  const drawer = dialog('New Automation Action');
  await drawer.locator('#automation-action-automation').click();
  await page.getByRole('combobox', { name: 'Search automation' }).fill('Win-back');
  await page.getByRole('option', { name: /Win-back Lapsed Guests/ }).click();
  await drawer.locator('#automation-action-type').selectOption('send_email');
  await drawer.locator('#automation-action-delay').fill('5400');
  await expect(drawer.getByTestId('automation-action-delay-preview')).toContainText('1 hour 30 min');
  await shot('automation-actions-add-drawer', { full: false });
  const created = waitApi('POST', /\/marketing-automation-actions$/);
  await drawer.getByRole('button', { name: 'Add Action' }).click();
  await created;
  await expectToast(/added as step \d+ of Win-back Lapsed Guests/);
  await expect(drawer).toHaveCount(0);
  await expect(page.getByTestId('automation-actions-kpi-total')).toContainText('9');
  await expect(page.getByTestId('automation-action-11-delay')).toContainText('1 hour 30 min');

  await page.getByRole('button', { name: 'Delete action #11' }).click();
  const confirm = dialog('Delete action #11');
  await confirm.getByRole('button', { name: 'Delete action' }).click();
  await expectToast('Action #11 deleted.');
  await expect(confirm).toHaveCount(0);
  await expect(page.getByTestId('automation-action-11-status')).toContainText(/deleted/i);
  await expect(page.getByTestId('automation-actions-kpi-total')).toContainText('8');
  await shot('automation-actions-after-delete');
});

// Va después de las pruebas de Automation Actions para no alterar sus totales ni sus IDs.
test('Automations: + CREATE AUTOMATION adds a rule that Automation Actions can extend', async () => {
  await openScreen(screenPath('marketing-automation'));
  await page.getByRole('button', { name: '+ CREATE AUTOMATION' }).click();
  const form = dialog('New Automation');
  await form.getByRole('button', { name: 'Create Automation' }).click();
  await expect(form).toContainText('Name is required.');
  await expect(form).toContainText('Trigger is required.');
  await expect(form).toContainText('Action is required.');

  await form.locator('#automation-name').fill('Reservation Reminder');
  await form.locator('#automation-trigger').selectOption('on_order_paid');
  await form.locator('#automation-action').selectOption('send_sms');
  await form.locator('#automation-payload').fill('{ "text": "See you soon at Harbor Bistro" }');
  await shot('automations-create-drawer', { full: false });
  const created = waitApi('POST', /\/marketing-automations$/);
  await form.getByRole('button', { name: 'Create Automation' }).click();
  await created;
  await expectToast('Reservation Reminder created.');
  await expect(form).toHaveCount(0);
  const grid = page.getByRole('table', { name: 'Marketing automations' });
  await expect(grid.locator('tbody tr').first()).toContainText('Reservation Reminder');
  await expect(page.getByLabel('Active: Reservation Reminder')).toBeChecked();
  await expect(grid.locator('tbody tr')).toHaveCount(5);
  await shot('automations-after-create');

  // La nueva automatización ya se puede elegir al añadir un paso.
  await openScreen(screenPath('marketing-automation-action'));
  await page.getByRole('button', { name: '+ ADD AUTOMATION ACTION' }).click();
  const drawer = dialog('New Automation Action');
  await expect(drawer.getByTestId('automation-action-no-automations')).toHaveCount(0);
  await drawer.locator('#automation-action-automation').click();
  await page.getByRole('combobox', { name: 'Search automation' }).fill('Reservation');
  await page.getByRole('option', { name: /Reservation Reminder/ }).click();
  await expect(drawer.locator('#automation-action-sequence')).toHaveValue('1');
  await expect(drawer).toContainText('First step of this automation.');
  await drawer.locator('#automation-action-type').selectOption('send_sms');
  const added = waitApi('POST', /\/marketing-automation-actions$/);
  await drawer.getByRole('button', { name: 'Add Action' }).click();
  await added;
  await expectToast(/added as step 1 of Reservation Reminder/);
  await expect(page.getByTestId('automation-actions-kpi-total')).toContainText('9');
  await shot('automation-actions-after-new-automation');
});

// ---- Campaign Audience (Historias 13, 14 y 15) ----------------------------------------------

test('Campaign Audience: the tracking hub header measures delivery, opens and clicks (Historia 13)', async () => {
  await openScreen(screenPath('marketing-campaign-audience'));
  await expectScreenChrome('Campaign Audience', 'CAMPAIGN AUDIENCE TRACKING HUB');
  await expectNavBar('Campaign Audience');
  await expect(kpiValue('audience-kpi-total-value')).toHaveText('10');
  await expect(kpiValue('audience-kpi-delivery-value')).toHaveText('62.5%');
  await expect(kpiValue('audience-kpi-open-rate-value')).toHaveText('60%');
  await expect(kpiValue('audience-kpi-ctr-value')).toHaveText('40%');
  for (const [state, count] of [['pending', 2], ['sent', 1], ['delivered', 2], ['opened', 1], ['clicked', 2], ['failed', 2]] as const) {
    await expect(page.getByTestId(`audience-state-${state}-count`), state).toHaveText(String(count));
  }
  await page.getByTestId('audience-state-failed').click();
  await expect(page.getByTestId('audience-state-failed')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-testid^="audience-row-"]')).toHaveCount(2);
  await expect(page.getByTestId('audience-4-error')).toContainText('hard bounce');
  await expect(page.getByTestId('audience-4-error')).toHaveCSS('color', 'oklch(0.505 0.213 27.518)') // text-red-700;
  // Los KPIs no siguen al filtro
  await expect(kpiValue('audience-kpi-total-value')).toHaveText('10');
  await shot('audience-failed-filter');
  await page.getByTestId('audience-state-all').click();
  await page.getByLabel('Search audience by customer ID or status').fill('6');
  await expect(page.locator('[data-testid^="audience-row-"]')).toHaveCount(1);
  await expect(page.getByTestId('audience-row-8')).toBeVisible();
  await page.getByLabel('Search audience by customer ID or status').fill('');
  await expect(page.locator('[data-testid^="audience-row-"]')).toHaveCount(10);
});

test('Campaign Audience: the grid shows every delivery phase and links each customer (Historia 14)', async () => {
  await openScreen(screenPath('marketing-campaign-audience'));
  await expect(page.getByTestId('audience-row-11')).toHaveCount(0); // Uptown
  for (const phase of ['sent', 'delivered', 'opened', 'clicked']) {
    await expect(page.getByTestId(`audience-1-phase-${phase}`)).toHaveAttribute('data-phase-state', 'reached');
  }
  await expect(page.getByTestId('audience-4-phase-sent')).toHaveAttribute('data-phase-state', 'reached');
  await expect(page.getByTestId('audience-4-phase-delivered')).toHaveAttribute('data-phase-state', 'failed');
  await expect(page.getByTestId('audience-9-phase-sent')).toHaveAttribute('data-phase-state', 'pending');
  await shot('audience-grid');

  const link = page.getByRole('link', { name: 'Open customer #6 details' });
  await expect(link).toHaveAttribute('href', '/customers?customerId=6');
  await link.click();
  await expect(page).toHaveURL(/\/customers\?customerId=6$/);
  const profile = dialog('Customer Profile Details');
  await expect(profile).toContainText('Lucas Rossi');
  await shot('audience-customer-profile', { full: false });
  await profile.getByRole('button', { name: /close/i }).first().click();
  await expect(profile).toHaveCount(0);
});

test('Campaign Audience: quick launch exports the log, retries failed dispatches and clears bounces (Historia 15)', async () => {
  await openScreen(screenPath('marketing-campaign-audience'));
  await expectQuickLaunchAboveNav('marketing-campaign-audience-quick-launch');
  const bar = page.getByTestId('marketing-campaign-audience-quick-launch');
  await expect(page.getByTestId('audience-quick-launch-scope')).toHaveText('Acting on all 10 rows · 2 failed · 2 bounced');

  const csv = await expectCsvDownload(
    () => bar.getByRole('button', { name: 'EXPORT AUDIENCE LOGS CSV' }).click(),
    `campaign-audience-logs-${todayStamp()}.csv`,
  );
  expect(csv.rows).toHaveLength(10);

  // Reintento solo de las filas filtradas: cliente 2 → la fila 7 (FAILED) vuelve a PENDING
  await page.getByLabel('Search audience by customer ID or status').fill('2');
  await expect(page.getByTestId('audience-quick-launch-scope')).toHaveText('Acting on 3 of 10 rows (filtered) · 1 failed · 1 bounced');
  const retried = waitApi('PUT', /\/marketing-campaign-audience\/7$/);
  await bar.getByRole('button', { name: 'RETRY FAILED DISPATCHES' }).click();
  await retried;
  await expect(page.getByTestId('audience-7-status')).toContainText(/pending/i);
  // Una fila de nuevo en cola no muestra fases alcanzadas
  await expect(page.getByTestId('audience-7-phase-sent')).toHaveAttribute('data-phase-state', 'pending');
  await page.getByLabel('Search audience by customer ID or status').fill('');
  await expect(page.getByTestId('audience-state-failed-count')).toHaveText('1');
  await expect(page.getByTestId('audience-state-pending-count')).toHaveText('3');
  await shot('audience-after-retry');

  // Limpieza de rebotes: la fila 4 (FAILED sin entrega) se borra tras confirmar
  await bar.getByRole('button', { name: 'CLEAR BOUNCED' }).click();
  const clear = dialog('Clear bounced');
  await expect(clear).toContainText('Customer #4');
  await shot('audience-clear-bounced-confirm', { full: false });
  const deleted = waitApi('DELETE', /\/marketing-campaign-audience\/4$/);
  await clear.getByRole('button', { name: 'CONFIRM CLEAR' }).click();
  await deleted;
  await expect(clear).toHaveCount(0);
  await expect(page.getByTestId('audience-row-4')).toHaveCount(0);
  await expect(kpiValue('audience-kpi-total-value')).toHaveText('9');
  await expect(page.getByTestId('audience-state-failed-count')).toHaveText('0');
  await expect(bar.getByRole('button', { name: 'CLEAR BOUNCED' })).toBeDisabled();
  await shot('audience-after-clear');
});

// ---- Consistencia entre pantallas ----------------------------------------------------------

test('Consistency: the four marketing screens share the same header and quick launch look', async () => {
  const looks: Record<string, unknown> = {};
  for (const [featureId, screenName, toolbar] of [
    ['marketing-campaign', 'Campaigns', 'marketing-campaigns-quick-launch'],
    ['marketing-automation', 'Automations', 'marketing-automations-quick-launch'],
    ['marketing-automation-action', 'Automation Actions', null],
    ['marketing-campaign-audience', 'Campaign Audience', 'marketing-campaign-audience-quick-launch'],
  ] as const) {
    await openScreen(screenPath(featureId));
    const header = screenHeader(screenName);
    const h1 = header.getByRole('heading', { level: 1 });
    const crumb = header.getByTestId('marketing-breadcrumb');
    const style = async (l: Locator) =>
      l.evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.fontFamily.split(',')[0]} ${s.fontSize} ${s.fontWeight} ${s.color} ${s.textTransform}`;
      });
    const look = {
      h1: await style(h1),
      crumb: await style(crumb),
      back: await style(header.getByRole('button', { name: 'MARKETING SYSTEM COMMAND HUB' })),
      toolbar: toolbar
        ? await page.getByTestId(toolbar).evaluate((el) => {
            const s = getComputedStyle(el);
            const buttons = Array.from(el.querySelectorAll('button')).map((b) => Math.round(b.getBoundingClientRect().height));
            return `${s.backgroundColor} ${s.borderRadius} ${s.position} ${s.bottom} buttons:${[...new Set(buttons)].join('/')}`;
          })
        : null,
    };
    looks[featureId] = look;
  }
  const values = Object.values(looks) as Array<{ h1: string; crumb: string; back: string; toolbar: string | null }>;
  for (const key of ['h1', 'crumb', 'back'] as const) {
    expect(new Set(values.map((v) => v[key])).size, `${key} differs: ${JSON.stringify(looks, null, 1)}`).toBe(1);
  }
  const toolbars = values.map((v) => v.toolbar).filter(Boolean);
  expect(new Set(toolbars).size, `quick launch differs: ${JSON.stringify(looks, null, 1)}`).toBe(1);
});

// ---- Teléfono ------------------------------------------------------------------------------

test('every marketing screen fits a 390 px phone without horizontal scroll', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  const openOnPhone = async (path: string) => {
    await page.goto(path);
    await settle();
    await expect(page.getByTitle('Show menu')).toBeVisible();
    await page.waitForTimeout(350); // transición del menú
    const mainBox = (await page.locator('main').boundingBox())!;
    expect(mainBox.x, `main starts at the left edge on ${path}`).toBeLessThanOrEqual(1);
    expect(mainBox.width).toBeGreaterThanOrEqual(389);
  };
  await openOnPhone(MARKETING_HUB);
  await shot('mobile-marketing-hub');
  for (const [label, featureId] of NAV_LINKS.slice(0, 4)) {
    await openOnPhone(screenPath(featureId));
    await expect(navLink(label)).toHaveAttribute('aria-current', 'page');
    await shot(`mobile-${featureId}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(checks.layoutMobile).toBe(5);
});
