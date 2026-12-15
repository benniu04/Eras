import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Shell, SignIn } from "@/components/Chrome";
import { isSignedIn } from "@/lib/auth";
import { loadStory } from "@/lib/story";

/** /poster opens the poster for the year of your latest era. */
export default function Page() {
  return (
    <Suspense fallback={<Shell />}>
      <Latest />
    </Suspense>
  );
}

async function Latest() {
  if (!(await isSignedIn())) return <SignIn />;
  const { eras } = await loadStory();
  const last = eras.at(-1);
  if (!last) redirect("/");
  redirect(`/poster/${last.endDate.slice(0, 4)}`);
}
