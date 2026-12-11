import type { AppSettings, HealthInfo, ReferenceItem, ScreenshotInboxItem, Workspace } from './types';

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => jsonRequest<HealthInfo>('/api/health'),
  listWorkspaces: () => jsonRequest<{ workspaces: Workspace[] }>('/api/workspaces'),
  createWorkspace: (body: {
    name: string;
    description?: string;
    designDirection?: string;
    accentColor?: string;
  }) =>
    jsonRequest<{ workspace: Workspace }>('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateWorkspace: (id: string, body: Partial<Workspace>) =>
    jsonRequest<{ workspace: Workspace }>(`/api/workspaces/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteWorkspace: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/workspaces/${id}`, { method: 'DELETE' }),

  listReferences: (params: Record<string, string>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v && v !== 'all') qs.set(k, v);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return jsonRequest<{ references: ReferenceItem[] }>(`/api/references${suffix}`);
  },
  uploadFiles: async (formData: FormData) => {
    return jsonRequest<{ references: ReferenceItem[] }>('/api/references/upload', {
      method: 'POST',
      body: formData,
    });
  },
  captureJson: (body: Record<string, unknown>) =>
    jsonRequest<{ reference: ReferenceItem }>('/api/references/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  updateReference: (id: string, body: Record<string, unknown>) =>
    jsonRequest<{ reference: ReferenceItem }>(`/api/references/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteReference: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/references/${id}`, { method: 'DELETE' }),
  analyzeReference: (id: string) =>
    jsonRequest<{ reference: ReferenceItem }>(`/api/references/${id}/analyze`, { method: 'POST' }),

  listScreenshots: () =>
    jsonRequest<{ dir: string; exists: boolean; items: ScreenshotInboxItem[] }>('/api/screenshots'),
  importScreenshots: (body: {
    filenames: string[];
    workspaceId: string;
    category?: string;
    deleteOriginal?: boolean;
    tags?: string;
    whatToBorrow?: string;
  }) =>
    jsonRequest<{ imported: ReferenceItem[] }>('/api/screenshots/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  autoClassify: (all = false) =>
    jsonRequest<{ updated: number }>('/api/references/auto-classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all }),
    }),

  getWorkspaceBriefMarkdown: async (slug: string) => {
    const res = await fetch(`/api/share/${encodeURIComponent(slug)}.md`);
    if (!res.ok) throw new Error('Failed to load workspace brief');
    return res.text();
  },
  getReferenceBriefMarkdown: async (id: string) => {
    const res = await fetch(`/api/references/${encodeURIComponent(id)}/brief.md`);
    if (!res.ok) throw new Error('Failed to load reference brief');
    return res.text();
  },

  getSettings: () => jsonRequest<{ settings: AppSettings }>('/api/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    jsonRequest<{ settings: AppSettings }>('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
};
