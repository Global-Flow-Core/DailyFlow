import { notFound } from "next/navigation";

// DailyFlow Talent is paused while DailyFlow Business is being finalized.
// Keep the route reserved for future reactivation, but do not expose it in Business.
export default function RecruitmentPage(): never {
  notFound();
}
