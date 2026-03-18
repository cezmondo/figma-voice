import React, { useState, useEffect, useCallback, useRef } from "react";
import type { VoiceComment, PluginMessage } from "../types";
import Recorder from "./components/Recorder";
import CommentList from "./components/CommentList";
import {
  isSupabaseConfigured,
  fetchComments,
  createComment as apiCreateComment,
  deleteComment as apiDeleteComment,
  resolveComment as apiResolveComment,
  uploadAudio,
  subscribeToComments,
} from "./lib/api";

type View = "list" | "placing-pin" | "record" | "reply";

interface PinPosition {
  x: number;
  y: number;
  nodeId?: string;
  nodeName?: string;
}

// Helper: base64 data URL to Blob
function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const mime = parts[0].match(/:(.*?);/)?.[1] || "audio/webm";
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

const useRemote = isSupabaseConfigured();

export default function App() {
  const [comments, setComments] = useState<VoiceComment[]>([]);
  const [view, setView] = useState<View>("list");
  const [replyTarget, setReplyTarget] = useState<VoiceComment | null>(null);
  const [pinPosition, setPinPosition] = useState<PinPosition | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState(() => {
    try {
      return localStorage.getItem("vc-author") || "";
    } catch {
      return "";
    }
  });
  const [showNamePrompt, setShowNamePrompt] = useState(false);
  const [pendingAction, setPendingAction] = useState<View | null>(null);
  const [highlightedCommentId, setHighlightedCommentId] = useState<
    string | null
  >(null);

  // File context from the plugin sandbox
  const fileIdRef = useRef<string>("local");
  const pageIdRef = useRef<string>("");

  const commentListRef = useRef<HTMLDivElement>(null);

  // ---------------------------------------------------
  // Keyboard shortcuts (uses refs to avoid stale closures)
  // ---------------------------------------------------

  const viewRef = useRef(view);
  viewRef.current = view;
  const authorNameRef = useRef(authorName);
  authorNameRef.current = authorName;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't capture shortcuts when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "n" && !e.metaKey && !e.ctrlKey) {
        // N = new voice comment
        if (viewRef.current === "list") {
          e.preventDefault();
          handleNewComment();
        }
      } else if (e.key === "Escape") {
        // Escape = cancel pin placement
        if (viewRef.current === "placing-pin") {
          e.preventDefault();
          handleCancelPinMode();
        }
        // Note: Escape during record/reply is handled by the Recorder's
        // own cancel button to ensure MediaRecorder is properly stopped.
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // ---------------------------------------------------
  // Load comments (from Supabase or local storage)
  // ---------------------------------------------------

  const loadComments = useCallback(async () => {
    if (!pageIdRef.current) return;

    if (useRemote) {
      try {
        const data = await fetchComments(fileIdRef.current, pageIdRef.current);
        setComments(data);
        // Tell sandbox to restore pins
        parent.postMessage(
          { pluginMessage: { type: "restore-pins", comments: data } },
          "*"
        );
      } catch (err: any) {
        console.error("Failed to load comments:", err);
        setError("Failed to load comments from server");
        // Fallback to local
        loadLocalComments();
      }
    } else {
      loadLocalComments();
    }
  }, []);

  const loadLocalComments = () => {
    try {
      const raw = localStorage.getItem("vc-comments") || "[]";
      const all: VoiceComment[] = JSON.parse(raw);
      const filtered = all.filter(
        (c) =>
          c.pageId === pageIdRef.current &&
          (c.fileId === fileIdRef.current || !c.fileId)
      );
      setComments(filtered);
      parent.postMessage(
        { pluginMessage: { type: "restore-pins", comments: filtered } },
        "*"
      );
    } catch {
      setComments([]);
    }
  };

  const saveLocalComments = (updated: VoiceComment[]) => {
    try {
      // Merge with other pages' comments
      const raw = localStorage.getItem("vc-comments") || "[]";
      const all: VoiceComment[] = JSON.parse(raw);
      const otherPages = all.filter(
        (c) =>
          c.pageId !== pageIdRef.current ||
          c.fileId !== fileIdRef.current
      );
      localStorage.setItem(
        "vc-comments",
        JSON.stringify([...otherPages, ...updated])
      );
    } catch {}
  };

  // ---------------------------------------------------
  // Listen for messages from plugin sandbox
  // ---------------------------------------------------

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data.pluginMessage as PluginMessage;
      if (!msg) return;

      switch (msg.type) {
        case "file-info":
          fileIdRef.current = msg.fileId;
          pageIdRef.current = msg.pageId;
          loadComments();
          break;
        case "pin-placed":
          setPinPosition({
            x: msg.x,
            y: msg.y,
            nodeId: msg.nodeId,
            nodeName: msg.nodeName,
          });
          setView("record");
          break;
        case "pin-mode-active":
          break;
        case "pin-clicked":
          setHighlightedCommentId(msg.commentId);
          setView("list");
          setTimeout(() => setHighlightedCommentId(null), 2000);
          break;
        case "comment-created":
          // Pin was created by sandbox — already in our state
          break;
        case "comment-deleted":
          break;
        case "comment-resolved":
          break;
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [loadComments]);

  // Request file info on mount
  useEffect(() => {
    parent.postMessage({ pluginMessage: { type: "get-comments" } }, "*");
  }, []);

  // ---------------------------------------------------
  // Realtime subscription (Supabase) or polling fallback
  // ---------------------------------------------------

  useEffect(() => {
    if (!pageIdRef.current) return;

    if (useRemote) {
      // Supabase Realtime
      const unsubscribe = subscribeToComments(
        fileIdRef.current,
        pageIdRef.current,
        (event, data) => {
          if (event === "INSERT") {
            const comment = data as VoiceComment;
            setComments((prev) => {
              // Skip if we already have it (our own insert)
              if (prev.some((c) => c.id === comment.id)) return prev;
              return [...prev, comment];
            });
            // Refresh pins for new root comments or updated reply counts
            refreshPins();
          } else if (event === "UPDATE") {
            const comment = data as VoiceComment;
            setComments((prev) =>
              prev.map((c) => (c.id === comment.id ? comment : c))
            );
            refreshPins();
          } else if (event === "DELETE") {
            const { id } = data as { id: string };
            setComments((prev) => prev.filter((c) => c.id !== id));
            // Tell sandbox to remove pin
            parent.postMessage(
              { pluginMessage: { type: "delete-comment", commentId: id } },
              "*"
            );
          }
        }
      );

      return unsubscribe;
    } else {
      // Polling fallback for local mode (every 30s)
      // In local mode, only the current user is editing, so this is mainly
      // a safeguard — no real multi-user scenario here.
      return undefined;
    }
  }, [loadComments]);

  const refreshPins = useCallback(() => {
    // Send current comments to sandbox to rebuild pins
    setComments((current) => {
      parent.postMessage(
        { pluginMessage: { type: "restore-pins", comments: current } },
        "*"
      );
      return current;
    });
  }, []);

  // ---------------------------------------------------
  // Actions
  // ---------------------------------------------------

  const ensureName = (action: View) => {
    if (!authorNameRef.current.trim()) {
      setShowNamePrompt(true);
      setPendingAction(action);
      return false;
    }
    return true;
  };

  const handleNameSubmit = () => {
    if (!authorName.trim()) return;
    try {
      localStorage.setItem("vc-author", authorName.trim());
    } catch {}
    setShowNamePrompt(false);
    if (pendingAction) {
      if (pendingAction === "placing-pin") {
        startPinPlacement();
      } else {
        setView(pendingAction);
      }
      setPendingAction(null);
    }
  };

  const startPinPlacement = () => {
    setView("placing-pin");
    parent.postMessage({ pluginMessage: { type: "enter-pin-mode" } }, "*");
  };

  const handleNewComment = () => {
    if (!ensureName("placing-pin")) return;
    startPinPlacement();
  };

  const handleCancelPinMode = () => {
    parent.postMessage({ pluginMessage: { type: "cancel-pin-mode" } }, "*");
    setView("list");
    setPinPosition(null);
  };

  const handleReply = (comment: VoiceComment) => {
    if (!ensureName("reply")) return;
    setReplyTarget(comment);
    setPinPosition({
      x: comment.x,
      y: comment.y,
      nodeId: comment.nodeId,
      nodeName: comment.nodeName,
    });
    setView("reply");
  };

  const handleSave = useCallback(
    async (audioData: string, durationSeconds: number) => {
      if (!pinPosition && !replyTarget) return;

      const pos = pinPosition || {
        x: replyTarget!.x,
        y: replyTarget!.y,
        nodeId: replyTarget!.nodeId,
        nodeName: replyTarget!.nodeName,
      };

      setSaving(true);
      setError(null);

      try {
        let audioUrl = audioData; // default: keep as data URL

        if (useRemote) {
          // Upload audio to Supabase Storage
          const blob = dataUrlToBlob(audioData);
          audioUrl = await uploadAudio(fileIdRef.current, blob);
        }

        const commentData: Omit<VoiceComment, "id" | "createdAt"> = {
          fileId: fileIdRef.current,
          pageId: pageIdRef.current,
          x: pos.x,
          y: pos.y,
          nodeId: pos.nodeId,
          nodeName: pos.nodeName,
          authorName: authorName.trim(),
          audioUrl,
          durationSeconds,
          parentCommentId: replyTarget?.id,
          resolved: false,
        };

        let newComment: VoiceComment;

        if (useRemote) {
          newComment = await apiCreateComment(commentData);
        } else {
          // Local fallback
          newComment = {
            ...commentData,
            id:
              Date.now().toString(36) +
              Math.random().toString(36).slice(2, 8),
            createdAt: Date.now(),
          };
        }

        const updated = [...comments, newComment];
        setComments(updated);

        if (!useRemote) {
          saveLocalComments(updated);
        }

        // Tell sandbox to create pin
        parent.postMessage(
          {
            pluginMessage: {
              type: "create-comment",
              comment: newComment,
            },
          },
          "*"
        );
      } catch (err: any) {
        console.error("Save failed:", err);
        setError("Failed to save comment. Please try again.");
      } finally {
        setSaving(false);
        setView("list");
        setReplyTarget(null);
        setPinPosition(null);
      }
    },
    [authorName, replyTarget, pinPosition, comments]
  );

  const handleNavigate = (comment: VoiceComment) => {
    parent.postMessage(
      { pluginMessage: { type: "navigate-to", commentId: comment.id } },
      "*"
    );
  };

  const handleResolve = useCallback(
    async (commentId: string) => {
      const comment = comments.find((c) => c.id === commentId);
      if (!comment) return;

      const newResolved = !comment.resolved;

      // Optimistic update
      const updated = comments.map((c) =>
        c.id === commentId ? { ...c, resolved: newResolved } : c
      );
      setComments(updated);

      if (useRemote) {
        try {
          await apiResolveComment(commentId, newResolved);
        } catch (err: any) {
          console.error("Resolve failed:", err);
          setComments(comments); // rollback
          setError("Failed to update comment");
          return;
        }
      } else {
        saveLocalComments(updated);
      }

      parent.postMessage(
        {
          pluginMessage: {
            type: "resolve-comment",
            commentId,
            resolved: newResolved,
          },
        },
        "*"
      );
    },
    [comments]
  );

  const handleDelete = useCallback(
    async (commentId: string) => {
      // Find all IDs to remove (comment + replies)
      const idsToRemove = new Set<string>();
      idsToRemove.add(commentId);
      let changed = true;
      while (changed) {
        changed = false;
        for (const c of comments) {
          if (
            c.parentCommentId &&
            idsToRemove.has(c.parentCommentId) &&
            !idsToRemove.has(c.id)
          ) {
            idsToRemove.add(c.id);
            changed = true;
          }
        }
      }

      // Optimistic update
      const updated = comments.filter((c) => !idsToRemove.has(c.id));
      setComments(updated);

      if (useRemote) {
        try {
          // Supabase cascade delete handles replies via FK
          await apiDeleteComment(commentId);
        } catch (err: any) {
          console.error("Delete failed:", err);
          setComments(comments); // rollback
          setError("Failed to delete comment");
          return;
        }
      } else {
        saveLocalComments(updated);
      }

      // Tell sandbox to remove pin
      for (const id of idsToRemove) {
        parent.postMessage(
          { pluginMessage: { type: "delete-comment", commentId: id } },
          "*"
        );
      }
    },
    [comments]
  );

  // ---------------------------------------------------
  // Render
  // ---------------------------------------------------

  if (showNamePrompt) {
    return (
      <div style={styles.nameOverlay} role="dialog" aria-label="Enter your name">
        <div style={styles.nameCard}>
          <p style={styles.nameLabel} id="name-label">What's your name?</p>
          <input
            style={styles.nameInput}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleNameSubmit()}
            placeholder="Enter your name"
            autoFocus
            aria-labelledby="name-label"
          />
          <div style={styles.nameActions}>
            <button
              onClick={() => {
                setShowNamePrompt(false);
                setPendingAction(null);
              }}
              style={styles.secondaryBtn}
            >
              Cancel
            </button>
            <button onClick={handleNameSubmit} style={styles.primaryBtn}>
              Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === "placing-pin") {
    return (
      <div style={styles.container}>
        <div style={styles.header}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path
              d="M9 1a4 4 0 00-4 4v4a4 4 0 008 0V5a4 4 0 00-4-4z"
              stroke="#6c5ce7"
              strokeWidth="1.5"
              fill="none"
            />
            <path
              d="M3 8v1a6 6 0 0012 0V8"
              stroke="#6c5ce7"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M9 15v2"
              stroke="#6c5ce7"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span style={styles.headerTitle}>Voice Comments</span>
        </div>

        <div style={styles.placingPinBody}>
          <div style={styles.placingPinIcon}>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
              <circle
                cx="24"
                cy="20"
                r="12"
                stroke="#6c5ce7"
                strokeWidth="2.5"
                fill="#6c5ce710"
              />
              <path
                d="M24 32l-6 10h12l-6-10z"
                fill="#6c5ce730"
                stroke="#6c5ce7"
                strokeWidth="2"
              />
              <path
                d="M24 14a3 3 0 00-3 3v4a3 3 0 006 0v-4a3 3 0 00-3-3z"
                stroke="#6c5ce7"
                strokeWidth="2"
                fill="none"
              />
              <path
                d="M19 19.5v.5a5 5 0 0010 0v-.5"
                stroke="#6c5ce7"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <p style={styles.placingPinTitle}>Place your comment pin</p>
          <p style={styles.placingPinHint}>
            Click on any element in the canvas to set the pin location
          </p>
          <button
            onClick={handleCancelPinMode}
            style={styles.secondaryBtn}
            aria-label="Cancel pin placement (Escape)"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path
            d="M9 1a4 4 0 00-4 4v4a4 4 0 008 0V5a4 4 0 00-4-4z"
            stroke="#6c5ce7"
            strokeWidth="1.5"
            fill="none"
          />
          <path
            d="M3 8v1a6 6 0 0012 0V8"
            stroke="#6c5ce7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M9 15v2"
            stroke="#6c5ce7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span style={styles.headerTitle}>Voice Comments</span>
        {!useRemote && (
          <span style={styles.localBadge}>Local</span>
        )}
        {authorName && <span style={styles.authorBadge}>{authorName}</span>}
      </div>

      {/* Error banner */}
      {error && (
        <div style={styles.errorBanner}>
          {error}
          <button
            onClick={() => setError(null)}
            style={styles.errorClose}
          >
            &times;
          </button>
        </div>
      )}

      {/* Content */}
      {view === "record" || view === "reply" ? (
        <div>
          {view === "reply" && replyTarget && (
            <div style={styles.replyBanner}>
              Replying to {replyTarget.authorName}
            </div>
          )}
          {view === "record" && pinPosition && (
            <div style={styles.pinInfoBanner}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="#6c5ce7">
                <path d="M6 0C3.8 0 2 1.8 2 4c0 3 4 8 4 8s4-5 4-8c0-2.2-1.8-4-4-4zm0 5.5c-.8 0-1.5-.7-1.5-1.5S5.2 2.5 6 2.5 7.5 3.2 7.5 4 6.8 5.5 6 5.5z" />
              </svg>
              {pinPosition.nodeName ? (
                <span>
                  Pinned to <strong>{pinPosition.nodeName}</strong>
                </span>
              ) : (
                <span>
                  Pinned at ({Math.round(pinPosition.x)},{" "}
                  {Math.round(pinPosition.y)})
                </span>
              )}
            </div>
          )}
          {saving && (
            <div style={styles.savingBanner}>Uploading audio...</div>
          )}
          <Recorder
            onSave={handleSave}
            onCancel={() => {
              setView("list");
              setReplyTarget(null);
              setPinPosition(null);
            }}
            disabled={saving}
          />
        </div>
      ) : (
        <div
          ref={commentListRef}
          style={{ flex: 1, overflow: "hidden", display: "flex" }}
        >
          <CommentList
            comments={comments}
            onNavigate={handleNavigate}
            onReply={handleReply}
            onResolve={handleResolve}
            onDelete={handleDelete}
            highlightedCommentId={highlightedCommentId}
          />
        </div>
      )}

      {/* Bottom bar */}
      {view === "list" && (
        <div style={styles.bottomBar}>
          <button
            onClick={handleNewComment}
            style={styles.newCommentBtn}
            aria-label="New voice comment (N)"
            title="New voice comment (N)"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path
                d="M7 1a3 3 0 00-3 3v3a3 3 0 006 0V4a3 3 0 00-3-3z"
                stroke="currentColor"
                strokeWidth="1.5"
                fill="none"
              />
              <path
                d="M2.5 6.5v.5a4.5 4.5 0 009 0v-.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M7 11.5V13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            New Voice Comment
          </button>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "12px 16px",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
  },
  headerTitle: {
    fontWeight: 700,
    fontSize: 14,
    flex: 1,
  },
  authorBadge: {
    fontSize: 10,
    fontWeight: 600,
    padding: "2px 8px",
    borderRadius: 10,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    color: "var(--figma-color-text-secondary, #666)",
  },
  localBadge: {
    fontSize: 9,
    fontWeight: 700,
    padding: "2px 6px",
    borderRadius: 4,
    background: "#f39c1220",
    color: "#f39c12",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
  },
  replyBanner: {
    padding: "8px 16px",
    background: "#6c5ce710",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
    fontSize: 12,
    fontWeight: 600,
    color: "#6c5ce7",
  },
  pinInfoBanner: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 16px",
    background: "#6c5ce708",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
    fontSize: 11,
    color: "var(--figma-color-text-secondary, #666)",
  },
  savingBanner: {
    padding: "8px 16px",
    background: "#6c5ce710",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
    fontSize: 11,
    fontWeight: 600,
    color: "#6c5ce7",
    textAlign: "center" as const,
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "8px 16px",
    background: "#e74c3c15",
    borderBottom: "1px solid #e74c3c30",
    fontSize: 11,
    color: "#e74c3c",
  },
  errorClose: {
    background: "none",
    color: "#e74c3c",
    fontSize: 16,
    padding: "0 4px",
    border: "none",
    cursor: "pointer",
  },
  placingPinBody: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    flex: 1,
    padding: "32px 24px",
  },
  placingPinIcon: {
    opacity: 0.9,
  },
  placingPinTitle: {
    fontWeight: 700,
    fontSize: 15,
    color: "var(--figma-color-text, #333)",
  },
  placingPinHint: {
    fontSize: 12,
    color: "var(--figma-color-text-secondary, #999)",
    textAlign: "center",
    lineHeight: "1.5",
  },
  bottomBar: {
    padding: "12px 16px",
    borderTop: "1px solid var(--figma-color-border, #e5e5e5)",
  },
  newCommentBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    padding: "10px 16px",
    borderRadius: 8,
    background: "#6c5ce7",
    color: "#fff",
    fontWeight: 600,
    fontSize: 13,
  },
  nameOverlay: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: "100vh",
    padding: 24,
  },
  nameCard: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
    width: "100%",
    maxWidth: 280,
  },
  nameLabel: {
    fontWeight: 600,
    fontSize: 14,
    textAlign: "center",
  },
  nameInput: {
    padding: "8px 12px",
    borderRadius: 6,
    border: "1px solid var(--figma-color-border, #ccc)",
    fontSize: 13,
    outline: "none",
    background: "var(--figma-color-bg, #fff)",
    color: "var(--figma-color-text, #333)",
  },
  nameActions: {
    display: "flex",
    gap: 8,
    justifyContent: "center",
  },
  primaryBtn: {
    padding: "8px 20px",
    borderRadius: 6,
    background: "#6c5ce7",
    color: "#fff",
    fontWeight: 600,
    fontSize: 12,
  },
  secondaryBtn: {
    padding: "8px 20px",
    borderRadius: 6,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    color: "var(--figma-color-text, #333)",
    fontWeight: 600,
    fontSize: 12,
  },
};
