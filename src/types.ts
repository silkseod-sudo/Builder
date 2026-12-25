export type Platform = "ios" | "android" | "web";

export type WorkspaceTab = "preview" | "code" | "diff" | "details";

export type AppView = "home" | "workspace" | "templates";

export interface ProjectFile {
  path: string;
  language: string;
  content: string;
}

export interface AttachedImage {
  name: string;
  mimeType: string;
  data: string; // raw base64 without data URL prefix
  previewUrl: string;
}

export interface AppSnapshot {
  id: string;
  label: string;
  createdAt: number;
  previewHtml: string;
  files: ProjectFile[];
  changedFiles: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  attachedImages?: { name: string; previewUrl: string }[];
  changedFiles?: string[];
  snapshotId?: string;
  error?: boolean;
}

export interface VibraProject {
  id: string;
  name: string;
  bundleId: string;
  description: string;
  platform: Platform;
  accentColor: string;
  createdAt: number;
  updatedAt: number;
  previewHtml: string;
  files: ProjectFile[];
  messages: ChatMessage[];
  snapshots: AppSnapshot[];
  currentSnapshotId: string;
}

export interface StarterTemplate {
  id: string;
  name: string;
  category: string;
  platform: Platform;
  bundleId: string;
  description: string;
  accentColor: string;
  previewHtml: string;
  files: ProjectFile[];
}

export interface PreviewConsoleError {
  id: string;
  message: string;
  source?: string;
  line?: number;
  timestamp: number;
}
