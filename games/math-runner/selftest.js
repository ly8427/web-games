#!/usr/bin/env node
'use strict';
/*
 * 口算跑酷 · 出题引擎自检
 * 用法：  node games/math-runner/selftest.js
 *
 * 做法是从 index.html 里把 PURE_START 到 PURE_END 之间的代码【原样抽出来运行】，
 * 不是另抄一份。然后对每个知识点、每一关、每种题型大量出题，逐条核对：
 *   1. 结构：9 个知识点 × 10 关，关卡里引用的题型都存在，题型都被用到
 *      形状：每种题型按名字另写一遍要求（见下面的 SHAPE 表），出的题必须符合
 *   2. 答案：是题目算式的真实结果，不是负数；有余数的题 商≥1、0<余数<除数
 *   3. 分步过程：每一步「A 运算 B = C」都真的成立，最后一步的数就是答案
 *   4. 提示：第一次答错时给的提示里不出现答案（两个数位以上的答案）
 *   5. 错因识别：对「故意构造的典型错法」必须认出来；对正确答案必须不报警；对乱填的数不崩溃
 *   6. 出题：一关 10 题不重复、题型属于本关；题袋把一整套题出完才开始重复；换数字一定换得掉
 * 任何一条不过，退出码为 1。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const s = html.indexOf('/* PURE_START */'), e = html.indexOf('/* PURE_END */');
if (s < 0 || e < 0 || e <= s){ console.error('找不到 PURE_START / PURE_END 标记'); process.exit(2); }

const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(s, e) +
  '\n;this.__out = { KINDS, FAM, SKILLS, SKILL_MAP, KIND_LABEL, makeProblem, poolOf, buildQueue, bagDraw, variantOf,' +
  ' pKey, parSeconds, TIME_MULT, CAT_NAME, tablePhrase, carryCount, borrowCount };', ctx,
  { filename: 'pure-block.js' });
const E = ctx.__out;

let fails = 0, checks = 0;
function ok(cond, msg){
  checks++;
  if (!cond){ fails++; console.log('  ✗ ' + msg); }
}
function section(t){ console.log('\n■ ' + t); }

/* ---------- 1. 结构 ---------- */
section('1. 结构');
ok(E.SKILLS.length === 9, '知识点应為 9 个，实际 ' + E.SKILLS.length);
ok(E.SKILLS.filter(x => x.ext).length === 3, '拓展题库应为 3 个');
const usedKinds = new Set();
E.SKILLS.forEach(sk => {
  ok(sk.stages.length === 10, sk.id + ' 应有 10 关，实际 ' + sk.stages.length);
  sk.stages.forEach((st, i) => {
    const ks = Object.keys(st.kinds);
    ok(ks.length >= 1, sk.id + ' 第 ' + (i + 1) + ' 关没有题型');
    ks.forEach(k => { usedKinds.add(k); ok(!!E.KINDS[k], sk.id + ' 第 ' + (i + 1) + ' 关引用了不存在的题型 ' + k); });
  });
});
Object.keys(E.KINDS).forEach(k => ok(usedKinds.has(k), '题型 ' + k + ' 没有任何关卡用到'));
Object.keys(E.KINDS).forEach(k => ok(typeof E.KIND_LABEL[k] === 'string' && E.KIND_LABEL[k].length > 0, '题型 ' + k + ' 在自由练习里没有名字（KIND_LABEL）'));
const labels = Object.keys(E.KINDS).map(k => E.KIND_LABEL[k]);
ok(new Set(labels).size === labels.length, '自由练习里有两种题型重名');
const ids = new Set();
E.SKILLS.forEach(sk => { ok(!ids.has(sk.id), '知识点 id 重复 ' + sk.id); ids.add(sk.id); });

