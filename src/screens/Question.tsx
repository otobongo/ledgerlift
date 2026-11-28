// S3 Answer one question: the open question beside the queue (own page below 1280).
import { useParams } from "react-router-dom";
import { usePageTitle } from "@/components/app/placeholder";
import { QueueWorkspace } from "@/components/screens/s0-s4/queue-workspace";

export default function QuestionScreen() {
  const { id } = useParams();
  usePageTitle("question");
  return <QueueWorkspace selectedId={id ?? null} />;
}
