const fs = require('fs');
const path = require('path');
const StyleDictionary = require('style-dictionary');

const ROOT = __dirname;
const TOKENS_DIR = path.join(ROOT, 'tokens');
const TEMP_DIR = path.join(ROOT, '.style-dictionary-tmp');
const OUTPUT_DIR = path.join(ROOT, 'dist', 'css');

// Multiply the completed length, keeping caps and interpolation independent of text scale.
function scaleText(value) {
  return `calc((${value}) * var(--ds-text-scale, 1))`;
}

function walkJsonFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkJsonFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('$') ? [fullPath] : [];
  });
}

function normalise(node, includeTypography) {
  if (Array.isArray(node)) return node.map((value) => normalise(value, includeTypography));
  if (!node || typeof node !== 'object') return node;

  if (Object.prototype.hasOwnProperty.call(node, '$value') || Object.prototype.hasOwnProperty.call(node, 'value')) {
    const value = Object.prototype.hasOwnProperty.call(node, '$value') ? node.$value : node.value;
    return {
      // Keep aliases opaque to Style Dictionary. Several Tokens Studio sets
      // deliberately reuse a token path (for example light/dark values),
      // which would otherwise look like a circular reference during merging.
      value: typeof value === 'string' && /^\{[^}]+\}$/.test(value)
        ? `__transbit_reference__${value.slice(1, -1)}__`
        : value,
      type: node.$type || node.type || 'token',
      reference: typeof value === 'string' && /^\{[^}]+\}$/.test(value) ? value.slice(1, -1) : undefined,
    };
  }

  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !key.startsWith('$'))
      .filter(([, value]) => includeTypography || (value?.$type || value?.type) !== 'typography')
      .map(([key, value]) => [key, normalise(value, includeTypography)])
  );
}

