import React, { useEffect, useState, useMemo } from "react";
import type { VoiceComment } from "../../types";
import Player from "./Player";

interface CommentListProps {
  comments: VoiceComment[];
  onNavigate: (comment: VoiceComment) => void;
  onReply: (comment: VoiceComment) => void;
  onResolve: (commentId: string) => void;
  onDelete: (commentId: string) => void;
  highlightedCommentId?: string | null;
}

type FilterMode = "all" | "unresolved" | "resolved";

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function CommentList({
  comments,
  onNavigate,
  onReply,
  onResolve,
  onDelete,
  highlightedCommentId,
}: CommentListProps) {
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(
    new Set()
  );
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [filterAuthor, setFilterAuthor] = useState("");

  // Auto-scroll to highlighted comment
  useEffect(() => {
    if (highlightedCommentId) {
      const el = document.getElementById(`comment-${highlightedCommentId}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      // Auto-expand the thread if the highlighted comment is a reply
      const comment = comments.find((c) => c.id === highlightedCommentId);
      if (comment?.parentCommentId) {
        setExpandedThreads((prev) => new Set(prev).add(comment.parentCommentId!));
      }
    }
  }, [highlightedCommentId, comments]);

  const rootComments = useMemo(() => {
    let roots = comments.filter((c) => !c.parentCommentId);

    if (filterMode === "resolved") {
      roots = roots.filter((c) => c.resolved);
    } else if (filterMode === "unresolved") {
      roots = roots.filter((c) => !c.resolved);
    }

    if (filterAuthor) {
      const q = filterAuthor.toLowerCase();
      roots = roots.filter((c) => c.authorName.toLowerCase().includes(q));
    }

    return roots;
  }, [comments, filterMode, filterAuthor]);

  const getReplies = (parentId: string) =>
    comments
      .filter((c) => c.parentCommentId === parentId)
      .sort((a, b) => a.createdAt - b.createdAt);

  const toggleThread = (commentId: string) => {
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) {
        next.delete(commentId);
      } else {
        next.add(commentId);
      }
      return next;
    });
  };

  // Unique authors for filter
  const authors = useMemo(() => {
    const names = new Set(
      comments.filter((c) => !c.parentCommentId).map((c) => c.authorName)
    );
    return Array.from(names).sort();
  }, [comments]);

  const totalRoots = useMemo(
    () => comments.filter((c) => !c.parentCommentId).length,
    [comments]
  );
  const hasFilters = filterMode !== "all" || filterAuthor !== "";

  if (totalRoots === 0) {
    return (
      <div style={styles.empty} role="status">
        <div style={styles.emptyIcon}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="#ccc" strokeWidth="2" />
            <path
              d="M11 16h10M16 11v10"
              stroke="#ccc"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <p style={styles.emptyText}>No voice comments yet</p>
        <p style={styles.emptyHint}>Click the button below to leave one</p>
      </div>
    );
  }

  return (
    <div style={styles.wrapper}>
      {/* Filter bar */}
      {totalRoots > 1 && (
        <div style={styles.filterBar} role="toolbar" aria-label="Comment filters">
          <div style={styles.filterTabs}>
            {(["all", "unresolved", "resolved"] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setFilterMode(mode)}
                style={{
                  ...styles.filterTab,
                  ...(filterMode === mode ? styles.filterTabActive : {}),
                }}
                aria-pressed={filterMode === mode}
              >
                {mode === "all" ? "All" : mode === "unresolved" ? "Open" : "Resolved"}
              </button>
            ))}
          </div>
          {authors.length > 1 && (
            <select
              value={filterAuthor}
              onChange={(e) => setFilterAuthor(e.target.value)}
              style={styles.authorSelect}
              aria-label="Filter by author"
            >
              <option value="">All authors</option>
              {authors.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div style={styles.list} role="list" aria-label="Voice comments">
        {rootComments.length === 0 && hasFilters && (
          <div style={styles.noResults} role="status">
            <p style={styles.noResultsText}>No matching comments</p>
            <button
              onClick={() => {
                setFilterMode("all");
                setFilterAuthor("");
              }}
              style={styles.clearFilterBtn}
            >
              Clear filters
            </button>
          </div>
        )}
        {rootComments.map((comment) => {
          const replies = getReplies(comment.id);
          const replyCount = replies.length;
          const isExpanded = expandedThreads.has(comment.id);

          return (
            <div
              key={comment.id}
              id={`comment-${comment.id}`}
              role="listitem"
              style={{
                ...styles.card,
                ...(comment.resolved ? styles.resolved : {}),
                ...(highlightedCommentId === comment.id
                  ? styles.highlighted
                  : {}),
              }}
            >
              <div style={styles.cardHeader}>
                <div style={styles.avatar} aria-hidden="true">
                  {comment.authorName.charAt(0).toUpperCase()}
                </div>
                <div style={styles.meta}>
                  <div style={styles.authorRow}>
                    <span style={styles.authorName}>
                      {comment.authorName}
                    </span>
                    <span style={styles.timestamp}>
                      {timeAgo(comment.createdAt)}
                    </span>
                  </div>
                  {comment.nodeName && (
                    <span style={styles.nodeLabel}>
                      <svg
                        width="8"
                        height="8"
                        viewBox="0 0 8 8"
                        fill="currentColor"
                        style={{ flexShrink: 0 }}
                      >
                        <path d="M4 0C2.5 0 1.3 1.2 1.3 2.7c0 2 2.7 5.3 2.7 5.3s2.7-3.3 2.7-5.3C6.7 1.2 5.5 0 4 0zm0 3.7c-.6 0-1-.5-1-1s.5-1 1-1 1 .5 1 1-.4 1-1 1z" />
                      </svg>
                      {comment.nodeName}
                    </span>
                  )}
                </div>
                <div style={styles.actions}>
                  <button
                    onClick={() => onNavigate(comment)}
                    style={styles.actionBtn}
                    title="Go to pin"
                    aria-label={`Navigate to ${comment.authorName}'s comment on canvas`}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="currentColor"
                    >
                      <path d="M6 0C3.8 0 2 1.8 2 4c0 3 4 8 4 8s4-5 4-8c0-2.2-1.8-4-4-4zm0 5.5c-.8 0-1.5-.7-1.5-1.5S5.2 2.5 6 2.5 7.5 3.2 7.5 4 6.8 5.5 6 5.5z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => onResolve(comment.id)}
                    style={{
                      ...styles.actionBtn,
                      ...(comment.resolved ? styles.resolvedBtn : {}),
                    }}
                    title={comment.resolved ? "Unresolve" : "Resolve"}
                    aria-label={comment.resolved ? "Mark as unresolved" : "Mark as resolved"}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="currentColor"
                    >
                      <path
                        d="M10 3L4.5 8.5 2 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => onDelete(comment.id)}
                    style={styles.actionBtn}
                    title="Delete"
                    aria-label={`Delete ${comment.authorName}'s comment`}
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="currentColor"
                    >
                      <path
                        d="M3 3l6 6M9 3l-6 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              <div style={styles.playerWrap}>
                <Player
                  audioUrl={comment.audioUrl}
                  durationSeconds={comment.durationSeconds}
                  compact
                />
              </div>

              {/* Thread toggle + replies */}
              {replyCount > 0 && (
                <div style={styles.threadSection}>
                  <button
                    onClick={() => toggleThread(comment.id)}
                    style={styles.threadToggle}
                    aria-expanded={isExpanded}
                    aria-label={`${replyCount} ${replyCount === 1 ? "reply" : "replies"}`}
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      fill="currentColor"
                      style={{
                        transform: isExpanded
                          ? "rotate(90deg)"
                          : "rotate(0deg)",
                        transition: "transform 0.15s ease",
                      }}
                    >
                      <path d="M3 1l5 4-5 4z" />
                    </svg>
                    <span style={styles.threadCount}>
                      {replyCount} {replyCount === 1 ? "reply" : "replies"}
                    </span>
                  </button>

                  {isExpanded && (
                    <div style={styles.replies} role="list" aria-label="Replies">
                      {replies.map((reply) => (
                        <div
                          key={reply.id}
                          id={`comment-${reply.id}`}
                          role="listitem"
                          style={{
                            ...styles.replyCard,
                            ...(highlightedCommentId === reply.id
                              ? styles.highlighted
                              : {}),
                          }}
                        >
                          <div style={styles.cardHeader}>
                            <div
                              style={{
                                ...styles.avatar,
                                ...styles.avatarSmall,
                              }}
                              aria-hidden="true"
                            >
                              {reply.authorName.charAt(0).toUpperCase()}
                            </div>
                            <div style={styles.meta}>
                              <div style={styles.authorRow}>
                                <span style={styles.authorName}>
                                  {reply.authorName}
                                </span>
                                <span style={styles.timestamp}>
                                  {timeAgo(reply.createdAt)}
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() => onDelete(reply.id)}
                              style={styles.actionBtn}
                              title="Delete reply"
                              aria-label={`Delete ${reply.authorName}'s reply`}
                            >
                              <svg
                                width="10"
                                height="10"
                                viewBox="0 0 12 12"
                                fill="currentColor"
                              >
                                <path
                                  d="M3 3l6 6M9 3l-6 6"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </button>
                          </div>
                          <div style={styles.replyPlayerWrap}>
                            <Player
                              audioUrl={reply.audioUrl}
                              durationSeconds={reply.durationSeconds}
                              compact
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={styles.replyActions}>
                <button
                  onClick={() => onReply(comment)}
                  style={styles.replyBtn}
                  aria-label={`Reply to ${comment.authorName}'s comment`}
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    fill="none"
                    style={{ flexShrink: 0 }}
                  >
                    <path
                      d="M5 1a2 2 0 00-2 2v2a2 2 0 004 0V3a2 2 0 00-2-2z"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M1.5 5v.5a3.5 3.5 0 007 0V5"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                  Reply
                </button>
                {replyCount > 0 && (
                  <span style={styles.replyBadge} aria-label={`${replyCount} replies`}>
                    {replyCount}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
    overflow: "hidden",
  },
  filterBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 12px",
    borderBottom: "1px solid var(--figma-color-border, #e5e5e5)",
    flexShrink: 0,
  },
  filterTabs: {
    display: "flex",
    gap: 2,
    borderRadius: 6,
    background: "var(--figma-color-bg-secondary, #f0f0f0)",
    padding: 2,
  },
  filterTab: {
    padding: "4px 10px",
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 600,
    background: "transparent",
    color: "var(--figma-color-text-secondary, #999)",
    cursor: "pointer",
    border: "none",
    transition: "all 0.15s ease",
  },
  filterTabActive: {
    background: "var(--figma-color-bg, #fff)",
    color: "#6c5ce7",
    boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
  },
  authorSelect: {
    padding: "3px 6px",
    borderRadius: 4,
    fontSize: 10,
    fontWeight: 500,
    border: "1px solid var(--figma-color-border, #ddd)",
    background: "var(--figma-color-bg, #fff)",
    color: "var(--figma-color-text, #333)",
    outline: "none",
    maxWidth: 100,
  },
  noResults: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
    padding: "32px 16px",
  },
  noResultsText: {
    fontSize: 12,
    color: "var(--figma-color-text-secondary, #999)",
  },
  clearFilterBtn: {
    padding: "4px 12px",
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 600,
    background: "transparent",
    color: "#6c5ce7",
    border: "1px solid #6c5ce7",
    cursor: "pointer",
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: "8px 12px",
    overflowY: "auto",
    flex: 1,
  },
  empty: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: "48px 16px",
    flex: 1,
  },
  emptyIcon: {
    opacity: 0.4,
  },
  emptyText: {
    fontWeight: 600,
    fontSize: 13,
    color: "var(--figma-color-text, #333)",
  },
  emptyHint: {
    fontSize: 11,
    color: "var(--figma-color-text-secondary, #999)",
  },
  card: {
    background: "var(--figma-color-bg-secondary, #f7f7f7)",
    borderRadius: 8,
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    transition: "outline-color 0.3s ease",
  },
  resolved: {
    opacity: 0.5,
  },
  highlighted: {
    outline: "2px solid #6c5ce7",
    outlineOffset: -2,
  },
  cardHeader: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: "50%",
    background: "#6c5ce7",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 12,
    fontWeight: 700,
    flexShrink: 0,
  },
  avatarSmall: {
    width: 22,
    height: 22,
    fontSize: 10,
  },
  meta: {
    display: "flex",
    flexDirection: "column",
    gap: 1,
    flex: 1,
    minWidth: 0,
  },
  authorRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  authorName: {
    fontWeight: 600,
    fontSize: 12,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  timestamp: {
    fontSize: 10,
    color: "var(--figma-color-text-secondary, #999)",
  },
  nodeLabel: {
    display: "flex",
    alignItems: "center",
    gap: 3,
    fontSize: 10,
    color: "var(--figma-color-text-tertiary, #aaa)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  actions: {
    display: "flex",
    gap: 4,
  },
  actionBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 24,
    height: 24,
    borderRadius: 4,
    background: "transparent",
    color: "var(--figma-color-text-secondary, #999)",
  },
  resolvedBtn: {
    color: "#27ae60",
  },
  playerWrap: {
    paddingLeft: 36,
  },
  threadSection: {
    marginLeft: 36,
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  threadToggle: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 0",
    background: "none",
    color: "#6c5ce7",
    fontWeight: 600,
    fontSize: 11,
    cursor: "pointer",
    border: "none",
  },
  threadCount: {
    fontWeight: 600,
  },
  replies: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    paddingLeft: 12,
    borderLeft: "2px solid var(--figma-color-border, #e5e5e5)",
  },
  replyCard: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    padding: "6px 0",
    borderRadius: 4,
  },
  replyPlayerWrap: {
    paddingLeft: 30,
  },
  replyActions: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    marginLeft: 36,
  },
  replyBtn: {
    display: "flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 12px",
    borderRadius: 6,
    background: "transparent",
    color: "#6c5ce7",
    fontWeight: 600,
    fontSize: 11,
    border: "1px solid #6c5ce7",
    cursor: "pointer",
  },
  replyBadge: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    background: "#6c5ce715",
    color: "#6c5ce7",
    fontSize: 10,
    fontWeight: 700,
    padding: "0 5px",
  },
};
