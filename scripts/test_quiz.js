#!/usr/bin/env node
/* 混合题型单文件页自检：node test_quiz.js page.html questions.json outDir */
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const [pageArg, bankArg, outArg] = process.argv.slice(2);
if (!pageArg || !bankArg || !outArg) {
  console.error("用法: node test_quiz.js page.html questions.json outDir");
  process.exit(2);
}
const PAGE = path.resolve(pageArg);
const BANK = JSON.parse(fs.readFileSync(path.resolve(bankArg), "utf8"));
const OUT = path.resolve(outArg);
const N = BANK.questions.length;
const SINGLE = BANK.questions.find(q => q.type === "single") || BANK.questions[0];
const MULTI = BANK.questions.find(q => q.type === "multi") || SINGLE;
const BLANK = BANK.questions.find(q => q.type === "blank") || SINGLE;
const SHORT = BANK.questions.find(q => q.type === "short") || SINGLE;
const BLANK_FILLS = (BLANK.blanks || []).map(b => b.accept[0]);
const SHORT_FILL = (SHORT.points || []).slice(0, 2).map(p => p.text).join("；");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function ok(cond, label, detail) {
  results.push({ cond: !!cond, label, detail });
  console.log((cond ? "  ok   " : "  FAIL ") + label + (detail ? "：" + detail : ""));
}