function kebab(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function variableName(parts) {
  return `--${parts.map(kebab).filter(Boolean).join('-')}`;
}

function formatValue(token, nameForPath) {
  const reference = token.original && token.original.reference;
  if (typeof reference === 'string') {
    return `var(${nameForPath(reference.split('.'))})`;
  }

  const value = token.value;
  if (typeof value === 'number' || (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value))) {
    const isFontWeight = token.path[0] === 'font-weight';
    return token.type === 'number' && !isFontWeight ? `${value}px` : String(value);
  }
  if (typeof value === 'string' && token.path.at(-1).toLowerCase() === 'family' && value.includes(' ')) {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return String(value);
}

function selectorFor(relativeSource) {
  const parts = relativeSource.replace(/\\/g, '/').replace(/\.json$/, '').split('/');
  const [area, group, variant] = parts;
  const variantName = kebab(variant || group);

  if (area === 'DS' && group === 'Kolor') {
    const colorMode = variantName === 'jasny' ? 'light' : variantName === 'ciemny' ? 'dark' : variantName;
    return colorMode === 'light'
      ? ':root, :root[data-color-mode="light"]'
      : `:root[data-color-mode="${colorMode}"]`;
  }
  if (area === 'DS' && group === 'Typografia') {
    return variantName === 'desktop'
      ? ':root, :root[data-typography-scale="desktop"]'
      : `:root[data-typography-scale="${variantName}"]`;
  }
  if (area === 'Transbit' && group === 'Mobile') {
    return variantName === 'light'
      ? ':root, :root[data-transbit-mobile-theme="light"]'
      : `:root[data-transbit-mobile-theme="${variantName}"]`;
  }
  return ':root';
}

function sourceKey(relativeSource) {
  return relativeSource.replace(/\\/g, '/').replace(/\.json$/, '').split('/').map(kebab).join('.');
}

function build() {
  // Interaction state belongs to Figma prototypes, not the public CSS bundle.
  const sources = walkJsonFiles(TOKENS_DIR).filter((file) => {
    const source = path.relative(TOKENS_DIR, file).replace(/\\/g, '/');
    return !/^(?:Prototype|Prototyp|Transbit\/Prototyp-stan)\//.test(source);
  }).sort();
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const entries = sources.map((absoluteSource) => {
    const relativeSource = path.relative(TOKENS_DIR, absoluteSource);
    const temporaryName = `${sourceKey(relativeSource)}.json`;
    const temporaryPath = path.join(TEMP_DIR, temporaryName);
    const includeTypography = /^DS\/(Typografia|Typografia-bazowa)\//.test(relativeSource.replace(/\\/g, '/'));
    fs.writeFileSync(temporaryPath, `${JSON.stringify(normalise(JSON.parse(fs.readFileSync(absoluteSource, 'utf8')), includeTypography), null, 2)}\n`);
    return { relativeSource, temporaryPath };
  });

  const typographyRoles = new Set();
  const completeTypographyRoles = new Set();
  const typographyDimensions = ['font-size', 'line-height'];
  const typographyProperties = {
    'font-family': 'family',
    'font-size': 'size',
    'font-weight': 'weight',
    'line-height': 'line-height',
    'letter-spacing': 'letter-spacing',
  };

  StyleDictionary.registerFormat({
    name: 'transbit/css-variables',
    formatter: ({ dictionary, options }) => {
      const isFacts = options.relativeSource === 'Transbit/Facts-interaction/Value.json';
      function nameForPath(parts) {
        return isFacts && ['fontSize', 'letterSpacing'].includes(parts[0])
          ? variableName(['facts', ...parts])
          : variableName(parts);
      }

      const names = new Set(dictionary.allProperties.map((token) => nameForPath(token.path)));
      dictionary.allProperties
        .filter((token) => token.path[0] === 'typo' && token.path.length === 3 && token.path[2] === 'size')
        .forEach((token) => {
          const role = kebab(token.path[1]);
          if (!names.has(`--typo-${role}-line-height`)) return;
          typographyRoles.add(role);
          if (Object.values(typographyProperties).every((property) => names.has(`--typo-${role}-${property}`))) {
            completeTypographyRoles.add(role);
          }
        });
      const declarations = dictionary.allProperties
        // An alias from a themed token to the same CSS variable would become
        // self-referential. Omitting it correctly inherits the base token.
        .filter((token) => {
          const reference = token.original && token.original.reference;
          return !reference || nameForPath(token.path) !== nameForPath(reference.split('.'));
        })
        .flatMap((token) => {
          const name = nameForPath(token.path);
          const declarations = [`  ${name}: ${formatValue(token, nameForPath)};`];
          if (['font-size', 'line-height'].includes(token.path[0]) ||
              (token.path[0] === 'typo' && ['size', 'line-height'].includes(token.path.at(-1)))) {
            const reference = token.original && token.original.reference;
            declarations.push(`  ${name}-n: ${reference ? `var(${nameForPath(reference.split('.'))}-n)` : token.value};`);
          }
          return declarations;
        });
      return `/* Generated from tokens/${options.relativeSource}. Do not edit directly. */\n${options.selector} {\n${declarations.join('\n')}\n}\n`;
    },
  });

  entries.forEach(({ relativeSource, temporaryPath }) => {
    StyleDictionary.extend({
      source: [temporaryPath],
      platforms: {
        css: {
          transformGroup: 'css',
          buildPath: `${OUTPUT_DIR}${path.sep}`,
          files: [{
            destination: `${sourceKey(relativeSource)}.css`,
            format: 'transbit/css-variables',
            options: {
              relativeSource: relativeSource.replace(/\\/g, '/'),
              selector: selectorFor(relativeSource),
            },
          }],
        },
      },
    }).buildAllPlatforms();
  });
  const files = entries.map(({ relativeSource }) => `${sourceKey(relativeSource)}.css`);
  const bundle = files.map((file) => fs.readFileSync(path.join(OUTPUT_DIR, file), 'utf8').trim()).join('\n\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'tokens.css'), `${bundle}\n`);
  const roles = [...typographyRoles].sort();
  const typography = roles.map((role) => {
    const declarations = Object.entries(typographyProperties)
      .filter(([property]) => completeTypographyRoles.has(role) || typographyDimensions.includes(property))
      .map(([property, token]) => {
        const value = `var(--typo-${role}-${token})`;
        return `    ${property}: ${typographyDimensions.includes(property) ? scaleText(value) : value};`;
      });
    return `  .ds-text--${role} {\n${declarations.join('\n')}\n  }`;
  });
  const scales = [
    { name: 'mobile', base: 402 },
    { name: 'tablet', base: 768, breakpoint: '36rem' },
    { name: 'desktop', base: 1728, breakpoint: '64rem' },
  ];
  const dimensionScales = [
    ...scales.slice(0, 2),
    { name: 'laptop', base: 1280 },
    scales[2],
  ];
  const scaleDimensions = {};
  const responsiveTokens = dimensionScales.map(({ name, base, breakpoint }) => {
    const source = fs.readFileSync(path.join(OUTPUT_DIR, `ds.typografia.${name}.css`), 'utf8');
    const declarations = source.slice(source.indexOf('{') + 1, source.lastIndexOf('}')).trim();
    scaleDimensions[name] = Object.fromEntries(
      [...declarations.matchAll(/(--typo-[\w-]+-(?:size|line-height)-n): ([^;]+);/g)]
        .map(([, name, value]) => [name, value])
    );
    // Keep existing automatic role properties at their current breakpoints.
    if (name === 'laptop') return '';
    const rule = `:root:not([data-typography-scale]) {\n  --ds-text-auto-rvw: calc(100vw / ${base});\n${declarations}\n}`;
    return breakpoint ? `@media (width >= ${breakpoint}) {\n${rule}\n}` : rule;
  });
  const responsive = roles.map((role) =>
    `  .ds-text.ds-text--${role} {\n` +
    `    --ds-text-size-n: var(--typo-${role}-size-n);\n` +
    `    --ds-text-line-height-n: var(--typo-${role}-line-height-n);\n` +
    `    font-size: ${scaleText('min(calc(var(--ds-text-size-n) * var(--ds-text-rvw)), calc(var(--ds-text-size-n) * var(--ds-text-rpx)))')};\n` +
    `    line-height: ${scaleText('min(calc(var(--ds-text-line-height-n) * var(--ds-text-rvw)), calc(var(--ds-text-line-height-n) * var(--ds-text-rpx)))')};\n  }`);
  const fluid = roles.map((role) => {
    const declarations = ['size', 'line-height'].map((dimension) => {
      const values = dimensionScales.map(({ name }) => scaleDimensions[name][`--typo-${role}-${dimension}-n`]);
      if (values.some((value) => value === undefined)) {
        throw new Error(`Missing responsive ${dimension} token for ${role}`);
      }
      const property = dimension === 'size' ? 'font-size' : dimension;
      const terms = [`${values[0]} * min(calc(100vw / ${dimensionScales[0].base}), var(--ds-text-rpx))`];
      dimensionScales.slice(1).forEach(({ base }, index) => {
        const previous = dimensionScales[index].base;
        terms.push(`(${values[index + 1]} - ${values[index]}) * clamp(0px, calc((100vw - ${previous} * var(--ds-text-rpx)) / ${base - previous}), var(--ds-text-rpx))`);
      });
      return `    ${property}: ${scaleText(`calc(\n      ${terms.join(' +\n      ')}\n    )`)};`;
    });
    return `  :where(:root:not([data-typography-scale])) .ds-text.ds-text--${role} {\n${declarations.join('\n')}\n  }`;
  });
  // Keep automatic token values off :root so existing static classes stay unchanged.
  const automatic = responsiveTokens.filter(Boolean).join('\n').replaceAll(':root:not([data-typography-scale])', ':root:not([data-typography-scale]) .ds-text');
  const explicit = scales.map(({ name, base }) =>
    `:root[data-typography-scale="${name}"] {\n  --ds-text-auto-rvw: calc(100vw / ${base});\n}`).join('\n');
  fs.writeFileSync(path.join(OUTPUT_DIR, 'typography.css'),
    `/* Generated from typography tokens. Do not edit directly. */\n` +
    `@layer components {\n${automatic}\n${explicit}\n` +
    `  .ds-text {\n    --ds-text-rpx: var(--rpx, 1px);\n    --ds-text-rvw: var(--rvw, var(--ds-text-auto-rvw, var(--ds-text-rpx)));\n    margin: 0;\n  }\n` +
    `${typography.join('\n\n')}\n` +
    `@supports (font-size: min(1px, 2px)) {\n${responsive.join('\n\n')}\n${fluid.join('\n\n')}\n}\n}\n`);
  fs.writeFileSync(path.join(OUTPUT_DIR, 'manifest.json'), `${JSON.stringify({ files }, null, 2)}\n`);
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  console.log(`Built ${files.length} token set(s) in dist/css.`);
}

build();
