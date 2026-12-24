"use client";

import { CreditCard, LogOut, Settings, User } from "lucide-react";
import { useRouter } from "next/navigation";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { unsubscribeDevice } from "@/lib/push";
import { useAppDispatch } from "@/redux/hooks";
import { signedOut } from "@/redux/slices/authSlice";

export function UserMenu() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, organization } = useSession();

  const logOut = async () => {
    // Your notifications shouldn't keep arriving on a browser you signed out of.
    await unsubscribeDevice().catch(() => {});
    await api.logout().catch(() => {});
    router.replace("/login");
    dispatch(signedOut());
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <UserAvatar name={user.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col">
            <span className="text-sm text-ink">{user.name}</span>
            <span className="truncate text-xs font-normal text-ink-muted">{user.email}</span>
            <span className="mt-1 truncate text-xs font-normal text-ink-subtle">
              {user.role.name} · {organization.name}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings?tab=team")}>
          <User /> Team
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings?tab=billing")}>
          <CreditCard /> Billing
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings")}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={logOut}>
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
