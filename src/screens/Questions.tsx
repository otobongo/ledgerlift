// S2 Questions: the queue. At 1280 and wider the open question sits beside it (S3).
import { usePageTitle } from "@/components/app/placeholder";
import { QueueWorkspace } from "@/components/screens/s0-s4/queue-workspace";

export default function QuestionsScreen() {
  usePageTitle("questions");
  return <QueueWorkspace selectedId={null} />;
}
