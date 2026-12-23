"use client";

import { useState, useEffect } from "react";
import { Search, Menu, X, Info, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useRouter } from "@/i18n/navigation";
import { Logo } from "./logo";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeSwitch } from "./theme-switch";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

export function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const router = useRouter();
  const supabase = createClient();
  const t = useTranslations("nav");

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsMenuOpen(false);
    router.refresh();
  };

  return (
    <nav className="sticky top-0 z-50 bg-card border-b">
      <div className="container">
        <div className="flex items-center justify-between h-11">
          {/* Left Section: Logo */}
          <Logo />

          {/* Right Section */}
          <div className="flex items-center gap-1">
            <LocaleSwitcher />
            <ThemeSwitch />

            {/* Search Icon */}
            <Link href="/search" className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent rounded-md transition-colors">
              <Search className="w-4 h-4" />
            </Link>

            {/* Hamburger Menu */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent rounded-md transition-colors"
            >
              {isMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="border-t bg-card">
          <div className="container py-2 text-sm">
            <Link
              href="/entities"
              onClick={() => setIsMenuOpen(false)}
              className="block -mx-2 px-2 py-2 hover:bg-accent rounded-md transition-colors"
            >
              {t("entities")}
            </Link>
            <Link
              href="/ideas"
              onClick={() => setIsMenuOpen(false)}
              className="block -mx-2 px-2 py-2 hover:bg-accent rounded-md transition-colors"
            >
              {t("ideas")}
            </Link>
            <Link
              href="/collaborate"
              onClick={() => setIsMenuOpen(false)}
              className="block -mx-2 px-2 py-2 hover:bg-accent rounded-md transition-colors"
            >
              {t("collaborate")}
            </Link>
            <Link
              href="/how-it-works"
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center gap-2 -mx-2 px-2 py-2 hover:bg-accent rounded-md transition-colors"
            >
              <Info className="w-4 h-4" />
              {t("howItWorks")}
            </Link>

            <div className="border-t pt-2 mt-2">
              {user ? (
                <>
                  <div className="py-2 text-xs text-muted-foreground">
                    {t("loggedAs", { email: user.email ?? "" })}
                  </div>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 w-[calc(100%+1rem)] -mx-2 px-2 py-2 hover:bg-accent rounded-md transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    {t("logOut")}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/signup"
                    onClick={() => setIsMenuOpen(false)}
                    className="block my-2 px-3 py-2 bg-link text-background hover:bg-link/90 rounded-md transition-colors font-medium text-center"
                  >
                    {t("requestAccess")}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
