import type { Comment } from "../types";
import { addReplyToComment, hasComment, removeComment } from "./comment-tree";

/**
 * This session's own comment edits. Algolia takes a while to index a new reply
 * or a deletion, so a refetched thread would otherwise drop the reply you just
 * posted or bring back the one you deleted.
 */
const deletedIds = new Set<number>();
const postedReplies = new Map<number, { parentId: number; comment: Comment }>();

export function recordDeletedComment(commentId: number): void {
  deletedIds.add(commentId);
  postedReplies.delete(commentId);
}

export function recordPostedReply(parentId: number, comment: Comment): void {
  postedReplies.set(comment.id, { parentId, comment });
}

/** A fetched thread with this session's deletions and replies applied. */
export function applyOwnEdits(fetched: Comment[]): Comment[] {
  let comments = fetched;
  for (const id of deletedIds) {
    if (hasComment(comments, id)) comments = removeComment(comments, id);
  }
  for (const [id, { parentId, comment }] of postedReplies) {
    if (hasComment(comments, id)) {
      postedReplies.delete(id);
    } else if (hasComment(comments, parentId)) {
      comments = addReplyToComment(comments, parentId, comment);
    }
  }
  return comments;
}
