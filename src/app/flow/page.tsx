import { redirect } from "next/navigation";

// The flow view is the home page; keep /flow as a stable link.
export default function FlowPage() {
  redirect("/");
}
