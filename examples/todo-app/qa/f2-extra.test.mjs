// F2 补充用例：连续快速切换、切换后添加交叉、重绘后 checked 保持、超长项删除线
import { chromium } from 'file:///C:/Program%20Files/nodejs/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const shotDir = path.resolve(__dirname, 'screenshots');

let passed = 0, failed = 0; const results = [];
function check(n, c, d='') { if (c) { passed++; results.push(`  PASS  ${n}`);} else { failed++; results.push(`  FAIL  ${n}${d?' -> '+d:''}`);} }

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [], pageErrors = [];
page.on('console', m => { if (m.type()==='error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));
await page.goto(pageUrl);

// 准备一条
await page.fill('#todo-input', 'X'); await page.press('#todo-input', 'Enter');
const cb = () => page.locator('.todo-item').first().locator('.todo-item__check');
const cls = () => page.locator('.todo-item').first().getAttribute('class');

// 4. 连续快速点击同一 checkbox（偶数次 → 回到未完成）
for (let i = 0; i < 6; i++) { await cb().click(); }
check('连续点击6次后回到未完成', !(await cls()).includes('todo-item--done'));
for (let i = 0; i < 5; i++) { await cb().click(); }
check('再点5次（共奇数）后为完成', (await cls()).includes('todo-item--done'));
check('checkbox.checked 与 done class 一致', (await cb().isChecked()) === (await cls()).includes('todo-item--done'));

// 2. 切换后再添加：已完成项状态不被新增打乱
await page.fill('#todo-input', 'Y'); await page.press('#todo-input', 'Enter');
check('添加新项后，原完成项仍完成', (await page.locator('.todo-item').nth(0).getAttribute('class')).includes('todo-item--done'));
check('新增项默认未完成', !(await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));

// 添加后再切换新项
await page.locator('.todo-item').nth(1).locator('.todo-item__check').check();
check('新项可切换为完成', (await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));
check('两项均完成，互不影响', await page.locator('.todo-item--done').count() === 2);

// 5. 重绘后 checked 保持：再添加一项触发全量 replaceChildren 重建，已完成项仍勾选
await page.fill('#todo-input', 'Z'); await page.press('#todo-input', 'Enter');
check('[重绘]新增触发重建后，前两项 checkbox 仍勾选',
  await page.locator('.todo-item').nth(0).locator('.todo-item__check').isChecked() &&
  await page.locator('.todo-item').nth(1).locator('.todo-item__check').isChecked());
check('[重绘]第三项 checkbox 未勾选', !(await page.locator('.todo-item').nth(2).locator('.todo-item__check').isChecked()));
check('[重绘]完成项数仍为2', await page.locator('.todo-item--done').count() === 2);

// 3. 超长文本项切换完成，删除线样式正常
await page.fill('#todo-input', '长'.repeat(200)); await page.press('#todo-input', 'Enter');
const longItem = page.locator('.todo-item').last();
await longItem.locator('.todo-item__check').check();
const deco = await longItem.locator('.todo-item__text').evaluate(el => getComputedStyle(el).textDecorationLine);
check('超长项完成后删除线正常', deco.includes('line-through'), deco);
await page.screenshot({ path: path.join(shotDir, 'f2-03-extra.png') });

check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

await browser.close();
console.log('\n===== F2 补充测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