/* ---------- 工具 ---------- */
function allInts(str){ return (str.match(/\d+/g) || []).map(Number); }
/* 答案如果恰好等于题目里的某个数、或某个数的整十整百部分，提示里提到它就躲不开——这种情况不算泄露 */
function inherentNums(p){
  const s = new Set();
  [p.a, p.b, p.c].forEach(x => { if (x !== undefined) s.add(x); });
  [p.a, p.b].forEach(n => {
    if (!Number.isInteger(n)) return;
    String(n).split('').forEach((d, i, arr) => { if (+d) s.add(+d * 10 ** (arr.length - 1 - i)); });
    s.add(n - n % 10);
    for (let z = 1; n % 10 ** z === 0 && n > 0; z++) s.add(n / 10 ** z);
  });
  return s;
}
function partsOf(n){ return String(n).split('').map((d, i, arr) => +d * 10 ** (arr.length - 1 - i)).filter(x => x); }
function intersAdd(p){ const s = new Set([p.a]); let c = p.a; partsOf(p.b).forEach(q => { c += q; s.add(c); }); return s; }
function intersSub(p){ const s = new Set([p.a]); let c = p.a; partsOf(p.b).forEach(q => { c -= q; s.add(c); }); return s; }
function checkProblem(pr, where){
  const isRem = Array.isArray(pr.answer);
  if (isRem){
    ok(pr.answer.length === 2 && Number.isInteger(pr.answer[0]) && Number.isInteger(pr.answer[1]), where + ' 余数题答案形状不对');
    ok(pr.answer[0] >= 1 && pr.answer[1] >= 1 && pr.answer[1] < pr.p.b, where + ' 商或余数不合规矩 ' + pr.text + ' = ' + pr.answer);
  } else {
    ok(Number.isInteger(pr.answer) && pr.answer >= 0, where + ' 答案不是非负整数 ' + pr.text + ' = ' + pr.answer);
    if (pr.expr !== null){
      let v = null;
      try { v = Function('return (' + pr.expr + ');')(); } catch (x){ v = 'ERR ' + x.message; }
      ok(v === pr.answer, where + ' 答案和算式不符 ' + pr.text + ' 算式得 ' + v + ' 登记为 ' + pr.answer);
    }
  }
  /* 分步过程 */
  ok(Array.isArray(pr.steps) && pr.steps.length >= 1, where + ' 没有分步 ' + pr.text);
  pr.steps.forEach(line => {
    const re = /(\d+)\s*([+−×÷])\s*(\d+)\s*=\s*(\d+)/g;
    let m;
    while ((m = re.exec(line))){
      const a = +m[1], b = +m[3], c = +m[4];
      let want = null;
      if (m[2] === '+') want = a + b;
      if (m[2] === '−') want = a - b;
      if (m[2] === '×') want = a * b;
      if (m[2] === '÷') want = a / b;
      ok(want === c, where + ' 这一步算错了「' + line + '」（应为 ' + want + '）');
    }
  });
  if (!isRem){
    const last = allInts(pr.steps[pr.steps.length - 1]).pop();
    ok(last === pr.answer, where + ' 最后一步不是答案「' + pr.steps[pr.steps.length - 1] + '」答案 ' + pr.answer);
  } else {
    const last = pr.steps[pr.steps.length - 1];
    ok(last.indexOf(pr.answer[0]) >= 0 && last.indexOf(pr.answer[1]) >= 0, where + ' 最后一步没写出商和余数「' + last + '」');
  }
  /* 提示不泄露答案（答案和题目里某个数相同的除外，那种没法不提） */
  ok(typeof pr.hint === 'string' && pr.hint.length >= 4, where + ' 没有提示 ' + pr.text);
  const sameAsOperand = !isRem && inherentNums(pr.p).has(pr.answer);
  if (!isRem && pr.answer >= 10 && !sameAsOperand){
    const leak = new RegExp('(?<!\\d)' + pr.answer + '(?!\\d)').test(pr.hint);
    ok(!leak, where + ' 提示里出现了答案 ' + pr.text + ' →「' + pr.hint + '」');
  }
  /* 正确答案不许被报警 */
  ok(pr.diag(pr.answer) === null, where + ' 正确答案被报成错的 ' + pr.text + ' = ' + pr.answer);
  /* 乱填的数不许崩溃，报出来的类别必须认识 */
  for (const w of [0, 1, 7, 99, 100, 12345, 1000000007, -5, 2.5]){
    const r = pr.diag(isRem ? [w, 3] : w);
    ok(r === null || (typeof r.cat === 'string' && !!E.CAT_NAME[r.cat] && typeof r.text === 'string' && r.text.length > 0),
      where + ' 错因识别结果不像话 ' + pr.text + ' 错答 ' + w + ' → ' + JSON.stringify(r));
  }
  ok(pr.par >= 3 && pr.par <= 30, where + ' 目标用时超出范围 ' + pr.par);
}

