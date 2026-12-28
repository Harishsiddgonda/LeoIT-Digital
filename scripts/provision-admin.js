const fs = require("node:fs");
const path = require("node:path");
const { createAdminClient } = require("../api/_lib/supabase");

function loadEnvIfPresent() {
  const envPath = path.resolve(__dirname, "..", ".env.local");
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

async function main() {
  loadEnvIfPresent();
  const targetEmail = String(process.argv[2] || "").trim().toLowerCase();
  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.error("Usage: node scripts/provision-admin.js <existing-user-email>");
    process.exit(1);
  }

  const admin = createAdminClient();
  let targetUser = null;
  let page = 1;
  while (!targetUser) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      console.error("Unable to query Supabase Auth users:", error.message);
      process.exit(1);
    }
    const users = data?.users || [];
    targetUser = users.find((u) => String(u.email || "").toLowerCase() === targetEmail) || null;
    if (users.length < 200) break;
    page += 1;
  }

  if (!targetUser) {
    console.error(`No Supabase Auth user found for ${targetEmail}. Have the user register first.`);
    process.exit(1);
  }

  const { data: existingProfile, error: profileErr } = await admin
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", targetUser.id)
    .maybeSingle();

  if (profileErr) {
    console.error("Failed to query profile:", profileErr.message);
    process.exit(1);
  }
  if (!existingProfile) {
    console.error(`User ${targetEmail} exists in auth.users (${targetUser.id}) but has no row in public.profiles.`);
    process.exit(1);
  }

  const previousRole = existingProfile.role;

  if (previousRole !== "super_admin") {
    const { error: updateProfileErr } = await admin
      .from("profiles")
      .update({ role: "super_admin" })
      .eq("id", targetUser.id);
    if (updateProfileErr) {
      console.error("Failed to promote profile to super_admin:", updateProfileErr.message);
      process.exit(1);
    }
  }

  const currentAppMeta = targetUser.app_metadata && typeof targetUser.app_metadata === "object"
    ? targetUser.app_metadata
    : {};
  if (currentAppMeta.role !== "super_admin") {
    const { error: updateAuthErr } = await admin.auth.admin.updateUserById(targetUser.id, {
      app_metadata: { ...currentAppMeta, role: "super_admin" },
    });
    if (updateAuthErr) {
      console.error("Warning: profile updated, but auth app_metadata sync failed:", updateAuthErr.message);
    }
  }

  const { error: auditErr } = await admin.from("admin_audit_logs").insert({
    actor_user_id: targetUser.id,
    target_user_id: targetUser.id,
    target_email: targetEmail,
    action: "super_admin_provisioned",
    previous_role: previousRole,
    new_role: "super_admin",
    source: "cli_provision_admin",
    details: { via: "scripts/provision-admin.js" },
  });
  if (auditErr && auditErr.code !== "42P01" && auditErr.code !== "PGRST205") {
    console.error("Warning: role promoted, but audit log insert failed:", auditErr.message);
  }

  console.log(
    previousRole === "super_admin"
      ? `${targetEmail} (${targetUser.id}) already has super_admin access (verified and synced).`
      : `Granted super_admin access to ${targetEmail} (${targetUser.id}).`,
  );
}

main().catch((error) => {
  console.error("Provisioning failed:", error instanceof Error ? error.message : "Unknown error");
  process.exit(1);
});
