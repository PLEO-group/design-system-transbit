const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');

const properties = {
  'font-family': 'family',
  'font-size': 'size',
  'font-weight': 'weight',
  'line-height': 'line-height',
  'letter-spacing': 'letter-spacing',
};

test('component sets omit composite typography and retain other tokens', () => {
  const css = fs.readFileSync('dist/css/transbit.facts-interaction.value.css', 'utf8');
  assert.doesNotMatch(css, /--typografia-/);
  assert.doesNotMatch(css, /\[object Object\]/);
  assert.match(css, /--primitive-white: #ffffff;/);
});

test('Facts typography does not override base typography in the bundle', () => {
  const css = fs.readFileSync('dist/css/tokens.css', 'utf8');
  assert.doesNotMatch(css, /Generated from tokens\/(?:Prototype|Prototyp|Transbit\/Prototyp-stan)\//);
  assert.deepEqual([...css.matchAll(/^  --font-size-23: ([^;]+);/gm)].map((match) => match[1]), ['23px']);
  for (const [name, base, facts] of [
    ['font-size-16', '16px', '34'],
    ['font-size-22', '22px', '80'],
    ['letter-spacing-0', '0px', '0%'],
  ]) {
    assert.deepEqual([...css.matchAll(new RegExp(`^  --${name}: ([^;]+);`, 'gm'))].map((match) => match[1]), [base]);
    assert.ok(css.includes(`--facts-${name}: ${facts};`));
  }
});

test('typography roles set both dimensions and full roles set all five properties', () => {
  const roles = new Map();
  const dimensions = ['font-size', 'line-height'];
  for (const file of fs.readdirSync('tokens/DS/Typografia')) {
    const tokens = JSON.parse(fs.readFileSync(`tokens/DS/Typografia/${file}`, 'utf8')).typo;
    for (const [role, tokensByProperty] of Object.entries(tokens)) {
      if (!dimensions.every((property) => tokensByProperty[properties[property]]?.$value !== undefined)) continue;
      const complete = Object.values(properties).every((token) => tokensByProperty[token]?.$value !== undefined);
      if (complete || !roles.has(role)) roles.set(role, complete ? Object.keys(properties) : dimensions);
    }
  }
  const css = fs.readFileSync('dist/css/typography.css', 'utf8');
  assert.match(css, /@layer components \{/);
  const rules = [...css.matchAll(/^  \.ds-text--([\w-]+) \{([^}]+)\}/gm)];
  assert.deepEqual(rules.map(([, role]) => role), [...roles.keys()].sort());
  const variables = fs.readFileSync('dist/css/tokens.css', 'utf8');
  for (const [, role, body] of rules) {
    assert.equal(body.trim(), roles.get(role)
      .map((property) => {
        const name = `--typo-${role}-${properties[property]}`;
        assert.ok(variables.includes(`${name}:`));
        const value = `var(${name})`;
        return `${property}: ${dimensions.includes(property) ? `calc((${value}) * var(--ds-text-scale, 1))` : value};`;
      }).join('\n    '));
  }
});

test('token build is repeatable and preserves existing package entry points', () => {
  const before = fs.readdirSync('dist/css').map((file) => [file, fs.readFileSync(`dist/css/${file}`, 'utf8')]);
  execFileSync(process.execPath, ['build-style-dictionary.js']);
  const after = fs.readdirSync('dist/css').map((file) => [file, fs.readFileSync(`dist/css/${file}`, 'utf8')]);
  assert.deepEqual(after, before);
  const name = require('../package.json').name;
  assert.equal(require.resolve(name), require.resolve(`${name}/css/tokens.css`));
  assert.equal(require.resolve(`${name}/css/typography.css`), path.resolve('dist/css/typography.css'));
  assert.equal(require.resolve(`${name}/css/ds.typografia.desktop.css`), path.resolve('dist/css/ds.typografia.desktop.css'));
});


test('responsive sizes have unitless aliases, automatic scales and guarded fallbacks', () => {
  const css = fs.readFileSync('dist/css/typography.css', 'utf8');
  const tokens = fs.readFileSync('dist/css/tokens.css', 'utf8');
  assert.match(css, /@supports \(font-size: min\(1px, 2px\)\)/);
  assert.match(css, /@media \(width >= 36rem\)/);
  assert.match(css, /@media \(width >= 64rem\)/);
  for (const base of [402, 768, 1728]) assert.ok(css.includes(`calc(100vw / ${base})`));
  for (const [, name] of tokens.matchAll(/(--typo-[\w-]+-(?:size|line-height)):/g)) {
    assert.ok(tokens.includes(`${name}-n:`));
  }
  for (const [, role] of css.matchAll(/^  \.ds-text--([\w-]+) \{/gm)) {
    assert.ok(css.includes(`.ds-text.ds-text--${role}`));
    assert.ok(css.includes(`--ds-text-size-n: var(--typo-${role}-size-n)`));
    assert.ok(css.includes(`--ds-text-line-height-n: var(--typo-${role}-line-height-n)`));
  }
});

test('automatic dimensions are continuous and match DS values at design widths', () => {
  const { runInNewContext } = require('node:vm');
  const css = fs.readFileSync('dist/css/typography.css', 'utf8');
  const tokens = fs.readFileSync('dist/css/tokens.css', 'utf8');
  const numbers = Object.fromEntries([...tokens.matchAll(/(--(?:font-size|line-height)-[\w-]+-n): (\d+(?:\.\d+)?);/g)]
    .map(([, name, value]) => [name, Number(value)]));
  const scales = ['mobile', 'tablet', 'laptop', 'desktop'].map((scale) =>
    fs.readFileSync(`dist/css/ds.typografia.${scale}.css`, 'utf8'));
  const rules = [...css.matchAll(/:where\(:root:not\(\[data-typography-scale\]\)\) \.ds-text\.ds-text--([\w-]+) \{([^}]+)\}/g)];
  const roles = [...css.matchAll(/^  \.ds-text--([\w-]+) \{/gm)].map(([, role]) => role);
  assert.deepEqual(rules.map(([, role]) => role), roles);
  for (const [, role, body] of rules) {
    assert.doesNotMatch(body, /var\(--rvw/);
    for (const [property, dimension] of [['font-size', 'size'], ['line-height', 'line-height']]) {
      const expression = body.match(new RegExp(`${property}: calc\\(([\\s\\S]*?)\\);`))[1];
      const measure = (width, scale = 1) => {
        const arithmetic = expression
          .replace(/var\(--ds-text-scale, 1\)/g, String(scale))
          .replace(/var\((--[\w-]+)\)/g, (_, name) => {
            assert.ok(name === '--ds-text-rpx' || Object.hasOwn(numbers, name), name);
            return name === '--ds-text-rpx' ? '1' : String(numbers[name]);
          })
          .replace(/calc\(/g, '(').replace(/100vw/g, String(width)).replace(/px/g, '');
        return runInNewContext(arithmetic, {
          min: Math.min,
          clamp: (lower, value, upper) => Math.max(lower, Math.min(value, upper)),
        });
      };
      for (const [index, width] of [402, 768, 1280, 1728].entries()) {
        const declaration = scales[index].match(new RegExp(`--typo-${role}-${dimension}-n: ([^;]+);`));
        assert.ok(declaration, `${role} ${dimension}`);
        const alias = declaration[1].match(/^var\(([^)]+)\)$/);
        const expected = alias ? numbers[alias[1]] : Number(declaration[1]);
        assert.equal(measure(width), expected, `${role} ${property} at ${width}`);
      }
      assert.equal(measure(201), measure(402) / 2);
      assert.equal(measure(2560), measure(1728));
      for (const width of [402, 600, 820, 1000, 1280, 1500, 1728]) {
        for (const scale of [0.6, 1, 1.4]) {
          assert.ok(Math.abs(measure(width, scale) - measure(width) * scale) < 1e-9,
            `${role} ${property} scale ${scale} at ${width}`);
        }
      }
      for (const width of [402, 576, 768, 1024, 1280, 1728, 1920]) {
        assert.ok(Math.abs(measure(width + 1) - measure(width - 1)) < 0.6,
          `${role} ${property} jumps at ${width}`);
      }
    }
  }
});
