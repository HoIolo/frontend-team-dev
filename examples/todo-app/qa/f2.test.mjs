// F2 自动化测试：完成状态切换（含 F1 回归）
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

// 准备数据：添加三条
for (const t of ['任务A', '任务B', '任务C']) { await page.fill('#todo-input', t); await page.press('#todo-input', 'Enter'); }
check('[前置] 已添加 3 条', await page.locator('.todo-item').count() === 3);

const item0 = page.locator('.todo-item').nth(0);
const cb0 = item0.locator('.todo-item__check');

// 1. 每项有切换控件
check('每项有 checkbox 切换控件', await page.locator('.todo-item .todo-item__check').count() === 3);
check('初始 checkbox 均未勾选', await page.locator('.todo-item__check:checked').count() === 0);
check('初始无 done 项', await page.locator('.todo-item--done').count() === 0);

// 2. 点击切换为完成
await cb0.check();
check('勾选后该项 checkbox 为 checked', await item0.locator('.todo-item__check').isChecked());
check('勾选后该项有 --done class', (await item0.getAttribute('class')).includes('todo-item--done'));

// 3. 完成项删除线样式（计算样式验证，不只看 class）
const deco = await item0.locator('.todo-item__text').evaluate(el => getComputedStyle(el).textDecorationLine);
check('完成项文本计算样式含 line-through', deco.includes('line-through'), deco);

// 跨项独立：只切第一项，其它项不受影响
check('切换第1项不影响第2、3项', await page.locator('.todo-item--done').count() === 1);
await page.screenshot({ path: path.join(shotDir, 'f2-01-one-done.png') });

// 4. 再次点击取消完成
await cb0.uncheck();
check('取消勾选后 checkbox 非 checked', !(await item0.locator('.todo-item__check').isChecked()));
check('取消后该项移除 --done class', !(await item0.getAttribute('class')).includes('todo-item--done'));
const deco2 = await item0.locator('.todo-item__text').evaluate(el => getComputedStyle(el).textDecorationLine);
check('取消后文本无 line-through', !deco2.includes('line-through'), deco2);

// 多项分别切换互不串扰
await page.locator('.todo-item').nth(0).locator('.todo-item__check').check();
await page.locator('.todo-item').nth(2).locator('.todo-item__check').check();
check('第1、3项完成，第2项仍未完成', await page.locator('.todo-item--done').count() === 2);
check('第2项未被误标完成', !(await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));
await page.screenshot({ path: path.join(shotDir, 'f2-02-mixed-done.png') });

// 点击文本区域不应误触发切换（dev 实现是 checkbox change 委托；点 span 不应改状态）
const beforeDone = await page.locator('.todo-item--done').count();
await page.locator('.todo-item').nth(1).locator('.todo-item__text').click();
check('点击文本区不改变完成数（仅 checkbox 触发）', await page.locator('.todo-item--done').count() === beforeDone);

// F1 回归：XSS 项也能正常切换
await page.fill('#todo-input', '<b>xss</b>');
await page.press('#todo-input', 'Enter');
const xssItem = page.locator('.todo-item').last();
await xssItem.locator('.todo-item__check').check();
check('[回归] XSS 文本项可正常切换完成', (await xssItem.getAttribute('class')).includes('todo-item--done'));
check('[回归] XSS 文本仍按纯文本展示', (await xssItem.locator('.todo-item__text').textContent()) === '<b>xss</b>');
check('[回归] XSS 项未注入 b 元素', await xssItem.locator('.todo-item__text b').count() === 0);

// 控制台干净
check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

await browser.close();
console.log('\n===== F2 自动化测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
