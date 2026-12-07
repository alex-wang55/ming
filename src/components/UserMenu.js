"use client";
import { supabase } from "@/lib/supabase";
import { themes, radius } from "@/lib/theme";
import { SIGNUP_HREF } from "@/lib/links";

// On phones only the streak shows; email and sign out live in Settings.
// In the demo there's no account, so a sign-up link takes their place.
export default function UserMenu({ user, wordCount, streak, theme, compact = false, demo = false }) {
  const t = themes[theme];

  if (compact) {
    if (demo) return <SignupLink t={t}>Sign up</SignupLink>;
    return streak > 0 ? (
      <Pill color={t.warning} bg={t.accentSoft} border={t.accentBorder}>
        {streak}d streak
      </Pill>
    ) : null;
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      {streak > 0 && (
        <Pill color={t.warning} bg={t.accentSoft} border={t.accentBorder}>
          {streak} day streak
        </Pill>
      )}
      {wordCount > 0 && (
        <Pill color={t.success} bg={t.successSoft} border={t.successBorder}>
          {wordCount} words
        </Pill>
      )}
      <div style={{ width: "1px", height: "16px", background: t.border, margin: "0 2px" }} />
      {demo ? (
        <>
          <span style={{ fontSize: "12.5px", color: t.textMuted, whiteSpace: "nowrap" }}>Demo mode</span>
          <SignupLink t={t}>Create account</SignupLink>
        </>
      ) : (
        <>
          <span
            style={{
              fontSize: "12.5px",
              color: t.textMuted,
              maxWidth: "140px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {user.email.split("@")[0]}
          </span>
          <button
            onClick={() => supabase.auth.signOut()}
            style={{
              fontSize: "12px",
              padding: "5px 12px",
              borderRadius: radius.sm,
              border: `1px solid ${t.border}`,
              background: "transparent",
              color: t.textMuted,
            }}
          >
            Sign out
          </button>
        </>
      )}
    </div>
  );
}

function SignupLink({ children, t }) {
  return (
    <a
      href={SIGNUP_HREF}
      className="hov-solid"
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: "30px",
        padding: "0 12px",
        borderRadius: radius.sm,
        background: t.accent,
        color: t.btnText,
        fontSize: "12.5px",
        fontWeight: 600,
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </a>
  );
}

function Pill({ children, color, bg, border }) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: "4px",
        padding: "4px 10px",
        borderRadius: "999px",
        fontSize: "12.5px",
        fontWeight: 600,
        background: bg,
        border: `1px solid ${border}`,
        color,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}