/* ---------- 1b. 每种题型出的题，形状对不对 ---------- */
/* 下面这张表是按每种题型的「名字」另外写的一遍要求，和出题代码各写各的、互不照抄。
   出题代码要是不小心出了别的形状（曾经把「整十数乘整十数」出成了 100 × 4），这里会变红。 */
section('1b. 每种题型的形状（按题型名字另写的一遍要求）');
const d1 = n => n % 10, t1 = n => Math.floor(n / 10) % 10;
const between = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const mul10 = n => between(n, 10, 90) && n % 10 === 0;              /* 整十数 */
const mul100 = n => between(n, 100, 900) && n % 100 === 0;          /* 整百数 */
const noZero = n => d1(n) !== 0;                                     /* 个位不是 0 */
const in9 = n => between(n, 2, 9);
const f2 = n => n === 2 || n === 3, f45 = n => n === 4 || n === 5;
const cnt = (fn, a, b, lo, hi) => { const c = fn(a, b); return c >= lo && (hi == null || c <= hi); };
const SHAPE = {
  a10:  p => between(p.a, 1, 9) && between(p.b, 1, 9) && p.a <= p.b && p.a + p.b <= 10,
  s10:  p => between(p.a, 2, 10) && between(p.b, 1, 9) && p.b < p.a,
  a20n: p => between(p.a, 10, 18) && between(p.b, 1, 9) && p.a + p.b <= 20 && d1(p.a) + p.b < 10,
  a20c: p => between(p.a, 2, 9) && between(p.b, 2, 9) && p.a <= p.b && p.a + p.b >= 10,
  s20n: p => between(p.a, 11, 20) && between(p.b, 1, 9) && d1(p.a) >= p.b,
  s20b: p => between(p.a, 11, 18) && between(p.b, 2, 9) && d1(p.a) < p.b,
  t10a: p => mul10(p.a) && mul10(p.b) && p.a + p.b <= 100,
  t10s: p => mul10(p.a) && mul10(p.b) && p.b < p.a,
  a2d1n: p => between(p.a, 11, 99) && between(p.b, 2, 9) && d1(p.a) + p.b < 10,
  a2d1c: p => between(p.a, 11, 98) && between(p.b, 2, 9) && d1(p.a) > 0 && d1(p.a) + p.b >= 10 && p.a + p.b <= 100,
  s2d1n: p => between(p.a, 12, 99) && between(p.b, 2, 9) && d1(p.a) >= p.b,
  s2d1b: p => between(p.a, 21, 99) && between(p.b, 2, 9) && d1(p.a) > 0 && d1(p.a) < p.b,
  a2d2n: p => between(p.a, 11, 84) && between(p.b, 11, 89) && noZero(p.a) && noZero(p.b) && d1(p.a) + d1(p.b) < 10 && p.a + p.b < 100,
  a2d2c: p => between(p.a, 11, 89) && between(p.b, 11, 89) && noZero(p.a) && noZero(p.b) && d1(p.a) + d1(p.b) >= 10 && p.a + p.b <= 100,
  s2d2n: p => between(p.a, 21, 99) && between(p.b, 11, 89) && p.a > p.b && noZero(p.a) && noZero(p.b) && d1(p.a) >= d1(p.b),
  s2d2b: p => between(p.a, 21, 99) && between(p.b, 11, 89) && p.a > p.b && noZero(p.a) && noZero(p.b) && d1(p.a) < d1(p.b),
  m9a:  p => in9(p.a) && in9(p.b) && (f2(p.a) || f2(p.b)),
  m9b:  p => in9(p.a) && in9(p.b) && (f45(p.a) || f45(p.b)) && !f2(p.a) && !f2(p.b),
  m9c:  p => in9(p.a) && in9(p.b) && (p.a === 6 || p.b === 6),
  m9d:  p => in9(p.a) && in9(p.b) && (p.a === 7 || p.b === 7),
  m9e:  p => in9(p.a) && in9(p.b) && (p.a === 8 || p.b === 8),
  m9f:  p => in9(p.a) && in9(p.b) && (p.a === 9 || p.b === 9),
  m9:   p => in9(p.a) && in9(p.b),
  h100a: p => mul100(p.a) && mul100(p.b) && p.a + p.b <= 900,
  h100s: p => mul100(p.a) && mul100(p.b) && p.b < p.a,
  ht:   p => (p.op === '+' || p.op === '-') && p.a % 10 === 0 && between(p.a / 10, 11, 99) && d1(p.a / 10) > 0 &&
              (mul10(p.b) || (p.b % 100 === 0 && between(p.b, 100, 800))),
  a3d2n: p => between(p.a, 100, 999) && between(p.b, 10, 99) && noZero(p.a) && noZero(p.b) && d1(p.a) + d1(p.b) < 10 && t1(p.a) + t1(p.b) < 10 && p.a + p.b <= 999,
  a3d2c: p => between(p.a, 100, 999) && between(p.b, 10, 99) && noZero(p.a) && noZero(p.b) && d1(p.a) + d1(p.b) >= 10 && p.a + p.b <= 999,
  s3d2n: p => between(p.a, 101, 999) && between(p.b, 10, 99) && noZero(p.a) && noZero(p.b) && d1(p.a) >= d1(p.b) && t1(p.a) >= t1(p.b),
  s3d2b: p => between(p.a, 101, 999) && between(p.b, 10, 99) && noZero(p.a) && noZero(p.b) && d1(p.a) < d1(p.b),
  a3d3n: p => between(p.a, 100, 899) && between(p.b, 100, 899) && cnt(E.carryCount, p.a, p.b, 0, 0) && p.a + p.b <= 999,
  a3d3c: p => between(p.a, 100, 998) && between(p.b, 100, 998) && cnt(E.carryCount, p.a, p.b, 1, 1) && p.a + p.b <= 1998,
  a3d3cc: p => between(p.a, 100, 998) && between(p.b, 100, 998) && cnt(E.carryCount, p.a, p.b, 2) && p.a + p.b <= 1998,
  s3d3n: p => between(p.a, 101, 999) && between(p.b, 100, 998) && p.a > p.b && cnt(E.borrowCount, p.a, p.b, 0, 0),
  s3d3b: p => between(p.a, 101, 999) && between(p.b, 100, 998) && p.a > p.b && cnt(E.borrowCount, p.a, p.b, 1, 1),
  s3d3bb: p => between(p.a, 101, 999) && between(p.b, 100, 998) && p.a > p.b && cnt(E.borrowCount, p.a, p.b, 2),
  m10x1: p => mul10(p.a) && between(p.b, 2, 9),
  m100x1: p => mul100(p.a) && between(p.b, 2, 9),
  m2d1n: p => between(p.a, 11, 99) && between(p.b, 2, 9) && noZero(p.a) && d1(p.a) * p.b < 10 && t1(p.a) * p.b < 10,
  m2d1c1: p => between(p.a, 11, 99) && between(p.b, 2, 9) && noZero(p.a) && d1(p.a) * p.b >= 10 && p.a * p.b < 100,
  m2d1c2: p => between(p.a, 11, 99) && between(p.b, 2, 9) && noZero(p.a) && p.a * p.b >= 100,
  mhtx1: p => p.a % 10 === 0 && between(p.a / 10, 11, 99) && between(p.b, 2, 9) && d1(p.a / 10) > 0 && d1(p.a / 10) * p.b < 10 && t1(p.a / 10) * p.b < 10,
  cadd: p => between(p.a, 11, 49) && between(p.b, 11, 49) && [4, 6, 7, 8, 9, 10, 20, 30].includes(p.c) && p.a + p.b + p.c <= 111,
  cas:  p => between(p.a, 12, 79) && between(p.b, 12, 79) && between(p.c, 11, 59) && p.c !== p.b && p.a + p.b - p.c >= 10 && p.a + p.b - p.c <= 90,
  madd: p => in9(p.a) && in9(p.b) && between(p.c, 2, 30),
  msub: p => between(p.a, 3, 9) && in9(p.b) && p.c >= 2 && p.c <= Math.min(30, p.a * p.b - 1),
  am:   p => between(p.a, 2, 30) && in9(p.b) && in9(p.c) && p.a + p.b * p.c <= 99,
  sm:   p => between(p.a - p.b * p.c, 1, 30) && in9(p.b) && in9(p.c),
  paren: p => p.plus ? between(p.a, 2, 20) && between(p.b, 2, 20) && p.a + p.b <= 30 && in9(p.c) && (p.a + p.b) * p.c <= 200
                     : between(p.a, 5, 30) && between(p.b, 1, 29) && p.b < p.a && p.a - p.b >= 2 && in9(p.c) && (p.a - p.b) * p.c <= 200,
  d9l:  p => between(p.a, 2, 5) && in9(p.b),
  d9h:  p => between(p.a, 6, 9) && in9(p.b),
  d9:   p => in9(p.a) && in9(p.b),
  d9rs: p => between(p.a, 3, 20) && between(p.b, 2, 5) && p.a > p.b && p.a % p.b >= 1,
  d9r:  p => between(p.a, 5, 60) && in9(p.b) && p.a > p.b && p.a % p.b >= 1,
  m10x10: p => mul10(p.a) && mul10(p.b),
  m2d2t: p => between(p.a, 12, 99) && noZero(p.a) && mul10(p.b) && p.b >= 20,
  m2d2e: p => between(p.a, 11, 33) && between(p.b, 11, 33) && noZero(p.a) && noZero(p.b),
  m2d2:  p => between(p.a, 12, 98) && between(p.b, 12, 98) && noZero(p.a) && noZero(p.b)
};
ok(Object.keys(SHAPE).length === Object.keys(E.KINDS).length,
  '形状表里写了 ' + Object.keys(SHAPE).length + ' 种题型的要求，出题代码里有 ' + Object.keys(E.KINDS).length + ' 种');
