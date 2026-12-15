"use client";

import { useEffect, useRef } from "react";

import { markCommunicationSpaceReadOnOpen } from "@/app/actions/connect";

/** Records read receipts once a member opens a conversation. */
export function ConversationReadTracker({ spaceId }: { spaceId: string }) {
  const lastMarkedSpaceId = useRef<string | null>(null);

  useEffect(() => {
    if (!spaceId || lastMarkedSpaceId.current === spaceId) return;
    lastMarkedSpaceId.current = spaceId;
    void markCommunicationSpaceReadOnOpen(spaceId);
  }, [spaceId]);

  return null;
}
