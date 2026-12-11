export type SourcePlatform =
  | 'behance'
  | 'dribbble'
  | 'pinterest'
  | 'screenshot'
  | 'web'
  | 'clipboard';

export type ReferenceCategory =
  | 'Landing Page'
  | 'Dashboard'
  | 'Mobile App'
  | 'Component'
  | 'Design System'
  | 'Typography'
  | 'Illustration'
  | 'Other';

export type ThemeMode = 'light' | 'dark' | 'mixed';

export interface ColorSwatch {
  hex: string;
  role: string;
  percent: number;
}

export interface DesignAnalysis {
  summary?: string;
  layoutStructure?: string;
  typography?: string;
  colorUsage?: string;
  spacingAndRhythm?: string;
  components?: string[];
  cssTokensHint?: string;
  analyzedBy?: string;
  analyzedAt?: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  designDirection: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  referenceCount?: number;
}

export interface ReferenceItem {
  id: string;
  workspaceId: string;
  title: string;
  sourcePlatform: SourcePlatform;
  sourceUrl: string | null;
  category: ReferenceCategory;
  tags: string[];
  whatToBorrow: string;
  whatToAvoid: string;
  aiAnalysis: DesignAnalysis | null;
  colors: ColorSwatch[];
  themeMode: ThemeMode;
  viewportType: string;
  width: number;
  height: number;
  originalSizeBytes: number;
  aiSizeBytes: number;
  originalFilename: string;
  originalPath: string;
  thumbPath: string;
  aiPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScreenshotInboxItem {
  filename: string;
  fullPath: string;
  sizeBytes: number;
  modifiedAt: string;
  alreadyImported: boolean;
}

export interface AppSettings {
  screenshotsDir: string;
  deleteScreenshotAfterImport: boolean;
  aiProvider: 'none' | 'anthropic' | 'openai' | 'gemini';
  aiApiKeySet: boolean;
  aiModel: string;
}

export interface HealthInfo {
  ok: boolean;
  vaultDir: string;
  port: number;
  mcpConfig: {
    mcpServers: Record<string, { command: string; args: string[]; cwd: string }>;
  };
}
