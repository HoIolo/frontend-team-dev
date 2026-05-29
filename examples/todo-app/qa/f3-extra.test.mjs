// F3 补充用例：快速连点删除同一项（竞态）、超长项删除、删除后纯文本渲染不受影响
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

// 准备 3 条
for (const t of ['P','Q','R']) { await page.fill('#todo-input', t); await page.press('#todo-input', 'Enter'); }

// 6. 快速连点删除同一项：抓住第一项的删除按钮句柄，连续点 3 次（第2/3次时 li 已被重绘移除）
const delBtn = page.locator('.todo-item').nth(0).locator('.todo-item__del');
// 用 evaluate 在同一微任务里连续派发 click，模拟"同一按钮元素被连点而 DOM 已变"
await page.locator('.todo-item').nth(0).locator('.todo-item__del').evaluate((btn) => {
  btn.click(); // 第一次：触发 removeTodo + render，btn 所在 li 被 replaceChildren 移除
  btn.click(); // 第二次：btn 已脱离文档，closest('.todo-item') 仍能找到旧 li，但其 id 已不在 todos，filter 无副作用
  btn.click(); // 第三次：同上
});
check('连点同一删除按钮3次：仅删除1项（P）', await page.locator('.todo-item').count() === 2, 'count=' + await page.locator('.todo-item').count());
check('剩余为 Q,R', JSON.stringify(await page.locator('.todo-item__text').allTextContents()) === JSON.stringify(['Q','R']));
check('连点删除全程控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('连点删除无未捕获异常', pageErrors.length === 0, pageErrors.join(' | '));

// 超长项 + 特殊字符项删除，且不影响其他项纯文本渲染
await page.fill('#todo-input', '超'.repeat(200)); await page.press('#todo-input', 'Enter');
await page.fill('#todo-input', '<svg/onload=alert(1)>'); await page.press('#todo-input', 'Enter');
const xssText = await page.locator('.todo-item__text').last().textContent();
check('XSS 项纯文本展示', xssText === '<svg/onload=alert(1)>');
// 删除超长项（倒数第二）
const beforeCnt = await page.locator('.todo-item').count();
await page.locator('.todo-item').nth(beforeCnt - 2).locator('.todo-item__del').click();
check('删除超长项后数量-1', await page.locator('.todo-item').count() === beforeCnt - 1);
check('删除超长项后 XSS 项仍按纯文本展示（未受影响）',
  (await page.locator('.todo-item__text').last().textContent()) === '<svg/onload=alert(1)>');
check('删除超长项后 XSS 项未注入 svg', await page.locator('.todo-item__text svg').count() === 0);

// 空态下无残留删除按钮
const items = await page.locator('.todo-item').count();
for (let i = 0; i < items; i++) { await page.locator('.todo-item').first().locator('.todo-item__del').click(); }
check('清空后无残留删除按钮', await page.locator('.todo-item__del').count() === 0);
check('清空后空态提示可见', await page.locator('#empty-hint').isVisible());

check('最终控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('最终无未捕获异常', pageErrors.length === 0, pageErrors.join(' | '));

await browser.close();
console.log('\n===== F3 补充测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
