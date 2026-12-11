import type { ReferenceItem, Workspace } from './types.js';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateReferenceBriefMarkdown(ref: ReferenceItem): string {
  const lines: string[] = [];
  lines.push(`### ${ref.title} (\`${ref.id}\`)`);
  const metaParts = [
    `Source: **${ref.sourcePlatform}**`,
    `Category: **${ref.category}**`,
    `Theme: **${ref.themeMode}**`,
    `Viewport: **${ref.viewportType}** (${ref.width}x${ref.height})`,
  ];
  lines.push(`- ${metaParts.join(' · ')}`);
  if (ref.sourceUrl) {
    lines.push(`- Reference URL: ${ref.sourceUrl}`);
  }
  if (ref.tags.length > 0) {
    lines.push(`- Patterns / Tags: ${ref.tags.map((t) => `\`${t}\``).join(', ')}`);
  }
  if (ref.colors.length > 0) {
    const paletteStr = ref.colors
      .map((c) => `\`${c.hex}\` (${c.role}, ~${c.percent}%)`)
      .join(' · ');
    lines.push(`- Extracted Palette: ${paletteStr}`);
  }
  if (ref.whatToBorrow) {
    lines.push(`- **What to Borrow:** ${ref.whatToBorrow}`);
  }
  if (ref.whatToAvoid) {
    lines.push(`- **What to Avoid:** ${ref.whatToAvoid}`);
  }
  if (ref.aiAnalysis) {
    lines.push(`- **Cached UI Craft Spec** *(no image tokens needed)*:`);
    if (ref.aiAnalysis.summary) lines.push(`  - Summary: ${ref.aiAnalysis.summary}`);
    if (ref.aiAnalysis.layoutStructure) lines.push(`  - Layout & Grid: ${ref.aiAnalysis.layoutStructure}`);
    if (ref.aiAnalysis.typography) lines.push(`  - Typography: ${ref.aiAnalysis.typography}`);
    if (ref.aiAnalysis.colorUsage) lines.push(`  - Color Usage: ${ref.aiAnalysis.colorUsage}`);
    if (ref.aiAnalysis.spacingAndRhythm) lines.push(`  - Spacing & Rhythm: ${ref.aiAnalysis.spacingAndRhythm}`);
    if (ref.aiAnalysis.components && ref.aiAnalysis.components.length > 0) {
      lines.push(`  - Key Components: ${ref.aiAnalysis.components.join(', ')}`);
    }
    if (ref.aiAnalysis.cssTokensHint) {
      lines.push(`  - CSS / Tailwind Hint: \`${ref.aiAnalysis.cssTokensHint}\``);
    }
  } else {
    lines.push(
      `- *Visual inspection note:* No cached UI spec yet. If using MCP, call \`get_reference_visual(id="${ref.id}")\` (${formatBytes(ref.aiSizeBytes)} WebP, vs ${formatBytes(ref.originalSizeBytes)} original) and then call \`save_design_analysis\` to cache your breakdown for future chats.`,
    );
  }
  return lines.join('\n');
}

export function generateWorkspaceBriefMarkdown(
  workspace: Workspace,
  references: ReferenceItem[],
): string {
  const lines: string[] = [];
  lines.push(`# Design Workspace Brief: ${workspace.name}`);
  lines.push('');
  if (workspace.description) {
    lines.push(`**Goal / Context:** ${workspace.description}`);
  }
  if (workspace.designDirection) {
    lines.push(`**Target Aesthetic Direction:** ${workspace.designDirection}`);
  }
  lines.push(`**Workspace Slug:** \`${workspace.slug}\` · **References:** ${references.length}`);
  lines.push('');

  // Aggregate top colors across workspace
  const colorCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  for (const r of references) {
    for (const c of r.colors.slice(0, 4)) {
      colorCounts.set(c.hex, (colorCounts.get(c.hex) ?? 0) + c.percent);
    }
    for (const t of r.tags) {
      tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    }
  }

  if (colorCounts.size > 0) {
    const topColors = Array.from(colorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([hex]) => `\`${hex}\``);
    lines.push(`**Dominant Workspace Palette:** ${topColors.join(', ')}`);
  }
  if (tagCounts.size > 0) {
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag, cnt]) => `\`${tag}\` (${cnt})`);
    lines.push(`**Recurring UI Patterns:** ${topTags.join(', ')}`);
  }

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Curated References');
  lines.push('');

  if (references.length === 0) {
    lines.push('_No references saved in this workspace yet._');
  } else {
    for (const ref of references) {
      lines.push(generateReferenceBriefMarkdown(ref));
      lines.push('');
    }
  }

  lines.push('---');
  lines.push(
    '> **Instructions for Claude:** Prioritize the "What to Borrow", "Extracted Palette", and "Cached UI Craft Spec" above to build cohesive, high-craft UI without wasting image tokens. Only fetch a visual preview (`get_reference_visual`) for the 1–2 references most critical to visual nuance.',
  );

  return lines.join('\n');
}
