"use client";

import { Menu } from "lucide-react";
import Link from "next/link";

import { CtaLink } from "@/components/common/CtaLink";
import { Logo } from "@/components/common/Logo";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { NAV_LINKS } from "@/constants/site";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  selectIsMobileNavOpen,
  setMobileNavOpen,
} from "@/redux/slices/uiSlice";

export function MobileNav() {
  const dispatch = useAppDispatch();
  const isOpen = useAppSelector(selectIsMobileNavOpen);

  const open = () => dispatch(setMobileNavOpen(true));
  const close = () => dispatch(setMobileNavOpen(false));

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Open menu"
        onClick={open}
      >
        <Menu />
      </Button>

      <Sheet
        open={isOpen}
        onOpenChange={(next) => dispatch(setMobileNavOpen(next))}
      >
        <SheetContent side="right" className="w-full max-w-xs">
          <SheetHeader>
            <SheetTitle>
              <Logo />
            </SheetTitle>
          </SheetHeader>

          <nav aria-label="Mobile" className="px-4">
            <ul className="flex flex-col">
              {NAV_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    onClick={close}
                    className="block border-b border-border py-3 text-base text-ink"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-auto flex flex-col gap-3 p-4">
            <Link
              href="/dashboard"
              onClick={close}
              className={cn(
                buttonVariants({ variant: "secondary", size: "lg" }),
                "rounded-full",
              )}
            >
              Login
            </Link>
            <CtaLink className="justify-center" />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
