export interface VoiceComment {
  id: string;
  fileId: string;
  pageId: string;
  x: number;
  y: number;
  nodeId?: string;
  nodeName?: string;
  authorName: string;
  audioUrl: string;      // Supabase public URL or base64 data URL (fallback)
  durationSeconds: number;
  parentCommentId?: string;
  resolved: boolean;
  createdAt: number; // timestamp ms
}

// Messages from UI -> Plugin code
export type UIMessage =
  | { type: "create-comment"; comment: Omit<VoiceComment, "id" | "createdAt"> }
  | { type: "delete-comment"; commentId: string }
  | { type: "resolve-comment"; commentId: string; resolved: boolean }
  | { type: "get-comments" }
  | { type: "navigate-to"; commentId: string }
  | { type: "enter-pin-mode" }
  | { type: "cancel-pin-mode" }
  | { type: "resize"; width: number; height: number }
  | { type: "open-external"; url: string };

// Messages from Plugin code -> UI
export type PluginMessage =
  | { type: "comments-loaded"; comments: VoiceComment[] }
  | { type: "comment-created"; comment: VoiceComment }
  | { type: "comment-deleted"; commentId: string }
  | { type: "comment-resolved"; commentId: string; resolved: boolean }
  | { type: "pin-placed"; x: number; y: number; nodeId?: string; nodeName?: string }
  | { type: "pin-mode-active" }
  | { type: "pin-clicked"; commentId: string }
  | { type: "file-info"; fileId: string; pageId: string }
  | { type: "selection-changed"; nodeId?: string };
