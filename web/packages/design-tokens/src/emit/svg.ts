import { resolvePaletteToken } from '../parse/palettePath.ts';
import type { ColorToken } from '../parse/palettePath.ts';
import type { ThemeMode } from '../schema/palette.ts';
import type { ThemeInputs, TypeStyle } from '../schema/theme.ts';

/**
 * A spec sheet Figma imports as editable layers: the header, a page with its actions, the type
 * ramp, every button variant and the palette, drawn with the token values. Each `id` becomes a
 * layer name, so a designer opens it and sees `AppHeader`, `Button/solid`, `Text/title`.
 */
export function emitSvg(inputs: ThemeInputs, mode: ThemeMode): string {
  const palette = inputs.palettes[mode];
  const colour = (token: ColorToken) => resolvePaletteToken(palette, token);
  const { header, button, icon } = inputs.components;
  const { typography, space, layout, font } = inputs;
  const width = 1200;
  const parts: string[] = [];
  let y = 0;

  // AppHeader
  const barY = y;
  parts.push(group('AppHeader', [
    rect('surface', 0, barY, width, header.height, palette.background.paper),
    rect('rule', 0, barY + header.height - palette.border.width, width, palette.border.width, colour(header.borderColor)),
    group('MenuButton', menuGlyph(header.paddingInline, barY + (header.height - header.adornmentSize) / 2, header.adornmentSize, palette.text.primary)),
    group('Brand', [
      text('name', header.paddingInline + header.adornmentSize + header.adornmentGap + space.sm, barY + header.height / 2 - 2, 'Atlas', typography.heading, font.sans, palette.primary.main),
      text('subtitle', header.paddingInline + header.adornmentSize + header.adornmentGap + space.sm, barY + header.height / 2 + typography.caption.size + 2, 'Fund administration', typography.caption, font.sans, palette.text.secondary),
    ]),
    group('IconButton/notifications', bellGlyph(width - header.paddingInline - header.adornmentSize, barY + (header.height - header.adornmentSize) / 2, header.adornmentSize, palette.text.primary)),
  ]));
  y += header.height + layout.contentPadding;

  // Page title row with actions
  const x = layout.contentPadding;
  parts.push(group('Page/title-row', [
    text('Text/title', x, y + typography.title.size, 'Atlas Alpha', typography.title, font.sans, palette.text.primary),
    text('Text/description', x, y + typography.title.size + typography.bodySmall.size + space.xs, 'Every value here is a token', typography.bodySmall, font.sans, palette.text.secondary),
    buttonAt('Button/outline', width - x - buttonWidth('Commit capital', inputs) - space.sm - buttonWidth('Review', inputs), y, 'Review', 'outline'),
    buttonAt('Button/solid', width - x - buttonWidth('Commit capital', inputs), y, 'Commit capital', 'solid'),
  ]));
  y += typography.title.size + typography.bodySmall.size + layout.contentGap + space.md;

  // Type ramp
  const ramp: Array<[string, TypeStyle]> = [
    ['title', typography.title], ['heading', typography.heading], ['subheading', typography.subheading],
    ['body', typography.body], ['bodySmall', typography.bodySmall], ['caption', typography.caption],
  ];
  const rampLines: string[] = [];
  let rampY = y;
  for (const [name, style] of ramp) {
    rampY += style.size * style.lineHeight;
    rampLines.push(text(`Text/${name}`, x, rampY, `${name} — ${style.size}px · ${style.weight}`, style, font.sans, palette.text.primary));
  }
  parts.push(group('Typography', rampLines));
  y = rampY + layout.contentGap;

  // Button variants
  const variants: Array<['solid' | 'soft' | 'outline' | 'ghost', string]> = [['solid', 'Solid'], ['soft', 'Soft'], ['outline', 'Outline'], ['ghost', 'Ghost']];
  let bx = x;
  const buttons: string[] = [];
  for (const [variant, label] of variants) {
    buttons.push(buttonAt(`Button/${variant}`, bx, y, label, variant));
    bx += buttonWidth(label, inputs) + space.sm;
  }
  parts.push(group('Buttons', buttons));
  y += button.heightMd + layout.contentGap;

  // Palette
  const swatches: Array<[string, string]> = [
    ['primary.main', palette.primary.main], ['primary.soft', palette.primary.soft], ['secondary.main', palette.secondary.main],
    ['success.main', palette.success.main], ['warning.main', palette.warning.main], ['error.main', palette.error.main],
    ['text.primary', palette.text.primary], ['text.secondary', palette.text.secondary], ['divider', palette.divider],
    ['background.paper', palette.background.paper],
  ];
  const swatchSize = icon.sizeLg * 2;
  const labelWidth = Math.max(...swatches.map(([name, value]) => Math.max(name.length, value.length))) * typography.caption.size * CHAR_WIDTH;
  const pitch = Math.ceil(Math.max(swatchSize, labelWidth) + space.md);
  const columns = Math.max(1, Math.floor((width - x * 2 + space.md) / pitch));
  const rowHeight = swatchSize + typography.caption.size * 2 + space.sm + space.lg;
  parts.push(group('Palette', swatches.map(([name, value], index) => {
    const sx = x + (index % columns) * pitch;
    const sy = y + Math.floor(index / columns) * rowHeight;
    return group(`Swatch/${name}`, [
      rect('fill', sx, sy, swatchSize, swatchSize, value, palette.divider),
      text('label', sx, sy + swatchSize + typography.caption.size + space.xs, name, typography.caption, font.sans, palette.text.secondary),
      text('value', sx, sy + swatchSize + typography.caption.size * 2 + space.sm, value, typography.caption, font.sans, palette.text.primary),
    ]);
  })));
  y += Math.ceil(swatches.length / columns) * rowHeight;

  const height = Math.ceil(y - space.lg + layout.contentPadding);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${escape(font.sans)}">
<title>Atlas design tokens — ${mode}</title>
${rect('Page/background', 0, 0, width, height, palette.background.default)}
${parts.join('\n')}
</svg>
`;

  function buttonAt(id: string, bx: number, by: number, label: string, variant: 'solid' | 'soft' | 'outline' | 'ghost'): string {
    const w = buttonWidth(label, inputs);
    const fill = variant === 'solid' ? colour(button.solidBackground) : variant === 'soft' ? colour(button.softBackground) : 'none';
    const stroke = variant === 'outline' ? colour(button.outlineBorder) : undefined;
    const ink = variant === 'solid' ? colour(button.solidText) : variant === 'soft' ? colour(button.softText) : variant === 'outline' ? colour(button.outlineText) : colour(button.ghostText);
    const labelStyle: TypeStyle = { size: typography.bodySmall.size, weight: button.fontWeight, lineHeight: 1 };
    return group(id, [
      rect('surface', bx, by, w, button.heightMd, fill, stroke, button.radius),
      text('label', bx + w / 2, by + button.heightMd / 2 + labelStyle.size * 0.35, label, labelStyle, font.sans, ink, 'middle'),
    ]);
  }
}

const CHAR_WIDTH = 0.56;

/** SVG cannot measure text, so a label's width is estimated from its size — close enough to lay out a sheet. */
function buttonWidth(label: string, inputs: ThemeInputs): number {
  return Math.round(label.length * inputs.typography.bodySmall.size * CHAR_WIDTH + inputs.components.button.paddingInlineMd * 2);
}

const RGBA = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/;

/** A colour as SVG paint. `rgba()` becomes a hex and an opacity, the form Figma's importer honours. */
function paint(attribute: 'fill' | 'stroke', colour: string): string {
  const rgba = RGBA.exec(colour.replace(/\s/g, ''));
  if (!rgba) return `${attribute}="${colour}"`;
  const hex = rgba.slice(1, 4).map((channel) => Number(channel).toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${attribute}="#${hex}" ${attribute}-opacity="${rgba[4]}"`;
}

