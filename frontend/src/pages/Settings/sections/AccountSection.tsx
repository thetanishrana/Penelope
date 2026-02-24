import { UserCircle, BadgeCheck } from "lucide-react";
import type { User } from "@/types";
import SettingsCard from "../components/SettingsCard";

interface AccountSectionProps {
  user: User;
}

export default function AccountSection({ user }: AccountSectionProps) {
  const memberSince = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <SettingsCard id="account" title="Account" icon={<UserCircle className="h-4 w-4" />}>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {user.email}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
            <BadgeCheck className="h-3 w-3" />
            Verified
          </span>
        </div>
        {memberSince && (
          <p className="text-xs text-[var(--text-tertiary)]">
            Member since {memberSince}
          </p>
        )}
      </div>
    </SettingsCard>
  );
}
