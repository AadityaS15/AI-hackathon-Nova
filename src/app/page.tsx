import { redirect } from "next/navigation";
import { requirePageAuth } from "@/lib/auth";

export default async function HomePage() {
  const ctx = await requirePageAuth();
  if (ctx.user.role === "ADMIN") {
    redirect("/admin/security");
  }
  redirect("/dashboard");
}
