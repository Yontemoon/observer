import { redirect } from "next/navigation";
import { getSession } from "../lib/auth";
import { SignOutButton } from "./sign-out-button";
import styles from "./page.module.css";

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Observer</h1>
        <span>{session.user.email}</span>
        <SignOutButton />
      </header>
      <main>
        <p>You&apos;re signed in. Your projects will show up here.</p>
      </main>
    </div>
  );
}