let shapeBad = 0;
Object.keys(E.KINDS).forEach(k => {
  if (!SHAPE[k]){ ok(false, '题型 ' + k + ' 在形状表里没有写要求（新增题型必须补上）'); return; }
  let bad = 0, sample = '';
  E.poolOf(k).forEach(p => { if (!SHAPE[k](p)){ bad++; if (!sample) sample = JSON.stringify(p); } });
  ok(bad === 0, '题型 ' + k + '（' + E.KINDS[k].sub + '）有 ' + bad + ' 道题的形状不对，例如 ' + sample);
  shapeBad += bad;
});
console.log('  ' + Object.keys(E.KINDS).length + ' 种题型的题都符合各自的名字；形状不对的题 ' + shapeBad + ' 道');

/* ---------- 1c. 名字里写「进位 / 不进位 / 退位 / 不退位」的，每道题都要名实相符 ---------- */
section('1c. 名字里写进位、退位的，每道题都要名实相符');
let nameKinds = 0, nameBad = 0;
Object.keys(E.KINDS).forEach(k => {
  const fam = E.KINDS[k].fam, lab = E.KIND_LABEL[k] || E.KINDS[k].sub;
  let rule = null;
  if (fam === 'add' || fam === 'sub'){
    const fn = fam === 'add' ? E.carryCount : E.borrowCount, word = fam === 'add' ? '进位' : '退位';
    if (lab.includes('不' + word)) rule = p => fn(p.a, p.b) === 0;
    else if (lab.includes('连续' + word)) rule = p => fn(p.a, p.b) >= 2;
    else if (lab.includes(word)) rule = p => fn(p.a, p.b) >= 1;
  } else if (fam === 'm2d1'){
    const carries = p => d1(p.a) * p.b >= 10 || t1(p.a) * p.b >= 10;       /* 个位或十位乘满十，要向前一位进 */
    if (lab.includes('不进位')) rule = p => !carries(p);
    else if (lab.includes('不过百')) rule = p => carries(p) && p.a * p.b < 100;
    else if (lab.includes('进到百位')) rule = p => p.a * p.b >= 100;
    else if (lab.includes('进位')) rule = carries;
  } else if (lab === '凑十法') rule = p => d1(p.a) + d1(p.b) >= 10;
  else if (lab === '破十法') rule = p => d1(p.a) < p.b;
  if (!rule) return;
  nameKinds++;
  let bad = 0, sample = '';
  E.poolOf(k).forEach(p => { if (!rule(p)){ bad++; if (!sample) sample = JSON.stringify(p); } });
  ok(bad === 0, '题型 ' + k + '（' + lab + '）有 ' + bad + ' 道题名不副实，例如 ' + sample);
  nameBad += bad;
});
ok(nameKinds >= 15, '按名字定规则的题型应有十来种以上，实际只有 ' + nameKinds + ' 种（是不是名字改了？）');
console.log('  ' + nameKinds + ' 种题型的名字里写了进位、退位或凑十、破十；名不副实的题 ' + nameBad + ' 道');

