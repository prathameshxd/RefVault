import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  getReferenceById,
  getWorkspaceByIdOrSlug,
  listReferences,
  listWorkspaces,
  updateReference,
} from './db.js';
import { generateReferenceBriefMarkdown, generateWorkspaceBriefMarkdown } from './brief-generator.js';
import { VAULT_DIR } from './paths.js';

const server = new McpServer({
  name: 'refvault',
  version: '1.0.0',
});

server.tool(
  'list_workspaces',
  'List all design reference workspaces/boards in RefVault with counts and design direction.',
  {},
  async () => {
    const workspaces = listWorkspaces();
    const lines = workspaces.map(
      (w) =>
        `- **${w.name}** (slug: \`${w.slug}\`, id: \`${w.id}\`, refs: ${w.referenceCount ?? 0})\n  Direction: ${w.designDirection || w.description || 'None'}`,
    );
    return {
      content: [
        {
          type: 'text',
          text: lines.length > 0 ? lines.join('\n') : 'No workspaces found.',
        },
      ],
    };
  },
);

server.tool(
  'get_workspace_brief',
  'Get a token-efficient Design Brief (colors, patterns, "what to borrow", and cached UI specs) for a workspace WITHOUT spending image tokens. Always call this first before fetching any image.',
  {
    workspace: z.string().describe('Workspace slug or ID (e.g. "saas-dashboards" or "ws-saas")'),
  },
  async ({ workspace }) => {
    const ws = getWorkspaceByIdOrSlug(workspace);
    if (!ws) {
      return {
        content: [{ type: 'text', text: `Workspace "${workspace}" not found.` }],
        isError: true,
      };
    }
    const refs = listReferences({ workspaceId: ws.id });
    const markdown = generateWorkspaceBriefMarkdown(ws, refs);
    return {
      content: [{ type: 'text', text: markdown }],
    };
  },
);

server.tool(
  'search_references',
  'Search design references across RefVault by keyword, workspace, platform, theme mode, or tag. Returns text specs only (0 image tokens).',
  {
    query: z.string().optional().describe('Keyword in title, notes, tags, or cached UI analysis'),
    workspace: z.string().optional().describe('Optional workspace ID or slug'),
    category: z.enum(['Landing', 'SaaS', 'Case Study', 'Other']).optional().describe('Filter by category (e.g. "Case Study" for Behance UX case studies)'),
    platform: z
      .enum(['behance', 'dribbble', 'pinterest', 'screenshot', 'web', 'clipboard'])
      .optional(),
    themeMode: z.enum(['light', 'dark', 'mixed']).optional(),
    tag: z.string().optional(),
  },
  async ({ query, workspace, category, platform, themeMode, tag }) => {
    let workspaceId: string | undefined;
    if (workspace) {
      const ws = getWorkspaceByIdOrSlug(workspace);
      if (!ws) {
        return {
          content: [{ type: 'text', text: `Workspace "${workspace}" not found.` }],
          isError: true,
        };
      }
      workspaceId = ws.id;
    }

    const refs = listReferences({ workspaceId, category, platform, themeMode, query, tag });
    if (refs.length === 0) {
      return {
        content: [{ type: 'text', text: 'No matching references found.' }],
      };
    }
    const text = refs.map((r) => generateReferenceBriefMarkdown(r)).join('\n\n---\n\n');
    return {
      content: [{ type: 'text', text }],
    };
  },
);

server.tool(
  'get_reference_visual',
  'Fetch the compressed AI-optimized WebP preview for ONE specific reference when you need to inspect exact visual craft/proportions. After inspecting, call save_design_analysis to cache your breakdown so future turns need 0 image tokens.',
  {
    referenceId: z.string().describe('Reference ID (e.g. "ref-abc123")'),
  },
  async ({ referenceId }) => {
    const ref = getReferenceById(referenceId);
    if (!ref) {
      return {
        content: [{ type: 'text', text: `Reference "${referenceId}" not found.` }],
        isError: true,
      };
    }
    const aiFile = path.join(VAULT_DIR, ref.aiPath);
    if (!fs.existsSync(aiFile)) {
      return {
        content: [{ type: 'text', text: `Image file missing on disk for ${referenceId}.` }],
        isError: true,
      };
    }
    const bytes = await fs.promises.readFile(aiFile);
    const brief = generateReferenceBriefMarkdown(ref);
    return {
      content: [
        { type: 'text', text: brief },
        {
          type: 'image',
          data: bytes.toString('base64'),
          mimeType: 'image/webp',
        },
      ],
    };
  },
);

server.tool(
  'save_design_analysis',
  'Save a structured UI/UX engineering analysis (layout, typography, spacing, colors, components, CSS tokens) onto a reference in RefVault so future sessions get high-craft UI design guidance in pure text.',
  {
    referenceId: z.string().describe('Reference ID to annotate'),
    summary: z.string().describe('1-2 sentence distilled aesthetic & functional summary'),
    layoutStructure: z.string().describe('Grid columns, hierarchy, sticky regions, card density'),
    typography: z.string().describe('Font personality, weight contrast, scale hierarchy'),
    colorUsage: z.string().describe('How canvas, surfaces, borders, text, and accents interact'),
    spacingAndRhythm: z.string().describe('Padding scale, border radius feel, hairline vs shadow'),
    components: z.array(z.string()).describe('List of notable UI components'),
    cssTokensHint: z.string().describe('Concise CSS/Tailwind token summary'),
  },
  async ({
    referenceId,
    summary,
    layoutStructure,
    typography,
    colorUsage,
    spacingAndRhythm,
    components,
    cssTokensHint,
  }) => {
    const updated = updateReference(referenceId, {
      aiAnalysis: {
        summary,
        layoutStructure,
        typography,
        colorUsage,
        spacingAndRhythm,
        components,
        cssTokensHint,
        analyzedBy: 'claude-mcp',
        analyzedAt: new Date().toISOString(),
      },
    });
    if (!updated) {
      return {
        content: [{ type: 'text', text: `Reference "${referenceId}" not found.` }],
        isError: true,
      };
    }
    return {
      content: [
        {
          type: 'text',
          text: `Saved cached UI craft spec for "${updated.title}" (${updated.id}). Future queries will get this spec without image tokens.`,
        },
      ],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('RefVault MCP server error:', err);
  process.exit(1);
});
