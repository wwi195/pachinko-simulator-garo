'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGame(random = []) {
  const elements = new Map();
  const context = vm.createContext({
    Math: Object.assign(Object.create(Math), { random: () => random.shift() ?? 0.99 }),
    requestAnimationFrame() {},
    Complete: { setup(options) { this.getDiff = options.getDiff; }, update() {} },
    document: {
      addEventListener(event, init) { this.init = init; },
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, { classList: { remove() {}, add() {} }, style: {} });
        return elements.get(id);
      },
    },
  });
  const run = code => vm.runInContext(code, context);
  for (const file of ['calc.js', 'script.js']) {
    run(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  }
  run('document.init()');
  return { context, run };
}

test('回転数を変更すると1回転の消費玉、収支、差玉に反映される', async () => {
  const { run } = loadGame();
  assert.equal(run('calcSpinCost(17)'), 250 / 17);
  run('setSpinRate(20)');
  assert.equal(run('calcSpinCost(20)'), 12.5);
  await run('oneSpin()');
  assert.equal(run('S.balls'), 237.5);
  assert.equal(run('computeShuushi(S.balls, S.exRate, S.cashUsed)'), -52);
  assert.equal(run('Complete.getDiff()'), -12.5);
  assert.equal(run('S.diffHistory.at(-1).diff'), -12.5);
});

test('LTの表示累計には初当たりと各ボーナスを含み、終了時は同じ累計に終了分を加える', async () => {
  const { context, run } = loadGame([0, 0, 0.1, 0.5, 0.9]);
  const screens = [];
  context.capture = html => screens.push(html);
  run('showM = capture; blackout = () => {}');
  await run("doHit('sword')");
  const totals = screens.map(html => html.match(/(?:累計獲得出玉|合計獲得)[^\d]*([\d,]+)/)?.[1]).filter(Boolean);
  assert.deepEqual(totals, ['9,000', '9,000', '16,500', '16,500', '18,000', '18,000', '19,500']);
  assert.equal(run('S.balls'), 18200);
});
