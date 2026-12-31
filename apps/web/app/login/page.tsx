import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, hasOwner } from "../../lib/auth";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export const metadata: Metadata = { title: "Sign in · Observer" };

export default async function LoginPage() {
  if (await getSession()) redirect("/");

  return (
    <main className={styles.main}>
      <LoginForm isSignUp={!(await hasOwner())} />
    </main>
  );
}