/* ---------- 2～5. 每种题型把整套题都过一遍 ---------- */
section('2～5. 每种题型的每一道题');
let total = 0;
const pools = {};
for (const kind of Object.keys(E.KINDS)){
  const pool = E.poolOf(kind);
  pools[kind] = pool;
  const keys = new Set(pool.map(p => E.pKey(kind, p)));
  ok(keys.size === pool.length, '题型 ' + kind + ' 题库里有重复题');
  ok(pool.length >= 8, '题型 ' + kind + ' 题太少（' + pool.length + '）');
  pool.forEach((p, i) => { total++; checkProblem(E.makeProblem(kind, p), '[' + kind + ' #' + i + ']'); });
}
console.log('  共核对 ' + Object.keys(E.KINDS).length + ' 种题型、' + total + ' 道题');

/* 乘法表那几句话 */
section('乘法表句子');
[['7', '8', '七八五十六'], ['2', '2', '二二得四'], ['2', '5', '二五一十'], ['6', '7', '六七四十二'],
 ['9', '9', '九九八十一'], ['3', '4', '三四十二']].forEach(([a, b, want]) => {
  const got = E.tablePhrase(+a, +b);
  ok(got === want, '乘法表句子 ' + a + '×' + b + ' 应为「' + want + '」实际「' + got + '」');
});

