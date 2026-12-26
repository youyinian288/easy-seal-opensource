/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const path = require('node:path');
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  let resolved = null;
  if (request.startsWith('@/')) {
    resolved = path.join(process.cwd(), 'src', request.slice(2)) + '.ts';
  } else if (request.startsWith('./') || request.startsWith('../')) {
    const fromDir = parent ? path.dirname(parent.filename) : process.cwd();
    const candidate = path.resolve(fromDir, request);
    if (fs.existsSync(candidate + '.ts')) resolved = candidate + '.ts';
    else if (fs.existsSync(candidate)) resolved = candidate;
  }
  if (resolved && resolved.endsWith('.ts')) {
    const mod = new Module(resolved, parent);
    mod.filename = resolved;
    mod.paths = Module._nodeModulePaths(path.dirname(resolved));
    mod._compile(ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, resolved);
    return mod.exports;
  }
  return origLoad.call(this, request, parent, isMain);
};
const file = process.cwd() + '/src/lib/seal.ts';
const compiled = new Module(file, module);
compiled.filename = file;
compiled.paths = Module._nodeModulePaths(process.cwd());
compiled._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const positions = [];
const ctx = { save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {}, rotate() {}, fillText() {}, measureText() { return { width: 16 }; }, translate(x, y) { positions.push({ x, y }); } };
const textConfig = { fontFamily: 'sans-serif', fontSize: 16, offsetY: 0 };
compiled.exports.drawSeal(ctx, { type: 'circle', config: { width: 200, height: 200, borderWidth: 5, borderColor: 'red', color: 'red', mainText: '上', subText: '下', mainTextConfig: textConfig, subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0 } });
assert.equal(positions.length, 2);
assert.ok(Math.abs(positions[0].x - 100) < 0.001 && positions[0].y < 100, '主文字居中于上方');
assert.ok(Math.abs(positions[1].x - 100) < 0.001 && positions[1].y > 100, '副文字居中于下方');
console.log('圆形印章上下文字位置正确');
positions.length = 0;
ctx.ellipse = () => {};
compiled.exports.drawSeal(ctx, { type: 'oval', config: { width: 400, height: 200, borderWidth: 5, borderColor: 'red', color: 'red', mainText: '一二三', subText: '', mainTextConfig: { ...textConfig, fontSize: 30 }, subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0 } });
assert.equal(positions.length, 3);
const left = positions[0], middle = positions[1], right = positions[2];
assert.ok(left.x < middle.x && middle.x < right.x, '椭圆文字从左到右排列');
assert.ok(Math.abs(middle.x - 200) < 0.001, '椭圆文字居中');
assert.ok(Math.abs(((left.x - 200) / 169.5) ** 2 + ((left.y - 100) / 69.5) ** 2 - 1) < 0.001, '椭圆文字沿椭圆路径排列');
console.log('椭圆印章文字路径正确');
positions.length = 0;
ctx.measureText = () => ({ width: 30 });
compiled.exports.drawSeal(ctx, { type: 'circle', config: { width: 400, height: 400, borderWidth: 10, borderColor: 'red', color: 'red', mainText: '中文', subText: '', mainTextConfig: { ...textConfig, fontSize: 30, spacing: 0 }, subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0 } });
assert.ok(positions[1].x - positions[0].x > 29, '中文字距使用实际字宽，避免重叠');
console.log('弧形文字按实际字宽排列');
let importedDraw;
ctx.drawImage = (...args) => { importedDraw = args; };
const importedImage = {};
compiled.exports.drawSeal(ctx, { type: 'imported', config: { width: 320, height: 160 } }, importedImage);
assert.deepEqual(importedDraw, [importedImage, 0, 0, 320, 160], '导入印章按配置尺寸绘制原图');
console.log('导入图片印章绘制正确');
positions.length = 0;
Object.assign(ctx, { scale() {}, rect() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} });
compiled.exports.drawSeal(ctx, { type: 'circle', config: {
  width: 400, height: 400, borderWidth: 24, mainText: '上', subText: '合',
  mainTextConfig: textConfig, subTextConfig: { ...textConfig, fontSize: 36 },
  code: '1', codeConfig: { ...textConfig, fontSize: 20 },
  date: '日', dateConfig: { ...textConfig, fontSize: 18, offsetY: 30 },
  centerIcon: 'star', centerIconSize: 96
} });
const [, subtitle, serial, date, star] = positions;
assert.ok(subtitle.y - 18 > star.y + 48, '副文避开五角星');
assert.ok(date.y - 9 > subtitle.y + 18, '日期与副文分行');
assert.ok(serial.y - 10 > date.y + 9, '底弧编号避开日期');
assert.ok(serial.y + 10 < 400 - 36, '编号与边框留白');

