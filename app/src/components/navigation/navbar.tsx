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
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 dark:bg-background dark:border-border">
      <div className="container">
        <div className="flex items-center justify-between h-14">
          {/* Left Section: Logo */}
          <Logo />

          {/* Right Section */}
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <ThemeSwitch />

            {/* Search Icon */}
            <Link href="/search" className="p-2 hover:bg-gray-100 rounded-lg transition-colors dark:hover:bg-muted">
              <Search className="w-5 h-5 text-gray-600 dark:text-foreground/80" />
            </Link>

            {/* Hamburger Menu */}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors dark:hover:bg-muted"
            >
              {isMenuOpen ? (
                <X className="w-6 h-6 text-gray-600 dark:text-foreground/80" />
              ) : (
                <Menu className="w-6 h-6 text-gray-600 dark:text-foreground/80" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div className="border-t border-gray-200 bg-white dark:border-border dark:bg-background">
          <div className="container py-4 space-y-2">
            <Link
              href="/entities"
              onClick={() => setIsMenuOpen(false)}
              className="block px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors dark:text-foreground/90 dark:hover:bg-muted"
            >
              {t("entities")}
            </Link>
            <Link
              href="/ideas"
              onClick={() => setIsMenuOpen(false)}
              className="block px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors dark:text-foreground/90 dark:hover:bg-muted"
            >
              {t("ideas")}
            </Link>
            <Link
              href="/projects"
              onClick={() => setIsMenuOpen(false)}
              className="block px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors dark:text-foreground/90 dark:hover:bg-muted"
            >
              {t("projects")}
            </Link>
            <Link
              href="/how-it-works"
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center gap-2 px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors dark:text-foreground/90 dark:hover:bg-muted"
            >
              <Info className="w-4 h-4" />
              {t("howItWorks")}
            </Link>

            <div className="border-t border-gray-100 pt-4 mt-4 space-y-2 dark:border-border">
              {user ? (
                <>
                  <div className="px-4 py-2 text-sm text-gray-500 dark:text-muted-foreground">
                    {t("loggedAs", { email: user.email ?? "" })}
                  </div>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 w-full px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors font-medium dark:text-foreground/90 dark:hover:bg-muted"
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
                    className="block px-4 py-3 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors font-medium text-center"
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
