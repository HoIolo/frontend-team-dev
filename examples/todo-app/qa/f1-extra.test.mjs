// F1 补充用例：<script> XSS、裸特殊字符显示、连续快速添加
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
const consoleErrors = [], pageErrors = [], dialogs = [];
page.on('console', m => { if (m.type()==='error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));
page.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
await page.goto(pageUrl);

// <script> 注入
const scriptPayload = '<script>alert(1)<\/script>';
await page.fill('#todo-input', scriptPayload);
await page.press('#todo-input', 'Enter');
const last = page.locator('.todo-item__text').last();
check('<script> 原样作纯文本', (await last.textContent()) === scriptPayload);
check('<script> 未注入 script 元素', await last.locator('script').count() === 0);

// 裸特殊字符 & < > " '
const special = `a & b < c > d " e ' f`;
await page.fill('#todo-input', special);
await page.press('#todo-input', 'Enter');
check('特殊字符 & < > " \' 原样显示', (await page.locator('.todo-item__text').last().textContent()) === special);

// 连续快速添加 5 条
const before = await page.locator('.todo-item').count();
for (let i = 0; i < 5; i++) {
  await page.fill('#todo-input', 'rapid-' + i);
  await page.press('#todo-input', 'Enter');
}
check('连续快速添加 5 条全部入列', (await page.locator('.todo-item').count()) === before + 5);

// 无弹窗、控制台干净
check('全程无 alert/dialog 弹出（XSS 未执行）', dialogs.length === 0, dialogs.join(' | '));
check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

await page.screenshot({ path: path.join(shotDir, 'f1-05-extra-xss-special.png') });
await browser.close();
console.log('\n===== F1 补充测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
process.exit(failed > 0 ? 1 : 0);
