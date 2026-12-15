"use client";

import { useEffect } from "react";

import { markCommunicationSpaceReadOnOpen } from "@/app/actions/connect";

/** Records read receipts once a member opens a conversation. */
export function ConversationReadTracker({ spaceId }: { spaceId: string }) {
  useEffect(() => {
    void markCommunicationSpaceReadOnOpen(spaceId);
  }, [spaceId]);

  return null;
}