// 验证阴刻（白文）与古印界格渲染
const ops = [];
const yinCtx = {
  save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {}, rotate() {},
  fillText() {}, measureText() { return { width: 20 }; }, translate() {}, scale() {},
  rect() {}, moveTo() { ops.push('moveTo'); }, lineTo() { ops.push('lineTo'); }, closePath() {}, fill() {},
  fillRect() { ops.push('fillRect'); }, strokeRect() { ops.push('strokeRect'); },
  set globalCompositeOperation(v) { ops.push(`comp:${v}`); },
};
compiled.exports.drawSeal(yinCtx, {
  type: 'square',
  config: {
    width: 320, height: 320, borderWidth: 5, borderColor: '#bc392a', color: '#bc392a',
    mainText: '吉祥如意', subText: '',
    mainTextConfig: { fontFamily: 'EBAS', fontSize: 76, layout: 'vertical', offsetY: 0 },
    subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0,
    carvingStyle: 'yin', frameStyle: 'grid',
  },
});
assert.ok(ops.includes('strokeRect'), '古印外框已绘制');
assert.ok(ops.includes('fillRect'), '白文实心底已绘制');
assert.ok(ops.includes('comp:destination-out'), '白文镂空使用 destination-out');
assert.ok(ops.includes('moveTo') && ops.includes('lineTo'), '古印界格线已绘制');
console.log('白文阴刻与古印界格渲染正确');

// 验证多行 Firmenstempel / 矩形 dateBand 双色分割 / 交互表格章 (Kontierungsstempel & AEC Review)
const fillStyles = [];
const drawnTexts = [];
const lineOps = [];
const arcCalls = [];
const drawImageCalls = [];
const translateCalls = [];
const tableCtx = {
  save() {}, restore() {}, beginPath() {},
  arc(x, y, r) { arcCalls.push({ x, y, r }); },
  ellipse() {},
  stroke() { lineOps.push('stroke'); }, rotate() {}, scale() {},
  rect() {}, strokeRect() {}, fillRect() {},
  moveTo(x, y) { lineOps.push(['move', x, y]); },
  lineTo(x, y) { lineOps.push(['line', x, y]); }, closePath() {}, fill() {},
  translate(x, y) { translateCalls.push({ x, y }); },
  drawImage(img, dx, dy, dw, dh) { drawImageCalls.push({ dx, dy, dw, dh }); },
  measureText(t) { return { width: String(t).length * 8 }; },
  set fillStyle(v) { fillStyles.push(v); },
  set strokeStyle(v) { this._stroke = v; },
  fillText(t) { drawnTexts.push(String(t)); },
};

compiled.exports.drawSeal(tableCtx, {
  type: 'rectangle',
  config: {
    width: 580, height: 220, borderWidth: 6, color: '#1f2937', borderColor: '#1f2937',
    mainText: 'Muster GmbH\nBerlin\nHRB 12345 B',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'line', offsetY: 0, bold: true, align: 'left' },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0,
  },
});
assert.deepEqual(drawnTexts, ['Muster GmbH', 'Berlin', 'HRB 12345 B'], '多行 Firmenstempel 按换行分行渲染');

drawnTexts.length = 0;
fillStyles.length = 0;
lineOps.length = 0;
compiled.exports.drawSeal(tableCtx, {
  type: 'rectangle',
  config: {
    width: 490, height: 280, borderWidth: 7, color: '#173d8f', borderColor: '#173d8f',
    mainText: 'MUSTER GMBH',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 30, layout: 'line', offsetY: 0, bold: true },
    date: '08.12.2026',
    dateConfig: { fontFamily: 'Arial', fontSize: 36, layout: 'line', offsetY: 0, color: '#c52d2c', bold: true },
    subText: 'EINGEGANGEN',
    subTextConfig: { fontFamily: 'Arial', fontSize: 28, layout: 'line', offsetY: 0, bold: true },
    dateBand: true, dividers: true, centerIcon: 'none', centerIconSize: 0,
  },
});
assert.ok(fillStyles.includes('#c52d2c'), '矩形 dateBand 保留双色日期印色');
assert.ok(lineOps.some((op) => Array.isArray(op) && op[0] === 'move'), '矩形 dateBand 绘制横向分隔线');

