import { Link } from "@/i18n/navigation";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
      <div className="w-5 h-5 rounded-full bg-muted-foreground/40" />
      <span className="text-sm font-semibold">Pint</span>
    </Link>
  );
}
