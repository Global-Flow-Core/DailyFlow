import type { Metadata } from "next";
import { AcceptInvitation } from "@/components/members/accept-invitation";

export const metadata: Metadata = { title: "Accepter une invitation" };

export default function AcceptInvitationPage() {
  return <AcceptInvitation />;
}