/* ---------- 错因识别：故意构造典型错法 ---------- */
section('错因识别（构造典型错法，必须认出来）');
const hit = {};
function expect(cat, got, what){
  hit[cat] = hit[cat] || { n: 0, bad: 0 };
  hit[cat].n++;
  if (!got || got.cat !== cat){ hit[cat].bad++; if (hit[cat].bad <= 3) console.log('  ✗ ' + what + '：期望认出「' + E.CAT_NAME[cat] + '」，实际 ' + JSON.stringify(got)); }
  checks++; if (!got || got.cat !== cat) fails++;
}
const lowCarry = (a, b) => {           /* 最低的那一次进位发生在第几列 */
  const x = String(a).split('').reverse().map(Number), y = String(b).split('').reverse().map(Number);
  let c = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++){ const s = (x[i] || 0) + (y[i] || 0) + c; if (s >= 10) return i; c = s >= 10 ? 1 : 0; }
  return -1;
};
const lowBorrow = (a, b) => {
  const x = String(a).split('').reverse().map(Number), y = String(b).split('').reverse().map(Number);
  let br = 0;
  for (let i = 0; i < x.length; i++){ const v = x[i] - br, w = y[i] || 0; if (v < w) return i; br = v < w ? 1 : 0; }
  return -1;
};
for (const kind of Object.keys(E.KINDS)){
  const fam = E.KINDS[kind].fam;
  for (const p of pools[kind]){
    const pr = E.makeProblem(kind, p), t = kind + ' ' + pr.text;
    /* 加法。有些错答同时像两种错（比如 16+5 答成 11，既像看错成减法，又像忘了进位），
       那种构造不出来一个「唯一答案」，就不拿来考它。 */
    if (fam === 'add' || (fam === 'op' && p.op === '+')){
      const k = lowCarry(p.a, p.b);
      if (k >= 0){
        const w = pr.answer - 10 ** (k + 1);
        if (w >= 0 && w !== p.a - p.b && !intersAdd(p).has(w)) expect('carry', pr.diag(w), t + ' 错答 ' + w + '（忘进位）');
      } else {
        const w = pr.answer + 10;
        if (w !== p.a - p.b && !intersAdd(p).has(w)) expect('carry', pr.diag(w), t + ' 错答 ' + w + '（不该进却进）');
      }
      if (p.b >= 10 && p.b % 10){
        const w = p.a + p.b - p.b % 10;
        if (w !== p.a - p.b) expect('half', pr.diag(w), t + ' 错答 ' + w + '（只加了整十）');
      }
    }
    /* 减法 */
    if (fam === 'sub' || (fam === 'op' && p.op === '-')){
      const k = lowBorrow(p.a, p.b);
      const w = k >= 0 ? pr.answer + 10 ** (k + 1) : pr.answer - 10;
      if (w !== p.a + p.b && !intersSub(p).has(w))
        expect('borrow', pr.diag(w), t + ' 错答 ' + w + (k >= 0 ? '（借了没还）' : '（不该借却借）'));
      if (p.b >= 10 && p.b % 10){
        const w2 = p.a - (p.b - p.b % 10);
        /* 「个位倒着减」的错法有时正好也等于这个数（如 21−12 答成 11），那种分不清，不考 */
        const rev = +String(p.b).padStart(String(p.a).length, '0').split('').map((d, i) => Math.abs(+d - +String(p.a)[i])).join('');
        if (w2 !== p.a + p.b && w2 !== pr.answer + 10 && w2 !== pr.answer + 100 && w2 !== rev)
          expect('half', pr.diag(w2), t + ' 错答 ' + w2 + '（只减了整十）');
      }
    }
    if (fam === 'm9'){
      const x = p.b === 9 ? 8 : 9;
      expect('table', pr.diag(p.a * x), t + ' 错答 ' + p.a * x + '（记串成 ×' + x + '）');
    }
    if (fam === 'mulx'){
      const A = p.a / 10 ** zeros2(p.a), B = p.b / 10 ** zeros2(p.b);
      if (zeros2(p.a) + zeros2(p.b) > 0 && A * B !== pr.answer) expect('zero', pr.diag(A * B), t + ' 错答 ' + A * B + '（忘了添 0）');
    }
    if (fam === 'm2d1' && 10 * Math.floor(p.a / 10) * p.b !== p.a + p.b) expect('half', pr.diag(10 * Math.floor(p.a / 10) * p.b), t + '（只算整十那一半）');
    if (fam === 'm2d1') expect('table', pr.diag(10 * Math.floor(p.a / 10) * p.b + p.a % 10 * (p.b === 9 ? 8 : 9)), t + '（个位口诀记串）');
    if (fam === 'm2d2' && p.a * (p.b - p.b % 10) !== p.a + p.b) expect('half', pr.diag(p.a * (p.b - p.b % 10)), t + '（只算整十那一半）');
    if (fam === 'madd' || fam === 'msub') expect('half', pr.diag(p.a * p.b), t + '（只算了乘法）');
    if (fam === 'am') expect('order', pr.diag((p.a + p.b) * p.c), t + '（从左往右算）');
    if (fam === 'sm') expect('order', pr.diag((p.a - p.b) * p.c), t + '（从左往右算）');
    if (fam === 'paren') expect('order', pr.diag(p.plus ? p.a + p.b * p.c : p.a - p.b * p.c), t + '（没先算括号）');
    if (fam === 'cadd' || fam === 'cas') expect('half', pr.diag(p.a + p.b), t + '（只算了前两个数）');
    if (fam === 'd9r') expect('calc', pr.diag([Math.floor(p.a / p.b), p.b]), t + '（余数等于除数）');
    if (fam === 'd9'){
      expect('table', pr.diag(p.b === 9 ? 8 : 9), t + ' 错答 ' + (p.b === 9 ? 8 : 9));
    }
  }
}
function zeros2(n){ let z = 0; while (n % 10 === 0 && n > 0){ z++; n /= 10; } return z; }
Object.keys(hit).forEach(c => console.log('  ' + E.CAT_NAME[c] + '：构造 ' + hit[c].n + ' 个，认错 ' + hit[c].bad + ' 个'));

