/// <reference types="@figma/plugin-typings" />

import type { VoiceComment, UIMessage } from "./types";

const PIN_PREFIX = "voice-pin-";
const PIN_GROUP_NAME = "Voice Comment Pins";

let pinModeActive = false;

figma.showUI(__html__, { width: 360, height: 500, themeColors: true });

// Send file context to the UI on launch
figma.ui.postMessage({
  type: "file-info",
  fileId: figma.fileKey || "local",
  pageId: figma.currentPage.id,
});

// ---------------------
// Pin Group
// ---------------------

function getPinGroup(): FrameNode {
  let group = figma.currentPage.findOne(
    (n) => n.name === PIN_GROUP_NAME && n.type === "FRAME"
  ) as FrameNode | null;

  if (!group) {
    group = figma.createFrame();
    group.name = PIN_GROUP_NAME;
    group.locked = true;
    group.clipsContent = false;
    group.x = 0;
    group.y = 0;
    group.resize(1, 1);
    group.fills = [];
    figma.currentPage.appendChild(group);
  }

  return group;
}

// ---------------------
// Pin Markers
// ---------------------

function getReplyCount(commentId: string, comments: VoiceComment[]): number {
  return comments.filter((c) => c.parentCommentId === commentId).length;
}

async function createPinMarker(
  comment: VoiceComment,
  replyCount: number
): Promise<void> {
  if (comment.parentCommentId) return;

  const group = getPinGroup();
  const pinSize = 36;

  const pin = figma.createFrame();
  pin.name = `${PIN_PREFIX}${comment.id}`;
  pin.x = comment.x - pinSize / 2;
  pin.y = comment.y - pinSize;
  pin.resize(pinSize, pinSize + 8);
  pin.clipsContent = false;
  pin.fills = [];
  pin.locked = true;

  const circle = figma.createEllipse();
  circle.name = "bg";
  circle.resize(pinSize, pinSize);
  circle.x = 0;
  circle.y = 0;
  circle.fills = [
    {
      type: "SOLID",
      color: comment.resolved
        ? { r: 0.6, g: 0.8, b: 0.6 }
        : { r: 0.42, g: 0.36, b: 0.91 },
    },
  ];
  circle.strokes = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
  circle.strokeWeight = 2.5;

  const tail = figma.createPolygon();
  tail.name = "tail";
  tail.pointCount = 3;
  tail.resize(12, 8);
  tail.x = (pinSize - 12) / 2;
  tail.y = pinSize - 2;
  tail.rotation = 180;
  tail.fills = [
    {
      type: "SOLID",
      color: comment.resolved
        ? { r: 0.6, g: 0.8, b: 0.6 }
        : { r: 0.42, g: 0.36, b: 0.91 },
    },
  ];

  pin.appendChild(circle);
  pin.appendChild(tail);

  const mic = figma.createVector();
  mic.name = "mic";
  mic.vectorPaths = [
    {
      windingRule: "NONZERO",
      data: "M 18 4 C 18 1.79 16.21 0 14 0 C 11.79 0 10 1.79 10 4 L 10 12 C 10 14.21 11.79 16 14 16 C 16.21 16 18 14.21 18 12 L 18 4 Z M 6 10 L 6 12 C 6 16.42 9.58 20 14 20 C 18.42 20 22 16.42 22 12 L 22 10 M 14 20 L 14 24",
    },
  ];
  mic.resize(14, 18);
  mic.x = (pinSize - 14) / 2;
  mic.y = (pinSize - 18) / 2;
  mic.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
  mic.strokes = [];
  pin.appendChild(mic);

  if (replyCount > 0) {
    const badge = figma.createEllipse();
    badge.name = "badge";
    badge.resize(16, 16);
    badge.x = pinSize - 10;
    badge.y = -4;
    badge.fills = [{ type: "SOLID", color: { r: 0.91, g: 0.3, b: 0.24 } }];
    badge.strokes = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
    badge.strokeWeight = 1.5;
    pin.appendChild(badge);

    const text = figma.createText();
    text.name = "badge-count";
    await figma.loadFontAsync({ family: "Inter", style: "Bold" });
    text.fontName = { family: "Inter", style: "Bold" };
    text.fontSize = 9;
    text.characters = replyCount.toString();
    text.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
    text.textAlignHorizontal = "CENTER";
    text.resize(16, 16);
    text.x = pinSize - 10;
    text.y = -4;
    text.textAlignVertical = "CENTER";
    pin.appendChild(text);
  }

  const authorText = figma.createText();
  authorText.name = "author";
  await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });
  authorText.fontName = { family: "Inter", style: "Semi Bold" };
  authorText.fontSize = 8;
  authorText.characters = comment.authorName.charAt(0).toUpperCase();
  authorText.fills = [
    { type: "SOLID", color: { r: 1, g: 1, b: 1 }, opacity: 0.7 },
  ];
  authorText.textAlignHorizontal = "CENTER";
  authorText.resize(pinSize, 10);
  authorText.x = 0;
  authorText.y = pinSize - 12;
  pin.appendChild(authorText);

  group.appendChild(pin);
}

