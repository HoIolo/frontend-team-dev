// F1 自动化测试：骨架 + 添加待办
// 用全局 Playwright 直接驱动 chromium，通过 file:// 加载 index.html。
// 运行：见 qa/run-f1.sh
import { chromium } from 'file:///C:/Program%20Files/nodejs/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.resolve(__dirname, '..', 'index.html');
const pageUrl = pathToFileURL(indexPath).href;
const shotDir = path.resolve(__dirname, 'screenshots');

let passed = 0;
let failed = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; results.push(`  PASS  ${name}`); }
  else { failed++; results.push(`  FAIL  ${name}${detail ? ' -> ' + detail : ''}`); }
}

const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();

// 收集控制台报错与页面异常
const consoleErrors = [];
const pageErrors = [];
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page.on('pageerror', (err) => pageErrors.push(err.message));

await page.goto(pageUrl);

// 1. 页面加载与基础元素存在
check('页面有输入框', await page.locator('#todo-input').count() === 1);
check('页面有添加按钮', await page.locator('.todo-form__btn').count() === 1);
check('页面有列表容器', await page.locator('#todo-list').count() === 1);

// 空态：初始列表为空、空态提示可见
check('初始列表为空', await page.locator('.todo-item').count() === 0);
check('初始空态提示可见', await page.locator('#empty-hint').isVisible());
await page.screenshot({ path: path.join(shotDir, 'f1-01-empty.png') });

// 2. 点击按钮添加
await page.fill('#todo-input', '买牛奶');
await page.click('.todo-form__btn');
check('点击按钮后新增一项', await page.locator('.todo-item').count() === 1);
check('新增项文本正确', (await page.locator('.todo-item__text').first().textContent()) === '买牛奶');
check('添加后输入框清空', (await page.inputValue('#todo-input')) === '');
check('添加后空态提示隐藏', !(await page.locator('#empty-hint').isVisible()));

// 3. 回车添加
await page.fill('#todo-input', '写报告');
await page.press('#todo-input', 'Enter');
check('回车后新增第二项', await page.locator('.todo-item').count() === 2);
check('第二项文本正确', (await page.locator('.todo-item__text').nth(1).textContent()) === '写报告');
await page.screenshot({ path: path.join(shotDir, 'f1-02-two-items.png') });

// 4. 空内容不予添加
await page.fill('#todo-input', '');
await page.click('.todo-form__btn');
check('空字符串不新增', await page.locator('.todo-item').count() === 2);

// 4b. 纯空格不予添加
await page.fill('#todo-input', '     ');
await page.press('#todo-input', 'Enter');
check('纯空格不新增', await page.locator('.todo-item').count() === 2);
check('纯空格被拒后输入框未被清空(说明走了拒绝分支)',
  (await page.inputValue('#todo-input')) === '     ');

// 4c. 含前后空格的内容应被 trim 后添加
await page.fill('#todo-input', '  遛狗  ');
await page.press('#todo-input', 'Enter');
check('前后空格内容被 trim 后添加',
  (await page.locator('.todo-item__text').last().textContent()) === '遛狗');

// 6. XSS 防护：输入脚本/HTML 应作为纯文本展示，不被解析
const xssPayload = '<img src=x onerror=alert(1)><b>boom</b>';
await page.fill('#todo-input', xssPayload);
await page.press('#todo-input', 'Enter');
const lastItem = page.locator('.todo-item__text').last();
check('XSS 内容按纯文本展示(textContent 原样)',
  (await lastItem.textContent()) === xssPayload);
check('XSS 内容未注入 img 子元素', await lastItem.locator('img').count() === 0);
check('XSS 内容未注入 b 子元素', await lastItem.locator('b').count() === 0);
// 验证整页没有被注入的 img（onerror 攻击向量）
check('整页未出现被注入的 <img>', await page.locator('.todo-list img').count() === 0);
await page.screenshot({ path: path.join(shotDir, 'f1-03-xss-as-text.png') });

// 边界：超长文本（input maxlength=200，这里测程序层不崩）
const longText = '啊'.repeat(200);
await page.fill('#todo-input', longText);
await page.press('#todo-input', 'Enter');
check('超长(200字)文本可添加且文本完整',
  (await page.locator('.todo-item__text').last().textContent()).length === 200);

// 7. 控制台无报错
check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

// 移动端视口截图（响应式不破版的视觉证据）
await page.setViewportSize({ width: 375, height: 667 });
await page.screenshot({ path: path.join(shotDir, 'f1-04-mobile-375.png') });

await browser.close();

console.log('\n===== F1 自动化测试结果 =====');
console.log(results.join('\n'));
console.log(`\n通过 ${passed} / 失败 ${failed}`);
console.log('截图目录:', shotDir);
process.exit(failed > 0 ? 1 : 0);
