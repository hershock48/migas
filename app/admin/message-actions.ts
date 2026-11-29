"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, cookieIsValid } from "@/lib/admin-auth";
import { removeMessage } from "@/lib/messages";

/**
 * Done with a message that did not reach his inbox (components/UnsentMessages.tsx):
 * its stored copy is removed. In a file of its own so the admin's other actions
 * stay as they are. Like them, it checks the sign-in itself, because a server
 * action can be called without the page.
 */
export async function doneWithMessage(fd: FormData) {
  if (!cookieIsValid((await cookies()).get(ADMIN_COOKIE)?.value)) redirect("/admin?error=signed-out-again");
  const id = String(fd.get("id") ?? "");
  // One that could not be removed stays on the list, so pressing Done again is the retry.
  await removeMessage(id).catch((err) => console.error("[migas] a message could not be removed", id, err));
  // Back to the same address, which the browser would otherwise treat as a jump
  // within the page it has, still listing the message just removed.
  revalidatePath("/admin");
  redirect("/admin#messages");
}