function removePinMarker(commentId: string): void {
  const pin = figma.currentPage.findOne(
    (n) => n.name === `${PIN_PREFIX}${commentId}`
  );
  if (pin) pin.remove();
}

async function restoreAllPins(comments: VoiceComment[]): Promise<void> {
  const existing = figma.currentPage.findOne(
    (n) => n.name === PIN_GROUP_NAME && n.type === "FRAME"
  );
  if (existing) existing.remove();

  const pageId = figma.currentPage.id;
  const pageComments = comments.filter(
    (c) => c.pageId === pageId && !c.parentCommentId
  );

  for (const comment of pageComments) {
    const replyCount = getReplyCount(comment.id, comments);
    await createPinMarker(comment, replyCount);
  }
}

function updatePinResolvedState(commentId: string, resolved: boolean): void {
  const pin = figma.currentPage.findOne(
    (n) => n.name === `${PIN_PREFIX}${commentId}`
  );
  if (!pin || pin.type !== "FRAME") return;

  const color = resolved
    ? { r: 0.6, g: 0.8, b: 0.6 }
    : { r: 0.42, g: 0.36, b: 0.91 };

  const bg = pin.findOne((n) => n.name === "bg");
  if (bg && "fills" in bg) {
    bg.fills = [{ type: "SOLID", color }];
  }
  const tail = pin.findOne((n) => n.name === "tail");
  if (tail && "fills" in tail) {
    tail.fills = [{ type: "SOLID", color }];
  }
}

// ---------------------
// Pin Mode
// ---------------------

function enterPinMode(): void {
  pinModeActive = true;
  figma.ui.postMessage({ type: "pin-mode-active" });
  figma.notify("Click on the canvas to place your voice comment pin", {
    timeout: 3000,
  });
}

function exitPinMode(): void {
  pinModeActive = false;
}

// ---------------------
// Selection listener
// ---------------------

figma.on("selectionchange", () => {
  const selection = figma.currentPage.selection;
  if (selection.length === 0) return;

  const node = selection[0];

  let current: BaseNode | null = node;
  while (current) {
    if (current.name.startsWith(PIN_PREFIX)) {
      const commentId = current.name.slice(PIN_PREFIX.length);
      figma.ui.postMessage({ type: "pin-clicked", commentId });
      return;
    }
    current =
      current.parent && current.parent.type !== "PAGE" ? current.parent : null;
  }

  if (pinModeActive) {
    const selected = selection[0];
    const x =
      selected.absoluteTransform[0][2] +
      ("width" in selected ? (selected as any).width / 2 : 0);
    const y =
      selected.absoluteTransform[1][2] +
      ("height" in selected ? (selected as any).height / 2 : 0);

    let targetNodeId: string | undefined;
    let targetNodeName: string | undefined;
    if (
      !selected.name.startsWith(PIN_PREFIX) &&
      selected.name !== PIN_GROUP_NAME
    ) {
      targetNodeId = selected.id;
      targetNodeName = selected.name;
    }

    figma.ui.postMessage({
      type: "pin-placed",
      x,
      y,
      nodeId: targetNodeId,
      nodeName: targetNodeName,
    });

    exitPinMode();
    figma.currentPage.selection = [];
  }
});

// ---------------------
// Message handler
// ---------------------

figma.ui.onmessage = async (msg: UIMessage) => {
  switch (msg.type) {
    case "get-comments": {
      // UI now owns data fetching — just send file context and restore pins
      figma.ui.postMessage({
        type: "file-info",
        fileId: figma.fileKey || "local",
        pageId: figma.currentPage.id,
      });
      break;
    }

    case "enter-pin-mode": {
      enterPinMode();
      break;
    }

    case "cancel-pin-mode": {
      exitPinMode();
      break;
    }

    case "create-comment": {
      // UI already persisted to Supabase — we just handle pins
      const comment = msg.comment as VoiceComment;
      if (!comment.parentCommentId) {
        await createPinMarker(comment, 0);
      }
      figma.ui.postMessage({ type: "comment-created", comment });
      break;
    }

    case "delete-comment": {
      removePinMarker(msg.commentId);
      figma.ui.postMessage({
        type: "comment-deleted",
        commentId: msg.commentId,
      });
      break;
    }

    case "resolve-comment": {
      updatePinResolvedState(msg.commentId, msg.resolved);
      figma.ui.postMessage({
        type: "comment-resolved",
        commentId: msg.commentId,
        resolved: msg.resolved,
      });
      break;
    }

    case "navigate-to": {
      // Try to find the pin on canvas and zoom to it
      const pin = figma.currentPage.findOne(
        (n) => n.name === `${PIN_PREFIX}${msg.commentId}`
      );
      if (pin) {
        figma.viewport.scrollAndZoomIntoView([pin]);
      }
      break;
    }

    case "resize": {
      figma.ui.resize(msg.width, msg.height);
      break;
    }

    case "open-external": {
      figma.openExternal(msg.url);
      break;
    }
  }
};

// Handler for restoring pins when UI sends loaded comments
// The UI will post a special message after fetching from Supabase
figma.ui.on("message", async (msg: any) => {
  if (msg.type === "restore-pins" && Array.isArray(msg.comments)) {
    await restoreAllPins(msg.comments);
  }
});