/* ---------- 6. 出题、题袋、换数字 ---------- */
section('6. 出题');
const bagKeySize = {};
E.SKILLS.forEach(sk => sk.stages.forEach((st, si) => {
  for (let round = 0; round < 6; round++){
    const bag = {};
    const q = E.buildQueue(bag, st.kinds, 10);
    ok(q.length === 10, sk.id + ' 第 ' + (si + 1) + ' 关出的题不够 10 道（' + q.length + '）');
    const seen = new Set();
    q.forEach(pr => {
      ok(!!st.kinds[pr.kind], sk.id + ' 第 ' + (si + 1) + ' 关混进了别的题型 ' + pr.kind);
      const key = E.pKey(pr.kind, pr.p);
      ok(!seen.has(key), sk.id + ' 第 ' + (si + 1) + ' 关一关里有重复题 ' + pr.text);
      seen.add(key);
      checkProblem(pr, '[' + sk.id + ' ' + (si + 1) + ']');
    });
  }
}));
for (const kind of Object.keys(E.KINDS)){
  const bag = {}, pool = pools[kind], got = new Set();
  for (let i = 0; i < pool.length; i++) got.add(E.pKey(kind, E.bagDraw(bag, kind)));
  ok(got.size === pool.length, '题型 ' + kind + ' 题袋一轮没把 ' + pool.length + ' 道题出全（只出全 ' + got.size + ' 道）');
  ok(bag[kind].i === pool.length, '题型 ' + kind + ' 题袋计数不对');
  const next = E.pKey(kind, E.bagDraw(bag, kind));
  ok(bag[kind].i === 1, '题型 ' + kind + ' 题袋出完一轮后没有重新开始');
  if (pool.length >= 2){
    pool.forEach(p => {
      const b2 = {};
      const v = E.variantOf(kind, p, b2);
      ok(E.pKey(kind, v) !== E.pKey(kind, p), '题型 ' + kind + ' 换数字没换掉 ' + JSON.stringify(p));
    });
  }
  bagKeySize[kind] = pool.length;
}
Object.keys(E.TIME_MULT).forEach(m => ok(E.parSeconds({ par: 8 }, E.TIME_MULT[m]) === Math.max(2, Math.round(8 * E.TIME_MULT[m])), '目标用时换算不对 ' + m));
const poolLine = Object.keys(pools).map(k => k + ':' + pools[k].length).join(' ');
console.log('  各题型题库大小（满 260 的表示原始题太多、按间隔抽了 260 道）：');
console.log('  ' + poolLine);

/* ---------- 举几个例子给人看 ---------- */
section('例子（给肉眼看的，不计分）');
[['a3d2c', { a: 128, b: 35 }], ['m2d1c1', { a: 27, b: 8 }], ['a3d3cc', { a: 365, b: 278 }],
 ['s3d3bb', { a: 302, b: 178 }], ['s2d2b', { a: 52, b: 45 }], ['a20c', { a: 8, b: 7 }],
 ['paren', { a: 7, b: 5, c: 6, plus: true }], ['d9r', { a: 17, b: 5 }]].forEach(([k, p]) => {
  const pr = E.makeProblem(k, p);
  console.log('  ' + pr.text + ' = ' + (Array.isArray(pr.answer) ? pr.answer[0] + ' 余 ' + pr.answer[1] : pr.answer));
  console.log('    提示：' + pr.hint);
  pr.steps.forEach(x => console.log('    步骤：' + x));
});

console.log('\n' + (fails ? '✗ 未通过：' + fails + ' / ' + checks : '✓ 全部通过：' + checks + ' 项核对'));
process.exit(fails ? 1 : 0);