async function main() {
  const profile = path.join(OUT, "chrome-profile");
  fs.rmSync(profile, { recursive: true, force: true });
  const port = 9600 + Math.floor(Math.random() * 200);
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=" + port, "--remote-allow-origins=*",
    "--user-data-dir=" + profile, "--no-first-run", "--window-size=1254,900", require("url").pathToFileURL(PAGE).href], { stdio: "ignore" });

  let target = null;
  for (let i = 0; i < 120; i++) {
    try {
      const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
      target = list.find(t => t.type === "page" && /demo\.html|file:/.test(String(t.url))) ||
               list.find(t => t.type === "page" && String(t.url) !== "about:blank");
      if (target) break;
    } catch (e) {}
    await new Promise(r => setTimeout(r, 100));
  }
  if (!target) throw new Error("Chrome 没起来");
  console.log("TARGET: " + target.url + " | " + target.title);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let seq = 0; const pend = new Map(); const errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || "exception");
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++seq; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = (expr) => send("Runtime.evaluate", { expression: expr, returnByValue: true });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await send("Runtime.enable");
  for (let i = 0; i < 50; i++) {
    const r = await ev("document.readyState + '|' + !!document.querySelector('aside,.side')");
    if (r.result.result.value === "complete|true") break;
    await wait(100);
  }
  await wait(300);

  const meta = await ev(`JSON.stringify({title:document.title,cards:document.querySelectorAll('.q[data-id]').length,h1:document.querySelector('h1').textContent,sticky:getComputedStyle(document.querySelector('aside,.side')).position,hasPlaceholder:document.documentElement.innerHTML.includes('__BANK__')||document.documentElement.innerHTML.includes('__META__'),ext:document.querySelectorAll('script[src],link[href]').length})`);
  if (!meta.result.result.value) {
    console.log("META RAW: " + JSON.stringify(meta.result).slice(0, 500));
    process.exit(1);
  }
  const m0 = JSON.parse(meta.result.result.value);
  ok(m0.cards === N, "题卡数量 = " + N, m0.cards);
  ok(m0.hasPlaceholder === false, "占位符已替换");
  ok(/刷题/.test(m0.title), "标题已注入", m0.title);
  ok(m0.ext === 0, "无外链脚本/样式", m0.ext);
  ok(m0.sticky === "sticky", "右侧栏是 sticky");
  const initUi = await ev(`JSON.stringify({navHidden:document.getElementById('navPanel').hidden,sideTimer:document.getElementById('sideTimer')?document.getElementById('sideTimer').textContent:null,pTimers:document.querySelectorAll('#pTimer,#dTimer').length,expanded:document.getElementById('expToggle').textContent})`);
  const iu = JSON.parse(initUi.result.result.value);
  ok(iu.navHidden === false, "整套试卷显示右侧试卷总览");
  ok(!!iu.sideTimer && iu.pTimers === 0, "计时器只在右侧栏计时行");
  ok(/展开/.test(iu.expanded || ""), "解析默认展开标签", iu.expanded);

  // 空卷提交
  await ev("document.getElementById('submitPaper').click()");
  await wait(500);
  const empty = await ev(`JSON.stringify({score:document.getElementById('pScore').textContent,submitted:document.getElementById('submitPaper').textContent,results:document.querySelectorAll('.q[data-id] .fb').length,withAnswer:[...document.querySelectorAll('.q[data-id] .fb')].filter(f=>/正确答案|正确项|标准答案|采分点/.test(f.innerText)).length,openExp:[...document.querySelectorAll('.q[data-id] details.exp')].filter(d=>d.open).length,expTotal:document.querySelectorAll('.q[data-id] details.exp').length})`);
  const e0 = JSON.parse(empty.result.result.value);
  ok(e0.score === "0", "空卷可提交且得 0 分", e0.score);
  ok(e0.results === N, "每道题都给出结果", e0.results);
  ok(e0.withAnswer === N, "空卷提交后每题仍显示答案", e0.withAnswer);
  ok(e0.openExp === e0.expTotal && e0.expTotal > 0, "提交后解析默认展开", e0.openExp + "/" + e0.expTotal);

  // 清空记录重新答
  await ev("localStorage.clear()");
  await send("Page.reload");
  await wait(1200);

  await ev(`document.querySelector('#pq-${SINGLE.id} .opt').click()`);
  await ev(`[...document.querySelectorAll('#pq-${MULTI.id} .opt')].slice(0,2).forEach(b=>b.click())`);
  await ev(`(()=>{const vals=${JSON.stringify(BLANK_FILLS)};vals.forEach((v,i)=>{const el=document.querySelector("#pq-${BLANK.id} input[data-blank='"+i+"']");if(el){el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))}})})()`);
  await ev(`(()=>{const t=document.querySelector('#pq-${SHORT.id} textarea');t.value=${JSON.stringify(SHORT_FILL)};t.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await ev(`document.querySelector('#pq-${SINGLE.id} [data-fav]').click()`);
  await ev(`(()=>{const t=document.querySelector('#pq-${SINGLE.id} textarea.note');t.value='自测笔记';t.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await wait(300);
  ok((await ev("document.querySelector('#pq-1 [data-fav]').classList.contains('off')")).result.result.value === false, "收藏星点亮");

  await ev("document.getElementById('submitPaper').click()");
  await wait(600);
  const graded = await ev(`JSON.stringify({score:document.getElementById('pScore').textContent,multi:document.querySelector('#pq-${MULTI.id} .fb')?.innerText.slice(0,40),blank:document.querySelector('#pq-${BLANK.id} .fb')?.innerText.slice(0,80),short:document.querySelector('#pq-${SHORT.id} .fb')?.innerText.slice(0,80),notes:document.querySelectorAll('textarea.note').length,favs:document.querySelectorAll('[data-fav]:not(.off)').length})`);
  const g0 = JSON.parse(graded.result.result.value);
  ok(parseInt(g0.score, 10) > 0, "作答后总分 > 0", g0.score);
  ok(/多选/.test(g0.multi || "") || /%/.test(g0.multi || ""), "多选有比例分", (g0.multi || "").replace(/\n/g, " "));
  ok(/100%/.test(g0.blank || ""), "填空全对", (g0.blank || "").replace(/\n/g, " "));
  const shortPct = (/(\d+)%/.exec(g0.short || "") || [])[1];
  ok(shortPct && +shortPct > 0 && +shortPct < 100, "简答按采分点给部分分", (g0.short || "").replace(/\n/g, " "));
  ok(g0.notes === N, "每题都有笔记框", g0.notes);
  ok(g0.favs === 1, "收藏数量 1", g0.favs);

  // 解析折叠
  const det = await ev(`(()=>{const d=document.querySelector('details.exp');if(!d)return 'none';d.open=false;const a=d.open;d.querySelector('summary').click();return JSON.stringify({before:a,after:d.open})})()`);
  const d0 = JSON.parse(det.result.result.value === "none" ? '{"before":null,"after":null}' : det.result.result.value);
  ok(d0.after === true, "解析可展开", JSON.stringify(d0));

  // 只看错题/部分分
  await ev("document.getElementById('filterFull').click()");
  await wait(300);
  const filt = await ev(`JSON.stringify({shown:document.querySelectorAll('.q[data-id]').length,label:document.getElementById('filterFull').textContent})`);
  const f0 = JSON.parse(filt.result.result.value);
  ok(f0.shown < N && f0.shown >= 1, "筛选只留未满分", f0.shown + " / " + N);
  ok(/显示全部/.test(f0.label), "筛选按钮文案切换", f0.label);

  // 导出
  await ev("document.getElementById('exportFmt').value='md';document.getElementById('exportPaper').click()");
  await wait(300);
  ok((await ev("document.getElementById('toast').textContent")).result.result.value.includes("已导出"), "导出 Markdown 有提示");

  // 逐题：空提交 + 键盘
  await ev("document.getElementById('tabDrill').click()");
  await wait(500);
  const dType = (await ev("document.getElementById('dType').textContent")).result.result.value;
  await ev("document.getElementById('dSubmit').click()");
  await wait(500);
  const drillEmpty = await ev(`JSON.stringify({hidden:document.getElementById('dSubmit').hidden,next:document.getElementById('dNext').disabled,fb:document.getElementById('dFb').innerText.slice(0,20)})`);
  const de0 = JSON.parse(drillEmpty.result.result.value);
  ok(de0.hidden === true && de0.next === false, "逐题空提交后按钮消失、下一题可用", JSON.stringify(de0));
  ok(/0%|未作答/.test(de0.fb), "空答按 0 分提示", de0.fb.replace(/\n/g, " "));
  const drillUi = await ev(`JSON.stringify({navHidden:document.getElementById('navPanel').hidden,sideTimer:document.getElementById('sideTimer').textContent,pTimers:document.querySelectorAll('#pTimer,#dTimer').length,expOpen:document.querySelector('#dFb details.exp')?.open,hasRef:/标准答案|正确答案|正确项|采分点/.test(document.getElementById('dFb').innerText)})`);
  const du = JSON.parse(drillUi.result.result.value);
  ok(du.navHidden === true, "逐题闯关侧栏隐藏试卷总览");
  ok(du.pTimers === 0 && /\d\d:\d\d|—/.test(du.sideTimer), "逐题闯关计时器也在右侧栏");
  ok(du.hasRef === true, "逐题空提交也显示参考答案");
  ok(du.expOpen === true, "逐题提交后解析默认展开");

  await ev("document.getElementById('dNext').click()");
  await wait(400);
  const t2 = (await ev("document.getElementById('dType').textContent")).result.result.value;
  if (t2 === "单选" || t2 === "多选") {
    await ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'b',bubbles:true}))`);
    await wait(200);
    ok((await ev("document.querySelectorAll('#dBody .opt.sel').length")).result.result.value >= 1, "键盘 B 选中选项");
  } else {
    ok(true, "键盘用例跳过（当前不是选择题）");
  }

  // 错题本分组
  await ev("document.getElementById('openWrong').click()");
  await wait(400);
  const wb = await ev(`JSON.stringify({hidden:document.getElementById('wrongModal').hidden,groups:document.querySelectorAll('.wb-group').length,practice:document.querySelectorAll('[data-practice]').length})`);
  const w0 = JSON.parse(wb.result.result.value);
  ok(w0.hidden === false && w0.groups >= 1, "错题本按知识点分组", w0.groups + " 组");
  ok(w0.practice >= 1, "每组有只练这组按钮", w0.practice);
  await ev("document.querySelector('[data-practice]').click()");
  await wait(400);
  ok((await ev("!document.getElementById('dTopic').hidden")).result.result.value === true, "点只练这组后出现筛选 chip");

  // 错题本弹窗：顶栏固定在上方，内容只在弹窗内滚动
  await ev("document.getElementById('openWrong').click()");
  await wait(400);
  const mb = await ev(`(()=>{const body=document.getElementById('modalBody');const head=document.querySelector('.modalhead');const t0=Math.round(head.getBoundingClientRect().top);const before=Math.round(body.getBoundingClientRect().top);body.scrollTop=body.scrollHeight;const t1=Math.round(head.getBoundingClientRect().top);const after=Math.round(body.getBoundingClientRect().top);const over=getComputedStyle(body).overflowY;return JSON.stringify({t0,t1,before,after,over,scrollTop:body.scrollTop>0,pageLock:getComputedStyle(document.body).overflow==='hidden'})})()`);
  const mbs = JSON.parse(mb.result.result.value);
  ok(mbs.t0 === mbs.t1 && mbs.before === mbs.after && mbs.over === "auto" && mbs.scrollTop, "错题本顶栏固定、内容只滚动在弹窗内", JSON.stringify(mbs));
  ok(mbs.pageLock === true, "错题本打开时页面滚动锁定");

  // 侧栏滚动条独立
  const side = await ev(`JSON.stringify({ch:document.querySelector('aside,.side').clientHeight,sh:document.querySelector('aside,.side').scrollHeight})`);
  const s0 = JSON.parse(side.result.result.value);
  ok(s0.sh > s0.ch, "右侧栏内容超出时可内部滚动", s0.sh + " > " + s0.ch);

  await wait(300);
  ok(errors.length === 0, "无 JS/控制台错误", errors.slice(0, 2).join(" | "));

  const failed = results.filter(r => !r.cond);
  console.log("\nRESULT: " + (failed.length ? "FAIL (" + failed.length + ")" : "ALL PASS"));
  ws.close(); chrome.kill();
  process.exit(failed.length ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