function rect(id: string, x: number, y: number, w: number, h: number, fill: string, stroke?: string, radius = 0): string {
  const border = stroke ? ` ${paint('stroke', stroke)} stroke-width="1"` : '';
  return `  <rect id="${escape(id)}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" ${paint('fill', fill)}${border}/>`;
}

function text(id: string, x: number, y: number, content: string, style: TypeStyle, family: string, fill: string, anchor = 'start'): string {
  return `  <text id="${escape(id)}" x="${x}" y="${y}" font-size="${style.size}" font-weight="${style.weight}" ${paint('fill', fill)} text-anchor="${anchor}" font-family="${escape(family)}">${escape(content)}</text>`;
}

const group = (id: string, children: string[]): string => `<g id="${escape(id)}">\n${children.join('\n')}\n</g>`;

function menuGlyph(x: number, y: number, size: number, ink: string): string[] {
  const inset = size * 0.25;
  const bar = size * 0.08;
  return [0.3, 0.5, 0.7].map((at, index) => rect(`bar-${index + 1}`, x + inset, y + size * at - bar / 2, size - inset * 2, bar, ink, undefined, bar / 2));
}

function bellGlyph(x: number, y: number, size: number, ink: string): string[] {
  const cx = x + size / 2;
  return [
    `  <path id="bell" d="M${cx - size * 0.22} ${y + size * 0.62} v-${size * 0.18} a${size * 0.22} ${size * 0.22} 0 0 1 ${size * 0.44} 0 v${size * 0.18} l${size * 0.08} ${size * 0.1} h-${size * 0.6} z" fill="${ink}"/>`,
    `  <circle id="clapper" cx="${cx}" cy="${y + size * 0.8}" r="${size * 0.07}" fill="${ink}"/>`,
  ];
}

const escape = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
