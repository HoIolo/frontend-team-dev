// F3 自动化测试：删除待办（含 F1/F2 回归）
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

const texts = async () => page.locator('.todo-item__text').allTextContents();

// 准备 4 条
for (const t of ['A','B','C','D']) { await page.fill('#todo-input', t); await page.press('#todo-input', 'Enter'); }
check('[前置] 已添加 4 条', await page.locator('.todo-item').count() === 4);

// 1. 每项有删除控件
check('每项有删除按钮', await page.locator('.todo-item .todo-item__del').count() === 4);

// 2&3. 删除中间项（B），剩 A C D，顺序与计数正确
await page.locator('.todo-item').nth(1).locator('.todo-item__del').click();
check('删除中间项后剩 3 条', await page.locator('.todo-item').count() === 3);
check('删除中间项后顺序为 A,C,D', JSON.stringify(await texts()) === JSON.stringify(['A','C','D']));

// 删除首项（A），剩 C D
await page.locator('.todo-item').nth(0).locator('.todo-item__del').click();
check('删除首项后为 C,D', JSON.stringify(await texts()) === JSON.stringify(['C','D']));

// 删除尾项（D），剩 C
await page.locator('.todo-item').last().locator('.todo-item__del').click();
check('删除尾项后为 C', JSON.stringify(await texts()) === JSON.stringify(['C']));
check('空态提示仍隐藏(还有1项)', !(await page.locator('#empty-hint').isVisible()));

// 删到空，空态恢复
await page.locator('.todo-item').last().locator('.todo-item__del').click();
check('全部删除后列表为空', await page.locator('.todo-item').count() === 0);
check('删空后空态提示重新可见', await page.locator('#empty-hint').isVisible());
await page.screenshot({ path: path.join(shotDir, 'f3-01-empty-after-delete.png') });

// 删除后可继续添加（不串）
await page.fill('#todo-input', '新项'); await page.press('#todo-input', 'Enter');
check('删空后可正常添加', await page.locator('.todo-item').count() === 1);
check('删空后空态再次隐藏', !(await page.locator('#empty-hint').isVisible()));

// F2 回归 + 精准删除：完成项与未完成项混合，删除指定项只删该项
await page.fill('#todo-input', 'done项'); await page.press('#todo-input', 'Enter');
await page.fill('#todo-input', 'keep项'); await page.press('#todo-input', 'Enter');
// 现在: 新项, done项, keep项；把 done项 勾完成
await page.locator('.todo-item').nth(1).locator('.todo-item__check').check();
check('done项已标完成', (await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));
// 删除已完成的 done项
await page.locator('.todo-item').nth(1).locator('.todo-item__del').click();
const after = await texts();
check('删除完成项后只剩 新项,keep项', JSON.stringify(after) === JSON.stringify(['新项','keep项']));
check('keep项未被误删且仍未完成', !(await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));

// F1 回归：XSS 项可被删除，删除前文本仍是纯文本
await page.fill('#todo-input', '<img src=x onerror=alert(1)>'); await page.press('#todo-input', 'Enter');
const xssItem = page.locator('.todo-item').last();
check('[回归]XSS 项按纯文本展示', (await xssItem.locator('.todo-item__text').textContent()) === '<img src=x onerror=alert(1)>');
await xssItem.locator('.todo-item__del').click();
check('[回归]XSS 项可正常删除', await page.locator('.todo-item').count() === 2);

// 同名项删除：两条同文本，按 id 精准删，只删一条
await page.fill('#todo-input', '重复'); await page.press('#todo-input', 'Enter');
await page.fill('#todo-input', '重复'); await page.press('#todo-input', 'Enter');
const cntBefore = await page.locator('.todo-item').count();
// 删除第一条“重复”
const dupIdx = (await texts()).indexOf('重复');
await page.locator('.todo-item').nth(dupIdx).locator('.todo-item__del').click();
check('同名项只删一条（按 id 精准）', await page.locator('.todo-item').count() === cntBefore - 1);
check('仍剩一条“重复”', (await texts()).filter(t => t === '重复').length === 1);

check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

await page.screenshot({ path: path.join(shotDir, 'f3-02-final.png') });
await browser.close();
console.log('\n===== F3 自动化测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