drawnTexts.length = 0;
lineOps.length = 0;
compiled.exports.drawSeal(tableCtx, {
  type: 'rectangle',
  config: {
    width: 600, height: 400, borderWidth: 7, color: '#173d8f', borderColor: '#173d8f',
    mainText: 'KONTIERUNGSSTEMPEL',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 26, layout: 'line', offsetY: 0, bold: true },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0,
    tableRows: [
      { label: 'Konto', value: '4980' },
      { label: 'Datum', value: '08.12.2026' },
    ],
  },
});
assert.ok(drawnTexts.includes('KONTIERUNGSSTEMPEL') && drawnTexts.includes('4980') && drawnTexts.includes('08.12.2026'), 'Kontierungsstempel 表格字段渲染正确');

// 验证全部 de / fr / en 模板可正常实例化并渲染
const tplFile = process.cwd() + '/src/lib/seal-templates.ts';
const tplMod = new Module(tplFile, module);
tplMod.filename = tplFile;
tplMod.paths = Module._nodeModulePaths(process.cwd());
tplMod._compile(ts.transpileModule(fs.readFileSync(tplFile, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, tplFile);

for (const lang of ['de', 'fr', 'en', 'zh-TW', 'ja']) {
  const list = tplMod.exports.getAllTemplates(lang);
  assert.ok(list.length >= 12, `${lang} 模板数量充足`);
  for (const tpl of list) {
    compiled.exports.drawSeal(tableCtx, tpl);
  }
}

// 验证繁中 TW/HK 本土印章与日本和历模板存在
const twList = tplMod.exports.getAllTemplates('zh-TW');
for (const reqKey of ['twBigSeal24', 'twSmallSeal15', 'twInvoiceBlue', 'hkSignBarBlue', 'hkRoundChopBlue']) {
  const found = twList.find((t) => t.nameKey === reqKey);
  assert.ok(found, `zh-TW 包含本土模板 ${reqKey}`);
  assert.notEqual(found.config.centerIcon, 'star', `${reqKey} 不包含五星图标`);
}
const jaList = tplMod.exports.getAllTemplates('ja');
assert.ok(jaList.some((t) => t.name.includes('令和')), 'ja 包含令和和历日付印');

// 验证左侧公司 Logo 渲染与右侧文字偏移
drawImageCalls.length = 0;
translateCalls.length = 0;
drawnTexts.length = 0;
compiled.exports.drawSeal(tableCtx, {
  type: 'rectangle',
  config: {
    width: 580, height: 220, borderWidth: 6, color: '#173d8f', borderColor: '#173d8f',
    mainText: 'Muster GmbH\nBerlin',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'line', offsetY: 0, bold: true, align: 'left' },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0,
    leftLogo: 'data:image/png;base64,iVBORw0KGgo=', leftLogoWidthRatio: 0.25,
  },
}, undefined, { naturalWidth: 100, naturalHeight: 100, width: 100, height: 100 });
assert.equal(drawImageCalls.length, 1, '矩形企业章支持左侧嵌入 Logo');
assert.ok(translateCalls.some((t) => t.x > 50), '左侧嵌入 Logo 后文字水平右移避让');

// 验证香港小圆章双外圈 + 内圈
arcCalls.length = 0;
compiled.exports.drawSeal(tableCtx, twList.find((t) => t.nameKey === 'hkRoundChopBlue'));
assert.ok(arcCalls.length >= 3, '香港小圆章绘制外圈 + 双外圈 + 内圈共 3 道圆环');

// 验证香港条形签名章绘制签字横线
lineOps.length = 0;
drawnTexts.length = 0;
compiled.exports.drawSeal(tableCtx, twList.find((t) => t.nameKey === 'hkSignBarBlue'));
assert.ok(lineOps.some((op) => Array.isArray(op) && op[0] === 'move'), '香港签名条形章绘制签字横线');
assert.ok(drawnTexts.join('').includes('Authorized Signature'), '香港签名条形章渲染底部签名提示');

// 验证和历日期格式化与流水号递增
const dateFile = process.cwd() + '/src/utils/date.ts';
const dateMod = new Module(dateFile, module);
dateMod.filename = dateFile;
dateMod.paths = Module._nodeModulePaths(process.cwd());
dateMod._compile(ts.transpileModule(fs.readFileSync(dateFile, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, dateFile);
assert.equal(dateMod.exports.formatSealDate('R.M.D', new Date(2026, 11, 8)), '令8.12.8');
assert.equal(dateMod.exports.formatSealDate('WAREKI_FULL', new Date(2019, 4, 1)), '令和元年5月1日');
assert.equal(dateMod.exports.formatSerialCode('Nr. ', 7, 4), 'Nr. 0007');
assert.equal(dateMod.exports.incrementCodeString('NO. 0009'), 'NO. 0010');
assert.equal(dateMod.exports.incrementCodeString('2026-NO-0001'), '2026-NO-0002');
assert.equal(dateMod.exports.incrementCodeString('99999999999999999999'), '100000000000000000000');

// 验证三角形极小高度/粗边框不产生 NaN
const triCoords = [];
const triCtx = {
  save() {}, restore() {}, beginPath() {}, stroke() {}, rotate() {}, scale() {},
  fillText() {}, measureText() { return { width: 12 }; }, translate(x, y) { triCoords.push(x, y); },
  moveTo(x, y) { triCoords.push(x, y); }, lineTo(x, y) { triCoords.push(x, y); },
  closePath() {}, fill() {}, arc() {},
};
compiled.exports.drawSeal(triCtx, {
  type: 'triangle',
  config: {
    width: 120, height: 80, borderWidth: 40, color: '#d32f2f', borderColor: '#d32f2f',
    mainText: '合格', mainTextConfig: { fontFamily: 'SimHei', fontSize: 18, layout: 'line', offsetY: 0 },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0,
  },
});
assert.ok(triCoords.length > 0 && triCoords.every((n) => Number.isFinite(n)), '极小高度/粗边框三角形不产生 NaN');

// 验证两枚不同的白文印章生成不同的 SVG <mask id>
const svgModPath = process.cwd() + '/src/lib/seal-svg.ts';
const svgMod = new Module(svgModPath, module);
svgMod.filename = svgModPath;
svgMod.paths = Module._nodeModulePaths(process.cwd());
svgMod._compile(ts.transpileModule(fs.readFileSync(svgModPath, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, svgModPath);
const yinSvgA = svgMod.exports.renderSealToSvg({
  name: '印章甲',
  type: 'square',
  config: {
    width: 320, height: 320, borderWidth: 5, color: '#c52d2c', borderColor: '#c52d2c',
    mainText: '印章甲', mainTextConfig: { fontFamily: 'EBAS', fontSize: 72, layout: 'vertical', offsetY: 0 },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0, carvingStyle: 'yin',
  },
});
const yinSvgB = svgMod.exports.renderSealToSvg({
  name: '印章乙',
  type: 'square',
  config: {
    width: 320, height: 320, borderWidth: 5, color: '#c52d2c', borderColor: '#c52d2c',
    mainText: '印章乙', mainTextConfig: { fontFamily: 'EBAS', fontSize: 72, layout: 'vertical', offsetY: 0 },
    subText: '', subTextConfig: textConfig, centerIcon: 'none', centerIconSize: 0, carvingStyle: 'yin',
  },
});
const maskA = yinSvgA.match(/id="(seal-yin-mask-[^"]+)"/)?.[1];
const maskB = yinSvgB.match(/id="(seal-yin-mask-[^"]+)"/)?.[1];
assert.ok(maskA && maskB && maskA !== maskB, '不同白文印章生成独立的 SVG mask ID');

// 验证中英文双环印章（外圈英文 + 内圈中文 + 合同副标题 + SVG 输出）
const bilingualSvg = svgMod.exports.renderSealToSvg({
  name: '中英文合同章',
  type: 'circle',
  config: {
    width: 400, height: 400, borderWidth: 9, color: '#cf3029', borderColor: '#cf3029',
    mainText: 'ACME TRADING CO., LTD.',
    innerRingText: '艾克贸易有限公司',
    subText: '合同专用章',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'upperArc', offsetY: 0 },
    innerRingTextConfig: { fontFamily: 'SimSun', fontSize: 26, layout: 'upperArc', offsetY: 0 },
    subTextConfig: { fontFamily: 'SimSun', fontSize: 24, layout: 'line', offsetY: 0 },
    innerRing: true, innerRingRatio: 0.67,
    centerIcon: 'star', centerIconSize: 48,
  },
});
assert.ok(bilingualSvg.includes('A') && bilingualSvg.includes('艾') && bilingualSvg.includes('合'), '中英文双环印章正确输出外圈英文、内圈中文与副标题');

// 验证异形外框（波浪花边 / 锯齿徽章 / 星环花边 / 八角异形）与跨中透明横幅（SVG foreground 不被 mask 裁掉）
const scallopedBannerSvg = svgMod.exports.renderSealToSvg({
  name: '波浪花边横幅章',
  type: 'circle',
  config: {
    width: 400, height: 400, borderWidth: 9, color: '#123f8c', borderColor: '#123f8c',
    mainText: 'PATENTED', subText: 'PATENTED', code: 'PATENTED',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'upperArc', offsetY: 0 },
    subTextConfig: { fontFamily: 'Arial', fontSize: 48, layout: 'line', offsetY: 0, bold: true },
    codeConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'lowerArc', offsetY: 0 },
    outerRingStyle: 'scalloped', bannerStyle: 'tilted',
    centerIcon: 'crown', centerIconSize: 44,
  },
});
assert.ok(scallopedBannerSvg.includes('fill-rule="evenodd"'), '波浪花边外框使用 evenodd 填充');
assert.ok(scallopedBannerSvg.includes('<mask id='), '跨中横幅使用 SVG mask 镂空底环');
const afterMaskClose = scallopedBannerSvg.split('</g>').slice(1).join('</g>');
assert.ok(afterMaskClose.includes('P'), '跨中横幅文字渲染在 mask 之外的 foreground 图层中');

