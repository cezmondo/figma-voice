import { supabase, isSupabaseConfigured, SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase";
import type { VoiceComment } from "../../types";

// DB row shape (snake_case)
interface CommentRow {
  id: string;
  file_id: string;
  page_id: string;
  node_id: string | null;
  node_name: string | null;
  x: number;
  y: number;
  author_name: string;
  audio_url: string;
  duration_seconds: number;
  parent_comment_id: string | null;
  resolved: boolean;
  created_at: string;
}

function rowToComment(row: CommentRow): VoiceComment {
  return {
    id: row.id,
    fileId: row.file_id,
    pageId: row.page_id,
    nodeId: row.node_id || undefined,
    nodeName: row.node_name || undefined,
    x: row.x,
    y: row.y,
    authorName: row.author_name,
    audioUrl: row.audio_url,
    durationSeconds: row.duration_seconds,
    parentCommentId: row.parent_comment_id || undefined,
    resolved: row.resolved,
    createdAt: new Date(row.created_at).getTime(),
  };
}

// -----------------------------------------------
// Audio upload
// -----------------------------------------------

export async function uploadAudio(
  fileId: string,
  audioBlob: Blob
): Promise<string> {
  const filename = `${fileId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webm`;

  const { error } = await supabase.storage
    .from("voice-audio")
    .upload(filename, audioBlob, {
      contentType: "audio/webm",
      cacheControl: "3600",
    });

  if (error) throw new Error(`Upload failed: ${error.message}`);

  const { data } = supabase.storage
    .from("voice-audio")
    .getPublicUrl(filename);

  return data.publicUrl;
}

// -----------------------------------------------
// Comments CRUD
// -----------------------------------------------

export async function fetchComments(
  fileId: string,
  pageId: string
): Promise<VoiceComment[]> {
  const { data, error } = await supabase
    .from("voice_comments")
    .select("*")
    .eq("file_id", fileId)
    .eq("page_id", pageId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Fetch failed: ${error.message}`);
  return (data as CommentRow[]).map(rowToComment);
}

export async function createComment(
  comment: Omit<VoiceComment, "id" | "createdAt">
): Promise<VoiceComment> {
  const { data, error } = await supabase
    .from("voice_comments")
    .insert({
      file_id: comment.fileId,
      page_id: comment.pageId,
      node_id: comment.nodeId || null,
      node_name: comment.nodeName || null,
      x: comment.x,
      y: comment.y,
      author_name: comment.authorName,
      audio_url: comment.audioUrl,
      duration_seconds: comment.durationSeconds,
      parent_comment_id: comment.parentCommentId || null,
      resolved: comment.resolved,
    })
    .select()
    .single();

  if (error) throw new Error(`Create failed: ${error.message}`);
  return rowToComment(data as CommentRow);
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase
    .from("voice_comments")
    .delete()
    .eq("id", commentId);

  if (error) throw new Error(`Delete failed: ${error.message}`);
}

export async function resolveComment(
  commentId: string,
  resolved: boolean
): Promise<void> {
  const { error } = await supabase
    .from("voice_comments")
    .update({ resolved })
    .eq("id", commentId);

  if (error) throw new Error(`Resolve failed: ${error.message}`);
}

// -----------------------------------------------
// Realtime subscription
// -----------------------------------------------

export type RealtimeCallback = (
  event: "INSERT" | "UPDATE" | "DELETE",
  comment: VoiceComment | { id: string }
) => void;

export function subscribeToComments(
  fileId: string,
  pageId: string,
  callback: RealtimeCallback
) {
  const channel = supabase
    .channel(`voice-comments-${fileId}-${pageId}`)
    .on(
      "postgres_changes" as any,
      {
        event: "INSERT",
        schema: "public",
        table: "voice_comments",
        filter: `file_id=eq.${fileId}`,
      },
      (payload: any) => {
        const row = payload.new as CommentRow;
        if (row.page_id === pageId) {
          callback("INSERT", rowToComment(row));
        }
      }
    )
    .on(
      "postgres_changes" as any,
      {
        event: "UPDATE",
        schema: "public",
        table: "voice_comments",
        filter: `file_id=eq.${fileId}`,
      },
      (payload: any) => {
        const row = payload.new as CommentRow;
        if (row.page_id === pageId) {
          callback("UPDATE", rowToComment(row));
        }
      }
    )
    .on(
      "postgres_changes" as any,
      {
        event: "DELETE",
        schema: "public",
        table: "voice_comments",
      },
      (payload: any) => {
        const old = payload.old as { id: string };
        if (old?.id) {
          callback("DELETE", { id: old.id });
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// -----------------------------------------------
// Recording sessions (external recorder flow)
// -----------------------------------------------

export interface RecordingSession {
  id: string;
  status: "pending" | "recording" | "done" | "error";
  audio_url: string | null;
  duration_seconds: number;
}

export async function createRecordingSession(sessionId: string): Promise<void> {
  const { error } = await supabase
    .from("recording_sessions")
    .insert({ id: sessionId, status: "pending" });
  if (error) throw new Error(`Create session failed: ${error.message}`);
}

export async function getRecordingSession(sessionId: string): Promise<RecordingSession | null> {
  const { data, error } = await supabase
    .from("recording_sessions")
    .select("*")
    .eq("id", sessionId)
    .single();
  if (error) return null;
  return data as RecordingSession;
}

export async function deleteRecordingSession(sessionId: string): Promise<void> {
  await supabase.from("recording_sessions").delete().eq("id", sessionId);
}

export function getSupabaseConfig() {
  return { url: SUPABASE_URL, key: SUPABASE_ANON_KEY };
}

export { isSupabaseConfigured };
