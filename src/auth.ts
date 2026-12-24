import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { createClient } from "@supabase/supabase-js";
import { normalizeEmail } from "@/lib/email";

const getSupabase = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;
      const supabase = getSupabase();
      // Upsert user into our users table
      const { data, error } = await supabase.from("users").upsert(
        {
          email: normalizeEmail(user.email),
          name: user.name,
          avatar_url: user.image,
        },
        { onConflict: "email" }
      ).select("id").single();
      if (error) {
        console.error("signIn upsert error:", error);
      } else {
        console.log("signIn upsert success, user id:", data?.id);
      }
      return true;
    },
    // Runs whenever a session is read. Null ends it: the account was deleted, maybe on another device.
    async jwt({ token }) {
      if (!token.email) return token;
      const { data, error } = await getSupabase()
        .from("users")
        .select("id")
        .eq("email", normalizeEmail(token.email))
        .maybeSingle();
      // An outage is not a deletion: keep the id, and let the request itself fail.
      if (error) {
        console.error("session user lookup error:", error);
        return token;
      }
      // Another id: the account was deleted and the same Google account signed up again.
      if (!data || (token.userId && token.userId !== data.id)) return null;
      return { ...token, userId: data.id };
    },
    async session({ session, token }) {
      if (session.user && typeof token.userId === "string") {
        (session.user as { id?: string }).id = token.userId;
      }
      return session;
    },
  },
  pages: {
    signIn: "/",
  },
});