for (const style of ['serratedBand', 'starRing', 'octagon', 'hexagon', 'diamond', 'shield']) {
  const svgOut = svgMod.exports.renderSealToSvg({
    name: `异形-${style}`,
    type: 'circle',
    config: {
      width: 400, height: 400, borderWidth: 8, color: '#cf3029', borderColor: '#cf3029',
      mainText: 'QUALITY CONTROL', subText: 'CERTIFIED',
      mainTextConfig: { fontFamily: 'Arial', fontSize: 22, layout: 'upperArc', offsetY: 0 },
      subTextConfig: { fontFamily: 'Arial', fontSize: 40, layout: 'line', offsetY: 0, bold: true },
      outerRingStyle: style,
      outerRingTeeth: 30,
      bannerStyle: style === 'octagon' || style === 'hexagon' ? 'none' : 'horizontal',
      bannerVariant: style === 'serratedBand' || style === 'shield' ? 'solidFill' : style === 'starRing' ? 'borderless' : 'doubleLine',
      bannerAngle: style === 'starRing' ? -18 : 0,
      centerIcon: style === 'shield' ? 'shieldCheck' : style === 'hexagon' ? 'gear' : style === 'diamond' ? 'scale' : 'crown',
      centerIconSize: 44,
      outlineText: style === 'octagon',
    },
  });
  assert.ok(svgOut.startsWith('<svg') && svgOut.includes('C'), `${style} 异形外框 SVG 渲染成功`);
  if (style === 'serratedBand') {
    const masks = svgOut.match(/<mask id=/g) || [];
    assert.ok(masks.length >= 2, '实心反白横幅生成两层独立 SVG mask（外环镂空 + 横幅文字镂空）');
  }
  if (style === 'octagon') {
    assert.ok(svgOut.includes('fill="none" stroke='), '空心描边字正确输出 SVG stroke text');
  }
}

// 验证中英文椭圆双环印章与地球图标
const bilingualOvalSvg = svgMod.exports.renderSealToSvg({
  name: '中英文报关专用章',
  type: 'oval',
  config: {
    width: 500, height: 340, borderWidth: 9, color: '#173d8f', borderColor: '#173d8f',
    mainText: 'ACME TRADING CO., LTD.',
    innerRingText: '艾克国际贸易有限公司',
    subText: '报关专用章',
    code: 'CUSTOMS 1101960088',
    mainTextConfig: { fontFamily: 'Arial', fontSize: 20, layout: 'upperArc', offsetY: 0 },
    innerRingTextConfig: { fontFamily: 'SimSun', fontSize: 22, layout: 'upperArc', offsetY: 0 },
    subTextConfig: { fontFamily: 'SimSun', fontSize: 22, layout: 'line', offsetY: 0 },
    codeConfig: { fontFamily: 'Arial', fontSize: 16, layout: 'lowerArc', offsetY: 0 },
    innerRing: true, innerRingRatio: 0.66,
    centerIcon: 'globe', centerIconSize: 38,
  },
});
assert.ok(bilingualOvalSvg.includes('A') && bilingualOvalSvg.includes('艾') && bilingualOvalSvg.includes('报'), '中英文椭圆双环印章渲染正确');

console.log('德/法/英/台港本土化、左侧Logo、双外圈、中英文双环(圆/椭圆)、异形外框横幅及和历流水号渲染全部通过');
